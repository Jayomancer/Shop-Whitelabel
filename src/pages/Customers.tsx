import { useState, type FormEvent } from 'react';
import shop from '@shop';
import { CUSTOMER_FILTERS, customerMatches, customerOverview, dialNumber, statsFor, type CustomerFilter } from '../core/expenses-view';
import { customerRows } from '../core/exports';
import { customerKey, customerStats, type Customer } from '../core/finance';
import { matches } from '../core/format';
import { groupInvoices, type Invoice } from '../core/sales';
import { listSales } from '../data/api';
import { deleteCustomer, listCustomers, saveCustomer } from '../data/finance';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { downloadCsv } from '../ui/download';
import { amount } from '../ui/money';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';

async function load() {
  const [customers, rows] = await Promise.all([listCustomers(), listSales()]);
  const invoices = groupInvoices(rows);
  return { customers, invoices, stats: customerStats(invoices) };
}

const EMPTY: Customer = { name: '', phone: '', email: '', address: '', notes: '' };
const SORTS = { name: 'Name', paid: 'Highest spending', unpaid: 'Highest unpaid', orders: 'Most orders', last: 'Latest purchase' } as const;
const day = (value: string) => new Date(value).toLocaleDateString(shop.locale);

export function Customers() {
  const { flags } = useApp();
  const { data, error, reload } = useLoad(load);
  const { busy, message, run, clear } = useAction();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<keyof typeof SORTS>('name');
  const [limit, setLimit] = useState(50);
  const [open, setOpen] = useState<{ original: string | null; draft: Customer } | null>(null);

  const [filter, setFilter] = useState<CustomerFilter>('all');
  const stats = (c: Customer) => statsFor(data?.stats ?? new Map(), c);
  const overview = data && customerOverview(data.customers, data.stats);
  const shown = (data?.customers ?? [])
    .filter((c) => matches(query, c.name, c.phone, c.email) && customerMatches(filter, stats(c)))
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : sort === 'last' ? stats(b).last.localeCompare(stats(a).last) : stats(b)[sort] - stats(a)[sort],
    );
  const history: Invoice[] = open?.original ? data!.invoices.filter((i) => customerKey(i.customerName) === customerKey(open.original!)) : [];
  const set = (patch: Partial<Customer>) => setOpen((o) => o && { ...o, draft: { ...o.draft, ...patch } });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await run(() => saveCustomer(open!.draft, open!.original), 'Customer saved.')) setOpen(null);
    await reload();
  }

  async function remove(name: string) {
    if (!window.confirm(`Delete ${name}? Their past sales are kept.`)) return;
    if (await run(() => deleteCustomer(name), `${name} was deleted.`)) setOpen(null);
    await reload();
  }

  return (
    <>
      <Banner title="Customers">{data ? `${data.customers.length} saved` : 'People who buy from you'}</Banner>
      {overview && (
        <div className="grid stats">
          <Stat label="Customers" value={String(overview.counts.all)} note={`${overview.counts.repeat} repeat ${overview.counts.repeat === 1 ? 'buyer' : 'buyers'}`} />
          <Stat label="Unpaid balances" value={amount(overview.owed)} note={`${overview.counts.unpaid} ${overview.counts.unpaid === 1 ? 'customer still owes' : 'customers still owe'}`} />
          <Stat label="Top customer" value={overview.top?.name ?? 'None yet'} note={overview.top ? `${amount(overview.top.paid)} paid in total` : 'No paid orders yet'} />
        </div>
      )}
      {overview && (
        <div className="filters" role="group" aria-label="Show">
          {(Object.keys(CUSTOMER_FILTERS) as CustomerFilter[]).map((f) => (
            <button key={f} className={filter === f ? 'primary' : ''} aria-pressed={filter === f} onClick={() => { setFilter(f); setLimit(50); }}>
              {CUSTOMER_FILTERS[f]} ({overview.counts[f]})
            </button>
          ))}
        </div>
      )}
      <div className="filters">
        <input type="search" aria-label="Search customers" placeholder="Search name, phone or email" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
          {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {flags.exports && <button disabled={!shown.length} onClick={() => downloadCsv('customers', customerRows(shown, data!.stats))}>Download</button>}
        <button className="primary" onClick={() => setOpen({ original: null, draft: EMPTY })}>Add customer</button>
      </div>
      <Status message={open ? null : message} error={error} loading={!data} onRetry={reload} />
      {data && !shown.length && <p className="muted">{data.customers.length ? 'No customers match your search or filter.' : 'No customers yet. They are added when you save a sale.'}</p>}
      <ul className="stack">
        {shown.slice(0, limit).map((c) => {
          const s = stats(c);
          return (
            <li className="card invoice" key={c.name}>
              <div>
                <strong>{c.name}</strong>
                <small className="muted">
                  {dialNumber(c.phone) ? <a href={`tel:${dialNumber(c.phone)}`}>{c.phone}</a> : c.phone}
                  {c.phone && c.email && ', '}
                  {c.email}
                  {!c.phone && !c.email && 'No contact details'}
                </small>
                <small>{s.orders} {s.orders === 1 ? 'order' : 'orders'}{s.last && `, last on ${day(s.last)}`}</small>
              </div>
              {s.unpaid > 0 && <span className="tag ready">{amount(s.unpaid)} unpaid</span>}
              <span className="price">{amount(s.paid)}</span>
              <button onClick={() => setOpen({ original: c.name, draft: c })}>Open</button>
            </li>
          );
        })}
      </ul>
      {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more</button>}
      {open && (
        <Dialog title={open.original ?? 'Add customer'} onClose={() => { clear(); setOpen(null); }}>
          <form className="stack" onSubmit={submit}>
            <label>Name<input required maxLength={120} value={open.draft.name} onChange={(e) => set({ name: e.target.value })} /></label>
            <div className="fields">
              <label>Phone<input type="tel" maxLength={40} value={open.draft.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
              <label>Email<input type="email" maxLength={120} value={open.draft.email} onChange={(e) => set({ email: e.target.value })} /></label>
            </div>
            <label>Address<input maxLength={300} value={open.draft.address} onChange={(e) => set({ address: e.target.value })} /></label>
            <label>Notes<textarea rows={3} maxLength={1000} value={open.draft.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
            <Status message={message?.bad ? message : null} />
            <div className="actions">
              {open.original && <button type="button" className="danger" disabled={busy} onClick={() => void remove(open.original!)}>Delete</button>}
              <button className="primary" disabled={busy}>Save</button>
            </div>
          </form>
          {open.original && (
            <div className="stack">
              <h2>Purchases</h2>
              {!history.length && <p className="muted">No purchases yet.</p>}
              <ul className="stack">
                {history.map((i) => (
                  <li className="entry row" key={i.invoiceNo}>
                    <span>{i.invoiceNo}, {day(i.date)} <small className="muted">{i.rows.map((r) => `${r.quantity} × ${r.itemName}`).join(', ')}</small></span>
                    <span><span className="tag">{i.status}</span> {amount(i.total)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
