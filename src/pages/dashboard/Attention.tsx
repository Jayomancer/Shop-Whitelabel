import { useState } from 'react';
import { Link } from 'react-router-dom';
import { isSnoozed, snooze, type Attention as Reminder, type SnoozeChoice, type Snoozes } from '../../core/dashboard';
import { readDevice, writeDevice } from '../../ui/device';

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
    <section className="card">
      <h2>Needs attention</h2>
      {!shown.length && <p className="success">✓ Everything looks good for now.</p>}
      <ul>
        {shown.map((a) => (
          <li key={a.key} className={a.urgent ? 'task urgent' : 'task'}>
            <div>
              <strong>{a.title}</strong>
              <small className="muted">{a.detail}</small>
            </div>
            <Link className="button" to={a.link}>{a.action}</Link>
            {isSnoozed(snoozes, a) ? (
              <button type="button" onClick={() => wake(a)}>Show again</button>
            ) : (
              <select aria-label={`Snooze: ${a.title}`} value="" onChange={(e) => save(snooze(snoozes, a, e.target.value as SnoozeChoice))}>
                <option value="" disabled>Snooze</option>
                <option value="tomorrow">Until tomorrow</option>
                <option value="week">For 1 week</option>
                <option value="worse">Until it gets worse</option>
              </select>
            )}
          </li>
        ))}
      </ul>
      {hidden.length > 0 && (
        <button type="button" onClick={() => setShowHidden(!showHidden)}>
          {hidden.length} snoozed. {showHidden ? 'Hide them' : 'Show them'}
        </button>
      )}
    </section>
  );
}
