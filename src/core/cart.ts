import type { Item } from './items';
import { money, priceLine, type Line } from './sales';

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

/** How the consigned part of a cart is split. Null when nothing in it is consigned. */
export function consignSplit(cart: Line[]) {
  let total = 0;
  let owed = 0;
  for (const line of cart) {
    if (!line.isConsigned) continue;
    const quantity = line.quantity || 0;
    const price = priceLine({ ...line, quantity }).total;
    total += price;
    // An item with a share uses it; otherwise the consignor is owed the saved capital.
    owed += line.consignorPercent === null || line.consignorPercent === undefined
      ? Math.min(price, line.unitCost * quantity)
      : (price * Math.min(100, Math.max(0, line.consignorPercent))) / 100;
  }
  if (total <= 0) return null;
  return { total: money(total), owed: money(owed), cut: money(total - owed), owedPercent: Math.round((owed / total) * 1000) / 10 };
}

/** Puts a removed line back where it was, unless the item was added again meanwhile. */
export function restoreLine(cart: Line[], line: Line, index: number): Line[] {
  if (cart.some((l) => l.sku === line.sku)) return cart;
  return [...cart.slice(0, index), line, ...cart.slice(index)];
}

/** What a line costs the shop (for a consigned item, the consignor's share) and what is left over. */
export function lineProfit(line: Line) {
  const quantity = line.quantity || 0;
  const sold = priceLine({ ...line, quantity }).total;
  const cost = line.isConsigned ? consignSplit([line])?.owed ?? 0 : money(line.unitCost * quantity);
  return { cost, profit: money(sold - cost) };
}

export function cartProfit(cart: Line[]) {
  const lines = cart.map(lineProfit);
  return { cost: money(lines.reduce((sum, l) => sum + l.cost, 0)), profit: money(lines.reduce((sum, l) => sum + l.profit, 0)) };
}

/** Adds one of each item. Any that cannot be added are reported; the rest still go in. */
export function addMany(cart: Line[], items: Item[]): { cart: Line[]; problem: string } {
  const problems: string[] = [];
  let next = cart;
  for (const item of items) {
    const added = addToCart(next, item);
    next = added.cart;
    if (added.problem) problems.push(added.problem);
  }
  return { cart: next, problem: problems.join(' ') };
}
