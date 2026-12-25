export interface Item {
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  price: number;
  stock: number;
  isConsigned: boolean;
  supplierName: string;
  consignPercent: number | null;
  description: string;
  condition: string;
  photos: string[];
  /** Other categories the item also appears under. Left out when they should not be changed. */
  extraCategories?: string[];
  createdAt?: string;
  /** The price before a drop, shown crossed out while it is higher than the price. */
  oldPrice?: number | null;
}

export const CONDITIONS = ['Brand New', 'Sealed', 'Open box', 'Pre-owned', 'Loose', 'Damaged box', 'For parts'];
export const MAX_PHOTOS = 12;

/** The main photo is first; older rows may only have one of the two columns filled. */
export function photoList(main: string | null, more: unknown): string[] {
  const list = [main, ...(Array.isArray(more) ? more : [])].filter((u): u is string => typeof u === 'string' && u.trim() !== '');
  return [...new Set(list)];
}

/** Suggests a code from the category, e.g. "Computer Parts" gives CP-0001. */
export function suggestSku(category: string, existing: string[]): string {
  const words = category.toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(' ').filter(Boolean);
  const prefix = (words.length > 1 ? words.map((w) => w[0]).join('') : words[0]?.slice(0, 2)) || 'IT';
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  const last = existing.reduce((max, sku) => Math.max(max, Number(pattern.exec(sku)?.[1] ?? 0)), 0);
  return `${prefix}-${String(last + 1).padStart(4, '0')}`;
}

export function itemProblem(item: Item): string {
  if (!item.sku.trim()) return 'Enter an item code.';
  if (!item.name.trim()) return 'Enter a name.';
  if (!(item.price >= 0) || !(item.costPrice >= 0)) return 'Prices cannot be negative.';
  if (!Number.isInteger(item.stock) || item.stock < 0) return 'Stock must be a whole number, 0 or more.';
  const share = item.consignPercent;
  if (item.isConsigned && share !== null && !(share >= 0 && share <= 100)) return 'Consignor share must be from 0 to 100.';
  return '';
}

/** The next free number for a code type, e.g. "AB" gives 4 after AB-3. */
export function nextTypeNumber(type: string, existing: string[]): number {
  const start = `${type}-`.toLowerCase();
  const last = existing.reduce((max, sku) => {
    const rest = sku.toLowerCase().startsWith(start) ? sku.slice(start.length) : '';
    return /^\d+$/.test(rest) ? Math.max(max, Number(rest)) : max;
  }, 0);
  return last + 1;
}

/** Codes counting up from a number, one for each piece: AB-4, AB-5, AB-6. */
export const typeCodes = (type: string, start: number, count: number) => Array.from({ length: count }, (_, i) => `${type}-${start + i}`);

/** The first of these codes that an item already has, with that item. */
export function takenCode<T extends { sku: string }>(codes: string[], items: T[]): T | undefined {
  const wanted = new Set(codes.map((c) => c.toLowerCase()));
  return items.find((i) => wanted.has(i.sku.toLowerCase()));
}

/** The code type most items of a category use: at least 3 of them, and 7 in 10. */
export function usualType(category: string, items: { sku: string; category: string }[], types: string[]): string {
  const here = items.filter((i) => i.category === category);
  const counts = types.map((type) => [type, here.filter((i) => i.sku.toLowerCase().startsWith(`${type}-`.toLowerCase())).length] as const);
  const total = counts.reduce((sum, [, n]) => sum + n, 0);
  const [best, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return total >= 3 && n / total >= 0.7 ? best : '';
}

/** Supplier and consignor names for the drop-down, one spelling each. */
export function supplierNames(items: { supplierName: string }[], more: string[] = []): string[] {
  const names = new Map<string, string>();
  for (const name of [...items.map((i) => i.supplierName), ...more].map((n) => n.trim()).filter(Boolean)) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

/** How many items name this supplier or consignor. */
export const supplierCount = (items: { supplierName: string }[], name: string) => items.filter((i) => i.supplierName.trim().toLowerCase() === name.trim().toLowerCase()).length;

/** Demo items that came with the app: every picture is one of the app's own sample pictures. */
export function sampleItems(items: Item[]): Item[] {
  return items.filter((i) => i.photos.length > 0 && i.photos.every((url) => url.includes('/assets/samples/')));
}
