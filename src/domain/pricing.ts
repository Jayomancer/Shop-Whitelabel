import type { CartLine, DiscountType, SaleRow, SaleStatus } from './types';

/** Round to 2 decimals without binary floating point drift (1.005 -> 1.01). */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** A discount applies to the whole line and can never exceed it. Mirrors record_sale() in SQL. */
export function discountAmount(gross: number, type: DiscountType, value: number): number {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (type === 'fixed') return roundMoney(Math.min(gross, safe));
  if (type === 'percent') return roundMoney((gross * Math.min(100, safe)) / 100);
  return 0;
}

export function lineTotal(line: CartLine, discountsEnabled = true): number {
  const gross = roundMoney(line.unitPrice * line.quantity);
  if (!discountsEnabled) return gross;
  return roundMoney(gross - discountAmount(gross, line.discountType, line.discountValue));
}

export function cartTotal(lines: CartLine[], discountsEnabled = true): number {
  return roundMoney(lines.reduce((sum, l) => sum + lineTotal(l, discountsEnabled), 0));
}

export interface Invoice {
  invoiceNo: string;
  date: string;
  customerName: string;
  status: SaleStatus;
  comments: string;
  total: number;
  lines: SaleRow[];
}

/** Sale rows are stored one per item; the UI shows one entry per invoice. */
export function groupInvoices(rows: SaleRow[]): Invoice[] {
  const map = new Map<string, Invoice>();
  for (const row of rows) {
    let inv = map.get(row.invoiceNo);
    if (!inv) {
      const { invoiceNo, date, customerName, status, comments } = row;
      inv = { invoiceNo, date, customerName, status, comments, total: 0, lines: [] };
      map.set(row.invoiceNo, inv);
    }
    inv.lines.push(row);
    inv.total = roundMoney(inv.total + row.totalPrice);
  }
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date) || b.invoiceNo.localeCompare(a.invoiceNo));
}
