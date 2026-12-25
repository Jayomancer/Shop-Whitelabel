import { useState } from 'react';
import { Link } from 'react-router-dom';
import { isSnoozed, snooze, type Attention as Reminder, type AttentionKey, type SnoozeChoice, type Snoozes } from '../../core/dashboard';
import { readDevice, writeDevice } from '../../ui/device';
import { Panel } from './Panel';

/** The icon and short name used on the small phone tiles. */
const TILES: Record<AttentionKey, [string, string]> = {
  pending: ['🛎️', 'Orders waiting'],
  ship: ['📦', 'To pack'],
  unpaid: ['💸', 'Unpaid'],
  low: ['⚠️', 'Low stock'],
  out: ['🚫', 'Sold out'],
  photos: ['📷', 'No photo'],
  footer: ['🏛️', 'To finish'],
  release: ['⏳', 'Expiring'],
  payout: ['🤝', 'To remit'],
  slow: ['🐢', 'Not selling'],
  post: ['📣', 'To post'],
  backup: ['💾', 'Backup'],
};

export function Attention({ list }: { list: Reminder[] }) {
  const [snoozes, setSnoozes] = useState(() => readDevice<Snoozes>('snoozes', {}));
  const [showHidden, setShowHidden] = useState(false);
  const hidden = list.filter((a) => isSnoozed(snoozes, a));
  const shown = showHidden ? list : list.filter((a) => !isSnoozed(snoozes, a));

  function save(next: Snoozes) {
    setSnoozes(next);
    writeDevice('snoozes', next);
  }
  const wake = (item: Reminder) => {
    const next = { ...snoozes };
    delete next[item.key];
    save(next);
  };

  return (
    <Panel label="Attention" title="Needs attention" className="dash-attention">
      {!shown.length && <p className="success">✓ Everything looks good for now.</p>}
      <ul className="attention-rows">
        {shown.map((a) => (
          <li key={a.key} className={`attention-row kind-${a.key}${a.urgent ? ' urgent' : ''}`}>
            <div>
              <strong>{a.title}</strong>
              <small>{a.detail}</small>
            </div>
            <div className="attention-do">
              <Link to={a.link}>{a.action} →</Link>
              {isSnoozed(snoozes, a) ? (
                <button type="button" onClick={() => wake(a)}>Show again</button>
              ) : (
                <select aria-label={`Snooze: ${a.title}`} title="Snooze" value="" onChange={(e) => save(snooze(snoozes, a, e.target.value as SnoozeChoice))}>
                  <option value="" disabled>⏰</option>
                  <option value="tomorrow">Tomorrow</option>
                  <option value="week">1 week</option>
                  <option value="worse">Until it gets worse</option>
                </select>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ul className="attention-tiles">
        {shown.map((a) => (
          <li key={a.key}>
            <Link to={a.link} className={a.urgent ? 'urgent' : undefined} aria-label={`${a.title}. ${a.action}`}>
              <span className={`attention-icon kind-${a.key}`} aria-hidden="true">{TILES[a.key][0]}</span>
              <strong>{a.n}</strong>
              <small>{TILES[a.key][1]}</small>
            </Link>
          </li>
        ))}
      </ul>
      {hidden.length > 0 && (
        <button type="button" onClick={() => setShowHidden(!showHidden)}>
          {hidden.length} snoozed. {showHidden ? 'Hide' : 'Show'}
        </button>
      )}
    </Panel>
  );
}
