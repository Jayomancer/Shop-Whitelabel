import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { attention, onlineSummary, PERIOD_NAMES, PERIODS, periodRange, summary, type Period, type Range } from '../core/dashboard';
import { backupDue, payoutsDue, postPicks, releasingSoon, slowItems, USUAL_DAYS } from '../core/automations';
import { consignRows } from '../core/consign';
import { showDate } from '../core/dates';
import { groupInvoices, today } from '../core/sales';
import { listItems, listSales } from '../data/api';
import { loadAutomations, loadConfirmedTimes } from '../data/automations';
import { listExpenses, loadConsignment } from '../data/finance';
import { listOrders } from '../data/orders';
import { loadPageConfig } from '../data/pages';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { DateInput } from '../ui/DateInput';
import { readDevice, writeDevice } from '../ui/device';
import { amount } from '../ui/money';
import { Status } from '../ui/Status';
import { useLoad } from '../ui/use-load';
import { Activity } from './dashboard/Activity';
import { Attention } from './dashboard/Attention';
import { Customize, hiddenSections, type Section } from './dashboard/Customize';
import { Kpis } from './dashboard/Kpis';
import { Online } from './dashboard/Online';
import { QuickActions } from './dashboard/QuickActions';
import { Snapshot } from './dashboard/Snapshot';

export function Home() {
  const { flags, role } = useApp();
  const manager = role !== 'cashier';

  // Only asks for what this person's screens use.
  const load = useCallback(async () => {
    if (!flags.dashboard) return null;
    const [items, sales, expenses, orders, consignment, page, auto, confirmed] = await Promise.all([
      flags.inventory ? listItems() : [],
      flags.sales ? listSales() : [],
      flags.expenses ? listExpenses() : [],
      flags.sales ? listOrders() : [],
      manager && flags.consignment ? loadConsignment() : { settlements: [], items: [], defaults: {} },
      manager && flags.storefront ? loadPageConfig() : undefined,
      // Reminders use the usual days if the saved ones cannot be read.
      manager && (flags.payoutreminders || flags.slowitems || flags.releaseorders || flags.postpicks || flags.backupreminder) ? loadAutomations().catch(() => ({ days: USUAL_DAYS, drops: {}, posted: {}, backup: today() })) : undefined,
      flags.releaseorders && flags.sales ? loadConfirmedTimes() : null,
    ]);
    return { items, invoices: groupInvoices(sales), expenses, orders, consignment, page,
      releasing: confirmed ? releasingSoon(confirmed, auto?.days.unpaid ?? USUAL_DAYS.unpaid) : 0,
      payouts: auto && flags.payoutreminders && flags.consignment && flags.sales ? payoutsDue(consignRows(sales, consignment), today(), auto.days.payout) : [],
      posts: auto && flags.postpicks && flags.captions && flags.inventory ? postPicks(items, auto.posted, today()).length : 0,
      // An empty shop has nothing to back up yet.
      backup: !!auto && flags.backupreminder && sales.length > 0 && backupDue(auto.backup, today()),
      slow: auto && flags.slowitems && flags.inventory && flags.sales ? slowItems(items, sales, auto.drops, today(), auto.days.slow).filter((s) => s.suggested !== null).length : 0,
    };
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
  const [saved, setSaved] = useState('');
  const [hidden, setHidden] = useState<Section[]>(() => hiddenSections(readDevice<string[]>('hiddenSections', [])));
  const [customizing, setCustomizing] = useState(false);
  const show = (section: Section) => !hidden.includes(section);

  const range = period === 'custom' ? custom : periodRange(period, today());
  const names = PERIOD_NAMES[period];
  const dates = range.from === range.to ? showDate(range.from) : `${showDate(range.from)} to ${showDate(range.to)}`;
  const banner = (
    <Banner
      title="Good day 👋"
      actions={
        <>
          {flags.pos && <Link className="button" to="/pos"><span aria-hidden="true">🛒</span> New sale</Link>}
          {flags.expenses && <Link className="button" to="/expenses?add=1"><span aria-hidden="true">💸</span> Add expense</Link>}
        </>
      }
    >
      {`${new Date().toLocaleDateString('en-US', { weekday: 'long' })}, ${showDate(new Date())}`}
    </Banner>
  );

  if (!flags.dashboard) return <>{banner}<QuickActions flags={flags} /></>;

  const figures = data && summary(data.invoices, data.expenses, data.items, range, data.consignment);
  const online = data && figures && onlineSummary(data.orders, range, figures.revenue);
  const reminders = data && attention({
    items: flags.inventory ? data.items : undefined,
    invoices: flags.sales ? data.invoices : undefined,
    orders: flags.sales ? data.orders : undefined,
    page: data.page,
    releasing: data.releasing,
    payouts: data.payouts,
    slow: data.slow,
    posts: data.posts,
    backup: data.backup,
    money: amount,
  });
  const profit = manager && flags.reports;

  return (
    <>
      {banner}
      <div className="dash">
        <section className="dash-panel dash-dates" aria-label="Date filter">
          <div>
            <p className="dash-eyebrow">Date filter</p>
            <strong>{period === 'custom' ? dates : `${names.short}, ${dates}`}</strong>
            {saved && <small className="success" role="status">{saved}</small>}
          </div>
          <div className="dash-controls">
            <select aria-label="Dates shown" value={period} onChange={(e) => { setPeriod(e.target.value as Period); setSaved(''); }}>
              {PERIODS.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            </select>
            {period !== 'custom' && (
              <button type="button" disabled={period === usual} onClick={() => { setUsual(period); writeDevice('period', period); setSaved(`Dashboard now opens on ${names.short.toLowerCase()}.`); }}>
                <span aria-hidden="true">📌</span> {period === usual ? 'Default' : 'Set as default'}
              </button>
            )}
            <button type="button" onClick={() => setCustomizing(true)}><span aria-hidden="true">⚙️</span> Customize</button>
            {period === 'custom' && (
              <div className="dash-range">
                <DateInput aria-label="From" value={custom.from} max={custom.to} onChange={(day) => day && setCustom({ from: day, to: day > custom.to ? day : custom.to })} />
                <span>to</span>
                <DateInput aria-label="To" value={custom.to} min={custom.from} onChange={(day) => day && setCustom({ from: day < custom.from ? day : custom.from, to: day })} />
              </div>
            )}
          </div>
        </section>

        {show('actions') && <QuickActions flags={flags} />}
        <Status error={error} loading={!data} onRetry={reload} />
        {data && figures && online && reminders && (
          <>
            {show('numbers') && <Kpis figures={figures} owner={names.owner} flags={flags} />}
            {show('online') && flags.sales && flags.storefront && <Online online={online} revenue={figures.revenue} />}
            {show('snapshot') && (
              <div className={profit || flags.sales ? 'dash-split' : 'dash-split single'}>
                {(profit || flags.sales) && <Snapshot figures={figures} invoices={data.invoices} period={names.short} profit={profit} trend={flags.sales} />}
                <Attention list={reminders} />
              </div>
            )}
            {show('activity') && flags.sales && <Activity invoices={data.invoices} range={range} />}
          </>
        )}
      </div>
      {customizing && (
        <Customize
          hidden={hidden}
          onClose={() => setCustomizing(false)}
          onSave={(next) => { setHidden(next); writeDevice('hiddenSections', next); setCustomizing(false); }}
        />
      )}
    </>
  );
}
