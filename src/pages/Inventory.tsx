import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { changeCount, editItem, editsProblem, EMPTY_VIEW, filterItems, itemCategories, SORTS, sortItems, STOCK_FILTERS, stockTotals, suppliers, type Edits, type ItemView } from '../core/inventory-view';
import { itemRows } from '../core/item-import';
import { errorText } from '../core/format';
import type { Item } from '../core/items';
import { deleteItems, listItems, patchItems, saveItemChange } from '../data/api';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { readDevice, writeDevice } from '../ui/device';
import { downloadCsv } from '../ui/download';
import { Labels } from '../ui/Labels';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { BulkChange } from './BulkChange';
import { ImportDialog } from './ImportDialog';
import { ItemForm } from './ItemForm';
import { ItemTable } from './ItemTable';
import { PhotoViewer } from './PhotoViewer';
import { ShrinkPhotos } from './inventory/ShrinkPhotos';

const PAGE = 50;
const savedView = (): ItemView => ({ ...EMPTY_VIEW, ...readDevice<Partial<ItemView>>('inventoryView', {}) });

export function Inventory() {
  const { categories, flags, role } = useApp();
  const manager = role !== 'cashier';
  const { data: items, error, reload } = useLoad(listItems);
  const [query, setQuery] = useState('');
  const [params, setParams] = useSearchParams();
  // A reminder on the home screen shows just its stock filter; otherwise the saved view opens.
  const [view, setView] = useState<ItemView>(() => {
    const stock = params.get('stock');
    return stock ? { ...EMPTY_VIEW, layout: savedView().layout, stock } : savedView();
  });
  const [saved, setSaved] = useState(savedView);
  const [limit, setLimit] = useState(PAGE);
  const [edits, setEdits] = useState<Edits>({});
  const [viewing, setViewing] = useState<Item | null>(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = (patch: Partial<ItemView>) => {
    setView((v) => ({ ...v, ...patch }));
    setLimit(PAGE);
  };
  // Home screen buttons open the form straight away.
  const [editing, setEditing] = useState<Item | 'new' | null>(params.has('add') ? 'new' : null);
  const [labels, setLabels] = useState<{ item: Item; copies: number } | null>(null);
  const [message, setMessage] = useState('');
  const donePrinting = useCallback(() => setLabels(null), []);
  const [importing, setImporting] = useState(params.has('import'));
  const [shrinking, setShrinking] = useState(false);
  // null means not selecting.
  const [picked, setPicked] = useState<string[] | null>(null);
  const [changing, setChanging] = useState(false);
  const bulk = useAction();

  // Address options are used once, so refreshing does not open a form again.
  useEffect(() => {
    if (params.size) setParams({}, { replace: true });
  }, [params, setParams]);

  const pending = changeCount(edits);
  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);

  const all = [...new Set([...categories, ...(items ?? []).flatMap(itemCategories)])].filter(Boolean);
  const shown = sortItems(filterItems(items ?? [], view, query), view.sort);
  const page = shown.slice(0, limit);
  const totals = stockTotals(shown);
  const isSaved = (Object.keys(EMPTY_VIEW) as (keyof ItemView)[]).every((k) => view[k] === saved[k]);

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

  function keepView(next: ItemView) {
    writeDevice('inventoryView', next);
    setSaved(next);
    setView(next);
  }

  function dropEdits(skus: string[]) {
    setEdits((old) => Object.fromEntries(Object.entries(old).filter(([sku]) => !skus.includes(sku))));
  }

  async function saveEdits() {
    const problem = editsProblem(items ?? [], edits);
    if (problem) return setSaveError(problem);
    setSaving(true);
    setSaveError('');
    setMessage('');
    const done: string[] = [];
    const failed: string[] = [];
    for (const item of items ?? []) {
      const changes = edits[item.sku];
      if (!changes) continue;
      try {
        await saveItemChange(item, changes);
        done.push(item.sku);
      } catch (e) {
        failed.push(`${item.sku}: ${errorText(e)}.`);
      }
    }
    await reload();
    dropEdits(done);
    if (done.length) setMessage(`Saved ${done.length} ${done.length === 1 ? 'item' : 'items'}.`);
    setSaveError(failed.join(' '));
    setSaving(false);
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
        <input type="search" aria-label="Search items" placeholder="Search name, code or supplier" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
        <select aria-label="Category" value={view.category} onChange={(e) => change({ category: e.target.value })}>
          <option value="">All categories</option>
          {[...new Set([...all, view.category])].filter(Boolean).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Supplier" value={view.supplier} onChange={(e) => change({ supplier: e.target.value })}>
          <option value="">All suppliers</option>
          {[...new Set([...suppliers(items ?? []), view.supplier])].filter(Boolean).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Stock" value={view.stock} onChange={(e) => change({ stock: e.target.value })}>
          {STOCK_FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {flags.consignment && (
          <select aria-label="Consigned" value={view.consigned} onChange={(e) => change({ consigned: e.target.value as ItemView['consigned'] })}>
            <option value="">Own and consigned</option>
            <option value="yes">Consigned only</option>
            <option value="no">Own stock only</option>
          </select>
        )}
        <select aria-label="Sort by" value={view.sort} onChange={(e) => change({ sort: e.target.value })}>
          {SORTS.map(([value, label]) => <option key={value} value={value}>Sort: {label}</option>)}
        </select>
      </div>
      <div className="filters">
        <button className="primary" disabled={!items} onClick={() => setEditing('new')}>Add item</button>
        <button disabled={!items} onClick={() => setImporting(true)}>Import</button>
        {manager && flags.shrinkphotos && <button disabled={!items} onClick={() => setShrinking(true)}>Shrink photos</button>}
        <button disabled={!shown.length} onClick={() => downloadCsv('inventory', itemRows(shown))}>Download</button>
        <button disabled={!shown.length} aria-pressed={!!picked} onClick={() => { bulk.clear(); setPicked(picked ? null : []); }}>{picked ? 'Stop selecting' : 'Select'}</button>
        <button aria-pressed={view.layout === 'table'} onClick={() => change({ layout: view.layout === 'table' ? 'cards' : 'table' })}>{view.layout === 'table' ? 'Show cards' : 'Edit in a table'}</button>
        <button disabled={isSaved} onClick={() => keepView(view)}>{isSaved ? '✓ Saved view' : 'Save view'}</button>
        {!(Object.keys(EMPTY_VIEW) as (keyof ItemView)[]).every((k) => saved[k] === EMPTY_VIEW[k] && view[k] === EMPTY_VIEW[k]) && (
          <button onClick={() => { keepView(EMPTY_VIEW); setQuery(''); }}>Reset view</button>
        )}
      </div>
      {items && (
        <div className="grid stats">
          <Stat label="Units listed" value={String(totals.units)} note={`${shown.length} ${shown.length === 1 ? 'item' : 'items'}`} />
          <Stat label="Selling value" value={amount(totals.value)} />
          {manager && <Stat label="Cost value" value={amount(totals.cost)} />}
          {manager && <Stat label="Profit if all sold" value={amount(totals.profit)} bad={totals.profit < 0} />}
        </div>
      )}
      {pending > 0 && (
        <div className="filters card save-bar">
          <strong>{pending} {pending === 1 ? 'change' : 'changes'} not saved</strong>
          <span className="spacer" />
          <button disabled={saving} onClick={() => { setEdits({}); setSaveError(''); }}>Cancel</button>
          <button className="primary" disabled={saving} onClick={() => void saveEdits()}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      )}
      {saveError && <p className="error" role="alert">{saveError}</p>}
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
      {view.layout === 'table' ? (
        page.length > 0 && (
          <ItemTable
            items={page}
            categories={all}
            edits={edits}
            picked={picked}
            showCost={manager}
            disabled={saving}
            onEdit={(item, key, value) => setEdits((old) => editItem(old, item, key, value))}
            onToggle={toggle}
            onOpen={setEditing}
            onPhotos={setViewing}
          />
        )
      ) : (
        <ul className="products">
          {page.map((item) => (
            <li className="card product" key={item.sku}>
              {item.photos[0] ? (
                <button className="picture" onClick={() => setViewing(item)} aria-label={`Pictures of ${item.name}`}><img src={item.photos[0]} alt="" loading="lazy" /></button>
              ) : (
                <div className="no-photo">No photo</div>
              )}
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
      )}
      {shown.length > limit && <button onClick={() => setLimit(limit + PAGE)}>Show more ({shown.length - limit} left)</button>}
      {viewing && <PhotoViewer item={viewing} onClose={() => setViewing(null)} />}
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
            // The form replaces anything typed in the table for this item.
            if (editing !== 'new') dropEdits([editing.sku]);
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
      {shrinking && items && <ShrinkPhotos items={items} onClose={() => setShrinking(false)} onDone={() => void reload()} />}
      {labels && <Print onDone={donePrinting}><Labels {...labels} /></Print>}
    </>
  );
}
