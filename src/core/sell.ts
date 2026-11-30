/** Sell-for-me requests: a visitor asks the shop to sell an item for them. */
export const SELL_STATUSES = ['new', 'contacted', 'accepted', 'declined'] as const;
export type SellStatus = (typeof SELL_STATUSES)[number];
export const SELL_PHOTOS = 3;
/** The longest photo text the database accepts. */
export const SELL_PHOTO_LENGTH = 560000;

export interface SellSubmission {
  name: string;
  phone: string;
  facebook: string;
  item: string;
  condition: string;
  details: string;
  /** What the owner hopes to get. */
  asking: number;
  /** JPEG pictures as data: addresses. */
  photos: string[];
  honeypot: string;
}

export interface SellRequest {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  facebook: string;
  item: string;
  condition: string;
  details: string;
  asking: number;
  status: SellStatus;
  note: string;
}

/** Why the form cannot be sent, or an empty string. The database checks the same things. */
export function sellProblem(s: SellSubmission): string {
  if (s.item.trim().length < 2) return 'Enter the item you want us to sell.';
  if (!(s.asking > 0)) return 'Enter the price you want for it.';
  if (s.asking > 10000000) return 'That price is too high for this form. Please message us instead.';
  if (s.name.trim().length < 2) return 'Enter your name.';
  if (s.phone.replace(/\D/g, '').length < 7 && s.facebook.trim().length < 3) return 'Add a phone number or your Facebook name so we can reach you.';
  if (s.photos.length > SELL_PHOTOS || s.photos.some((p) => p.length > SELL_PHOTO_LENGTH)) return 'Please use up to 3 smaller photos.';
  return '';
}

export function sellReplies(r: Pick<SellRequest, 'name' | 'item'>, shop: string) {
  const hello = `Hi ${r.name}, this is ${shop}.`;
  return [
    { key: 'hello', label: 'First message', text: `${hello} We got your request about ${r.item}. May we ask a few questions?` },
    { key: 'accept', label: 'Accept', text: `${hello} We would be glad to sell your ${r.item}. When can you bring it in?` },
    { key: 'decline', label: 'Decline', text: `${hello} Thank you for offering your ${r.item}. We cannot take it right now.` },
  ];
}
