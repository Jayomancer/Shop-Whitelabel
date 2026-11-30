/** Who is owed what for consigned goods. Uses the same cost rule as the reports. */
import { showDate } from './dates';
import { dayKey, isPaid, lineCost, type Consignment } from './finance';
import { money, type SaleRow } from './sales';

export const NO_SUPPLIER = '(No supplier set)';
export type TermType = 'percentage' | 'amount';

export interface ConsignRow {
  sale: SaleRow;
  consignor: string;
  price: number;
  type: TermType;
  /** The percent, or the amount owed. */
  value: number;
  owed: number;
  shopShare: number;
  /** True when terms were saved for this sale. */
  saved: boolean;
  paid: boolean;
  remitted: boolean;
}

/** What is owed for a sale price under the given terms. Never more than the price. */
export function owedFor(price: number, type: TermType, value: number): number {
  const v = Math.max(0, value || 0);
  return type === 'amount' ? Math.min(price, v) : money((price * Math.min(100, v)) / 100);
}

export function consignRows(sales: SaleRow[], consignment: Consignment): ConsignRow[] {
  return sales
    .filter((s) => s.isConsigned && s.sku && s.status !== 'Voided')
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .map((sale) => {
      const price = Number(sale.totalPrice) || 0;
      const saved = consignment.settlements.find((s) => s.saleId === String(sale.id));
      const owed = lineCost(sale, consignment);
      const percent = Number(sale.consignorPercent);
      const byPercent = sale.consignSplitType === 'percentage' || (sale.consignSplitType !== 'amount' && percent > 0);
      return {
        sale,
        consignor: consignment.items.find((i) => i.sku === sale.sku)?.supplierName.trim() || NO_SUPPLIER,
        price,
        type: saved?.type ?? (byPercent ? 'percentage' : 'amount'),
        value: saved ? Number(saved.value) : byPercent ? percent || 0 : owed,
        owed,
        shopShare: money(price - owed),
        saved: !!saved,
        paid: isPaid(sale.status),
        remitted: saved?.status ? saved.status === 'remitted' : !!sale.consignRemitted,
      };
    });
}

const total = (rows: ConsignRow[], pick: (r: ConsignRow) => number = (r) => r.owed) => money(rows.reduce((sum, r) => sum + pick(r), 0));

export function consignSummary(rows: ConsignRow[]) {
  return {
    toRemit: total(rows.filter((r) => r.paid && !r.remitted)),
    remitted: total(rows.filter((r) => r.paid && r.remitted)),
    pending: total(rows.filter((r) => !r.paid)),
    owed: total(rows),
    shopShare: total(rows, (r) => r.shopShare),
    paidOwed: total(rows.filter((r) => r.paid)),
  };
}

/** Sales of one consignor between two days (blank means no limit). */
export const inReport = (rows: ConsignRow[], consignor: string, from: string, to: string) =>
  rows.filter((r) => {
    const day = dayKey(r.sale.date);
    return (!consignor || r.consignor === consignor) && (!from || day >= from) && (!to || day <= to);
  });

export const CONSIGN_VIEWS = { due: 'To remit', waiting: 'Waiting for payment', remitted: 'Remitted', all: 'All' } as const;
export type ConsignView = keyof typeof CONSIGN_VIEWS;

/** Due: the buyer paid and the consignor has not been paid. Waiting: the buyer has not paid. */
export const inView = (view: ConsignView, r: ConsignRow) =>
  view === 'all' || view === (!r.paid ? 'waiting' : r.remitted ? 'remitted' : 'due');

/** What each consignor is waiting for, the biggest amount to remit first. Settled consignors are left out. */
export function payees(rows: ConsignRow[]) {
  const names = [...new Set(rows.map((r) => r.consignor))];
  return names
    .map((name) => {
      const mine = rows.filter((r) => r.consignor === name);
      const sum = consignSummary(mine);
      return { name, due: sum.toRemit, dueCount: mine.filter((r) => inView('due', r)).length, waiting: sum.pending };
    })
    .filter((p) => p.due > 0 || p.waiting > 0)
    .sort((a, b) => b.due - a.due || b.waiting - a.waiting || a.name.localeCompare(b.name));
}

/**
 * A statement to send to a consignor: every sale, then the totals. A statement covering
 * several consignors also names the consignor on each line.
 */
export function statementRows(rows: ConsignRow[], named = false): (string | number)[][] {
  const [head, ...lines] = reportCsv(rows);
  const sum = consignSummary(rows);
  const withName = (cells: (string | number)[], name: string) => (named ? [cells[0]!, name, ...cells.slice(1)] : cells);
  const line = (label: string, owed: number, share: number | '' = '') => withName(['', '', '', '', '', label, '', '', owed, share, ''], '');
  return [
    withName(head!, 'Consignor'),
    ...lines.map((cells, i) => withName([showDate(String(cells[0])), ...cells.slice(1)], rows[i]!.consignor)),
    line('Total, all sales', sum.owed, sum.shopShare),
    line('Total, paid sales', sum.paidOwed),
    line('Still owed (paid, not yet remitted)', sum.toRemit),
  ];
}

export function reportCsv(rows: ConsignRow[]): (string | number)[][] {
  return [
    ['Date', 'Invoice', 'Item', 'SKU', 'Qty', 'Sale price', 'Status', 'Split', 'Owed', 'Commission', 'Remitted'],
    ...rows.map((r) => [
      dayKey(r.sale.date), r.sale.invoiceNo, r.sale.itemName, r.sale.sku, r.sale.quantity, r.price, r.sale.status,
      r.type === 'percentage' ? `${r.value}%` : 'Fixed', r.owed, r.shopShare, r.remitted ? 'Yes' : 'No',
    ]),
  ];
}
