import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { profitCards } from '../../core/expenses-view';
import { CASH } from '../../core/money-config';
import { ProfitCards } from '../expenses/ProfitCards';
import { Customize } from './Customize';

describe('money screens', () => {
  it('lists accounts and categories, with cash fixed and used accounts protected', () => {
    const html = renderToStaticMarkup(
      <Customize
        config={{ accounts: [CASH, 'Maya'], cats: ['Other'] }}
        movements={[{ id: '1', date: '2026-11-01', type: 'in', account: 'Maya', category: 'Other', description: '', amount: 5, transferId: null }]}
        funds={[]} taken={[CASH, 'Maya']} usual="Maya" reload={async () => {}}
      />,
    );
    expect(html).toContain('Always kept');
    expect(html).toContain('1 record');
    expect(html).toMatch(/class="danger" disabled="">Remove/);
  });

  it('hides the consignment cards when consignment is off', () => {
    const cards = { ...profitCards([], [], '', { settlements: [], items: [], defaults: {} }), consigned: { sales: 10, pending: 0, owed: 7, cut: 3 } };
    const show = (consignment: boolean) => renderToStaticMarkup(<ProfitCards period="All time" cards={cards} stock={null} consignment={consignment} />);
    expect(show(true)).toContain('Consigned items');
    expect(show(false)).not.toContain('Consigned items');
  });
});
