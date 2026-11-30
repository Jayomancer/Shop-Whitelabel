import { useCallback } from 'react';
import { isOpen, type Invoice } from '../../core/sales';
import { loadReceiptInfo } from '../../data/settings';
import { Dialog } from '../../ui/Dialog';
import { InvoiceFiles } from '../../ui/InvoiceFiles';
import { Receipt } from '../../ui/Receipt';
import { useLoad } from '../../ui/use-load';

/** The invoice on screen, ready to print, download or change. */
export function InvoiceView({ invoice, onClose, onPrint, onEdit }: { invoice: Invoice; onClose: () => void; onPrint: () => void; onEdit?: () => void }) {
  const load = useCallback(() => loadReceiptInfo(invoice.customerName), [invoice.customerName]);
  const { data: info } = useLoad(load);
  return (
    <Dialog title="Invoice" onClose={onClose}>
      <div className="stack">
        <div className="actions">
          <button type="button" className="primary" onClick={onPrint}>Print</button>
          {onEdit && isOpen(invoice.status) && <button type="button" onClick={onEdit}>Edit invoice</button>}
        </div>
        <InvoiceFiles invoice={invoice} />
        <div className="receipt-paper"><Receipt invoice={invoice} info={info} /></div>
      </div>
    </Dialog>
  );
}
