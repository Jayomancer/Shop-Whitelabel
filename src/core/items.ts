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

/** The next free number for a code type, e.g. "AB" gives AB-4 after AB-3. */
export function nextTypeSku(type: string, existing: string[]): string {
  const start = `${type}-`.toLowerCase();
  const last = existing.reduce((max, sku) => {
    const rest = sku.toLowerCase().startsWith(start) ? sku.slice(start.length) : '';
    return /^\d+$/.test(rest) ? Math.max(max, Number(rest)) : max;
  }, 0);
  return `${type}-${last + 1}`;
}
