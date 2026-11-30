import { describe, expect, it } from 'vitest';
import { byCategory, customerOverview, dialNumber, profitCards, sortCustomers } from './expenses-view';
import { customerStats, moneySummary, type Consignment, type Expense, type Movement } from './finance';
import { accountUse, CASH, categoriesFor, moveAccount, nameProblem, readMoneyConfig, usualSavings } from './money-config';
import { groupInvoices, type SaleRow } from './sales';

const row = (patch: Partial<SaleRow>) =>
  ({ id: 1, invoiceNo: 'A', date: '2026-11-02', customerName: 'Ana', sku: 's', itemName: 'Item', quantity: 1, totalPrice: 100, totalCost: 40, status: 'Paid', isConsigned: false, ...patch }) as SaleRow;
const none: Consignment = { settlements: [], items: [], defaults: {} };
const expense = (id: number, category: string, amount: number, date = '2026-11-03'): Expense => ({ id, date, category, description: '', amount, paymentMethod: 'Cash', autoApply: false });

describe('expense cards', () => {
  const invoices = groupInvoices([
    row({}),
    row({ id: 2, invoiceNo: 'B', totalPrice: 200, isConsigned: true, consignorPercent: 70, consignSplitType: 'percentage' }),
    row({ id: 3, invoiceNo: 'C', status: 'Pending', totalPrice: 50 }),
    row({ id: 4, invoiceNo: 'D', status: 'Voided', totalPrice: 999 }),
    row({ id: 5, invoiceNo: 'E', date: '2026-10-02', totalPrice: 10, totalCost: 1 }),
  ]);
  const expenses = [expense(1, 'Rent', 30), expense(2, 'Rent', 5, '2026-10-01')];

  it('adds up one month and leaves voided sales out', () => {
    expect(profitCards(invoices, expenses, '2026-11', none)).toEqual({
      revenue: 300, pending: 50, cost: 180, expenses: 30, gross: 120, net: 90,
      consigned: { sales: 200, pending: 0, owed: 140, cut: 60 },
    });
  });
  it('covers all time when no month is chosen', () => {
    expect(profitCards(invoices, expenses, '', none)).toMatchObject({ revenue: 310, expenses: 35 });
  });
  it('ranks categories', () => {
    expect(byCategory([expense(1, 'A', 1), expense(2, 'B', 5), expense(3, 'A', 2)])).toEqual([{ name: 'B', total: 5 }, { name: 'A', total: 3 }]);
  });
});

describe('customer cards', () => {
  it('counts repeat buyers, balances and the top customer', () => {
    const stats = customerStats(groupInvoices([row({}), row({ id: 2, invoiceNo: 'B', status: 'Pending', totalPrice: 50 })]));
    const person = (name: string) => ({ name, phone: '', email: '', address: '', notes: '' });
    expect(customerOverview([person('ana '), person('Ben')], stats)).toEqual({
      counts: { all: 2, unpaid: 1, repeat: 1, none: 1 }, owed: 50, paid: 100, top: { name: 'ana ', paid: 100 },
    });
  });
  it('sorts by a column, reverses it and keeps ties in name order', () => {
    const stats = customerStats(groupInvoices([row({ customerName: 'Cara' }), row({ id: 2, invoiceNo: 'B', customerName: 'Ben', date: '2026-11-09', totalPrice: 20 })]));
    const people = ['Dan', 'Ben', 'Ana', 'Cara'].map((name) => ({ name, phone: '', email: '', address: '', notes: '' }));
    const names = (...args: [Parameters<typeof sortCustomers>[2], boolean?]) => sortCustomers(people, stats, ...args).map((c) => c.name);
    expect(names('name')).toEqual(['Ana', 'Ben', 'Cara', 'Dan']);
    expect(names('name', true)).toEqual(['Dan', 'Cara', 'Ben', 'Ana']);
    expect(names('paid')).toEqual(['Cara', 'Ben', 'Ana', 'Dan']);
    expect(names('paid', true)).toEqual(['Ana', 'Dan', 'Ben', 'Cara']);
    expect(names('last')).toEqual(['Ben', 'Cara', 'Ana', 'Dan']);
  });
  it('only dials real numbers', () => {
    expect(dialNumber('+63 917-123 4567')).toBe('+639171234567');
    expect(dialNumber('none')).toBe('');
  });
});

describe('money settings', () => {
  it('reads what the previous app saved and keeps cash', () => {
    expect(readMoneyConfig({ accounts: ['Maya'], cats: ['Allowance'] }, ['X'])).toEqual({ accounts: [CASH, 'Maya'], cats: ['Allowance'] });
    expect(readMoneyConfig(null, [CASH, 'GCash']).accounts).toEqual([CASH, 'GCash']);
  });
  it('offers the usual categories until changed', () => {
    const { cats } = readMoneyConfig(null, [CASH]);
    expect(categoriesFor('in', cats)).toEqual(['Product Sales', 'Opening Balance', 'Personal Money Added', 'Other Income', 'Other']);
    expect(categoriesFor('out', ['Allowance', 'Other'])).toEqual(['Other', 'Allowance']);
  });
  it('checks names, order and use', () => {
    expect(nameProblem('gcash', ['GCash'])).toMatch('already');
    expect(nameProblem('Transfer', [])).toMatch('used by the app');
    expect(nameProblem(' Maya ', [])).toBe('');
    expect(moveAccount([CASH, 'A', 'B'], 2, -1)).toEqual([CASH, 'B', 'A']);
    expect(moveAccount([CASH, 'A'], 1, -1)).toEqual([CASH, 'A']);
    expect(usualSavings([CASH, 'Maya'], 'Bank')).toBe('Maya');
    const movements = [{ account: 'A', amount: 1, type: 'in' } as Movement];
    const funds = [{ id: 'f', name: 'S', account: null, monthlyTarget: 0 }];
    const { savings } = moneySummary(movements, funds, [], [CASH, 'A', 'B'], 'B', '2026-11');
    expect(accountUse('A', movements, savings)).toBe(1);
    // An empty fund that only points at the usual account does not block removing it.
    expect(accountUse('B', movements, savings)).toBe(0);
  });
});
