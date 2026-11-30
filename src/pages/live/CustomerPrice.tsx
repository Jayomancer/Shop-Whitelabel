import { useState } from 'react';
import { amount, currencySymbol } from '../../ui/money';

/** One selling price for everything a customer claimed. It is shared over their items as it is typed. */
export function CustomerPrice({ name, total, usual, onPrice, onUsual }: { name: string; total: number; usual: number; onPrice: (total: number) => void; onUsual: () => void }) {
  // While typing, the box shows what was typed; otherwise the customer's total.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="who-price">
      <label>
        Selling price
        <span className="claim-price">
          {currencySymbol}
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            aria-label={`Selling price for ${name}`}
            value={draft ?? total}
            onFocus={(e) => e.target.select()}
            onBlur={() => setDraft(null)}
            // Enter must not save the sales.
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            onChange={(e) => {
              setDraft(e.target.value);
              const next = e.target.valueAsNumber;
              if (next >= 0) onPrice(next);
            }}
          />
        </span>
      </label>
      {total === usual ? (
        <small className="muted">Type a price to share it over their items.</small>
      ) : (
        <small className="muted">
          Usual {amount(usual)} <button type="button" onClick={() => { setDraft(null); onUsual(); }}>Use usual prices</button>
        </small>
      )}
    </div>
  );
}
