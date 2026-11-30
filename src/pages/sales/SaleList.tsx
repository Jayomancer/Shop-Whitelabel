import { showDate } from '../../core/dates';
import type { ConsignRow } from '../../core/consign';
import { isOpen, SALE_STATUSES, type Invoice, type SaleStatus } from '../../core/sales';
import { isLive, liveNotes } from '../../core/sales-view';
import { amount } from '../../ui/money';

/** How many items of one invoice are listed before the rest are counted. */
const SHOWN = 3;

/** Invoices as a table; on small screens each row becomes a card. */
export function SaleList({ invoices, consigned, busy, onOpen, onEdit, onPrint, onStatus, onRemit }: {
  invoices: Invoice[];
  /** Consigned lines by sale id; left out for viewers who do not handle consignment. */
  consigned?: Map<number, ConsignRow>;
  busy: boolean;
  onOpen: (invoice: Invoice) => void;
  onEdit: (invoice: Invoice) => void;
  onPrint: (invoice: Invoice) => void;
  onStatus: (invoice: Invoice, next: SaleStatus) => void;
  onRemit: (row: ConsignRow) => void;
}) {
  return (
    <div className="table-wrap card sales-wrap">
      <table className="sales-table">
        <thead>
          <tr><th>Invoice</th><th>Customer</th><th>Items</th><th className="num">Total</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => {
            const codes = liveNotes(invoice, 'liveCode');
            const miners = liveNotes(invoice, 'secondMiner');
            const rest = invoice.rows.length - SHOWN;
            // Consigned lines are always listed, so each can be marked as paid to the consignor.
            const lines = invoice.rows.filter((r, i) => i < SHOWN || consigned?.has(r.id));
            return (
              <tr key={invoice.invoiceNo} className={invoice.status === 'Voided' ? 'voided' : undefined}>
                <td className="s-no">
                  <strong>{invoice.invoiceNo}</strong>
                  <small className="muted">{showDate(invoice.date)}</small>
                </td>
                <td className="s-who">
                  <strong>{invoice.customerName}</strong>
                  {isLive(invoice) && <span className="tag live-tag">Live{codes.length ? ` ${codes.join(', ')}` : ''}</span>}
                  {miners.length > 0 && <small className="muted">2nd miner: {miners.join(', ')}</small>}
                </td>
                <td className="s-items">
                  <ul>
                    {lines.map((r) => {
                      const owed = consigned?.get(r.id);
                      return (
                        <li key={r.id}>
                          <span>{r.quantity} × {r.itemName}</span>
                          {owed && !owed.paid && <span className="tag">Consigned</span>}
                          {owed?.paid && (
                            <button type="button" className="remit" disabled={busy} aria-pressed={owed.remitted} title={owed.remitted ? 'Paid to the consignor. Click to undo.' : `Click once ${owed.consignor} is paid.`} onClick={() => onRemit(owed)}>
                              {owed.remitted ? 'Remitted' : `Remit ${amount(owed.owed)}`}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {rest > 0 && invoice.rows.length > lines.length && <button type="button" className="link" onClick={() => onOpen(invoice)}>+{invoice.rows.length - lines.length} more</button>}
                </td>
                <td className="num s-total"><strong className="price">{amount(invoice.total)}</strong></td>
                <td className="s-status">
                  <select className={isOpen(invoice.status) ? 'due' : undefined} aria-label={`Status of ${invoice.invoiceNo}`} value={invoice.status} disabled={invoice.status === 'Voided' || busy} onChange={(e) => onStatus(invoice, e.target.value as SaleStatus)}>
                    {SALE_STATUSES.filter((s) => s !== 'Pending' || invoice.status === 'Pending').map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>
                <td className="s-actions">
                  {isOpen(invoice.status) && <button type="button" className="primary" disabled={busy} onClick={() => onStatus(invoice, 'Paid')}>Mark paid</button>}
                  <button type="button" onClick={() => onOpen(invoice)}>View</button>
                  {isOpen(invoice.status)
                    ? <button type="button" onClick={() => onEdit(invoice)}>Edit</button>
                    : <button type="button" onClick={() => onPrint(invoice)}>Print</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
