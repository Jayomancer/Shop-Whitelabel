import type { ReactNode } from 'react';
import { amount } from '../../ui/money';
import type { Mark } from './customer-marks';

/** The claims of the customer being added to, under their number, color and name. */
export function CustomerBox({ name, mark, count, total, children }: { name: string; mark: Mark; count: number; total: number; children?: ReactNode }) {
  return (
    <section className={`who-box ${mark.tone}`} aria-label={name}>
      <div className="who-head">
        <span className="who-number" aria-hidden="true">{mark.number}</span>
        <span className="who-name" role="status">
          <small>Items you tap go to</small>
          <strong>{name}</strong>
        </span>
        <span className="who-total">
          <strong>{amount(total)}</strong>
          <small>{count} {count === 1 ? 'item' : 'items'}</small>
        </span>
      </div>
      {count ? children : <p className="who-empty">Tap an item to add it.</p>}
    </section>
  );
}
