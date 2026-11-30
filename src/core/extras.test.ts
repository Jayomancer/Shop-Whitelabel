import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';
import { readExpenseLines } from './expense-lines';
import { itemHints } from './hints';
import { itemRows, planImport, readImport } from './item-import';
import { nextTypeNumber, supplierCount, supplierNames, takenCode, typeCodes, usualType, type Item } from './items';
import { bundleRows, splitPrice } from './live';
import { keepOwnScreens } from './page';
import { publicMethods, readMethods, storePayment, tidyDisclaimer, withPayment } from './payment';
import { presetStyle } from './presets';
import { cleanCopy, words } from './wording';

const item = (over: Partial<Item> = {}): Item => ({ sku: 'A-1', name: 'Blue Desk Lamp', category: 'Home', costPrice: 100, price: 200, stock: 3, isConsigned: false, supplierName: '', consignPercent: null, description: '', condition: '', photos: [], ...over });

describe('wording', () => {
  it('uses the standard text until the shop changes it', () => {
    expect(words({}, 'Acme')('sent', 'body')).toContain('Acme has received');
    expect(words({ copy: { sent: { title: 'Got it' } } }, 'Acme')('sent', 'title')).toBe('Got it');
    expect(words({}, 'Acme')('tradereply', 'hello', { name: 'Sam', item: 'Lamp' })).toBe('Hi Sam! This is Acme. Thanks for offering a trade for Lamp. Can you tell us more about what you have?');
  });
  it('saves only real changes, cleaned and shortened', () => {
    expect(cleanCopy({ how: { title: 'What happens after you submit', s1: '  <b>We  call</b> ', s2: '' }, junk: { a: 'b' } }, 'Acme')).toEqual({ how: { s1: 'bWe call/b' } });
    expect(String((cleanCopy({ closed: { emoji: 'abcdefgh' } }, 'Acme') as { closed: { emoji: string } }).closed.emoji)).toBe('abcd');
  });
});

describe('payment details', () => {
  const methods = readMethods(JSON.stringify([{ label: 'Bank', name: 'Ana', number: '123', qrUrl: 'x' }, 'Cash', { label: '' }]));
  it('reads saved methods, including plain names', () => {
    expect(methods.map((m) => m.label)).toEqual(['Bank', 'Cash']);
    expect(publicMethods(methods)).toEqual([{ label: 'Bank', details: '123 (Ana)' }, { label: 'Cash', details: '' }]);
  });
  it('writes the checkout copy and keeps other settings', () => {
    const next = withPayment({ banner: 1, shop: { theme: { preset: 'forest' } } }, methods, { intro: 'Pay', shipping: '', pickup: '', proof: '' });
    expect(next.banner).toBe(1);
    expect((next.shop as { theme: unknown }).theme).toEqual({ preset: 'forest' });
    expect(storePayment(next).intro).toBe('Pay');
    expect(storePayment(next).methods).toHaveLength(2);
  });
  it('closes up blank lines', () => expect(tidyDisclaimer('a\r\n\r\n\nb ')).toBe('a\nb'));
  it('is not undone by publishing an older design', () => {
    const published = keepOwnScreens({ copy: { old: 1 }, shop: { theme: { preset: 'berry' }, payment: { intro: 'old' } } }, { copy: { new: 1 }, shop: { payment: { intro: 'new' } } });
    expect(published).toEqual({ copy: { new: 1 }, shop: { theme: { preset: 'berry' }, payment: { intro: 'new' } } });
  });
});

describe('store colors', () => {
  it('keeps brand colors unless another set is chosen', () => {
    expect(presetStyle({})).toEqual({});
    expect(presetStyle({ shop: { theme: { preset: 'forest' } } })['--brand-primary']).toBe('#2E8B57');
  });
});

describe('spreadsheet import', () => {
  it('reads quoted cells', () => expect(parseCsv('﻿a,b\r\n"x, ""y""","1\n2"\n\n')).toEqual([['a', 'b'], ['x, "y"', '1\n2']]));
  it('reads a download back', () => {
    const read = readImport(toCsv(itemRows([item({ name: '=cmd', consignPercent: 60, isConsigned: true })])));
    expect(read.errors).toEqual([]);
    expect(read.rows[0]!.values).toMatchObject({ name: '=cmd', costPrice: 100, price: 200, stock: 3, isConsigned: true, consignPercent: 60 });
  });
  it('accepts other column names and money formatting', () => {
    expect(readImport('Product SKU,Item Name,Selling Price\nX1,Pen,"₱1,200"').rows[0]).toEqual({ sku: 'X1', values: { name: 'Pen', price: 1200 } });
  });
  it('reports bad lines', () => {
    expect(readImport('sku,name,stock\nA,Pen,1.5\n,Pen,1\nB,Cap,1\nb,Cap,1').errors).toHaveLength(3);
    expect(readImport('code\nA').errors[0]).toContain('sku');
  });
  it('skips, updates or stops on existing codes', () => {
    const rows = readImport('sku,name,price\na-1,New name,\nB-1,Other,5').rows;
    expect(planImport(rows, [item()], 'skip', 'Home')).toMatchObject({ skipped: 1, problem: '', update: [] });
    const updating = planImport(rows, [item()], 'update', 'Home');
    expect(updating.update[0]!.values).toEqual({ name: 'New name' });
    expect(updating.add[0]).toMatchObject({ sku: 'B-1', category: 'Home', stock: 0, price: 5 });
    expect(planImport(rows, [item()], 'error', 'Home').problem).toContain('A-1');
  });
});

describe('smart hints', () => {
  const show = (n: number) => `P${n}`;
  const fresh = (over: Partial<Item>) => item({ sku: '', costPrice: NaN, price: NaN, ...over });
  it('warns about selling below cost', () => expect(itemHints(fresh({ name: '', costPrice: 100, price: 80 }), [], ['Home'], show)[0]).toMatchObject({ level: 'bad' }));
  it('stays quiet on an empty form', () => expect(itemHints(fresh({ name: '' }), [item()], ['Home'], show)).toEqual([]));
  it('spots a matching item and suggests its details', () => {
    const hints = itemHints(fresh({ name: 'blue desk lamp' }), [item({ supplierName: 'Ana' })], ['Home'], show);
    expect(hints[0]!.text).toContain('Already in inventory');
    expect(hints.find((h) => h.fix?.label === 'Fill all')!.fix!.values).toMatchObject({ costPrice: 100, price: 200, supplierName: 'Ana' });
  });
  it('notices another category and the condition in the name', () => {
    const hints = itemHints(fresh({ name: 'Sealed Games bundle', category: 'Home' }), [], ['Home', 'Games'], show);
    expect(hints[0]!.fix!.values).toEqual({ category: 'Games' });
    expect(hints.some((h) => h.fix?.values.condition === 'Sealed')).toBe(true);
  });
});

describe('bundles, codes and many expenses', () => {
  it('splits a bundle price to the exact cent', () => {
    expect(splitPrice(100, [1, 1, 1])).toEqual([33.34, 33.33, 33.33]);
    expect(splitPrice(90, [100, 200])).toEqual([30, 60]);
    expect(splitPrice(10, [0, 0])).toEqual([5, 5]);
    expect(bundleRows([item(), item({ sku: 'B' })], 300, { customer: 'Sam', liveCode: 'L1', secondMiner: '' }).map((r) => r.price)).toEqual([150, 150]);
  });
  it('numbers item codes by type', () => expect(nextTypeNumber('AB', ['AB-2', 'ab-10', 'ABC-99', 'AB-x'])).toBe(11));
  it('numbers each piece and spots a taken code', () => {
    expect(typeCodes('J08', 5, 3)).toEqual(['J08-5', 'J08-6', 'J08-7']);
    expect(takenCode(['J08-5', 'J08-6'], [{ sku: 'j08-6' }])).toEqual({ sku: 'j08-6' });
    expect(takenCode(['J08-5'], [{ sku: 'J08-50' }])).toBeUndefined();
  });
  it('knows the usual code type of a category', () => {
    const of = (...skus: string[]) => skus.map((sku) => ({ sku, category: 'Cards' }));
    expect(usualType('Cards', of('A-1', 'A-2', 'A-3', 'B-1'), ['A', 'B'])).toBe('A');
    expect(usualType('Cards', of('A-1', 'A-2'), ['A', 'B'])).toBe('');
    expect(usualType('Cards', of('A-1', 'A-2', 'B-1'), ['A', 'B'])).toBe('');
  });
  it('lists each supplier once and counts their items', () => {
    const items = [{ supplierName: 'Ana ' }, { supplierName: 'ana' }, { supplierName: '' }];
    expect(supplierNames(items, ['Ben', 'ANA'])).toEqual(['Ana', 'Ben']);
    expect(supplierCount(items, 'ANA')).toBe(2);
  });
  it('reads expense lines', () => {
    const read = readExpenseLines('Rent, 5,000\nWater, bill, ₱300.50\n\noops\nX, 0');
    expect(read.rows).toEqual([{ description: 'Rent', amount: 5000 }, { description: 'Water, bill', amount: 300.5 }]);
    expect(read.errors).toHaveLength(2);
  });
});
