import { useState } from 'react';
import { ALWAYS, EMPTY_MENU, fullOrder, HEADING, isHeading, moveEntry, type MenuLayout } from '../core/menu';
import { saveMenu } from '../data/menu';
import { Dialog } from './Dialog';
import { Status } from './Status';
import { useAction } from './use-action';

interface Props {
  pages: { path: string; label: string }[];
  layout: MenuLayout;
  onSaved: (layout: MenuLayout) => void;
  onClose: () => void;
}

export function ArrangeMenu({ pages, layout, onSaved, onClose }: Props) {
  const paths = pages.map((p) => p.path);
  const [order, setOrder] = useState(() => fullOrder(paths, layout));
  const [hidden, setHidden] = useState(layout.hidden);
  const { busy, message, run } = useAction();

  async function save(next: MenuLayout) {
    if (!(await run(() => saveMenu(next), 'Menu saved.'))) return;
    onSaved(next);
    onClose();
  }
  /** Screens that are switched off right now keep their place and their hidden setting. */
  const done = () => save({ order: [...order, ...layout.order.filter((e) => !isHeading(e) && !paths.includes(e))], hidden });
  const rename = (index: number, name: string) => setOrder(order.map((e, i) => (i === index ? HEADING + name.slice(0, 24) : e)));
  const addHeading = () => {
    let name = 'New heading';
    for (let n = 2; order.includes(HEADING + name); n++) name = `New heading ${n}`;
    setOrder([...order, HEADING + name]);
  };

  return (
    <Dialog title="Arrange menu" onClose={onClose}>
      <div className="stack">
        <p className="muted">Move screens up or down, hide the ones you do not use, or group them under headings. This applies to everyone in the shop.</p>
        <ul className="stack">
          {order.map((entry, i) => (
            // Headings are keyed by place, so typing a new name keeps the cursor.
            <li className="entry row" key={isHeading(entry) ? `heading-${i}` : entry}>
              {isHeading(entry) ? (
                <input aria-label="Heading name" value={entry.slice(1)} onChange={(e) => rename(i, e.target.value)} />
              ) : (
                <span className={hidden.includes(entry) ? 'muted' : ''}>{pages.find((p) => p.path === entry)?.label}{hidden.includes(entry) && ' (hidden)'}</span>
              )}
              <span className="actions">
                <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => setOrder(moveEntry(order, i, -1))}>↑</button>
                <button type="button" aria-label="Move down" disabled={i === order.length - 1} onClick={() => setOrder(moveEntry(order, i, 1))}>↓</button>
                {isHeading(entry) ? (
                  <button type="button" onClick={() => setOrder(order.filter((_, at) => at !== i))}>Remove</button>
                ) : (
                  <button type="button" disabled={ALWAYS.includes(entry)} onClick={() => setHidden(hidden.includes(entry) ? hidden.filter((h) => h !== entry) : [...hidden, entry])}>
                    {hidden.includes(entry) ? 'Show' : 'Hide'}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={addHeading}>Add heading</button>
        <Status message={message?.bad ? message : null} />
        <div className="actions">
          <button type="button" disabled={busy} onClick={() => window.confirm('Put the menu back to the usual order?') && void save(EMPTY_MENU)}>Reset</button>
          <button type="button" className="primary" disabled={busy} onClick={() => void done()}>Save menu</button>
        </div>
      </div>
    </Dialog>
  );
}
