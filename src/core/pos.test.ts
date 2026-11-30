import { describe, expect, it } from 'vitest';
import { consignSplit, restoreLine } from './cart';
import { resolveFlags } from './features';
import { invoiceFileName, layoutInvoice, wrap } from './invoice-layout';
import { jpegToPdf } from './pdf';
import { groupInvoices, invoiceSums, type Line, type SaleRow } from './sales';

const line = (patch: Partial<Line>): Line => ({ sku: 'a', name: 'A', quantity: 1, unitPrice: 100, unitCost: 40, discountType: 'none', discountValue: 0, isConsigned: true, consignorPercent: 70, ...patch });

describe('cart extras', () => {
  it('splits consigned items by share or capital', () => {
    expect(consignSplit([line({}), line({ sku: 'b', consignorPercent: null }), line({ sku: 'c', isConsigned: false })])).toEqual({ total: 200, owed: 110, cut: 90, owedPercent: 55 });
    expect(consignSplit([line({ isConsigned: false })])).toBeNull();
  });
  it('restores a removed line in place, once', () => {
    const [a, b] = [line({}), line({ sku: 'b' })];
    expect(restoreLine([b], a, 0)).toEqual([a, b]);
    expect(restoreLine([a], a, 0)).toEqual([a]);
  });
});

describe('invoice download', () => {
  it('wraps long text', () => {
    expect(wrap('one two three', 7, (t) => t.length)).toEqual(['one two', 'three']);
    expect(wrap('abcdefgh', 3, (t) => t.length)).toEqual(['abc', 'def', 'gh']);
  });
  it('lists every line, and payment details only while unpaid', () => {
    const row = { id: 1, invoiceNo: 'INV-1', date: '2026-11-01', customerName: 'Ana', itemName: 'Phone', quantity: 2, totalPrice: 50, status: 'Reserved', comments: '' } as SaleRow;
    const info = { phone: '', address: '', methods: [{ label: 'GCash', name: 'Shop', number: '09' }], disclaimer: '', customer: { phone: '', address: '' } };
    const texts = (status: SaleRow['status']) =>
      layoutInvoice({ invoice: groupInvoices([{ ...row, status }])[0]!, info: info as never, shopName: 'S', date: 'd', amount: String, measure: (t) => t.length, top: 0 })
        .marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
    expect(texts('Reserved')).toEqual(expect.arrayContaining(['2 × Phone', 'Total', '50', 'GCash - Shop 09']));
    expect(texts('Paid')).not.toContain('Payment');
  });
  it('works each discount back from the saved total', () => {
    const row = (id: number, totalPrice: number, discountType: string, discountVal: number) => ({ id, invoiceNo: 'INV-2', date: '2026-11-01', customerName: 'Ana', sku: `S${id}`, itemName: 'Bag', quantity: 1, totalPrice, status: 'Paid', comments: '', discountType, discountVal }) as SaleRow;
    const invoice = groupInvoices([row(1, 90, 'percent', 10), row(2, 80, 'fixed', 20), row(3, 50, 'none', 0), row(4, 0, 'percent', 100)])[0]!;
    const sums = invoiceSums(invoice);
    expect([sums.subtotal, sums.discount, invoice.total]).toEqual([250, 30, 220]);
    expect(sums.lines.map((l) => l.discount)).toEqual([10, 20, 0, 0]);
    const texts = layoutInvoice({ invoice, info: null, shopName: 'S', date: 'd', amount: String, measure: (t) => t.length, top: 0 }).marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
    expect(texts).toEqual(expect.arrayContaining(['Subtotal', '250', '-30', 'S1 • 10% off, 10 off', 'S3']));
  });
  it('names files safely', () => {
    expect(invoiceFileName('2026-11-29', 'A/na: "C"', 'INV-1')).toBe('2026-11-29_Ana C_INV-1');
  });
  it('writes a PDF whose index points at each object', () => {
    const text = new TextDecoder('latin1').decode(jpegToPdf(new Uint8Array([255, 216, 255, 217]), 100, 200, 300));
    expect(text).toContain('/MediaBox [0 0 300 600]');
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((at, i) => expect(text.slice(at, at + 7)).toBe(`${i + 1} 0 obj`));
    expect(text.slice(Number(/startxref\n(\d+)/.exec(text)![1]), undefined).startsWith('xref')).toBe(true);
  });
});

describe('switches', () => {
  it('lets a saved row win', () => {
    expect(resolveFlags([{ key: 'itempicker', enabled: false }]).itempicker).toBe(false);
  });
});
