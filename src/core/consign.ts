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

/** One consignor's statement to send to them: every sale, then the totals. */
export function statementRows(rows: ConsignRow[]): (string | number)[][] {
  const [head, ...lines] = reportCsv(rows);
  const sum = consignSummary(rows);
  const line = (label: string, owed: number, share: number | '' = '') => ['', '', '', '', '', label, '', '', owed, share, ''];
  return [
    head!,
    ...lines.map((cells) => [showDate(String(cells[0])), ...cells.slice(1)]),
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
