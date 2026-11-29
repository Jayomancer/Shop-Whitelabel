/** Adding and updating many items from a spreadsheet file (CSV or Excel). */
import { parseCsv } from './csv';
import type { Item } from './items';

type Column = 'sku' | 'name' | 'category' | 'costPrice' | 'price' | 'stock' | 'supplierName' | 'isConsigned' | 'consignPercent';

/** The first name is the one used in the template and in downloads. */
const COLUMNS: Record<Column, string[]> = {
  sku: ['sku', 'sku_code', 'product_sku'],
  name: ['name', 'product_name', 'item_name', 'product'],
  category: ['category', 'product_category'],
  costPrice: ['cost_price', 'costprice', 'cost', 'cost_price_php'],
  price: ['price', 'selling_price', 'sellingprice', 'retail_price'],
  stock: ['stock', 'quantity', 'qty'],
  supplierName: ['supplier_name', 'suppliername', 'supplier', 'vendor'],
  isConsigned: ['is_consigned', 'isconsigned', 'consigned', 'consignment'],
  consignPercent: ['consign_percent', 'consignpercent', 'consignor_percent', 'consignor_share'],
};
const KEYS = Object.keys(COLUMNS) as Column[];
export const MAX_IMPORT = 2000;

export const itemRows = (items: Item[]): (string | number)[][] => [
  KEYS.map((k) => COLUMNS[k][0]!),
  ...items.map((i) => [i.sku, i.name, i.category, i.costPrice, i.price, i.stock, i.supplierName, i.isConsigned ? 'yes' : 'no', i.consignPercent ?? '']),
];

/** Only the cells that were filled in. */
export interface ImportRow {
  sku: string;
  values: Partial<Item>;
}

const header = (v: string) => v.trim().toLowerCase().replace(/[\s-]+/g, '_');
// Downloads put an apostrophe before text a spreadsheet would run as a formula.
const cellText = (v: string | undefined) => (v ?? '').trim().replace(/^'(?=[=+\-@])/, '');
const number = (v: string) => Number(v.replace(/[^\d.\-]/g, '') || 'x');

export const readImport = (content: string) => readImportRows(parseCsv(content));

/** The same rules for rows read from a CSV or an Excel file. */
export function readImportRows(table: string[][]): { rows: ImportRow[]; errors: string[] } {
  const [head, ...body] = table;
  if (!head) return { rows: [], errors: ['The file is empty.'] };
  const at = new Map<Column, number>();
  head.map(header).forEach((name, index) => {
    const key = KEYS.find((k) => COLUMNS[k].includes(name));
    if (key && !at.has(key)) at.set(key, index);
  });
  if (!at.has('sku') || !at.has('name')) return { rows: [], errors: ['The first line needs the columns "sku" and "name".'] };
  if (body.length > MAX_IMPORT) return { rows: [], errors: [`Import up to ${MAX_IMPORT} items at a time.`] };

  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  body.forEach((cells, index) => {
    const get = (key: Column) => cellText(cells[at.get(key) ?? -1]);
    const fail = (why: string) => errors.push(`Line ${index + 2}: ${why}`);
    const sku = get('sku');
    if (!sku) return fail('the item code is empty.');
    if (!get('name')) return fail('the name is empty.');
    if (seen.has(sku.toLowerCase())) return fail(`item code ${sku} appears twice.`);
    seen.add(sku.toLowerCase());
    const values: Partial<Item> = { name: get('name') };
    if (get('category')) values.category = get('category');
    if (get('supplierName')) values.supplierName = get('supplierName');
    if (get('isConsigned')) values.isConsigned = ['true', '1', 'yes', 'y', 'on'].includes(get('isConsigned').toLowerCase());
    for (const [key, label] of [['costPrice', 'cost'], ['price', 'price'], ['stock', 'stock'], ['consignPercent', 'consignor share']] as const) {
      if (!get(key)) continue;
      const n = number(get(key));
      const ok = n >= 0 && (key !== 'stock' || Number.isInteger(n)) && (key !== 'consignPercent' || n <= 100);
      if (!ok) return fail(`the ${label} "${get(key)}" is not valid.`);
      values[key] = n;
    }
    rows.push({ sku, values });
  });
  if (!rows.length && !errors.length) errors.push('The file has no items under the first line.');
  return { rows, errors };
}

/** What to do with item codes that already exist. */
export type ImportMode = 'skip' | 'update' | 'error';

export function planImport(rows: ImportRow[], items: Item[], mode: ImportMode, usualCategory: string) {
  const known = new Map(items.map((i) => [i.sku.toLowerCase(), i]));
  const add: Item[] = [];
  const update: { item: Item; values: Partial<Item> }[] = [];
  const existing: string[] = [];
  for (const row of rows) {
    const item = known.get(row.sku.toLowerCase());
    if (!item) {
      add.push({ sku: row.sku, name: '', category: usualCategory, costPrice: 0, price: 0, stock: 0, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [], ...row.values });
      continue;
    }
    existing.push(item.sku);
    if (mode === 'update') update.push({ item, values: row.values });
  }
  const problem = mode === 'error' && existing.length ? `These item codes already exist: ${existing.slice(0, 8).join(', ')}${existing.length > 8 ? ' and more' : ''}.` : '';
  return { add, update, skipped: mode === 'skip' ? existing.length : 0, problem };
}
