/** The report as tables. The Excel file and the printed page are made from the same list. */
import { showDate } from '../../core/dates';
import type { consignorReport, SalesReport, stockReport, unpaidReport } from '../../core/reports';
import type { Sheet } from '../../core/xlsx';

export interface ReportSheet extends Sheet {
  /** Columns that hold money. */
  money: number[];
}

export interface ReportData {
  title: string;
  report: SalesReport;
  before: SalesReport | null;
  unpaid: ReturnType<typeof unpaidReport> | null;
  consignors: ReturnType<typeof consignorReport> | null;
  stock: ReturnType<typeof stockReport> | null;
}

const monthRows = (r: SalesReport): (string | number)[][] => r.buckets.map((b) => [r.monthly ? b.key : showDate(b.key), b.orders, b.revenue, b.cost, b.profit]);

export function reportSheets({ title, report, before, unpaid, consignors, stock }: ReportData): ReportSheet[] {
  const line = (label: string, key: 'revenue' | 'cost' | 'gross' | 'expenses' | 'net') => [label, report[key], ...(before ? [before[key]] : [])];
  const groups = (name: string, label: string, list: SalesReport['items']): ReportSheet => ({
    name,
    money: [2, 3, 4],
    rows: [[label, 'Units', 'Revenue', 'Cost', 'Profit'], ...list.map((g) => [g.name, g.units, g.revenue, g.cost, g.profit])],
  });
  const sheets: ReportSheet[] = [
    {
      name: 'Summary',
      money: [1, 2],
      rows: [
        [title, 'This period', ...(before ? ['Period before'] : [])],
        line('Revenue', 'revenue'),
        line('Cost of items sold', 'cost'),
        line('Gross profit', 'gross'),
        line('Expenses', 'expenses'),
        line('Net profit', 'net'),
      ],
    },
    {
      name: 'Counts',
      money: [],
      rows: [['Count', 'Value'], ['Orders', report.orders], ['Paid orders', report.paidOrders], ['Units sold', report.units], ['Net margin %', Math.round(report.margin * 10) / 10]],
    },
    { name: report.monthly ? 'By month' : 'By day', money: [2, 3, 4], rows: [[report.monthly ? 'Month' : 'Day', 'Orders', 'Revenue', 'Cost', 'Profit'], ...monthRows(report)] },
    groups('Items', 'Item', report.items),
    groups('Categories', 'Category', report.categories),
    { name: 'Customers', money: [2], rows: [['Customer', 'Orders', 'Revenue'], ...report.customers.map((g) => [g.name, g.orders, g.revenue])] },
    { name: 'Sale type', money: [2, 3], rows: [['Sale type', 'Orders', 'Revenue', 'Profit'], ...report.types.map((g) => [g.name, g.orders, g.revenue, g.profit])] },
    { name: 'Expenses', money: [1], rows: [['Expense category', 'Amount'], ...report.expenseCategories.map((e) => [e.name, e.total])] },
  ];
  if (unpaid) sheets.push({ name: 'Unpaid', money: [4], rows: [['Invoice', 'Customer', 'Date', 'Days old', 'Amount'], ...unpaid.list.map((v) => [v.invoiceNo, v.customer, showDate(v.day), v.age, v.total])] });
  if (consignors) sheets.push({ name: 'Consignors', money: [1, 2, 3, 4, 5], rows: [['Consignor', 'Paid sales', 'Owed', 'Remitted', 'Still owed', 'Not yet paid'], ...consignors.map((c) => [c.name, c.sales, c.owed, c.remitted, c.open, c.pending])] });
  if (stock) {
    sheets.push(
      { name: 'Stock value', money: [1], rows: [['Stock right now', 'Amount'], ['Your stock at cost', stock.cost], ['Your stock at selling price', stock.value], ['Consigned stock at selling price', stock.consigned]] },
      { name: 'Low stock', money: [], rows: [['Code', 'Item', 'Left'], ...stock.low.map((i) => [i.sku, i.name, i.stock])] },
      { name: 'Slow movers', money: [4], rows: [['Code', 'Item', 'In stock', 'Days without a sale', 'Money tied up'], ...stock.slow.map((i) => [i.sku, i.name, i.stock, i.days, i.tied])] },
    );
  }
  return sheets;
}
