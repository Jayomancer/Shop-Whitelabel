import { useState } from 'react';
import { CONDITIONS } from '../../core/items';

const OTHER = 'Other';

/** A drop-down of conditions. "Other" opens a box for the shop's own wording. */
export function ConditionField({ value, onChange }: { value: string; onChange: (condition: string) => void }) {
  const listed = CONDITIONS.find((c) => c.toLowerCase() === value.trim().toLowerCase());
  // Stays on "Other" while its box is being typed in, even if the words match the list.
  const [other, setOther] = useState(false);
  const custom = other ? value !== '' : value !== '' && !listed;
  const showBox = custom || (other && value === '');
  return (
    <>
      <label>
        Condition
        <select
          value={showBox ? OTHER : (listed ?? '')}
          onChange={(e) => {
            const own = e.target.value === OTHER;
            setOther(own);
            onChange(own ? '' : e.target.value);
          }}
        >
          <option value="">Not set</option>
          {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          <option value={OTHER}>Other…</option>
        </select>
      </label>
      {showBox && (
        <label>
          Describe the condition
          <input maxLength={60} placeholder="e.g. Missing accessory" value={value} onChange={(e) => { setOther(true); onChange(e.target.value); }} />
        </label>
      )}
    </>
  );
}
