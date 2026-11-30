import { useEffect, useRef } from 'react';
import { amount } from '../../ui/money';
import type { Mark } from './customer-marks';

/** Everyone in the batch, always in view. A tap shows that customer's items. */
export function CustomerList({ groups, chosen, mark, onChoose, onNew }: {
  groups: { customer: string; total: number }[];
  chosen: string;
  mark: (name: string) => Mark;
  onChoose: (name: string) => void;
  onNew: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // A long list scrolls by itself, so the chosen name is brought into view.
  useEffect(() => {
    const box = list.current;
    const name = box?.querySelector('[aria-pressed="true"]');
    if (!box || !name) return;
    const outer = box.getBoundingClientRect();
    const inner = name.getBoundingClientRect();
    if (inner.top < outer.top) box.scrollTop -= outer.top - inner.top;
    else if (inner.bottom > outer.bottom) box.scrollTop += inner.bottom - outer.bottom;
  }, [chosen, groups.length]);

  return (
    <div className="claim-who" role="group" aria-label="Customers in this batch" ref={list}>
      <button type="button" className="who-new" onClick={onNew}>+ New customer</button>
      {groups.map((g) => (
        <button type="button" key={g.customer} className={mark(g.customer).tone} aria-pressed={g.customer === chosen} onClick={() => onChoose(g.customer)}>
          <span className="who-number" aria-hidden="true">{mark(g.customer).number}</span>
          <span>{g.customer}</span>
          <small>{amount(g.total)}</small>
        </button>
      ))}
    </div>
  );
}
