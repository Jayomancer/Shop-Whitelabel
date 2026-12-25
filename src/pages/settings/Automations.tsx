import { useCallback, useState, type FormEvent } from 'react';
import { DAY_LIMITS, type AutomationDays } from '../../core/automations';
import type { FeatureKey } from '../../core/features';
import { saveFlag } from '../../data/api';
import { loadAutomations, loadConfirmedTimes, saveAutomationDays } from '../../data/automations';
import { useApp } from '../../ui/app-context';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';
import { Backup } from './Backup';

interface Automation {
  flag: FeatureKey;
  days: keyof AutomationDays;
  title: string;
  about: string;
  label: string;
  warning?: string;
}

const LIST: Automation[] = [
  {
    flag: 'releaseorders', days: 'unpaid', title: 'Release unpaid orders',
    about: 'Every night, confirmed online orders that were not paid in time are cancelled and their stock goes back on sale. Home warns you a day before.',
    label: 'Cancel after this many days',
    warning: 'Press Mark as paid on every order you were paid for. Paid orders are never cancelled.',
  },
  { flag: 'slowitems', days: 'slow', title: 'Slow-item price drops', about: 'Lists items that are not selling, with a lower price to approve: 10% off, then 20% after twice as long. Never below cost.', label: 'Slow after this many days without a sale' },
  { flag: 'payoutreminders', days: 'payout', title: 'Consignor payout reminders', about: 'Home shows which consignors to pay and how much, once the buyer has paid and the waiting days have passed.', label: 'Remind this many days after the sale' },
];

export function Automations() {
  const load = useCallback(async () => {
    const [auto, confirmed] = await Promise.all([loadAutomations(), loadConfirmedTimes()]);
    return { days: auto.days, ready: confirmed !== null };
  }, []);
  const { data, error, reload } = useLoad(load);
  return (
    <>
      <Status error={error} loading={!data} onRetry={reload} />
      {data && LIST.map((a) => <Card key={a.flag} automation={a} saved={data.days[a.days]} ready={a.flag !== 'releaseorders' || data.ready} onSaved={reload} />)}
      <Backup />
    </>
  );
}

function Card({ automation: a, saved, ready, onSaved }: { automation: Automation; saved: number; ready: boolean; onSaved: () => Promise<void> }) {
  const { flags, isSuperadmin, email, reload } = useApp();
  const [days, setDays] = useState(String(saved));
  const action = useAction();
  const on = flags[a.flag];
  const [min, max] = DAY_LIMITS[a.days];

  async function toggle() {
    if (!on && a.warning && !window.confirm(`Turn on "${a.title}"?\n\n${a.warning}`)) return;
    await action.run(async () => {
      await saveFlag(a.flag, !on, email);
      await reload();
    }, `${a.title} is now ${on ? 'off' : 'on'}.`);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await action.run(() => saveAutomationDays(a.days, Number(days)), 'Saved.')) await onSaved();
  }

  return (
    <section className="card automation">
      <div className="row">
        <h2>{a.title}</h2>
        <span className={on ? 'tag ready' : 'tag'}>{on ? 'On' : 'Off'}</span>
      </div>
      <p className="muted">{a.about}</p>
      {a.warning && <p className="hint">{a.warning}</p>}
      {!ready && <p className="hint bad">This needs database update 0009 first.</p>}
      <form className="automation-form" onSubmit={(e) => void submit(e)}>
        <label>{a.label}<input type="number" required min={min} max={max} step="1" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></label>
        <button disabled={action.busy || days === String(saved)}>Save days</button>
        {isSuperadmin && <button type="button" className={on ? '' : 'primary'} disabled={action.busy || (!on && !ready)} onClick={() => void toggle()}>{on ? 'Turn off' : 'Turn on'}</button>}
      </form>
      {!isSuperadmin && <small className="muted">Only the superadmin can turn this on or off.</small>}
      <Status message={action.message} />
    </section>
  );
}
