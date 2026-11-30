import { describe, expect, it } from 'vitest';
import { pictureFile, sellItemValues, sellProblem, type SellSubmission } from './sell';

const good: SellSubmission = { name: 'Mia', phone: '0917 123 4567', facebook: '', item: 'Camera', category: 'Gadgets', condition: 'Used', details: '', asking: 1500, photos: [], honeypot: '' };

describe('sell-for-me form', () => {
  it('asks for the item, a price, a name and a way to reach the person', () => {
    expect(sellProblem(good)).toBe('');
    expect(sellProblem({ ...good, item: ' ' })).toContain('item');
    expect(sellProblem({ ...good, category: '' })).toContain('category');
    expect(sellProblem({ ...good, asking: 0 })).toContain('receive');
    expect(sellProblem({ ...good, name: 'M' })).toContain('name');
    expect(sellProblem({ ...good, phone: '12' })).toContain('phone');
    expect(sellProblem({ ...good, phone: '', facebook: 'mia.reyes' })).toBe('');
    expect(sellProblem({ ...good, photos: ['a', 'b', 'c', 'd'] })).toContain('photos');
  });
});

describe('moving an accepted request to inventory', () => {
  it('fills in the item as consigned from that person', () => {
    const r = { id: '1', createdAt: '', ...good, asking: 1500, status: 'accepted' as const, note: '', movedSku: '', removedSku: '' };
    expect(sellItemValues(r, ['Toys', 'gadgets'])).toMatchObject({ name: 'Camera', category: 'gadgets', costPrice: 1500, price: NaN, isConsigned: true, supplierName: 'Mia', stock: 1 });
    // An unknown category is left for the form's usual choice.
    expect(sellItemValues(r, ['Toys'])).not.toHaveProperty('category');
  });
  it('turns a stored picture back into a file', async () => {
    const file = pictureFile('data:image/jpeg;base64,/9j/AAAA', 'photo-1');
    expect([file.name, file.type]).toEqual(['photo-1.jpg', 'image/jpeg']);
    expect([...new Uint8Array(await file.arrayBuffer())].slice(0, 3)).toEqual([255, 216, 255]);
  });
});
