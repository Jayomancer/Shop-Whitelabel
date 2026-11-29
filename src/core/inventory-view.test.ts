import { describe, expect, it } from 'vitest';
import { changeCount, editItem, editsProblem, EMPTY_VIEW, filterItems, separatePieces, sortItems, stockTotals, suppliers } from './inventory-view';
import type { Item } from './items';

const item = (sku: string, extra: Partial<Item> = {}): Item => ({
  sku, name: sku, category: 'Toys', costPrice: 10, price: 25, stock: 2, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: ['p'], ...extra,
});
const items = [item('A', { supplierName: 'Jo ', isConsigned: true, createdAt: '2026-01-02' }), item('B', { price: 5, stock: 0, extraCategories: ['Sale'], createdAt: '2026-03-01' }), item('C', { stock: 9, photos: [], createdAt: '2026-02-01' })];
const codes = (list: Item[]) => list.map((i) => i.sku).join('');

describe('inventory filters', () => {
  const find = (patch: Partial<typeof EMPTY_VIEW>, query = '') => codes(filterItems(items, { ...EMPTY_VIEW, ...patch }, query));
  it('filters by supplier, stock, consignment and any category', () => {
    expect(find({ supplier: 'Jo' })).toBe('A');
    expect(find({ stock: 'in' })).toBe('AC');
    expect(find({ stock: 'low' })).toBe('A');
    expect(find({ stock: 'out' })).toBe('B');
    expect(find({ stock: 'nophoto' })).toBe('C');
    expect(find({ consigned: 'no' })).toBe('BC');
    expect(find({ category: 'Sale' })).toBe('B');
    expect(find({}, 'sale')).toBe('B');
  });
  it('sorts both ways', () => {
    expect(codes(sortItems(items, ''))).toBe('ABC');
    expect(codes(sortItems(items, 'new'))).toBe('BCA');
    expect(codes(sortItems(items, 'old'))).toBe('ACB');
    expect(codes(sortItems(items, 'price'))).toBe('BAC');
    expect(codes(sortItems(items, 'stock-desc'))).toBe('CAB');
  });
  it('totals the listed stock', () => expect(stockTotals(items)).toEqual({ units: 11, cost: 110, value: 275, profit: 165 }));
  it('lists each supplier once', () => expect(suppliers(items)).toEqual(['Jo']));
});

describe('table editing', () => {
  it('forgets a change that is put back', () => {
    const changed = editItem({}, items[0]!, 'price', 30);
    expect(changeCount(changed)).toBe(1);
    expect(editItem(changed, items[0]!, 'price', 25)).toEqual({});
  });
  it('points to the item with a bad value', () => expect(editsProblem(items, { A: { stock: 1.5 } })).toMatch(/^A: Stock/));
});

describe('separate codes', () => {
  it('counts up and skips used codes', () => {
    const made = separatePieces(item('TY-0007', { stock: 3 }), ['ty-0008']);
    expect(made.map((i) => [i.sku, i.stock])).toEqual([['TY-0007', 1], ['TY-0009', 1], ['TY-0010', 1]]);
    expect(separatePieces(item('ROBOT', { stock: 2 }), []).map((i) => i.sku)).toEqual(['ROBOT-1', 'ROBOT-2']);
  });
});
