import shop from '@shop';
import { showDate } from '../../core/dates';
import type { Range } from '../../core/dashboard';
import { chartBuckets, percentChange, type SalesReport } from '../../core/reports';
import { today } from '../../core/sales';
import { amount } from '../../ui/money';
import { Stat } from '../../ui/Status';
import { Chart } from './Chart';
import { Ranking, Section, share } from './parts';
import { Table } from './Table';

/** Months read as "Nov 2026", single days as mm/dd. */
export const bucketLabel = (key: string) => (key.length === 7 ? new Date(`${key}-01T12:00:00`).toLocaleDateString(shop.locale, { month: 'short', year: 'numeric' }) : showDate(key).slice(0, 5));
const weekday = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString(shop.locale, { weekday: 'short' });

function compare(now: number, before: number | undefined): string | undefined {
  if (before === undefined) return undefined;
  const percent = percentChange(now, before);
  if (percent === null) return now ? 'Nothing before to compare' : undefined;
  return percent === 0 ? 'Same as before' : `${percent > 0 ? '▲' : '▼'} ${Math.abs(percent)}% from before`;
}

/** The answers first: the totals, where the profit comes from, the trend and the best sellers. */
export function Overview({ report, before, range, expenses }: { report: SalesReport; before: SalesReport | null; range: Range; expenses: boolean }) {
  const best = report.items[0];
  const bestDay = report.buckets.length > 1 ? report.buckets.reduce((a, b) => (b.revenue > a.revenue ? b : a)).key : '';
  const buckets = chartBuckets(report, range, today());
  return (
    <>
      <div className="grid stats compact-stats rep-six">
        <Stat label="Revenue" value={amount(report.revenue)} note={compare(report.revenue, before?.revenue)} />
        <Stat label="Net profit" value={amount(report.net)} bad={report.net < 0} note={compare(report.net, before?.net)} />
        <Stat label="Orders" value={String(report.orders)} note={compare(report.orders, before?.orders) ?? `${report.paidOrders} paid`} />
        <Stat label="Average paid order" value={amount(report.average)} note={compare(report.average, before?.average)} />
        <Stat label="Units sold" value={String(report.units)} note={compare(report.units, before?.units)} />
        <Stat label="Top item" value={best?.name ?? 'None yet'} note={best ? `${best.units} sold, ${amount(best.revenue)}` : 'No paid sales yet'} />
      </div>
      <div className="rep-split">
        <Section title="Profit" note={report.revenue ? `${report.margin.toFixed(1)}% margin` : undefined}>
          <dl className="profit-steps">
            <dt>Revenue</dt><dd>{amount(report.revenue)}</dd>
            <dt>Cost of items sold</dt><dd>{amount(0 - report.cost)}</dd>
            <dt className="sum">Gross profit</dt><dd className="sum">{amount(report.gross)}</dd>
            <dt>Expenses</dt><dd>{amount(0 - report.expenses)}</dd>
            <dt className="total sum">Net profit</dt><dd className={report.net < 0 ? 'total sum error' : 'total sum'}>{amount(report.net)}</dd>
          </dl>
        </Section>
        <Section title={report.monthly ? 'Month by month' : 'Day by day'}>
          {buckets.length > 0
            ? <Chart buckets={buckets} label={bucketLabel} />
            : <p className="muted">{report.orders ? 'No sales are marked Paid yet. Change the status on the Sales screen.' : 'No sales in these dates.'}</p>}
        </Section>
      </div>
      <div className="rep-cards">
        <Section title="Top items">
          <Ranking numbered empty="No paid sales in these dates." rows={report.items.slice(0, 5).map((g) => ({ name: g.name, note: `${g.units} sold`, value: g.revenue }))} />
        </Section>
        <Section title="Top customers">
          <Ranking numbered empty="No paid sales in these dates." rows={report.customers.slice(0, 5).map((g) => ({ name: g.name, note: `${g.orders} ${g.orders === 1 ? 'order' : 'orders'}`, value: g.revenue }))} />
        </Section>
        {expenses && (
          <Section title="Expenses" note={amount(report.expenses)}>
            <Ranking empty="No expenses in these dates." rows={report.expenseCategories.map((e) => ({ name: e.name, note: share(e.total, report.expenses), value: e.total }))} />
          </Section>
        )}
      </div>
      {report.buckets.length > 0 && (
        <Section title={report.monthly ? 'Monthly numbers' : 'Daily numbers'}>
          <Table
            empty="No paid sales in these dates."
            head={[report.monthly ? 'Month' : 'Day', 'Orders', 'Revenue', 'Cost', 'Profit']}
            rows={report.buckets.map((b) => ({
              key: b.key,
              cells: [
                <>{report.monthly ? bucketLabel(b.key) : `${weekday(b.key)} ${showDate(b.key)}`}{b.key === bestDay && <span className="tag ready best">Best {report.monthly ? 'month' : 'day'}</span>}</>,
                b.orders, amount(b.revenue), amount(b.cost), amount(b.profit),
              ],
            }))}
          />
        </Section>
      )}
    </>
  );
}
