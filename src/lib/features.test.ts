import { describe, expect, it } from 'vitest';
import { resolveFlags } from './features';

describe('resolveFlags', () => {
  it('uses defaults when there are no rows', () => {
    expect(resolveFlags([]).pos).toBe(true);
    expect(resolveFlags([]).consignment).toBe(false);
  });
  it('applies stored values and ignores unknown keys', () => {
    const flags = resolveFlags([{ key: 'pos', enabled: false }, { key: 'toString', enabled: false }]);
    expect(flags.pos).toBe(false);
    expect(Object.keys(flags)).not.toContain('toString');
  });
});
