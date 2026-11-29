import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { lowStock, soldOut } from '../core/dashboard';
import { itemRows } from '../core/item-import';
import { matches } from '../core/format';
import type { Item } from '../core/items';
import { deleteItems, listItems, patchItems } from '../data/api';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { downloadCsv } from '../ui/download';
import { Labels } from '../ui/Labels';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { BulkChange } from './BulkChange';
import { ImportDialog } from './ImportDialog';
import { ItemForm } from './ItemForm';

export function Inventory() {
  const { categories, flags } = useApp();
  const { data: items, error, reload } = useLoad(listItems);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [params, setParams] = useSearchParams();
  const stock = params.get('stock') ?? '';
  // Home screen buttons open the form straight away.
  const [editing, setEditing] = useState<Item | 'new' | null>(params.has('add') ? 'new' : null);
  const [labels, setLabels] = useState<{ item: Item; copies: number } | null>(null);
  const [message, setMessage] = useState('');
  const donePrinting = useCallback(() => setLabels(null), []);
  const [importing, setImporting] = useState(params.has('import'));
  // null means not selecting.
  const [picked, setPicked] = useState<string[] | null>(null);
  const [changing, setChanging] = useState(false);
  const bulk = useAction();

  // "add" and "import" are used once, so refreshing does not open the form again.
  useEffect(() => {
    if (!params.has('add') && !params.has('import')) return;
    setParams(stock ? { stock } : {}, { replace: true });
  }, [params, setParams, stock]);

  const all = [...new Set([...categories, ...(items ?? []).map((i) => i.category)])].filter(Boolean);
  const byStock = stock === 'low' ? lowStock(items ?? []) : stock === 'out' ? soldOut(items ?? []) : stock === 'nophoto' ? (items ?? []).filter((i) => i.stock > 0 && !i.photos.length) : (items ?? []);
  const shown = byStock.filter((i) => (!category || i.category === category) && matches(query, i.name, i.sku, i.category, i.supplierName));

  // Only items that still exist count as selected.
  const chosen = (picked ?? []).filter((sku) => items?.some((i) => i.sku === sku));
  const toggle = (sku: string) => setPicked((all) => (all?.includes(sku) ? all.filter((s) => s !== sku) : [...(all ?? []), sku]));

  async function runBulk(action: () => Promise<void>, done: string) {
    setMessage('');
    const ok = await bulk.run(action, done);
    if (ok) {
      setPicked(null);
      setChanging(false);
    }
    await reload();
  }

  function removeChosen() {
    if (!window.confirm(`Delete ${chosen.length} ${chosen.length === 1 ? 'item' : 'items'}? This cannot be undone. Past sales keep the names.`)) return;
    void runBulk(() => deleteItems(chosen), `Deleted ${chosen.length}.`);
  }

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
        <select aria-label="Stock" value={stock} onChange={(e) => setParams(e.target.value ? { stock: e.target.value } : {}, { replace: true })}>
          <option value="">All stock</option>
          <option value="low">Running low</option>
          <option value="out">Sold out</option>
          <option value="nophoto">No photo</option>
        </select>
        <button className="primary" disabled={!items} onClick={() => setEditing('new')}>Add item</button>
        <button disabled={!items} onClick={() => setImporting(true)}>Import</button>
        <button disabled={!shown.length} onClick={() => downloadCsv('inventory', itemRows(shown))}>Download</button>
        <button disabled={!shown.length} aria-pressed={!!picked} onClick={() => { bulk.clear(); setPicked(picked ? null : []); }}>{picked ? 'Stop selecting' : 'Select'}</button>
      </div>
      {picked && (
        <div className="filters card">
          <strong>{chosen.length} selected</strong>
          <button onClick={() => setPicked([...new Set([...chosen, ...shown.map((i) => i.sku)])])}>Select all shown ({shown.length})</button>
          <button disabled={!chosen.length} onClick={() => setPicked([])}>Clear</button>
          <span className="spacer" />
          <button disabled={!chosen.length || bulk.busy} onClick={() => setChanging(true)}>Change details</button>
          <button className="danger" disabled={!chosen.length || bulk.busy} onClick={removeChosen}>Delete</button>
        </div>
      )}
      <Status message={changing ? null : bulk.message} />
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
            {picked ? (
              <label className="check"><input type="checkbox" checked={picked.includes(item.sku)} onChange={() => toggle(item.sku)} />Select</label>
            ) : (
              <div className="actions">
                <button onClick={() => setEditing(item)}>Edit</button>
                {flags.barcodes && <button onClick={() => printLabels(item)}>Labels</button>}
              </div>
            )}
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
      {changing && (
        <BulkChange
          count={chosen.length}
          categories={all}
          busy={bulk.busy}
          message={bulk.message}
          onClose={() => setChanging(false)}
          onSave={(values) => void runBulk(() => patchItems(chosen, values), `Changed ${chosen.length}.`)}
        />
      )}
      {importing && items && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onDone={(text) => {
            setImporting(false);
            setMessage(text);
            void reload();
          }}
          onFailed={() => void reload()}
        />
      )}
      {labels && <Print onDone={donePrinting}><Labels {...labels} /></Print>}
    </>
  );
}
