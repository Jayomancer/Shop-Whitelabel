import { describe, expect, it } from 'vitest';
import { FEATURE_GROUPS, ungroupedFeatures } from './feature-groups';

describe('feature groups', () => {
  it('puts every feature in a group', () => {
    expect(ungroupedFeatures()).toEqual([]);
  });
  it('puts no feature in two groups', () => {
    const all = FEATURE_GROUPS.flatMap((g) => g.keys);
    expect(new Set(all).size).toBe(all.length);
  });
});
