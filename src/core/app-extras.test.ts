import { describe, expect, it } from 'vitest';
import { readImportRows } from './item-import';
import { fromOldMenu, fullOrder, moveEntry, shownMenu } from './menu';
import { ownPhotos, swapPhoto, worthIt } from './photo-shrink';
import { toXlsx } from './xlsx';
import { readXlsx } from './xlsx-read';

describe('Excel import', () => {
  it('reads back a sheet written by this app', async () => {
    const rows = await readXlsx(toXlsx([{ name: 'Items', rows: [['sku', 'name', 'price', 'stock'], ['A-1', 'Bag & <Box>', 99.5, 2]] }, { name: 'Other', rows: [['x']] }]));
    expect(rows).toEqual([['sku', 'name', 'price', 'stock'], ['A-1', 'Bag & <Box>', '99.5', '2']]);
    expect(readImportRows(rows).rows[0]).toEqual({ sku: 'A-1', values: { name: 'Bag & <Box>', price: 99.5, stock: 2 } });
  });
  it('refuses a file that is not a spreadsheet', async () => {
    await expect(readXlsx(new TextEncoder().encode('sku,name\n1,2 and some more text here'))).rejects.toThrow('could not be read');
  });
});

describe('menu', () => {
  const pages = ['/dashboard', '/pos', '/sales', '/settings'];
  it('keeps the usual order when nothing is saved', () => {
    expect(fullOrder(pages, { order: [], hidden: [] })).toEqual(pages);
  });
  it('places new screens, hides chosen ones and drops empty headings', () => {
    const layout = { order: ['/sales', '/dashboard', '§Later', '/settings'], hidden: ['/sales', '/dashboard', '/settings'] };
    expect(fullOrder(pages, layout)).toEqual(['/sales', '/dashboard', '/pos', '§Later', '/settings']);
    expect(shownMenu(pages, layout)).toEqual(['/dashboard', '/pos', '§Later', '/settings']);
    expect(shownMenu(['/pos'], { order: ['/pos', '§Empty'], hidden: [] })).toEqual(['/pos']);
  });
  it('understands the previous app', () => {
    expect(fromOldMenu({ order: ['sideNavSalesBtn', '|', 'sideNavMoneyBtn', 'sideNavBackBtn'], hidden: ['sideNavMoneyBtn'], names: { pe: 'Mine' } }))
      .toEqual({ order: ['/sales', '§Mine', '/money'], hidden: ['/money'] });
  });
  it('moves within the list only', () => {
    expect(moveEntry(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveEntry(['a', 'b'], 0, 1)).toEqual(['b', 'a']);
  });
});

describe('photo shrinking', () => {
  it('only touches the shop\'s own pictures', () => {
    const items = [{ sku: 'a', photos: ['https://x/mine/1.jpg', 'https://other/2.jpg'] }] as never;
    expect(ownPhotos(items, 'https://x/mine/')).toEqual([{ sku: 'a', url: 'https://x/mine/1.jpg' }]);
    expect([worthIt(100, 79), worthIt(100, 90)]).toEqual([true, false]);
    expect(swapPhoto(['a', 'b'], 'b', 'c')).toEqual(['a', 'c']);
  });
});
