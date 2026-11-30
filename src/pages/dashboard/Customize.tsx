import { useState } from 'react';
import { Dialog } from '../../ui/Dialog';

const SECTIONS = [
  ['actions', 'Quick actions', 'New sale, add product, expense, import.'],
  ['numbers', 'Number cards', 'Sales, expenses, stock and unpaid orders.'],
  ['online', 'Online store orders', 'Pending orders, fulfillment and online sales.'],
  ['snapshot', 'Business snapshot and attention', 'Revenue, cost, profit, sales chart and reminders.'],
  ['activity', 'Top sellers and recent transactions', 'What sold in the chosen dates.'],
] as const;
export type Section = (typeof SECTIONS)[number][0];

/** Reads the saved choice, including the older name that covered two sections. */
export const hiddenSections = (saved: string[]): Section[] =>
  SECTIONS.map(([key]) => key).filter((key) => saved.includes(key) || (saved.includes('money') && (key === 'online' || key === 'snapshot')));

export function Customize({ hidden, onSave, onClose }: { hidden: Section[]; onSave: (hidden: Section[]) => void; onClose: () => void }) {
  const [next, setNext] = useState(hidden);
  return (
    <Dialog title="Customize your dashboard" onClose={onClose}>
      <p className="muted">Choose which sections you want to see on this device.</p>
      {SECTIONS.map(([key, title, detail]) => (
        <label className="dash-option" key={key}>
          <span>
            <strong>{title}</strong>
            <small>{detail}</small>
          </span>
          <input type="checkbox" checked={!next.includes(key)} onChange={(e) => setNext(e.target.checked ? next.filter((s) => s !== key) : [...next, key])} />
        </label>
      ))}
      <div className="filters">
        <button type="button" onClick={() => setNext([])}>Reset</button>
        <button type="button" className="primary" onClick={() => onSave(next)}>Save layout</button>
      </div>
    </Dialog>
  );
}
