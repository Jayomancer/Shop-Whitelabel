import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banner } from '../components/Banner';
import { Stat } from '../components/Stat';
import { Thumb } from '../components/Thumb';
import { salesSummary, stockSummary, type Period } from '../domain/dashboard';
import { groupInvoices } from '../domain/pricing';
import type { Item, SaleRow } from '../domain/types';
import { listItems, listSales } from '../lib/api';
import { useApp } from '../lib/app-context';
import { formatMoney } from '../lib/brand';
import { useLoad } from '../lib/use-load';

const EMPTY: { items: Item[]; sales: SaleRow[] } = { items: [], sales: [] };
const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
];

export function Dashboard() {
  const { brand, flags } = useApp();
  const load = useCallback(
    async () => {
      const [items, sales] = await Promise.all([listItems(), flags.sales ? listSales() : Promise.resolve([])]);
      return { items, sales };
    },
    [flags.sales],
  );
  const { data, error, loading } = useLoad(load, EMPTY);
  const [period, setPeriod] = useState<Period>('today');
  const now = new Date();
  const sales = salesSummary(data.sales, period, now);
  const stock = stockSummary(data.items, brand.lowStockAt);
  const recent = groupInvoices(data.sales).slice(0, 5);
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  // A dash while loading or after an error, so an empty total is never mistaken for a real zero.
  const show = (value: string) => (loading || error ? '–' : value);

  return (
    <section className="stack">
      <Banner icon="👋" title={greeting} subtitle={now.toLocaleDateString(brand.locale, { dateStyle: 'full' })}>
        {flags.pos && <Link className="button on-banner" to="/pos">🛒 New sale</Link>}
      </Banner>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="quick">
        {flags.pos && <Link to="/pos"><span aria-hidden="true">🛒</span><span><strong>New sale</strong><small className="muted">Start a transaction</small></span></Link>}
        {flags.inventory && <Link to="/inventory" state={{ addItem: true }}><span aria-hidden="true">📦</span><span><strong>Add product</strong><small className="muted">Add an inventory item</small></span></Link>}
        {flags.sales && <Link to="/sales"><span aria-hidden="true">🧾</span><span><strong>View sales</strong><small className="muted">Invoices and payments</small></span></Link>}
      </div>

      {flags.sales && (
        <div className="chips" role="group" aria-label="Date filter">
          {PERIODS.map((p) => (
            <button key={p.value} aria-pressed={period === p.value} onClick={() => setPeriod(p.value)}>{p.label}</button>
          ))}
        </div>
      )}

      <div className="stats">
        {flags.sales && <Stat icon="💰" label="Paid sales" value={show(formatMoney(sales.paidTotal, brand))} note={show(count(sales.paidCount, 'invoice'))} />}
        {flags.sales && <Stat icon="⏳" label="Unpaid" value={show(formatMoney(sales.unpaidTotal, brand))} note={show(count(sales.unpaidCount, 'invoice'))} />}
        <Stat icon="📦" label="Items in stock" value={show(String(stock.units))} note={show(count(data.items.length, 'product'))} />
        <Stat icon="⚠️" label="Low stock" value={show(String(stock.low.length))} note={`${brand.lowStockAt} or fewer`} />
      </div>

      <div className="columns">
        {flags.sales && (
          <div className="card stack">
            <div><span className="eyebrow">Latest</span><h2>Recent sales</h2></div>
            {!loading && !error && recent.length === 0 && <p className="muted">No sales yet.</p>}
            <ul>
              {recent.map((i) => (
                <li key={i.invoiceNo} className="list-row">
                  <span className="grow"><strong>{i.customerName}</strong><small className="muted">{i.invoiceNo}</small></span>
                  <span className={`tag ${i.status.toLowerCase()}`}>{i.status}</span>
                  <strong>{formatMoney(i.total, brand)}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="card stack">
          <div><span className="eyebrow">Restock</span><h2>Low stock</h2></div>
          {!loading && !error && stock.low.length === 0 && <p className="muted">Nothing is running low.</p>}
          <ul>
            {stock.low.slice(0, 5).map((i) => (
              <li key={i.sku} className="list-row">
                <Thumb src={i.imageUrl} name={i.name} />
                <span className="grow"><strong>{i.name}</strong><small className="muted">{i.sku}</small></span>
                <span className={`tag ${i.stock === 0 ? 'voided' : 'reserved'}`}>{i.stock} left</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
