// Public "Notify me when back in stock" sign-up. Validated here, then written with the server key.
import { dbRateLimit } from './_guard.js';

const json = (res, status, body) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);
const clean = (v, max) => String(v == null ? '' : v).replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'Method not allowed.' }); }
  const norm = (v) => String(v || '').trim().replace(/\/+$/, '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const allowed = String(process.env.PUBLIC_STORE_ORIGIN || '').split(',').map(norm).filter(Boolean);
  if (host) allowed.push(norm('https://' + host));
  if (!allowed.includes(norm(req.headers.origin))) return json(res, 403, { error: 'Request origin is not allowed.' });
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return json(res, 415, { error: 'Unsupported request type.' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (clean(b.honeypot, 50)) return json(res, 200, { ok: true }); // silently ignore bots

  const sku = clean(b.sku, 60), contact = clean(b.contact, 160);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
  const digits = contact.replace(/\D/g, '');
  const isPhone = !isEmail && /^[0-9+()\-\s]+$/.test(contact) && digits.length >= 7 && digits.length <= 15;
  if (!sku || (!isEmail && !isPhone)) return json(res, 400, { error: 'Please enter a valid email or mobile number.' });

  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return json(res, 500, { error: 'This service is temporarily unavailable.' });
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (await dbRateLimit({ url, key, bucket: 'notifyme', ip, rules: [{ windowSec: 60, max: 4 }, { windowSec: 3600, max: 20 }] })) return json(res, 429, { error: 'Too many requests. Please try again later.' });

  const H = { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' };
  try {
    const fl = await fetch(`${url}/rest/v1/app_feature_flags?key=eq.wishlist&select=enabled&limit=1`, { headers: H });
    if (fl.ok) { const rows = await fl.json().catch(() => []); if (rows && rows[0] && rows[0].enabled === false) return json(res, 503, { error: 'This is turned off right now.' }); }
  } catch (_) { /* fail open */ }
  // The item must exist, and only sold-out items take sign-ups.
  const ir = await fetch(`${url}/rest/v1/inventory?sku=eq.${encodeURIComponent(sku)}&select=sku,name,stock&limit=1`, { headers: H });
  const item = ir.ok ? (await ir.json().catch(() => []))[0] : null;
  if (!item) return json(res, 404, { error: 'We could not find that item.' });
  if ((Number(item.stock) || 0) > 0) return json(res, 200, { ok: true, inStock: true });

  const r = await fetch(`${url}/rest/v1/stock_alerts?on_conflict=sku,contact`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ sku: item.sku, item_name: clean(item.name, 160), contact, contact_type: isEmail ? 'email' : 'phone' }) });
  if (!r.ok) {
    console.error('stock_alerts insert failed', r.status, (await r.text()).slice(0, 200));
    return json(res, r.status === 404 ? 503 : 500, { error: r.status === 404 ? 'This feature is not set up yet.' : 'We could not save that. Please try again.' });
  }
  return json(res, 200, { ok: true });
}
