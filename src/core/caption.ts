import type { Item } from './items';
import { plainText } from './store';

/** A ready-to-post Facebook caption for one item. Empty details are left out. An old price makes it a price-drop post. */
export function itemCaption(item: Pick<Item, 'name' | 'sku' | 'condition' | 'description' | 'stock'>, price: string, origin: string, oldPrice = ''): string {
  const about = plainText(item.description).trim();
  const short = about.length > 300 ? `${about.slice(0, 300).replace(/\s+\S*$/, '')}…` : about;
  return [
    `${oldPrice && 'PRICE DROP! '}${item.name.trim()}`,
    [oldPrice ? `Now ${price} (was ${oldPrice})` : `Price: ${price}`, item.condition.trim() && `Condition: ${item.condition.trim()}`, item.stock === 1 && 'Only 1 available'].filter(Boolean).join('\n'),
    short,
    `See photos and order here:\n${origin}/share/${encodeURIComponent(item.sku)}`,
  ].filter(Boolean).join('\n\n');
}
