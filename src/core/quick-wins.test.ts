import { expect, test } from 'vitest';
import { sampleItems, type Item } from './items';
import { messengerLink } from './page';

const item = (sku: string, photos: string[]) => ({ sku, photos }) as Item;

test('only items whose every picture is a sample picture count as samples', () => {
  const found = sampleItems([
    item('A', ['/assets/samples/gpu.jpg']),
    item('B', ['https://shop.example/assets/samples/ssd.jpg']),
    item('C', []),
    item('D', ['https://db.example/photos/real.jpg']),
    item('E', ['/assets/samples/gpu.jpg', 'https://db.example/photos/real.jpg']),
  ]);
  expect(found.map((i) => i.sku)).toEqual(['A', 'B']);
});

test('the saved Messenger link wins, and unsafe links are ignored', () => {
  const saved = (messenger: string) => ({ landing: { contact: { messenger } } });
  expect(messengerLink(saved('https://m.me/saved'), 'https://m.me/file')).toBe('https://m.me/saved');
  expect(messengerLink(saved('javascript:alert(1)'), 'https://m.me/file')).toBe('https://m.me/file');
  expect(messengerLink({})).toBe('');
});
