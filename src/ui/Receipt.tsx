import shop from '@shop';
import { tidyDisclaimer } from '../core/payment';
import type { Invoice } from '../core/sales';
import type { ReceiptInfo } from '../data/settings';
import { amount } from './money';
import { showDate } from '../core/dates';

const joined = (...parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(' • ');

export function Receipt({ invoice, info }: { invoice: Invoice; info?: ReceiptInfo | null }) {
  const business = info ? joined(info.phone, info.address) : '';
  const customer = info ? joined(info.customer.phone, info.customer.address) : '';
  // Payment details only matter while the order is still unpaid.
  const unpaid = invoice.status === 'Reserved' ? info : null;
  return (
    <div className="receipt">
      <img src={shop.logo} alt="" />
      <h1>{shop.name}</h1>
      {business && <p>{business}</p>}
      <p>
        Invoice {invoice.invoiceNo}<br />
        {showDate(invoice.date)}<br />
        Customer: {invoice.customerName}<br />
        {customer && <>{customer}<br /></>}
        Status: {invoice.status}
      </p>
      <table>
        <thead>
          <tr><th>Item</th><th className="num">Qty</th><th className="num">Total</th></tr>
        </thead>
        <tbody>
          {invoice.rows.map((row) => (
            <tr key={row.id}>
              <td>{row.itemName}</td>
              <td className="num">{row.quantity}</td>
              <td className="num">{amount(Number(row.totalPrice))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="total">Total: {amount(invoice.total)}</p>
      {invoice.comments && <p>{invoice.comments}</p>}
      {unpaid && unpaid.methods.length > 0 && (
        <p>
          <strong>Payment</strong>
          {unpaid.methods.map((m, i) => (
            <span key={i}><br />{[m.label, [m.name, m.number].filter(Boolean).join(' ')].filter(Boolean).join(' - ')}</span>
          ))}
        </p>
      )}
      {unpaid && unpaid.disclaimer.trim() && <p className="disclaimer">{tidyDisclaimer(unpaid.disclaimer)}</p>}
    </div>
  );
}
