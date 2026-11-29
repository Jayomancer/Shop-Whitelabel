import { useState, type FormEvent } from 'react';
import type { Item } from '../core/items';
import { Dialog } from '../ui/Dialog';
import { Status } from '../ui/Status';
import type { useAction } from '../ui/use-action';

interface Props {
  count: number;
  categories: string[];
  busy: boolean;
  message: ReturnType<typeof useAction>['message'];
  onClose: () => void;
  onSave: (values: Partial<Item>) => void;
}

export function BulkChange({ count, categories, busy, message, onClose, onSave }: Props) {
  const [category, setCategory] = useState('');
  const [supplier, setSupplier] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    const values: Partial<Item> = {};
    if (category) values.category = category;
    if (supplier.trim()) values.supplierName = supplier.trim();
    const what = [values.category && `category to ${values.category}`, values.supplierName && `supplier to ${values.supplierName}`].filter(Boolean).join(' and ');
    if (what && window.confirm(`Change the ${what} on ${count} ${count === 1 ? 'item' : 'items'}?`)) onSave(values);
  }

  return (
    <Dialog title={`Change ${count} ${count === 1 ? 'item' : 'items'}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Leave as it is</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Supplier or consignor<input maxLength={120} placeholder="Leave empty to keep it" value={supplier} onChange={(e) => setSupplier(e.target.value)} /></label>
        <Status message={message} />
        <button className="primary" disabled={busy || (!category && !supplier.trim())}>{busy ? 'Saving…' : 'Change items'}</button>
      </form>
    </Dialog>
  );
}
