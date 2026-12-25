/** Numbers and reminders for the home screen. Same rules as the previous app. */
import { dayKey, isPaid, periodReport, type Consignment, type Expense } from './finance';
import type { Item } from './items';
import type { Order } from './orders';
import { obj, text, type Json } from './page';
import { money, type Invoice } from './sales';

// ───────────── Date ranges ─────────────
export const PERIODS = [
  ['daily', 'Daily'],
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['yearly', 'Yearly'],
  ['custom', 'Custom range'],
] as const;
export type Period = (typeof PERIODS)[number][0];
/** How the chosen dates are named on the cards. */
export const PERIOD_NAMES: Record<Period, { short: string; owner: string }> = {
  daily: { short: 'Today', owner: "Today's" },
  weekly: { short: 'This week', owner: "This week's" },
  monthly: { short: 'This month', owner: "This month's" },
  yearly: { short: 'This year', owner: "This year's" },
  custom: { short: 'Selected period', owner: 'Selected period' },
};
export interface Range {
  from: string;
  to: string;
}

const asDay = (d: Date) => dayKey(d.toISOString());
const local = (day: string) => new Date(`${day}T12:00:00`);

export function shiftDay(day: string, by: number): string {
  const d = local(day);
  d.setDate(d.getDate() + by);
  return asDay(d);
}

/** Weeks run Monday to Sunday. */
export function periodRange(period: Exclude<Period, 'custom'>, today: string): Range {
  const d = local(today);
  if (period === 'weekly') {
    const from = shiftDay(today, -((d.getDay() + 6) % 7));
    return { from, to: shiftDay(from, 6) };
  }
  if (period === 'monthly') return { from: `${today.slice(0, 7)}-01`, to: asDay(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)) };
  if (period === 'yearly') return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  return { from: today, to: today };
}

export const inRange = (range: Range) => (day: string) => day >= range.from && day <= range.to;

// ───────────── Summary ─────────────
export const LOW_STOCK = 3;
export const lowStock = (items: Item[]) => items.filter((i) => i.stock > 0 && i.stock <= LOW_STOCK);
export const soldOut = (items: Item[]) => items.filter((i) => i.stock <= 0);

/** Money still to collect. Always every open invoice, whatever dates are chosen. */
export function unpaidInvoices(invoices: Invoice[]) {
  const list = invoices.filter((i) => i.status !== 'Voided' && !isPaid(i.status) && i.total > 0);
  return { count: list.length, total: money(list.reduce((n, i) => n + i.total, 0)) };
}

export function summary(invoices: Invoice[], expenses: Expense[], items: Item[], range: Range, consignment: Consignment) {
  return {
    ...periodReport(invoices, expenses, inRange(range), consignment),
    stockUnits: items.reduce((n, i) => n + Math.max(0, i.stock), 0),
    low: lowStock(items).length,
    soldOut: soldOut(items).length,
    unpaid: unpaidInvoices(invoices),
  };
}

/** Orders to pack or ship: finished orders that have not been delivered. */
export const toFulfil = (orders: Order[]) => orders.filter((o) => o.status === 'completed' && o.fulfillment !== 'delivered');

export function onlineSummary(orders: Order[], range: Range, paidSales: number) {
  const done = orders.filter((o) => o.status === 'completed' && inRange(range)(dayKey(o.createdAt)));
  const sales = money(done.reduce((n, o) => n + o.total, 0));
  return {
    pending: orders.filter((o) => o.status === 'pending').length,
    fulfilling: toFulfil(orders).length,
    sales,
    count: done.length,
    share: paidSales > 0 ? Math.round(Math.max(0, Math.min(100, (sales / paidSales) * 100))) : 0,
  };
}

// ───────────── Activity ─────────────
const paidIn = (invoices: Invoice[], range: Range) => invoices.filter((i) => isPaid(i.status) && inRange(range)(dayKey(i.date)));

/** Items sold in the chosen dates: most pieces first, then most money. */
export function topSellers(invoices: Invoice[], range: Range, limit = 5) {
  const map = new Map<string, { sku: string; name: string; count: number; revenue: number }>();
  for (const row of paidIn(invoices, range).flatMap((i) => i.rows)) {
    const key = row.sku || row.itemName;
    const at = map.get(key) ?? { sku: row.sku, name: row.itemName || 'Unnamed item', count: 0, revenue: 0 };
    map.set(key, { ...at, count: at.count + (row.quantity || 1), revenue: money(at.revenue + (Number(row.totalPrice) || 0)) });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.revenue - a.revenue).slice(0, limit);
}

/** The newest paid sales in the chosen dates. */
export const recentSales = (invoices: Invoice[], range: Range, limit = 5) =>
  paidIn(invoices, range).sort((a, b) => b.date.localeCompare(a.date) || b.invoiceNo.localeCompare(a.invoiceNo)).slice(0, limit);

// ───────────── Sales trend ─────────────
/** The next round number at or above the tallest bar, for the top gridline. */
export function niceMax(value: number): number {
  if (!(value > 0)) return 100;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n >= value)!;
}

/** Short money for the chart's side: 800, 1.2k, 12k, 1.2M. */
export function shortMoney(value: number, sign: string): string {
  const cut = (n: number) => String(Math.round(n * 100) / 100);
  if (value >= 1_000_000) return `${sign}${cut(value / 1_000_000)}M`;
  if (value >= 1000) return `${sign}${cut(value / 1000)}k`;
  return `${sign}${cut(value)}`;
}

/** Paid sales per day for the last `days` days, compared with the same number of days before. */
export function salesTrend(invoices: Invoice[], days: number, today: string) {
  const byDay = new Map<string, number>();
  for (const invoice of invoices) {
    if (!isPaid(invoice.status)) continue;
    const day = dayKey(invoice.date);
    byDay.set(day, money((byDay.get(day) ?? 0) + invoice.total));
  }
  const window = (end: string) => Array.from({ length: days }, (_, i) => shiftDay(end, i - days + 1)).map((day) => ({ day, total: byDay.get(day) ?? 0 }));
  const sum = (list: { total: number }[]) => money(list.reduce((n, d) => n + d.total, 0));
  const bars = window(today);
  const total = sum(bars);
  const before = sum(window(shiftDay(today, -days)));
  const best = bars.reduce((top, d) => (d.total > top.total ? d : top), bars[0]!);
  return {
    bars,
    total,
    /** Percent against the earlier days. Null when there is nothing to compare. */
    change: before > 0 ? Math.round(((total - before) / before) * 100) : null,
    isNew: before === 0 && total > 0,
    best: best.total > 0 ? best : null,
    average: money(total / days),
  };
}

// ───────────── Needs attention ─────────────
export type AttentionKey = 'pending' | 'ship' | 'unpaid' | 'low' | 'out' | 'photos' | 'footer' | 'release' | 'payout' | 'slow' | 'post' | 'backup';
export interface Attention {
  key: AttentionKey;
  /** How many things are waiting. A snoozed reminder returns when this grows. */
  n: number;
  title: string;
  detail: string;
  action: string;
  link: string;
  urgent: boolean;
}

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** Store details customers look for at the bottom of the page. */
export function footerMissing(config: Json): number {
  const legal = obj(config.legal);
  const missing = ['name', 'address', 'phone', 'email'].filter((k) => !text(legal[k])).length;
  const hasPolicy = Object.values(obj(legal.policies)).some((v) => text(v));
  return missing + (hasPolicy ? 0 : 1);
}

export function attention(input: {
  items?: Item[];
  invoices?: Invoice[];
  orders?: Order[];
  /** The store page settings; leave out when the viewer cannot change them. */
  page?: Json;
  /** Confirmed orders the app will cancel within a day. */
  releasing?: number;
  payouts?: { name: string; amount: number; count: number }[];
  /** How many items have not sold for a while. */
  slow?: number;
  /** How many items are picked for a Facebook post today. */
  posts?: number;
  backup?: boolean;
  money: (value: number) => string;
}): Attention[] {
  const list: Attention[] = [];
  const add = (key: AttentionKey, n: number, title: string, detail: string, action: string, link: string, urgent = false) => {
    if (n > 0) list.push({ key, n, title, detail, action, link, urgent });
  };
  if (input.orders) {
    const pending = input.orders.filter((o) => o.status === 'pending').length;
    add('pending', pending, `${many(pending, 'online order')} waiting for you`, 'Confirm or decline so customers are not left waiting.', 'Review orders', '/orders?status=pending', true);
    add('release', input.releasing ?? 0, `${many(input.releasing ?? 0, 'unpaid order')} about to be cancelled`, 'Mark the paid ones as paid now. The rest are cancelled and their stock returns.', 'Check orders', '/orders?status=confirmed', true);
    const ship = toFulfil(input.orders).length;
    add('ship', ship, `${many(ship, 'order')} to pack or ship`, 'Mark them packed, shipped or delivered.', 'Pack & ship', '/orders?status=completed');
  }
  if (input.invoices) {
    const unpaid = unpaidInvoices(input.invoices);
    add('unpaid', unpaid.count, `${many(unpaid.count, 'unpaid sale')}, ${input.money(unpaid.total)}`, 'Money still to collect.', 'Collect payment', '/sales?status=unpaid', true);
  }
  if (input.items) {
    const low = lowStock(input.items).length;
    add('low', low, `${many(low, 'item')} running low (1 to ${LOW_STOCK} left)`, 'Review inventory and restock soon.', 'Restock', '/inventory?stock=low');
    const out = soldOut(input.items).length;
    add('out', out, many(out, 'sold-out item'), 'Hidden from the store until restocked.', 'Restock', '/inventory?stock=out');
    const bare = input.items.filter((i) => i.stock > 0 && !i.photos.length).length;
    add('photos', bare, `${many(bare, 'item')} without a photo`, 'Photos help items sell.', 'Add photos', '/inventory?stock=nophoto');
  }
  if (input.payouts?.length) {
    const total = input.payouts.reduce((sum, p) => sum + p.amount, 0);
    const names = input.payouts.slice(0, 3).map((p) => `${p.name} ${input.money(p.amount)}`).join(', ');
    const rest = input.payouts.length - 3;
    add('payout', input.payouts.reduce((sum, p) => sum + p.count, 0), `Pay ${many(input.payouts.length, 'consignor')}, ${input.money(total)}`, `${names}${rest > 0 ? ` and ${rest} more` : ''}.`, 'Pay consignors', '/consignment', true);
  }
  add('post', input.posts ?? 0, `${many(input.posts ?? 0, 'item')} to post today`, 'Each one has a Facebook caption ready.', 'See picks', '/inventory?post=1');
  add('backup', input.backup ? 1 : 0, 'Download your weekly backup', 'Keep a copy of your inventory, sales and customers.', 'Back up', '/settings?tab=automations');
  add('slow', input.slow ?? 0, `${many(input.slow ?? 0, 'item')} not selling`, 'See suggested lower prices.', 'Review prices', '/inventory?slow=1');
  if (input.page) {
    const missing = footerMissing(input.page);
    add('footer', missing, 'Store footer not finished', `${many(missing, 'detail')} missing, such as address, contact or a shop policy.`, 'Finish footer', '/design');
  }
  return list;
}

// ───────────── Snoozing reminders ─────────────
export type SnoozeChoice = 'tomorrow' | 'week' | 'worse';
export type Snoozes = Partial<Record<AttentionKey, { n: number; until: number | null }>>;

export function snooze(snoozes: Snoozes, item: Pick<Attention, 'key' | 'n'>, choice: SnoozeChoice, now = new Date()): Snoozes {
  let until: number | null = null;
  if (choice !== 'worse') {
    // Comes back at the start of that day.
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (choice === 'week' ? 7 : 1));
    until = d.getTime();
  }
  return { ...snoozes, [item.key]: { n: item.n, until } };
}

/** Hidden while the number has not grown and the chosen time has not passed. */
export function isSnoozed(snoozes: Snoozes, item: Pick<Attention, 'key' | 'n'>, now = new Date()): boolean {
  const saved = snoozes[item.key];
  return !!saved && item.n <= saved.n && (saved.until === null || now.getTime() < saved.until);
}
