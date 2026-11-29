import { useState } from 'react';
import { EMPTY_VIEW, filterItems, itemCategories, SORTS, sortItems, STOCK_FILTERS, stockTotals } from '../../core/inventory-view';
import type { Item } from '../../core/items';
import { Dialog } from '../../ui/Dialog';
import { amount } from '../../ui/money';

/** The whole item list, for finding something to add to a sale. */
export function ItemPicker({ items, showCost, onPick, onClose }: { items: Item[]; showCost: boolean; onPick: (item: Item) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [stock, setStock] = useState('in');
  const [sort, setSort] = useState('name');
  const [limit, setLimit] = useState(50);
  const shown = sortItems(filterItems(items, { ...EMPTY_VIEW, category, stock }, query), sort);
  const totals = stockTotals(shown);
  const categories = [...new Set(items.flatMap(itemCategories))].sort((a, b) => a.localeCompare(b));

  return (
    <Dialog title="Choose an item" onClose={onClose}>
      <div className="stack">
        <div className="filters">
          <input type="search" aria-label="Search items" placeholder="Search name, code, category or supplier" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} />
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
        <p className="muted">{shown.length} {shown.length === 1 ? 'item' : 'items'}, {totals.units} units, worth {amount(totals.value)}</p>
        {!shown.length && <p className="muted">No items match.</p>}
        <ul className="stack">
          {shown.slice(0, limit).map((item) => (
            <li key={item.sku}>
              <button type="button" className="pick" disabled={item.stock <= 0} onClick={() => onPick(item)}>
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
        {shown.length > limit && <button type="button" onClick={() => setLimit(limit + 50)}>Show more</button>}
      </div>
    </Dialog>
  );
}
