import type { profitCards } from '../../core/expenses-view';
import { amount } from '../../ui/money';
import { Stat } from '../../ui/Status';

interface Props {
  period: string;
  cards: ReturnType<typeof profitCards>;
  /** What the unsold stock cost, or null when inventory is switched off. */
  stock: number | null;
  consignment: boolean;
}

export function ProfitCards({ period, cards, stock, consignment }: Props) {
  const { consigned } = cards;
  return (
    <section className="stack">
      <h2>Profit, {period}</h2>
      <div className="grid stats compact-stats">
        <Stat label="Paid sales" value={amount(cards.revenue)} note={`Not yet paid: ${amount(cards.pending)}`} />
        <Stat label="Cost of goods sold" value={amount(cards.cost)} note={stock === null ? undefined : `Stock on hand now cost ${amount(stock)}`} />
        <Stat label="Expenses" value={amount(cards.expenses)} />
        <Stat label="Net profit" value={amount(cards.net)} bad={cards.net < 0} note={`Before expenses: ${amount(cards.gross)}`} />
      </div>
      {consignment && (consigned.sales > 0 || consigned.pending > 0) && (
        <>
          <h2>Consigned items</h2>
          <div className="grid stats compact-stats">
            <Stat label="Paid consigned sales" value={amount(consigned.sales)} note={`Not yet paid: ${amount(consigned.pending)}`} />
            <Stat label="Consignors' share" value={amount(consigned.owed)} note="Already counted in cost" />
            <Stat label="Shop's share" value={amount(consigned.cut)} note="Already counted in profit" />
          </div>
        </>
      )}
    </section>
  );
}
