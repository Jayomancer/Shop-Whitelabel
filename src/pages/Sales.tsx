import { useState } from 'react';
import { groupInvoices } from '../domain/pricing';
import type { SaleRow, SaleStatus } from '../domain/types';
import { listSales, setSaleStatus } from '../lib/api';
import { useApp } from '../lib/app-context';
import { formatMoney } from '../lib/brand';
import { matches } from '../lib/search';
import { errorText, useLoad } from '../lib/use-load';

const NONE: SaleRow[] = [];

export function Sales() {
  const { brand, role } = useApp();
  const { data: rows, error, loading, reload } = useLoad(listSales, NONE);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | SaleStatus>('All');
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');

  const invoices = groupInvoices(rows).filter(
    (i) => (filter === 'All' || i.status === filter) && matches(query, i.invoiceNo, i.customerName, ...i.lines.map((l) => `${l.itemName} ${l.sku}`)),
  );

  async function update(invoiceNo: string, status: SaleStatus) {
    if (status === 'Voided' && !window.confirm(`Void ${invoiceNo}? The items go back to stock. This cannot be undone.`)) return;
    setBusy(invoiceNo);
    try {
      await setSaleStatus(invoiceNo, status);
      setActionError('');
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="stack">
      <h1>Sales</h1>
      <div className="grid">
        <input type="search" placeholder="Search invoice, customer or item" aria-label="Search sales" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value as 'All' | SaleStatus)}>
          {['All', 'Paid', 'Reserved', 'Voided'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {(error || actionError) && <p className="error" role="alert">{error || actionError}</p>}
      {loading && <p>Loading…</p>}
      {!loading && invoices.length === 0 && <p className="muted">No sales to show.</p>}
      {invoices.map((i) => (
        <article key={i.invoiceNo} className="card stack">
          <div className="row">
            <h2>{i.invoiceNo}</h2>
            <span className={`tag ${i.status.toLowerCase()}`}>{i.status}</span>
          </div>
          <div className="muted">{i.customerName} · {new Date(i.date).toLocaleString(brand.locale)}</div>
          <ul>
            {i.lines.map((l) => (
              <li key={l.id} className="row"><span>{l.quantity} × {l.itemName}</span><span>{formatMoney(l.totalPrice, brand)}</span></li>
            ))}
          </ul>
          {i.comments && <div className="muted">{i.comments}</div>}
          <div className="row total"><span>Total</span><strong>{formatMoney(i.total, brand)}</strong></div>
          {i.status !== 'Voided' && (
            <div className="row start">
              {i.status === 'Reserved' && <button className="primary" disabled={busy === i.invoiceNo} onClick={() => void update(i.invoiceNo, 'Paid')}>Mark as paid</button>}
              {role !== 'staff' && <button disabled={busy === i.invoiceNo} onClick={() => void update(i.invoiceNo, 'Voided')}>Void</button>}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
