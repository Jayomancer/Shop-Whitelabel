import { useEffect, useState, type FormEvent } from 'react';
import { dayKey, orderCounts } from '../core/finance';
import type { Item } from '../core/items';
import { batchPayload, batchProblem, FACEBOOK_URL, isBlankRow, liveRow, liveSettings, type LiveRow, type LiveSettings } from '../core/live';
import { groupInvoices, priceLine, today, toStoredDate, type DiscountType } from '../core/sales';
import { listCustomerNames, listItems, listSales } from '../data/api';
import { recordBatch, saveLiveSettings } from '../data/live';
import { loadPageConfig } from '../data/pages';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { amount } from '../ui/money';
import { Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { BundleDialog } from './BundleDialog';
import { DateInput } from '../ui/DateInput';
import { NamePicker } from '../ui/NamePicker';
import { showDate } from '../core/dates';

const BATCH_KEY = 'live-batch';

/** Rows being typed survive switching tabs or refreshing. */
function savedRows(): LiveRow[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(BATCH_KEY) ?? '[]');
    if (Array.isArray(value) && value.length) return (value as LiveRow[]).map((r) => ({ ...r, price: r.price ?? NaN }));
  } catch {
    /* start empty */
  }
  return [liveRow()];
}

async function load() {
  const [items, customers, sales, config] = await Promise.all([listItems(), listCustomerNames(), listSales(), loadPageConfig()]);
  return { items, customers, sales, config };
}

const label = (i: Item) => `${i.name} (${i.sku})`;
const num = (n: number) => (Number.isNaN(n) ? '' : n);

export function Live() {
  const { role } = useApp();
  const { data, error, reload } = useLoad(load);
  const [tab, setTab] = useState<'entry' | 'sales' | 'video'>('entry');
  return (
    <>
      <Banner title="Live selling">Enter what people claimed during your live stream.</Banner>
      <div className="filters" role="group" aria-label="Section">
          {([['entry', 'New batch'], ['sales', 'Live sales'], ...(role !== 'cashier' ? ([['video', 'Facebook Live']] as const) : [])] as const).map(([key, name]) => (
            <button key={key} className={tab === key ? 'primary' : ''} aria-pressed={tab === key} onClick={() => setTab(key)}>{name}</button>
          ))}
      </div>
      <Status error={error} loading={!data} onRetry={reload} />
      {data && tab === 'entry' && <Entry items={data.items} customers={data.customers} count={orderCounts(groupInvoices(data.sales))} reload={reload} />}
      {data && tab === 'sales' && <LiveSales sales={data.sales} />}
      {data && tab === 'video' && <Video initial={liveSettings(data.config)} reload={reload} />}
    </>
  );
}

function Entry({ items, customers, count, reload }: { items: Item[]; customers: string[]; count: (name: string) => string; reload: () => Promise<void> }) {
  const [rows, setRows] = useState(savedRows);
  const [date, setDate] = useState(today);
  const { busy, message, run } = useAction();
  const [saved, setSaved] = useState<string[]>([]);
  const [bundling, setBundling] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(BATCH_KEY, JSON.stringify(rows));
    } catch {
      /* private browsing: kept in memory only */
    }
  }, [rows]);

  const inStock = items.filter((i) => i.stock > 0);
  const set = (index: number, patch: Partial<LiveRow>) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  /** Picking from the list links the stock item; anything else is a free-text item. */
  function pick(index: number, typed: string) {
    const item = inStock.find((i) => label(i) === typed || i.sku.toLowerCase() === typed.trim().toLowerCase());
    set(index, item ? { sku: item.sku, itemName: item.name, price: Number(item.price) } : { sku: '', itemName: typed });
  }
  const total = rows.reduce((sum, r) => sum + (r.price >= 0 ? priceLine({ quantity: 1, unitPrice: r.price, discountType: r.discountType, discountValue: r.discountValue }).total : 0), 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setSaved([]);
    await run(async () => {
      // Check against fresh stock; the database checks again while saving.
      const fresh = await listItems();
      const problem = batchProblem(rows, fresh);
      if (problem) throw new Error(problem);
      const invoices = await recordBatch(batchPayload(rows, fresh), toStoredDate(date));
      setSaved(invoices);
      setRows([liveRow()]);
      await reload();
    }, 'Batch saved.');
  }

  return (
    <>
    <form className="stack" onSubmit={submit}>
      <label>Live date<DateInput required value={date} onChange={setDate} /></label>
      <datalist id="live-items">{inStock.map((i) => <option key={i.sku} value={label(i)} />)}</datalist>
      <ol className="stack plain">
        {rows.map((r, i) => (
          <li className="card" key={i}>
            <div className="row">
              <h3>Row {i + 1}{r.sku && <span className="tag">{r.sku}</span>}</h3>
              {rows.length > 1 && <button type="button" onClick={() => setRows(rows.filter((_, x) => x !== i))}>Remove</button>}
            </div>
            <div className="fields">
              <NamePicker label="Customer" options={customers} note={count} value={r.customer} onChange={(customer) => set(i, { customer })} />
              <label>Item<input list="live-items" maxLength={200} value={r.itemName} onChange={(e) => pick(i, e.target.value)} /></label>
              <label>Price<input type="number" min="0" step="0.01" value={num(r.price)} onChange={(e) => set(i, { price: e.target.valueAsNumber })} /></label>
              <label>Live code<input maxLength={40} value={r.liveCode} onChange={(e) => set(i, { liveCode: e.target.value })} /></label>
              <label>2nd miner<input maxLength={120} value={r.secondMiner} onChange={(e) => set(i, { secondMiner: e.target.value })} /></label>
              <label>
                Discount
                <select value={r.discountType} onChange={(e) => set(i, { discountType: e.target.value as DiscountType, discountValue: 0 })}>
                  <option value="none">None</option>
                  <option value="fixed">Amount</option>
                  <option value="percent">Percent</option>
                </select>
              </label>
              {r.discountType !== 'none' && <label>{r.discountType === 'fixed' ? 'Amount off' : 'Percent off'}<input type="number" min="0" step="0.01" max={r.discountType === 'percent' ? 100 : undefined} value={num(r.discountValue)} onChange={(e) => set(i, { discountValue: e.target.valueAsNumber })} /></label>}
            </div>
          </li>
        ))}
      </ol>
      <div className="row">
        <button type="button" onClick={() => setRows([...rows, liveRow(rows.at(-1)?.liveCode)])}>Add row</button>
        <button type="button" onClick={() => setBundling(true)}>Add bundle</button>
        <span className="total">Total {amount(total)}</span>
      </div>
      <Status message={message} />
      {saved.length > 0 && <p className="muted">Reserved invoices: {saved.join(', ')}. Mark them paid under Sales.</p>}
      <button className="accent" disabled={busy}>{busy ? 'Saving…' : 'Save batch'}</button>
    </form>
    {bundling && (
      <BundleDialog count={count}
        items={inStock.filter((i) => !rows.some((r) => r.sku === i.sku))}
        customers={customers}
        liveCode={rows.at(-1)?.liveCode ?? ''}
        onClose={() => setBundling(false)}
        onAdd={(added) => {
          // Empty rows make way for the bundle.
          setRows([...rows.filter((r) => !isBlankRow(r)), ...added]);
          setBundling(false);
        }}
      />
    )}
    </>
  );
}

function LiveSales({ sales }: { sales: Awaited<ReturnType<typeof listSales>> }) {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const invoices = groupInvoices(sales.filter((s) => s.txMode === 'Live' && dayKey(s.date).startsWith(month)));
  return (
    <div className="stack">
      <label>Month<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
      {!invoices.length && <p className="muted">No live sales in this month.</p>}
      <ul className="stack">
        {invoices.map((inv) => (
          <li className="card" key={inv.invoiceNo}>
            <div className="row">
              <strong>{inv.customerName}</strong>
              <span><span className="tag">{inv.status}</span> <span className="price">{amount(inv.total)}</span></span>
            </div>
            <small className="muted">{inv.invoiceNo}, {showDate(inv.date)}</small>
            <ul>
              {inv.rows.map((r) => (
                <li key={r.id}>
                  <span>{r.itemName}<small className="muted"> {[r.liveCode && `code ${r.liveCode}`, r.secondMiner && `2nd miner ${r.secondMiner}`].filter(Boolean).join(', ')}</small></span>
                  <span>{amount(r.totalPrice)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Video({ initial, reload }: { initial: LiveSettings; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState(initial);
  const { busy, message, run } = useAction();
  const set = (patch: Partial<LiveSettings>) => setDraft((d) => ({ ...d, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const url = draft.url.trim();
    await run(async () => {
      if (url && !FACEBOOK_URL.test(url)) throw new Error('Paste a Facebook link that starts with https://');
      if (draft.on && !url) throw new Error('Paste the link of your live video first.');
      await saveLiveSettings({ ...draft, url });
      await reload();
    }, draft.on ? 'Saved. The Live button now shows on your public pages.' : 'Saved.');
  }

  return (
    <form className="card" onSubmit={submit}>
      <label>Facebook Live video link<input type="url" maxLength={500} placeholder="https://www.facebook.com/..." value={draft.url} onChange={(e) => set({ url: e.target.value })} /></label>
      <label>Button text<input maxLength={80} placeholder="LIVE NOW — tap to watch" value={draft.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={draft.on} onChange={(e) => set({ on: e.target.checked })} />Show the Live button to visitors now</label>
      <label className="check"><input type="checkbox" checked={draft.feed} onChange={(e) => set({ feed: e.target.checked })} />Show your Facebook page posts on the home page</label>
      <small className="muted">The posts use the Facebook link set under Page design. These changes are published right away.</small>
      <Status message={message} />
      <button className="primary" disabled={busy}>Save</button>
    </form>
  );
}
