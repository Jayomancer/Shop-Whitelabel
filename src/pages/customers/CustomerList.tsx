import { showDate } from '../../core/dates';
import { CUSTOMER_SORTS, dialNumber, statsFor, type CustomerSort } from '../../core/expenses-view';
import type { Customer, CustomerStats } from '../../core/finance';
import { amount } from '../../ui/money';

const COLUMNS: { label: string; sort?: CustomerSort; num?: boolean }[] = [
  { label: 'Customer', sort: 'name' },
  { label: 'Contact' },
  { label: 'Orders', sort: 'orders', num: true },
  { label: 'Total paid', sort: 'paid', num: true },
  { label: 'Unpaid', sort: 'unpaid', num: true },
  { label: 'Last purchase', sort: 'last' },
];

/** Customers as a table with sortable headings; on small screens each row becomes a card. */
export function CustomerList({ customers, stats, sort, reversed, onSort, onView, onEdit }: {
  customers: Customer[];
  stats: Map<string, CustomerStats>;
  sort: CustomerSort;
  reversed: boolean;
  onSort: (sort: CustomerSort) => void;
  onView: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
}) {
  // Names start A to Z; the other columns start with the biggest.
  const rising = (sort === 'name') !== reversed;
  return (
    <div className="table-wrap card cust-wrap">
      <table className="cust-table">
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.label} className={c.num ? 'num' : undefined} aria-sort={c.sort === sort ? (rising ? 'ascending' : 'descending') : undefined}>
                {c.sort ? (
                  <button type="button" title={`Sort: ${CUSTOMER_SORTS[c.sort]}`} onClick={() => onSort(c.sort!)}>
                    {c.label}
                    <span aria-hidden="true">{c.sort === sort ? (rising ? '▲' : '▼') : ''}</span>
                  </button>
                ) : c.label}
              </th>
            ))}
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => {
            const s = statsFor(stats, c);
            const dial = dialNumber(c.phone);
            return (
              <tr key={c.name}>
                <td className="c-who">
                  <span className="c-initial" aria-hidden="true">{c.name.trim().charAt(0).toUpperCase()}</span>
                  <span>
                    <button type="button" className="link" onClick={() => onView(c)}>{c.name}</button>
                    {c.notes && <small className="muted c-note" title={c.notes}>{c.notes}</small>}
                  </span>
                </td>
                <td className="c-contact">
                  {c.phone && (dial ? <a href={`tel:${dial}`}>{c.phone}</a> : <span>{c.phone}</span>)}
                  {c.email && <a href={`mailto:${c.email}`} title={c.email}>{c.email}</a>}
                  {c.address && <small className="muted c-note" title={c.address}>{c.address}</small>}
                  {!c.phone && !c.email && !c.address && <small className="muted">No contact details</small>}
                </td>
                <td className="num c-orders" data-label="Orders">{s.orders}</td>
                <td className="num c-paid" data-label="Total paid"><strong className="price">{amount(s.paid)}</strong></td>
                <td className="num c-unpaid" data-label="Unpaid">{s.unpaid > 0 ? <span className="tag ready">{amount(s.unpaid)}</span> : <span className="muted">None</span>}</td>
                <td className="c-last" data-label="Last purchase">{s.last ? showDate(s.last) : <span className="muted">No orders yet</span>}</td>
                <td className="c-actions">
                  <button type="button" onClick={() => onView(c)}>View</button>
                  <button type="button" onClick={() => onEdit(c)}>Edit</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
