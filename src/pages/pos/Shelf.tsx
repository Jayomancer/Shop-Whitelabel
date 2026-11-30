import { useState, type FormEvent, type ReactNode } from 'react';
import { findByCode } from '../../core/cart';
import { matches } from '../../core/format';
import type { Item } from '../../core/items';
import { useApp } from '../../ui/app-context';
import { readDevice, writeDevice } from '../../ui/device';
import { LayoutSwitch } from '../../ui/LayoutSwitch';
import { amount } from '../../ui/money';
import { SearchBox } from '../../ui/SearchBox';
import { ItemPicker } from './ItemPicker';
import { ItemRows } from './ItemRows';

/** How many items the screen can list at once. */
const PAGE_SIZES = [12, 24, 48, 96];

/** The item side of the point of sale and live selling: toolbar, cards or table, and the full list. */
export function Shelf({ items, ready, failed, showCost, onAdd, onAddMany, onProblem, tools, above, children }: {
  items: Item[];
  /** False while the items are still loading. */
  ready: boolean;
  failed: boolean;
  showCost: boolean;
  onAdd: (item: Item) => void;
  onAddMany: (items: Item[]) => void;
  /** Why a search or scan added nothing; empty to clear the message. */
  onProblem: (text: string) => void;
  /** Shown over the toolbar. */
  above?: ReactNode;
  /** Extra buttons for the toolbar. */
  tools?: ReactNode;
  /** Shown under the items. */
  children?: ReactNode;
}) {
  const { flags } = useApp();
  const [query, setQuery] = useState('');
  const [size, setSize] = useState(() => {
    const kept = readDevice<number>('posSize', 24);
    return PAGE_SIZES.includes(kept) ? kept : 24;
  });
  const [limit, setLimit] = useState(size);
  const [asTable, setAsTable] = useState(() => readDevice<string>('posLayout', 'cards') === 'table');
  const [picking, setPicking] = useState(false);
  const found = items.filter((i) => i.stock > 0 && matches(query, i.name, i.sku, i.category));
  const shown = found.slice(0, limit);
  const table = flags.postable && asTable;

  /** Barcode scanners type the code and press Enter. */
  function search(e: FormEvent) {
    e.preventDefault();
    const item = findByCode(items, query) ?? (shown.length === 1 ? shown[0] : undefined);
    if (item) {
      onAdd(item);
      setQuery('');
    } else onProblem(query.trim() ? 'No single item matches. Pick one from the list.' : '');
  }

  return (
    <section className="stack">
      {above}
      <form className="filters pos-search" onSubmit={search}>
        <select aria-label="Items to show" value={size} onChange={(e) => { const next = Number(e.target.value); setSize(next); setLimit(next); writeDevice('posSize', next); }}>
          {PAGE_SIZES.map((n) => <option key={n} value={n}>Show {n}</option>)}
        </select>
        {flags.postable && <LayoutSwitch table={asTable} onChange={(next) => { setAsTable(next); writeDevice('posLayout', next ? 'table' : 'cards'); }} />}
        {flags.itempicker && (
          <button type="button" className="with-icon" disabled={!ready} onClick={() => setPicking(true)}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></svg>
            View all items
          </button>
        )}
        {tools}
        <SearchBox label="Search or scan an item" autoFocus value={query} onChange={(text) => { setQuery(text); setLimit(size); onProblem(''); }} />
      </form>
      {!ready && !failed && <p className="muted">Loading items…</p>}
      {ready && !shown.length && <p className="muted">No items in stock match.</p>}
      {table && shown.length > 0 && <ItemRows items={shown} showCost={showCost} onAdd={onAdd} />}
      {!table && <ul className="products">
        {shown.map((item) => (
          <li key={item.sku}>
            <button type="button" className="card product" onClick={() => onAdd(item)}>
              {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <span className="no-photo">No photo</span>}
              <strong>{item.name}</strong>
              <span className="price">{amount(item.price)}</span>
              <small className="muted">{item.stock} in stock</small>
              {showCost && !item.isConsigned && <small className="muted">Cost {amount(item.costPrice)}, profit {amount(item.price - item.costPrice)}</small>}
              {showCost && item.isConsigned && <small className="muted">Consigned</small>}
            </button>
          </li>
        ))}
      </ul>}
      {found.length > 0 && (
        <div className="row">
          <small className="muted">Showing {shown.length} of {found.length} in stock</small>
          {found.length > shown.length && <button type="button" onClick={() => setLimit(limit + size)}>Show more</button>}
        </div>
      )}
      {children}
      {picking && <ItemPicker items={items} showCost={showCost} onClose={() => setPicking(false)} onPick={(item) => { onAdd(item); setPicking(false); }} onPickMany={(picked) => { onAddMany(picked); setPicking(false); }} />}
    </section>
  );
}
