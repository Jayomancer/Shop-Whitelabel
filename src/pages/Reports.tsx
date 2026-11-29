import { useState } from 'react';
import shop from '@shop';
import { monthReport, previousMonth, type Ranked } from '../core/finance';
import { groupInvoices, today } from '../core/sales';
import { listSales } from '../data/api';
import { listExpenses, loadConsignment } from '../data/finance';
import { Banner } from '../ui/Banner';
import { amount } from '../ui/money';
import { Stat, Status } from '../ui/Status';
import { useLoad } from '../ui/use-load';

async function load() {
  const [rows, expenses, consignment] = await Promise.all([listSales(), listExpenses(), loadConsignment()]);
  return { invoices: groupInvoices(rows), expenses, consignment };
}

function change(now: number, before: number): string | undefined {
  if (!before) return undefined;
  const percent = Math.round(((now - before) / before) * 100);
  return percent === 0 ? 'Same as the month before' : `${Math.abs(percent)}% ${percent > 0 ? 'more' : 'less'} than the month before`;
}

function Top({ title, rows, unit }: { title: string; rows: Ranked[]; unit: string }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {!rows.length && <p className="muted">No paid sales this month.</p>}
      <ul>
        {rows.slice(0, 5).map((r) => (
          <li key={r.name}>
            <span>{r.name} <small className="muted">{r.count} {unit}</small></span>
            <strong>{amount(r.revenue)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Reports() {
  const { data, error, reload } = useLoad(load);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const report = data && monthReport(data.invoices, data.expenses, month, data.consignment);
  const before = data && monthReport(data.invoices, data.expenses, previousMonth(month), data.consignment);
  const highest = Math.max(1, ...(report?.days.map((d) => d.revenue) ?? []));

  return (
    <>
      <Banner title="Reports">Sales and profit for one month. Only paid sales count as revenue.</Banner>
      <div className="filters">
        <input type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value || today().slice(0, 7))} />
        <button disabled={!data} onClick={() => void reload()}>Refresh</button>
      </div>
      <Status error={error} loading={!data} onRetry={reload} />
      {report && before && (
        <>
          <div className="grid">
            <Stat label="Revenue" value={amount(report.revenue)} note={change(report.revenue, before.revenue)} />
            <Stat label="Net profit" value={amount(report.net)} bad={report.net < 0} note={report.revenue ? `${report.margin.toFixed(1)}% of revenue` : undefined} />
            <Stat label="Orders" value={String(report.orders)} note={change(report.orders, before.orders) ?? `${report.paidOrders} paid`} />
            <Stat label="Average paid order" value={amount(report.average)} />
          </div>
          <section className="card">
            <h2>Profit</h2>
            <dl>
              <dt>Revenue</dt><dd>{amount(report.revenue)}</dd>
              <dt>Cost of items sold</dt><dd>{amount(0 - report.cost)}</dd>
              <dt>Gross profit</dt><dd>{amount(report.gross)}</dd>
              <dt>Expenses</dt><dd>{amount(0 - report.expenses)}</dd>
              <dt className="total">Net profit</dt><dd className="total">{amount(report.net)}</dd>
            </dl>
          </section>
          <section className="card">
            <h2>Day by day</h2>
            {!report.days.length ? (
              <p className="muted">{report.orders ? 'No sales are marked Paid yet. Change the status on the Sales screen.' : 'No sales this month.'}</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th scope="col">Day</th><th scope="col">Orders</th><th scope="col">Revenue</th><th scope="col">Cost</th><th scope="col">Profit</th></tr></thead>
                  <tbody>
                    {report.days.map((d) => (
                      <tr key={d.day}>
                        <th scope="row">{new Date(`${d.day}T00:00:00`).toLocaleDateString(shop.locale, { weekday: 'short', month: 'short', day: 'numeric' })}</th>
                        <td>{d.orders}</td>
                        <td>{amount(d.revenue)}<span className="meter" style={{ width: `${(d.revenue / highest) * 100}%` }} /></td>
                        <td>{amount(d.cost)}</td>
                        <td>{amount(d.revenue - d.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <div className="grid">
            <Top title="Best-selling items" rows={report.topItems} unit="sold" />
            <Top title="Top customers" rows={report.topCustomers} unit="orders" />
          </div>
        </>
      )}
    </>
  );
}
