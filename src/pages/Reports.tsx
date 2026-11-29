import { useCallback, useState, type ReactNode } from 'react';
import shop from '@shop';
import { groupInvoices, today } from '../core/sales';
import type { Range } from '../core/dashboard';
import { consignorReport, percentChange, REPORT_PERIODS, reportRange, salesReport, stockReport, unpaidReport, type Group, type ReportPeriod } from '../core/reports';
import { toXlsx } from '../core/xlsx';
import { listItems, listSales } from '../data/api';
import { listExpenses, loadConsignment } from '../data/finance';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { readDevice, writeDevice } from '../ui/device';
import { downloadFile } from '../ui/download';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Stat, Status } from '../ui/Status';
import { useLoad } from '../ui/use-load';
import { Chart } from './reports/Chart';
import { PrintReport } from './reports/PrintReport';
import { reportSheets } from './reports/sheets';
import { Table } from './reports/Table';

async function load() {
  const [sales, expenses, consignment, items] = await Promise.all([listSales(), listExpenses(), loadConsignment(), listItems()]);
  return { sales, invoices: groupInvoices(sales), expenses, consignment, items };
}

const TABS = [['items', 'Items'], ['categories', 'Categories'], ['customers', 'Customers'], ['types', 'Sale type']] as const;
type Tab = (typeof TABS)[number][0];
const METRICS = { revenue: 'By revenue', units: 'By units', profit: 'By profit' } as const;

const date = (day: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(shop.locale, options);
const bucketLabel = (key: string) => (key.length === 7 ? date(`${key}-01`, { month: 'short', year: 'numeric' }) : date(key, { month: 'short', day: 'numeric' }));
const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '');

function compare(now: number, before: number | undefined): string | undefined {
  if (before === undefined) return undefined;
  const percent = percentChange(now, before);
  if (percent === null) return now ? 'Nothing before to compare' : undefined;
  return percent === 0 ? 'Same as before' : `${Math.abs(percent)}% ${percent > 0 ? 'up' : 'down'} on the period before`;
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="row">
        <h2>{title}</h2>
        {note && <strong>{note}</strong>}
      </div>
      {children}
    </section>
  );
}

export function Reports() {
  const { flags } = useApp();
  const { data, error, reload } = useLoad(load);
  const [period, setPeriod] = useState<ReportPeriod>(() => {
    const saved = readDevice<string>('reportPeriod', 'this_month');
    return REPORT_PERIODS.some(([p]) => p === saved) ? (saved as ReportPeriod) : 'this_month';
  });
  const [comparing, setComparing] = useState(() => readDevice('reportCompare', true));
  const [custom, setCustom] = useState<Range>(() => ({ from: `${today().slice(0, 7)}-01`, to: today() }));
  const [tab, setTab] = useState<Tab>('items');
  const [metric, setMetric] = useState<keyof typeof METRICS>('revenue');
  const [printing, setPrinting] = useState(false);
  const donePrinting = useCallback(() => setPrinting(false), []);

  const dates = reportRange(period, today(), custom);
  const periodName = period === 'all' ? 'All time' : `${date(dates.range.from)} to ${date(dates.range.to)}`;
  const view = data && {
    title: periodName,
    report: salesReport(data.invoices, data.expenses, data.items, dates.range, data.consignment),
    before: comparing && dates.before ? salesReport(data.invoices, data.expenses, data.items, dates.before, data.consignment) : null,
    unpaid: flags.sales ? unpaidReport(data.invoices, today()) : null,
    consignors: flags.consignment ? consignorReport(data.sales, data.consignment, dates.range) : null,
    stock: flags.inventory ? stockReport(data.items, data.sales, today()) : null,
  };

  function excel() {
    const file = toXlsx(reportSheets(view!));
    downloadFile(`Sales report ${period === 'all' ? 'all time' : `${dates.range.from} to ${dates.range.to}`}.xlsx`, new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }

  const groupTable = (list: Group[], first: string, total: number) => (
    <Table
      key={`${tab}-${metric}`}
      empty="No paid sales in these dates."
      head={[first, tab === 'customers' || tab === 'types' ? 'Orders' : 'Units', 'Revenue', tab === 'customers' ? 'Average order' : 'Profit', tab === 'categories' ? 'Share' : 'Margin']}
      rows={list.map((g) => ({
        key: g.name,
        cells: [
          g.name,
          tab === 'customers' || tab === 'types' ? g.orders : g.units,
          amount(g.revenue),
          amount(tab === 'customers' ? g.revenue / g.orders : g.profit),
          tab === 'categories' ? share(g.revenue, total) : share(g.profit, g.revenue),
        ],
      }))}
    />
  );

  return (
    <>
      <Banner title="Reports">Sales and profit. Only paid sales count as revenue.</Banner>
      <div className="filters">
        <select aria-label="Dates" value={period} onChange={(e) => { setPeriod(e.target.value as ReportPeriod); writeDevice('reportPeriod', e.target.value); }}>
          {REPORT_PERIODS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {period === 'custom' && (
          <>
            <input type="date" aria-label="From" value={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
            <input type="date" aria-label="To" value={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
          </>
        )}
        {period !== 'all' && (
          <label className="check"><input type="checkbox" checked={comparing} onChange={(e) => { setComparing(e.target.checked); writeDevice('reportCompare', e.target.checked); }} />Compare with before</label>
        )}
      </div>
      <div className="filters">
        <button disabled={!view} onClick={excel}>Download Excel</button>
        <button disabled={!view} onClick={() => setPrinting(true)}>Print or save as PDF</button>
        <button disabled={!data} onClick={() => void reload()}>Refresh</button>
      </div>
      <Status error={error} loading={!data} onRetry={reload} />
      {view && (() => {
        const { report, before, unpaid, consignors, stock } = view;
        const breakdown = tab === 'items' ? [...report.items].sort((a, b) => b[metric] - a[metric]) : report[tab];
        return (
          <>
            <p className="muted">{periodName}</p>
            <div className="grid stats">
              <Stat label="Revenue" value={amount(report.revenue)} note={compare(report.revenue, before?.revenue)} />
              <Stat label="Net profit" value={amount(report.net)} bad={report.net < 0} note={compare(report.net, before?.net)} />
              <Stat label="Orders" value={String(report.orders)} note={compare(report.orders, before?.orders) ?? `${report.paidOrders} paid`} />
              <Stat label="Average paid order" value={amount(report.average)} note={compare(report.average, before?.average)} />
              <Stat label="Units sold" value={String(report.units)} note={compare(report.units, before?.units)} />
              {unpaid && <Stat label="Unpaid, all dates" value={amount(unpaid.total)} note={`${unpaid.list.length} waiting for payment`} />}
            </div>
            <Section title="Profit" note={report.revenue ? `${report.margin.toFixed(1)}% margin` : undefined}>
              <dl>
                <dt>Revenue</dt><dd>{amount(report.revenue)}</dd>
                <dt>Cost of items sold</dt><dd>{amount(0 - report.cost)}</dd>
                <dt>Gross profit</dt><dd>{amount(report.gross)}</dd>
                <dt>Expenses</dt><dd>{amount(0 - report.expenses)}</dd>
                <dt className="total">Net profit</dt><dd className="total">{amount(report.net)}</dd>
              </dl>
            </Section>
            <Section title={report.monthly ? 'Month by month' : 'Day by day'}>
              {report.buckets.length > 0 && <Chart buckets={report.buckets} label={bucketLabel} />}
              <Table
                empty={report.orders ? 'No sales are marked Paid yet. Change the status on the Sales screen.' : 'No sales in these dates.'}
                head={[report.monthly ? 'Month' : 'Day', 'Orders', 'Revenue', 'Cost', 'Profit']}
                rows={report.buckets.map((b) => ({ key: b.key, cells: [bucketLabel(b.key), b.orders, amount(b.revenue), amount(b.cost), amount(b.profit)] }))}
              />
            </Section>
            <Section title="Breakdown">
              <div className="filters">
                {TABS.map(([key, label]) => <button key={key} type="button" className={tab === key ? 'primary' : undefined} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
                {tab === 'items' && (
                  <select aria-label="Order items" value={metric} onChange={(e) => setMetric(e.target.value as keyof typeof METRICS)}>
                    {Object.entries(METRICS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                )}
              </div>
              {groupTable(breakdown, TABS.find(([key]) => key === tab)![1], report.revenue)}
            </Section>
            {flags.expenses && (
              <Section title="Expenses by category" note={amount(report.expenses)}>
                {!report.expenseCategories.length && <p className="muted">No expenses in these dates.</p>}
                <ul>
                  {report.expenseCategories.map((e) => (
                    <li className="share" key={e.name}>
                      <span>{e.name}</span>
                      <span>{amount(e.total)} <small className="muted">{share(e.total, report.expenses)}</small></span>
                      <progress max={report.expenses || 1} value={e.total} aria-hidden="true" />
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {unpaid && (
              <Section title="Unpaid sales, all dates" note={amount(unpaid.total)}>
                {unpaid.list.length > 0 && (
                  <div className="grid stats">
                    {unpaid.ages.map((a) => <Stat key={a.label} label={a.label} value={amount(a.total)} note={`${a.count} ${a.count === 1 ? 'sale' : 'sales'}`} />)}
                  </div>
                )}
                <Table
                  empty="Nothing waiting for payment."
                  head={['Customer', 'Invoice', 'Days old', 'Amount']}
                  rows={unpaid.list.map((v) => ({ key: v.invoiceNo, cells: [v.customer, v.invoiceNo, v.age, amount(v.total)] }))}
                />
              </Section>
            )}
            {consignors && (
              <Section title="Owed to consignors, paid sales" note={`${amount(consignors.reduce((n, c) => n + c.open, 0))} still owed`}>
                <Table
                  empty="No consigned sales in these dates."
                  head={['Consignor', 'Sales', 'Owed', 'Remitted', 'Still owed']}
                  rows={consignors.map((c) => ({ key: c.name, cells: [c.name, amount(c.sales), amount(c.owed), amount(c.remitted), amount(c.open)] }))}
                />
              </Section>
            )}
            {stock && (
              <Section title="Stock right now" note={`${stock.units} units, ${stock.soldOut} sold out`}>
                <div className="grid stats">
                  <Stat label="Your stock at cost" value={amount(stock.cost)} note="Money tied up" />
                  <Stat label="Your stock at selling price" value={amount(stock.value)} note={`${amount(stock.value - stock.cost)} possible profit`} />
                  {flags.consignment && <Stat label="Consigned stock" value={amount(stock.consigned)} note="At selling price" />}
                </div>
                <h3>Running low</h3>
                <Table empty="Nothing is running low." head={['Item', 'Code', 'Left']} rows={stock.low.map((i) => ({ key: i.sku, cells: [i.name, i.sku, i.stock] }))} />
                <h3>No sale in 60 days or more</h3>
                <Table
                  empty="No slow movers."
                  head={['Item', 'Code', 'In stock', 'Days', 'Money tied up']}
                  rows={stock.slow.map((i) => ({ key: i.sku, cells: [i.name, i.sku, i.stock, i.sold ? i.days : `${i.days}, never sold`, amount(i.tied)] }))}
                />
              </Section>
            )}
            {printing && <Print onDone={donePrinting}><PrintReport period={periodName} sheets={reportSheets(view)} /></Print>}
          </>
        );
      })()}
    </>
  );
}
