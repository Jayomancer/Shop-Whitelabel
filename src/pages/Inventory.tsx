import { useCallback, useEffect, useState } from 'react';
import shop from '@shop';
import { errorText, formatMoney, matches } from '../core/format';
import { listItems, type Item } from '../data/api';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';

/** View only for now. Adding and editing arrive in step 2. */
export function Inventory() {
  const { categories } = useApp();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setItems(await listItems());
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const all = [...new Set([...categories, ...(items ?? []).map((i) => i.category)])].filter(Boolean);
  const shown = (items ?? []).filter((i) => (!category || i.category === category) && matches(query, i.name, i.sku, i.category));

  return (
    <>
      <Banner title="Inventory">View only for now. Add and edit items in the current app.</Banner>
      <div className="filters">
        <input type="search" aria-label="Search items" placeholder="Search name or code" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {all.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {error && (
        <p className="error" role="alert">
          {error} <button onClick={() => void load()}>Try again</button>
        </p>
      )}
      {!items && !error && <p className="muted">Loading items…</p>}
      {items && !shown.length && <p className="muted">{items.length ? 'No items match your search.' : 'No items yet. Add them in the current app.'}</p>}
      <ul className="products">
        {shown.map((item) => (
          <li className="card product" key={item.sku}>
            {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <div className="no-photo">No photo</div>}
            <strong>{item.name}</strong>
            <small className="muted">{[item.sku, item.category, item.condition].filter(Boolean).join(', ')}</small>
            <span className="price">{formatMoney(item.price, shop.locale, shop.currency)}</span>
            <small>{item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}</small>
          </li>
        ))}
      </ul>
    </>
  );
}
