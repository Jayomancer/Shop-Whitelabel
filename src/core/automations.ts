/** Rules for the automations: slow items, consignor payouts and unpaid orders. */
import type { ConsignRow } from './consign';
import { dayKey } from './finance';
import { sampleItems, type Item } from './items';
import type { SaleRow } from './sales';

export interface AutomationDays {
  /** A confirmed order not completed after this many days is cancelled. */
  unpaid: number;
  /** An item with no sale for this many days is slow. */
  slow: number;
  /** Days after a sale before its consignor should be paid. */
  payout: number;
}
export const USUAL_DAYS: AutomationDays = { unpaid: 3, slow: 30, payout: 7 };
export const DAY_LIMITS: Record<keyof AutomationDays, [min: number, max: number]> = { unpaid: [1, 60], slow: [7, 365], payout: [0, 90] };

/** The saved number, or the usual one when it is missing or out of range. */
export function readDays(key: keyof AutomationDays, saved: string | undefined): number {
  const [min, max] = DAY_LIMITS[key];
  const n = /^\d{1,3}$/.test(saved ?? '') ? Number(saved) : NaN;
  return n >= min && n <= max ? n : USUAL_DAYS[key];
}

/** Whole calendar days between two days written as 2026-12-31. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

export interface SlowItem {
  item: Item;
  days: number;
  /** A lower price, or null when the item already sells at cost. */
  suggested: number | null;
}

/** Days when a price was last lowered from the list, by item code. */
export type PriceDrops = Record<string, string>;

/**
 * Items in stock that have not sold for a while, the oldest first. Lowering a price starts the count again.
 * Suggests 10% off, or 20% after twice as long, and never less than the item cost.
 */
export function slowItems(items: Item[], sales: SaleRow[], drops: PriceDrops, today: string, limit: number): SlowItem[] {
  const last = new Map<string, string>();
  for (const s of sales) {
    const day = s.status === 'Voided' ? '' : dayKey(s.date);
    if (day && day > (last.get(s.sku) ?? '')) last.set(s.sku, day);
  }
  return items
    .filter((i) => i.stock > 0 && i.price > 0)
    .flatMap((item) => {
      const since = [dayKey(item.createdAt ?? ''), last.get(item.sku) ?? '', drops[item.sku] ?? ''].sort().at(-1)!;
      if (!since) return [];
      const days = daysBetween(since, today);
      if (days < limit) return [];
      const lower = Math.max(Math.floor(item.price * (days >= limit * 2 ? 0.8 : 0.9)), Math.ceil(item.costPrice || 0));
      return [{ item, days, suggested: lower > 0 && lower < item.price ? lower : null }];
    })
    .sort((a, b) => b.days - a.days || a.item.sku.localeCompare(b.item.sku));
}

/** Adds today for these codes and forgets days older than `keep`, so the saved list stays small. */
export function addDay(saved: PriceDrops, skus: string[], today: string, keep: number): PriceDrops {
  const recent = Object.entries(saved).filter(([, day]) => daysBetween(String(day), today) <= keep);
  return { ...Object.fromEntries(recent), ...Object.fromEntries(skus.map((sku) => [sku, today])) };
}

export const isDropped = (i: Pick<Item, 'price' | 'oldPrice'>) => !!i.oldPrice && i.oldPrice > i.price;

export const POSTS_A_DAY = 3;
/**
 * What to post on Facebook today: price drops first, then items never posted (newest first), then the ones posted
 * longest ago. An item rests for 14 days after a post. Fewer are picked once some were posted today.
 */
export function postPicks(items: Item[], posted: PriceDrops, today: string): Item[] {
  const left = POSTS_A_DAY - Object.values(posted).filter((day) => day === today).length;
  if (left <= 0) return [];
  const samples = new Set(sampleItems(items));
  const rank = (i: Item) => (isDropped(i) ? 0 : posted[i.sku] ? 2 : 1);
  return items
    .filter((i) => i.stock > 0 && i.price > 0 && i.photos.length > 0 && !samples.has(i) && (!posted[i.sku] || daysBetween(posted[i.sku]!, today) >= 14))
    .sort((a, b) => rank(a) - rank(b) || (posted[a.sku] ?? '').localeCompare(posted[b.sku] ?? '') || (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || a.sku.localeCompare(b.sku))
    .slice(0, left);
}

/** True when the last backup was a week ago or more, or never made. */
export const backupDue = (last: string, today: string) => !/^\d{4}-\d{2}-\d{2}$/.test(last) || daysBetween(last, today) >= 7;

/** Consignors to pay now: the buyer paid, the consignor was not paid, and the waiting days have passed. */
export function payoutsDue(rows: ConsignRow[], today: string, wait: number) {
  const names = new Map<string, { name: string; amount: number; count: number }>();
  for (const r of rows) {
    const day = dayKey(r.sale.date);
    if (!r.paid || r.remitted || r.owed <= 0 || !day || daysBetween(day, today) < wait) continue;
    const entry = names.get(r.consignor) ?? { name: r.consignor, amount: 0, count: 0 };
    entry.amount = Math.round((entry.amount + r.owed) * 100) / 100;
    entry.count += 1;
    names.set(r.consignor, entry);
  }
  return [...names.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
}

/** Confirmed orders that will be released within a day. */
export function releasingSoon(confirmedAt: string[], days: number, now = Date.now()): number {
  return confirmedAt.filter((at) => now - Date.parse(at) >= (days - 1) * 86400000).length;
}
