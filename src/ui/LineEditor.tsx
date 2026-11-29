import { lineProfit } from '../core/cart';
import { priceLine, type DiscountType, type Line } from '../core/sales';
import { amount } from './money';

/** One cart or invoice line: quantity and discount, with the resulting total. */
export function LineEditor({ line, editPrice = false, showCost = false, total, onChange, onRemove }: {
  line: Line;
  editPrice?: boolean;
  /** Shows what the line costs the shop and the profit on it. */
  showCost?: boolean;
  /** Shown instead of the calculated total while a saved line is unchanged. */
  total?: number;
  onChange: (line: Line) => void;
  onRemove: () => void;
}) {
  const value = (n: number) => (Number.isNaN(n) ? '' : n);
  const earned = showCost ? lineProfit(line) : null;
  return (
    <li className="line">
      <div className="line-top">
        <strong>{line.name}</strong>
        <span className="price">{amount(total ?? priceLine({ ...line, quantity: line.quantity || 0 }).total)}</span>
        <button type="button" className="remove" onClick={onRemove} aria-label={`Remove ${line.name}`} title="Remove">×</button>
      </div>
      <div className="line-fields">
        <label>Qty<input type="number" min="1" step="1" required value={value(line.quantity)} onChange={(e) => onChange({ ...line, quantity: e.target.valueAsNumber })} /></label>
        {editPrice
          ? <label>Price<input type="number" min="0" step="0.01" required value={value(line.unitPrice)} onChange={(e) => onChange({ ...line, unitPrice: e.target.valueAsNumber })} /></label>
          : <small className="muted">× {amount(line.unitPrice)}</small>}
        <label>
          Discount
          <select value={line.discountType} onChange={(e) => onChange({ ...line, discountType: e.target.value as DiscountType, discountValue: 0 })}>
            <option value="none">None</option>
            <option value="fixed">Amount</option>
            <option value="percent">Percent</option>
          </select>
        </label>
        {line.discountType !== 'none' && (
          <input type="number" min="0" step="0.01" aria-label={line.discountType === 'fixed' ? 'Amount off' : 'Percent off'} max={line.discountType === 'percent' ? 100 : undefined} value={value(line.discountValue)} onChange={(e) => onChange({ ...line, discountValue: e.target.valueAsNumber })} />
        )}
      </div>
      {earned && (
        <small className="muted line-cost">
          {line.isConsigned ? `Consignor gets ${amount(earned.cost)}` : `Cost ${amount(line.unitCost)} × ${line.quantity || 0} = ${amount(earned.cost)}`}, <span className={earned.profit < 0 ? 'error' : undefined}>profit {amount(earned.profit)}</span>
        </small>
      )}
    </li>
  );
}
