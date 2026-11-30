/** Figures for the Expenses and Customers screens. */
import { customerKey, dayKey, isPaid, lineCost, periodReport, type Consignment, type Customer, type CustomerStats, type Expense } from './finance';
import { money, type Invoice, type SaleRow } from './sales';

const total = (rows: SaleRow[], value: (row: SaleRow) => number) => money(rows.reduce((sum, r) => sum + value(r), 0));
const price = (r: SaleRow) => Number(r.totalPrice) || 0;

/** The profit cards for one month, or for all time when the month is empty. */
export function profitCards(invoices: Invoice[], expenses: Expense[], month: string, consignment: Consignment) {
  const includes = (day: string) => day.startsWith(month);
  const report = periodReport(invoices, expenses, includes, consignment);
  const inView = invoices.filter((i) => i.status !== 'Voided' && includes(dayKey(i.date)));
  const paid = inView.filter((i) => isPaid(i.status)).flatMap((i) => i.rows);
  const waiting = inView.filter((i) => !isPaid(i.status)).flatMap((i) => i.rows);
  const consigned = paid.filter((r) => r.isConsigned);
  const sales = total(consigned, price);
  const owed = total(consigned, (r) => lineCost(r, consignment));
  return {
    revenue: report.revenue,
    pending: total(waiting, price),
    cost: report.cost,
    expenses: report.expenses,
    gross: report.gross,
    net: report.net,
    consigned: { sales, pending: total(waiting.filter((r) => r.isConsigned), price), owed, cut: money(sales - owed) },
  };
}

/** Spending per category, biggest first. */
export function byCategory(expenses: Expense[]) {
  const map = new Map<string, number>();
  for (const e of expenses) {
    const name = e.category || 'Other';
    map.set(name, money((map.get(name) ?? 0) + Number(e.amount)));
  }
  return [...map].map(([name, sum]) => ({ name, total: sum })).sort((a, b) => b.total - a.total);
}

export const CUSTOMER_FILTERS = { all: 'All', unpaid: 'Has unpaid balance', repeat: 'Repeat buyers', none: 'No orders yet' } as const;
export type CustomerFilter = keyof typeof CUSTOMER_FILTERS;
const NOTHING: CustomerStats = { orders: 0, paid: 0, unpaid: 0, last: '' };
export const statsFor = (stats: Map<string, CustomerStats>, c: Customer) => stats.get(customerKey(c.name)) ?? NOTHING;

export function customerMatches(filter: CustomerFilter, s: CustomerStats): boolean {
  if (filter === 'unpaid') return s.unpaid > 0;
  if (filter === 'repeat') return s.orders >= 2;
  if (filter === 'none') return s.orders === 0;
  return true;
}

/** The cards above the customer list. Only saved customers are counted. */
export function customerOverview(customers: Customer[], stats: Map<string, CustomerStats>) {
  const counts: Record<CustomerFilter, number> = { all: customers.length, unpaid: 0, repeat: 0, none: 0 };
  let owed = 0;
  let paid = 0;
  let top: { name: string; paid: number } | null = null;
  for (const c of customers) {
    const s = statsFor(stats, c);
    for (const f of ['unpaid', 'repeat', 'none'] as const) if (customerMatches(f, s)) counts[f] += 1;
    owed = money(owed + s.unpaid);
    paid = money(paid + s.paid);
    if (s.paid > 0 && (!top || s.paid > top.paid)) top = { name: c.name, paid: s.paid };
  }
  return { counts, owed, paid, top };
}

export const CUSTOMER_SORTS = { name: 'Name', orders: 'Most orders', paid: 'Highest spending', unpaid: 'Highest unpaid', last: 'Latest purchase' } as const;
export type CustomerSort = keyof typeof CUSTOMER_SORTS;

/** Names run A to Z and the other columns biggest or latest first. Reversing flips that. Ties stay in name order. */
export function sortCustomers(customers: Customer[], stats: Map<string, CustomerStats>, sort: CustomerSort, reversed = false): Customer[] {
  const flip = reversed ? -1 : 1;
  return [...customers].sort((a, b) => {
    const byName = a.name.localeCompare(b.name);
    if (sort === 'name') return byName * flip;
    const x = statsFor(stats, a);
    const y = statsFor(stats, b);
    return (sort === 'last' ? y.last.localeCompare(x.last) : y[sort] - x[sort]) * flip || byName;
  });
}

/** A number that a phone can dial, or an empty string. */
export function dialNumber(phone: string): string {
  return phone.replace(/\D/g, '').length >= 6 ? phone.replace(/[^\d+]/g, '') : '';
}
