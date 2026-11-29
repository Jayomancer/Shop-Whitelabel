/** Filtering, sorting, totals and table editing for the inventory screen. */
import { lowStock, soldOut } from './dashboard';
import { matches } from './format';
import { itemProblem, type Item } from './items';
import { money } from './sales';

export const STOCK_FILTERS = [
  ['', 'All stock'],
  ['in', 'In stock'],
  ['low', 'Running low'],
  ['out', 'Sold out'],
  ['nophoto', 'No photo'],
] as const;

export const SORTS = [
  ['', 'Item code'],
  ['new', 'Newest first'],
  ['old', 'Oldest first'],
  ['name', 'Name A to Z'],
  ['name-desc', 'Name Z to A'],
  ['price', 'Price, low to high'],
  ['price-desc', 'Price, high to low'],
  ['stock', 'Stock, low to high'],
  ['stock-desc', 'Stock, high to low'],
] as const;

export interface ItemView {
  category: string;
  supplier: string;
  stock: string;
  consigned: '' | 'yes' | 'no';
  sort: string;
  layout: 'cards' | 'table';
}

export const EMPTY_VIEW: ItemView = { category: '', supplier: '', stock: '', consigned: '', sort: '', layout: 'cards' };

export const itemCategories = (item: Item) => [item.category, ...(item.extraCategories ?? [])].filter(Boolean);
export const suppliers = (items: Item[]) => [...new Set(items.map((i) => i.supplierName.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function filterItems(items: Item[], view: Pick<ItemView, 'category' | 'supplier' | 'stock' | 'consigned'>, query: string): Item[] {
  const byStock =
    view.stock === 'in' ? items.filter((i) => i.stock > 0)
    : view.stock === 'low' ? lowStock(items)
    : view.stock === 'out' ? soldOut(items)
    : view.stock === 'nophoto' ? items.filter((i) => i.stock > 0 && !i.photos.length)
    : items;
  return byStock.filter(
    (i) =>
      (!view.category || itemCategories(i).includes(view.category)) &&
      (!view.supplier || i.supplierName.trim() === view.supplier) &&
      (!view.consigned || i.isConsigned === (view.consigned === 'yes')) &&
      matches(query, i.name, i.sku, i.supplierName, ...itemCategories(i)),
  );
}

export function sortItems(items: Item[], sort: string): Item[] {
  const [key, direction] = sort.split('-');
  const sign = direction === 'desc' || key === 'new' ? -1 : 1;
  const compare: Record<string, (a: Item, b: Item) => number> = {
    new: (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''),
    old: (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''),
    name: (a, b) => a.name.localeCompare(b.name),
    price: (a, b) => a.price - b.price,
    stock: (a, b) => a.stock - b.stock,
  };
  const by = compare[key ?? ''];
  return by ? [...items].sort((a, b) => sign * by(a, b)) : items;
}

/** What the listed stock cost and would sell for. */
export function stockTotals(items: Item[]) {
  let units = 0;
  let cost = 0;
  let value = 0;
  for (const i of items) {
    const n = Math.max(0, i.stock);
    units += n;
    cost += i.costPrice * n;
    value += i.price * n;
  }
  return { units, cost: money(cost), value: money(value), profit: money(value - cost) };
}

// ───────────── Editing in the table ─────────────
export type Editable = 'name' | 'category' | 'costPrice' | 'price' | 'stock' | 'supplierName';
export type Edits = Record<string, Partial<Pick<Item, Editable>>>;

/** Records one change. Putting a value back to what is saved removes it. */
export function editItem<K extends Editable>(edits: Edits, item: Item, key: K, value: Item[K]): Edits {
  const next: Partial<Item> = { ...edits[item.sku], [key]: value };
  if (value === item[key]) delete next[key];
  const all = { ...edits, [item.sku]: next };
  if (!Object.keys(next).length) delete all[item.sku];
  return all;
}

export const changeCount = (edits: Edits) => Object.values(edits).reduce((n, e) => n + Object.keys(e).length, 0);

export function editsProblem(items: Item[], edits: Edits): string {
  for (const item of items) {
    const change = edits[item.sku];
    if (!change) continue;
    const problem = itemProblem({ ...item, ...change });
    if (problem) return `${item.sku}: ${problem}`;
  }
  return '';
}

// ───────────── One code for each piece ─────────────
/** Copies of a new item, one in stock each, with the codes counting up from the first. */
export function separatePieces(item: Item, existing: string[]): Item[] {
  const match = /^(.*?)(\d+)$/.exec(item.sku);
  const prefix = match ? match[1]! : `${item.sku}-`;
  const width = match ? match[2]!.length : 1;
  let number = match ? Number(match[2]) : 1;
  const taken = new Set(existing.map((s) => s.toLowerCase()));
  const pieces: Item[] = [];
  while (pieces.length < item.stock) {
    const sku = `${prefix}${String(number++).padStart(width, '0')}`;
    if (!taken.has(sku.toLowerCase())) pieces.push({ ...item, sku, stock: 1 });
  }
  return pieces;
}
