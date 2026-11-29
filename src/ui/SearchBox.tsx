import { useRef } from 'react';

/** The search bar used across the app. Once something is typed, a × at the left end clears it. */
export function SearchBox({ label, placeholder, value, onChange, autoFocus }: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (text: string) => void;
  autoFocus?: boolean;
}) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <span className="search-box">
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          title="Clear search"
          onClick={() => {
            onChange('');
            box.current?.focus();
          }}
        >
          ×
        </button>
      )}
      <input ref={box} type="search" aria-label={label} placeholder={placeholder ?? label} autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}
