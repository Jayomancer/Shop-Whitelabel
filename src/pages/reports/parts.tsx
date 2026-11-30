import type { ReactNode } from 'react';
import { amount } from '../../ui/money';

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="row">
        <h2>{title}</h2>
        {note && <strong>{note}</strong>}
      </div>
      {children}
    </section>
  );
}

export const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '');

/** A short ranked list with a bar showing each amount against the biggest. */
export function Ranking({ rows, empty, numbered }: { rows: { name: string; note?: string; value: number }[]; empty: string; numbered?: boolean }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  const most = Math.max(1, ...rows.map((r) => r.value));
  const List = numbered ? 'ol' : 'ul';
  return (
    <List className={numbered ? 'ranking numbered' : 'ranking'}>
      {rows.map((r) => (
        <li key={r.name}>
          <span className="r-name">{r.name}{r.note && <small className="muted"> {r.note}</small>}</span>
          <strong>{amount(r.value)}</strong>
          <progress max={most} value={r.value} aria-hidden="true" />
        </li>
      ))}
    </List>
  );
}
