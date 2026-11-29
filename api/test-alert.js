import config from '../shop.config.js';
// POST /api/test-alert  (staff only): sends a test alert email so you can check the email set-up.
import { sendAlert, alertsConfigured } from './_notify.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Please sign in first.' });
  const url = String(process.env.SUPABASE_URL || config.supabaseUrl).replace(/\/+$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || config.supabaseAnonKey;
  try {
    const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
    if (!u.ok) return res.status(401).json({ error: 'Please sign in again.' });
  } catch (_) { return res.status(401).json({ error: 'Please sign in again.' }); }
  if (!alertsConfigured()) return res.status(200).json({ ok: false, reason: 'not-configured', message: 'Email alerts are not set up yet. Add RESEND_API_KEY and ALERT_EMAIL_TO in Vercel (Settings → Environment Variables), then redeploy.' });
  const r = await sendAlert({ subject: 'Test alert', rows: [['Message', 'If you can read this, order and trade offer alerts are working.']], force: true });
  return res.status(200).json(r.ok ? { ok: true, message: 'Test email sent. Check your inbox (and spam).' } : { ok: false, reason: r.reason, message: r.status === 403 || r.status === 422 ? 'Resend refused the email. With the test sender, ALERT_EMAIL_TO must be the same email you used to sign up to Resend.' : 'The email could not be sent. Check the key in Vercel.' });
}
