import { describe, expect, it } from 'vitest';
import { addViewed, inPriceRange, related, savedDetails, savedStrings, type Product } from './store';

const product = (sku: string, categories: string[], stock = 1) => ({ sku, categories, stock, price: 1, name: sku, createdAt: sku }) as Product;

describe('store extras', () => {
  it('suggests other things in stock from the same categories', () => {
    const a = product('a', ['Phones']);
    expect(related(a, [a, product('b', ['Phones']), product('c', ['Phones'], 0), product('d', ['Bags'])]).map((p) => p.sku)).toEqual(['b']);
  });
  it('filters by price, ignoring empty boxes', () => {
    expect([inPriceRange(5, '', ''), inPriceRange(5, '6', ''), inPriceRange(5, '', '4'), inPriceRange(5, '5', '5')]).toEqual([true, false, false, true]);
  });
  it('keeps recently viewed items once, newest first', () => {
    expect(addViewed(['a', 'b'], 'b')).toEqual(['b', 'a']);
  });
  it('survives damaged saved data', () => {
    expect(savedStrings('{oops')).toEqual([]);
    expect(savedDetails('5')).toBeNull();
    expect(savedDetails('{"name":"Ana","phone":9}')).toEqual({ name: 'Ana', phone: '', email: '', address: '' });
  });
});
