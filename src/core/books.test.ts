import { describe, expect, it } from 'vitest';
import { answered, bookChecks, bookRows, dailySummary, monthsBetween, needsNumber, period, previousMonth, readProfile, transactions, yearTotals } from './books';
import { groupInvoices } from './sales';

const sale = (id: number, no: string, date: string, total: number, status = 'Paid') =>
  ({ id, invoiceNo: no, date, customerName: '', sku: 's', itemName: 'Bag', quantity: 1, totalCost: 0, totalPrice: total, status, comments: '' }) as never;
const invoices = groupInvoices([sale(1, 'A', '2026-03-02', 600), sale(2, 'B', '2026-03-02', 300), sale(3, 'C', '2026-03-02', 250), sale(4, 'D', '2026-03-03', 999, 'Pending'), sale(5, 'E', '2026-07-01', 100)]);

describe('books', () => {
  const list = transactions(invoices, '2026-03-01', '2026-03-31');
  it('counts paid sales only', () => {
    expect(list.map((t) => t.ref)).toEqual(['A', 'B', 'C']);
    expect(list[0]!.customer).toBe('Walk-in');
  });
  it('applies the invoice rule of the tax setup', () => {
    expect([needsNumber(readProfile(null), 499), needsNumber(readProfile(null), 500), needsNumber(readProfile({ q: { regime: 'VAT-registered' } }), 1)]).toEqual([false, true, true]);
    expect(dailySummary(list, readProfile(null))[0]).toMatchObject({ gross: 1150, smallTotal: 550, needsCombined: true });
  });
  it('works out periods', () => {
    expect(period('quarter', '2026-05-09')).toEqual({ from: '2026-04-01', to: '2026-06-30', label: '2026 Q2' });
    expect(period('month', '2028-02-10').to).toBe('2028-02-29');
    expect(monthsBetween('2026-11-01', '2027-01-31')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(previousMonth('2026-01-15')).toBe('2025-12');
  });
  it('totals the year', () => {
    const t = yearTotals(invoices, '2026');
    expect(t.quarters.map((q) => q.gross)).toEqual([1150, 0, 100, 0]);
    expect(t.year).toEqual({ count: 4, gross: 1250 });
  });
  it('finds number problems', () => {
    const profile = readProfile({ seriesFrom: '001', seriesTo: '100', atpValid: '2026-01-01', extra: 'kept' });
    const texts = bookChecks(profile, { '2026-03': { A: '5', B: '8', C: '500' } }, list, '2026-03-10').map((c) => c.text).join(' ');
    expect(texts).toContain('ended on 2026-01-01');
    expect(texts).toContain('Outside your booklet range (001 to 100): 500');
    expect(texts).toContain('6, 7');
    expect(bookChecks(readProfile(null), { '2026-03': { A: '5', B: '5' } }, list, '2026-03-10')[0]!.text).toContain('more than one sale');
    expect(profile.extra).toBe('kept');
    expect(answered(profile)).toEqual({ done: 0, total: 9 });
  });
  it('puts the written numbers in the download', () => {
    expect(bookRows(readProfile(null), { '2026-03': { A: '7' } }, list, '2026-03')[4]).toEqual(['2026-03-02', '7', 'A', 'Walk-in', 'Bag', 600]);
  });
});
