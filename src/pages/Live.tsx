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
import { Video } from './live/Video';

async function load() {
  const [items, customers, sales, config] = await Promise.all([listItems(), listCustomerNames(), listSales(), loadPageConfig()]);
  return { items, customers, sales, config };
}

export function Live() {
  const { role } = useApp();
  const { data, error, reload } = useLoad(load);
  // Facebook Live settings take the place of the batch while switched on. Cashiers cannot change them.
  const [video, setVideo] = useState(false);
  const count = orderCounts(groupInvoices(data?.sales ?? []));

  return (
    <>
      <Banner
        title="Live selling"
        actions={role !== 'cashier' && (
          <button type="button" className="button with-icon" aria-pressed={video} onClick={() => setVideo(!video)}><MenuIcon name="/live" />Facebook Live</button>
        )}
      >
        Choose who is claiming, then tap their items.
      </Banner>
      <Status error={error} loading={!data && video} onRetry={reload} />
      {!video && <Entry items={data?.items ?? []} customers={data?.customers ?? []} sales={data?.sales ?? []} count={count} ready={!!data} failed={!!error} reload={reload} />}
      {data && video && <Video initial={liveSettings(data.config)} reload={reload} />}
    </>
  );
}
