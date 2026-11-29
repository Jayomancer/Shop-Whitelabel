import { describe, expect, it } from 'vitest';
import { addToCart, findByCode, lineFor, linesProblem } from './cart';
import { itemProblem, photoList, suggestSku, type Item } from './items';
import { cartTotals, editPayload, groupInvoices, isOpen, priceLine, toLine, toPayload, today, type Line, type SaleRow } from './sales';

const line: Line = { sku: 'A', name: 'Item', quantity: 3, unitPrice: 99.99, unitCost: 50, discountType: 'none', discountValue: 0, isConsigned: false, consignorPercent: null };
const row: SaleRow = { id: 1, invoiceNo: 'INV-1', date: '2026-01-02T12:00:00Z', customerName: 'Ana', sku: 'A', itemName: 'Item', quantity: 3, totalCost: 150, totalPrice: 200, status: 'Reserved', discountType: 'percent', discountVal: 33.33, comments: '', isConsigned: false, consignorPercent: null };

describe('prices', () => {
  it('rounds to centavos', () => expect(priceLine(line).total).toBe(299.97));
  it('applies fixed and percent discounts', () => {
    expect(priceLine({ ...line, discountType: 'fixed', discountValue: 10 }).total).toBe(289.97);
    expect(priceLine({ ...line, discountType: 'percent', discountValue: 10 }).total).toBe(269.97);
  });
  it('never discounts below zero, and stores what was applied', () => {
    expect(priceLine({ ...line, discountType: 'fixed', discountValue: 999 })).toMatchObject({ total: 0, storedValue: 299.97 });
    expect(priceLine({ ...line, discountType: 'percent', discountValue: 150 })).toMatchObject({ total: 0, storedValue: 100 });
    expect(priceLine({ ...line, discountType: 'fixed', discountValue: -5 }).total).toBe(299.97);
  });
  it('totals a cart', () => {
    expect(cartTotals([line, { ...line, discountType: 'fixed', discountValue: 99.97 }])).toEqual({ subtotal: 599.94, discount: 99.97, total: 499.97, cost: 300, margin: 199.97 });
  });
  it('sends consignor share only for consigned items', () => {
    expect(toPayload({ ...line, consignorPercent: 70 }).consignorPercent).toBeNull();
    expect(toPayload({ ...line, isConsigned: true, consignorPercent: 70 }).consignorPercent).toBe(70);
  });
});

describe('editing an invoice', () => {
  const original = toLine(row);
  it('keeps the saved total when pricing is untouched', () => {
    expect(editPayload(original, { line: original, total: 200 }).totalPrice).toBe(200);
  });
  it('recalculates when the quantity changes, keeping unit cost', () => {
    const changed = editPayload({ ...original, quantity: 1 }, { line: original, total: 200 });
    expect(changed.totalPrice).toBeCloseTo(66.67, 1);
    expect(changed.totalCost).toBe(50);
  });
  it('finds the price before a fixed discount', () => {
    expect(toLine({ ...row, discountType: 'fixed', discountVal: 100, totalPrice: 200 }).unitPrice).toBe(100);
  });
});

describe('invoices', () => {
  it('groups rows and puts the newest first', () => {
    const list = groupInvoices([row, { ...row, id: 2 }, { ...row, id: 3, invoiceNo: 'INV-2', date: '2026-02-01T12:00:00Z' }]);
    expect(list.map((i) => [i.invoiceNo, i.total, i.rows.length])).toEqual([['INV-2', 200, 1], ['INV-1', 400, 2]]);
  });
  it('locks paid invoices', () => {
    expect(isOpen('Reserved')).toBe(true);
    expect(isOpen('Paid')).toBe(false);
  });
  it('uses the local day', () => expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05'));
});

describe('items', () => {
  const item: Item = { sku: 'A', name: 'N', category: '', costPrice: 0, price: 1, stock: 1, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [] };
  it('suggests the next code', () => {
    expect(suggestSku('Computer Parts', ['CP-0009', 'PH-0100'])).toBe('CP-0010');
    expect(suggestSku('Phones', [])).toBe('PH-0001');
  });
  it('merges photo columns', () => expect(photoList('a', ['a', 'b', ''])).toEqual(['a', 'b']));
  it('explains bad input', () => {
    expect(itemProblem(item)).toBe('');
    expect(itemProblem({ ...item, stock: 1.5 })).not.toBe('');
    expect(itemProblem({ ...item, price: Number.NaN })).not.toBe('');
  });
});

describe('cart', () => {
  const item: Item = { sku: 'PH-1', name: 'Phone', category: '', costPrice: 5, price: 10, stock: 2, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [] };
  it('raises the quantity instead of adding twice, up to the stock', () => {
    const one = addToCart([], item).cart;
    const two = addToCart(one, item).cart;
    expect(two).toHaveLength(1);
    expect(two[0]!.quantity).toBe(2);
    expect(addToCart(two, item).problem).toContain('Only 2');
  });
  it('counts stock already held by the invoice being edited', () => {
    const lines = [{ ...lineFor(item), quantity: 3 }];
    expect(linesProblem(lines, [item])).not.toBe('');
    expect(linesProblem(lines, [item], { 'PH-1': 1 })).toBe('');
  });
  it('refuses empty carts, bad quantities and missing items', () => {
    expect(linesProblem([], [item])).not.toBe('');
    expect(linesProblem([{ ...lineFor(item), quantity: Number.NaN }], [item])).not.toBe('');
    expect(linesProblem([lineFor(item)], [])).toContain('no longer');
  });
  it('finds a scanned code regardless of case', () => expect(findByCode([item], ' ph-1 ')).toBe(item));
});
