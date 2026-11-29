import type { Item } from './items';
import type { Line } from './sales';

export function lineFor(item: Item): Line {
  return {
    sku: item.sku,
    name: item.name,
    quantity: 1,
    unitPrice: Number(item.price),
    unitCost: Number(item.costPrice),
    discountType: 'none',
    discountValue: 0,
    isConsigned: item.isConsigned,
    consignorPercent: item.consignPercent,
  };
}

/** Adding an item that is already there raises its quantity. Refuses to go past the stock. */
export function addToCart(cart: Line[], item: Item): { cart: Line[]; problem: string } {
  const existing = cart.find((l) => l.sku === item.sku);
  const quantity = (existing?.quantity || 0) + 1;
  if (quantity > item.stock) return { cart, problem: item.stock > 0 ? `Only ${item.stock} of ${item.name} in stock.` : `${item.name} is out of stock.` };
  return { cart: existing ? cart.map((l) => (l === existing ? { ...l, quantity } : l)) : [...cart, lineFor(item)], problem: '' };
}

/** Returns why these lines cannot be saved, or an empty string. `held` is stock already on this invoice. */
export function linesProblem(lines: Line[], items: Item[], held: Record<string, number> = {}): string {
  if (!lines.length) return 'Add at least one item.';
  const wanted = new Map<string, number>();
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) return `Enter a quantity of 1 or more for ${line.name}.`;
    if (!(line.unitPrice >= 0)) return `Enter a price for ${line.name}.`;
    if (line.discountType !== 'none' && !(line.discountValue >= 0)) return `Enter the discount for ${line.name}.`;
    if (line.sku) wanted.set(line.sku, (wanted.get(line.sku) ?? 0) + line.quantity);
  }
  for (const [sku, quantity] of wanted) {
    const item = items.find((i) => i.sku === sku);
    if (!item) return `Item ${sku} is no longer in inventory. Remove it from this list.`;
    const available = item.stock + (held[sku] ?? 0);
    if (quantity > available) return `Only ${available} of ${item.name} available.`;
  }
  return '';
}

/** An exact item code (typed or scanned) wins; otherwise a single search result. */
export function findByCode(items: Item[], code: string): Item | undefined {
  const wanted = code.trim().toLowerCase();
  return items.find((i) => i.sku.toLowerCase() === wanted);
}
