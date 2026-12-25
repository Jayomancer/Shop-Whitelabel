import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { changeCount, editItem, editsProblem, EMPTY_VIEW, filterItems, itemCategories, SORTS, sortItems, STOCK_FILTERS, stockTotals, suppliers, type Edits, type ItemView } from '../core/inventory-view';
import { itemRows } from '../core/item-import';
import { errorText } from '../core/format';
import { sampleItems, type Item } from '../core/items';
import { deleteItems, listItems, patchItems, saveItemChange } from '../data/api';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { readDevice, writeDevice } from '../ui/device';
import { downloadCsv } from '../ui/download';
import { Labels } from '../ui/Labels';
import { amount } from '../ui/money';
import { Price } from '../ui/Price';
import { Print } from '../ui/Print';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { PostToday } from './inventory/PostToday';
import { SlowItems } from './inventory/SlowItems';
import { CaptionDialog } from './inventory/CaptionDialog';
import { BulkChange } from './BulkChange';
import { ImportDialog } from './ImportDialog';
import { ItemForm } from './ItemForm';
import { ItemTable } from './ItemTable';
import { PhotoViewer } from './PhotoViewer';
import { ShrinkPhotos } from './inventory/ShrinkPhotos';
import { SearchBox } from '../ui/SearchBox';
import { MenuIcon } from '../ui/MenuIcon';
import { MoreMenu } from '../ui/MoreMenu';
import { LayoutSwitch } from '../ui/LayoutSwitch';

/** How many items can be listed at once. */
const PAGE_SIZES = [24, 50, 100, 200];
const savedView = (): ItemView => ({ ...EMPTY_VIEW, ...readDevice<Partial<ItemView>>('inventoryView', {}) });
const FILTERS = ['category', 'supplier', 'stock', 'consigned'] as const;

/** The table or cards choice last used on this device, else the saved view's. */
function lastLayout(): ItemView['layout'] {
  const kept = readDevice<string>('inventoryLayout', '');
  return kept === 'table' || kept === 'cards' ? kept : savedView().layout;
}

export function Inventory() {
  const { categories, flags, role } = useApp();
  const manager = role !== 'cashier';
  const { data: items, error, reload } = useLoad(listItems);
  const [query, setQuery] = useState('');
  const [params, setParams] = useSearchParams();
  // A reminder on the home screen shows just its stock filter; otherwise the saved view opens.
  const [view, setView] = useState<ItemView>(() => {
    const stock = params.get('stock');
    return stock ? { ...EMPTY_VIEW, layout: lastLayout(), stock } : { ...savedView(), layout: lastLayout() };
  });
  const [saved, setSaved] = useState(() => ({ ...savedView(), layout: lastLayout() }));
  const [size, setSize] = useState(() => {
    const kept = readDevice<number>('inventorySize', 50);
    return PAGE_SIZES.includes(kept) ? kept : 50;
  });
  const [limit, setLimit] = useState(size);
  // The filter choices stay tucked away unless one is already in use.
  const [filtering, setFiltering] = useState(() => FILTERS.some((k) => view[k]));
  const [edits, setEdits] = useState<Edits>({});
  const [viewing, setViewing] = useState<Item | null>(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = (patch: Partial<ItemView>) => {
    if (patch.layout) {
      // Table or cards is remembered on this device, apart from the saved filters.
      writeDevice('inventoryLayout', patch.layout);
      setSaved((old) => ({ ...old, layout: patch.layout! }));
    }
    setView((v) => ({ ...v, ...patch }));
    setLimit(size);
  };
  // Home screen buttons open the form straight away.
  const [editing, setEditing] = useState<Item | 'new' | null>(params.has('add') ? 'new' : null);
  const [labels, setLabels] = useState<{ item: Item; copies: number } | null>(null);
  const [message, setMessage] = useState('');
  const [captioning, setCaptioning] = useState<Item | null>(null);
  // The item just added, offered a caption while its message is showing.
  const [added, setAdded] = useState({ text: '', sku: '' });
  const donePrinting = useCallback(() => setLabels(null), []);
  const [importing, setImporting] = useState(params.has('import'));
  const [slow, setSlow] = useState(params.has('slow'));
  const [posting, setPosting] = useState(params.has('post'));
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
  const isDefault = (Object.keys(EMPTY_VIEW) as (keyof ItemView)[]).every((k) => saved[k] === EMPTY_VIEW[k] && view[k] === EMPTY_VIEW[k]);
  const filterCount = FILTERS.filter((k) => view[k]).length;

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

  const justAdded = flags.captions && added.text === message ? items?.find((i) => i.sku === added.sku && i.stock > 0) : undefined;
  const samples = manager ? sampleItems(items ?? []) : [];
  function removeSamples() {
    const names = samples.map((i) => `• ${i.name}`).join('\n');
    if (!window.confirm(`Delete these ${samples.length} sample items? This cannot be undone.\n\n${names}`)) return;
    void runBulk(() => deleteItems(samples.map((i) => i.sku)), `Deleted ${samples.length} sample items.`);
  }

  function keepView(chosen: ItemView) {
    const next = { ...chosen, layout: view.layout };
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
        <select aria-label="Items to show" value={size} onChange={(e) => { const next = Number(e.target.value); setSize(next); setLimit(next); writeDevice('inventorySize', next); }}>
          {PAGE_SIZES.map((n) => <option key={n} value={n}>Show {n}</option>)}
        </select>
        <LayoutSwitch table={view.layout === 'table'} tableTitle="Edit in a table" onChange={(table) => change({ layout: table ? 'table' : 'cards' })} />
        <button type="button" className="with-icon" disabled={!query && !filterCount} title="Clear the search and filters" onClick={() => { setQuery(''); change({ category: '', supplier: '', stock: '', consigned: '' }); }}>
          <MenuIcon name="grid" />View all items
        </button>
        <SearchBox label="Search items" placeholder="Search name, code or supplier" value={query} onChange={(text) => { setQuery(text); setLimit(size); }} />
      </div>
      <div className="filters toolbar">
        <button className="primary with-icon" disabled={!items} onClick={() => setEditing('new')}><MenuIcon name="plus" />Add item</button>
        <button type="button" className="with-icon" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}>
          <MenuIcon name="filter" />Filters{filterCount > 0 && <span className="count">{filterCount}</span>}
        </button>
        <select aria-label="Sort by" value={view.sort} onChange={(e) => change({ sort: e.target.value })}>
          {SORTS.map(([value, label]) => <option key={value} value={value}>Sort: {label}</option>)}
        </select>
        <span className="spacer" />
        <button className="with-icon" disabled={!shown.length} aria-pressed={!!picked} onClick={() => { bulk.clear(); setPicked(picked ? null : []); }}><MenuIcon name="select" />{picked ? 'Stop selecting' : 'Select'}</button>
        <MoreMenu>
          <button className="with-icon" disabled={!items} onClick={() => setImporting(true)}><MenuIcon name="import" />Import items</button>
          <button className="with-icon" disabled={!shown.length} onClick={() => downloadCsv('inventory', itemRows(shown))}><MenuIcon name="download" />Download list</button>
          {flags.postpicks && flags.captions && <button className="with-icon" disabled={!items} onClick={() => setPosting(true)}><MenuIcon name="download" />What to post today</button>}
          {manager && flags.slowitems && flags.sales && <button className="with-icon" disabled={!items} onClick={() => setSlow(true)}><MenuIcon name="reset" />Slow items</button>}
          {manager && flags.shrinkphotos && <button className="with-icon" disabled={!items} onClick={() => setShrinking(true)}><MenuIcon name="shrink" />Shrink photos</button>}
          <button className="with-icon" disabled={isSaved} onClick={() => keepView(view)}><MenuIcon name="save" />{isSaved ? 'View is saved' : 'Save this view'}</button>
          {!isDefault && <button className="with-icon" onClick={() => { keepView(EMPTY_VIEW); setQuery(''); }}><MenuIcon name="reset" />Reset view</button>}
        </MoreMenu>
      </div>
      {filtering && (
        <div className="filters card filter-panel">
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
        </div>
      )}
      {items && (
        <div className="grid stats compact-stats">
          <Stat label="Units listed" value={String(totals.units)} note={`${shown.length} ${shown.length === 1 ? 'item' : 'items'}`} />
          <Stat label="Selling value" value={amount(totals.value)} />
          {manager && <Stat label="Cost value" value={amount(totals.cost)} />}
          {manager && <Stat label="Profit if all sold" value={amount(totals.profit)} bad={totals.profit < 0} />}
        </div>
      )}
      {samples.length > 0 && !picked && (
        <div className="filters card sample-bar">
          <span>{samples.length === 1 ? '1 sample item is' : `${samples.length} sample items are`} still in your shop, and shoppers can see them.</span>
          <span className="spacer" />
          <button className="danger" disabled={bulk.busy} onClick={removeSamples}>Remove sample items</button>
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
      {message && (
        <p className="success" role="status">
          {message} {justAdded && <button type="button" onClick={() => setCaptioning(justAdded)}>Write a Facebook caption</button>}
        </p>
      )}
      {error && <p className="error" role="alert">{error} <button onClick={() => void reload()}>Try again</button></p>}
      {!items && !error && <p className="muted">Loading items…</p>}
      {items && !shown.length && <p className="card sales-none muted">{items.length ? 'No items match your search.' : 'No items yet. Select Add item to create the first one.'}</p>}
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
        <ul className="products compact">
          {page.map((item) => (
            <li className="card product" key={item.sku}>
              {item.photos[0] ? (
                <button className="picture" onClick={() => setViewing(item)} aria-label={`Pictures of ${item.name}`}><img src={item.photos[0]} alt="" loading="lazy" /></button>
              ) : (
                <div className="no-photo">No photo</div>
              )}
              <strong>{item.name}</strong>
              <small className="muted meta" title={[item.sku, item.category, item.condition].filter(Boolean).join(', ')}>{[item.sku, item.category, item.condition].filter(Boolean).join(', ')}</small>
              <span className="price-line">
                <Price of={item} />
                <small className={item.stock > 0 ? 'muted' : 'error'}>{item.stock > 0 ? `${item.stock} left` : 'Sold out'}</small>
              </span>
              {picked ? (
                <label className="check"><input type="checkbox" checked={picked.includes(item.sku)} onChange={() => toggle(item.sku)} />Select</label>
              ) : (
                <div className="actions">
                  <button onClick={() => setEditing(item)}>Edit</button>
                  {flags.barcodes && <button onClick={() => printLabels(item)}>Labels</button>}
                  {flags.captions && item.stock > 0 && <button onClick={() => setCaptioning(item)}>Caption</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && <button onClick={() => setLimit(limit + size)}>Show more ({shown.length - limit} left)</button>}
      {captioning && <CaptionDialog item={captioning} onClose={() => setCaptioning(null)} />}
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
          onSaved={(text, skus) => {
            if (editing === 'new') setAdded({ text, sku: skus[0] ?? '' });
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
      {posting && flags.postpicks && flags.captions && items && <PostToday items={items} onClose={() => setPosting(false)} />}
      {slow && manager && flags.slowitems && flags.sales && items && <SlowItems items={items} onClose={() => setSlow(false)} onDone={() => void reload()} />}
      {shrinking && items && <ShrinkPhotos items={items} onClose={() => setShrinking(false)} onDone={() => void reload()} />}
      {labels && <Print onDone={donePrinting}><Labels {...labels} /></Print>}
    </>
  );
}
