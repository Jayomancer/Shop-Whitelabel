import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { Account } from './settings/Account';
import { Automations } from './settings/Automations';
import { Categories } from './settings/Categories';
import { Consignors } from './settings/Consignors';
import { Payments } from './settings/Payments';
import { ShopTab } from './settings/ShopTab';
import { Tax } from './settings/Tax';
import { UsageCard } from './settings/Usage';
import { Wording } from './settings/Wording';

export function Settings() {
  const { role, flags } = useApp();
  const [params] = useSearchParams();
  // Cashiers only manage their own sign-in.
  const tabs = role === 'cashier'
    ? ([['account', 'My account']] as const)
    : ([
        ['shop', 'Shop'], ['payments', 'Receipts and payment'], ['categories', 'Categories'], ['wording', 'Wording'], ['automations', 'Automations'],
        ...(flags.consignment && flags.consignors ? [['consignors', 'Consignors'] as const] : []),
        ...(flags.usagemeter ? [['usage', 'Space used'] as const] : []),
        ...(flags.tax ? [['tax', 'Tax (BIR)'] as const] : []),
        ['account', 'My account'],
      ] as const);
  const [tab, setTab] = useState<string>(() => tabs.find(([key]) => key === params.get('tab'))?.[0] ?? tabs[0][0]);
  return (
    <>
      <Banner title="Settings">Set up how your shop looks and works.</Banner>
      {tabs.length > 1 && (
        <div className="filters settings-tabs" role="group" aria-label="Section">
          {tabs.map(([key, name]) => <button key={key} className={tab === key ? 'primary' : ''} aria-pressed={tab === key} onClick={(e) => { setTab(key); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' }); }}>{name}</button>)}
        </div>
      )}
      <div className={tab === 'shop' ? undefined : 'settings-body'}>
      {tab === 'shop' && <ShopTab />}
      {tab === 'payments' && <Payments />}
      {tab === 'categories' && <Categories />}
      {tab === 'wording' && <Wording />}
      {tab === 'automations' && <Automations />}
      {tab === 'consignors' && <Consignors />}
      {tab === 'usage' && <UsageCard />}
      {tab === 'tax' && <Tax />}
      {tab === 'account' && <Account />}
      </div>
    </>
  );
}
