export function Stat({ icon, label, value, note }: { icon: string; label: string; value: string; note?: string }) {
  return (
    <div className="stat">
      <span className="stat-icon" aria-hidden="true">{icon}</span>
      <span className="eyebrow">{label}</span>
      <strong>{value}</strong>
      {note && <small className="muted">{note}</small>}
    </div>
  );
}
