import { describe, expect, it } from 'vitest';
import { customerStats, lineCost, moneySummary, monthReport, previousMonth, transferNote, transferText, type Consignment, type Movement } from './finance';
import { groupInvoices, type SaleRow } from './sales';

const none: Consignment = { settlements: [], items: [], defaults: {} };
const row = (extra: Partial<SaleRow>): SaleRow => ({
  id: 1, invoiceNo: 'INV-1', date: '2026-11-10T12:00:00.000Z', customerName: 'Ana', sku: 'A', itemName: 'Robot', quantity: 1,
  totalCost: 60, totalPrice: 100, status: 'Paid', discountType: 'none', discountVal: 0, comments: '', isConsigned: false, consignorPercent: null, ...extra,
});

describe('consignment cost', () => {
  it('uses the item cost for own stock', () => expect(lineCost(row({}), none)).toBe(60));
  it('uses the share saved on the sale', () => expect(lineCost(row({ isConsigned: true, consignorPercent: 80 }), none)).toBe(80));
  it('owes the fixed capital when no share was agreed', () => expect(lineCost(row({ isConsigned: true }), none)).toBe(60));
  it('falls back to the item, then the consignor, then 70', () => {
    const sold = row({ isConsigned: true, totalCost: 0 });
    expect(lineCost(sold, { ...none, items: [{ sku: 'A', consignPercent: 50, supplierName: 'Jo' }] })).toBe(50);
    expect(lineCost(sold, { ...none, items: [{ sku: 'A', consignPercent: null, supplierName: 'Jo' }], defaults: { Jo: 65 } })).toBe(65);
    expect(lineCost(sold, none)).toBe(70);
  });
  it('prefers an agreed settlement and never exceeds the price', () => {
    const sold = row({ isConsigned: true, consignorPercent: 80 });
    expect(lineCost(sold, { ...none, settlements: [{ saleId: '1', type: 'amount', value: 500 }] })).toBe(100);
    expect(lineCost(sold, { ...none, settlements: [{ saleId: '1', type: 'percentage', value: 25 }] })).toBe(25);
  });
});

describe('monthly report', () => {
  const invoices = groupInvoices([
    row({}),
    row({ id: 2, invoiceNo: 'INV-2', status: 'Reserved', totalPrice: 40 }),
    row({ id: 3, invoiceNo: 'INV-3', status: 'Voided', totalPrice: 999 }),
    row({ id: 4, invoiceNo: 'INV-4', date: '2026-10-10T12:00:00.000Z' }),
  ]);
  const expense = { id: 1, date: '2026-11-02T12:00:00.000Z', category: '', description: '', amount: 15, paymentMethod: 'Cash', autoApply: false };
  it('counts only paid sales as revenue', () => {
    const r = monthReport(invoices, [expense], '2026-11', none);
    expect([r.orders, r.paidOrders, r.revenue, r.cost, r.gross, r.expenses, r.net]).toEqual([2, 1, 100, 60, 40, 15, 25]);
    expect(r.margin).toBe(25);
    expect(r.days).toHaveLength(1);
    expect(r.topCustomers[0]).toEqual({ name: 'Ana', count: 1, revenue: 100 });
  });
  it('steps back over a new year', () => expect(previousMonth('2027-01')).toBe('2026-12'));
  it('ignores voided invoices for customers', () => {
    expect(customerStats(invoices).get('ana')).toMatchObject({ orders: 3, paid: 200, unpaid: 40 });
  });
});

describe('money tracker', () => {
  const move = (type: 'in' | 'out', account: string, amount: number, transferId: string | null = null): Movement =>
    ({ id: `${account}${amount}${type}`, date: '2026-11-01', type, account, category: '', description: '', amount, transferId });
  it('keeps transfers out of income and protects savings', () => {
    const s = moneySummary(
      [move('in', 'Cash', 1000), move('out', 'Cash', 100), move('out', 'Cash', 300, 't'), move('in', 'Bank', 300, 't')],
      [{ id: 'f', name: 'Savings', account: null, monthlyTarget: 0 }],
      [{ id: 'c', fundId: 'f', date: '2026-11-05', amount: 200, description: '' }],
      ['Cash', 'Bank'], 'Bank', '2026-11',
    );
    expect([s.total, s.protected, s.spendable, s.moneyIn, s.moneyOut]).toEqual([900, 200, 700, 1000, 100]);
    expect(s.accounts).toEqual([{ name: 'Cash', balance: 600, protected: 0 }, { name: 'Bank', balance: 300, protected: 200 }]);
    expect(s.savings[0]!.thisMonth).toBe(200);
  });
  it('keeps the note of a transfer', () => expect(transferNote(transferText('To', 'Bank', 'rent — June'))).toBe('rent — June'));
});
