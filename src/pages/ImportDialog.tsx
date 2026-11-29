import { useState } from 'react';
import { errorText } from '../core/format';
import { itemRows, planImport, readImport, readImportRows, type ImportMode, type ImportRow } from '../core/item-import';
import { readXlsx } from '../core/xlsx-read';
import type { Item } from '../core/items';
import { createItems, listItems, patchItems } from '../data/api';
import { useApp } from '../ui/app-context';
import { Dialog } from '../ui/Dialog';
import { downloadCsv } from '../ui/download';

const EXAMPLE = (category: string): Item => ({ sku: 'ITEM-001', name: 'Example item', category, costPrice: 100, price: 150, stock: 2, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [] });

interface Props {
  onClose: () => void;
  onDone: (message: string) => void;
  onFailed: () => void;
}

export function ImportDialog({ onClose, onDone, onFailed }: Props) {
  const { usualCategory } = useApp();
  const [file, setFile] = useState<{ rows: ImportRow[]; items: Item[] } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [mode, setMode] = useState<ImportMode>('skip');
  const [busy, setBusy] = useState(false);
  const plan = file ? planImport(file.rows, file.items, mode, usualCategory) : null;
  const changes = plan ? plan.add.length + plan.update.length : 0;

  async function choose(chosen: File | undefined) {
    setFile(null);
    setErrors([]);
    if (!chosen) return;
    setBusy(true);
    try {
      const excel = /\.xlsx$/i.test(chosen.name);
      if (!excel && !/\.csv$/i.test(chosen.name)) throw new Error('Choose an Excel (.xlsx) or CSV file.');
      if (chosen.size > 2 * 1024 * 1024) throw new Error('The file is larger than 2 MB.');
      const read = excel ? readImportRows(await readXlsx(new Uint8Array(await chosen.arrayBuffer()))) : readImport(await chosen.text());
      if (read.errors.length) setErrors(read.errors);
      else setFile({ rows: read.rows, items: await listItems() });
    } catch (e) {
      setErrors([errorText(e)]);
    }
    setBusy(false);
  }

  async function save() {
    setBusy(true);
    setErrors([]);
    try {
      // Plan again on fresh stock, in case something changed since the file was chosen.
      const fresh = planImport(file!.rows, await listItems(), mode, usualCategory);
      if (fresh.problem) throw new Error(fresh.problem);
      await createItems(fresh.add);
      let updated = 0;
      for (const { item, values } of fresh.update) {
        try {
          await patchItems([item.sku], values);
        } catch (e) {
          throw new Error(`${fresh.add.length} added and ${updated} updated, then it stopped at ${item.sku}: ${errorText(e)}`);
        }
        updated++;
      }
      onDone(`Import finished: ${fresh.add.length} added, ${updated} updated, ${fresh.skipped} skipped.`);
    } catch (e) {
      setErrors([errorText(e)]);
      onFailed();
      setBusy(false);
    }
  }

  return (
    <Dialog title="Import items" onClose={onClose}>
      <div className="stack">
        <p>Add or update many items from an Excel or CSV file. Only the first sheet is read. The columns <strong>sku</strong> and <strong>name</strong> are needed. Empty cells on existing items are left as they are. Pictures are added by editing each item.</p>
        <button onClick={() => downloadCsv('import-template', itemRows([EXAMPLE(usualCategory)]))}>Download an example file</button>
        <label>Excel or CSV file<input type="file" accept=".xlsx,.csv,text/csv" disabled={busy} onChange={(e) => void choose(e.target.files?.[0])} /></label>
        <label>
          When an item code already exists
          <select value={mode} disabled={busy} onChange={(e) => setMode(e.target.value as ImportMode)}>
            <option value="skip">Skip it</option>
            <option value="update">Update it from the file</option>
            <option value="error">Stop and tell me</option>
          </select>
        </label>
        {errors.length > 0 && (
          <div className="error" role="alert">
            {errors.slice(0, 8).map((e) => <p key={e}>{e}</p>)}
            {errors.length > 8 && <p>And {errors.length - 8} more.</p>}
          </div>
        )}
        {file && plan && (
          <>
            <p><strong>{plan.add.length}</strong> to add, <strong>{plan.update.length}</strong> to update, <strong>{plan.skipped}</strong> to skip.</p>
            {plan.problem && <p className="error">{plan.problem}</p>}
            <div className="scroll">
              <table>
                <thead><tr><th>Code</th><th>Name</th><th>Price</th><th>Stock</th></tr></thead>
                <tbody>
                  {file.rows.slice(0, 25).map((r) => (
                    <tr key={r.sku}><td>{r.sku}</td><td>{r.values.name}</td><td>{r.values.price ?? ''}</td><td>{r.values.stock ?? ''}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            {file.rows.length > 25 && <p className="muted">Showing the first 25 of {file.rows.length}.</p>}
          </>
        )}
        <button className="primary" disabled={busy || !changes || !!plan?.problem} onClick={() => void save()}>{busy ? 'Please wait…' : `Import ${changes || ''} ${changes === 1 ? 'item' : 'items'}`}</button>
      </div>
    </Dialog>
  );
}
