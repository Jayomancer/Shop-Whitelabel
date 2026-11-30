import { showDate } from '../../core/dates';
import { dialNumber } from '../../core/expenses-view';
import type { Customer, CustomerStats } from '../../core/finance';
import { isOpen, type Invoice } from '../../core/sales';
import { Dialog } from '../../ui/Dialog';
import { amount } from '../../ui/money';

/** One customer at a glance: what they spent, what they owe, how to reach them and every invoice. */
export function CustomerProfile({ customer, stats, history, onClose, onEdit, onInvoice }: {
  customer: Customer;
  stats: CustomerStats;
  history: Invoice[];
  onClose: () => void;
  onEdit: () => void;
  onInvoice: (invoice: Invoice) => void;
}) {
  const dial = dialNumber(customer.phone);
  const details: [string, string, string?][] = [
    ['Phone', customer.phone, dial ? `tel:${dial}` : undefined],
    ['Email', customer.email, customer.email ? `mailto:${customer.email}` : undefined],
    ['Address', customer.address],
    ['Notes', customer.notes],
  ];
  const filled = details.filter(([, value]) => value);
  return (
    <Dialog title={customer.name} onClose={onClose}>
      <div className="stack">
        <div className="c-sums">
          <div><small className="muted">Orders</small><strong>{stats.orders}</strong></div>
          <div><small className="muted">Total paid</small><strong className="price">{amount(stats.paid)}</strong></div>
          <div className={stats.unpaid > 0 ? 'due' : undefined}><small className="muted">Unpaid</small><strong>{amount(stats.unpaid)}</strong></div>
        </div>
        {filled.length > 0 ? (
          <dl className="c-details">
            {filled.map(([label, value, href]) => (
              <div key={label}><dt className="muted">{label}</dt><dd>{href ? <a href={href}>{value}</a> : value}</dd></div>
            ))}
          </dl>
        ) : <p className="muted">No contact details yet.</p>}
        <div className="actions"><button type="button" onClick={onEdit}>Edit details</button></div>
        <h3>Purchases</h3>
        {!history.length && <p className="muted">No purchases yet.</p>}
        <ul className="c-history">
          {history.map((i) => (
            <li key={i.invoiceNo} className={i.status === 'Voided' ? 'voided' : undefined}>
              <span className="c-inv">
                <strong>{i.invoiceNo}</strong>
                <small className="muted">{showDate(i.date)}</small>
              </span>
              <small className="c-bought">{i.rows.map((r) => `${r.quantity} × ${r.itemName}`).join(', ')}</small>
              <span className="c-money">
                <strong className="price">{amount(i.total)}</strong>
                <span className={isOpen(i.status) ? 'tag ready' : 'tag'}>{i.status}</span>
              </span>
              <button type="button" aria-label={`View invoice ${i.invoiceNo}`} onClick={() => onInvoice(i)}>View</button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
