import { FEATURES, FEATURE_KEYS } from '../core/features';
import { Banner } from '../ui/Banner';

const STEPS = [
  { step: 2, title: 'Step 2: daily work' },
  { step: 3, title: 'Step 3: selling online' },
  { step: 4, title: 'Step 4: the rest' },
] as const;

export function Home() {
  return (
    <>
      <Banner title="Home">The new TypeScript version is being built. Daily work screens are ready to test.</Banner>
      <div className="grid">
        {STEPS.map(({ step, title }) => (
          <section className="card" key={step}>
            <h2>{title}</h2>
            <ul>
              {FEATURE_KEYS.filter((k) => FEATURES[k].step === step).map((k) => (
                <li key={k}>
                  <span>{FEATURES[k].label}</span>
                  <span className={FEATURES[k].ready ? 'tag ready' : 'tag'}>{FEATURES[k].ready ? 'Ready' : 'Not moved yet'}</span>
                </li>
              ))}
              {step === 4 && (
                <li>
                  <span>Customers, expenses, reports, consignment, admin</span>
                  <span className="tag">Not moved yet</span>
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
