import type { Hint } from '../core/hints';
import type { Item } from '../core/items';

function Line({ hint, onUse }: { hint: Hint; onUse: (values: Partial<Item>) => void }) {
  return (
    <li className={`row hint ${hint.level}`}>
      <span>{hint.text}</span>
      {hint.fix && <button type="button" onClick={() => onUse(hint.fix!.values)}>{hint.fix.label}</button>}
    </li>
  );
}

/** Problems show straight away; suggestions stay folded until asked for. */
export function Hints({ hints, onUse }: { hints: Hint[]; onUse: (values: Partial<Item>) => void }) {
  const urgent = hints.filter((h) => h.level !== 'info');
  const tips = hints.filter((h) => h.level === 'info');
  if (!hints.length) return null;
  return (
    <div className="stack" aria-live="polite">
      {urgent.length > 0 && <ul className="stack plain">{urgent.map((h) => <Line key={h.text} hint={h} onUse={onUse} />)}</ul>}
      {tips.length > 0 && (
        <details>
          <summary>💡 {tips.length} {tips.length === 1 ? 'tip' : 'tips'}</summary>
          <ul className="stack plain">{tips.map((h) => <Line key={h.text} hint={h} onUse={onUse} />)}</ul>
        </details>
      )}
    </div>
  );
}
