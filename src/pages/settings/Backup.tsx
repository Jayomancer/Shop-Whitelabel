import { useCallback } from 'react';
import { showDate } from '../../core/dates';
import { customerRows, salesRows } from '../../core/exports';
import { customerStats } from '../../core/finance';
import { itemRows } from '../../core/item-import';
import { groupInvoices, today } from '../../core/sales';
import { toXlsx } from '../../core/xlsx';
import { listItems, listSales } from '../../data/api';
import { loadAutomations, markBackup } from '../../data/automations';
import { listCustomers, listExpenses } from '../../data/finance';
import { downloadFile } from '../../ui/download';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';

/** One Excel file with the shop's main lists. */
export function Backup() {
  const load = useCallback(async () => (await loadAutomations()).backup, []);
  const { data: last, reload } = useLoad(load);
  const action = useAction();

  async function download() {
    const ok = await action.run(async () => {
      const [items, sales, customers, expenses] = await Promise.all([listItems(), listSales(), listCustomers(), listExpenses()]);
      const invoices = groupInvoices(sales);
      const file = toXlsx([
        { name: 'Inventory', rows: itemRows(items) },
        { name: 'Sales', rows: salesRows(invoices, true) },
        { name: 'Customers', rows: customerRows(customers, customerStats(invoices)) },
        { name: 'Expenses', rows: [['Date', 'Category', 'Description', 'Amount'], ...expenses.map((e) => [e.date, e.category, e.description, Number(e.amount) || 0])] },
      ]);
      downloadFile(`Shop backup ${today()}.xlsx`, new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      await markBackup();
    }, 'Backup downloaded. Keep it somewhere safe.');
    if (ok) await reload();
  }

  return (
    <section className="card">
      <h2>Backup</h2>
      <p className="muted">Downloads your inventory, sales, customers and expenses as one Excel file. Photos and shop settings are not included. Home reminds you once a week.</p>
      <div className="row">
        <button className="primary" disabled={action.busy} onClick={() => void download()}>{action.busy ? 'Preparing…' : 'Download backup'}</button>
        <small className="muted">{last ? `Last one: ${showDate(last)}` : 'No backup yet'}</small>
      </div>
      <Status message={action.message} />
    </section>
  );
}
