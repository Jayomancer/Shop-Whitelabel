/** Money rules for carts and invoices. Totals are per line and rounded to centavos. */
export type DiscountType = 'none' | 'fixed' | 'percent';
export const SALE_STATUSES = ['Pending', 'Reserved', 'Paid', 'Packed', 'Shipped', 'Delivered', 'Voided'] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];
/** Only unpaid invoices may be edited or deleted. The database enforces the same rule. */
export const isOpen = (status: SaleStatus) => status === 'Pending' || status === 'Reserved';

export interface Line {
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  discountType: DiscountType;
  discountValue: number;
  isConsigned: boolean;
  consignorPercent: number | null;
}

export const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** The discount that really applies: never negative, never more than the line. */
export function priceLine(line: Pick<Line, 'quantity' | 'unitPrice' | 'discountType' | 'discountValue'>) {
  const gross = money(line.unitPrice * line.quantity);
  const value = Math.max(0, line.discountValue || 0);
  const asked = line.discountType === 'fixed' ? value : line.discountType === 'percent' ? (gross * value) / 100 : 0;
  const discount = money(Math.min(gross, asked));
  const storedValue = line.discountType === 'fixed' ? discount : line.discountType === 'percent' ? Math.min(value, 100) : 0;
  return { gross, discount, total: money(gross - discount), storedValue };
}

export function cartTotals(lines: Line[]) {
  let subtotal = 0;
  let discount = 0;
  let cost = 0;
  for (const line of lines) {
    const p = priceLine(line);
    subtotal += p.gross;
    discount += p.discount;
    cost += line.unitCost * line.quantity;
  }
  const total = money(subtotal - discount);
  return { subtotal: money(subtotal), discount: money(discount), total, cost: money(cost), margin: money(total - cost) };
}

/** The shape the database functions record_sale and edit_sale expect. */
export function toPayload(line: Line, keptTotal?: number) {
  const priced = priceLine(line);
  return {
    sku: line.sku,
    itemName: line.name,
    quantity: line.quantity,
    totalCost: money(line.unitCost * line.quantity),
    totalPrice: keptTotal ?? priced.total,
    discountType: line.discountType,
    discountVal: priced.storedValue,
    isConsigned: line.isConsigned,
    consignorPercent: line.isConsigned ? line.consignorPercent : null,
  };
}

export interface SaleRow {
  id: number;
  invoiceNo: string;
  date: string;
  customerName: string;
  sku: string;
  itemName: string;
  quantity: number;
  totalCost: number;
  totalPrice: number;
  status: SaleStatus;
  discountType: DiscountType;
  discountVal: number;
  comments: string;
  isConsigned: boolean;
  consignorPercent: number | null;
  consignSplitType?: string | null;
  consignSplitAmount?: number | null;
  consignRemitted?: boolean | null;
  txMode?: string | null;
  liveCode?: string | null;
  secondMiner?: string | null;
}

export interface Invoice {
  invoiceNo: string;
  date: string;
  customerName: string;
  status: SaleStatus;
  comments: string;
  total: number;
  rows: SaleRow[];
}

/** One invoice per number, newest first. */
export function groupInvoices(rows: SaleRow[]): Invoice[] {
  const map = new Map<string, Invoice>();
  for (const row of [...rows].sort((a, b) => a.id - b.id)) {
    let invoice = map.get(row.invoiceNo);
    if (!invoice) {
      invoice = { invoiceNo: row.invoiceNo, date: row.date, customerName: row.customerName, status: row.status, comments: row.comments, total: 0, rows: [] };
      map.set(row.invoiceNo, invoice);
    }
    invoice.rows.push(row);
    invoice.total = money(invoice.total + Number(row.totalPrice));
  }
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date) || b.invoiceNo.localeCompare(a.invoiceNo));
}

/**
 * What an invoice shows: each line's discount worked back from what was saved, and the sums.
 * A line given away in full keeps no record of its price, so it shows no discount.
 */
export function invoiceSums(invoice: Invoice) {
  const lines = invoice.rows.map((row) => {
    const total = Number(row.totalPrice) || 0;
    const value = Number(row.discountVal) || 0;
    const gross = row.discountType === 'fixed' ? money(total + value) : row.discountType === 'percent' && value < 100 ? money(total / (1 - value / 100)) : total;
    const discount = money(gross - total);
    return { row, total, gross, discount, percent: row.discountType === 'percent' && discount > 0 ? value : 0 };
  });
  return {
    lines,
    subtotal: money(lines.reduce((n, l) => n + l.gross, 0)),
    discount: money(lines.reduce((n, l) => n + l.discount, 0)),
  };
}

/** Rebuilds an editable line from a saved row, including the price before its discount. */
export function toLine(row: SaleRow, listPrice = 0): Line {
  const quantity = row.quantity || 1;
  const total = Number(row.totalPrice);
  const value = Number(row.discountVal) || 0;
  const gross =
    row.discountType === 'fixed' ? total + value : row.discountType === 'percent' ? (value < 100 ? total / (1 - value / 100) : listPrice * quantity) : total;
  return {
    sku: row.sku,
    name: row.itemName,
    quantity,
    unitPrice: money(gross / quantity),
    unitCost: Number(row.totalCost) / quantity,
    discountType: row.discountType,
    discountValue: value,
    isConsigned: row.isConsigned,
    consignorPercent: row.consignorPercent,
  };
}

const samePricing = (a: Line, b: Line) =>
  a.quantity === b.quantity && a.unitPrice === b.unitPrice && a.discountType === b.discountType && a.discountValue === b.discountValue;

/** A line whose pricing was not touched keeps its saved total, so editing never shifts centavos. */
export function editPayload(line: Line, original?: { line: Line; total: number }) {
  return toPayload(line, original && samePricing(line, original.line) ? original.total : undefined);
}

/** Dates are stored at midday UTC so the day never shifts between time zones (same as the previous app). */
export const toStoredDate = (day: string) => `${day}T12:00:00.000Z`;
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
