/** Spreadsheet rows for downloading sales and customers. */
import { customerKey, type Customer, type CustomerStats } from './finance';
import type { Invoice } from './sales';

/** One row for each item sold. Costs are only included for managers. */
export function salesRows(invoices: Invoice[], withCost: boolean): (string | number)[][] {
  const head = ['Date', 'Invoice', 'Customer', 'Item code', 'Item', 'Quantity', 'Total price', ...(withCost ? ['Total cost'] : []), 'Status', 'Notes', 'Live code', '2nd miner'];
  return [
    head,
    ...invoices.flatMap((i) =>
      i.rows.map((r) => [r.date, r.invoiceNo, r.customerName, r.sku, r.itemName, r.quantity, Number(r.totalPrice) || 0, ...(withCost ? [Number(r.totalCost) || 0] : []), r.status, r.comments ?? '', r.liveCode ?? '', r.secondMiner ?? '']),
    ),
  ];
}

export function customerRows(customers: Customer[], stats: Map<string, CustomerStats>): (string | number)[][] {
  return [
    ['Name', 'Phone', 'Email', 'Address', 'Notes', 'Orders', 'Paid', 'Unpaid', 'Latest purchase'],
    ...customers.map((c) => {
      const s = stats.get(customerKey(c.name));
      return [c.name, c.phone, c.email, c.address, c.notes, s?.orders ?? 0, s?.paid ?? 0, s?.unpaid ?? 0, s?.last ?? ''];
    }),
  ];
}
