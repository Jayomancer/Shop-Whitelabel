import config from './_shop.js';
// Runs once a day by itself (vercel.json cron). Cancels confirmed orders nobody paid for and returns their stock.
// The database decides everything (switch, days, which orders), and nothing from the request is used,
// so an outside call can only do what the daily run would do anyway.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const url = String(process.env.SUPABASE_URL || config.supabaseUrl).replace(/\/+$/, ''), key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return res.status(500).json({ error: 'Not configured.' });
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'Not allowed.' });
  try {
    const r = await fetch(`${url}/rest/v1/rpc/release_unpaid_orders`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' });
    if (r.ok) {
      console.log(`release-orders: ${Number(await r.json())} released`);
      return res.status(200).json({ ok: true });
    }
    console.error(`release-orders: the database answered ${r.status}`);
  } catch (e) {
    console.error('release-orders: the database could not be reached', e);
  }
  return res.status(502).json({ ok: false });
}
