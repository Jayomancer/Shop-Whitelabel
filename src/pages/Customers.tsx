import { useCallback, useState, type FormEvent } from 'react';
import { CUSTOMER_FILTERS, CUSTOMER_SORTS, customerMatches, customerOverview, sortCustomers, statsFor, type CustomerFilter, type CustomerSort } from '../core/expenses-view';
import { customerRows } from '../core/exports';
import { customerKey, customerStats, type Customer } from '../core/finance';
import { errorText, matches } from '../core/format';
import { groupInvoices, type Invoice } from '../core/sales';
import { listSales } from '../data/api';
import { deleteCustomer, listCustomers, saveCustomer } from '../data/finance';
import { loadReceiptInfo, type ReceiptInfo } from '../data/settings';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { downloadCsv } from '../ui/download';
import { MenuIcon } from '../ui/MenuIcon';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Receipt } from '../ui/Receipt';
import { SearchBox } from '../ui/SearchBox';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { CustomerList } from './customers/CustomerList';
import { CustomerProfile } from './customers/CustomerProfile';
import { InvoiceView } from './sales/InvoiceView';

async function load() {
  const [customers, rows] = await Promise.all([listCustomers(), listSales()]);
  const invoices = groupInvoices(rows);
  return { customers, invoices, stats: customerStats(invoices) };
}

const EMPTY: Customer = { name: '', phone: '', email: '', address: '', notes: '' };

export function Customers() {
  const { flags } = useApp();
  const { data, error, reload } = useLoad(load);
  const { busy, message, run, clear } = useAction();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [order, setOrder] = useState<{ sort: CustomerSort; reversed: boolean }>({ sort: 'name', reversed: false });
  const [limit, setLimit] = useState(50);
  const [viewing, setViewing] = useState<string | null>(null);
  const [form, setForm] = useState<{ original: string | null; draft: Customer } | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [receipt, setReceipt] = useState<{ invoice: Invoice; info: ReceiptInfo | null } | null>(null);
  const [printProblem, setPrintProblem] = useState('');
  const donePrinting = useCallback(() => setReceipt(null), []);

  const stats = data?.stats ?? new Map();
  const overview = data && customerOverview(data.customers, data.stats);
  const found = (data?.customers ?? []).filter((c) => matches(query, c.name, c.phone, c.email, c.address, c.notes));
  const shown = sortCustomers(found.filter((c) => customerMatches(filter, statsFor(stats, c))), stats, order.sort, order.reversed);
  const profile = data?.customers.find((c) => c.name === viewing);
  const history = profile ? data!.invoices.filter((i) => customerKey(i.customerName) === customerKey(profile.name)) : [];
  const set = (patch: Partial<Customer>) => setForm((f) => f && { ...f, draft: { ...f.draft, ...patch } });

  function edit(customer: Customer | null) {
    clear();
    setViewing(null);
    setForm({ original: customer?.name ?? null, draft: customer ?? EMPTY });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await run(() => saveCustomer(form!.draft, form!.original), 'Customer saved.')) setForm(null);
    await reload();
  }

  async function remove(name: string) {
    if (!window.confirm(`Delete ${name}? Their past sales are kept.`)) return;
    if (await run(() => deleteCustomer(name), `${name} was deleted.`)) setForm(null);
    await reload();
  }

  function print(chosen: Invoice) {
    setPrintProblem('');
    void loadReceiptInfo(chosen.customerName).then((info) => setReceipt({ invoice: chosen, info }), (e) => setPrintProblem(errorText(e)));
  }

  return (
    <>
      <Banner
        title="Customers"
        actions={
          <>
            {flags.exports && <button type="button" className="button with-icon" disabled={!shown.length} onClick={() => downloadCsv('customers', customerRows(shown, data!.stats))}><MenuIcon name="download" />Download</button>}
            <button type="button" className="button" onClick={() => edit(null)}>Add customer</button>
          </>
        }
      >
        {data ? `${data.customers.length} saved` : 'People who buy from you'}
      </Banner>
      {overview && (
        <div className="grid stats compact-stats">
          <Stat label="Customers" value={String(overview.counts.all)} note={`${overview.counts.repeat} repeat ${overview.counts.repeat === 1 ? 'buyer' : 'buyers'}`} />
          <Stat label="Total paid" value={amount(overview.paid)} note="From saved customers" />
          <Stat label="Still to collect" value={amount(overview.owed)} note={`${overview.counts.unpaid} ${overview.counts.unpaid === 1 ? 'customer owes' : 'customers owe'}`} />
          <Stat label="Top customer" value={overview.top?.name ?? 'None yet'} note={overview.top ? `${amount(overview.top.paid)} paid` : 'No paid orders yet'} />
        </div>
      )}
      <div className="filters cust-bar">
        <SearchBox label="Search customers" placeholder="Search name, phone, email, address or notes" value={query} onChange={(text) => { setQuery(text); setLimit(50); }} />
        <select aria-label="Sort by" value={order.sort} onChange={(e) => setOrder({ sort: e.target.value as CustomerSort, reversed: false })}>
          {Object.entries(CUSTOMER_SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      <div className="status-chips" role="group" aria-label="Show">
        {(Object.keys(CUSTOMER_FILTERS) as CustomerFilter[]).map((f) => (
          <button type="button" key={f} aria-pressed={filter === f} onClick={() => { setFilter(f); setLimit(50); }}>
            {CUSTOMER_FILTERS[f]}
            <span>{found.filter((c) => customerMatches(f, statsFor(stats, c))).length}</span>
          </button>
        ))}
      </div>
      <Status message={form ? null : message} error={error || printProblem} loading={!data} onRetry={error ? reload : undefined} />
      {data && !shown.length && (
        <div className="card sales-none">
          <strong>{data.customers.length ? 'No customers match.' : 'No customers yet.'}</strong>
          {!data.customers.length && <small className="muted">They are added when you save a sale, or with Add customer.</small>}
        </div>
      )}
      {shown.length > 0 && (
        <CustomerList
          customers={shown.slice(0, limit)}
          stats={stats}
          sort={order.sort}
          reversed={order.reversed}
          onSort={(sort) => setOrder((now) => ({ sort, reversed: now.sort === sort && !now.reversed }))}
          onView={(c) => setViewing(c.name)}
          onEdit={edit}
        />
      )}
      {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more ({shown.length - limit} left)</button>}
      {profile && !invoice && (
        <CustomerProfile customer={profile} stats={statsFor(stats, profile)} history={history} onClose={() => setViewing(null)} onEdit={() => edit(profile)} onInvoice={setInvoice} />
      )}
      {invoice && (
        <InvoiceView
          invoice={invoice}
          onClose={() => setInvoice(null)}
          onPrint={() => {
            print(invoice);
            setInvoice(null);
            setViewing(null);
          }}
        />
      )}
      {form && (
        <Dialog title={form.original ? `Edit ${form.original}` : 'Add customer'} onClose={() => { clear(); setForm(null); }}>
          <form className="stack" onSubmit={submit}>
            <label>Name<input required maxLength={120} value={form.draft.name} onChange={(e) => set({ name: e.target.value })} /></label>
            <div className="fields">
              <label>Phone<input type="tel" maxLength={40} value={form.draft.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
              <label>Email<input type="email" maxLength={120} value={form.draft.email} onChange={(e) => set({ email: e.target.value })} /></label>
            </div>
            <label>Address<input maxLength={300} value={form.draft.address} onChange={(e) => set({ address: e.target.value })} /></label>
            <label>Notes<textarea rows={3} maxLength={1000} value={form.draft.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
            <Status message={message?.bad ? message : null} />
            <div className="actions">
              {form.original && <button type="button" className="danger" disabled={busy} onClick={() => void remove(form.original!)}>Delete</button>}
              <button className="primary" disabled={busy}>Save</button>
            </div>
          </form>
        </Dialog>
      )}
      {receipt && <Print onDone={donePrinting}><Receipt {...receipt} /></Print>}
    </>
  );
}
