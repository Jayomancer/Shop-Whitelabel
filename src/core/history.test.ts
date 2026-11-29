import { describe, expect, it } from 'vitest';
import { emptyHistory, record, step } from './history';

describe('designer undo', () => {
  it('goes back and forward', () => {
    let h = record(emptyHistory<string>(), 'a', 1000);
    h = record(h, 'b', 1100); // quick typing joins the first step
    h = record(h, 'c', 5000);
    expect(h.past).toEqual(['a', 'c']);
    const back = step(h, 'd', true)!;
    expect(back.value).toBe('c');
    expect(step(back.history, 'c', false)!.value).toBe('d');
    expect(step(emptyHistory<string>(), 'x', true)).toBeNull();
  });
});
