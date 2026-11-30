import { recentSales, topSellers, type Range } from '../../core/dashboard';
import { showDate } from '../../core/dates';
import { dayKey } from '../../core/finance';
import type { Invoice } from '../../core/sales';
import { amount } from '../../ui/money';
import { Panel } from './Panel';

export function Activity({ invoices, range }: { invoices: Invoice[]; range: Range }) {
  const sellers = topSellers(invoices, range);
  const recent = recentSales(invoices, range);
  return (
    <div className="dash-pair">
      <Panel label="Products" title="Top sellers" to="/sales" link="View sales">
        {!sellers.length && <p className="muted">No paid sales in these dates.</p>}
        <ol className="dash-list">
          {sellers.map((s, i) => (
            <li key={s.sku || s.name}>
              <div>
                <strong>{i + 1}. {s.name}</strong>
                <small>{s.sku && `${s.sku}, `}{s.count} sold</small>
              </div>
              <b>{amount(s.revenue)}</b>
            </li>
          ))}
        </ol>
      </Panel>
      <Panel label="Activity" title="Recent transactions" to="/sales" link="View sales">
        {!recent.length && <p className="muted">No paid sales in these dates.</p>}
        <ul className="dash-list">
          {recent.map((r) => (
            <li key={r.invoiceNo}>
              <div>
                <strong>{r.invoiceNo}</strong>
                <small>{r.customerName}, {showDate(dayKey(r.date))}</small>
              </div>
              <b>{amount(r.total)}</b>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
