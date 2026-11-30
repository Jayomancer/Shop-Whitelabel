import type { Item } from '../../core/items';
import { amount } from '../../ui/money';

/** The point of sale items as a table. A tap anywhere on a row adds the item. */
export function ItemRows({ items, showCost, onAdd }: { items: Item[]; showCost: boolean; onAdd: (item: Item) => void }) {
  return (
    <div className="table-wrap card">
      <table className="pick-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Stock</th>
            <th>Price</th>
            {showCost && <th className="wide-only">Cost</th>}
            {showCost && <th className="wide-only">Profit</th>}
            <th><span className="sr-only">Add</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.sku} onClick={() => onAdd(item)}>
              <td>
                <span className="pick-item">
                  {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <span className="thumb" aria-hidden="true">{item.name.slice(0, 1).toUpperCase()}</span>}
                  <span>
                    <strong>{item.name}</strong>
                    <small className="muted">{[item.sku, item.category, item.condition].filter(Boolean).join(', ')}</small>
                  </span>
                </span>
              </td>
              <td>{item.stock}</td>
              <td><strong className="price">{amount(item.price)}</strong></td>
              {showCost && <td className="wide-only">{item.isConsigned ? 'Consigned' : amount(item.costPrice)}</td>}
              {showCost && <td className="wide-only">{item.isConsigned ? '' : amount(item.price - item.costPrice)}</td>}
              <td><button type="button" aria-label={`Add ${item.name}`}>+</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
