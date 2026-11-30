import shop from '@shop';
import { showDate } from '../core/dates';
import { tidyDisclaimer } from '../core/payment';
import { invoiceSums, type Invoice } from '../core/sales';
import type { ReceiptInfo } from '../data/settings';
import { amount } from './money';

const joined = (...parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(' • ');

/** The invoice as a customer sees it: shown on screen and printed. */
export function Receipt({ invoice, info }: { invoice: Invoice; info?: ReceiptInfo | null }) {
  const business = info ? joined(info.phone, info.address) : '';
  const customer = info ? joined(info.customer.phone, info.customer.address) : '';
  // Payment details only matter while the order is still unpaid.
  const unpaid = invoice.status === 'Reserved' ? info : null;
  const sums = invoiceSums(invoice);
  return (
    <div className="receipt">
      <header>
        <img src={shop.logo} alt="" />
        <div>
          <h1>{shop.name}</h1>
          {business && <p>{business}</p>}
        </div>
      </header>
      <div className="receipt-facts">
        <p><strong>Invoice {invoice.invoiceNo}</strong><br />{showDate(invoice.date)}</p>
        <span className={`receipt-status${invoice.status === 'Voided' ? ' void' : ''}`}>{invoice.status}</span>
      </div>
      <p className="receipt-grand"><span>Grand total</span><strong>{amount(invoice.total)}</strong></p>
      <p><small>Billed to</small><strong>{invoice.customerName}</strong>{customer && <><br />{customer}</>}</p>
      {unpaid && unpaid.disclaimer.trim() && <p className="disclaimer">{tidyDisclaimer(unpaid.disclaimer)}</p>}
      {unpaid && unpaid.methods.length > 0 && (
        <p className="receipt-pay">
          <strong>How to pay</strong>
          {unpaid.methods.map((m, i) => (
            <span key={i}><br />{[m.label, [m.name, m.number].filter(Boolean).join(' ')].filter(Boolean).join(' - ')}</span>
          ))}
        </p>
      )}
      <table>
        <thead>
          <tr><th>Item</th><th className="num">Qty</th><th className="num">Total</th></tr>
        </thead>
        <tbody>
          {sums.lines.map(({ row, total, discount, percent }) => (
            <tr key={row.id}>
              <td>
                {row.itemName}
                {row.sku && <small>{row.sku}</small>}
                {discount > 0 && <small>{percent ? `${percent}% off, ` : ''}{amount(discount)} off</small>}
              </td>
              <td className="num">{row.quantity}</td>
              <td className="num">{amount(total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {invoice.comments && <p><small>Notes</small>{invoice.comments}</p>}
      <dl>
        {sums.discount > 0 && (
          <>
            <dt>Subtotal</dt><dd>{amount(sums.subtotal)}</dd>
            <dt>Discount</dt><dd>-{amount(sums.discount)}</dd>
          </>
        )}
        <dt className="total">Total</dt><dd className="total">{amount(invoice.total)}</dd>
      </dl>
      <p className="receipt-thanks">Thank you for shopping at {shop.name}!</p>
    </div>
  );
}
