import { groupInvoices, roundMoney } from './pricing';
import type { Item, SaleRow } from './types';

export type Period = 'today' | 'week' | 'month' | 'year';

/** Start of the period in the device's local time. Weeks start on Monday. */
export function periodStart(period: Period, now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (period === 'month') start.setDate(1);
  if (period === 'year') start.setMonth(0, 1);
  return start;
}

export function salesSummary(rows: SaleRow[], period: Period, now: Date) {
  const from = periodStart(period, now).getTime();
  const all = groupInvoices(rows);
  const paid = all.filter((i) => i.status === 'Paid' && new Date(i.date).getTime() >= from);
  // Unpaid money matters whatever its date, so it ignores the period.
  const unpaid = all.filter((i) => i.status === 'Reserved');
  const sum = (list: { total: number }[]) => roundMoney(list.reduce((n, i) => n + i.total, 0));
  return { paidTotal: sum(paid), paidCount: paid.length, unpaidTotal: sum(unpaid), unpaidCount: unpaid.length };
}

export function stockSummary(items: Item[], lowAt: number) {
  return {
    units: items.reduce((n, i) => n + i.stock, 0),
    cost: roundMoney(items.reduce((n, i) => n + i.costPrice * i.stock, 0)),
    retail: roundMoney(items.reduce((n, i) => n + i.price * i.stock, 0)),
    low: items.filter((i) => i.stock <= lowAt).sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name)),
  };
}
