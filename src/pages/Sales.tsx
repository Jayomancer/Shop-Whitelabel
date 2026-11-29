import { useState } from 'react';
import { Banner } from '../components/Banner';
import { Stat } from '../components/Stat';
import { groupInvoices, roundMoney } from '../domain/pricing';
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

  const all = groupInvoices(rows);
  const totalOf = (status: SaleStatus) => {
    const list = all.filter((i) => i.status === status);
    return { value: loading || error ? '–' : formatMoney(roundMoney(list.reduce((n, i) => n + i.total, 0)), brand), note: `${list.length} invoice${list.length === 1 ? '' : 's'}` };
  };
  const invoices = all.filter(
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
      <Banner icon="🧾" title="Sales" subtitle="Invoices and payments" />
      <div className="stats">
        <Stat icon="✅" label="Paid" {...totalOf('Paid')} />
        <Stat icon="⏳" label="Unpaid" {...totalOf('Reserved')} />
      </div>
      <input type="search" placeholder="Search invoice, customer or item" aria-label="Search sales" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="chips" role="group" aria-label="Filter by status">
        {(['All', 'Paid', 'Reserved', 'Voided'] as const).map((s) => (
          <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>{s}</button>
        ))}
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
