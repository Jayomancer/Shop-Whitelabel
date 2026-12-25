import { expect, test } from 'vitest';
import { itemCaption } from './caption';

test('a caption has the name, price, condition and link', () => {
  expect(itemCaption({ name: 'GPU ', sku: 'J08 1', condition: 'Pre-owned', description: '', stock: 1 }, '₱1,500.00', 'https://shop.example')).toBe(
    'GPU\n\nPrice: ₱1,500.00\nCondition: Pre-owned\nOnly 1 available\n\nSee photos and order here:\nhttps://shop.example/share/J08%201',
  );
});

test('empty details are left out and long descriptions are cut at a word', () => {
  const text = itemCaption({ name: 'SSD', sku: 'S1', condition: '', description: 'word '.repeat(100), stock: 5 }, '₱10.00', 'https://x');
  expect(text).not.toContain('Condition');
  expect(text).not.toContain('Only 1');
  expect(text).toContain('word…');
});

test('an old price makes it a price-drop post', () => {
  expect(itemCaption({ name: 'SSD', sku: 'S1', condition: '', description: '', stock: 5 }, '₱90.00', 'https://x', '₱100.00')).toMatch(/^PRICE DROP! SSD\n\nNow ₱90.00 \(was ₱100.00\)\n\n/);
});
