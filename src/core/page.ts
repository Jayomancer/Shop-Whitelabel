/**
 * The saved page settings (table store_page_config). The current app writes the same JSON, so editing
 * here must keep every key it does not understand.
 */
export type Json = Record<string, unknown>;

export const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
export const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
export const text = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v : fallback);
export const num = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(v);
  return v !== '' && v != null && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
/**
 * Live selling, wording and payment details have their own screens, so publishing an older page design
 * never changes them back.
 */
export function keepOwnScreens(design: Json, current: Json): Json {
  const next = { ...design };
  for (const key of ['live', 'copy']) if (key in current) next[key] = current[key];
  const payment = obj(current.shop).payment;
  if (payment !== undefined) next.shop = { ...obj(design.shop), payment };
  return next;
}
/** Only web links are ever used as links or pictures. */
export const link = (v: unknown): string => (typeof v === 'string' && /^https?:\/\/\S+$/i.test(v.trim()) ? v.trim() : '');
export const color = (v: unknown, fallback: string): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);

/** Black or white, whichever is easier to read on the color. */
export function textOn(hex: string): '#000000' | '#ffffff' {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? '#000000' : '#ffffff';
}

export interface Field {
  key: string;
  label: string;
  kind: 'text' | 'datetime' | 'long' | 'number' | 'link' | 'image' | 'images' | 'category' | 'choice' | 'items' | 'skus';
  max?: number;
  min?: number;
  choices?: [string, string][];
  /** For kind "items": the fields of each entry. */
  of?: Field[];
}

export interface SectionType {
  label: string;
  fields: Field[];
  start: Json;
}

const f = (key: string, label: string, kind: Field['kind'] = 'text', max?: number, extra: Partial<Field> = {}): Field => ({ key, label, kind, max, ...extra });
const TITLE = f('title', 'Heading', 'text', 80);
const SUB = f('sub', 'Line under the heading', 'text', 200);

export const LANDING_TYPES: Record<string, SectionType> = {
  hero: { label: 'Welcome banner', start: { headline: 'Welcome', btn1: 'Go to shop' }, fields: [f('eyebrow', 'Short line above', 'text', 50), f('headline', 'Headline', 'text', 100), f('sub', 'Description', 'long', 260), f('btn1', 'Shop button', 'text', 30), f('btn2', 'Visit button', 'text', 30), f('image', 'Picture', 'image')] },
  ticker: { label: 'Moving banner', start: { text: 'New arrivals • Order online' }, fields: [f('text', 'Words, separated by •', 'text', 220)] },
  featured: { label: 'Featured products', start: { title: 'New arrivals', mode: 'newest', limit: 8 }, fields: [TITLE, SUB, f('mode', 'Show', 'choice', undefined, { choices: [['newest', 'Newest items'], ['category', 'One category']] }), f('category', 'Category', 'category'), f('limit', 'How many (4 to 12)', 'number', 12, { min: 4 })] },
  highlights: { label: 'Highlights', start: { title: 'Why shop with us', items: [] }, fields: [TITLE, SUB, f('items', 'Highlights', 'items', 6, { of: [f('icon', 'Emoji', 'text', 8), f('title', 'Title', 'text', 50), f('text', 'Text', 'text', 160)] })] },
  categories: { label: 'Categories', start: { title: 'Shop by category', limit: 8 }, fields: [TITLE, SUB, f('limit', 'How many (3 to 16)', 'number', 16, { min: 3 })] },
  about: { label: 'About us', start: { title: 'About us' }, fields: [TITLE, f('text', 'Your story', 'long', 1200), f('image', 'Picture', 'image')] },
  gallery: { label: 'Photo gallery', start: { title: 'A look inside', images: [] }, fields: [TITLE, f('images', 'Pictures (up to 6)', 'images', 6)] },
  steps: { label: 'How ordering works', start: { title: 'How to order', items: [] }, fields: [TITLE, SUB, f('items', 'Steps', 'items', 5, { of: [f('title', 'Title', 'text', 50), f('text', 'Text', 'text', 160)] })] },
  reviews: { label: 'Reviews', start: { title: 'What customers say', items: [] }, fields: [TITLE, SUB, f('items', 'Real customer reviews', 'items', 6, { of: [f('name', 'Name', 'text', 50), f('text', 'Review', 'long', 300), f('stars', 'Stars (1 to 5)', 'number', 5, { min: 1 }), f('from', 'Where it was posted', 'text', 40)] })] },
  visit: { label: 'Visit us and map', start: { title: 'Visit our shop' }, fields: [TITLE, SUB] },
  cta: { label: 'Closing message', start: { title: 'Ready to shop?', btn: 'View the shop' }, fields: [f('title', 'Heading', 'text', 100), f('text', 'Text', 'text', 220), f('btn', 'Button', 'text', 30)] },
};

const STORE_TITLE = f('title', 'Section name', 'text', 60);
const LIMIT = f('limit', 'How many products (1 to 24)', 'number', 24, { min: 1 });

export const STORE_TYPES: Record<string, SectionType> = {
  all: { label: 'All products', start: { title: 'All products', limit: 24 }, fields: [STORE_TITLE] },
  recent: { label: 'Recently added', start: { title: 'Recently added', limit: 6 }, fields: [STORE_TITLE, LIMIT] },
  category: { label: 'One category', start: { title: 'Category picks', limit: 8 }, fields: [STORE_TITLE, f('category', 'Category', 'category'), LIMIT] },
  featured: { label: 'Chosen products', start: { title: 'Featured', limit: 8, category: '' }, fields: [STORE_TITLE, f('category', 'Products', 'skus'), LIMIT] },
  hero: { label: 'Banner', start: { title: 'Banner', headline: 'New in store', buttonLabel: '' }, fields: [STORE_TITLE, f('headline', 'Headline', 'text', 100), f('subheadline', 'Description', 'long', 240), f('buttonLabel', 'Button text', 'text', 30), f('buttonUrl', 'Button link', 'link', 300), f('imageUrl', 'Picture', 'image')] },
  text: { label: 'Text', start: { title: 'About' }, fields: [STORE_TITLE, f('body', 'Text', 'long', 1200)] },
};

export const DEFAULT_STORE_SECTIONS: Json[] = [
  { id: 'recent', type: 'recent', title: 'Recently added', enabled: true, limit: 8 },
  { id: 'all', type: 'all', title: 'All products', enabled: true, limit: 24 },
];

export function newSection(types: Record<string, SectionType>, type: string, id: string): Json {
  return { ...structuredClone(types[type]!.start), id, type, enabled: true };
}

export function move<T>(items: T[], index: number, by: number): T[] {
  const to = index + by;
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(index, 1));
  return next;
}

/** Moves one entry to another place, as when it is dragged there. */
export function moveTo<T>(items: T[], from: number, to: number): T[] {
  if (from === to || items[from] === undefined || items[to] === undefined) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Chosen products are saved as item codes separated by commas. */
export const readCodes = (value: unknown): string[] => [...new Set(text(value).split(',').map((c) => c.trim()).filter(Boolean))];

/** How many visitors saw each section, from the most seen. One visitor counts once per section. */
export function sectionReach(rows: { sid: string; event: string; section: string | null }[]) {
  const visitors = new Set<string>();
  const seen = new Map<string, Set<string>>();
  for (const row of rows) {
    if (row.event === 'view') visitors.add(row.sid);
    if (row.event === 'section' && row.section) seen.set(row.section, (seen.get(row.section) ?? new Set()).add(row.sid));
  }
  return [...seen]
    .map(([type, who]) => ({ type, count: who.size, percent: visitors.size ? Math.min(100, Math.round((who.size * 100) / visitors.size)) : 0 }))
    .sort((a, b) => b.count - a.count);
}

/** Dates are saved as "YYYY-MM-DD HH:MM" in the visitor's own clock. */
function when(value: unknown): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(text(value).trim());
  return m ? new Date(+m[1]!, +m[2]! - 1, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0)).getTime() : null;
}

export interface Announcement {
  text: string;
  link: string;
  linkText: string;
}

/** The current app has two places for a store announcement; show whichever is running. */
export function announcements(config: Json, now = Date.now()): Announcement[] {
  const strip = obj(config.announce);
  const shopStrip = obj(obj(config.shop).announce);
  const found = [
    { source: strip, on: true, start: strip.start, end: strip.end, href: strip.link },
    { source: shopStrip, on: shopStrip.enabled === true, start: shopStrip.from, end: shopStrip.to, href: shopStrip.linkUrl },
  ];
  return found.flatMap(({ source, on, start, end, href }) => {
    const from = when(start);
    const until = when(end);
    if (!on || !text(source.text) || (from !== null && now < from) || (until !== null && now > until)) return [];
    return [{ text: text(source.text), link: link(href), linkText: text(source.linkText, 'Learn more') }];
  });
}

/** The landing page shows only when it is switched on and has something to show. */
export function landingReady(config: Json): boolean {
  const landing = obj(config.landing);
  return landing.enabled === true && list(landing.sections).some((s) => s.enabled !== false && String(s.type) in LANDING_TYPES);
}

/** Links such as /?shop=1 or a shared product go straight to the shop. */
export function wantsShop(search: string): boolean {
  const q = new URLSearchParams(search);
  return ['shop', 'sku', 'p', 'q', 'cat', 'sort', 'ref'].some((k) => q.has(k));
}

export const TEMPLATES: Record<string, { label: string; theme: Json }> = {
  champion: { label: 'Pop art', theme: { p: '#1B8B9B', a: '#F2639B', bg: '#D9FAFD', tx: '#14405A', sf: '#FFFFFF', r: 18, hero: 'split' } },
  playful: { label: 'Playful', theme: { p: '#1B8B9B', a: '#F7A400', bg: '#F4FAFC', tx: '#17404A', sf: '#FFFFFF', r: 24, hero: 'split' } },
  collector: { label: 'Collector', theme: { p: '#16233B', a: '#E3B04B', bg: '#0B1220', tx: '#F3F5F9', sf: '#141F33', r: 14, hero: 'center' } },
  sunny: { label: 'Sunny', theme: { p: '#F59E0B', a: '#E8473B', bg: '#FFFBEB', tx: '#44280A', sf: '#FFFFFF', r: 28, hero: 'split' } },
  minimal: { label: 'Minimal', theme: { p: '#111827', a: '#1B8B9B', bg: '#FFFFFF', tx: '#111827', sf: '#F3F4F6', r: 8, hero: 'center' } },
};

export const POLICIES: [string, string][] = [
  ['shipping', 'Shipping'], ['returns', 'Returns'], ['warranty', 'Warranty'], ['cancellation', 'Cancellation'], ['faq', 'Questions'], ['privacy', 'Privacy'], ['terms', 'Terms'],
];

/** Sets one value deep inside the settings without touching anything else. */
export function setIn(config: Json, path: string[], value: unknown): Json {
  const [key, ...rest] = path;
  return { ...config, [key!]: rest.length ? setIn(obj(config[key!]), rest, value) : value };
}

/** The shop's Messenger link: the one saved in Page design, else the one in the shop's settings file. */
export function messengerLink(config: Json, fallback = ''): string {
  return link(obj(obj(config.landing).contact).messenger) || link(obj(config.legal).messenger) || link(fallback);
}
