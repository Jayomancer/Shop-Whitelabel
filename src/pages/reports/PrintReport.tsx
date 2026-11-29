import shop from '@shop';
import { amount } from '../../ui/money';
import type { ReportSheet } from './sheets';

const LIMIT = 40;

/** The printed page. Printing to "Save as PDF" gives a PDF file. */
export function PrintReport({ period, sheets }: { period: string; sheets: ReportSheet[] }) {
  return (
    <div className="report-print">
      <h1>{shop.name}: sales and profit</h1>
      <p>{period}. Only paid sales count as revenue.</p>
      {sheets.map((sheet) => {
        const [head, ...body] = sheet.rows;
        if (!head || !body.length) return null;
        return (
          <section key={sheet.name}>
            <h2>{sheet.name}</h2>
            <table>
              <thead>
                <tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {body.slice(0, LIMIT).map((row, r) => (
                  <tr key={r}>
                    {row.map((v, i) => <td key={i}>{typeof v === 'number' && sheet.money.includes(i) ? amount(v) : v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {body.length > LIMIT && <p>First {LIMIT} of {body.length} lines. The Excel file has them all.</p>}
          </section>
        );
      })}
    </div>
  );
}
