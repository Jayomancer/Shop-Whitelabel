import { useState } from 'react';
import { errorText } from '../core/format';
import type { Invoice } from '../core/sales';
import { loadReceiptInfo } from '../data/settings';
import { useApp } from './app-context';
import { saveInvoiceFile } from './invoice-file';

/** Download buttons for a saved invoice. */
export function InvoiceFiles({ invoice }: { invoice: Invoice }) {
  const { flags } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!flags.invoicefiles) return null;

  async function save(kind: 'jpg' | 'pdf') {
    setBusy(true);
    setError('');
    try {
      await saveInvoiceFile(invoice, await loadReceiptInfo(invoice.customerName), kind);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }

  return (
    <div className="actions">
      <button type="button" disabled={busy} onClick={() => void save('jpg')}>Download image</button>
      <button type="button" disabled={busy} onClick={() => void save('pdf')}>Download PDF</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
