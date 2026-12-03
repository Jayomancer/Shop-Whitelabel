import { useState, type FormEvent } from 'react';
import { cleanName, consignorList, percentProblem, renameDefault, type Consignor } from '../../core/consignors';
import { loadConsignors, renameSupplier, saveConsignorDefaults } from '../../data/consign';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';

export function Consignors() {
  const { data, error, reload } = useLoad(loadConsignors);
  const { busy, message, run } = useAction();
  const [name, setName] = useState('');
  const [percent, setPercent] = useState('70');
  const [edit, setEdit] = useState<{ original: string; name: string; percent: string } | null>(null);
  const list = data ? consignorList(data.items, data.defaults) : [];

  async function act(action: () => Promise<void>, done: string) {
    const ok = await run(action, done);
    await reload();
    return ok;
  }
  /** Reads the newest saved splits first, so another device's change is kept. */
  async function change(update: (defaults: Record<string, number>) => Record<string, number>) {
    await saveConsignorDefaults(update((await loadConsignors()).defaults));
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const clean = cleanName(name);
    const value = Number(percent);
    const added = await act(async () => {
      if (!clean) throw new Error('Type the consignor name first.');
      if (percentProblem(value)) throw new Error(percentProblem(value));
      await change((d) => ({ ...d, [clean]: value }));
    }, `Added ${clean}. Use this name as the supplier on their items.`);
    if (added) setName('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const from = edit!.original;
    const to = cleanName(edit!.name);
    const value = edit!.percent === '' ? null : Number(edit!.percent);
    const skus = data!.items.filter((i) => i.supplierName.trim() === from).map((i) => i.sku);
    if (to && to !== from) {
      const merge = list.some((c) => c.name === to) ? ` "${to}" already exists, so they will be combined.` : '';
      if (!window.confirm(`Rename "${from}" to "${to}"? ${skus.length} ${skus.length === 1 ? 'item' : 'items'} will be updated.${merge}`)) return;
    }
    const saved = await act(async () => {
      if (!to) throw new Error('Type the consignor name first.');
      if (value !== null && percentProblem(value)) throw new Error(percentProblem(value));
      if (to !== from) await renameSupplier(skus, to);
      await change((d) => {
        const next = to === from ? { ...d } : renameDefault(d, from, to);
        if (value === null) delete next[to];
        else next[to] = value;
        return next;
      });
    }, 'Saved.');
    if (saved) setEdit(null);
  }

  async function remove(c: Consignor) {
    if (!window.confirm(`Remove "${c.name}" from the consignor list?`)) return;
    await act(() => change((d) => {
      const next = { ...d };
      delete next[c.name];
      return next;
    }), `Removed ${c.name}.`);
  }

  return (
    <section className="card stack">
      <h2>Consignors</h2>
      <p className="muted">People whose items you sell for a share. The split is the percent of each sale that goes to them.</p>
      <form className="filters" onSubmit={add}>
        <label>Name<input maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Their share (%)<input type="number" min={0} max={100} step="any" value={percent} onChange={(e) => setPercent(e.target.value)} /></label>
        <button className="primary" disabled={busy || !data}>Add consignor</button>
      </form>
      <Status message={message} error={error} loading={!data} onRetry={reload} />
      {data && !list.length && <p className="card sales-none muted">No consignors yet.</p>}
      <ul className="stack">
        {list.map((c) => (
          <li className="entry row" key={c.name}>
            {edit?.original === c.name ? (
              <form className="filters" onSubmit={save}>
                <label>Name<input autoFocus maxLength={80} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
                <label>Their share (%)<input type="number" min={0} max={100} step="any" value={edit.percent} onChange={(e) => setEdit({ ...edit, percent: e.target.value })} /></label>
                <button className="primary" disabled={busy}>Save</button>
                <button type="button" onClick={() => setEdit(null)}>Cancel</button>
              </form>
            ) : (
              <>
                <span><strong>{c.name}</strong> <small className="muted">{c.items} {c.items === 1 ? 'item' : 'items'}, {c.percent === null ? 'no share set' : `${c.percent}%`}</small></span>
                <span className="actions">
                  <button onClick={() => setEdit({ original: c.name, name: c.name, percent: c.percent === null ? '' : String(c.percent) })}>Edit</button>
                  {c.items === 0 && <button className="danger" disabled={busy} onClick={() => void remove(c)}>Remove</button>}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
