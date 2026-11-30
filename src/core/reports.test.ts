import { describe, expect, it } from 'vitest';
import type { Item } from './items';
import { chartBuckets, consignorReport, niceTop, percentChange, reportRange, shiftMonth, salesReport, stockReport, unpaidReport } from './reports';
import { groupInvoices, type SaleRow } from './sales';
import { columnName, crc32, sheetNames, toXlsx } from './xlsx';

const row = (extra: Partial<SaleRow>): SaleRow => ({
  id: 1, invoiceNo: 'INV-1', date: '2026-11-10T12:00:00.000Z', customerName: 'Ana', sku: 'A', itemName: 'Robot', quantity: 1,
  totalCost: 60, totalPrice: 100, status: 'Paid', discountType: 'none', discountVal: 0, comments: '', isConsigned: false, consignorPercent: null, ...extra,
});
const item = (sku: string, extra: Partial<Item> = {}) => ({ sku, name: sku, category: 'Toys', costPrice: 10, price: 25, stock: 2, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [], ...extra }) as Item;
const none = { settlements: [], items: [], defaults: {} };
const custom = { from: '2026-11-01', to: '2026-11-10' };

describe('report dates', () => {
  const at = (p: Parameters<typeof reportRange>[0]) => reportRange(p, '2026-01-15', custom);
  it('handles months across years', () => {
    expect(at('this_month')).toEqual({ range: { from: '2026-01-01', to: '2026-01-31' }, before: { from: '2025-12-01', to: '2025-12-31' } });
    expect(at('last_month').range).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(at('quarter').range).toEqual({ from: '2026-01-01', to: '2026-03-31' });
    expect(at('year').before).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(at('all').before).toBeNull();
  });
  it('takes a picked month and the one before it', () => {
    expect(reportRange('month', '2026-01-15', custom, '2024-03')).toEqual({ range: { from: '2024-03-01', to: '2024-03-31' }, before: { from: '2024-02-01', to: '2024-02-29' } });
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
  it('compares custom dates with the same number of days before', () => {
    expect(at('custom').before).toEqual({ from: '2026-10-22', to: '2026-10-31' });
    expect(reportRange('custom', '2026-01-15', { from: custom.to, to: custom.from }).range).toEqual(custom);
    expect(at('last_30').range).toEqual({ from: '2025-12-17', to: '2026-01-15' });
  });
});

describe('sales report', () => {
  const rows = [
    row({}),
    row({ id: 2, quantity: 2, sku: 'B', itemName: 'Car', totalPrice: 50, totalCost: 20 }),
    row({ id: 3, invoiceNo: 'INV-2', date: '2026-09-01T12:00:00.000Z', txMode: 'Live' }),
    row({ id: 4, invoiceNo: 'INV-3', status: 'Reserved', totalPrice: 70, customerName: 'Ben' }),
    row({ id: 5, invoiceNo: 'INV-4', status: 'Voided' }),
  ];
  const expenses = [{ id: 1, date: '2026-11-02T12:00:00.000Z', category: 'Rent', description: '', amount: 30, paymentMethod: 'Cash', autoApply: false }];
  const report = salesReport(groupInvoices(rows), expenses, [item('A')], { from: '2026-01-01', to: '2026-12-31' }, none);
  it('breaks paid sales down', () => {
    expect(report).toMatchObject({ revenue: 250, cost: 140, expenses: 30, net: 80, units: 4, monthly: true });
    expect(report.items.map((g) => [g.name, g.units, g.revenue, g.profit])).toEqual([['Robot', 2, 200, 80], ['Car', 2, 50, 30]]);
    expect(report.categories.map((g) => g.name)).toEqual(['Toys', 'No category']);
    expect(report.types.map((g) => g.name)).toEqual(['Counter and online', 'Live selling']);
    expect(report.buckets.map((b) => b.key)).toEqual(['2026-09', '2026-11']);
    expect(report.expenseCategories).toEqual([{ name: 'Rent', total: 30 }]);
  });
  it('lists unpaid sales by age', () => {
    const u = unpaidReport(groupInvoices(rows), '2026-11-29');
    expect(u.total).toBe(70);
    expect(u.list[0]).toMatchObject({ customer: 'Ben', age: 19 });
    expect(u.ages.map((a) => a.count)).toEqual([0, 1, 0]);
  });
  it('shows no change when there is nothing before', () => {
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(50, 100)).toBe(-50);
  });
});

describe('consignors and stock', () => {
  it('adds up what is still owed', () => {
    const consignment = { ...none, items: [{ sku: 'A', consignPercent: 80, supplierName: 'Jo' }] };
    const list = consignorReport([row({ isConsigned: true, consignorPercent: 80 }), row({ id: 2, isConsigned: true, consignorPercent: 80, consignRemitted: true }), row({ id: 3, invoiceNo: 'INV-9', status: 'Reserved', isConsigned: true, consignorPercent: 80 })], consignment, custom);
    expect(list).toEqual([{ name: 'Jo', sales: 200, owed: 160, remitted: 80, open: 80, pending: 80 }]);
  });
  it('separates own capital and finds slow movers', () => {
    const s = stockReport([item('A', { createdAt: '2026-01-01' }), item('B', { isConsigned: true }), item('C', { stock: 0 })], [], '2026-11-29');
    expect(s).toMatchObject({ units: 4, soldOut: 1, cost: 20, value: 50, consigned: 50 });
    expect(s.slow).toMatchObject([{ sku: 'A', sold: false, tied: 20 }]);
  });
});

describe('excel file', () => {
  it('names columns and sheets safely', () => {
    expect([0, 25, 26, 52].map(columnName)).toEqual(['A', 'Z', 'AA', 'BA']);
    expect(sheetNames(['a/b', 'A B', ''])).toEqual(['a b', 'A B 2', 'Sheet']);
  });
  it('writes a zip archive', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const file = toXlsx([{ name: 'One', rows: [['Name', 'Total'], ['<=1+1> & "x"', 5]] }]);
    expect([...file.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect(new TextDecoder().decode(file)).toContain('&lt;=1+1&gt; &amp; &quot;x&quot;');
  });
});

describe('report chart', () => {
  const bucket = (key: string) => ({ key, orders: 1, revenue: 10, cost: 4, profit: 6 });
  const month = { from: '2026-11-01', to: '2026-11-30' };
  it('shows quiet days up to today', () => {
    const all = chartBuckets({ monthly: false, buckets: [bucket('2026-11-02')] }, month, '2026-11-04');
    expect(all.map((b) => [b.key, b.revenue])).toEqual([['2026-11-01', 0], ['2026-11-02', 10], ['2026-11-03', 0], ['2026-11-04', 0]]);
  });
  it('keeps later-dated sales, months and all time as they are', () => {
    expect(chartBuckets({ monthly: false, buckets: [bucket('2026-11-05')] }, month, '2026-11-04')).toHaveLength(5);
    expect(chartBuckets({ monthly: true, buckets: [bucket('2026-11')] }, month, '2026-11-04')).toHaveLength(1);
    expect(chartBuckets({ monthly: false, buckets: [bucket('2026-11-02')] }, { from: '0000-01-01', to: '9999-12-31' }, '2026-11-04')).toHaveLength(1);
  });
  it('rounds the top of the scale up', () => {
    expect([0, 7, 100, 128500, 3200].map(niceTop)).toEqual([1, 10, 100, 200000, 4000]);
  });
});
