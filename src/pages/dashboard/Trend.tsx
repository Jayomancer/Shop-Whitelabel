import { useState } from 'react';
import shop from '@shop';
import { salesTrend } from '../../core/dashboard';
import { today } from '../../core/sales';
import type { Invoice } from '../../core/sales';
import { readDevice, writeDevice } from '../../ui/device';
import { amount } from '../../ui/money';

const label = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(shop.locale, { month: 'short', day: 'numeric' });

export function Trend({ invoices }: { invoices: Invoice[] }) {
  const [days, setDays] = useState<number>(() => (readDevice<number>('trendDays', 7) === 30 ? 30 : 7));
  const [picked, setPicked] = useState('');
  const trend = salesTrend(invoices, days, today());
  const top = trend.best?.total || 1;
  const chosen = trend.bars.find((b) => b.day === picked);
  const change = trend.change === null ? (trend.isNew ? 'New sales' : 'No sales to compare') : `${trend.change >= 0 ? 'Up' : 'Down'} ${Math.abs(trend.change)}% from the ${days} days before`;

  return (
    <section className="card">
      <div className="row">
        <h2>Sales trend</h2>
        <select
          aria-label="Days shown"
          value={days}
          onChange={(e) => {
            const next = Number(e.target.value);
            setDays(next);
            writeDevice('trendDays', next);
          }}
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>
      <div>
        <strong className="price">{amount(trend.total)}</strong>
        <p className="muted">{change}. Paid sales only.</p>
      </div>
      <div className="bars" role="group" aria-label="Paid sales per day">
        {trend.bars.map((b) => (
          <button
            type="button"
            key={b.day}
            title={`${label(b.day)}: ${amount(b.total)}`}
            aria-label={`${label(b.day)}: ${amount(b.total)}`}
            onClick={() => setPicked(b.day)}
            onMouseEnter={() => setPicked(b.day)}
            onFocus={() => setPicked(b.day)}
          >
            <span style={{ height: `${(b.total / top) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="row muted">
        <small>{label(trend.bars[0]!.day)}</small>
        <small aria-live="polite">{chosen ? `${label(chosen.day)}: ${amount(chosen.total)}` : 'Tap a bar to see its day'}</small>
        <small>Today</small>
      </div>
      <dl>
        <dt>Best day</dt><dd>{trend.best ? `${label(trend.best.day)}, ${amount(trend.best.total)}` : 'None yet'}</dd>
        <dt>Daily average</dt><dd>{amount(trend.average)}</dd>
      </dl>
    </section>
  );
}
