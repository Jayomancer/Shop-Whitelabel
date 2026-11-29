import { describe, expect, it } from 'vitest';
import { addMany, cartProfit, lineProfit } from './cart';
import type { Item } from './items';
import { parseDay, showDate, showDateTime } from './dates';
import type { Line } from './sales';

describe('dates', () => {
  it('shows month first', () => {
    expect(showDate('2026-03-05')).toBe('03/05/2026');
    expect(showDate('2026-03-05T12:00:00.000Z')).toBe('03/05/2026');
    expect(showDate('')).toBe('');
    expect(showDateTime('2026-03-05T12:00:00')).toBe('03/05/2026, 12:00 PM');
  });
  it('reads typed dates', () => {
    expect(parseDay('3/5/2026')).toBe('2026-03-05');
    expect(parseDay('03052026')).toBe('2026-03-05');
    expect(parseDay('13/05/2026')).toBe('');
    expect(parseDay('02/30/2026')).toBe('');
    expect(parseDay('3/5/26')).toBe('');
  });
});

describe('sale cost and profit', () => {
  const line: Line = { sku: 'A', name: 'A', quantity: 2, unitPrice: 150, unitCost: 100, discountType: 'fixed', discountValue: 20, isConsigned: false, consignorPercent: null };
  it('takes cost times quantity from the discounted total', () => {
    expect(lineProfit(line)).toEqual({ cost: 200, profit: 80 });
  });
  it('counts the consignor share as the cost of a consigned item', () => {
    const consigned = { ...line, sku: 'B', isConsigned: true, consignorPercent: 75 };
    expect(lineProfit(consigned)).toEqual({ cost: 210, profit: 70 });
    expect(cartProfit([line, consigned])).toEqual({ cost: 410, profit: 150 });
  });
});

describe('adding several items', () => {
  const item = (sku: string, stock: number): Item => ({ sku, name: sku, category: '', costPrice: 1, price: 2, stock, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [] });
  it('adds what it can and says what it could not', () => {
    const first = addMany([], [item('A', 1), item('B', 2)]);
    expect(first.problem).toBe('');
    const again = addMany(first.cart, [item('A', 1), item('B', 2)]);
    expect(again.cart.map((l) => l.quantity)).toEqual([1, 2]);
    expect(again.problem).toBe('Only 1 of A in stock.');
  });
});
