/** Referral links: what each referrer is waiting for, has earned and has been paid. */
import { dayKey } from './finance';
import { money } from './sales';

const MONTH = 30 * 86400000;

export const refCode = (value: string | null | undefined) => {
  const code = (value ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{4,16}$/.test(code) ? code : '';
};

/** The saved referral, if it is still within 30 days. */
export function readReferral(stored: string | null, now: number): { code: string; name: string; ts: number } | null {
  try {
    const value = JSON.parse(stored ?? '') as { code?: unknown; name?: unknown; ts?: unknown };
    const code = refCode(typeof value.code === 'string' ? value.code : '');
    const ts = Number(value.ts);
    return code && now - ts < MONTH ? { code, name: String(value.name ?? ''), ts } : null;
  } catch {
    return null;
  }
}

export interface ReferralLink {
  id: string;
  name: string;
  contact: string | null;
  note: string | null;
  code: string;
  active: boolean;
}
export interface ReferralItem {
  linkId: string;
  sku: string;
  reward: number;
}
export interface Conversion {
  id: number;
  linkId: string;
  orderId: string;
  orderNo: string | null;
  sku: string;
  qty: number;
  rewardEach: number;
  rewardTotal: number;
  createdAt: string;
}
export interface Payout {
  id: string;
  linkId: string;
  amount: number;
  note: string | null;
  createdBy: string | null;
  paidAt: string;
}
export interface OrderState {
  id: string;
  status: string | null;
  fulfillment: string | null;
  refund: string | null;
}

export type RewardState = 'pending' | 'earned' | 'void';

/** A reward is earned only once the order is delivered, and never for a cancelled or refunded order. */
export function rewardState(order: OrderState | undefined): RewardState {
  if (!order) return 'pending';
  const status = (order.status ?? '').toLowerCase();
  const refund = (order.refund ?? '').toLowerCase();
  if (status === 'cancelled' || refund.includes('refunded')) return 'void';
  return (order.fulfillment ?? '').toLowerCase() === 'delivered' ? 'earned' : 'pending';
}

export function linkStats(linkId: string, conversions: Conversion[], payouts: Payout[], orders: OrderState[]) {
  const byId = new Map(orders.map((o) => [o.id, o]));
  let pending = 0;
  let earned = 0;
  const ordered = new Set<string>();
  for (const c of conversions) {
    if (c.linkId !== linkId) continue;
    const state = rewardState(byId.get(c.orderId));
    if (state === 'void') continue;
    ordered.add(c.orderId);
    if (state === 'earned') earned += Number(c.rewardTotal);
    else pending += Number(c.rewardTotal);
  }
  const paid = money(payouts.filter((p) => p.linkId === linkId).reduce((sum, p) => sum + Number(p.amount), 0));
  return { pending: money(pending), earned: money(earned), paid, balance: money(Math.max(0, earned - paid)), orders: ordered.size };
}

/** Up to 8 letters of the name and 3 random characters. */
export function suggestCode(name: string, random = Math.random): string {
  let start = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (start.length < 3) start = `REF${start}`;
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const end = Array.from({ length: 3 }, () => letters[Math.floor(random() * letters.length)]).join('');
  return `${start}${end}`.slice(0, 12);
}

export function rewardWarning(reward: number, price: number, cost: number): string {
  if (reward > Math.max(0, price - cost)) return 'More than your profit';
  return reward > price / 2 ? 'More than half the price' : '';
}

/** In stock, and neither sold nor added in the last 60 days. */
export function slowSkus(items: { sku: string; stock: number; createdAt: string }[], sales: { sku: string; date: string; status: string }[], now: number): string[] {
  const latest = new Map<string, number>();
  for (const s of sales) {
    if (s.status === 'Voided') continue;
    latest.set(s.sku, Math.max(latest.get(s.sku) ?? 0, new Date(s.date).getTime() || 0));
  }
  return items.filter((i) => i.stock > 0 && now - (latest.get(i.sku) ?? (new Date(i.createdAt).getTime() || now)) >= 2 * MONTH).map((i) => i.sku);
}

export const referralMessage = (name: string, shopName: string, url: string) =>
  `Hi ${name}! Here is your personal ${shopName} link: ${url}  Share it with friends. When orders from your picks are delivered, you earn your reward.`;

export function referralCsv(links: ReferralLink[], conversions: Conversion[], orders: OrderState[]): (string | number)[][] {
  const names = new Map(links.map((l) => [l.id, l.name]));
  const byId = new Map(orders.map((o) => [o.id, o]));
  return [
    ['Date', 'Referrer', 'Order', 'SKU', 'Qty', 'Reward each', 'Reward total', 'Status'],
    ...conversions.map((c) => [dayKey(c.createdAt), names.get(c.linkId) ?? '', c.orderNo ?? '', c.sku, c.qty, Number(c.rewardEach), Number(c.rewardTotal), rewardState(byId.get(c.orderId))]),
  ];
}
