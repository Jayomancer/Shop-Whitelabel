import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Banner } from '../components/Banner';
import { ItemForm } from '../components/ItemForm';
import { Modal } from '../components/Modal';
import { Stat } from '../components/Stat';
import { Thumb } from '../components/Thumb';
import { stockSummary } from '../domain/dashboard';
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
  const location = useLocation();
  const navigate = useNavigate();
  const blank = (): { item: Item; isNew: boolean } => ({
    isNew: true,
    item: {
      sku: '', name: '', category: brand.categories[0] ?? '', costPrice: 0, price: 0, stock: 1,
      isConsigned: false, supplierName: '', consignPercent: null, description: '', imageUrl: '',
    },
  });
  // The dashboard's "Add product" shortcut opens the form straight away.
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(() => (location.state?.addItem ? blank() : null));
  const [actionError, setActionError] = useState('');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState<'all' | 'in' | 'low' | 'out'>('all');

  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();
  const shown = items.filter(
    (i) =>
      matches(query, i.sku, i.name, i.category) &&
      (!category || i.category === category) &&
      (level === 'all' || (level === 'in' && i.stock > 0) || (level === 'low' && i.stock <= brand.lowStockAt) || (level === 'out' && i.stock === 0)),
  );
  const totals = stockSummary(items, brand.lowStockAt);
  const money = (value: number) => (loading || error ? '–' : formatMoney(value, brand));

  function close() {
    setEditing(null);
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }

  async function save(item: Item) {
    if (!editing) return;
    await (editing.isNew ? createItem(item) : updateItem(item, editing.item.stock));
    close();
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
      <Banner icon="📦" title="Inventory" subtitle={loading ? undefined : `${items.length} product${items.length === 1 ? '' : 's'}`}>
        <button className="on-banner" onClick={() => setEditing(blank())}>➕ Add product</button>
      </Banner>
      <div className="stats">
        <Stat icon="📦" label="Total stock" value={loading || error ? '–' : `${totals.units} units`} />
        <Stat icon="🏷️" label="Total cost" value={money(totals.cost)} />
        <Stat icon="💰" label="Total price" value={money(totals.retail)} />
      </div>
      <div className="card grid">
        <input type="search" placeholder="Search name, SKU or category" aria-label="Search items" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Stock level" value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
          <option value="all">All stock levels</option>
          <option value="in">In stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </select>
      </div>
      {(error || actionError) && <p className="error" role="alert">{error || actionError}</p>}
      {editing && (
        <Modal label={editing.isNew ? 'Add item' : 'Edit item'} onClose={close}>
          <ItemForm key={editing.isNew ? 'new' : editing.item.sku} initial={editing.item} isNew={editing.isNew} categories={brand.categories} consignment={flags.consignment} onSave={save} onCancel={close} />
        </Modal>
      )}
      {loading ? (
        <p>Loading…</p>
      ) : shown.length === 0 ? (
        <p className="muted">{items.length ? 'No items match your filters.' : 'No items yet. Add your first one.'}</p>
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
                  <td className="name"><span className="item-name"><Thumb src={i.imageUrl} name={i.name} /><span>{i.name} {flags.consignment && i.isConsigned && <span className="tag">Consigned</span>}</span></span></td>
                  <td className="category">{i.category}</td>
                  <td className="num">{formatMoney(i.price, brand)}</td>
                  <td className="num stock"><span className={`tag ${i.stock === 0 ? 'voided' : i.stock <= brand.lowStockAt ? 'reserved' : 'paid'}`}>{i.stock}</span></td>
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
