import { useEffect, useState, type FormEvent } from 'react';
import { answered, DISCLAIMER, QUESTIONS, type Profile } from '../../core/books';
import { loadBooks, saveProfile } from '../../data/books';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';
import { DateInput } from '../../ui/DateInput';

type TextKey = 'regName' | 'tin' | 'branch' | 'atpNo' | 'seriesFrom' | 'seriesTo' | 'atpValid';

export function Tax() {
  const { data, error, reload } = useLoad(loadBooks);
  const { busy, message, run } = useAction();
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    if (data) setProfile((p) => p ?? data.profile);
  }, [data]);

  if (!profile) return <Status message={null} error={error} loading onRetry={reload} />;
  const progress = answered(profile);
  const input = (key: TextKey, label: string, max: number) => (
    <label>{label}<input maxLength={max} value={profile[key]} onChange={(e) => setProfile({ ...profile, [key]: e.target.value.replace(/[<>]/g, '') })} /></label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => saveProfile(profile), 'Saved.');
  };

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Tax setup (BIR), beta</h2>
      <p className="muted">{DISCLAIMER}</p>
      <p><strong>{progress.done} of {progress.total} answered.</strong></p>
      <fieldset className="stack">
        <legend>Business identity, as on your Certificate of Registration</legend>
        {input('regName', 'Registered name', 120)}
        <div className="fields">{input('tin', 'TIN', 20)}{input('branch', 'Branch code', 6)}</div>
      </fieldset>
      <fieldset className="stack">
        <legend>Your invoice booklet (ATP)</legend>
        <div className="fields">
          {input('atpNo', 'ATP number', 40)}
          {input('seriesFrom', 'Numbers from', 20)}
          {input('seriesTo', 'Numbers to', 20)}
          <label>Valid until<DateInput value={profile.atpValid} onChange={(day) => setProfile({ ...profile, atpValid: day })} /></label>
        </div>
      </fieldset>
      {QUESTIONS.map((q) => (
        <label key={q.id}>
          {q.title}
          <select value={profile.q[q.id] ?? ''} onChange={(e) => setProfile({ ...profile, q: { ...profile.q, [q.id]: e.target.value } })}>
            <option value="">Choose…</option>
            {q.options.map((o) => <option key={o}>{o}</option>)}
          </select>
          <small className="muted">{q.why}</small>
        </label>
      ))}
      <label>Notes for your accountant<textarea rows={3} maxLength={1500} value={profile.notes} onChange={(e) => setProfile({ ...profile, notes: e.target.value.replace(/[<>]/g, '') })} /></label>
      <Status message={message} />
      <div className="actions"><button className="primary" disabled={busy}>Save</button></div>
    </form>
  );
}
