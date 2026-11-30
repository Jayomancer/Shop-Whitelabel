/** Where each piece of text goes on a downloaded invoice. Same content as the printed receipt. */
import { tidyDisclaimer, type PayMethod } from './payment';
import { invoiceSums, type Invoice } from './sales';

export interface InvoiceExtras {
  phone: string;
  address: string;
  methods: PayMethod[];
  disclaimer: string;
  customer: { phone: string; address: string };
}

export type Mark =
  | { kind: 'text'; x: number; y: number; text: string; size: number; bold: boolean; align: 'left' | 'center' | 'right' }
  | { kind: 'rule'; y: number };

export const PAGE_WIDTH = 640;
const EDGE = 32;
export type Measure = (text: string, size: number, bold: boolean) => number;

/** Breaks text into lines no wider than `width`. A word that is too long is cut. */
export function wrap(text: string, width: number, measure: (t: string) => number): string[] {
  const lines: string[] = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (let word of part.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      while (measure(word) > width && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && measure(word.slice(0, n)) > width) n -= 1;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

export interface LayoutInput {
  invoice: Invoice;
  info: InvoiceExtras | null;
  shopName: string;
  date: string;
  amount: (value: number) => string;
  measure: Measure;
  /** Space kept at the top for the logo. */
  top: number;
}

export function layoutInvoice({ invoice, info, shopName, date, amount, measure, top }: LayoutInput) {
  const marks: Mark[] = [];
  let y = EDGE + top;
  const inside = PAGE_WIDTH - EDGE * 2;
  function text(value: string, { size = 16, bold = false, align = 'center' as 'left' | 'center', width = inside } = {}) {
    for (const line of wrap(value, width, (t) => measure(t, size, bold))) {
      y += Math.round(size * 1.5);
      marks.push({ kind: 'text', x: align === 'left' ? EDGE : PAGE_WIDTH / 2, y, text: line, size, bold, align });
    }
  }
  const right = (value: string, at: number, size: number, bold = false) => marks.push({ kind: 'text', x: PAGE_WIDTH - EDGE, y: at, text: value, size, bold, align: 'right' });
  function rule() {
    y += 12;
    marks.push({ kind: 'rule', y });
  }
  const joined = (...parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(' • ');

  text(shopName, { size: 24, bold: true });
  const business = info ? joined(info.phone, info.address) : '';
  if (business) text(business, { size: 14 });
  y += 8;
  text(`Invoice ${invoice.invoiceNo}`, { bold: true });
  text(date);
  text(`Billed to: ${invoice.customerName}`);
  const customer = info ? joined(info.customer.phone, info.customer.address) : '';
  if (customer) text(customer, { size: 14 });
  text(`Status: ${invoice.status}`);
  rule();
  const sums = invoiceSums(invoice);
  for (const { row, total, discount, percent } of sums.lines) {
    const price = amount(total);
    const first = y + 24;
    const width = inside - measure(price, 16, false) - 16;
    text(`${row.quantity} × ${row.itemName}`, { align: 'left', width });
    right(price, first, 16);
    const notes = [row.sku, discount > 0 ? `${percent ? `${percent}% off, ` : ''}${amount(discount)} off` : ''].filter(Boolean).join(' • ');
    if (notes) text(notes, { align: 'left', size: 13, width });
    rule();
  }
  if (sums.discount > 0) {
    for (const [name, value] of [['Subtotal', amount(sums.subtotal)], ['Discount', `-${amount(sums.discount)}`]] as const) {
      y += 24;
      marks.push({ kind: 'text', x: EDGE, y, text: name, size: 16, bold: false, align: 'left' });
      right(value, y, 16);
    }
  }
  y += 32;
  marks.push({ kind: 'text', x: EDGE, y, text: 'Total', size: 20, bold: true, align: 'left' });
  right(amount(invoice.total), y, 20, true);
  if (invoice.comments.trim()) {
    y += 8;
    text(invoice.comments, { size: 14 });
  }
  // Payment details only matter while the order is still unpaid.
  if (info && invoice.status === 'Reserved') {
    if (info.methods.length) {
      y += 12;
      text('Payment', { bold: true });
      for (const m of info.methods) text([m.label, [m.name, m.number].filter(Boolean).join(' ')].filter(Boolean).join(' - '));
    }
    if (info.disclaimer.trim()) {
      y += 12;
      text(tidyDisclaimer(info.disclaimer), { size: 13 });
    }
  }
  y += 16;
  text(`Thank you for shopping at ${shopName}!`, { size: 14 });
  return { marks, height: y + EDGE };
}

/** For example 2026-11-29_Ana Cruz_INV-000012 */
export const invoiceFileName = (today: string, customer: string, invoiceNo: string) =>
  [today, customer.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim() || 'Customer', invoiceNo].join('_');
