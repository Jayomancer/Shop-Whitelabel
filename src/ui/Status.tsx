/** Loading, load problems and the result of the last save. */
export function Status({ message, error, loading, onRetry }: { message?: { text: string; bad: boolean } | null; error?: string; loading?: boolean; onRetry?: () => unknown }) {
  return (
    <>
      {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      {error && <p className="error" role="alert">{error} {onRetry && <button onClick={() => void onRetry()}>Try again</button>}</p>}
      {loading && !error && <p className="muted">Loading…</p>}
    </>
  );
}

export function Stat({ label, value, note, bad }: { label: string; value: string; note?: string; bad?: boolean }) {
  return (
    <div className="card stat">
      <span className="muted">{label}</span>
      <strong className={bad ? 'error' : 'price'}>{value}</strong>
      {note && <small className="muted">{note}</small>}
    </div>
  );
}
