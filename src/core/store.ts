export interface Product {
  sku: string;
  name: string;
  category: string;
  /** Every category the item is listed under, the main one first. */
  categories: string[];
  price: number;
  stock: number;
  photos: string[];
  description: string;
  condition: string;
  createdAt: string;
}

export interface CartRow {
  sku: string;
  quantity: number;
}

/** Extra categories are saved as "|Name|Other|". */
export function categoryList(main: string, extra: string | null): string[] {
  return [...new Set([main, ...(extra ?? '').split('|')].map((c) => c.trim()).filter(Boolean))];
}

export function packCategories(main: string, extra: string[]): string | null {
  const list = categoryList('', extra.join('|')).filter((c) => c !== main);
  return list.length ? `|${list.join('|')}|` : null;
}

/** Descriptions may contain simple markup; the store shows them as plain text. */
export function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

export type Sort = 'newest' | 'low' | 'high' | 'name';

export function sortProducts(list: Product[], sort: Sort): Product[] {
  const order: Record<Sort, (a: Product, b: Product) => number> = {
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  // Sold-out items always come last.
  return [...list].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || order[sort](a, b));
}

/** Changes how many of one item are in the cart, kept between 0 and the stock. */
export function setQuantity(cart: CartRow[], product: Product, quantity: number): CartRow[] {
  const next = Math.max(0, Math.min(Math.floor(quantity), product.stock, 1000));
  if (!next) return cart.filter((r) => r.sku !== product.sku);
  return cart.some((r) => r.sku === product.sku)
    ? cart.map((r) => (r.sku === product.sku ? { ...r, quantity: next } : r))
    : [...cart, { sku: product.sku, quantity: next }];
}

/** Matches the cart to today's products: sold-out and removed items drop out, quantities follow the stock. */
export function cartLines(cart: CartRow[], products: Product[]) {
  return cart.flatMap((row) => {
    const product = products.find((p) => p.sku === row.sku);
    const quantity = Math.min(row.quantity, product?.stock ?? 0);
    return product && quantity > 0 ? [{ product, quantity, total: Math.round(product.price * quantity * 100) / 100 }] : [];
  });
}

export function readCart(text: string | null): CartRow[] {
  try {
    const value: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.flatMap((r: { sku?: unknown; quantity?: unknown }) =>
      typeof r?.sku === 'string' && r.sku ? [{ sku: r.sku, quantity: Math.max(1, Math.floor(Number(r.quantity)) || 1) }] : [],
    );
  } catch {
    return [];
  }
}

export interface Checkout {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

export function checkoutProblem(c: Checkout): string {
  if (c.name.trim().length < 2) return 'Enter your full name.';
  if (c.phone.replace(/\D/g, '').length < 7) return 'Enter a phone number we can reach you on.';
  if (c.address.trim().length < 5) return 'Enter your delivery address.';
  return '';
}

/** What the customer sees on the tracking progress line. */
export const TRACK_STEPS = ['Received', 'Confirmed', 'Packed', 'Shipped', 'Delivered'] as const;

export function trackStep(status: string, fulfillment: string | null): number {
  const byFulfillment = ['packed', 'shipped', 'delivered'].indexOf(fulfillment ?? '');
  if (byFulfillment >= 0) return byFulfillment + 2;
  return status === 'confirmed' || status === 'completed' ? 1 : 0;
}
