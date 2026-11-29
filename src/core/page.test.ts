import { describe, expect, it } from 'vitest';
import { announcements, landingReady, LANDING_TYPES, link, move, newSection, setIn, textOn, wantsShop } from './page';

describe('page settings', () => {
  it('keeps unknown settings when one value changes', () => {
    const next = setIn({ copy: { a: 1 }, landing: { enabled: false, keep: true } }, ['landing', 'enabled'], true);
    expect(next).toEqual({ copy: { a: 1 }, landing: { enabled: true, keep: true } });
  });
  it('only accepts web links', () => {
    expect(link('javascript:alert(1)')).toBe('');
    expect(link(' https://example.com/a ')).toBe('https://example.com/a');
  });
  it('shows the landing page only when on and not empty', () => {
    expect(landingReady({ landing: { enabled: true, sections: [] } })).toBe(false);
    expect(landingReady({ landing: { enabled: true, sections: [{ type: 'hero' }] } })).toBe(true);
    expect(landingReady({ landing: { enabled: false, sections: [{ type: 'hero' }] } })).toBe(false);
  });
  it('sends shop links to the shop', () => {
    expect(wantsShop('?p=A1')).toBe(true);
    expect(wantsShop('')).toBe(false);
  });
  it('respects announcement dates', () => {
    const config = { announce: { text: 'Sale', start: '2026-12-01 09:00', end: '2026-12-05 23:59' } };
    expect(announcements(config, new Date(2026, 10, 30).getTime())).toEqual([]);
    expect(announcements(config, new Date(2026, 11, 2).getTime())).toHaveLength(1);
    expect(announcements({ shop: { announce: { text: 'x', enabled: false } } })).toEqual([]);
  });
  it('creates separate copies of new sections', () => {
    const a = newSection(LANDING_TYPES, 'highlights', '1');
    (a.items as unknown[]).push(1);
    expect(newSection(LANDING_TYPES, 'highlights', '2').items).toEqual([]);
  });
  it('moves within bounds', () => {
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
  });
  it('picks readable text', () => expect([textOn('#F59E0B'), textOn('#111827')]).toEqual(['#000000', '#ffffff']));
});
