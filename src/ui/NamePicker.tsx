import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { matches } from '../core/format';

const MOST = 50;

/** A name box with a drop-down of saved names. A new name can simply be typed. */
export function NamePicker({ label, hideLabel, note, value, onChange, options, required, autoFocus, maxLength = 120 }: {
  label: string;
  /** The label then shows inside the empty box instead of above it. */
  hideLabel?: boolean;
  /** Extra text shown beside each name in the list. */
  note?: (name: string) => string;
  value: string;
  onChange: (name: string) => void;
  options: string[];
  required?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // Until something is typed, the list shows every name, even with one already filled in.
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLInputElement>(null);
  const search = typed ? value.trim() : '';
  const found = options.filter((name) => matches(search, name));
  const shown = found.slice(0, MOST);
  const isNew = search !== '' && !options.some((name) => name.toLowerCase() === search.toLowerCase());

  const show = () => {
    setOpen(true);
    setTyped(false);
    setActive(-1);
  };
  const choose = (name: string) => {
    onChange(name);
    setOpen(false);
  };
  function keys(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return show();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = Math.max(0, Math.min(shown.length - 1, active + step));
      setActive(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (open && e.key === 'Enter') {
      // Enter closes the list; it must not save the form by accident.
      e.preventDefault();
      choose(shown[active] ?? value);
    } else if (open && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div className="field">
      {!hideLabel && <label htmlFor={id}>{label}</label>}
      <div className="combo">
        <input
          ref={box}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
          // Stops the browser's own list of past entries from covering ours.
          autoComplete="off"
          aria-label={hideLabel ? label : undefined}
          placeholder={hideLabel ? `${label}: choose or type` : 'Choose or type a name'}
          required={required}
          autoFocus={autoFocus}
          maxLength={maxLength}
          value={value}
          onFocus={show}
          onClick={() => !open && show()}
          onBlur={() => setOpen(false)}
          onKeyDown={keys}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setTyped(true);
            setActive(-1);
          }}
        />
        <button
          type="button"
          className="combo-open"
          tabIndex={-1}
          aria-label={open ? 'Close the list' : 'Show saved names'}
          // Keeps the cursor in the box.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (open) setOpen(false);
            else {
              box.current?.focus();
              show();
            }
          }}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>
        </button>
        {open && (
          <div className="combo-panel" onMouseDown={(e) => e.preventDefault()}>
            <ul id={`${id}-list`} role="listbox" aria-label={`Saved names for ${label}`}>
              {shown.map((name, i) => (
                <li key={name} id={`${id}-${i}`} role="option" aria-selected={i === active} onClick={() => choose(name)}>
                  <span>{name}</span>
                  {note && <small className="muted">{note(name)}</small>}
                </li>
              ))}
            </ul>
            {isNew && <small className="muted">New name "{search}" is added when you save.</small>}
            {!shown.length && !isNew && <small className="muted">No saved names yet. Type one.</small>}
            {found.length > MOST && <small className="muted">Type to see more names.</small>}
          </div>
        )}
      </div>
    </div>
  );
}
