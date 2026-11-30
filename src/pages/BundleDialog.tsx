import { useState, type FormEvent } from 'react';
import type { Item } from '../core/items';
import { bundleRows, type LiveRow } from '../core/live';
import { money } from '../core/sales';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { NamePicker } from '../ui/NamePicker';

interface Props {
  /** Items with a piece still free in this batch. */
  items: Item[];
  customers: string[];
  count: (name: string) => string;
  liveCode: string;
  customer?: string;
  onClose: () => void;
  onAdd: (rows: LiveRow[]) => void;
}

const label = (i: Item) => `${i.name} (${i.sku})`;

export function BundleDialog({ items, customers, count, liveCode, customer = '', onClose, onAdd }: Props) {
  const [who, setWho] = useState({ customer, liveCode, secondMiner: '' });
  const [picked, setPicked] = useState<Item[]>([]);
  const [typed, setTyped] = useState('');
  // Empty means the usual total of the items.
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const set = (patch: Partial<typeof who>) => setWho((w) => ({ ...w, ...patch }));
  const listed = money(picked.reduce((sum, i) => sum + Number(i.price), 0));
  const cost = money(picked.reduce((sum, i) => sum + Number(i.costPrice), 0));
  const total = price === '' ? listed : Number(price);
  const free = items.filter((i) => !picked.some((p) => p.sku === i.sku));

  function pick(value: string) {
    const item = free.find((i) => label(i) === value || i.sku.toLowerCase() === value.trim().toLowerCase());
    if (item) {
      setPicked([...picked, item]);
      setTyped('');
    } else setTyped(value);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!who.customer.trim()) return setError('Enter the customer name.');
    if (picked.length < 2) return setError('A bundle needs at least two items.');
    if (!(total > 0)) return setError('Enter the bundle price.');
    onAdd(bundleRows(picked, total, who));
  }

  return (
    <Dialog title="Add a bundle" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <datalist id="bundle-items">{free.map((i) => <option key={i.sku} value={label(i)} />)}</datalist>
        <NamePicker label="Customer" options={customers} note={count} value={who.customer} onChange={(customer) => set({ customer })} />
        <div className="fields">
          <label>Live code<input maxLength={40} value={who.liveCode} onChange={(e) => set({ liveCode: e.target.value })} /></label>
          <label>2nd miner<input maxLength={120} value={who.secondMiner} onChange={(e) => set({ secondMiner: e.target.value })} /></label>
        </div>
        <label>Add an item<input list="bundle-items" placeholder="Type a name or code" value={typed} onChange={(e) => pick(e.target.value)} /></label>
        <ul className="stack">
          {picked.map((i) => (
            <li className="row" key={i.sku}>
              <span>{i.name} <small className="muted">{amount(Number(i.price))}</small></span>
              <button type="button" onClick={() => setPicked(picked.filter((p) => p.sku !== i.sku))}>Remove</button>
            </li>
          ))}
        </ul>
        {picked.length > 0 && <p className="muted">Usual price {amount(listed)}, cost {amount(cost)}. Estimated margin {amount(total > 0 ? money(total - cost) : 0)}.</p>}
        <label>Bundle price<input type="number" min="0.01" step="0.01" placeholder={listed ? String(listed) : ''} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">Add to the batch</button>
      </form>
    </Dialog>
  );
}
