import { useState } from 'react';
import { move, readCodes } from '../core/page';
import type { Product } from '../core/store';
import { SearchBox } from '../ui/SearchBox';

/** Choose which products a section shows, in order. */
export function SkuPicker({ label, value, products, onChange }: { label: string; value: unknown; products: Product[]; onChange: (value: string) => void }) {
  const [query, setQuery] = useState('');
  const chosen = readCodes(value);
  const save = (codes: string[]) => onChange(codes.join(','));
  const wanted = query.trim().toLowerCase();
  const found = products.filter((p) => !chosen.includes(p.sku) && `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(wanted));
  return (
    <fieldset className="stack">
      <legend>{label}</legend>
      {!chosen.length && <p className="muted">Nothing chosen yet.</p>}
      {chosen.map((sku, i) => {
        const product = products.find((p) => p.sku === sku);
        const name = product?.name ?? `${sku} (not in the store)`;
        return (
          <div className="row" key={sku}>
            <span>{name}</span>
            <span className="actions">
              <button type="button" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => save(move(chosen, i, -1))}>↑</button>
              <button type="button" aria-label={`Move ${name} down`} disabled={i === chosen.length - 1} onClick={() => save(move(chosen, i, 1))}>↓</button>
              <button type="button" onClick={() => save(chosen.filter((c) => c !== sku))}>Remove</button>
            </span>
          </div>
        );
      })}
      <SearchBox label="Find a product" value={query} onChange={setQuery} />
      <ul className="stack picker">
        {found.slice(0, 30).map((p) => (
          <li className="row" key={p.sku}>
            <span className="row">{p.photos[0] && <img className="thumb" src={p.photos[0]} alt="" loading="lazy" />}<span>{p.name}</span></span>
            <button type="button" aria-label={`Add ${p.name}`} onClick={() => save([...chosen, p.sku])}>Add</button>
          </li>
        ))}
      </ul>
      {!found.length && <p className="muted">No other products match.</p>}
      {found.length > 30 && <p className="muted">Showing 30. Type to narrow the list.</p>}
    </fieldset>
  );
}
