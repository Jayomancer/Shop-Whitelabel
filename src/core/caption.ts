import type { Item } from './items';
import { plainText } from './store';

/** A ready-to-post Facebook caption for one item. Empty details are left out. */
export function itemCaption(item: Pick<Item, 'name' | 'sku' | 'condition' | 'description' | 'stock'>, price: string, origin: string): string {
  const about = plainText(item.description).trim();
  const short = about.length > 300 ? `${about.slice(0, 300).replace(/\s+\S*$/, '')}…` : about;
  return [
    item.name.trim(),
    [`Price: ${price}`, item.condition.trim() && `Condition: ${item.condition.trim()}`, item.stock === 1 && 'Only 1 available'].filter(Boolean).join('\n'),
    short,
    `See photos and order here:\n${origin}/share/${encodeURIComponent(item.sku)}`,
  ].filter(Boolean).join('\n\n');
}
