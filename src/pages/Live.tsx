import { useState } from 'react';
import { orderCounts } from '../core/finance';
import { liveSettings } from '../core/live';
import { groupInvoices } from '../core/sales';
import { listCustomerNames, listItems, listSales } from '../data/api';
import { loadPageConfig } from '../data/pages';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { MenuIcon } from '../ui/MenuIcon';
import { Status } from '../ui/Status';
import { useLoad } from '../ui/use-load';
import { Entry } from './live/Entry';
import { LiveSales } from './live/LiveSales';
import { Video } from './live/Video';

async function load() {
  const [items, customers, sales, config] = await Promise.all([listItems(), listCustomerNames(), listSales(), loadPageConfig()]);
  return { items, customers, sales, config };
}

type Tab = 'entry' | 'sales' | 'video';

export function Live() {
  const { role } = useApp();
  const { data, error, reload } = useLoad(load);
  const [tab, setTab] = useState<Tab>('entry');
  const tabs: [Tab, string, string][] = [['entry', 'New batch', 'plus'], ['sales', 'Live sales', '/sales']];
  if (role !== 'cashier') tabs.push(['video', 'Facebook Live', '/live']);
  const count = orderCounts(groupInvoices(data?.sales ?? []));

  return (
    <>
      <Banner
        title="Live selling"
        actions={tabs.map(([key, name, icon]) => (
          <button type="button" key={key} className="button with-icon" aria-pressed={tab === key} onClick={() => setTab(key)}><MenuIcon name={icon} />{name}</button>
        ))}
      >
        Choose who is claiming, then tap their items.
      </Banner>
      <Status error={error} loading={!data && tab !== 'entry'} onRetry={reload} />
      {tab === 'entry' && <Entry items={data?.items ?? []} customers={data?.customers ?? []} sales={data?.sales ?? []} count={count} ready={!!data} failed={!!error} reload={reload} />}
      {data && tab === 'sales' && <LiveSales sales={data.sales} items={data.items} reload={reload} />}
      {data && tab === 'video' && <Video initial={liveSettings(data.config)} reload={reload} />}
    </>
  );
}
