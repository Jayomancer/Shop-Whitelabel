import { useState } from 'react';
import { rowTotal, type LiveRow } from '../../core/live';
import type { DiscountType } from '../../core/sales';
import { amount, currencySymbol } from '../../ui/money';
import { NamePicker } from '../../ui/NamePicker';

const value = (n: number) => (Number.isNaN(n) ? '' : n);

/** One claimed item: its live price, discount, second miner and live code. */
export function ClaimLine({ row, batchCode, photo, cost, names, count, onChange, onRemove }: {
  row: LiveRow;
  /** Names offered for the second miner. */
  names: string[];
  count: (name: string) => string;
  /** The code typed for the whole batch; a line only shows its own when it differs. */
  batchCode: string;
  photo?: string;
  /** What the shop pays and earns on it; left out when the viewer may not see costs. */
  cost?: { cost: number; profit: number };
  onChange: (patch: Partial<LiveRow>) => void;
  onRemove: () => void;
}) {
  const [more, setMore] = useState(false);
  const note = [!row.sku && 'Not from stock', row.liveCode !== batchCode && row.liveCode && `Code ${row.liveCode}`, row.secondMiner && `2nd miner ${row.secondMiner}`].filter(Boolean).join(', ');
  const discount = (discountType: DiscountType) => onChange({ discountType, discountValue: 0 });

  return (
    <li className="cart-item">
      {photo ? <img src={photo} alt="" /> : <span className="thumb" aria-hidden="true">{row.itemName.charAt(0).toUpperCase()}</span>}
      <div className="ci-main">
        <div className="ci-top">
          <strong>{row.itemName}</strong>
          <span className="price">{amount(rowTotal(row))}</span>
          <button type="button" className="ci-remove" onClick={onRemove} aria-label={`Remove ${row.itemName}`} title="Remove">×</button>
        </div>
        <div className="ci-controls">
          <label className="claim-price">{currencySymbol}<input type="number" min="0" step="0.01" required aria-label={`Price of ${row.itemName}`} value={value(row.price)} onChange={(e) => onChange({ price: e.target.valueAsNumber })} /></label>
          {row.discountType === 'none' ? (
            <button type="button" className="ci-discount" onClick={() => discount('fixed')}>+ Discount</button>
          ) : (
            <span className="ci-off">
              <span className="segmented" role="group" aria-label="Discount type">
                <button type="button" aria-label="Amount off" aria-pressed={row.discountType === 'fixed'} onClick={() => discount('fixed')}>{currencySymbol}</button>
                <button type="button" aria-label="Percent off" aria-pressed={row.discountType === 'percent'} onClick={() => discount('percent')}>%</button>
              </span>
              <input type="number" min="0" step="0.01" autoFocus aria-label={`Discount on ${row.itemName}`} placeholder="0" max={row.discountType === 'percent' ? 100 : undefined} value={row.discountValue === 0 ? '' : value(row.discountValue)} onChange={(e) => onChange({ discountValue: e.target.value === '' ? 0 : e.target.valueAsNumber })} />
              <button type="button" className="ci-remove" aria-label={`No discount on ${row.itemName}`} title="No discount" onClick={() => discount('none')}>×</button>
            </span>
          )}
          <button type="button" className="ci-discount" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Done' : row.secondMiner ? 'Edit 2nd miner' : '+ 2nd miner'}</button>
        </div>
        {more ? (
          <div className="claim-more">
            <NamePicker label="2nd miner" hideLabel autoFocus options={names} note={count} value={row.secondMiner} onChange={(secondMiner) => onChange({ secondMiner })} />
            <input maxLength={40} aria-label={`Live code for ${row.itemName}`} placeholder="Live code" value={row.liveCode} onChange={(e) => onChange({ liveCode: e.target.value })} />
          </div>
        ) : (
          note && <small className="muted">{note}</small>
        )}
        {cost && (
          <div className="ci-cost">
            <small className="muted">Cost {amount(cost.cost)}</small>
            <small className={cost.profit < 0 ? 'gain loss' : 'gain'}>Profit {amount(cost.profit)}</small>
          </div>
        )}
      </div>
    </li>
  );
}
