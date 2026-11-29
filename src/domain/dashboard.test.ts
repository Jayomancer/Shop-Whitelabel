import { describe, expect, it } from 'vitest';
import { periodStart, salesSummary, stockSummary } from './dashboard';
import type { Item, SaleRow, SaleStatus } from './types';

const now = new Date(2026, 10, 29, 15, 0); // Sunday 29 November 2026

describe('periodStart', () => {
  it('starts today at midnight', () => expect(periodStart('today', now)).toEqual(new Date(2026, 10, 29)));
  it('starts the week on Monday, including on a Sunday', () => expect(periodStart('week', now)).toEqual(new Date(2026, 10, 23)));
  it('starts the month and year', () => {
    expect(periodStart('month', now)).toEqual(new Date(2026, 10, 1));
    expect(periodStart('year', now)).toEqual(new Date(2026, 0, 1));
  });
});

describe('salesSummary', () => {
  const row = (id: number, status: SaleStatus, date: Date, totalPrice: number): SaleRow => ({
    id, invoiceNo: `INV-${id}`, status, date: date.toISOString(), totalPrice,
    customerName: 'C', sku: 'A', itemName: 'A', quantity: 1, comments: '',
  });
  it('counts paid sales in the period and all unpaid ones, ignoring voided', () => {
    const rows = [
      row(1, 'Paid', new Date(2026, 10, 29, 9), 100),
      row(2, 'Paid', new Date(2026, 10, 28, 9), 50),
      row(3, 'Reserved', new Date(2026, 0, 2), 30),
      row(4, 'Voided', new Date(2026, 10, 29, 9), 999),
    ];
    expect(salesSummary(rows, 'today', now)).toEqual({ paidTotal: 100, paidCount: 1, unpaidTotal: 30, unpaidCount: 1 });
  });
});

describe('stockSummary', () => {
  const item = (sku: string, stock: number): Item => ({
    sku, name: sku, category: '', costPrice: 10, price: 25, stock,
    isConsigned: false, supplierName: '', consignPercent: null, description: '', imageUrl: '',
  });
  it('totals stock and lists low items, fewest first', () => {
    const out = stockSummary([item('A', 5), item('B', 2), item('C', 0)], 2);
    expect([out.units, out.cost, out.retail]).toEqual([7, 70, 175]);
    expect(out.low.map((i) => i.sku)).toEqual(['C', 'B']);
  });
});
