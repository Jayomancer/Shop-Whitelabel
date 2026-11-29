/** Rules for customers, expenses, reports and the money tracker. Same results as the previous app. */
import { money, type Invoice, type SaleRow, type SaleStatus } from './sales';

export const isPaid = (status: SaleStatus) => status === 'Paid' || status === 'Packed' || status === 'Shipped' || status === 'Delivered';

/** The calendar day of a saved date, in the viewer's own time zone. Plain days are kept as they are. */
export function dayKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y! - 1}-12` : `${y}-${String(m! - 1).padStart(2, '0')}`;
}

// ───────────── Consignment cost ─────────────
export interface Settlement {
  saleId: string;
  type: 'percentage' | 'amount';
  value: number;
  status?: 'pending' | 'remitted';
}

export interface Consignment {
  settlements: Settlement[];
  /** Share set on each consigned item, and its consignor's name. */
  items: { sku: string; consignPercent: number | null; supplierName: string }[];
  /** Usual share per consignor name. */
  defaults: Record<string, number>;
}

const DEFAULT_SHARE = 70;
const given = (v: unknown): v is number | string => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/** What a sold line cost the shop. For consigned goods that is what is owed to the consignor. */
export function lineCost(row: SaleRow, consignment: Consignment): number {
  const cost = Number(row.totalCost) || 0;
  if (!row.isConsigned) return cost;
  const price = Number(row.totalPrice) || 0;
  const share = (percent: number) => money((price * Math.min(100, Math.max(0, percent))) / 100);
  const capped = (value: number) => Math.min(price, Math.max(0, value));

  const saved = consignment.settlements.find((s) => s.saleId === String(row.id));
  if (saved) return saved.type === 'amount' ? capped(Number(saved.value)) : share(Number(saved.value));
  if (row.consignSplitType === 'amount' && given(row.consignSplitAmount)) return capped(Number(row.consignSplitAmount));

  // The share saved on the sale wins, then a fixed capital. Sales with neither
  // fall back to the item's share, then the consignor's usual share.
  if (given(row.consignorPercent) && (Number(row.consignorPercent) > 0 || row.consignSplitType === 'percentage')) return share(Number(row.consignorPercent));
  if (given(row.consignSplitAmount)) return capped(Number(row.consignSplitAmount));
  if (cost > 0) return capped(cost);
  const item = consignment.items.find((i) => i.sku === row.sku);
  const usual = item ? consignment.defaults[item.supplierName.trim()] : undefined;
  return share(given(item?.consignPercent) ? Number(item!.consignPercent) : given(usual) ? Number(usual) : DEFAULT_SHARE);
}

// ───────────── Monthly report ─────────────
export interface Expense {
  id: number;
  date: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  autoApply: boolean;
}

export interface Ranked {
  name: string;
  count: number;
  revenue: number;
}

function rank(map: Map<string, Ranked>, name: string, count: number, revenue: number) {
  const at = map.get(name) ?? { name, count: 0, revenue: 0 };
  map.set(name, { name, count: at.count + count, revenue: money(at.revenue + revenue) });
}
const best = (map: Map<string, Ranked>) => [...map.values()].sort((a, b) => b.revenue - a.revenue);

/** Only paid sales count as revenue. Voided invoices are left out completely. */
export function monthReport(invoices: Invoice[], expenses: Expense[], month: string, consignment: Consignment) {
  return periodReport(invoices, expenses, (day) => day.startsWith(month), consignment);
}

/** The same figures for any set of days. */
export function periodReport(invoices: Invoice[], expenses: Expense[], includes: (day: string) => boolean, consignment: Consignment) {
  const inPeriod = invoices.filter((i) => i.status !== 'Voided' && includes(dayKey(i.date)));
  const paid = inPeriod.filter((i) => isPaid(i.status));
  const days = new Map<string, { day: string; orders: number; revenue: number; cost: number }>();
  const items = new Map<string, Ranked>();
  const customers = new Map<string, Ranked>();
  let revenue = 0;
  let cost = 0;
  for (const invoice of paid) {
    const day = dayKey(invoice.date);
    const at = days.get(day) ?? { day, orders: 0, revenue: 0, cost: 0 };
    at.orders += 1;
    for (const row of invoice.rows) {
      const price = Number(row.totalPrice) || 0;
      const rowCost = lineCost(row, consignment);
      at.revenue = money(at.revenue + price);
      at.cost = money(at.cost + rowCost);
      revenue = money(revenue + price);
      cost = money(cost + rowCost);
      rank(items, row.itemName || 'Unnamed item', row.quantity || 1, price);
    }
    days.set(day, at);
    rank(customers, invoice.customerName.trim() || 'Unknown', 1, invoice.total);
  }
  const entries = expenses.filter((e) => includes(dayKey(e.date)));
  const spent = money(entries.reduce((sum, e) => sum + Number(e.amount), 0));
  const gross = money(revenue - cost);
  const net = money(gross - spent);
  return {
    orders: inPeriod.length,
    expenseCount: entries.length,
    paidOrders: paid.length,
    revenue,
    average: paid.length ? money(revenue / paid.length) : 0,
    cost,
    gross,
    expenses: spent,
    net,
    margin: revenue > 0 ? (net / revenue) * 100 : 0,
    days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    topItems: best(items),
    topCustomers: best(customers),
  };
}

// ───────────── Customers ─────────────
export interface Customer {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

export interface CustomerStats {
  orders: number;
  paid: number;
  unpaid: number;
  last: string;
}

export const customerKey = (name: string) => name.trim().toLowerCase();

export function customerStats(invoices: Invoice[]): Map<string, CustomerStats> {
  const map = new Map<string, CustomerStats>();
  for (const invoice of invoices) {
    if (invoice.status === 'Voided') continue;
    const key = customerKey(invoice.customerName);
    const s = map.get(key) ?? { orders: 0, paid: 0, unpaid: 0, last: '' };
    s.orders += 1;
    if (isPaid(invoice.status)) s.paid = money(s.paid + invoice.total);
    else s.unpaid = money(s.unpaid + invoice.total);
    if (invoice.date > s.last) s.last = invoice.date;
    map.set(key, s);
  }
  return map;
}

/** The small text beside a name in the customer drop-down. */
export function orderCounts(invoices: Invoice[]): (name: string) => string {
  const stats = customerStats(invoices);
  return (name) => {
    const orders = stats.get(customerKey(name))?.orders ?? 0;
    return orders === 0 ? 'No orders yet' : `${orders} ${orders === 1 ? 'order' : 'orders'}`;
  };
}

// ───────────── Money tracker ─────────────
export const MONEY_IN = ['Product Sales', 'Opening Balance', 'Personal Money Added', 'Other Income', 'Other'];
export const MONEY_OUT = ['Inventory Purchase', 'Business Expense', 'Personal Withdrawal', 'Other'];

export interface Movement {
  id: string;
  date: string;
  type: 'in' | 'out';
  account: string;
  category: string;
  description: string;
  amount: number;
  transferId: string | null;
}

export interface Fund {
  id: string;
  name: string;
  account: string | null;
  monthlyTarget: number;
}

export interface Contribution {
  id: string;
  fundId: string;
  date: string;
  amount: number;
  description: string;
}

/** Balances per account. Protected savings stay in the balance but are not spendable. */
export function moneySummary(movements: Movement[], funds: Fund[], contributions: Contribution[], accounts: string[], savingsAccount: string, month: string) {
  const rows = new Map(accounts.map((name) => [name, { name, balance: 0, protected: 0 }]));
  const account = (name: string) => {
    let row = rows.get(name);
    if (!row) rows.set(name, (row = { name, balance: 0, protected: 0 }));
    return row;
  };
  let moneyIn = 0;
  let moneyOut = 0;
  for (const m of movements) {
    const value = Number(m.amount) || 0;
    const row = account(m.account || accounts[0]!);
    row.balance = money(row.balance + (m.type === 'out' ? -value : value));
    // Moving money between your own accounts is not income or spending.
    if (m.transferId) continue;
    if (m.type === 'out') moneyOut = money(moneyOut + value);
    else moneyIn = money(moneyIn + value);
  }
  const savings = funds.map((fund) => {
    const mine = contributions.filter((c) => c.fundId === fund.id);
    const sum = (list: Contribution[]) => money(list.reduce((n, c) => n + Number(c.amount), 0));
    const held = fund.account || savingsAccount;
    const total = sum(mine);
    if (total) account(held).protected = money(account(held).protected + total);
    return { ...fund, account: held, usual: !fund.account, total, thisMonth: sum(mine.filter((c) => c.date.startsWith(month))) };
  });
  const list = [...rows.values()];
  const total = money(list.reduce((n, r) => n + r.balance, 0));
  const kept = money(savings.reduce((n, f) => n + f.total, 0));
  return { accounts: list, savings, total, protected: kept, spendable: money(total - kept), moneyIn, moneyOut };
}

/** Descriptions of the two rows that make up a transfer. */
export const transferText = (direction: 'To' | 'From', account: string, note: string) => `${direction} ${account}${note ? ` — ${note}` : ''}`;
export const transferNote = (description: string) => description.split(' — ').slice(1).join(' — ');
