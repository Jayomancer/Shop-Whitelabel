import { useState, type FormEvent } from 'react';
import { ItemForm } from '../components/ItemForm';
import type { Item } from '../domain/types';
import { createItem, deleteItem, listItems, updateItem } from '../lib/api';
import { useApp } from '../lib/app-context';
import { formatMoney } from '../lib/brand';
import { matches } from '../lib/search';
import { errorText, useLoad } from '../lib/use-load';

const NONE: Item[] = [];

export function Inventory() {
  const { brand, flags, role } = useApp();
  const { data: items, error, loading, reload } = useLoad(listItems, NONE);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [actionError, setActionError] = useState('');

  const shown = items.filter((i) => matches(query, i.sku, i.name, i.category));

  function startNew() {
    setEditing({
      isNew: true,
      item: {
        sku: '', name: '', category: brand.categories[0] ?? '', costPrice: 0, price: 0, stock: 1,
        isConsigned: false, supplierName: '', consignPercent: null, description: '', imageUrl: '',
      },
    });
  }

  async function save(item: Item) {
    if (!editing) return;
    await (editing.isNew ? createItem(item) : updateItem(item, editing.item.stock));
    setEditing(null);
    await reload();
  }

  async function remove(item: Item) {
    if (!window.confirm(`Delete ${item.name} (${item.sku})?`)) return;
    try {
      await deleteItem(item.sku);
      setActionError('');
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    }
  }

  return (
    <section className="stack">
      <div className="row">
        <h1>Inventory</h1>
        <button className="primary" onClick={startNew}>Add item</button>
      </div>
      <input type="search" placeholder="Search name, SKU or category" aria-label="Search items" value={query} onChange={(e: FormEvent<HTMLInputElement>) => setQuery(e.currentTarget.value)} />
      {(error || actionError) && <p className="error" role="alert">{error || actionError}</p>}
      {editing && (
        <ItemForm key={editing.isNew ? 'new' : editing.item.sku} initial={editing.item} isNew={editing.isNew} categories={brand.categories} consignment={flags.consignment} onSave={save} onCancel={() => setEditing(null)} />
      )}
      {loading ? (
        <p>Loading…</p>
      ) : shown.length === 0 ? (
        <p className="muted">{items.length ? 'No items match your search.' : 'No items yet. Add your first one.'}</p>
      ) : (
        <div className="table-wrap">
          <table className="items">
            <thead>
              <tr><th>SKU</th><th>Name</th><th>Category</th><th className="num">Price</th><th className="num">Stock</th><th /></tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.sku}>
                  <td>{i.sku}</td>
                  <td className="name">{i.name} {flags.consignment && i.isConsigned && <span className="tag">Consigned</span>}</td>
                  <td className="category">{i.category}</td>
                  <td className="num">{formatMoney(i.price, brand)}</td>
                  <td className="num stock">{i.stock}</td>
                  <td className="actions">
                    <button onClick={() => setEditing({ item: i, isNew: false })}>Edit</button>
                    {role !== 'staff' && <button onClick={() => void remove(i)}>Delete</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
