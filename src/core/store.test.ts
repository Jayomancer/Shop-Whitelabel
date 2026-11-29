import { describe, expect, it } from 'vitest';
import { fulfillmentMoves, orderActions, refundable } from './orders';
import { cartLines, categoryList, checkoutProblem, plainText, readCart, setQuantity, sortProducts, trackStep, type Product } from './store';

const product = (over: Partial<Product>): Product => ({ sku: 'A', name: 'A', category: 'Phones', categories: ['Phones'], price: 100, stock: 3, photos: [], description: '', condition: '', createdAt: '2026-01-01', ...over });

describe('store', () => {
  it('reads extra categories', () => expect(categoryList('Phones', '|Gifts|Phones|')).toEqual(['Phones', 'Gifts']));
  it('turns markup into plain text', () => expect(plainText('<p>Hi <b>there</b></p><script>x</script>')).toBe('Hi there\nx'));
  it('keeps the cart within stock', () => {
    const a = product({});
    expect(setQuantity([], a, 9)).toEqual([{ sku: 'A', quantity: 3 }]);
    expect(setQuantity([{ sku: 'A', quantity: 1 }], a, 0)).toEqual([]);
  });
  it('drops sold-out and removed items from the cart', () => {
    const lines = cartLines([{ sku: 'A', quantity: 5 }, { sku: 'B', quantity: 1 }, { sku: 'C', quantity: 1 }], [product({}), product({ sku: 'B', stock: 0 })]);
    expect(lines.map((l) => [l.product.sku, l.quantity, l.total])).toEqual([['A', 3, 300]]);
  });
  it('survives a damaged saved cart', () => {
    expect(readCart('oops')).toEqual([]);
    expect(readCart('[{"sku":"A","quantity":-2},{"quantity":1}]')).toEqual([{ sku: 'A', quantity: 1 }]);
  });
  it('puts sold-out items last', () => {
    expect(sortProducts([product({ sku: 'out', stock: 0, price: 1 }), product({ sku: 'in' })], 'low').map((p) => p.sku)).toEqual(['in', 'out']);
  });
  it('checks checkout details', () => {
    const good = { name: 'Ana', phone: '0917 123 4567', email: '', address: 'Las Pinas City', notes: '' };
    expect(checkoutProblem(good)).toBe('');
    expect(checkoutProblem({ ...good, phone: '12' })).not.toBe('');
  });
  it('places an order on the progress line', () => {
    expect(trackStep('pending', 'pending')).toBe(0);
    expect(trackStep('confirmed', null)).toBe(1);
    expect(trackStep('completed', 'shipped')).toBe(3);
  });
});

describe('orders', () => {
  it('offers only allowed actions', () => {
    expect(orderActions({ status: 'completed', refundStatus: 'refunded' })).toEqual([]);
    expect(orderActions({ status: 'confirmed', refundStatus: 'none' })).toEqual(['complete', 'cancel']);
  });
  it('moves fulfillment only on completed orders', () => {
    expect(fulfillmentMoves({ status: 'pending', fulfillment: 'pending' })).toEqual({});
    expect(fulfillmentMoves({ status: 'completed', fulfillment: 'packed' })).toEqual({ next: 'shipped', back: 'pending' });
  });
  it('subtracts earlier refunds', () => {
    const items = [{ id: 1, sku: 'A', name: 'A', quantity: 3, unitPrice: 10, total: 30, imageUrl: null }];
    expect(refundable(items, [{ id: 1, sku: 'A', quantity: 2, amount: 20, reason: 'x', createdAt: '' }])[0]!.left).toBe(1);
  });
});
