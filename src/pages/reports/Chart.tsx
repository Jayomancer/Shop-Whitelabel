import { useState } from 'react';
import shop from '@shop';
import { niceTop, type SalesReport } from '../../core/reports';
import { amount } from '../../ui/money';

const short = new Intl.NumberFormat(shop.locale, { style: 'currency', currency: shop.currency, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 1 });

/** Revenue and profit side by side, on one money scale. The table below holds the same numbers. */
export function Chart({ buckets, label }: { buckets: SalesReport['buckets']; label: (key: string) => string }) {
  const [picked, setPicked] = useState('');
  const top = niceTop(Math.max(0, ...buckets.flatMap((b) => [b.revenue, b.profit])));
  const chosen = buckets.find((b) => b.key === picked);
  const say = (b: SalesReport['buckets'][number]) => `${label(b.key)}: revenue ${amount(b.revenue)}, profit ${amount(b.profit)}, ${b.orders} ${b.orders === 1 ? 'order' : 'orders'}`;
  const height = (value: number) => `${(Math.max(0, value) / top) * 100}%`;
  return (
    <>
      <div className="legend">
        <span><i className="revenue" />Revenue</span>
        <span><i className="profit" />Profit</span>
      </div>
      <div className="rchart">
        <div className="rchart-scale" aria-hidden="true">
          <span>{short.format(top)}</span>
          <span>{short.format(top / 2)}</span>
          <span>{short.format(0)}</span>
        </div>
        <div className="chart-scroll">
          <div className="bars pairs" role="group" aria-label="Revenue and profit">
            {buckets.map((b) => (
              <button type="button" key={b.key} title={say(b)} aria-label={say(b)} onClick={() => setPicked(b.key)} onMouseEnter={() => setPicked(b.key)} onFocus={() => setPicked(b.key)}>
                <span className="revenue" style={{ height: height(b.revenue) }} />
                <span className="profit" style={{ height: height(b.profit) }} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="row muted rchart-foot">
        <small>{label(buckets[0]!.key)}</small>
        <small aria-live="polite">{chosen ? say(chosen) : 'Tap a bar for its numbers'}</small>
        <small>{label(buckets.at(-1)!.key)}</small>
      </div>
      {buckets.some((b) => b.profit < 0) && <p className="muted">Losses have no bar. See the table.</p>}
    </>
  );
}
