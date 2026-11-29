import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveFlags } from './features';
import { matches, parseList, signInEmail } from './format';
import type { ShopConfig } from './shop';
import { shopProblems } from './theme';
import maxcyn from '../../shops/maxcyn/shop';

describe('every shop in shops/', () => {
  for (const id of readdirSync('shops')) {
    it(`${id} has settings that can be published`, async () => {
      const shop = (await import(`../../shops/${id}/shop.ts`)).default as ShopConfig;
      expect(shopProblems(shop)).toEqual([]);
    });
  }
  it('rejects unreadable colors', () => {
    expect(shopProblems({ ...maxcyn, theme: { ...maxcyn.theme, primary: '#ffff00' } })).toContain('white text on primary is hard to read');
  });
  it('rejects secret keys', () => {
    expect(shopProblems({ ...maxcyn, supabase: { url: '', anonKey: 'sb_secret_x' } })).not.toEqual([]);
  });
});

describe('server functions', () => {
  it('know every shop', async () => {
    const { shopIds } = await import('../../api/_shop.js');
    expect([...shopIds].sort()).toEqual(readdirSync('shops').sort());
  });
});

describe('feature switches', () => {
  it('treats a missing row as on and ignores unknown rows', () => {
    const flags = resolveFlags([{ key: 'trade', enabled: false }, { key: 'nope', enabled: false }]);
    expect(flags.trade).toBe(false);
    expect(flags.pos).toBe(true);
    expect(flags).not.toHaveProperty('nope');
  });
});

describe('helpers', () => {
  it('adds the sign-in domain only to short names', () => {
    expect(signInEmail(' Ana ', '@shop.local')).toBe('ana@shop.local');
    expect(signInEmail('a@b.com', '@shop.local')).toBe('a@b.com');
  });
  it('falls back when a saved list is unusable', () => {
    expect(parseList('["A"]', ['B'])).toEqual(['A']);
    expect(parseList('oops', ['B'])).toEqual(['B']);
    expect(parseList('[]', ['B'])).toEqual(['B']);
  });
  it('matches all words', () => {
    expect(matches('pro phone', 'Phone Pro 12')).toBe(true);
    expect(matches('laptop', 'Phone')).toBe(false);
  });
});
