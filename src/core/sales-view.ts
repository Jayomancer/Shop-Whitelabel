/** What the Sales screen shows: which invoices match, and what they add up to. */
import { dayKey } from './finance';
import { matches } from './format';
import { isOpen, money, SALE_STATUSES, type Invoice } from './sales';

export const SALE_PERIODS = { month: 'This month', today: 'Today', last: 'Last month', all: 'All time', custom: 'Custom range' } as const;
export type SalePeriod = keyof typeof SALE_PERIODS;

/** Sales from live selling, or everything else: the point of sale and online orders. */
export const SALE_SOURCES = { all: 'All sales', store: 'Store and online', live: 'Live selling' } as const;
export type SaleSource = keyof typeof SALE_SOURCES;

export const STATUS_FILTERS = ['', 'unpaid', ...SALE_STATUSES.filter((s) => s !== 'Pending' && s !== 'Reserved')] as const;

/** The first and last day of a period, as year-month-day. Blank means no limit. */
export function periodDays(period: SalePeriod, today: string, custom = { from: '', to: '' }): { from: string; to: string } {
  if (period === 'all') return { from: '', to: '' };
  if (period === 'custom') return custom;
  if (period === 'today') return { from: today, to: today };
  const [year, month] = today.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(year, month - (period === 'last' ? 2 : 1), 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return { from: day(first), to: day(last) };
}

export const isLive = (invoice: Invoice) => invoice.rows.some((r) => r.txMode === 'Live');

/** The different values of a live detail across an invoice's lines. */
export const liveNotes = (invoice: Invoice, field: 'liveCode' | 'secondMiner') => [...new Set(invoice.rows.map((r) => (r[field] ?? '').trim()).filter(Boolean))];

export const hasStatus = (invoice: Invoice, status: string) => !status || (status === 'unpaid' ? isOpen(invoice.status) : invoice.status === status);

export interface SaleSearch {
  source: SaleSource;
  from: string;
  to: string;
  /** A live code; blank means any. */
  code: string;
  query: string;
}

/** Everything but the status, so each status button can show its own count. */
export function findSales(invoices: Invoice[], { source, from, to, code, query }: SaleSearch): Invoice[] {
  const wanted = code.trim().toLowerCase();
  return invoices.filter(
    (i) =>
      (source === 'all' || isLive(i) === (source === 'live')) &&
      (!from || dayKey(i.date) >= from) &&
      (!to || dayKey(i.date) <= to) &&
      (!wanted || liveNotes(i, 'liveCode').some((c) => c.toLowerCase() === wanted)) &&
      matches(query, i.invoiceNo, i.customerName, ...i.rows.map((r) => `${r.itemName} ${r.sku} ${r.liveCode ?? ''} ${r.secondMiner ?? ''}`)),
  );
}

/** Live codes used in these invoices, each once, in the order they appear. */
export function liveCodes(invoices: Invoice[]): string[] {
  const codes = new Map<string, string>();
  for (const code of invoices.flatMap((i) => liveNotes(i, 'liveCode'))) if (!codes.has(code.toLowerCase())) codes.set(code.toLowerCase(), code);
  return [...codes.values()];
}

/** Totals of the invoices that still count. Voided ones add nothing. */
export function salesSummary(invoices: Invoice[]) {
  const counted = invoices.filter((i) => i.status !== 'Voided');
  const unpaid = counted.filter((i) => isOpen(i.status));
  const sum = (list: Invoice[]) => money(list.reduce((n, i) => n + i.total, 0));
  return {
    total: sum(counted),
    count: counted.length,
    paid: money(sum(counted) - sum(unpaid)),
    paidCount: counted.length - unpaid.length,
    unpaid: sum(unpaid),
    unpaidCount: unpaid.length,
    pieces: counted.reduce((n, i) => n + i.rows.reduce((q, r) => q + (Number(r.quantity) || 0), 0), 0),
  };
}
