import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** A dashboard section: small colored label, heading and an optional link on the right. */
export function Panel({ label, title, to, link, className = '', children }: { label: string; title: string; to?: string; link?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`dash-panel ${className}`}>
      <div className="dash-head">
        <div>
          <p className="dash-eyebrow">{label}</p>
          <h2>{title}</h2>
        </div>
        {to && <Link to={to}>{link} →</Link>}
      </div>
      {children}
    </section>
  );
}

/** A share of a whole, drawn as a bar. */
export function Meter({ label, text, value }: { label: string; text: string; value: number }) {
  return (
    <div className="dash-meter">
      <div>
        <span>{label}</span>
        <strong>{text}</strong>
      </div>
      <progress max={100} value={Math.max(0, Math.min(100, value))} aria-label={`${label}: ${text}`} />
    </div>
  );
}
