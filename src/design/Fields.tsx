import { useState } from 'react';
import { errorText } from '../core/format';
import { list, move, moveTo, newSection, text, type Field, type Json, type SectionType } from '../core/page';
import type { Product } from '../core/store';
import { SkuPicker } from './SkuPicker';
import { uploadPhoto } from '../data/api';

interface FieldProps {
  field: Field;
  value: unknown;
  categories: string[];
  products?: Product[];
  onChange: (value: unknown) => void;
}

function Upload({ label, onUrl }: { label: string; onUrl: (url: string) => void }) {
  const [state, setState] = useState('');
  async function pick(file: File | undefined) {
    if (!file) return;
    setState('Uploading…');
    try {
      onUrl(await uploadPhoto(file, 'page'));
      setState('');
    } catch (e) {
      setState(errorText(e));
    }
  }
  return (
    <label>
      {label}
      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      {state && <span role="status">{state}</span>}
    </label>
  );
}

export function FieldEditor({ field, value, categories, products = [], onChange }: FieldProps) {
  const { label, kind, max, min } = field;
  const string = typeof value === 'string' ? value : '';

  if (kind === 'skus') return <SkuPicker label={label} value={value} products={products} onChange={onChange} />;
  if (kind === 'image') {
    return (
      <div className="stack">
        <Upload label={label} onUrl={onChange} />
        {string && <div className="row"><img className="thumb" src={string} alt="" /><button type="button" onClick={() => onChange('')}>Remove picture</button></div>}
      </div>
    );
  }
  if (kind === 'images') {
    const images = Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
    return (
      <div className="stack">
        {images.length < (max ?? 6) && <Upload label={label} onUrl={(url) => onChange([...images, url])} />}
        {images.map((url) => (
          <div className="row" key={url}><img className="thumb" src={url} alt="" /><button type="button" onClick={() => onChange(images.filter((u) => u !== url))}>Remove picture</button></div>
        ))}
      </div>
    );
  }
  if (kind === 'items') {
    const items = list(value);
    return (
      <fieldset className="stack">
        <legend>{label}</legend>
        {items.map((item, i) => (
          <div className="stack entry" key={i}>
            {field.of!.map((f) => (
              <FieldEditor key={f.key} field={f} value={item[f.key]} categories={categories} onChange={(v) => onChange(items.map((x, n) => (n === i ? { ...x, [f.key]: v } : x)))} />
            ))}
            <button type="button" onClick={() => onChange(items.filter((_, n) => n !== i))}>Remove</button>
          </div>
        ))}
        {items.length < (max ?? 6) && <button type="button" onClick={() => onChange([...items, field.of!.some((f) => f.key === 'stars') ? { stars: 5 } : {}])}>Add</button>}
      </fieldset>
    );
  }
  if (kind === 'category' || kind === 'choice') {
    const choices: [string, string][] = kind === 'choice' ? field.choices! : [['', 'Choose a category'], ...[...new Set([...categories, string])].filter(Boolean).map((c): [string, string] => [c, c])];
    return (
      <label>
        {label}
        <select value={string} onChange={(e) => onChange(e.target.value)}>
          {choices.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </select>
      </label>
    );
  }
  if (kind === 'datetime') {
    // Saved as "YYYY-MM-DD HH:MM", the form the current app reads.
    return <label>{label}<input type="datetime-local" value={string.replace(' ', 'T')} onChange={(e) => onChange(e.target.value.replace('T', ' ').slice(0, 16))} /></label>;
  }
  if (kind === 'long') {
    return <label>{label}<textarea rows={4} maxLength={max} value={string} onChange={(e) => onChange(e.target.value)} /></label>;
  }
  if (kind === 'number') {
    return (
      <label>
        {label}
        <input type="number" min={min} max={max} value={typeof value === 'number' ? value : ''} onChange={(e) => onChange(e.target.value === '' ? '' : e.target.valueAsNumber)} />
      </label>
    );
  }
  return <label>{label}<input type={kind === 'link' ? 'url' : 'text'} placeholder={kind === 'link' ? 'https://' : undefined} maxLength={max} value={string} onChange={(e) => onChange(e.target.value)} /></label>;
}

/** Add, edit, hide, reorder and remove page sections. */
export function Sections({ types, sections, categories, products, onChange }: { types: Record<string, SectionType>; sections: Json[]; categories: string[]; products: Product[]; onChange: (sections: Json[]) => void }) {
  const [open, setOpen] = useState('');
  const [dragged, setDragged] = useState<number | null>(null);
  const set = (i: number, patch: Json) => onChange(sections.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  return (
    <div className="stack">
      {sections.map((s, i) => {
        const type = types[String(s.type)];
        const id = text(s.id, String(i));
        const name = text(s.title) || text(s.headline) || type?.label || String(s.type);
        return (
          <div
            className={dragged === i ? 'entry stack dragged' : 'entry stack'}
            key={id}
            onDragOver={(e) => dragged !== null && e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (dragged !== null) onChange(moveTo(sections, dragged, i)); setDragged(null); }}
          >
            {/* Only this top line can be dragged, so text in the fields below can still be selected. */}
            <div
              className="row drag"
              draggable
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setDragged(i); }}
              onDragEnd={() => setDragged(null)}
            >
              <span>
                <strong>{name}</strong> <small className="muted">{type?.label}{s.enabled === false ? ', hidden' : ''}</small>
              </span>
              <span className="row">
                <button type="button" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => onChange(move(sections, i, -1))}>↑</button>
                <button type="button" aria-label={`Move ${name} down`} disabled={i === sections.length - 1} onClick={() => onChange(move(sections, i, 1))}>↓</button>
                <button type="button" onClick={() => set(i, { enabled: s.enabled === false })}>{s.enabled === false ? 'Show' : 'Hide'}</button>
                <button type="button" disabled={sections.length >= 16} onClick={() => onChange([...sections.slice(0, i + 1), { ...structuredClone(s), id: `s${Date.now().toString(36)}` }, ...sections.slice(i + 1)])}>Copy</button>
                <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? '' : id)}>{open === id ? 'Done' : 'Edit'}</button>
              </span>
            </div>
            {open === id && type && (
              <>
                {type.fields.map((field) => (
                  <FieldEditor key={field.key} field={field} value={s[field.key]} categories={categories} products={products} onChange={(v) => set(i, { [field.key]: v })} />
                ))}
                <button type="button" className="danger" onClick={() => window.confirm(`Remove the section "${name}"?`) && onChange(sections.filter((_, n) => n !== i))}>Remove section</button>
              </>
            )}
          </div>
        );
      })}
      {sections.length < 16 && (
        <label>
          Add a section
          <select
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const section = newSection(types, e.target.value, `s${Date.now().toString(36)}`);
              onChange([...sections, section]);
              setOpen(String(section.id));
            }}
          >
            <option value="">Choose a type</option>
            {Object.entries(types).map(([key, t]) => <option key={key} value={key}>{t.label}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
