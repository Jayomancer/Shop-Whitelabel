import type { onlineSummary } from '../../core/dashboard';
import { amount } from '../../ui/money';
import { Meter, Panel } from './Panel';

export function Online({ online, revenue }: { online: ReturnType<typeof onlineSummary>; revenue: number }) {
  return (
    <Panel label="Online store" title="Order overview" to="/orders" link="View online orders">
      <div className="dash-tiles">
        <div><span>Pending orders</span><strong>{online.pending}</strong></div>
        <div><span>In fulfillment</span><strong>{online.fulfilling}</strong></div>
        <div><span>Online sales</span><strong>{amount(online.sales)}</strong></div>
        <div><span>Online orders</span><strong>{online.count}</strong></div>
      </div>
      <Meter label="Sales mix for these dates" text={`Online ${online.share}%, in store ${revenue > 0 ? 100 - online.share : 0}%`} value={online.share} />
    </Panel>
  );
}
