import shop from '@shop';
import type { Invoice } from '../core/sales';
import { amount } from './money';

export function Receipt({ invoice }: { invoice: Invoice }) {
  return (
    <div className="receipt">
      <img src={shop.logo} alt="" />
      <h1>{shop.name}</h1>
      <p>
        Invoice {invoice.invoiceNo}<br />
        {new Date(invoice.date).toLocaleDateString(shop.locale)}<br />
        Customer: {invoice.customerName}<br />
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
    </div>
  );
}
