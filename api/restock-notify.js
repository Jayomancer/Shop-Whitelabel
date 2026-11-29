import config from '../shop.config.js';
// Checks which waiting shoppers have an item that is back in stock, emails the shop a list,
// and emails the shoppers themselves when a verified sender domain is set up (ALERT_FROM).
// Runs once a day by itself (vercel.json cron) and when staff press "Check restocks now".
import { sendAlert, alertsConfigured } from './_notify.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, ''), key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return res.status(500).json({ error: 'Not configured.' });
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  let allowedCaller = !!process.env.CRON_SECRET && token === process.env.CRON_SECRET;
  if (!allowedCaller && token) {
    const anon = process.env.SUPABASE_ANON_KEY || config.supabaseAnonKey;
    try { const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } }); allowedCaller = u.ok; } catch (_) { /* no */ }
  }
  if (!allowedCaller) return res.status(401).json({ error: 'Not allowed.' });

  const H = { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' };
  try {
    const fl = await fetch(`${url}/rest/v1/app_feature_flags?key=eq.wishlist&select=enabled&limit=1`, { headers: H });
    if (fl.ok) { const rows = await fl.json().catch(() => []); if (rows && rows[0] && rows[0].enabled === false) return res.status(200).json({ ok: true, skipped: 'off' }); }
  } catch (_) { /* fail open */ }

  const wr = await fetch(`${url}/rest/v1/stock_alerts?notified_at=is.null&select=id,sku,item_name,contact,contact_type&limit=500`, { headers: H });
  if (!wr.ok) return res.status(200).json({ ok: false, message: 'The wish-list SQL has not been run yet.' });
  const waiting = await wr.json().catch(() => []);
  if (!waiting.length) return res.status(200).json({ ok: true, waiting: 0, message: 'Nobody is waiting for an item.' });

  const skus = [...new Set(waiting.map((w) => w.sku))];
  const ir = await fetch(`${url}/rest/v1/inventory?sku=in.(${skus.map((s) => `"${String(s).replace(/"/g, '')}"`).join(',')})&select=sku,name,stock`, { headers: H });
  const inv = ir.ok ? await ir.json().catch(() => []) : [];
  const back = new Map(inv.filter((i) => (Number(i.stock) || 0) > 0).map((i) => [String(i.sku), i]));
  const ready = waiting.filter((w) => back.has(String(w.sku)));
  if (!ready.length) return res.status(200).json({ ok: true, waiting: waiting.length, ready: 0, message: 'Nothing waiting is back in stock yet.' });

  const origin = process.env.PUBLIC_STORE_ORIGIN ? String(process.env.PUBLIC_STORE_ORIGIN).split(',')[0].trim().replace(/\/+$/, '') : '';
  const canMailShoppers = !!(process.env.RESEND_API_KEY && process.env.ALERT_FROM);
  let mailed = 0;
  const bySku = new Map();
  ready.forEach((w) => { (bySku.get(w.sku) || bySku.set(w.sku, []).get(w.sku)).push(w); });

  if (alertsConfigured()) {
    const lines = [...bySku].map(([sku, list]) => `${(back.get(String(sku)) || {}).name || sku} (${sku}), ${list.length} waiting:\n${list.map((w) => '  ' + w.contact).join('\n')}`).join('\n\n');
    await sendAlert({ url, key, subject: `Back in stock: ${bySku.size} item${bySku.size > 1 ? 's' : ''} with shoppers waiting`, rows: [['Message these shoppers', lines]], link: origin || undefined });
  }
  if (canMailShoppers) {
    for (const w of ready.filter((x) => x.contact_type === 'email')) {
      const it = back.get(String(w.sku));
      const r = await sendAlert({ url, key, force: true, to: [w.contact], subject: `${it.name} is back in stock`, rows: [['Good news', `${it.name} is available again. Grab it before it sells out.`]], link: origin ? `${origin}/share/${encodeURIComponent(w.sku)}` : undefined, footer: 'You asked us to tell you when this item came back. This is a one-time message.' });
      if (r.ok) mailed++;
    }
  }
  // Mark everyone as handled so nobody is told twice (phone sign-ups are handled by the shop from the email list).
  await fetch(`${url}/rest/v1/stock_alerts?id=in.(${ready.map((w) => w.id).join(',')})`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ notified_at: new Date().toISOString() }) });
  return res.status(200).json({ ok: true, waiting: waiting.length, ready: ready.length, emailedShoppers: mailed, shopEmailed: alertsConfigured() });
}
