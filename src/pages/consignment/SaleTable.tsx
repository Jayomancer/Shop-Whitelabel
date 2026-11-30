import type { ConsignRow } from '../../core/consign';
import { showDate } from '../../core/dates';
import { amount } from '../../ui/money';

/** One line for each consigned sale; on small screens each line becomes a card. */
export function SaleTable({ rows, busy, onInvoice, onTerms, onRemit }: {
  rows: ConsignRow[];
  busy: boolean;
  onInvoice: (invoiceNo: string) => void;
  onTerms: (row: ConsignRow) => void;
  onRemit: (row: ConsignRow) => void;
}) {
  return (
    <div className="table-wrap card con-wrap">
      <table className="con-table">
        <thead>
          <tr>
            <th>Invoice</th><th>Item</th><th>Consignor</th><th className="num">Sold for</th><th>Terms</th>
            <th className="num">Consignor gets</th><th className="num">You keep</th><th>Status</th><th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const cost = Number(r.sale.totalCost) || 0;
            return (
              <tr key={r.sale.id}>
                <td className="k-no">
                  <button type="button" className="link" aria-label={`View invoice ${r.sale.invoiceNo}`} onClick={() => onInvoice(r.sale.invoiceNo)}>{r.sale.invoiceNo}</button>
                  <small className="muted">{showDate(r.sale.date)}</small>
                </td>
                <td className="k-item">
                  <strong>{r.sale.quantity} × {r.sale.itemName}</strong>
                  <small className="muted">{r.sale.sku}</small>
                </td>
                <td className="k-who">{r.consignor}</td>
                <td className="num k-price" data-label="Sold for">
                  {amount(r.price)}
                  {cost > 0 && <small className="muted">Cost {amount(cost)}</small>}
                </td>
                <td className="k-terms" data-label="Terms">
                  <button type="button" className="terms" disabled={busy} title="Change the terms" aria-label={`Change terms for ${r.sale.itemName}, ${r.sale.invoiceNo}`} onClick={() => onTerms(r)}>
                    {r.type === 'percentage' ? `${r.value}% share` : 'Fixed amount'} ✎
                  </button>
                  {r.saved && <small className="muted">Saved terms</small>}
                </td>
                <td className="num k-owed" data-label="Consignor gets"><strong className="price">{amount(r.owed)}</strong></td>
                <td className="num k-keep" data-label="You keep">{amount(r.shopShare)}</td>
                <td className="k-status">
                  <span className={r.paid && !r.remitted ? 'tag ready' : 'tag'}>{r.paid ? (r.remitted ? 'Remitted' : 'To remit') : r.sale.status}</span>
                </td>
                <td className="k-actions">
                  {r.paid
                    ? <button type="button" className={r.remitted ? undefined : 'primary'} disabled={busy} onClick={() => onRemit(r)}>{r.remitted ? 'Undo' : 'Mark remitted'}</button>
                    : <small className="muted">Buyer not paid</small>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
