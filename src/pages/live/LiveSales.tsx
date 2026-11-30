import { useCallback, useState } from 'react';
import { showDate } from '../../core/dates';
import { dayKey } from '../../core/finance';
import { errorText, matches } from '../../core/format';
import type { Item } from '../../core/items';
import { groupInvoices, isOpen, SALE_STATUSES, today, type Invoice, type SaleRow, type SaleStatus } from '../../core/sales';
import { setSaleStatus } from '../../data/api';
import { loadReceiptInfo, type ReceiptInfo } from '../../data/settings';
import { amount } from '../../ui/money';
import { Print } from '../../ui/Print';
import { Receipt } from '../../ui/Receipt';
import { SearchBox } from '../../ui/SearchBox';
import { Stat } from '../../ui/Status';
import { InvoiceDialog } from '../InvoiceDialog';

/** Invoices saved from live selling, with the same actions as the Sales screen. */
export function LiveSales({ sales, items, reload }: { sales: SaleRow[]; items: Item[]; reload: () => Promise<void> }) {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [receipt, setReceipt] = useState<{ invoice: Invoice; info: ReceiptInfo | null } | null>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const donePrinting = useCallback(() => setReceipt(null), []);

  const inMonth = groupInvoices(sales.filter((s) => s.txMode === 'Live' && dayKey(s.date).startsWith(month)));
  const shown = inMonth.filter(
    (i) => (!status || (status === 'unpaid' ? isOpen(i.status) : i.status === status)) && matches(query, i.invoiceNo, i.customerName, ...i.rows.map((r) => `${r.itemName} ${r.sku} ${r.liveCode ?? ''} ${r.secondMiner ?? ''}`)),
  );
  const sum = (list: Invoice[]) => list.reduce((n, i) => n + i.total, 0);
  const counted = shown.filter((i) => i.status !== 'Voided');
  const unpaid = counted.filter((i) => isOpen(i.status));

  async function change(invoice: Invoice, next: SaleStatus) {
    if (next === 'Voided' && !window.confirm(`Void ${invoice.invoiceNo}? Its items go back into stock. This cannot be undone.`)) return;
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
      <div className="filters">
        <input type="month" aria-label="Month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="unpaid">Not yet paid</option>
          {SALE_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <SearchBox label="Search live sales" placeholder="Search customer, item or live code" value={query} onChange={setQuery} />
      </div>
      <div className="grid stats">
        <Stat label="Live sales" value={amount(sum(counted))} note={`${counted.length} ${counted.length === 1 ? 'invoice' : 'invoices'}`} />
        <Stat label="Paid" value={amount(sum(counted) - sum(unpaid))} note={`${counted.length - unpaid.length} paid`} />
        <Stat label="Still to collect" value={amount(sum(unpaid))} note={`${unpaid.length} not yet paid`} />
      </div>
      {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      {!shown.length && <p className="muted">{inMonth.length ? 'No live sales match.' : 'No live sales in this month.'}</p>}
      <ul className="stack">
        {shown.map((invoice) => (
          <li className="card invoice" key={invoice.invoiceNo}>
            <div>
              <strong>{invoice.customerName}</strong>
              <small className="muted">{invoice.invoiceNo}, {showDate(invoice.date)}</small>
              <ul>
                {invoice.rows.map((r) => (
                  <li key={r.id}>
                    <small>{r.itemName}<span className="muted"> {[r.liveCode && `code ${r.liveCode}`, r.secondMiner && `2nd miner ${r.secondMiner}`].filter(Boolean).join(', ')}</span></small>
                    <small>{amount(r.totalPrice)}</small>
                  </li>
                ))}
              </ul>
            </div>
            <span className="price">{amount(invoice.total)}</span>
            <select aria-label={`Status of ${invoice.invoiceNo}`} value={invoice.status} disabled={invoice.status === 'Voided' || busy !== ''} onChange={(e) => void change(invoice, e.target.value as SaleStatus)}>
              {SALE_STATUSES.filter((s) => s !== 'Pending' || invoice.status === 'Pending').map((s) => <option key={s}>{s}</option>)}
            </select>
            <button type="button" onClick={() => setSelected(invoice)}>Open</button>
          </li>
        ))}
      </ul>
      {selected && (
        <InvoiceDialog
          invoice={selected}
          items={items}
          onClose={() => setSelected(null)}
          onPrint={() => {
            const invoice = selected;
            void loadReceiptInfo(invoice.customerName).then((info) => setReceipt({ invoice, info }), (e) => setMessage({ text: errorText(e), bad: true }));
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
