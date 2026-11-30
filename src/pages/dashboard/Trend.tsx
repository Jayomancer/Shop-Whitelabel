import { useState } from 'react';
import { niceMax, salesTrend, shortMoney } from '../../core/dashboard';
import { showDate } from '../../core/dates';
import { today, type Invoice } from '../../core/sales';
import { readDevice, writeDevice } from '../../ui/device';
import { amount, currencySymbol } from '../../ui/money';

const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' });
const full = (day: string) => `${weekday(day)}, ${showDate(day)}`;

export function Trend({ invoices }: { invoices: Invoice[] }) {
  const [days, setDays] = useState<number>(() => (readDevice<number>('trendDays', 7) === 30 ? 30 : 7));
  const [picked, setPicked] = useState('');
  const trend = salesTrend(invoices, days, today());
  const top = niceMax(trend.best?.total ?? 0);
  const chosen = trend.bars.find((b) => b.day === picked);
  const up = trend.change !== null && trend.change > 0;
  const down = trend.change !== null && trend.change < 0;
  const delta = trend.change === null ? (trend.isNew ? 'New' : '—') : `${up ? '▲ ' : down ? '▼ ' : ''}${Math.abs(trend.change)}%`;
  // Seven days name every bar; thirty days name every fifth one, ending on today.
  const tick = (day: string, i: number) => (days === 7 ? weekday(day) : (days - 1 - i) % 5 === 0 ? showDate(day).slice(0, 5) : '');

  return (
    <div className="trend">
      <div className="trend-head">
        <div>
          <span className="muted">Sales trend, last {days} days</span>
          <p>
            <strong>{amount(trend.total)}</strong>
            <span className={`trend-delta${up ? ' up' : down ? ' down' : ''}`} title={`Compared with the ${days} days before`}>{delta}</span>
          </p>
        </div>
        <div className="trend-tabs" role="group" aria-label="Days shown">
          {[7, 30].map((n) => (
            <button type="button" key={n} aria-pressed={days === n} onClick={() => { setDays(n); setPicked(''); writeDevice('trendDays', n); }}>{n}D</button>
          ))}
        </div>
      </div>
      <div className={days === 7 ? 'trend-chart' : 'trend-chart many'}>
        <div className="trend-scale" aria-hidden="true">
          {[top, top / 2, 0].map((n) => <span key={n}>{shortMoney(n, currencySymbol)}</span>)}
        </div>
        <div className="trend-bars" role="group" aria-label="Paid sales per day" onMouseLeave={() => setPicked('')}>
          {trend.bars.map((b, i) => (
            <button
              type="button"
              key={b.day}
              title={`${full(b.day)}: ${amount(b.total)}`}
              aria-label={`${full(b.day)}: ${amount(b.total)}`}
              className={i === days - 1 ? 'now' : undefined}
              onClick={() => setPicked(b.day)}
              onMouseEnter={() => setPicked(b.day)}
              onFocus={() => setPicked(b.day)}
            >
              <span style={{ height: `${(b.total / top) * 100}%` }} />
              <small aria-hidden="true">{tick(b.day, i)}</small>
            </button>
          ))}
        </div>
      </div>
      <p className="trend-picked" aria-live="polite">{chosen ? `${full(chosen.day)}: ${amount(chosen.total)}` : 'Tap a bar to see its day.'}</p>
      <div className="trend-foot">
        <span>Best day: <strong>{trend.best ? `${full(trend.best.day)}, ${amount(trend.best.total)}` : 'None yet'}</strong></span>
        <span>Daily average: <strong>{amount(trend.average)}</strong></span>
        <span>Paid sales only</span>
      </div>
    </div>
  );
}
