import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import shop from '@shop';
import { attention, onlineSummary, PERIODS, periodRange, summary, type Period, type Range } from '../core/dashboard';
import { dayKey } from '../core/finance';
import { groupInvoices, today } from '../core/sales';
import { listItems, listSales } from '../data/api';
import { listExpenses, loadConsignment } from '../data/finance';
import { listOrders } from '../data/orders';
import { loadPageConfig } from '../data/pages';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { readDevice, writeDevice } from '../ui/device';
import { amount } from '../ui/money';
import { Stat, Status } from '../ui/Status';
import { useLoad } from '../ui/use-load';
import { Attention } from './dashboard/Attention';
import { Trend } from './dashboard/Trend';

const SECTIONS = [
  ['actions', 'Quick actions'],
  ['numbers', 'Main numbers'],
  ['money', 'Business summary and online store'],
  ['activity', 'Trend, top sellers and recent sales'],
] as const;
type Section = (typeof SECTIONS)[number][0];

const greeting = (hour = new Date().getHours()) => (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
const showDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(shop.locale, { month: 'short', day: 'numeric', year: 'numeric' });
const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export function Home() {
  const { flags, role } = useApp();
  const manager = role !== 'cashier';

  // Only asks for what this person's screens use.
  const load = useCallback(async () => {
    if (!flags.dashboard) return null;
    const [items, sales, expenses, orders, consignment, page] = await Promise.all([
      flags.inventory ? listItems() : [],
      flags.sales ? listSales() : [],
      flags.expenses ? listExpenses() : [],
      flags.sales ? listOrders() : [],
      manager && flags.consignment ? loadConsignment() : { settlements: [], items: [], defaults: {} },
      manager && flags.storefront ? loadPageConfig() : undefined,
    ]);
    return { items, invoices: groupInvoices(sales), expenses, orders, consignment, page };
  }, [flags, manager]);
  const { data, error, reload } = useLoad(load);

  useEffect(() => {
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void reload(), 300000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const [usual, setUsual] = useState<Period>(() => {
    const saved = readDevice<string>('period', 'daily');
    return PERIODS.some(([p]) => p === saved && p !== 'custom') ? (saved as Period) : 'daily';
  });
  const [period, setPeriod] = useState<Period>(usual);
  const [custom, setCustom] = useState<Range>({ from: today(), to: today() });
  const [hidden, setHidden] = useState(() => readDevice<Section[]>('hiddenSections', []));
  const show = (section: Section) => !hidden.includes(section);

  const range = period === 'custom' ? custom : periodRange(period, today());
  const name = PERIODS.find(([p]) => p === period)![1];
  const banner = (
    <Banner title={`${greeting()}!`}>{new Date().toLocaleDateString(shop.locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</Banner>
  );
  const actions = (
    <div className="filters">
      {flags.pos && <Link className="button accent" to="/pos">New sale</Link>}
      {flags.inventory && <Link className="button" to="/inventory?add=1">Add product</Link>}
      {flags.expenses && <Link className="button" to="/expenses?add=1">Add expense</Link>}
      {flags.inventory && <Link className="button" to="/inventory?import=1">Import items</Link>}
    </div>
  );

  if (!flags.dashboard) return <>{banner}{actions}</>;

  const figures = data && summary(data.invoices, data.expenses, data.items, range, data.consignment);
  const online = data && figures && onlineSummary(data.orders, range, figures.revenue);
  const reminders = data && attention({
    items: flags.inventory ? data.items : undefined,
    invoices: flags.sales ? data.invoices : undefined,
    orders: flags.sales ? data.orders : undefined,
    page: data.page,
    money: amount,
  });

  return (
    <>
      {banner}
      {show('actions') && actions}
      <Status error={error} loading={!data} onRetry={reload} />
      {data && figures && online && reminders && (
        <>
          <Attention list={reminders} />
          <div className="filters">
            <select aria-label="Dates shown" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
              {PERIODS.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            </select>
            {period === 'custom' && (
              <>
                <input type="date" aria-label="From" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ from: e.target.value, to: e.target.value > custom.to ? e.target.value : custom.to })} />
                <input type="date" aria-label="To" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ from: e.target.value < custom.from ? e.target.value : custom.from, to: e.target.value })} />
              </>
            )}
            {period !== 'custom' && period !== usual && (
              <button type="button" onClick={() => { setUsual(period); writeDevice('period', period); }}>Open with this</button>
            )}
          </div>
          <p className="muted">{range.from === range.to ? showDay(range.from) : `${showDay(range.from)} to ${showDay(range.to)}`}</p>

          {show('numbers') && (
            <div className="grid stats">
              {flags.sales && <Stat label={`Sales, ${name.toLowerCase()}`} value={amount(figures.revenue)} note={count(figures.paidOrders, 'paid sale')} />}
              {flags.expenses && <Stat label={`Expenses, ${name.toLowerCase()}`} value={amount(figures.expenses)} note={count(figures.expenseCount, 'entry', 'entries')} />}
              {flags.inventory && <Stat label="Items in stock" value={String(figures.stockUnits)} note={`${figures.low} low, ${figures.soldOut} sold out`} />}
              {flags.sales && <Stat label="Unpaid sales" value={String(figures.unpaid.count)} note={`${amount(figures.unpaid.total)} to collect`} />}
            </div>
          )}

          {show('money') && (
            <div className="grid">
              {manager && flags.reports && (
                <section className="card">
                  <h2>Business summary</h2>
                  <dl>
                    <dt>Revenue</dt><dd>{amount(figures.revenue)}</dd>
                    <dt>Cost of goods</dt><dd>{amount(figures.cost)}</dd>
                    <dt>Expenses</dt><dd>{amount(figures.expenses)}</dd>
                    <dt className="total">Net profit</dt><dd className={figures.net < 0 ? 'total error' : 'total success'}>{amount(figures.net)}</dd>
                    <dt>Net margin</dt><dd>{figures.margin.toFixed(1)}%</dd>
                  </dl>
                  <Link to="/reports">View reports</Link>
                </section>
              )}
              {flags.sales && flags.storefront && (
                <section className="card">
                  <h2>Online store</h2>
                  <dl>
                    <dt>Waiting for you</dt><dd>{online.pending}</dd>
                    <dt>To pack or ship</dt><dd>{online.fulfilling}</dd>
                    <dt>Online sales</dt><dd>{amount(online.sales)}</dd>
                    <dt>Finished orders</dt><dd>{online.count}</dd>
                  </dl>
                  {figures.revenue > 0 && (
                    <div>
                      <progress max={100} value={online.share} aria-label="Share of sales from the online store" />
                      <small className="muted">Online {online.share}%, in store {100 - online.share}%</small>
                    </div>
                  )}
                  <Link to="/orders">View online orders</Link>
                </section>
              )}
            </div>
          )}

          {show('activity') && flags.sales && (
            <div className="grid">
              <Trend invoices={data.invoices} />
              <section className="card">
                <h2>Top sellers</h2>
                {!figures.topItems.length && <p className="muted">No paid sales in these dates.</p>}
                <ul>
                  {figures.topItems.slice(0, 5).map((t) => (
                    <li key={t.name}>
                      <span>{t.name} <small className="muted">× {t.count}</small></span>
                      <strong>{amount(t.revenue)}</strong>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="card">
                <h2>Recent sales</h2>
                {!data.invoices.length && <p className="muted">No sales yet.</p>}
                <ul>
                  {data.invoices.filter((i) => i.status !== 'Voided').slice(0, 6).map((i) => (
                    <li key={i.invoiceNo}>
                      <span>{i.customerName} <small className="muted">{showDay(dayKey(i.date))}, {i.status}</small></span>
                      <strong>{amount(i.total)}</strong>
                    </li>
                  ))}
                </ul>
                <Link to="/sales">View all sales</Link>
              </section>
            </div>
          )}

          <details className="card">
            <summary>Choose what to show</summary>
            {SECTIONS.map(([key, text]) => (
              <label className="check" key={key}>
                <input
                  type="checkbox"
                  checked={show(key)}
                  onChange={(e) => {
                    const next = e.target.checked ? hidden.filter((s) => s !== key) : [...hidden, key];
                    setHidden(next);
                    writeDevice('hiddenSections', next);
                  }}
                />
                {text}
              </label>
            ))}
          </details>
        </>
      )}
    </>
  );
}
