import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import { isDropped } from '../core/automations';
import { itemHints } from '../core/hints';
import { itemProblem, MAX_PHOTOS, nextTypeNumber, suggestSku, supplierCount, supplierNames, takenCode, typeCodes, usualType, type Item } from '../core/items';
import { createItem, createItems, deleteItem, clearOldPrice, updateItem, uploadPhoto } from '../data/api';
import { loadConsignorDefaults } from '../data/consign';
import { readDevice, writeDevice } from '../ui/device';
import { NamePicker } from '../ui/NamePicker';
import { useLoad } from '../ui/use-load';
import { CaptionDialog } from './inventory/CaptionDialog';
import { CodeFields } from './inventory/CodeFields';
import { ConditionField } from './inventory/ConditionField';
import { separatePieces } from '../core/inventory-view';
import { useApp } from '../ui/app-context';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { Hints } from './Hints';
import { newPic, PhotoList, type Pic } from './inventory/PhotoList';
import { PhotoAdjust } from '../ui/PhotoAdjust';

interface Props {
  /** The item being edited, or null to add a new one. */
  item: Item | null;
  items: Item[];
  categories: string[];
  onClose: () => void;
  /** `skus` lists the codes that were saved. */
  onSaved: (message: string, skus: string[]) => void;
  /** Fills in a new item ahead of time, for example from a sell request. */
  start?: { values: Partial<Item>; files: File[]; title: string; note: string; saveLabel: string };
}

export function ItemForm({ item, items, categories, onClose, onSaved, start }: Props) {
  const { flags, usualCategory, skuTypes } = useApp();
  // Cost and price start empty, so nobody saves a 0 by accident.
  const [form, setForm] = useState<Item>(
    () => item ?? { sku: '', name: '', category: usualCategory || (categories[0] ?? ''), costPrice: NaN, price: NaN, stock: 1, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [], extraCategories: [], ...start?.values },
  );
  const types = [...skuTypes].sort((a, b) => a.localeCompare(b));
  // The type used last time is chosen again.
  const [type, setType] = useState(() => {
    const last = readDevice<string>('codeType', '');
    return item ? '' : types.includes(last) ? last : (types[0] ?? '');
  });
  // null follows the next free number.
  const [typedNumber, setNumber] = useState<string | null>(null);
  const [oneCode, setOneCode] = useState(false);
  const { data: shares } = useLoad(loadConsignorDefaults);
  const [pics, setPics] = useState<Pic[]>(() => start?.files.map(newPic) ?? (item?.photos ?? []).map((url) => ({ url })));
  const [captioning, setCaptioning] = useState(false);
  const [adjusting, setAdjusting] = useState<Pic | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Item>(key: K, value: Item[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  // Previews of new files are released when the form closes.
  const latest = useRef(pics);
  latest.current = pics;
  useEffect(() => () => latest.current.forEach((p) => p.file && URL.revokeObjectURL(p.url)), []);
  const options = [...new Set([...categories, form.category, ...(form.extraCategories ?? [])])].filter(Boolean);
  const extra = (form.extraCategories ?? []).filter((c) => c !== form.category);
  const hints = !item && flags.smarthints ? itemHints({ ...form, photos: pics.map((p) => p.url) }, items, options, amount) : [];
  const skus = items.map((i) => i.sku);
  const names = supplierNames(items, flags.consignment ? Object.keys(shares ?? {}) : []);
  const pieces = !item && !oneCode && Number.isInteger(form.stock) && form.stock > 1 ? form.stock : 1;
  const digits = typedNumber ?? (type ? String(nextTypeNumber(type, skus)) : '');
  const numbered = !item && type && /^[1-9]\d*$/.test(digits) ? typeCodes(type, Number(digits), Math.min(pieces, 100)) : [];
  const taken = takenCode(numbered, items);
  const habit = !item && type && flags.smarthints ? usualType(form.category, items, types) : '';
  const pickType = (next: string) => {
    setType(next);
    setNumber(null);
  };

  async function run(action: () => Promise<[message: string, skus: string[]]>) {
    setBusy(true);
    setError('');
    try {
      onSaved(...(await action()));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!item && type && !numbered.length) return setError('Enter a whole number for the item code, 1 or more.');
    const typed = form.sku.trim() || suggestSku(form.category, skus);
    const supplier = form.supplierName.trim();
    const next = {
      ...form,
      sku: item ? item.sku : (numbered[0] ?? typed),
      // A name already in use keeps its first spelling.
      supplierName: names.find((n) => n.toLowerCase() === supplier.toLowerCase()) ?? supplier,
    };
    const problem = itemProblem(next);
    if (problem) return setError(problem);
    if (pics.length > MAX_PHOTOS) return setError(`An item can have up to ${MAX_PHOTOS} pictures.`);
    if (pieces > 100) return setError('Give separate codes to up to 100 pieces at a time, or keep them under one code.');
    const used = item ? undefined : (taken ?? takenCode([next.sku], items));
    if (used) return setError(`Item code ${used.sku} is already used by ${used.name}.`);
    void run(async () => {
      const photos: string[] = [];
      for (const pic of pics) photos.push(pic.file ? await uploadPhoto(pic.file, next.sku) : pic.url);
      const saved = { ...next, photos };
      if (item) {
        await updateItem(saved, item.stock);
        return [`${saved.name} was saved.`, [item.sku]];
      }
      if (types.length) writeDevice('codeType', type);
      if (pieces > 1) {
        const each = numbered.length ? numbered.map((sku) => ({ ...saved, sku, stock: 1 })) : separatePieces(saved, skus);
        await createItems(each);
        return [`${each.length} items added, ${each[0]!.sku} to ${each.at(-1)!.sku}.`, each.map((i) => i.sku)];
      }
      await createItem(saved);
      return [`${saved.name} was added as ${saved.sku}.`, [saved.sku]];
    });
  }

  function remove() {
    if (!item || !window.confirm(`Delete ${item.name} (${item.sku})? Past sales keep its name.`)) return;
    void run(async () => {
      await deleteItem(item.sku);
      return [`${item.name} was deleted.`, []];
    });
  }

  const number = (label: string, key: 'costPrice' | 'price' | 'stock') => (
    <label>
      {label}
      <input type="number" min="0" step={key === 'stock' ? 1 : 0.01} inputMode="decimal" required value={Number.isNaN(form[key]) ? '' : form[key]} onChange={(e) => set(key, e.target.valueAsNumber)} />
    </label>
  );

  return (
    <>
    <Dialog title={start?.title ?? (item ? 'Edit item' : 'Add item')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {start && <p className="hint">{start.note}</p>}
        <label>Name<input required value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
        <div className="fields">
          {item ? (
            <label>Item code<input value={form.sku} disabled /></label>
          ) : (
            <CodeFields types={types} type={type} number={digits} code={form.sku} onType={pickType} onNumber={setNumber} onCode={(sku) => set('sku', sku)} />
          )}
          <label>
            Category
            <select value={form.category} onChange={(e) => set('category', e.target.value)}>
              {options.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          {number('Cost', 'costPrice')}
          {number('Selling price', 'price')}
          {number('Stock', 'stock')}
          <ConditionField value={form.condition} onChange={(condition) => set('condition', condition)} />
          {flags.supplierlist ? (
            <NamePicker label="Supplier or consignor" options={names} note={(name) => { const n = supplierCount(items, name); return `${n} ${n === 1 ? 'item' : 'items'}`; }} value={form.supplierName} onChange={(name) => set('supplierName', name)} />
          ) : (
            <label>Supplier or consignor<input value={form.supplierName} onChange={(e) => set('supplierName', e.target.value)} /></label>
          )}
        </div>
        {item && isDropped(item) && (
          <div className="row hint">
            <span>Shoppers see the old price, {amount(item.oldPrice!)}, crossed out.</span>
            <button type="button" disabled={busy} onClick={() => void run(async () => { await clearOldPrice(item.sku); return ['The price drop tag was removed.', [item.sku]]; })}>Remove tag</button>
          </div>
        )}
        {!item && types.length === 0 && <small className="muted">To number items like J08-1, add a code type in Settings, under Categories.</small>}
        {taken && <p className="error" role="alert">{taken.sku} is already used by {taken.name}.</p>}
        {!taken && numbered.length > 0 && (
          <p className="success" role="status">{numbered.length > 1 ? `${numbered.length} codes will be added: ${numbered[0]} to ${numbered.at(-1)}.` : `${numbered[0]} is available.`}</p>
        )}
        {habit && habit !== type && (
          <div className="row hint">
            <span>Items in {form.category} usually use code type {habit}.</span>
            <button type="button" onClick={() => pickType(habit)}>Use {habit}</button>
          </div>
        )}
        {!item && form.stock > 1 && (
          <label className="check"><input type="checkbox" checked={oneCode} onChange={(e) => setOneCode(e.target.checked)} />Keep all {form.stock} pieces under one code</label>
        )}
        {options.length > 1 && (
          <details>
            <summary>Also show in other categories{extra.length > 0 && `: ${extra.join(', ')}`}</summary>
            <div className="fields">
              {options.filter((c) => c !== form.category).map((c) => (
                <label className="check" key={c}>
                  <input type="checkbox" checked={extra.includes(c)} onChange={(e) => set('extraCategories', e.target.checked ? [...extra, c] : extra.filter((x) => x !== c))} />
                  {c}
                </label>
              ))}
            </div>
          </details>
        )}
        <label className="check"><input type="checkbox" checked={form.isConsigned} onChange={(e) => set('isConsigned', e.target.checked)} />This is a consigned item</label>
        {form.isConsigned && (
          <label>
            Consignor share %
            <input type="number" min="0" max="100" step="0.01" value={form.consignPercent ?? ''} onChange={(e) => set('consignPercent', e.target.value === '' ? null : e.target.valueAsNumber)} />
          </label>
        )}
        <label>Description<textarea rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} /></label>
        <label>
          Add pictures
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            onChange={(e) => {
              const added = [...(e.target.files ?? [])].map(newPic);
              setPics((now) => [...now, ...added]);
              // Lets the same file be chosen again after removing it.
              e.target.value = '';
            }}
          />
        </label>
        {pics.length > 0 && (
          <>
            {pics.length > 1 && <small className="muted">Drag a picture, or use the arrows, to change the order. The first is the main picture.</small>}
            <PhotoList pics={pics} canAdjust={flags.photoframe} onChange={setPics} onAdjust={setAdjusting} />
          </>
        )}
        <Hints hints={hints} onUse={(values) => setForm((prev) => ({ ...prev, ...values }))} />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : (start?.saveLabel ?? 'Save item')}</button>
          {item && flags.captions && item.stock > 0 && <button type="button" onClick={() => setCaptioning(true)}>Facebook caption</button>}
          {item && <button type="button" className="danger" disabled={busy} onClick={remove}>Delete item</button>}
        </div>
      </form>
    </Dialog>
    {captioning && item && <CaptionDialog item={item} onClose={() => setCaptioning(false)} />}
    {adjusting && (
      <PhotoAdjust
        source={adjusting.file ?? adjusting.url}
        onClose={() => setAdjusting(null)}
        onDone={(file) => {
          setPics((now) => now.map((p) => (p === adjusting ? newPic(file) : p)));
          setAdjusting(null);
        }}
      />
    )}
    </>
  );
}
