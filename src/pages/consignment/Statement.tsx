import shop from '@shop';
import { consignSummary, statementRows, type ConsignRow } from '../../core/consign';
import { showDate } from '../../core/dates';
import { today } from '../../core/sales';
import { amount } from '../../ui/money';

/** The printed consignor report. Without a name it covers every consignor. */
export function Statement({ name, period, rows }: { name: string; period: string; rows: ConsignRow[] }) {
  const sum = consignSummary(rows);
  const named = !name;
  // Sale price, owed and shop share are money. A consignor column moves them one place.
  const money = [5, 8, 9].map((i) => i + (named ? 1 : 0));
  return (
    <div className="report-print">
      <h1>{shop.name}: consignor report</h1>
      <p><strong>{name || 'All consignors'}</strong><br />{period}. Printed {showDate(today())}.</p>
      <table>
        <tbody>
          {statementRows(rows, named).slice(0, rows.length + 1).map((row, i) => (
            <tr key={i}>{row.map((cell, j) => (i ? <td key={j}>{typeof cell === 'number' && money.includes(j) ? amount(cell) : cell}</td> : <th key={j}>{cell}</th>))}</tr>
          ))}
        </tbody>
      </table>
      <p>Total owed, all sales: {amount(sum.owed)}<br />Shop share, all sales: {amount(sum.shopShare)}<br />Owed on paid sales: {amount(sum.paidOwed)}<br /><strong>Still owed (paid, not yet remitted): {amount(sum.toRemit)}</strong></p>
    </div>
  );
}
