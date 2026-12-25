import { useEffect, useRef, useState } from 'react';
import { parseDay, showDate } from '../core/dates';

/** A date box that always reads mm/dd/yyyy, with a calendar button. Values in and out are yyyy-mm-dd. */
export function DateInput({ value, defaultValue = '', onChange, name, required, min, max, 'aria-label': label }: {
  value?: string;
  defaultValue?: string;
  onChange?: (day: string) => void;
  name?: string;
  required?: boolean;
  min?: string;
  max?: string;
  'aria-label'?: string;
}) {
  const [own, setOwn] = useState(defaultValue);
  const day = value ?? own;
  const [text, setText] = useState(() => showDate(day));
  const [seen, setSeen] = useState(day);
  const box = useRef<HTMLInputElement>(null);
  const calendar = useRef<HTMLInputElement>(null);
  if (seen !== day) {
    setSeen(day);
    if (parseDay(text) !== day) setText(showDate(day));
  }

  const problemWith = (typed: string) => {
    if (!typed.trim()) return '';
    const next = parseDay(typed);
    if (!next) return 'Enter the date as mm/dd/yyyy.';
    if (min && next < min) return `Pick ${showDate(min)} or later.`;
    if (max && next > max) return `Pick ${showDate(max)} or earlier.`;
    return '';
  };
  const problem = problemWith(text);
  useEffect(() => {
    box.current?.setCustomValidity(problem);
  }, [problem]);

  const keep = (next: string) => {
    setOwn(next);
    onChange?.(next);
  };

  return (
    <span className="date-input">
      <input
        ref={box}
        className="date-text"
        inputMode="numeric"
        placeholder="mm/dd/yyyy"
        maxLength={10}
        autoComplete="off"
        aria-label={label}
        aria-invalid={problem ? true : undefined}
        required={required}
        value={text}
        onChange={(e) => {
          const typed = e.target.value;
          setText(typed);
          if (!typed.trim()) keep('');
          else if (!problemWith(typed)) keep(parseDay(typed));
        }}
        // A box that may not be left empty goes back to the date it had.
        onBlur={() => !text.trim() && setText(showDate(day))}
      />
      <button
        type="button"
        className="date-open"
        aria-label={label ? `Open calendar, ${label}` : 'Open calendar'}
        title="Open calendar"
        onClick={() => {
          try {
            calendar.current?.showPicker();
          } catch {
            box.current?.focus();
          }
        }}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" /></svg>
      </button>
      <input
        ref={calendar}
        type="date"
        className="date-native"
        tabIndex={-1}
        aria-hidden="true"
        min={min}
        max={max}
        value={day}
        onChange={(e) => {
          setText(showDate(e.target.value));
          keep(e.target.value);
        }}
      />
      {name && <input type="hidden" name={name} value={day} />}
    </span>
  );
}
