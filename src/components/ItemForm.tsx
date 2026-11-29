import { useState, type FormEvent } from 'react';
import type { Item } from '../domain/types';
import { errorText } from '../lib/use-load';

interface Props {
  initial: Item;
  isNew: boolean;
  categories: string[];
  consignment: boolean;
  onSave: (item: Item) => Promise<void>;
  onCancel: () => void;
}

export function ItemForm({ initial, isNew, categories, consignment, onSave, onCancel }: Props) {
  const [item, setItem] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Item>(key: K, value: Item[K]) => setItem((prev) => ({ ...prev, [key]: value }));
  const options = [...new Set([...categories, item.category].filter(Boolean))];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!item.sku.trim() || !item.name.trim()) return setError('SKU and name are required.');
    setBusy(true);
    try {
      await onSave(item);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const number = (label: string, key: 'costPrice' | 'price' | 'stock', step: string) => (
    <label>
      {label}
      <input type="number" min="0" step={step} required value={Number.isNaN(item[key]) ? '' : item[key]} onChange={(e) => set(key, e.target.valueAsNumber)} />
    </label>
  );

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>{isNew ? 'Add item' : `Edit ${initial.sku}`}</h2>
      <div className="grid">
        <label>SKU<input required disabled={!isNew} value={item.sku} onChange={(e) => set('sku', e.target.value)} /></label>
        <label>Name<input required value={item.name} onChange={(e) => set('name', e.target.value)} /></label>
        <label>
          Category
          <select value={item.category} onChange={(e) => set('category', e.target.value)}>
            {options.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {number('Cost', 'costPrice', '0.01')}
        {number('Selling price', 'price', '0.01')}
        {number('Stock', 'stock', '1')}
        <label>Image link<input type="url" placeholder="https://" value={item.imageUrl} onChange={(e) => set('imageUrl', e.target.value)} /></label>
      </div>
      <label>Description<textarea rows={3} value={item.description} onChange={(e) => set('description', e.target.value)} /></label>
      {consignment && (
        <div className="grid">
          <label className="check"><input type="checkbox" checked={item.isConsigned} onChange={(e) => set('isConsigned', e.target.checked)} />Consigned item</label>
          {item.isConsigned && (
            <>
              <label>Consignor<input required value={item.supplierName} onChange={(e) => set('supplierName', e.target.value)} /></label>
              <label>
                Consignor share %
                <input type="number" min="0" max="100" step="0.01" placeholder="Shop default" value={item.consignPercent ?? ''} onChange={(e) => set('consignPercent', e.target.value === '' ? null : Number(e.target.value))} />
              </label>
            </>
          )}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row start">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
