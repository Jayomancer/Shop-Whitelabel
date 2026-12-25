import { useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import { TRACK_STEPS, trackStep } from '../core/store';
import { cancelOwnOrder, editOwnOrder, lookupOrder, trackOrder, type Changeable, type Tracked } from '../data/store';
import type { Words } from '../core/wording';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { showDate, showDateTime } from '../core/dates';

export function TrackDialog({ changes, words: w, onClose }: { changes: boolean; words: Words; onClose: () => void }) {
  const [orderNo, setOrderNo] = useState('');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState<Tracked | null>(null);
  const [change, setChange] = useState<Changeable | null>(null);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const found = await trackOrder(orderNo, phone);
    setOrder(found);
    setChange(null);
    setEditing(false);
    // The change buttons are extra; tracking still works if they cannot load.
    if (changes && found.status === 'pending') setChange(await lookupOrder(found.order_no, phone).catch(() => null));
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
    setBusy(false);
  }

  function check(e: FormEvent) {
    e.preventDefault();
    setOrder(null);
    void run(load);
  }

  function cancel() {
    if (!order || !window.confirm(w('ordermods', 'confirm'))) return;
    void run(async () => {
      await cancelOwnOrder(order.order_no, phone);
      await load();
      setMessage({ text: w('ordermods', 'cancelled'), bad: false });
    });
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!order || !change) return;
    if (!change.items.some((i) => i.quantity > 0)) return setMessage({ text: 'An order needs at least one item. Use Cancel order instead.', bad: true });
    void run(async () => {
      await editOwnOrder(order.order_no, phone, change.items.map((i) => ({ id: i.id, quantity: i.quantity })), change.address ?? '', change.notes ?? '');
      await load();
      setMessage({ text: w('ordermods', 'saved'), bad: false });
    });
  }

  const at = order ? trackStep(order.status, order.fulfillment_status) : 0;
  const cancelled = order?.status === 'cancelled' || order?.sales_status === 'Voided';

  return (
    <Dialog title="Track your order" onClose={onClose}>
      <div className="stack">
        <form className="stack" onSubmit={check}>
          <label>Order number<input required minLength={4} maxLength={80} value={orderNo} onChange={(e) => setOrderNo(e.target.value)} /></label>
          <label>Phone number used for the order<input type="tel" required maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <button className="primary" disabled={busy}>{busy ? 'Checking…' : 'Check order'}</button>
        </form>
        {order && (
          <div className="stack">
            <p>
              <strong>{order.order_no}</strong><br />
              <span className="muted">{showDateTime(order.created_at)}</span>
            </p>
            {cancelled ? (
              <p className="error">This order was cancelled.</p>
            ) : (
              <ol className="steps">
                {TRACK_STEPS.map((label, i) => (
                  <li key={label} className={i <= at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}>{label}</li>
                ))}
              </ol>
            )}
            {!cancelled && order.paid && <p className="success">Payment received. Thank you!</p>}
            {!cancelled && order.pay_by && <p className="hint">Please pay by <strong>{showDate(order.pay_by)}</strong> to keep your order. After that it may be cancelled.</p>}
            <p className="total">Total: {amount(Number(order.total))}</p>
            {change?.can_change && !editing && (
              <div className="stack">
                <div className="row">
                  <button onClick={() => setEditing(true)}>{w('ordermods', 'edit')}</button>
                  <button className="danger" disabled={busy} onClick={cancel}>{w('ordermods', 'cancel')}</button>
                </div>
                <p className="muted">{w('ordermods', 'hint')}</p>
              </div>
            )}
            {changes && !cancelled && (change ? !change.can_change : order.status !== 'pending') && <p className="muted">{w('ordermods', 'locked')}</p>}
            {change?.can_change && editing && (
              <form className="stack" onSubmit={save}>
                {change.items.map((item) => {
                  const max = Math.max(item.quantity, item.stock);
                  return (
                    <label key={item.id}>
                      {item.name} ({amount(item.unit_price)} each, 0 removes it)
                      <input type="number" min="0" max={max} step="1" required value={Number.isNaN(item.quantity) ? '' : item.quantity} onChange={(e) => setChange({ ...change, items: change.items.map((i) => (i.id === item.id ? { ...i, quantity: e.target.valueAsNumber } : i)) })} />
                    </label>
                  );
                })}
                <label>Delivery address<textarea rows={3} maxLength={500} required value={change.address ?? ''} onChange={(e) => setChange({ ...change, address: e.target.value })} /></label>
                <label>Notes (optional)<textarea rows={2} maxLength={500} value={change.notes ?? ''} onChange={(e) => setChange({ ...change, notes: e.target.value })} /></label>
                <div className="row">
                  <button type="button" onClick={() => void run(load)}>Back</button>
                  <button className="primary" disabled={busy}>Save changes</button>
                </div>
              </form>
            )}
          </div>
        )}
        {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      </div>
    </Dialog>
  );
}
