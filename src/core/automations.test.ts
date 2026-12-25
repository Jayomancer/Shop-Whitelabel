import { describe, expect, it } from 'vitest';
import { addDay, backupDue, daysBetween, payoutsDue, postPicks, readDays, releasingSoon, slowItems } from './automations';
import type { ConsignRow } from './consign';
import type { Item } from './items';
import type { SaleRow } from './sales';

const item = (sku: string, over: Partial<Item> = {}) => ({ sku, name: sku, price: 100, costPrice: 50, stock: 1, createdAt: '2026-10-01', ...over }) as Item;
const sale = (sku: string, date: string, status = 'Paid') => ({ sku, date, status }) as SaleRow;
const list = (items: Item[], sales: SaleRow[] = [], drops = {}) => slowItems(items, sales, drops, '2026-12-01', 30).map((s) => [s.item.sku, s.days, s.suggested]);

describe('slow items', () => {
  it('suggests a bigger drop after twice as long, never below cost', () => {
    expect(list([item('A'), item('B', { createdAt: '2026-10-25' }), item('C', { costPrice: 95 }), item('D', { costPrice: 100 })])).toEqual([
      ['A', 61, 80], ['C', 61, 95], ['D', 61, null], ['B', 37, 90],
    ]);
  });
  it('starts again after a sale or a price drop, but not after a voided sale', () => {
    expect(list([item('A')], [sale('A', '2026-11-20')])).toEqual([]);
    expect(list([item('A')], [], { A: '2026-11-20' })).toEqual([]);
    expect(list([item('A')], [sale('A', '2026-11-20', 'Voided')])).toEqual([['A', 61, 80]]);
  });
  it('skips sold-out items and items without any date', () => {
    expect(list([item('A', { stock: 0 }), item('B', { createdAt: undefined })])).toEqual([]);
  });
});

it('lists consignors to pay after the waiting days', () => {
  const row = (consignor: string, owed: number, date: string, over = {}) => ({ consignor, owed, paid: true, remitted: false, sale: { date }, ...over }) as ConsignRow;
  const rows = [row('Ana', 10.1, '2026-11-01'), row('Ana', 20.2, '2026-11-24'), row('Ben', 90, '2026-11-25'), row('Cy', 50, '2026-11-01', { paid: false }), row('Di', 50, '2026-11-01', { remitted: true })];
  expect(payoutsDue(rows, '2026-12-01', 7)).toEqual([{ name: 'Ana', amount: 30.3, count: 2 }]);
});

it('reads saved days, falling back when they make no sense', () => {
  expect([readDays('unpaid', '5'), readDays('unpaid', '0'), readDays('unpaid', 'x'), readDays('payout', '0'), readDays('slow', undefined)]).toEqual([5, 3, 3, 0, 30]);
  expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
});

it('counts orders in their last day', () => {
  const now = Date.parse('2026-12-10T00:00:00Z');
  expect(releasingSoon(['2026-12-07T23:00:00Z', '2026-12-09T00:00:00Z'], 3, now)).toBe(1);
});

describe('what to post today', () => {
  const photo = (sku: string, over: Partial<Item> = {}) => item(sku, { photos: ['https://x/p.jpg'], ...over });
  const picks = (items: Item[], posted = {}) => postPicks(items, posted, '2026-12-01').map((i) => i.sku);
  it('puts price drops first, then new items, then the ones posted longest ago', () => {
    const items = [photo('OLD'), photo('NEW', { createdAt: '2026-11-30' }), photo('DROP', { oldPrice: 150 }), photo('POSTED', { createdAt: '2026-11-30' })];
    expect(picks(items, { POSTED: '2026-11-01' })).toEqual(['DROP', 'NEW', 'OLD']);
    expect(picks(items.slice(1), { POSTED: '2026-11-01' })).toEqual(['DROP', 'NEW', 'POSTED']);
  });
  it('rests posted items, stops at three a day and skips samples, sold-out items and items without a photo', () => {
    expect(picks([photo('A'), photo('B')], { A: '2026-11-25' })).toEqual(['B']);
    expect(picks([photo('A'), photo('B')], { X: '2026-12-01', Y: '2026-12-01' })).toEqual(['A']);
    expect(picks([photo('A', { stock: 0 }), item('B', { photos: [] }), photo('C', { photos: ['/assets/samples/gpu.jpg'] })])).toEqual([]);
  });
});

it('keeps saved days short and knows when a backup is due', () => {
  expect(addDay({ A: '2026-01-01', B: '2026-11-20' }, ['C'], '2026-12-01', 60)).toEqual({ B: '2026-11-20', C: '2026-12-01' });
  expect([backupDue('', '2026-12-08'), backupDue('2026-12-01', '2026-12-08'), backupDue('2026-12-02', '2026-12-08')]).toEqual([true, true, false]);
});
