/** Trade offers: a visitor offers something in exchange for an item. */
import { link } from './page';
import type { Words } from './wording';

export const TRADE_STATUSES = ['new', 'contacted', 'accepted', 'completed', 'declined', 'archived'] as const;
export type TradeStatus = (typeof TRADE_STATUSES)[number];

export interface TradeSubmission {
  sku: string;
  name: string;
  phone: string;
  facebook: string;
  offer: string;
  value: number;
  /** JPEG pictures as data: addresses. */
  images: string[];
  honeypot: string;
}

export function tradeProblem(t: TradeSubmission): string {
  if (t.name.trim().length < 2) return 'Enter your name.';
  if (t.offer.trim().length < 5) return 'Describe what you would like to trade.';
  if (t.phone.replace(/\D/g, '').length < 7 && t.facebook.trim().length < 3) return 'Add a phone number or your Facebook name so we can reach you.';
  return '';
}

export interface Trade {
  id: string;
  createdAt: string;
  sku: string;
  itemName: string | null;
  itemPrice: number | null;
  name: string;
  phone: string | null;
  facebook: string | null;
  offer: string;
  offerValue: number | null;
  images: string[] | null;
  status: TradeStatus;
  note: string | null;
  topup: number | null;
}

/** Whole days a new offer has been waiting; 0 once it was answered. */
export const waitingDays = (t: Trade, now: number) => (t.status === 'new' ? Math.max(0, Math.floor((now - new Date(t.createdAt).getTime()) / 86400000)) : 0);

const digits = (v: string | null) => (v ?? '').replace(/\D/g, '');
const same = (v: string | null) => (v ?? '').trim().toLowerCase();

/** The same person offering on the same item again within a week. */
export function isRepeat(t: Trade, all: Trade[]): boolean {
  return all.some(
    (o) =>
      o.id !== t.id && o.sku === t.sku &&
      Math.abs(new Date(o.createdAt).getTime() - new Date(t.createdAt).getTime()) <= 7 * 86400000 &&
      ((digits(t.phone).length >= 7 && digits(o.phone) === digits(t.phone)) || (same(t.facebook) !== '' && same(o.facebook) === same(t.facebook))),
  );
}

/** Only Facebook addresses become links; anything else stays as text. */
export function facebookLink(value: string | null): string {
  const typed = (value ?? '').trim();
  const url = link(/^(www\.|m\.)?(facebook\.com|fb\.com|m\.me)\//i.test(typed) ? `https://${typed}` : typed);
  return /^https:\/\/((www|web|m)\.)?(facebook\.com|fb\.com|m\.me)\//i.test(url) ? url : '';
}

export function tradeReplies(t: Trade, words: Words): { key: string; label: string; text: string }[] {
  const values = { name: t.name || 'there', item: t.itemName || t.sku };
  return ([['hello', 'First message'], ['accept', 'Accept'], ['decline', 'Decline']] as const).map(([key, label]) => ({ key, label, text: words('tradereply', key, values) }));
}
