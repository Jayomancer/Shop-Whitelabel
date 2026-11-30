/** Sell-for-me requests: a visitor asks the shop to sell an item for them. */
export const SELL_STATUSES = ['new', 'contacted', 'accepted', 'declined'] as const;
export type SellStatus = (typeof SELL_STATUSES)[number];
export const SELL_PHOTOS = 3;
/** The longest photo text the database accepts. */
export const SELL_PHOTO_LENGTH = 560000;
export const SELL_TURNAROUND = '48 to 72 hours (2 to 3 days)';

/** What happens after the form is sent, in order. */
export const SELL_STEPS = [
  { title: 'Send your request', text: 'Fill in this form with clear photos.' },
  { title: 'We review it', text: `We reply within ${SELL_TURNAROUND}.` },
  { title: 'Send us the item', text: 'If we accept, you send it to us for inspection.' },
  { title: 'We sell it', text: 'It goes on sale once it passes inspection.' },
  { title: 'You get paid', text: 'Payment is sent only after your item is sold.' },
];

/** What a visitor agrees to before sending. The agreed text is saved with the request. */
export const sellTerms = (shop: string) => [
  'I own this item, or I am allowed to sell it. It is not stolen, borrowed or counterfeit.',
  'My details and photos are true, and I have mentioned every defect or missing part.',
  `Sending this form does not mean ${shop} accepts the item. Replies usually take ${SELL_TURNAROUND}.`,
  `If accepted, I will send the item to ${shop} for inspection. ${shop} may still decline it after inspecting it.`,
  'Payment is sent only after the item is sold and the buyer has paid. There is no advance payment.',
  'The amount I receive is the amount we both confirm before the item goes on sale.',
  'I pay for sending the item and for getting it back, unless we agree otherwise.',
  `${shop} will take reasonable care of the item, but is not responsible for damage during shipping to the shop or for defects it already had.`,
  'If the item is found to be fake, stolen or not as described, it may be returned or reported, and I will repay any money received for it.',
  `${shop} may use my details to contact me about this request, and my photos and description to sell the item.`,
];
export const termsText = (shop: string) => sellTerms(shop).map((t, i) => `${i + 1}. ${t}`).join('\n');

export interface SellSubmission {
  name: string;
  phone: string;
  facebook: string;
  item: string;
  category: string;
  condition: string;
  details: string;
  /** What the visitor wants to receive: the shop's cost. */
  asking: number;
  /** JPEG pictures as data: addresses. */
  photos: string[];
  /** The visitor ticked the box under these terms. */
  agreed: boolean;
  terms: string;
  honeypot: string;
}

export interface SellRequest {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  facebook: string;
  item: string;
  category: string;
  condition: string;
  details: string;
  asking: number;
  status: SellStatus;
  note: string;
  /** The item code it was added to inventory as, or empty. */
  movedSku: string;
  /** The code it had, when that item was later deleted from inventory. */
  removedSku: string;
  /** Empty for requests sent before terms were asked. */
  agreedAt: string | null;
  agreedTerms: string;
}

/** What the shop already knows, ready for the owner to complete. The selling price is left for the owner. */
export function sellItemValues(r: SellRequest, categories: string[]) {
  const category = categories.find((c) => c.toLowerCase() === r.category.trim().toLowerCase());
  return {
    name: r.item,
    ...(category && { category }),
    costPrice: Number(r.asking),
    price: NaN,
    condition: r.condition,
    description: r.details,
    isConsigned: true,
    supplierName: r.name,
    stock: 1,
  };
}

/** Turns a stored picture back into a file, so it can be uploaded with the item. */
export function pictureFile(dataUrl: string, name: string): File {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return new File([bytes], `${name}.jpg`, { type: 'image/jpeg' });
}

/** Why the form cannot be sent, or an empty string. The database checks the same things. */
export function sellProblem(s: SellSubmission): string {
  if (s.item.trim().length < 2) return 'Enter the item you want us to sell.';
  if (!s.category.trim()) return 'Choose a category.';
  if (!s.condition.trim()) return 'Choose the condition.';
  if (!(s.asking > 0)) return 'Enter how much you want to receive.';
  if (s.asking > 10000000) return 'That price is too high for this form. Please message us instead.';
  if (s.name.trim().length < 2) return 'Enter your name.';
  if (s.phone.replace(/\D/g, '').length < 7 && s.facebook.trim().length < 3) return 'Add a phone number or your Facebook name so we can reach you.';
  if (s.photos.length > SELL_PHOTOS || s.photos.some((p) => p.length > SELL_PHOTO_LENGTH)) return 'Please use up to 3 smaller photos.';
  if (!s.agreed) return 'Please tick the box to agree to the selling terms.';
  return '';
}

export function sellReplies(r: Pick<SellRequest, 'name' | 'item'>, shop: string) {
  const hello = `Hi ${r.name}, this is ${shop}.`;
  return [
    { key: 'hello', label: 'First message', text: `${hello} We got your request about ${r.item}. May we ask a few questions?` },
    { key: 'accept', label: 'Accept', text: `${hello} We would be glad to sell your ${r.item}. Please send it to us so we can inspect it. Payment is sent once it is sold. When can you send it?` },
    { key: 'decline', label: 'Decline', text: `${hello} Thank you for offering your ${r.item}. We cannot take it right now.` },
  ];
}
