import { priceLine, type DiscountType, type Line } from '../core/sales';
import { amount } from './money';

/** One cart or invoice line: quantity and discount, with the resulting total. */
export function LineEditor({ line, editPrice = false, total, onChange, onRemove }: {
  line: Line;
  editPrice?: boolean;
  /** Shown instead of the calculated total while a saved line is unchanged. */
  total?: number;
  onChange: (line: Line) => void;
  onRemove: () => void;
}) {
  const value = (n: number) => (Number.isNaN(n) ? '' : n);
  return (
    <li className="line">
      <div className="row">
        <strong>{line.name}</strong>
        <button type="button" onClick={onRemove} aria-label={`Remove ${line.name}`}>Remove</button>
      </div>
      <div className="fields">
        <label>Quantity<input type="number" min="1" step="1" required value={value(line.quantity)} onChange={(e) => onChange({ ...line, quantity: e.target.valueAsNumber })} /></label>
        {editPrice && <label>Price each<input type="number" min="0" step="0.01" required value={value(line.unitPrice)} onChange={(e) => onChange({ ...line, unitPrice: e.target.valueAsNumber })} /></label>}
        <label>
          Discount
          <select value={line.discountType} onChange={(e) => onChange({ ...line, discountType: e.target.value as DiscountType, discountValue: 0 })}>
            <option value="none">None</option>
            <option value="fixed">Amount</option>
            <option value="percent">Percent</option>
          </select>
        </label>
        {line.discountType !== 'none' && (
          <label>{line.discountType === 'fixed' ? 'Amount off' : 'Percent off'}<input type="number" min="0" step="0.01" max={line.discountType === 'percent' ? 100 : undefined} value={value(line.discountValue)} onChange={(e) => onChange({ ...line, discountValue: e.target.valueAsNumber })} /></label>
        )}
      </div>
      <span className="price">{amount(total ?? priceLine({ ...line, quantity: line.quantity || 0 }).total)}</span>
    </li>
  );
}
