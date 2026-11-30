import { describe, expect, it } from 'vitest';
import { sellProblem, type SellSubmission } from './sell';

const good: SellSubmission = { name: 'Mia', phone: '0917 123 4567', facebook: '', item: 'Camera', condition: 'Used', details: '', asking: 1500, photos: [], honeypot: '' };

describe('sell-for-me form', () => {
  it('asks for the item, a price, a name and a way to reach the person', () => {
    expect(sellProblem(good)).toBe('');
    expect(sellProblem({ ...good, item: ' ' })).toContain('item');
    expect(sellProblem({ ...good, asking: 0 })).toContain('price');
    expect(sellProblem({ ...good, name: 'M' })).toContain('name');
    expect(sellProblem({ ...good, phone: '12' })).toContain('phone');
    expect(sellProblem({ ...good, phone: '', facebook: 'mia.reyes' })).toBe('');
    expect(sellProblem({ ...good, photos: ['a', 'b', 'c', 'd'] })).toContain('photos');
  });
});
