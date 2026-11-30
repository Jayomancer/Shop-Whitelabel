import { useState, type FormEvent } from 'react';
import { Dialog } from '../../ui/Dialog';

/** Something sold on the live that is not in the inventory. */
export function CustomItem({ customer, onAdd, onClose }: { customer: string; onAdd: (name: string, price: number) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() && Number(price) >= 0 && price !== '') onAdd(name.trim(), Number(price));
  }

  return (
    <Dialog title="Item not in stock list" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted">It is added for {customer}. Stock does not change.</p>
        <label>Item name<input required autoFocus maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Price<input required type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <button className="primary">Add to this customer</button>
      </form>
    </Dialog>
  );
}
