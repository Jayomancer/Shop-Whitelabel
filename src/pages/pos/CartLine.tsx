import { lineProfit } from '../../core/cart';
import { priceLine, type DiscountType, type Line } from '../../core/sales';
import { amount, currencySymbol } from '../../ui/money';

/** One item in the sales cart: quantity buttons, discount, and what the shop earns on it. */
export function CartLine({ line, photo, stock, showCost, onChange, onRemove }: {
  line: Line;
  photo?: string;
  /** How many can be sold; unknown while items are loading. */
  stock?: number;
  showCost: boolean;
  onChange: (line: Line) => void;
  onRemove: () => void;
}) {
  const quantity = line.quantity || 0;
  const value = (n: number) => (Number.isNaN(n) ? '' : n);
  const priced = priceLine({ ...line, quantity });
  const earned = showCost ? lineProfit(line) : null;
  const discount = (discountType: DiscountType) => onChange({ ...line, discountType, discountValue: 0 });

  return (
    <li className="cart-item">
      {photo ? <img src={photo} alt="" /> : <span className="thumb" aria-hidden="true">{line.name.charAt(0)}</span>}
      <div className="ci-main">
        <div className="ci-top">
          <strong>{line.name}</strong>
          <span className="price">{amount(priced.total)}</span>
          <button type="button" className="ci-remove" onClick={onRemove} aria-label={`Remove ${line.name}`} title="Remove">×</button>
        </div>
        <div className="ci-controls">
          <span className="stepper">
            <button type="button" aria-label={`One less ${line.name}`} disabled={quantity <= 1} onClick={() => onChange({ ...line, quantity: quantity - 1 })}>−</button>
            <input type="number" min="1" step="1" required aria-label={`Quantity of ${line.name}`} value={value(line.quantity)} onChange={(e) => onChange({ ...line, quantity: e.target.valueAsNumber })} />
            <button type="button" aria-label={`One more ${line.name}`} disabled={stock !== undefined && quantity >= stock} onClick={() => onChange({ ...line, quantity: quantity + 1 })}>+</button>
          </span>
          <small className="muted">× {amount(line.unitPrice)}</small>
          {line.discountType === 'none' ? (
            <button type="button" className="ci-discount" onClick={() => discount('fixed')}>+ Discount</button>
          ) : (
            <span className="ci-off">
              <span className="segmented" role="group" aria-label="Discount type">
                <button type="button" aria-label="Amount off" aria-pressed={line.discountType === 'fixed'} onClick={() => discount('fixed')}>{currencySymbol}</button>
                <button type="button" aria-label="Percent off" aria-pressed={line.discountType === 'percent'} onClick={() => discount('percent')}>%</button>
              </span>
              <input type="number" min="0" step="0.01" autoFocus aria-label={`Discount on ${line.name}`} placeholder="0" max={line.discountType === 'percent' ? 100 : undefined} value={line.discountValue === 0 ? '' : value(line.discountValue)} onChange={(e) => onChange({ ...line, discountValue: e.target.value === '' ? 0 : e.target.valueAsNumber })} />
              <button type="button" className="ci-remove" aria-label={`No discount on ${line.name}`} title="No discount" onClick={() => discount('none')}>×</button>
            </span>
          )}
        </div>
        {earned && (
          <div className="ci-cost">
            <small className="muted">{line.isConsigned ? `Consignor gets ${amount(earned.cost)}` : `Cost ${amount(line.unitCost)} × ${quantity} = ${amount(earned.cost)}`}</small>
            <small className={earned.profit < 0 ? 'gain loss' : 'gain'}>Profit {amount(earned.profit)}</small>
          </div>
        )}
      </div>
    </li>
  );
}
