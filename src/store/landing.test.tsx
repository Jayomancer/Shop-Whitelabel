import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LANDING_TYPES, newSection, type Json } from '../core/page';
import type { Product } from '../core/store';
import { Landing } from './Landing';

const product = { sku: 'A1', name: 'Robot', price: 100, stock: 2, photos: [], categories: ['Toys'], category: 'Toys', condition: '', createdAt: '2026-01-01' } as unknown as Product;
const html = (config: Json) => renderToStaticMarkup(<MemoryRouter><Landing config={config} products={[product]} /></MemoryRouter>);

describe('landing page', () => {
  it('draws every section type', () => {
    const sections = Object.keys(LANDING_TYPES).map((type) => ({
      ...newSection(LANDING_TYPES, type, type),
      items: [{ title: 'One', text: 'Two' }],
      images: ['https://example.com/a.jpg'],
      text: 'Hello',
    }));
    const out = html({ landing: { sections, contact: { phone: '0917', mapQuery: 'Manila' } } });
    for (const type of Object.keys(LANDING_TYPES)) expect(out).toContain(`data-type="${type}"`);
    expect(out).toContain('Robot');
  });
  it('never links to unsafe addresses', () => {
    const out = html({ landing: { mainBtn: { mode: 'messenger' }, contact: { messenger: 'javascript:alert(1)', facebook: 'javascript:alert(2)' }, sections: [{ id: 'v', type: 'visit' }] } });
    expect(out).not.toContain('javascript:');
  });
  it('survives damaged settings', () => {
    expect(() => html({ landing: { sections: [null, { type: 'nope' }, { type: 'highlights', items: 'x' }], theme: 'x' } })).not.toThrow();
  });
});
