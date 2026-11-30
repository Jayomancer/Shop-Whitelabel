import { Link } from 'react-router-dom';
import type { Flags } from '../../core/features';
import { MenuIcon, type IconName } from '../../ui/MenuIcon';
import { Panel } from './Panel';

export function QuickActions({ flags }: { flags: Flags }) {
  const list: { on: boolean; to: string; icon: IconName; title: string; detail: string; tone: string }[] = [
    { on: flags.pos, to: '/pos', icon: '/pos', title: 'New sale', detail: 'Start a transaction', tone: 'orange' },
    { on: flags.inventory, to: '/inventory?add=1', icon: '/inventory', title: 'Add product', detail: 'Add inventory item', tone: 'gold' },
    { on: flags.expenses, to: '/expenses?add=1', icon: '/money', title: 'Add expense', detail: 'Record a business cost', tone: 'red' },
    { on: flags.inventory, to: '/inventory?import=1', icon: 'download', title: 'Import inventory', detail: 'Excel or CSV', tone: 'blue' },
  ];
  const shown = list.filter((a) => a.on);
  if (!shown.length) return null;
  return (
    <Panel label="Quick actions" title="Run your shop from here">
      <div className="dash-actions">
        {shown.map((a) => (
          <Link key={a.title} to={a.to} className={`dash-action tone-${a.tone}`}>
            <span className="dash-action-icon"><MenuIcon name={a.icon} size={22} /></span>
            <span>
              <strong>{a.title}</strong>
              <small>{a.detail}</small>
            </span>
          </Link>
        ))}
      </div>
    </Panel>
  );
}
