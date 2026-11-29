import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import shop from '@shop';
import { salesRows } from '../core/exports';
import { dayKey } from '../core/finance';
import { errorText, matches } from '../core/format';
import { groupInvoices, isOpen, SALE_STATUSES, type Invoice, type SaleStatus } from '../core/sales';
import { listItems, listSales, setSaleStatus } from '../data/api';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { downloadCsv } from '../ui/download';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Receipt } from '../ui/Receipt';
import { loadReceiptInfo, type ReceiptInfo } from '../data/settings';
import { useLoad } from '../ui/use-load';
import { InvoiceDialog } from './InvoiceDialog';

async function loadSales() {
  const [rows, items] = await Promise.all([listSales(), listItems()]);
  return { invoices: groupInvoices(rows), items };
}

export function Sales() {
  const { flags, role } = useApp();
  const { data, error: loadError, reload } = useLoad(loadSales);
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const setStatus = (value: string) => setParams(value ? { status: value } : {}, { replace: true });
  const [limit, setLimit] = useState(50);
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [receipt, setReceipt] = useState<{ invoice: Invoice; info: ReceiptInfo | null } | null>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const donePrinting = useCallback(() => setReceipt(null), []);

  const shown = (data?.invoices ?? []).filter(
    (i) => (!from || dayKey(i.date) >= from) && (!to || dayKey(i.date) <= to) && (!status || (status === 'unpaid' ? isOpen(i.status) : i.status === status)) && matches(query, i.invoiceNo, i.customerName, ...i.rows.map((r) => `${r.itemName} ${r.sku}`)),
  );
  const total = (list: Invoice[]) => list.reduce((sum, i) => sum + i.total, 0);
  const unpaid = shown.filter((i) => i.status === 'Pending' || i.status === 'Reserved');
  const sold = shown.filter((i) => i.status !== 'Pending' && i.status !== 'Reserved' && i.status !== 'Voided');

  async function change(invoice: Invoice, next: SaleStatus) {
    if (next === 'Voided' && !window.confirm(`Void ${invoice.invoiceNo}? Its items go back into stock and any linked online order is cancelled. This cannot be undone.`)) return;
    setBusy(invoice.invoiceNo);
    try {
      await setSaleStatus(invoice.invoiceNo, next);
      setMessage({ text: `${invoice.invoiceNo} is now ${next}.`, bad: false });
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
    await reload();
    setBusy('');
  }

  return (
    <>
      <Banner title="Sales">{data ? `Paid: ${amount(total(sold))}. Not yet paid: ${amount(total(unpaid))}.` : 'Your invoices'}</Banner>
      <div className="filters">
        <input type="search" aria-label="Search sales" placeholder="Search invoice, customer or item" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="unpaid">Not yet paid</option>
          {SALE_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {flags.exports && <button disabled={!shown.length} onClick={() => downloadCsv('sales', salesRows(shown, role !== 'cashier'))}>Download</button>}
      </div>
      {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      {loadError && <p className="error" role="alert">{loadError} <button onClick={() => void reload()}>Try again</button></p>}
      {!data && !loadError && <p className="muted">Loading sales…</p>}
      {data && !shown.length && <p className="muted">{data.invoices.length ? 'No sales match your search.' : 'No sales yet. Save one in Point of sale.'}</p>}
      <ul className="stack">
        {shown.slice(0, limit).map((invoice) => (
          <li className="card invoice" key={invoice.invoiceNo}>
            <div>
              <strong>{invoice.customerName}</strong>
              <small className="muted">{invoice.invoiceNo}, {new Date(invoice.date).toLocaleDateString(shop.locale)}</small>
              <small>{invoice.rows.map((r) => `${r.quantity} × ${r.itemName}`).join(', ')}</small>
            </div>
            <span className="price">{amount(invoice.total)}</span>
            <select aria-label={`Status of ${invoice.invoiceNo}`} value={invoice.status} disabled={invoice.status === 'Voided' || busy !== ''} onChange={(e) => void change(invoice, e.target.value as SaleStatus)}>
              {SALE_STATUSES.filter((s) => s !== 'Pending' || invoice.status === 'Pending').map((s) => <option key={s}>{s}</option>)}
            </select>
            <button onClick={() => setSelected(invoice)}>Open</button>
          </li>
        ))}
      </ul>
      {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more</button>}
      {selected && data && (
        <InvoiceDialog
          invoice={selected}
          items={data.items}
          onClose={() => setSelected(null)}
          onPrint={() => {
            const invoice = selected;
            void loadReceiptInfo(invoice.customerName).then((info) => setReceipt({ invoice, info }));
            setSelected(null);
          }}
          onSaved={(text) => {
            setSelected(null);
            setMessage({ text, bad: false });
            void reload();
          }}
        />
      )}
      {receipt && <Print onDone={donePrinting}><Receipt {...receipt} /></Print>}
    </>
  );
}
