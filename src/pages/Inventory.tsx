import { useCallback, useState } from 'react';
import { matches } from '../core/format';
import type { Item } from '../core/items';
import { listItems } from '../data/api';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { Labels } from '../ui/Labels';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { useLoad } from '../ui/use-load';
import { ItemForm } from './ItemForm';

export function Inventory() {
  const { categories, flags } = useApp();
  const { data: items, error, reload } = useLoad(listItems);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [labels, setLabels] = useState<{ item: Item; copies: number } | null>(null);
  const [message, setMessage] = useState('');
  const donePrinting = useCallback(() => setLabels(null), []);

  const all = [...new Set([...categories, ...(items ?? []).map((i) => i.category)])].filter(Boolean);
  const shown = (items ?? []).filter((i) => (!category || i.category === category) && matches(query, i.name, i.sku, i.category, i.supplierName));

  function printLabels(item: Item) {
    const answer = window.prompt(`How many labels for ${item.name}?`, String(Math.max(1, Math.min(item.stock, 100))));
    if (answer === null) return;
    const copies = Math.floor(Number(answer));
    if (copies >= 1 && copies <= 200) setLabels({ item, copies });
    else window.alert('Enter a number from 1 to 200.');
  }

  return (
    <>
      <Banner title="Inventory">{items ? `${items.length} items, ${items.reduce((n, i) => n + i.stock, 0)} in stock` : 'Your products'}</Banner>
      <div className="filters">
        <input type="search" aria-label="Search items" placeholder="Search name, code or supplier" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {all.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="primary" disabled={!items} onClick={() => setEditing('new')}>Add item</button>
      </div>
      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error} <button onClick={() => void reload()}>Try again</button></p>}
      {!items && !error && <p className="muted">Loading items…</p>}
      {items && !shown.length && <p className="muted">{items.length ? 'No items match your search.' : 'No items yet. Select Add item to create the first one.'}</p>}
      <ul className="products">
        {shown.map((item) => (
          <li className="card product" key={item.sku}>
            {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <div className="no-photo">No photo</div>}
            <strong>{item.name}</strong>
            <small className="muted">{[item.sku, item.category, item.condition].filter(Boolean).join(', ')}</small>
            <span className="price">{amount(item.price)}</span>
            <small>{item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}</small>
            <div className="actions">
              <button onClick={() => setEditing(item)}>Edit</button>
              {flags.barcodes && <button onClick={() => printLabels(item)}>Labels</button>}
            </div>
          </li>
        ))}
      </ul>
      {editing && items && (
        <ItemForm
          item={editing === 'new' ? null : editing}
          items={items}
          categories={all}
          onClose={() => {
            setEditing(null);
            void reload();
          }}
          onSaved={(text) => {
            setEditing(null);
            setMessage(text);
            void reload();
          }}
        />
      )}
      {labels && <Print onDone={donePrinting}><Labels {...labels} /></Print>}
    </>
  );
}
