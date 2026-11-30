import { describe, expect, it } from 'vitest';
import { newArrivals, alertPrefs, SEEN_LIMIT, type Arrival } from './alerts';
import { attention, footerMissing, isSnoozed, niceMax, onlineSummary, periodRange, recentSales, salesTrend, shortMoney, snooze, summary, topSellers } from './dashboard';
import type { Item } from './items';
import type { Order } from './orders';
import { groupInvoices, type SaleRow } from './sales';

const row = (extra: Partial<SaleRow>): SaleRow => ({
  id: 1, invoiceNo: 'INV-1', date: '2026-11-29T12:00:00.000Z', customerName: 'Ana', sku: 'A', itemName: 'Robot', quantity: 1,
  totalCost: 60, totalPrice: 100, status: 'Paid', discountType: 'none', discountVal: 0, comments: '', isConsigned: false, consignorPercent: null, ...extra,
});
const item = (stock: number, photos: string[] = ['x']) => ({ sku: `S${stock}`, name: 'Item', stock, photos }) as unknown as Item;
const order = (extra: Partial<Order>) => ({ id: '1', status: 'pending', fulfillment: 'pending', total: 50, createdAt: '2026-11-29T12:00:00.000Z', ...extra }) as Order;
const none = { settlements: [], items: [], defaults: {} };

describe('dashboard dates', () => {
  it('runs weeks from Monday to Sunday', () => {
    expect(periodRange('weekly', '2026-11-29')).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(periodRange('weekly', '2026-11-30')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });
  it('covers whole months and years', () => {
    expect(periodRange('monthly', '2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('yearly', '2026-02-10')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange('daily', '2026-02-10')).toEqual({ from: '2026-02-10', to: '2026-02-10' });
  });
});

describe('dashboard numbers', () => {
  const invoices = groupInvoices([
    row({}),
    row({ id: 2, invoiceNo: 'INV-2', status: 'Reserved', date: '2026-01-05T12:00:00.000Z', totalPrice: 40 }),
    row({ id: 3, invoiceNo: 'INV-3', status: 'Voided' }),
  ]);
  const expenses = [{ id: 1, date: '2026-11-29T12:00:00.000Z', category: 'Rent', description: '', amount: 10, paymentMethod: 'Cash', autoApply: false }];
  it('counts paid sales in the dates and every open balance', () => {
    const s = summary(invoices, expenses, [item(0), item(2), item(9)], periodRange('daily', '2026-11-29'), none);
    expect(s).toMatchObject({ revenue: 100, paidOrders: 1, cost: 60, expenses: 10, expenseCount: 1, net: 30, stockUnits: 11, low: 1, soldOut: 1, unpaid: { count: 1, total: 40 } });
  });
  it('splits online from the rest', () => {
    const orders = [order({}), order({ id: '2', status: 'completed', total: 25 }), order({ id: '3', status: 'completed', fulfillment: 'delivered', createdAt: '2025-01-01T12:00:00.000Z' })];
    expect(onlineSummary(orders, periodRange('daily', '2026-11-29'), 100)).toEqual({ pending: 1, fulfilling: 1, sales: 25, count: 1, share: 25 });
  });
  it('compares the trend with the days before', () => {
    const rows = [row({}), row({ id: 2, invoiceNo: 'INV-2', date: '2026-11-20T12:00:00.000Z', totalPrice: 50 })];
    const t = salesTrend(groupInvoices(rows), 7, '2026-11-29');
    expect(t.bars).toHaveLength(7);
    expect(t).toMatchObject({ total: 100, change: 100, isNew: false, best: { day: '2026-11-29', total: 100 } });
    expect(salesTrend([], 7, '2026-11-29')).toMatchObject({ total: 0, change: null, isNew: false, best: null });
  });
});

describe('activity', () => {
  const invoices = groupInvoices([
    row({}),
    row({ id: 2, invoiceNo: 'INV-2', sku: 'B', itemName: 'Car', quantity: 3, totalPrice: 30 }),
    row({ id: 3, invoiceNo: 'INV-3', status: 'Reserved' }),
    row({ id: 4, invoiceNo: 'INV-4', date: '2026-01-05T12:00:00.000Z' }),
  ]);
  const day = periodRange('daily', '2026-11-29');
  it('ranks by pieces sold and lists only paid sales in the dates', () => {
    expect(topSellers(invoices, day).map((s) => [s.sku, s.count, s.revenue])).toEqual([['B', 3, 30], ['A', 1, 100]]);
    expect(recentSales(invoices, day).map((i) => i.invoiceNo)).toEqual(['INV-2', 'INV-1']);
  });
  it('rounds the chart scale', () => {
    expect([0, 90, 130, 240, 260, 501, 1000].map(niceMax)).toEqual([100, 100, 200, 250, 500, 1000, 1000]);
    expect([0, 800, 1250, 12000, 1200000].map((n) => shortMoney(n, '₱'))).toEqual(['₱0', '₱800', '₱1.25k', '₱12k', '₱1.2M']);
  });
});

describe('needs attention', () => {
  it('lists only what is waiting', () => {
    const list = attention({ items: [item(0), item(1, []), item(8)], invoices: [], orders: [order({})], money: String });
    expect(list.map((a) => a.key)).toEqual(['pending', 'low', 'out', 'photos']);
    expect(attention({ money: String })).toEqual([]);
  });
  it('counts missing footer details', () => {
    expect(footerMissing({})).toBe(5);
    expect(footerMissing({ legal: { name: 'a', address: 'b', phone: 'c', email: 'd', policies: { returns: 'none' } } })).toBe(0);
  });
  it('stays snoozed until it grows or the day arrives', () => {
    const now = new Date(2026, 10, 29, 22);
    const low = { key: 'low' as const, n: 2 };
    const day = snooze({}, low, 'tomorrow', now);
    expect(isSnoozed(day, low, now)).toBe(true);
    expect(isSnoozed(day, { ...low, n: 3 }, now)).toBe(false);
    expect(isSnoozed(day, low, new Date(2026, 10, 30, 0, 1))).toBe(false);
    expect(isSnoozed(snooze({}, low, 'worse', now), low, new Date(2027, 5, 1))).toBe(true);
  });
});

describe('new-order alerts', () => {
  const arrival = (id: string, status = 'pending'): Arrival => ({ id, status, orderNo: id, customerName: '', total: 1 });
  it('says nothing the first time', () => expect(newArrivals([arrival('a')], null)).toEqual({ fresh: [], seen: ['a'] }));
  it('announces only unseen waiting orders', () => {
    const next = newArrivals([arrival('c', 'cancelled'), arrival('b'), arrival('a')], ['a']);
    expect(next.fresh.map((o) => o.id)).toEqual(['b']);
    expect(next.seen).toEqual(['a', 'c', 'b']);
  });
  it('remembers a limited number', () => expect(newArrivals([arrival('new')], Array.from({ length: SEEN_LIMIT }, (_, i) => String(i))).seen).toHaveLength(SEEN_LIMIT));
  it('has the chime on unless switched off', () => {
    expect(alertPrefs(null)).toEqual({ sound: true, desktop: false });
    expect(alertPrefs({ sound: false, desktop: true })).toEqual({ sound: false, desktop: true });
  });
});
