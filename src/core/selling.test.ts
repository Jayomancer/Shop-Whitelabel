import { describe, expect, it } from 'vitest';
import { consignRows, consignSummary, inReport, inView, owedFor, payees, reportCsv, statementRows } from './consign';
import { toCsv } from './csv';
import type { Consignment } from './finance';
import type { Item } from './items';
import { addClaim, batchPayload, batchProblem, claimGroups, liveRow, liveSettings, newMiners, priceCustomer, sessionTotal, stillFree, usualPrices, usualTotal } from './live';
import { linkStats, readReferral, rewardState, rewardWarning, slowSkus, suggestCode, type Conversion } from './referrals';
import type { SaleRow } from './sales';
import { facebookLink, isRepeat, tradeProblem, waitingDays, type Trade } from './trade';

const none: Consignment = { settlements: [], items: [{ sku: 'A', consignPercent: null, supplierName: 'Jo' }], defaults: {} };
const sale = (extra: Partial<SaleRow>): SaleRow => ({
  id: 1, invoiceNo: 'INV-1', date: '2026-11-10T12:00:00.000Z', customerName: 'Ana', sku: 'A', itemName: 'Robot', quantity: 1,
  totalCost: 60, totalPrice: 100, status: 'Paid', discountType: 'none', discountVal: 0, comments: '', isConsigned: true, consignorPercent: 80, ...extra,
});

describe('consignment', () => {
  const rows = consignRows(
    [sale({}), sale({ id: 2, status: 'Reserved' }), sale({ id: 3, status: 'Voided' }), sale({ id: 4, consignorPercent: null, consignRemitted: true }), sale({ id: 5, isConsigned: false })],
    none,
  );
  it('lists consigned sales that were not voided', () => expect(rows.map((r) => r.sale.id).sort()).toEqual([1, 2, 4]));
  it('separates what is due, paid out and waiting', () => expect(consignSummary(rows)).toMatchObject({ toRemit: 80, remitted: 60, pending: 80 }));
  it('sorts each sale into one view', () => {
    expect((['due', 'waiting', 'remitted', 'all'] as const).map((v) => rows.filter((r) => inView(v, r)).map((r) => r.sale.id).sort())).toEqual([[1], [2], [4], [1, 2, 4]]);
  });
  it('lists who is waiting for money, biggest first, without settled consignors', () => {
    const [due, waiting] = [rows.find((r) => r.sale.id === 1)!, rows.find((r) => r.sale.id === 2)!];
    const settled = { ...rows.find((r) => r.sale.id === 4)!, consignor: 'Done' };
    expect(payees([{ ...waiting, consignor: 'Later' }, due, waiting, settled])).toEqual([
      { name: 'Jo', due: 80, dueCount: 1, waiting: 80 },
      { name: 'Later', due: 0, dueCount: 0, waiting: 80 },
    ]);
  });
  it('names the consignor on a report for several', () => {
    const all = statementRows(rows, true);
    expect(all[1]![1]).toBe('Jo');
    expect(all.every((r) => r.length === 12)).toBe(true);
  });
  it('shows a fixed capital as an amount', () => expect(rows.find((r) => r.sale.id === 4)).toMatchObject({ type: 'amount', value: 60, shopShare: 40, consignor: 'Jo' }));
  it('lets saved terms and status win', () => {
    const [row] = consignRows([sale({ consignRemitted: true })], { ...none, settlements: [{ saleId: '1', type: 'percentage', value: 50, status: 'pending' }] });
    expect(row).toMatchObject({ owed: 50, remitted: false, saved: true });
  });
  it('never owes more than the price', () => expect([owedFor(100, 'amount', 300), owedFor(100, 'percentage', 200)]).toEqual([100, 100]));
  it('filters a report by consignor and days', () => {
    expect(inReport(rows, 'Jo', '2026-11-10', '2026-11-10')).toHaveLength(3);
    expect(inReport(rows, 'Jo', '2026-11-11', '')).toHaveLength(0);
    expect(reportCsv(rows)).toHaveLength(4);
    const statement = statementRows(rows);
    expect(statement).toHaveLength(7);
    expect(statement[1]![0]).toMatch(/^\d\d\/\d\d\/\d{4}$/);
    expect(statement.every((r) => r.length === 11)).toBe(true);
    expect(statement.at(-1)![8]).toBe(consignSummary(rows).toRemit);
  });
  it('writes safe spreadsheet text', () => expect(toCsv([['=1+1', 'a,b', -5]])).toBe(`'=1+1,"a,b",-5`));
});

describe('live selling', () => {
  const item: Item = { sku: 'A', name: 'Robot', category: '', costPrice: 60, price: 100, stock: 1, isConsigned: true, supplierName: 'Jo', consignPercent: 70, description: '', condition: '', photos: [] };
  const row = { ...liveRow('L1'), customer: 'Ana', sku: 'A', itemName: 'Robot', price: 100, discountType: 'percent' as const, discountValue: 10 };
  it('ignores empty rows and builds the saved line', () => {
    expect(batchProblem([row, liveRow('L1')], [item])).toBe('');
    expect(batchPayload([row, liveRow('L1')], [item])).toEqual([expect.objectContaining({ customerName: 'Ana', liveCode: 'L1', totalPrice: 90, totalCost: 60, consignorPercent: 70 })]);
  });
  it('refuses more claims than stock, missing names and sold out items', () => {
    expect(batchProblem([row, row], [item])).toContain('only 1 in stock');
    expect(batchProblem([row, row], [{ ...item, stock: 2 }])).toBe('');
    expect(batchProblem([{ ...row, customer: '' }], [item])).toContain('customer');
    expect(batchProblem([row], [{ ...item, stock: 0 }])).toContain('out of stock');
  });
  it('adds claims only while pieces are left and groups them by customer', () => {
    const first = addClaim([liveRow()], item, { customer: ' Ana ', liveCode: 'L1' });
    expect(first.rows).toEqual([expect.objectContaining({ customer: 'Ana', sku: 'A', price: 100, liveCode: 'L1' })]);
    expect(addClaim(first.rows, item, { customer: 'Ben', liveCode: 'L1' }).problem).toContain('claimed');
    expect(stillFree([item], first.rows)[0]!.stock).toBe(0);
    const groups = claimGroups([row, { ...row, customer: 'Ben', price: 50, discountType: 'none' }, { ...row, price: NaN }]);
    expect(groups.map((g) => [g.customer, g.total, g.lines.map((l) => l.index)])).toEqual([['Ana', 90, [0, 2]], ['Ben', 50, [1]]]);
  });
  it('keeps one spelling for each customer', () => {
    expect(addClaim([row], { ...item, stock: 2 }, { customer: 'ana ', liveCode: '' }).rows[1]!.customer).toBe('Ana');
  });
  it('totals a live session from saved sales and the batch', () => {
    const saved = [{ liveCode: 'l1', totalPrice: 40, status: 'Reserved' }, { liveCode: 'L1', totalPrice: 99, status: 'Voided' }, { liveCode: 'L2', totalPrice: 7, status: 'Paid' }] as SaleRow[];
    expect(sessionTotal(saved, [row], 'L1')).toBe(130);
    expect(sessionTotal(saved, [row], ' ')).toBe(0);
  });
  it('only accepts Facebook links', () => {
    expect(liveSettings({ live: { on: true, url: 'https://www.facebook.com/x/videos/1' } }).url).not.toBe('');
    expect(liveSettings({ live: { on: true, url: 'https://evil.example/facebook.com/' } }).url).toBe('');
  });
});

describe('referrals', () => {
  const c = (id: number, orderId: string, rewardTotal: number): Conversion => ({ id, linkId: 'l', orderId, orderNo: orderId, sku: 'A', qty: 1, rewardEach: rewardTotal, rewardTotal, createdAt: '2026-11-01T00:00:00Z' });
  const orders = [
    { id: 'done', status: 'confirmed', fulfillment: 'delivered', refund: null },
    { id: 'open', status: 'pending', fulfillment: null, refund: 'none' },
    { id: 'gone', status: 'cancelled', fulfillment: null, refund: null },
  ];
  it('earns only on delivery', () => {
    expect(linkStats('l', [c(1, 'done', 100), c(2, 'open', 50), c(3, 'gone', 70)], [{ id: 'p', linkId: 'l', amount: 30, note: null, createdBy: null, paidAt: '' }], orders))
      .toEqual({ pending: 50, earned: 100, paid: 30, balance: 70, orders: 2 });
    expect(rewardState({ id: 'x', status: 'confirmed', fulfillment: 'delivered', refund: 'refunded' })).toBe('void');
  });
  it('keeps a link for 30 days', () => {
    const saved = JSON.stringify({ code: 'ANA123', name: 'Ana', ts: 0 });
    expect(readReferral(saved, 29 * 86400000)?.code).toBe('ANA123');
    expect(readReferral(saved, 31 * 86400000)).toBeNull();
    expect(readReferral('ANA123', 0)).toBeNull();
  });
  it('makes usable codes and warns about big rewards', () => {
    expect(suggestCode('Al', () => 0)).toBe('REFALAAA');
    expect(suggestCode('Maria Clara Santos', () => 0)).toMatch(/^[A-Z0-9]{4,12}$/);
    expect(rewardWarning(60, 100, 50)).toBe('More than your profit');
    expect(rewardWarning(60, 100, 10)).toBe('More than half the price');
  });
  it('finds items with no sale in 60 days', () => {
    const now = Date.parse('2026-11-29');
    const items = [{ sku: 'old', stock: 1, createdAt: '2026-01-01' }, { sku: 'new', stock: 1, createdAt: '2026-11-01' }, { sku: 'sold', stock: 1, createdAt: '2026-01-01' }];
    expect(slowSkus(items, [{ sku: 'sold', date: '2026-11-20', status: 'Paid' }], now)).toEqual(['old']);
  });
});

describe('trade offers', () => {
  const t: Trade = { id: '1', createdAt: '2026-11-01T00:00:00Z', sku: 'A', itemName: 'Robot', itemPrice: 1, name: 'Ana', phone: '0917 123 4567', facebook: '', offer: 'My toy', offerValue: 0, images: [], status: 'new', note: '', topup: null };
  it('needs a way to reach the person', () => {
    const base = { sku: 'A', name: 'Ana', phone: '', facebook: '', offer: 'My toy', value: 0, images: [], honeypot: '' };
    expect(tradeProblem(base)).toContain('phone');
    expect(tradeProblem({ ...base, facebook: 'ana.cruz' })).toBe('');
  });
  it('flags waiting and repeat offers', () => {
    expect(waitingDays(t, Date.parse('2026-11-04T00:00:00Z'))).toBe(3);
    expect(isRepeat(t, [t, { ...t, id: '2', phone: '09171234567' }])).toBe(true);
    expect(isRepeat(t, [t, { ...t, id: '2', phone: '' }])).toBe(false);
  });
  it('links only Facebook addresses', () => {
    expect(facebookLink('facebook.com/ana')).toBe('https://facebook.com/ana');
    expect(facebookLink('https://evil.example/ana')).toBe('');
    expect(facebookLink('Ana Cruz')).toBe('');
  });
});

describe('second miners', () => {
  it('lists only names that are new, once each', () => {
    const rows = [{ secondMiner: ' Dina ' }, { secondMiner: 'dina' }, { secondMiner: 'ANA' }, { secondMiner: '' }];
    expect(newMiners(rows, ['Ana'])).toEqual(['Dina']);
  });
});

describe('one selling price per customer', () => {
  const stock = (sku: string, price: number) => ({ sku, name: sku, price, stock: 5, photos: [] }) as unknown as Parameters<typeof addClaim>[1];
  let rows = addClaim([], stock('a', 300), { customer: 'Ana', liveCode: '' }).rows;
  rows = addClaim(rows, stock('b', 100), { customer: 'Ana', liveCode: '' }).rows;
  rows = addClaim(rows, stock('c', 50), { customer: 'Ben', liveCode: '' }).rows;

  it('shares the price by usual price and leaves other customers alone', () => {
    const priced = priceCustomer(rows, 'Ana', 300);
    expect(priced.map((r) => r.price)).toEqual([225, 75, 50]);
    expect(usualTotal(priced, 'Ana')).toBe(400);
  });

  it('shares again from the usual prices, to the exact cent, and can undo', () => {
    const twice = priceCustomer(priceCustomer(rows, 'Ana', 0), 'Ana', 100);
    expect(twice.map((r) => r.price)).toEqual([75, 25, 50]);
    expect(usualPrices(twice, 'Ana').map((r) => r.price)).toEqual([300, 100, 50]);
  });
});
