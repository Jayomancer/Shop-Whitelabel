import type { Editable, Edits } from '../core/inventory-view';
import type { Item } from '../core/items';
import { amount } from '../ui/money';

interface Props {
  items: Item[];
  categories: string[];
  edits: Edits;
  /** Item codes that are ticked, or null when not selecting. */
  picked: string[] | null;
  showCost: boolean;
  disabled: boolean;
  onEdit: <K extends Editable>(item: Item, key: K, value: Item[K]) => void;
  onToggle: (sku: string) => void;
  onOpen: (item: Item) => void;
  onPhotos: (item: Item) => void;
}

/** A spreadsheet-like list. Changes are kept until "Save changes" is pressed. */
export function ItemTable({ items, categories, edits, picked, showCost, disabled, onEdit, onToggle, onOpen, onPhotos }: Props) {
  return (
    <div className="table-wrap card">
      <table className="items">
        <thead>
          <tr>
            <th>Item</th>
            <th>Picture</th>
            <th>Name</th>
            {showCost && <th>Cost</th>}
            <th>Price</th>
            {showCost && <th>Profit</th>}
            <th>Stock</th>
            <th>Category</th>
            <th>Supplier</th>
            <th>Consigned</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const change = edits[item.sku] ?? {};
            const now = { ...item, ...change };
            const changed = (key: Editable) => (key in change ? 'changed' : undefined);
            const number = (key: 'costPrice' | 'price' | 'stock', label: string) => (
              <input
                type="number"
                min="0"
                step={key === 'stock' ? 1 : 0.01}
                inputMode="decimal"
                className={changed(key)}
                disabled={disabled}
                aria-label={`${label} of ${item.sku}`}
                value={Number.isNaN(now[key]) ? '' : now[key]}
                onChange={(e) => onEdit(item, key, e.target.valueAsNumber)}
              />
            );
            return (
              <tr key={item.sku}>
                <th scope="row">
                  {picked ? (
                    <label className="check"><input type="checkbox" checked={picked.includes(item.sku)} onChange={() => onToggle(item.sku)} />{item.sku}</label>
                  ) : (
                    <button onClick={() => onOpen(item)} aria-label={`Edit ${item.sku}`}>{item.sku}</button>
                  )}
                </th>
                <td>
                  {item.photos[0] ? (
                    <button className="picture" onClick={() => onPhotos(item)} aria-label={`Pictures of ${item.name}`}><img src={item.photos[0]} alt="" loading="lazy" /></button>
                  ) : (
                    <small className="muted">None</small>
                  )}
                </td>
                <td><input className={changed('name')} disabled={disabled} aria-label={`Name of ${item.sku}`} value={now.name} onChange={(e) => onEdit(item, 'name', e.target.value)} /></td>
                {showCost && <td>{number('costPrice', 'Cost')}</td>}
                <td>{number('price', 'Price')}</td>
                {showCost && <td className={now.price < now.costPrice ? 'error' : undefined}>{Number.isFinite(now.price - now.costPrice) ? amount(now.price - now.costPrice) : ''}</td>}
                <td>{number('stock', 'Stock')}</td>
                <td>
                  <select className={changed('category')} disabled={disabled} aria-label={`Category of ${item.sku}`} value={now.category} onChange={(e) => onEdit(item, 'category', e.target.value)}>
                    {[...new Set([...categories, now.category])].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </td>
                <td><input className={changed('supplierName')} disabled={disabled} aria-label={`Supplier of ${item.sku}`} value={now.supplierName} onChange={(e) => onEdit(item, 'supplierName', e.target.value)} /></td>
                <td>{item.isConsigned ? `Yes${item.consignPercent === null ? '' : `, ${item.consignPercent}%`}` : 'No'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
