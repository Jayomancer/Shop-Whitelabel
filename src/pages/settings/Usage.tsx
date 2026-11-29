import { useState } from 'react';
import { level, PLANS, plan as planFor, size, type Plan } from '../../core/usage';
import { loadUsage } from '../../data/usage';
import { readDevice, writeDevice } from '../../ui/device';
import { Status } from '../../ui/Status';
import { useLoad } from '../../ui/use-load';

function Meter({ title, used, limit }: { title: string; used: number; limit: number }) {
  const { percent, label } = level(used, limit);
  return (
    <div>
      <div className="row"><strong>{title}</strong><span>{size(used)} of {size(limit)} ({percent.toFixed(percent < 10 ? 1 : 0)}%), {label.toLowerCase()}</span></div>
      <meter min={0} max={100} low={60} high={85} optimum={0} value={Math.min(100, percent)} aria-label={`${title} used`} />
    </div>
  );
}

export function UsageCard() {
  const { data, error, reload } = useLoad(loadUsage);
  const [chosen, setChosen] = useState<Plan>(() => (readDevice<string>('plan', 'free') === 'pro' ? 'pro' : 'free'));
  const [products, setProducts] = useState('200');
  const [each, setEach] = useState('3');
  const limits = PLANS[chosen];
  const result = data && planFor(data, limits.storage, Number(products), Number(each));
  return (
    <section className="card stack">
      <h2>Space used</h2>
      <label>
        My Supabase plan
        <select value={chosen} onChange={(e) => { const next = e.target.value as Plan; setChosen(next); writeDevice('plan', next); }}>
          {Object.entries(PLANS).map(([key, p]) => <option key={key} value={key}>{p.label}</option>)}
        </select>
      </label>
      <Status message={null} error={error} loading={!data} onRetry={reload} />
      {data && result && (
        <>
          <Meter title="Database" used={data.databaseBytes} limit={limits.database} />
          <Meter title="Pictures and files" used={data.storageBytes} limit={limits.storage} />
          <p className="muted">{data.files} files for {data.items} items. {data.bigFiles ? `${data.bigFiles} are over 500 KB, about ${size(data.possibleSavings)} more than they need.` : 'No large files.'} Plan limits can change, so check your Supabase dashboard.</p>
          {data.largest.length > 0 && (
            <details>
              <summary>Largest files</summary>
              <ul>{data.largest.map((f) => <li key={f.name}>{f.name}: {size(f.bytes)}</li>)}</ul>
            </details>
          )}
          <h3>If you add more pictures</h3>
          <div className="fields">
            <label>New products<input type="number" min={0} value={products} onChange={(e) => setProducts(e.target.value)} /></label>
            <label>Pictures each<input type="number" min={0} value={each} onChange={(e) => setEach(e.target.value)} /></label>
          </div>
          <p>That adds about {size(result.added)}, for {size(result.after)} in total.{result.after > limits.storage && <strong className="error"> This is over the {limits.label} plan limit.</strong>} There is room for about {result.roomFor.toLocaleString()} more pictures.</p>
        </>
      )}
    </section>
  );
}
