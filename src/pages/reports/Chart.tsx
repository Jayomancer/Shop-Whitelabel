import { useState } from 'react';
import type { SalesReport } from '../../core/reports';
import { amount } from '../../ui/money';

/** Revenue and profit side by side, on one money scale. The table below holds the same numbers. */
export function Chart({ buckets, label }: { buckets: SalesReport['buckets']; label: (key: string) => string }) {
  const [picked, setPicked] = useState('');
  const top = Math.max(1, ...buckets.flatMap((b) => [b.revenue, Math.abs(b.profit)]));
  const chosen = buckets.find((b) => b.key === picked);
  const say = (b: SalesReport['buckets'][number]) => `${label(b.key)}: revenue ${amount(b.revenue)}, profit ${amount(b.profit)}`;
  const height = (value: number) => `${(Math.max(0, value) / top) * 100}%`;
  return (
    <>
      <div className="legend">
        <span><i className="revenue" />Revenue</span>
        <span><i className="profit" />Profit</span>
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
      <div className="row muted">
        <small>{label(buckets[0]!.key)}</small>
        <small aria-live="polite">{chosen ? say(chosen) : 'Tap a bar for its numbers'}</small>
        <small>{label(buckets.at(-1)!.key)}</small>
      </div>
      {buckets.some((b) => b.profit < 0) && <p className="muted">Losses have no bar. See the table.</p>}
    </>
  );
}
