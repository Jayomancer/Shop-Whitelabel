import type { summary } from '../../core/dashboard';
import type { Flags } from '../../core/features';
import { amount } from '../../ui/money';

const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export function Kpis({ figures, owner, flags }: { figures: ReturnType<typeof summary>; owner: string; flags: Flags }) {
  const cards = [
    { on: flags.sales, label: `${owner} sales`, value: amount(figures.revenue), note: count(figures.paidOrders, 'paid order'), icon: '💰', tone: 'brand' },
    { on: flags.expenses, label: `${owner} expenses`, value: amount(figures.expenses), note: count(figures.expenseCount, 'entry', 'entries'), icon: '💸', tone: 'red' },
    { on: flags.inventory, label: 'Items in stock', value: String(figures.stockUnits), note: `${figures.low} low stock, ${figures.soldOut} sold out`, icon: '📦', tone: 'gold' },
    { on: flags.sales, label: 'Unpaid orders', value: String(figures.unpaid.count), note: `${amount(figures.unpaid.total)} outstanding`, icon: '⚠️', tone: 'orange' },
  ];
  return (
    <div className="dash-kpis">
      {cards.filter((c) => c.on).map((c) => (
        <div key={c.label} className={`dash-kpi tone-${c.tone}`}>
          <span className="dash-kpi-icon" aria-hidden="true">{c.icon}</span>
          <span className="dash-kpi-label">{c.label}</span>
          <strong>{c.value}</strong>
          <small>{c.note}</small>
        </div>
      ))}
    </div>
  );
}
