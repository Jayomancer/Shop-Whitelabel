import { isDropped } from '../core/automations';
import { amount } from './money';

/** A price, with the price before a drop crossed out beside it. */
export function Price({ of: item }: { of: { price: number; oldPrice?: number | null } }) {
  if (!isDropped(item)) return <span className="price">{amount(item.price)}</span>;
  return (
    <span className="price-drop">
      <span className="price">{amount(item.price)}</span> <s><span className="sr-only">Was </span>{amount(item.oldPrice!)}</s>
    </span>
  );
}
