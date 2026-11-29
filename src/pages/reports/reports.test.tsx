import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { consignorReport, salesReport, stockReport, unpaidReport } from '../../core/reports';
import { groupInvoices, type SaleRow } from '../../core/sales';
import { toXlsx } from '../../core/xlsx';
import { Chart } from './Chart';
import { PrintReport } from './PrintReport';
import { reportSheets } from './sheets';
import { Table } from './Table';

const sales: SaleRow[] = [
  { id: 1, invoiceNo: 'INV-1', date: '2026-11-10T12:00:00.000Z', customerName: 'Ana', sku: 'A', itemName: 'Robot', quantity: 1, totalCost: 60, totalPrice: 100, status: 'Paid', discountType: 'none', discountVal: 0, comments: '', isConsigned: false, consignorPercent: null },
];
const range = { from: '2026-11-01', to: '2026-11-30' };
const none = { settlements: [], items: [], defaults: {} };
const report = salesReport(groupInvoices(sales), [], [], range, none);
const data = { title: 'November', report, before: report, unpaid: unpaidReport(groupInvoices(sales), '2026-11-29'), consignors: consignorReport(sales, none, range), stock: stockReport([], sales, '2026-11-29') };

describe('report screens', () => {
  it('makes one sheet for each part, with a different name', () => {
    const sheets = reportSheets(data);
    expect(new Set(sheets.map((s) => s.name)).size).toBe(sheets.length);
    expect(sheets).toHaveLength(13);
    expect(sheets.every((s) => s.rows.every((r) => r.length === s.rows[0]!.length))).toBe(true);
    expect(toXlsx(sheets).length).toBeGreaterThan(1000);
  });
  it('prints money with the shop currency and skips empty parts', () => {
    const html = renderToStaticMarkup(<PrintReport period="November" sheets={reportSheets(data)} />);
    expect(html).toContain('Robot');
    expect(html).toContain('100.00');
    expect(html).not.toContain('Slow movers');
  });
  it('draws the chart and a short table', () => {
    expect(renderToStaticMarkup(<Chart buckets={report.buckets} label={(k) => k} />)).toContain('height:100%');
    const rows = Array.from({ length: 12 }, (_, i) => ({ key: String(i), cells: [`row${i}`] }));
    const html = renderToStaticMarkup(<Table head={['Name']} rows={rows} empty="" />);
    expect(html).toContain('Show all 12');
    expect(html).not.toContain('row11<');
  });
});
