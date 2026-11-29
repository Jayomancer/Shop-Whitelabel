import { useState, type FormEvent } from 'react';
import shop from '@shop';
import { signInEmail } from '../core/format';
import { supabase } from '../data/supabase';

export function Login() {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email: signInEmail(name, shop.usernameDomain), password });
    if (error) setError(error.message === 'Invalid login credentials' ? 'Incorrect email, username or password.' : error.message);
    setBusy(false);
  }

  return (
    <main className="signin">
      <form className="card narrow" onSubmit={submit}>
        <img src={shop.logo} alt="" />
        <h1>{shop.name}</h1>
        <p className="muted">{shop.tagline}</p>
        <label>
          Email or username
          <input autoComplete="username" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Password
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="accent" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
