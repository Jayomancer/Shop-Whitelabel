/** Figures for the reports screen. Only paid sales count as revenue, as in the previous app. */
import { consignRows, type ConsignRow } from './consign';
import { inRange, lowStock, periodRange, shiftDay, soldOut, type Range } from './dashboard';
import { dayKey, isPaid, lineCost, periodReport, type Consignment, type Expense } from './finance';
import type { Item } from './items';
import { money, type Invoice, type SaleRow } from './sales';

export const REPORT_PERIODS = [
  ['this_month', 'This month'],
  ['last_month', 'Last month'],
  ['month', 'Pick a month'],
  ['last_30', 'Last 30 days'],
  ['quarter', 'This quarter'],
  ['year', 'This year'],
  ['all', 'All time'],
  ['custom', 'Custom dates'],
] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number][0];

const pad = (n: number) => String(n).padStart(2, '0');
function monthRange(year: number, month: number, months = 1): Range {
  const start = new Date(year, month, 1, 12);
  const end = new Date(year, month + months, 0, 12);
  const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return { from: day(start), to: day(end) };
}
const daysIn = (r: Range) => Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86400000) + 1;

/** The dates chosen, and the earlier dates they are compared with (none for all time). */
export function reportRange(period: ReportPeriod, today: string, custom: Range, picked = today.slice(0, 7)): { range: Range; before: Range | null } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  if (period === 'all') return { range: { from: '0000-01-01', to: '9999-12-31' }, before: null };
  if (period === 'this_month') return { range: monthRange(year, month), before: monthRange(year, month - 1) };
  if (period === 'last_month') return { range: monthRange(year, month - 1), before: monthRange(year, month - 2) };
  if (period === 'month') {
    const y = Number(picked.slice(0, 4));
    const m = Number(picked.slice(5, 7)) - 1;
    return { range: monthRange(y, m), before: monthRange(y, m - 1) };
  }
  if (period === 'year') return { range: periodRange('yearly', today), before: monthRange(year - 1, 0, 12) };
  const range =
    period === 'quarter' ? monthRange(year, month - (month % 3), 3)
    : period === 'last_30' ? { from: shiftDay(today, -29), to: today }
    : custom.from <= custom.to ? custom
    : { from: custom.to, to: custom.from };
  return { range, before: { from: shiftDay(range.from, -daysIn(range)), to: shiftDay(range.from, -1) } };
}

/** The month a number of months before or after one written as yyyy-mm. */
export const shiftMonth = (month: string, by: number) => monthRange(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by).from.slice(0, 7);

export interface Group {
  name: string;
  orders: number;
  units: number;
  revenue: number;
  cost: number;
  profit: number;
}

function groups() {
  const map = new Map<string, Group>();
  return {
    add(name: string, orders: number, units: number, revenue: number, cost: number) {
      const g = map.get(name) ?? { name, orders: 0, units: 0, revenue: 0, cost: 0, profit: 0 };
      g.orders += orders;
      g.units += units;
      g.revenue = money(g.revenue + revenue);
      g.cost = money(g.cost + cost);
      g.profit = money(g.revenue - g.cost);
      map.set(name, g);
    },
    list: () => [...map.values()].sort((a, b) => b.revenue - a.revenue),
  };
}

export function salesReport(invoices: Invoice[], expenses: Expense[], items: Item[], range: Range, consignment: Consignment) {
  const includes = inRange(range);
  const totals = periodReport(invoices, expenses, includes, consignment);
  const category = new Map(items.map((i) => [i.sku, i.category.trim() || 'No category']));
  const byItem = groups();
  const byCategory = groups();
  const byCustomer = groups();
  const byType = groups();
  const days = new Map<string, { orders: number; revenue: number; cost: number }>();
  let units = 0;
  for (const invoice of invoices) {
    const day = dayKey(invoice.date);
    if (!isPaid(invoice.status) || !includes(day)) continue;
    let revenue = 0;
    let cost = 0;
    let count = 0;
    for (const row of invoice.rows) {
      const price = Number(row.totalPrice) || 0;
      const rowCost = lineCost(row, consignment);
      const quantity = row.quantity || 1;
      revenue = money(revenue + price);
      cost = money(cost + rowCost);
      count += quantity;
      byItem.add(row.itemName || 'Unnamed item', 1, quantity, price, rowCost);
      byCategory.add(category.get(row.sku) ?? 'No category', 1, quantity, price, rowCost);
    }
    units += count;
    byCustomer.add(invoice.customerName.trim() || 'Unknown', 1, count, revenue, cost);
    byType.add(invoice.rows[0]?.txMode === 'Live' ? 'Live selling' : 'Counter and online', 1, count, revenue, cost);
    const at = days.get(day) ?? { orders: 0, revenue: 0, cost: 0 };
    days.set(day, { orders: at.orders + 1, revenue: money(at.revenue + revenue), cost: money(at.cost + cost) });
  }

  const spent = new Map<string, number>();
  for (const e of expenses) {
    if (!includes(dayKey(e.date))) continue;
    const name = e.category.trim() || 'No category';
    spent.set(name, money((spent.get(name) ?? 0) + Number(e.amount)));
  }

  // Long periods are shown month by month.
  const sold = [...days.keys()].sort();
  const monthly = sold.length > 1 && daysIn({ from: sold[0]!, to: sold.at(-1)! }) > 62;
  const buckets = new Map<string, { key: string; orders: number; revenue: number; cost: number; profit: number }>();
  for (const day of sold) {
    const key = monthly ? day.slice(0, 7) : day;
    const at = buckets.get(key) ?? { key, orders: 0, revenue: 0, cost: 0, profit: 0 };
    const d = days.get(day)!;
    at.orders += d.orders;
    at.revenue = money(at.revenue + d.revenue);
    at.cost = money(at.cost + d.cost);
    at.profit = money(at.revenue - at.cost);
    buckets.set(key, at);
  }

  return {
    ...totals,
    units,
    items: byItem.list(),
    categories: byCategory.list(),
    customers: byCustomer.list(),
    types: byType.list(),
    expenseCategories: [...spent].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    monthly,
    buckets: [...buckets.values()],
  };
}
export type SalesReport = ReturnType<typeof salesReport>;

/**
 * The bars of the chart. Short periods show every day up to today, with or without sales,
 * so quiet days are visible. Long periods and all time keep the days or months that sold.
 */
export function chartBuckets(report: Pick<SalesReport, 'monthly' | 'buckets'>, range: Range, today: string): SalesReport['buckets'] {
  const to = range.to < today ? range.to : today;
  if (report.monthly || !report.buckets.length || range.from > to || daysIn({ from: range.from, to }) > 62) return report.buckets;
  const sold = new Map(report.buckets.map((b) => [b.key, b]));
  // Sales dated after today are kept too.
  const last = report.buckets.at(-1)!.key;
  const end = last > to ? last : to;
  return Array.from({ length: daysIn({ from: range.from, to: end }) }, (_, i) => {
    const key = shiftDay(range.from, i);
    return sold.get(key) ?? { key, orders: 0, revenue: 0, cost: 0, profit: 0 };
  });
}

/** A round number at or above the biggest bar, for the top of the chart. */
export function niceTop(value: number): number {
  if (value <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((step) => step * unit).find((top) => top >= value)!;
}

export const percentChange = (now: number, before: number): number | null => (before ? Math.round(((now - before) / Math.abs(before)) * 100) : null);

/** Everything not yet paid, whatever dates are chosen. Oldest first. */
export function unpaidReport(invoices: Invoice[], today: string) {
  const list = invoices
    .filter((i) => i.status !== 'Voided' && !isPaid(i.status) && i.total > 0)
    .map((i) => {
      const day = dayKey(i.date);
      return { invoiceNo: i.invoiceNo, customer: i.customerName.trim() || 'Unknown', day, age: Math.max(0, daysIn({ from: day || today, to: today }) - 1), total: i.total };
    })
    .sort((a, b) => b.age - a.age);
  const bucket = (label: string, from: number, to: number) => {
    const mine = list.filter((v) => v.age >= from && v.age <= to);
    return { label, count: mine.length, total: money(mine.reduce((n, v) => n + v.total, 0)) };
  };
  return {
    list,
    total: money(list.reduce((n, v) => n + v.total, 0)),
    ages: [bucket('0 to 7 days', 0, 7), bucket('8 to 30 days', 8, 30), bucket('Over 30 days', 31, Infinity)],
  };
}

/** What consignors are owed from paid sales in the dates, and what still waits for the buyer to pay. */
export function consignorReport(sales: SaleRow[], consignment: Consignment, range: Range) {
  const map = new Map<string, { name: string; sales: number; owed: number; remitted: number; open: number; pending: number }>();
  const rows: ConsignRow[] = consignRows(sales, consignment).filter((r) => inRange(range)(dayKey(r.sale.date)));
  for (const r of rows) {
    const c = map.get(r.consignor) ?? { name: r.consignor, sales: 0, owed: 0, remitted: 0, open: 0, pending: 0 };
    if (r.paid) {
      c.sales = money(c.sales + r.price);
      c.owed = money(c.owed + r.owed);
      if (r.remitted) c.remitted = money(c.remitted + r.owed);
      c.open = money(c.owed - c.remitted);
    } else c.pending = money(c.pending + r.owed);
    map.set(r.consignor, c);
  }
  return [...map.values()].sort((a, b) => b.open - a.open);
}

export const SLOW_DAYS = 60;

/** Stock as it is now. Slow movers have not sold (or been added) for 60 days. */
export function stockReport(items: Item[], sales: SaleRow[], today: string) {
  const lastSold = new Map<string, string>();
  for (const s of sales) {
    const day = dayKey(s.date);
    if (s.status !== 'Voided' && day > (lastSold.get(s.sku) ?? '')) lastSold.set(s.sku, day);
  }
  let units = 0;
  let cost = 0;
  let value = 0;
  let consigned = 0;
  const slow: { sku: string; name: string; stock: number; days: number; sold: boolean; tied: number }[] = [];
  for (const i of items) {
    if (i.stock <= 0) continue;
    units += i.stock;
    if (i.isConsigned) consigned += i.price * i.stock;
    else {
      cost += i.costPrice * i.stock;
      value += i.price * i.stock;
    }
    const last = lastSold.get(i.sku);
    const since = last ?? dayKey(i.createdAt ?? '');
    const days = since ? daysIn({ from: since, to: today }) - 1 : 0;
    if (days >= SLOW_DAYS) slow.push({ sku: i.sku, name: i.name, stock: i.stock, days, sold: !!last, tied: i.isConsigned ? 0 : money(i.costPrice * i.stock) });
  }
  return {
    units,
    soldOut: soldOut(items).length,
    cost: money(cost),
    value: money(value),
    consigned: money(consigned),
    low: lowStock(items).sort((a, b) => a.stock - b.stock),
    slow: slow.sort((a, b) => b.tied - a.tied || b.days - a.days),
  };
}
