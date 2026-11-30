import { describe, expect, it } from 'vitest';
import type { Invoice, SaleRow, SaleStatus } from './sales';
import { findSales, liveCodes, periodDays, salesSummary } from './sales-view';

const sale = (invoiceNo: string, date: string, status: SaleStatus, total: number, more: Partial<SaleRow> = {}): Invoice => ({
  invoiceNo, date: `${date}T12:00:00.000Z`, customerName: 'Ana', status, comments: '', total,
  rows: [{ id: 1, invoiceNo, date, customerName: 'Ana', sku: 'a', itemName: 'Bag', quantity: 2, totalCost: 0, totalPrice: total, status, discountType: 'none', discountVal: 0, comments: '', isConsigned: false, consignorPercent: null, ...more }],
});
const list = [
  sale('1', '2026-11-02', 'Paid', 100),
  sale('2', '2026-11-20', 'Reserved', 50, { txMode: 'Live', liveCode: 'LS1', secondMiner: 'Dina' }),
  sale('3', '2026-10-05', 'Voided', 70, { txMode: 'Live', liveCode: 'ls1' }),
];
const any = { source: 'all', from: '', to: '', code: '', query: '' } as const;
const numbers = (found: Invoice[]) => found.map((i) => i.invoiceNo);

describe('sales screen', () => {
  it('works out the days of each period', () => {
    expect(periodDays('month', '2026-11-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodDays('last', '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodDays('today', '2026-11-30')).toEqual({ from: '2026-11-30', to: '2026-11-30' });
    expect(periodDays('all', '2026-11-30')).toEqual({ from: '', to: '' });
  });

  it('filters by source, day, live code and second miner', () => {
    expect(numbers(findSales(list, { ...any, source: 'live' }))).toEqual(['2', '3']);
    expect(numbers(findSales(list, { ...any, source: 'store' }))).toEqual(['1']);
    expect(numbers(findSales(list, { ...any, from: '2026-11-01', to: '2026-11-30' }))).toEqual(['1', '2']);
    expect(numbers(findSales(list, { ...any, code: 'Ls1' }))).toEqual(['2', '3']);
    expect(numbers(findSales(list, { ...any, query: 'dina' }))).toEqual(['2']);
  });

  it('lists each live code once and leaves voided sales out of totals', () => {
    expect(liveCodes(list)).toEqual(['LS1']);
    expect(salesSummary(list)).toEqual({ total: 150, count: 2, paid: 100, paidCount: 1, unpaid: 50, unpaidCount: 1, pieces: 4 });
  });
});
