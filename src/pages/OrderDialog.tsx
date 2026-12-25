import { useCallback, useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import { fulfillmentMoves, orderActions, orderLabel, refundable, type Fulfillment, type Order, type OrderAction, type OrderItem, type Refund } from '../core/orders';
import { loadOrderLines, recordRefund, runOrderAction, saveAdminNote, setFulfillment, setOrderPaid } from '../data/orders';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { useLoad } from '../ui/use-load';
import { showDateTime } from '../core/dates';

export const ACTION_LABELS: Record<OrderAction, string> = {
  confirm: 'Confirm and reserve stock',
  complete: 'Complete and record sale',
  cancel: 'Cancel order',
  delete: 'Delete order',
  refund: 'Refund',
};

const when = (value: string | null) => (value ? showDateTime(value) : 'Not yet');

/** The packing checklist is kept on this device. */
function readChecks(id: string): number[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(`order_checklist_${id}`) ?? '[]');
    return Array.isArray(value) ? (value as number[]) : [];
  } catch {
    return [];
  }
}

interface Props {
  order: Order;
  onClose: () => void;
  /** Something changed: refresh the list. `gone` closes the window. */
  onChanged: (gone?: boolean) => Promise<void>;
  onPrint: (items: OrderItem[]) => void;
}

export function OrderDialog({ order, onClose, onChanged, onPrint }: Props) {
  const load = useCallback(() => loadOrderLines(order.id), [order.id]);
  const { data, error: loadError, reload } = useLoad(load);
  const [checked, setChecked] = useState(() => readChecks(order.id));
  const [note, setNote] = useState(order.adminNote);
  const [refunding, setRefunding] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const moves = fulfillmentMoves(order);
  const packed = !!data?.items.length && data.items.every((i) => checked.includes(i.id));

  async function run(action: () => Promise<void>, done: string, gone = false) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await onChanged(gone);
      if (!gone) {
        await reload();
        setMessage({ text: done, bad: false });
      }
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
    setBusy(false);
  }

  function act(action: OrderAction) {
    if (action === 'refund') return setRefunding(true);
    if (!window.confirm(`${ACTION_LABELS[action]}: ${order.orderNo}?`)) return;
    void run(() => runOrderAction(order, action), 'Order updated.', action === 'delete');
  }

  function move(step: Fulfillment) {
    if (step === 'packed' && order.fulfillment === 'pending' && !packed) return setMessage({ text: 'Tick every item in the packing checklist first.', bad: true });
    void run(() => setFulfillment(order.id, step), `Fulfillment is now ${step}.`);
  }

  function toggle(id: number) {
    const next = checked.includes(id) ? checked.filter((x) => x !== id) : [...checked, id];
    setChecked(next);
    try {
      localStorage.setItem(`order_checklist_${order.id}`, JSON.stringify(next));
    } catch {
      /* kept until the window closes */
    }
  }

  return (
    <Dialog title={order.orderNo} onClose={onClose}>
      <div className="stack">
        <p>
          <strong>{order.customerName}</strong>, {orderLabel(order)}, {order.fulfillment}
          <br />
          {order.phone}{order.email && `, ${order.email}`}
          <br />
          {order.address}
        </p>
        {order.notes && <p className="muted">Customer note: {order.notes}</p>}
        {order.invoiceNo && <p className="muted">Sale invoice: {order.invoiceNo}</p>}
        {loadError && <p className="error">{loadError} <button onClick={() => void reload()}>Try again</button></p>}
        {!data && !loadError && <p className="muted">Loading items…</p>}
        <h3>Packing checklist</h3>
        <ul className="stack">
          {data?.items.map((item) => (
            <li className="row" key={item.id}>
              <label className="check"><input type="checkbox" checked={checked.includes(item.id)} onChange={() => toggle(item.id)} />{item.quantity} × {item.name} ({item.sku})</label>
              <span>{amount(Number(item.total))}</span>
            </li>
          ))}
        </ul>
        <p className="total">Total: {amount(order.total)}</p>
        {!!data?.refunds.length && (
          <div>
            <h3>Refunds ({amount(order.refundTotal)})</h3>
            <ul>
              {data.refunds.map((r) => (
                <li key={r.id}>{r.quantity} × {r.sku}, {amount(Number(r.amount))}, {r.reason} ({when(r.createdAt)})</li>
              ))}
            </ul>
          </div>
        )}
        {order.paidAt && <p className="success">Paid {when(order.paidAt)}</p>}
        <p className="muted">Submitted {when(order.createdAt)}. Packed: {when(order.packedAt)}. Shipped: {when(order.shippedAt)}. Delivered: {when(order.deliveredAt)}.</p>
        <label>Admin note (customers cannot see this)<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button disabled={busy || note === order.adminNote} onClick={() => void run(() => saveAdminNote(order.id, note), 'Note saved.')}>Save note</button>
        {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
        {refunding && data ? (
          <RefundForm
            items={data.items}
            refunds={data.refunds}
            busy={busy}
            onCancel={() => setRefunding(false)}
            onSubmit={(items, reason) => void run(async () => {
              await recordRefund(order.id, items, reason);
              setRefunding(false);
            }, 'Refund recorded and stock returned.')}
          />
        ) : (
          <div className="row">
            {moves.next && <button className="primary" disabled={busy} onClick={() => move(moves.next!)}>Mark {moves.next}</button>}
            {moves.back && <button disabled={busy} onClick={() => move(moves.back!)}>Back to {moves.back}</button>}
            {order.paidAt !== undefined && (order.status === 'pending' || order.status === 'confirmed') && (
              <button disabled={busy} onClick={() => void run(() => setOrderPaid(order.id, !order.paidAt), order.paidAt ? 'Marked as not paid.' : 'Marked as paid.')}>{order.paidAt ? 'Mark as not paid' : 'Mark as paid'}</button>
            )}
            {orderActions(order).map((a) => (
              <button key={a} className={a === 'confirm' || a === 'complete' ? 'primary' : a === 'refund' ? '' : 'danger'} disabled={busy} onClick={() => act(a)}>{ACTION_LABELS[a]}</button>
            ))}
            <button disabled={!data} onClick={() => data && onPrint(data.items)}>Print packing slip</button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function RefundForm({ items, refunds, busy, onCancel, onSubmit }: {
  items: OrderItem[];
  refunds: Refund[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (items: { sku: string; quantity: number }[], reason: string) => void;
}) {
  const rows = refundable(items, refunds);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const chosen = rows.map((r) => ({ sku: r.sku, quantity: counts[r.sku] || 0 })).filter((r) => r.quantity > 0);
  const total = rows.reduce((sum, r) => sum + (counts[r.sku] || 0) * r.unitPrice, 0);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!chosen.length) return setError('Choose at least one item to refund.');
    if (!reason.trim()) return setError('Enter the reason for the refund.');
    if (window.confirm('Record this refund and return the items to stock?')) onSubmit(chosen, reason);
  }

  return (
    <form className="stack" onSubmit={submit}>
      <h3>Record a refund</h3>
      <p className="muted">This records the refund and returns stock. It does not send any money.</p>
      {rows.map((r) => (
        <label key={r.sku}>
          {r.name}: quantity to refund (up to {r.left})
          <input type="number" min="0" max={r.left} step="1" disabled={!r.left} value={counts[r.sku] ?? 0} onChange={(e) => setCounts({ ...counts, [r.sku]: e.target.valueAsNumber || 0 })} />
        </label>
      ))}
      <label>Reason<textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <p className="total">Refund total: {amount(total)}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button type="button" onClick={onCancel}>Back</button>
        <button className="primary" disabled={busy}>Record refund</button>
      </div>
    </form>
  );
}
