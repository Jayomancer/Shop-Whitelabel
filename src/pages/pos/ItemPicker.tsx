import { useState } from 'react';
import { EMPTY_VIEW, filterItems, itemCategories, SORTS, sortItems, STOCK_FILTERS, stockTotals } from '../../core/inventory-view';
import type { Item } from '../../core/items';
import { Dialog } from '../../ui/Dialog';
import { readDevice, writeDevice } from '../../ui/device';
import { amount } from '../../ui/money';
import { SearchBox } from '../../ui/SearchBox';

/** The whole item list, for finding something to add to a sale. */
export function ItemPicker({ items, showCost, onPick, onPickMany, onClose }: {
  items: Item[];
  showCost: boolean;
  onPick: (item: Item) => void;
  onPickMany: (items: Item[]) => void;
  onClose: () => void;
}) {
  const [several, setSeveral] = useState(() => readDevice<boolean>('posPickSeveral', false) === true);
  // Kept by item code, so picks stay while searching and filtering.
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = picked.flatMap((sku) => items.find((i) => i.sku === sku) ?? []);
  const toggle = (sku: string) => setPicked((now) => (now.includes(sku) ? now.filter((s) => s !== sku) : [...now, sku]));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [stock, setStock] = useState('in');
  const [sort, setSort] = useState('name');
  const [size, setSize] = useState(() => {
    const kept = readDevice<number>('pickerSize', 50);
    return [24, 50, 100, 200].includes(kept) ? kept : 50;
  });
  const [limit, setLimit] = useState(size);
  const shown = sortItems(filterItems(items, { ...EMPTY_VIEW, category, stock }, query), sort);
  const totals = stockTotals(shown);
  const categories = [...new Set(items.flatMap(itemCategories))].sort((a, b) => a.localeCompare(b));

  return (
    <Dialog title={several ? 'Choose items' : 'Choose an item'} onClose={onClose}>
      <div className="stack">
        <div className="filters">
          <select aria-label="Items to show" value={size} onChange={(e) => { const next = Number(e.target.value); setSize(next); setLimit(next); writeDevice('pickerSize', next); }}>
            {[24, 50, 100, 200].map((n) => <option key={n} value={n}>Show {n}</option>)}
          </select>
          <SearchBox label="Search items" placeholder="Search name, code, category or supplier" autoFocus value={query} onChange={(text) => setQuery(text)} />
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select aria-label="Stock" value={stock} onChange={(e) => setStock(e.target.value)}>
            {STOCK_FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <label className="check">
          <input type="checkbox" checked={several} onChange={(e) => { setSeveral(e.target.checked); setPicked([]); writeDevice('posPickSeveral', e.target.checked); }} />
          Select several items
        </label>
        <p className="muted">{shown.length} {shown.length === 1 ? 'item' : 'items'}, {totals.units} units, worth {amount(totals.value)}</p>
        {!shown.length && <p className="muted">No items match.</p>}
        <ul className="stack">
          {shown.slice(0, limit).map((item) => (
            <li key={item.sku}>
              <button type="button" className="pick" disabled={item.stock <= 0} aria-pressed={several ? picked.includes(item.sku) : undefined} onClick={() => (several ? toggle(item.sku) : onPick(item))}>
                {several && <span className="tick" aria-hidden="true">{picked.includes(item.sku) ? '✓' : ''}</span>}
                {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <span className="no-photo">No photo</span>}
                <span>
                  <strong>{item.name}</strong>
                  <small className="muted">{[item.sku, item.category, item.supplierName].filter(Boolean).join(', ')}</small>
                </span>
                <span>
                  <span className="price">{amount(item.price)}</span>
                  <small className="muted">{item.stock > 0 ? `${item.stock} in stock` : 'Sold out'}</small>
                  {showCost && !item.isConsigned && <small className="muted">Cost {amount(item.costPrice)}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {shown.length > limit && <button type="button" onClick={() => setLimit(limit + size)}>Show more</button>}
        {several && (
          <div className="picked">
            {chosen.length > 0 && (
              <ul aria-label="Selected items">
                {chosen.map((item) => (
                  <li key={item.sku}>
                    <button type="button" onClick={() => toggle(item.sku)} aria-label={`Unselect ${item.name}`}>{item.name} ×</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="row">
              <button type="button" disabled={!chosen.length} onClick={() => setPicked([])}>Clear</button>
              <button type="button" className="accent" disabled={!chosen.length} onClick={() => onPickMany(chosen)}>
                {chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? 'item' : 'items'} to cart` : 'Tap items to select'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
