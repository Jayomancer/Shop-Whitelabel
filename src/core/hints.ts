/** Gentle checks while adding an item, based on what is already in the inventory. */
import type { Item } from './items';

export interface Hint {
  level: 'bad' | 'warn' | 'info';
  text: string;
  fix?: { label: string; values: Partial<Item> };
}

export const MAX_HINTS = 7;

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const wordsOf = (s: string) => plain(s).split(' ').filter((w) => w.length > 1);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : Math.round(((sorted[mid - 1]! + sorted[mid]!) / 2) * 100) / 100;
}

function common(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values.filter(Boolean)) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

/** Names that share most of their words. */
function similar(name: string, items: Item[]): Item[] {
  const mine = new Set(wordsOf(name));
  if (!mine.size) return [];
  return items.filter((i) => {
    const theirs = new Set(wordsOf(i.name));
    const shared = [...mine].filter((w) => theirs.has(w)).length;
    return shared >= 2 && shared / Math.min(mine.size, theirs.size) >= 0.6;
  });
}

const CONDITION_WORDS: [RegExp, string][] = [
  [/\b(sealed|misb|mib|moc|mint in box|mosc)\b/i, 'Sealed'],
  [/\b(loose|pre[- ]?owned|used|2nd hand|second hand)\b/i, 'Pre-owned'],
  [/\b(open(ed)? box|opened)\b/i, 'Open box'],
];

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s([/-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());

export function itemHints(item: Item, items: Item[], categories: string[], money: (n: number) => string): Hint[] {
  const hints: Hint[] = [];
  const add = (level: Hint['level'], text: string, label?: string, values?: Partial<Item>) =>
    hints.push({ level, text, ...(label && values ? { fix: { label, values } } : {}) });
  const name = item.name.trim();
  const { price, costPrice: cost } = item;

  if (price === 0) add('warn', 'A price of 0 will show as free.');
  else if (price > 0 && cost > 0 && price < cost) add('bad', `Selling below cost: you would lose ${money(cost - price)} on each item.`);
  else if (price > 0 && cost > 0 && (price - cost) / price < 0.1) add('warn', `Thin margin: only ${money(price - cost)} on each item.`);
  if (item.isConsigned && !item.supplierName.trim()) add('warn', 'Add the consignor name so you know who to pay.');
  if (name.length < 3) return hints;

  const inName = categories.find((c) => ` ${plain(name)} `.includes(` ${plain(c)} `));
  if (inName && inName !== item.category) add('bad', `The name mentions ${inName}, but the category is ${item.category}.`, `Use ${inName}`, { category: inName });

  const same = items.filter((i) => plain(i.name) === plain(name));
  const near = same.length ? same : similar(name, items);
  if (same[0]) add('warn', `Already in inventory: ${same[0].sku} at ${money(same[0].price)}, ${same[0].stock} in stock.`);
  else if (near.length) add('info', `Similar items: ${near.slice(0, 3).map((i) => `${i.name} (${money(i.price)})`).join(', ')}.`);

  const prices = near.map((i) => Number(i.price)).filter((p) => p > 0);
  if (price > 0 && prices.length >= 2) {
    const usual = median(prices);
    if (price > usual * 3 || price < usual / 3) add('warn', `This price is far from similar items, usually about ${money(usual)}.`);
  }

  // Suggestions only fill boxes that are still empty.
  const suggested: Partial<Item> = {};
  const offer = (text: string, values: Partial<Item>) => {
    Object.assign(suggested, values);
    add('info', text, 'Use', values);
  };
  const costs = near.map((i) => Number(i.costPrice)).filter((p) => p > 0);
  if (Number.isNaN(cost) && costs.length) offer(`Similar items cost about ${money(median(costs))}.`, { costPrice: median(costs) });
  if (Number.isNaN(price) && prices.length) offer(`Similar items sell for about ${money(median(prices))}.`, { price: median(prices) });
  const supplier = common(near.map((i) => i.supplierName.trim()));
  if (!item.supplierName.trim() && supplier) offer(`Similar items come from ${supplier}.`, { supplierName: supplier });
  const read = CONDITION_WORDS.find(([pattern]) => pattern.test(name))?.[1] ?? '';
  const condition = read || common(near.map((i) => i.condition));
  if (!item.condition.trim() && condition) offer(`${read ? 'The name suggests' : 'Similar items are'} ${condition}.`, { condition });

  if (cost > 0 && Number.isNaN(price)) {
    const markups = items.filter((i) => i.category === item.category && Number(i.costPrice) > 0 && Number(i.price) > 0).map((i) => Number(i.price) / Number(i.costPrice));
    if (markups.length >= 5) {
      const markup = median(markups.map((m) => Math.round(m * 1000) / 1000));
      const value = Math.round(cost * markup);
      add('info', `${item.category} items usually sell about ${Math.round((markup - 1) * 100)}% over cost: ${money(value)}.`, 'Use', { price: value });
    }
  }
  if (name === name.toUpperCase() ? /\p{Lu}{4}/u.test(name) : name === name.toLowerCase() && /\p{Ll}/u.test(name)) {
    add('info', 'Tidy the capital letters in the name.', 'Tidy', { name: titleCase(name) });
  }
  if (Object.keys(suggested).length > 1) add('info', 'Fill every suggestion at once.', 'Fill all', suggested);

  const order = { bad: 0, warn: 1, info: 2 };
  return hints.sort((a, b) => order[a.level] - order[b.level]).slice(0, MAX_HINTS);
}
