import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import { CONDITIONS, itemProblem, MAX_PHOTOS, suggestSku, type Item } from '../core/items';
import { createItem, deleteItem, updateItem, uploadPhoto } from '../data/api';
import { Dialog } from '../ui/Dialog';

interface Props {
  /** The item being edited, or null to add a new one. */
  item: Item | null;
  items: Item[];
  categories: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function ItemForm({ item, items, categories, onClose, onSaved }: Props) {
  const [form, setForm] = useState<Item>(
    () => item ?? { sku: '', name: '', category: categories[0] ?? '', costPrice: 0, price: 0, stock: 1, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [] },
  );
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Item>(key: K, value: Item[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const options = [...new Set([...categories, form.category])].filter(Boolean);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    try {
      onSaved(await action());
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = { ...form, sku: item ? item.sku : form.sku.trim() || suggestSku(form.category, items.map((i) => i.sku)) };
    const problem = itemProblem(next);
    if (problem) return setError(problem);
    if (next.photos.length + files.length > MAX_PHOTOS) return setError(`An item can have up to ${MAX_PHOTOS} pictures.`);
    if (!item && items.some((i) => i.sku.toLowerCase() === next.sku.toLowerCase())) return setError(`Item code ${next.sku} already exists.`);
    void run(async () => {
      const uploaded: string[] = [];
      for (const file of files) uploaded.push(await uploadPhoto(file, next.sku));
      const saved = { ...next, photos: [...next.photos, ...uploaded] };
      if (item) await updateItem(saved, item.stock);
      else await createItem(saved);
      return `${saved.name} was ${item ? 'saved' : 'added'}.`;
    });
  }

  function remove() {
    if (!item || !window.confirm(`Delete ${item.name} (${item.sku})? Past sales keep its name.`)) return;
    void run(async () => {
      await deleteItem(item.sku);
      return `${item.name} was deleted.`;
    });
  }

  const number = (label: string, key: 'costPrice' | 'price' | 'stock') => (
    <label>
      {label}
      <input type="number" min="0" step={key === 'stock' ? 1 : 0.01} inputMode="decimal" required value={Number.isNaN(form[key]) ? '' : form[key]} onChange={(e) => set(key, e.target.valueAsNumber)} />
    </label>
  );

  return (
    <Dialog title={item ? 'Edit item' : 'Add item'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>Name<input required value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
        <div className="fields">
          <label>Item code<input value={form.sku} disabled={!!item} placeholder="Filled in if left empty" onChange={(e) => set('sku', e.target.value)} /></label>
          <label>
            Category
            <select value={form.category} onChange={(e) => set('category', e.target.value)}>
              {options.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          {number('Cost', 'costPrice')}
          {number('Selling price', 'price')}
          {number('Stock', 'stock')}
          <label>Condition<input list="conditions" maxLength={40} value={form.condition} onChange={(e) => set('condition', e.target.value)} /></label>
          <datalist id="conditions">{CONDITIONS.map((c) => <option key={c} value={c} />)}</datalist>
          <label>Supplier or consignor<input value={form.supplierName} onChange={(e) => set('supplierName', e.target.value)} /></label>
        </div>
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
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </label>
        {(form.photos.length > 0 || previews.length > 0) && (
          <ul className="photos">
            {form.photos.map((url, i) => (
              <li key={url}>
                <img src={url} alt={`Picture ${i + 1}`} />
                {i === 0 ? <small>Main picture</small> : <button type="button" onClick={() => set('photos', [url, ...form.photos.filter((u) => u !== url)])}>Make main</button>}
                <button type="button" onClick={() => set('photos', form.photos.filter((u) => u !== url))}>Remove</button>
              </li>
            ))}
            {previews.map((url) => (
              <li key={url}><img src={url} alt="New picture" /><small>New</small></li>
            ))}
          </ul>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save item'}</button>
          {item && <button type="button" className="danger" disabled={busy} onClick={remove}>Delete item</button>}
        </div>
      </form>
    </Dialog>
  );
}
