import { useState, type FormEvent } from 'react';
import { lineFor, linesProblem } from '../core/cart';
import { errorText } from '../core/format';
import type { Item } from '../core/items';
import { editPayload, isOpen, toLine, toStoredDate, type Invoice, type Line } from '../core/sales';
import { deleteSale, editSale } from '../data/api';
import { Dialog } from '../ui/Dialog';
import { LineEditor } from '../ui/LineEditor';
import { InvoiceFiles } from '../ui/InvoiceFiles';
import { amount } from '../ui/money';
import { DateInput } from '../ui/DateInput';

interface Props {
  invoice: Invoice;
  items: Item[];
  onClose: () => void;
  onSaved: (message: string) => void;
  onPrint: () => void;
}

interface Entry {
  key: string;
  line: Line;
  original?: { line: Line; total: number };
}

/** Shows an invoice. Unpaid invoices can also be changed or deleted. */
export function InvoiceDialog({ invoice, items, onClose, onSaved, onPrint }: Props) {
  const open = isOpen(invoice.status);
  const [entries, setEntries] = useState<Entry[]>(() =>
    invoice.rows.map((row) => {
      const line = toLine(row, Number(items.find((i) => i.sku === row.sku)?.price ?? 0));
      return { key: String(row.id), line, original: { line, total: Number(row.totalPrice) } };
    }),
  );
  const [customer, setCustomer] = useState(invoice.customerName);
  const [date, setDate] = useState(invoice.date.slice(0, 10));
  const [comments, setComments] = useState(invoice.comments);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const held: Record<string, number> = {};
  for (const row of invoice.rows) held[row.sku] = (held[row.sku] ?? 0) + row.quantity;
  const payload = entries.map((e) => editPayload({ ...e.line, quantity: e.line.quantity || 0 }, e.original));
  const total = payload.reduce((sum, l) => sum + l.totalPrice, 0);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    try {
      onSaved(await action());
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const problem = !customer.trim() ? 'Enter the customer name.' : linesProblem(entries.map((x) => x.line), items, held);
    if (problem) return setError(problem);
    void run(async () => {
      // Keep the saved time unless the day was changed.
      const stored = date === invoice.date.slice(0, 10) ? invoice.date : toStoredDate(date);
      await editSale(invoice.invoiceNo, { customer, comments, date: stored, lines: payload });
      return `${invoice.invoiceNo} was saved.`;
    });
  }

  function remove() {
    if (!window.confirm(`Delete invoice ${invoice.invoiceNo}? Its items go back into stock.`)) return;
    void run(async () => {
      await deleteSale(invoice.invoiceNo);
      return `${invoice.invoiceNo} was deleted.`;
    });
  }

  function addItem(sku: string) {
    const item = items.find((i) => i.sku === sku);
    if (item) setEntries([...entries, { key: crypto.randomUUID(), line: lineFor(item) }]);
  }

  if (!open) {
    return (
      <Dialog title={invoice.invoiceNo} onClose={onClose}>
        <p>{invoice.customerName}, {invoice.status}</p>
        <ul className="stack">
          {invoice.rows.map((row) => (
            <li className="row" key={row.id}><span>{row.quantity} × {row.itemName}</span><span>{amount(Number(row.totalPrice))}</span></li>
          ))}
        </ul>
        <p className="total">Total: {amount(invoice.total)}</p>
        {invoice.comments && <p className="muted">{invoice.comments}</p>}
        <p className="muted">Paid and voided invoices cannot be edited.</p>
        <button onClick={onPrint}>Print receipt</button>
        <InvoiceFiles invoice={invoice} />
      </Dialog>
    );
  }

  return (
    <Dialog title={`Edit ${invoice.invoiceNo}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="fields">
          <label>Customer name<input required value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
          <label>Date<DateInput required value={date} onChange={setDate} /></label>
        </div>
        <ul>
          {entries.map((entry) => {
            const unchanged = entry.original?.line === entry.line;
            return (
              <LineEditor
                key={entry.key}
                editPrice
                line={entry.line}
                total={unchanged ? entry.original?.total : undefined}
                onChange={(line) => setEntries(entries.map((e) => (e === entry ? { ...e, line } : e)))}
                onRemove={() => setEntries(entries.filter((e) => e !== entry))}
              />
            );
          })}
        </ul>
        <label>
          Add an item
          <select value="" onChange={(e) => addItem(e.target.value)}>
            <option value="">Choose an item</option>
            {items.filter((i) => i.stock > 0 && !entries.some((e) => e.line.sku === i.sku)).map((i) => (
              <option key={i.sku} value={i.sku}>{i.name} ({i.sku})</option>
            ))}
          </select>
        </label>
        <label>Notes<textarea rows={2} value={comments} onChange={(e) => setComments(e.target.value)} /></label>
        <p className="total">Total: {amount(total)}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save invoice'}</button>
          <button type="button" onClick={onPrint}>Print saved receipt</button>
          <button type="button" className="danger" disabled={busy} onClick={remove}>Delete invoice</button>
        </div>
      </form>
      <p className="muted">Downloads show the saved invoice.</p>
      <InvoiceFiles invoice={invoice} />
    </Dialog>
  );
}
