import config from './_shop.js';
// Runs once a day by itself (vercel.json cron). Free Supabase projects are paused after about a week
// without use, so this reads one public row. It uses the public key only, so it needs no setup and
// shows nothing a visitor cannot already see.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const base = String(process.env.SUPABASE_URL || config.supabaseUrl).replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY || config.supabaseAnonKey;
  try {
    const r = await fetch(`${base}/rest/v1/public_store_products?select=sku&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (r.ok) return res.status(200).json({ ok: true });
    console.error(`keep-awake: the database answered ${r.status}`);
  } catch (e) {
    console.error('keep-awake: the database could not be reached', e);
  }
  return res.status(502).json({ ok: false });
}
