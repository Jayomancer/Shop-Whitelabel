import { describe, expect, it } from 'vitest';
import { landingReady, moveTo, readCodes, sectionReach } from './page';
import { fillLanding } from './starter';

describe('page designer extras', () => {
  it('moves a dragged section', () => {
    expect(moveTo(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveTo(['a'], 0, 5)).toEqual(['a']);
  });
  it('reads chosen product codes', () => {
    expect(readCodes(' A, B,,A ')).toEqual(['A', 'B']);
  });
  it('counts each visitor once per section', () => {
    const row = (sid: string, event: string, section: string | null = null) => ({ sid, event, section });
    expect(sectionReach([row('1', 'view'), row('2', 'view'), row('1', 'section', 'hero'), row('1', 'section', 'hero'), row('2', 'section', 'cta'), row('1', 'section', 'cta')]))
      .toEqual([{ type: 'cta', count: 2, percent: 100 }, { type: 'hero', count: 1, percent: 50 }]);
  });
  it('fills a page from shop details without inventing contact details', () => {
    const empty = fillLanding({ other: 1 }, { name: 'My Shop', tagline: 'Hi' }, 'x');
    expect(JSON.stringify(empty)).not.toContain('"visit"');
    expect(empty.other).toBe(1);
    const full = fillLanding({ legal: { address: 'Main St' }, landing: { enabled: true, contact: { phone: '123' } } }, { name: 'My Shop', tagline: 'Hi' }, 'x');
    expect((full.landing as { contact: unknown }).contact).toEqual({ phone: '123', address: 'Main St' });
    expect(landingReady(full)).toBe(true);
  });
});
