import { describe, expect, it } from 'vitest';
import { cartTotal, discountAmount, groupInvoices, lineTotal, roundMoney } from './pricing';
import type { CartLine, SaleRow } from './types';

const line = (over: Partial<CartLine> = {}): CartLine => ({
  sku: 'A', name: 'A', unitPrice: 100, quantity: 2, stock: 5, discountType: 'none', discountValue: 0, ...over,
});

describe('pricing', () => {
  it('rounds to centavos', () => expect(roundMoney(1.005)).toBe(1.01));
  it('multiplies price by quantity', () => expect(lineTotal(line())).toBe(200));
  it('applies a fixed discount to the line', () => expect(lineTotal(line({ discountType: 'fixed', discountValue: 50 }))).toBe(150));
  it('applies a percent discount', () => expect(lineTotal(line({ discountType: 'percent', discountValue: 10 }))).toBe(180));
  it('never discounts below zero', () => {
    expect(discountAmount(200, 'fixed', 999)).toBe(200);
    expect(discountAmount(200, 'percent', 500)).toBe(200);
    expect(discountAmount(200, 'fixed', -5)).toBe(0);
  });
  it('ignores discounts when the feature is off', () =>
    expect(cartTotal([line({ discountType: 'fixed', discountValue: 50 })], false)).toBe(200));
});

describe('groupInvoices', () => {
  const row = (id: number, invoiceNo: string, date: string, totalPrice: number): SaleRow => ({
    id, invoiceNo, date, totalPrice, customerName: 'C', sku: 'A', itemName: 'A', quantity: 1, status: 'Paid', comments: '',
  });
  it('merges lines and sorts newest first', () => {
    const out = groupInvoices([row(1, 'INV-1', '2026-01-01', 0.1), row(2, 'INV-1', '2026-01-01', 0.2), row(3, 'INV-2', '2026-02-01', 5)]);
    expect(out.map((i) => i.invoiceNo)).toEqual(['INV-2', 'INV-1']);
    expect(out[1]?.total).toBe(0.3);
  });
});
