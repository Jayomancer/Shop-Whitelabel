import type { summary } from '../../core/dashboard';
import type { Invoice } from '../../core/sales';
import { amount } from '../../ui/money';
import { Meter, Panel } from './Panel';
import { Trend } from './Trend';

/** Money for the chosen dates, then the sales chart. Cashiers see only the chart. */
export function Snapshot({ figures, invoices, period, profit, trend }: { figures: ReturnType<typeof summary>; invoices: Invoice[]; period: string; profit: boolean; trend: boolean }) {
  return (
    <Panel label={period} title={profit ? 'Business snapshot' : 'Your sales'} to={profit ? '/reports' : undefined} link="View reports">
      {profit && (
        <>
          <div className="dash-tiles">
            <div><span>Revenue</span><strong>{amount(figures.revenue)}</strong></div>
            <div><span>Cost of goods</span><strong>{amount(figures.cost)}</strong></div>
            <div><span>Expenses</span><strong>{amount(figures.expenses)}</strong></div>
            <div><span>Net profit</span><strong className={figures.net < 0 ? 'error' : 'success'}>{amount(figures.net)}</strong></div>
          </div>
          <Meter label="Net margin" text={`${figures.margin.toFixed(1)}%`} value={figures.margin} />
        </>
      )}
      {trend && <Trend invoices={invoices} />}
    </Panel>
  );
}
