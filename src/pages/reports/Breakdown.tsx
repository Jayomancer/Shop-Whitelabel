import { useState } from 'react';
import type { Group, SalesReport } from '../../core/reports';
import { amount } from '../../ui/money';
import { Section, share } from './parts';
import { Table } from './Table';

const TABS = [['items', 'Items', 'Item'], ['categories', 'Categories', 'Category'], ['customers', 'Customers', 'Customer'], ['types', 'Sale type', 'Sale type']] as const;
const METRICS = { revenue: 'By revenue', units: 'By units', profit: 'By profit' } as const;

/** Every paid sale grouped the way you choose. */
export function Breakdown({ report }: { report: SalesReport }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('items');
  const [metric, setMetric] = useState<keyof typeof METRICS>('revenue');
  const list: Group[] = tab === 'items' ? [...report.items].sort((a, b) => b[metric] - a[metric]) : report[tab];
  const byOrder = tab === 'customers' || tab === 'types';
  return (
    <Section title="Breakdown">
      <div className="row">
        <div className="status-chips" role="group" aria-label="Group by">
          {TABS.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}<span>{report[key].length}</span></button>)}
        </div>
        {tab === 'items' && (
          <select aria-label="Order items" value={metric} onChange={(e) => setMetric(e.target.value as keyof typeof METRICS)}>
            {Object.entries(METRICS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        )}
      </div>
      <Table
        key={`${tab}-${metric}`}
        empty="No paid sales in these dates."
        head={[TABS.find(([key]) => key === tab)![2], byOrder ? 'Orders' : 'Units', 'Revenue', tab === 'customers' ? 'Average order' : 'Profit', tab === 'categories' ? 'Share' : 'Margin']}
        rows={list.map((g) => ({
          key: g.name,
          cells: [
            g.name,
            byOrder ? g.orders : g.units,
            amount(g.revenue),
            amount(tab === 'customers' ? g.revenue / g.orders : g.profit),
            tab === 'categories' ? share(g.revenue, report.revenue) : share(g.profit, g.revenue),
          ],
        }))}
      />
    </Section>
  );
}
