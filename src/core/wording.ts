/**
 * Text the shop owner can reword, saved in the page settings under `copy`. Only changed text is saved,
 * so new default wording reaches shops that never changed it.
 */
import type { FeatureKey } from './features';
import { obj, type Json } from './page';

/** [label, default, longest allowed, several lines] */
export type WordField = readonly [string, string, number, boolean?];

export const WORDING = {
  closed: {
    emoji: ['Emoji', '🔍', 4],
    title: ['Heading', 'Our online store is taking a short break', 80],
    body: ['Message', 'Online ordering is paused right now. Message us on Messenger and we will gladly help you out.', 220, true],
    button: ['Messenger button', 'Message us', 30],
    home: ['Back-to-home button', 'Back to home', 30],
  },
  how: {
    title: ['Heading', 'What happens after you submit', 60],
    s1: ['Step 1', 'We review your request and check stock.', 120],
    s2: ['Step 2', 'We contact you to confirm the total, payment and shipping.', 120],
    s3: ['Step 3', 'We pack and ship your order.', 120],
  },
  sent: {
    title: ['Heading', 'Order Request Sent!', 60],
    body: ['Message', "Thank you. {shop} has received your order request. We'll contact you to confirm availability and next steps.", 240, true],
    button: ['Button', 'Continue Shopping', 30],
  },
  ordermods: {
    edit: ['Button: change order', '✏️ Change my order', 40],
    cancel: ['Button: cancel order', 'Cancel my order', 40],
    hint: ['Line under the buttons', 'You can change or cancel this order until we start preparing it.', 140, true],
    confirm: ['Cancel confirmation', 'Cancel this order? This cannot be undone.', 120],
    cancelled: ['After cancelling', 'Your order was cancelled.', 100],
    saved: ['After saving a change', 'Your order was updated.', 100],
    locked: ['When it is too late', 'We have already started on this order, so it cannot be changed here. Please message us.', 160, true],
  },
  wishlist: {
    save: ['Button: save item', '♡ Save', 30],
    saved: ['Button: item is saved', '♥ Saved', 30],
    notify: ['Button: sold-out item', '🔔 Tell me when it is back', 50],
    ntitle: ['Sign-up heading', 'Get a heads-up', 50],
    nintro: ['Sign-up text', 'Leave your email or mobile number and we will let you know when this item is back in stock.', 200, true],
    nbtn: ['Sign-up button', 'Notify me', 30],
    nok: ['After signing up', "Got it! We'll let you know when it is back.", 120],
    list: ['Saved items button', 'Saved items', 40],
    empty: ['When nothing is saved', 'Tap ♡ Save on an item to keep it here.', 120],
  },
  trade: {
    btn: ['Button on the product', '🔁 Offer a trade', 40],
    title: ['Form heading', '🔁 Offer a trade', 50],
    intro: ['Form intro', 'Tell us what you would trade for this item. We will message you back.', 160, true],
    send: ['Send button', 'Send my offer', 30],
    or: ['Line above the Messenger button', 'Rather not share contact details?', 70],
    msgr: ['Messenger button', '💬 Copy the item link & open Messenger', 60],
    okTitle: ['After sending: heading', 'Offer sent!', 50],
    okBody: ['After sending: message ({name} is the shopper)', 'Thank you, {name}. We will review it and get back to you.', 160, true],
  },
  tradereply: {
    hello: ['First message ({name}, {item})', 'Hi {name}! This is {shop}. Thanks for offering a trade for {item}. Can you tell us more about what you have?', 260, true],
    accept: ['We accept ({name}, {item})', 'Hi {name}! Good news, we can trade for {item}. Let us know when you can meet or send it, and we will arrange the rest.', 260, true],
    decline: ['We decline ({name}, {item})', 'Hi {name}, thanks for the offer on {item}. We cannot take this trade right now, but you are welcome to offer something else anytime.', 260, true],
  },
  refshare: {
    msg: ['Message for a referrer ({name}, {link})', 'Hi {name}! Here is your personal {shop} link: {link}  Share it with friends. When orders from your picks are delivered, you earn your reward.', 300, true],
  },
} satisfies Record<string, Record<string, WordField>>;

export type WordGroup = keyof typeof WORDING;

export const WORD_GROUPS: [WordGroup, string, FeatureKey][] = [
  ['closed', 'When the store is closed', 'storefront'],
  ['how', 'Checkout: what happens next', 'storefront'],
  ['sent', 'After an order is sent', 'storefront'],
  ['ordermods', 'Changing or cancelling an order', 'ordermods'],
  ['wishlist', 'Wishlist and back-in-stock', 'wishlist'],
  ['trade', 'Offer a trade', 'trade'],
  ['tradereply', 'Trade replies you copy', 'trade'],
  ['refshare', 'Message for referrers', 'referrals'],
];

const fields = (group: WordGroup): Record<string, WordField> => WORDING[group];
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
const tidy = (value: unknown, max: number) => String(value ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

export const defaultWord = (group: WordGroup, key: string, shopName: string) => fill(fields(group)[key]![1], { shop: shopName });

/** What gets saved: only text that differs from the default. */
export function cleanCopy(raw: unknown, shopName: string): Json {
  const out: Json = {};
  for (const group of Object.keys(WORDING) as WordGroup[]) {
    const source = obj(obj(raw)[group]);
    const kept: Json = {};
    for (const [key, [, , max]] of Object.entries(fields(group))) {
      const value = tidy(source[key], max);
      if (value && value !== defaultWord(group, key, shopName)) kept[key] = value;
    }
    if (Object.keys(kept).length) out[group] = kept;
  }
  return out;
}

export type Words = <G extends WordGroup>(group: G, key: keyof (typeof WORDING)[G] & string, values?: Record<string, string>) => string;

/** The text to show: the shop's own wording where it has some, otherwise the default. */
export function words(config: Json, shopName: string): Words {
  const copy = cleanCopy(config.copy, shopName);
  return (group, key, values = {}) => {
    const own = obj(copy[group])[key];
    return fill(typeof own === 'string' ? own : defaultWord(group, key, shopName), { shop: shopName, ...values });
  };
}
