import { describe, expect, it } from 'vitest';
import { consignorList, renameDefault } from './consignors';
import { customerRows, salesRows } from './exports';
import { groupInvoices } from './sales';
import { level, MB, plan, readUsage, size } from './usage';

describe('downloads', () => {
  const invoices = groupInvoices([{ id: 1, invoiceNo: 'I-1', date: '2026-01-02', customerName: 'Ana', sku: 'a', itemName: 'Bag', quantity: 2, totalCost: 50, totalPrice: 90, status: 'Paid', comments: '' } as never]);
  it('leaves costs out for cashiers', () => {
    expect(salesRows(invoices, false)[0]).not.toContain('Total cost');
    expect(salesRows(invoices, true)[1]).toEqual(['2026-01-02', 'I-1', 'Ana', 'a', 'Bag', 2, 90, 50, 'Paid', '', '', '']);
  });
  it('lists customers without purchases', () => {
    expect(customerRows([{ name: 'Bo', phone: '', email: '', address: '', notes: '' }], new Map())[1]).toEqual(['Bo', '', '', '', '', 0, 0, 0, '']);
  });
});

describe('consignors', () => {
  it('combines item suppliers and saved splits', () => {
    expect(consignorList([{ supplierName: 'Bo ', consigned: true }, { supplierName: 'Factory', consigned: false }], { Al: 60 }))
      .toEqual([{ name: 'Al', items: 0, percent: 60 }, { name: 'Bo', items: 1, percent: null }]);
  });
  it('keeps the split of the name being merged into', () => {
    expect(renameDefault({ a: 1, b: 2 }, 'a', 'b')).toEqual({ b: 2 });
    expect(renameDefault({ a: 1 }, 'a', 'c')).toEqual({ c: 1 });
  });
});

describe('space used', () => {
  it('reads the database answer and plans ahead', () => {
    const u = readUsage({ db_bytes: 10 * MB, storage_bytes: 100 * MB, avg_bytes: MB, top_files: [{ name: 'x', bytes: 5 }] });
    expect(plan(u, 200 * MB, 10, 3)).toEqual({ added: 30 * MB, after: 130 * MB, roomFor: 100 });
    expect(level(90, 100).label).toBe('Near the limit');
    expect(size(1536 * 1024)).toBe('1.5 MB');
  });
});
