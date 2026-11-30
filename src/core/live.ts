/** Rules for entering what was sold during a live stream, and for the public "Live now" button. */
import type { Item } from './items';
import { obj, text, type Json } from './page';
import { money, priceLine, type DiscountType, type SaleRow } from './sales';

export interface LiveRow {
  customer: string;
  liveCode: string;
  secondMiner: string;
  sku: string;
  itemName: string;
  price: number;
  discountType: DiscountType;
  discountValue: number;
  /** The usual price, kept so a customer's selling price can be shared out and undone. */
  listPrice?: number;
}

/** A new row keeps the live code of the one before it. */
export const liveRow = (liveCode = ''): LiveRow => ({ customer: '', liveCode, secondMiner: '', sku: '', itemName: '', price: NaN, discountType: 'none', discountValue: 0 });

const used = (r: LiveRow) => !!(r.customer.trim() || r.itemName.trim() || r.secondMiner.trim());

/** How many of an item are already claimed in this batch. */
export const claimed = (rows: LiveRow[], sku: string) => rows.filter((r) => r.sku === sku).length;

/** Items with the pieces claimed in this batch taken off their stock. */
export const stillFree = (items: Item[], rows: LiveRow[]) => items.map((i) => ({ ...i, stock: Math.max(0, i.stock - claimed(rows, i.sku)) }));

/** A name already in the batch keeps its first spelling, so one person is not split in two. */
export function sameCustomer(rows: LiveRow[], name: string): string {
  const typed = name.trim();
  return rows.find((r) => r.customer.trim().toLowerCase() === typed.toLowerCase())?.customer.trim() ?? typed;
}

/** The second miners of a batch that are not on the customer list yet, each once. */
export function newMiners(rows: { secondMiner: string }[], known: string[]): string[] {
  const seen = new Set(known.map((n) => n.trim().toLowerCase()));
  return rows.flatMap((r) => {
    const name = r.secondMiner.trim();
    if (!name || seen.has(name.toLowerCase())) return [];
    seen.add(name.toLowerCase());
    return [name];
  });
}

/** One more piece of a stock item for the customer, at its usual price. */
export function addClaim(rows: LiveRow[], item: Item, who: Pick<LiveRow, 'customer' | 'liveCode'>): { rows: LiveRow[]; problem: string } {
  if (claimed(rows, item.sku) >= item.stock) return { rows, problem: item.stock > 0 ? `All ${item.stock} of ${item.name} are claimed.` : `${item.name} is out of stock.` };
  const row = { ...liveRow(who.liveCode), customer: sameCustomer(rows, who.customer), sku: item.sku, itemName: item.name, price: Number(item.price), listPrice: Number(item.price) };
  return { rows: [...rows.filter((r) => !isBlankRow(r)), row], problem: '' };
}

/** What a claimed line costs the customer. A missing price counts as nothing until it is typed. */
export const rowTotal = (r: LiveRow) => (r.price >= 0 ? priceLine({ quantity: 1, unitPrice: r.price, discountType: r.discountType, discountValue: r.discountValue }).total : 0);

/** Claims gathered per customer, in the order each customer first claimed. Each line keeps its place in the batch. */
export function claimGroups(rows: LiveRow[]) {
  const groups = new Map<string, { customer: string; total: number; lines: { row: LiveRow; index: number }[] }>();
  rows.forEach((row, index) => {
    if (isBlankRow(row)) return;
    const customer = row.customer.trim();
    const group = groups.get(customer) ?? { customer, total: 0, lines: [] };
    group.lines.push({ row, index });
    group.total = money(group.total + rowTotal(row));
    groups.set(customer, group);
  });
  return [...groups.values()];
}

/** Everything sold under one live code: sales already saved plus the batch on screen. */
export function sessionTotal(saved: SaleRow[], rows: LiveRow[], code: string): number {
  const key = code.trim().toLowerCase();
  if (!key) return 0;
  const same = (value?: string | null) => (value ?? '').trim().toLowerCase() === key;
  const before = saved.filter((s) => s.status !== 'Voided' && same(s.liveCode)).reduce((sum, s) => sum + (Number(s.totalPrice) || 0), 0);
  return money(rows.filter((r) => same(r.liveCode)).reduce((sum, r) => sum + rowTotal(r), before));
}

/** Rows left completely empty are ignored. Returns why the batch cannot be saved, or an empty string. */
export function batchProblem(rows: LiveRow[], items: Item[]): string {
  const filled = rows.filter(used);
  if (!filled.length) return 'Add at least one item.';
  for (const row of filled) {
    if (!row.customer.trim()) return `${row.itemName || 'An item'}: enter the customer name.`;
    if (!row.itemName.trim()) return `${row.customer}: choose or type an item.`;
    const at = `${row.customer}, ${row.itemName}:`;
    if (!(row.price >= 0)) return `${at} enter the price.`;
    if (row.discountType !== 'none' && !(row.discountValue >= 0)) return `${at} enter the discount.`;
    if (row.sku) {
      const stock = items.find((i) => i.sku === row.sku)?.stock ?? 0;
      if (stock < 1) return `${at} this item is out of stock.`;
      const wanted = claimed(filled, row.sku);
      if (wanted > stock) return `${row.itemName}: ${wanted} claimed but only ${stock} in stock.`;
    }
  }
  return '';
}

/** The shape the database function record_batch_transactions expects. */
export function batchPayload(rows: LiveRow[], items: Item[]) {
  return rows.filter(used).map((row) => {
    const item = row.sku ? items.find((i) => i.sku === row.sku) : undefined;
    const priced = priceLine({ quantity: 1, unitPrice: row.price, discountType: row.discountType, discountValue: row.discountValue });
    return {
      customerName: row.customer.trim(),
      liveCode: row.liveCode.trim(),
      secondMiner: row.secondMiner.trim(),
      sku: row.sku,
      itemName: row.itemName.trim(),
      quantity: 1,
      price: money(row.price),
      discountType: row.discountType,
      discountVal: priced.storedValue,
      totalPrice: priced.total,
      totalCost: item ? Number(item.costPrice) : 0,
      isConsigned: !!item?.isConsigned,
      consignorPercent: item?.isConsigned ? item.consignPercent : null,
    };
  });
}

/** Shares a bundle price over the items by their list prices, to the exact cent. */
export function splitPrice(total: number, weights: number[]): number[] {
  const cents = Math.round(total * 100);
  const sum = weights.reduce((a, w) => a + Math.max(0, w), 0);
  const exact = weights.map((w) => (sum > 0 ? (cents * Math.max(0, w)) / sum : cents / weights.length));
  const shares = exact.map(Math.floor);
  // The cents left over go to the largest remainders.
  const left = cents - shares.reduce((a, s) => a + s, 0);
  exact.map((v, i) => [v - shares[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, left).forEach(([, i]) => shares[i]!++);
  return shares.map((s) => s / 100);
}

/** One row per item of a bundle, each with its share of the price. */
export function bundleRows(items: Item[], total: number, who: Pick<LiveRow, 'customer' | 'liveCode' | 'secondMiner'>): LiveRow[] {
  const prices = splitPrice(total, items.map((i) => Number(i.price)));
  return items.map((item, i) => ({ ...liveRow(), ...who, sku: item.sku, itemName: item.name, price: prices[i]!, listPrice: Number(item.price) }));
}

/** What a claim usually costs. Claims typed by hand start from the price first entered. */
const usualPrice = (r: LiveRow) => r.listPrice ?? (r.price >= 0 ? r.price : 0);
const claimsOf = (rows: LiveRow[], customer: string) => rows.filter((r) => !isBlankRow(r) && r.customer.trim() === customer);

/** What a customer's claims would cost at their usual prices. */
export const usualTotal = (rows: LiveRow[], customer: string) => money(claimsOf(rows, customer).reduce((sum, r) => sum + usualPrice(r), 0));

/**
 * Gives one customer's claims a single selling price. Each item takes a share by its usual price,
 * so the shares add up exactly, and earlier discounts on those items are dropped.
 */
export function priceCustomer(rows: LiveRow[], customer: string, total: number): LiveRow[] {
  const mine = claimsOf(rows, customer);
  const shares = splitPrice(total, mine.map(usualPrice));
  return rows.map((r) => {
    const i = mine.indexOf(r);
    return i < 0 ? r : { ...r, listPrice: usualPrice(r), price: shares[i]!, discountType: 'none', discountValue: 0 };
  });
}

/** Puts a customer's claims back to their usual prices. */
export function usualPrices(rows: LiveRow[], customer: string): LiveRow[] {
  const mine = claimsOf(rows, customer);
  return rows.map((r) => (mine.includes(r) ? { ...r, price: usualPrice(r), discountType: 'none', discountValue: 0 } : r));
}

export const isBlankRow = (r: LiveRow) => !used(r);

export const FACEBOOK_URL = /^https:\/\/((www|web|m)\.)?(facebook\.com|fb\.watch|fb\.com)\//i;

export interface LiveSettings {
  on: boolean;
  url: string;
  title: string;
  feed: boolean;
}

export function liveSettings(config: Json): LiveSettings {
  const live = obj(config.live);
  const url = text(live.url).trim();
  return { on: live.on === true, url: FACEBOOK_URL.test(url) && url.length <= 500 ? url : '', title: text(live.title), feed: live.feed === true };
}

export const liveVideoSrc = (url: string) => `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&width=560&autoplay=true`;
export const feedSrc = (page: string) =>
  `https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(page)}&tabs=timeline&width=500&height=600&small_header=true&adapt_container_width=true&hide_cover=false&show_facepile=false`;
