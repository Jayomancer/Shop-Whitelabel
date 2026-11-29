// Shopper self-service: look up, edit or cancel an order that staff have not started yet.
// The database functions only allow it while the order is still pending; everything is checked there.
import { dbRateLimit } from './_guard.js';
import { sendAlert } from './_notify.js';

const json = (res, status, body) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);
const clean = (v, max) => String(v == null ? '' : v).replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'Method not allowed.' }); }
  const norm = (v) => String(v || '').trim().replace(/\/+$/, '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const allowed = String(process.env.PUBLIC_STORE_ORIGIN || '').split(',').map(norm).filter(Boolean);
  if (host) allowed.push(norm('https://' + host));
  const origin = norm(req.headers.origin);
  if (!origin || !allowed.includes(origin)) return json(res, 403, { error: 'Request origin is not allowed.' });
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return json(res, 415, { error: 'Unsupported request type.' });

  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return json(res, 500, { error: 'This service is temporarily unavailable.' });

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const action = clean(b.action, 10);
  const orderNo = clean(b.order_no, 80), phone = clean(b.phone, 40);
  if (!['lookup', 'cancel', 'edit'].includes(action) || orderNo.length < 4 || phone.length < 5) return json(res, 400, { error: 'Please check your order number and phone number.' });

  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  // Guessing order numbers is the main risk here, so the limit is tight.
  if (await dbRateLimit({ url, key, bucket: 'ordermod', ip, rules: [{ windowSec: 60, max: 8 }, { windowSec: 3600, max: 40 }] })) {
    return json(res, 429, { error: 'Too many attempts. Please wait a few minutes and try again.' });
  }
  try {
    const fl = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/app_feature_flags?key=eq.ordermods&select=enabled&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (fl.ok) { const rows = await fl.json().catch(() => []); if (rows && rows[0] && rows[0].enabled === false) return json(res, 503, { error: 'Order changes are turned off. Please message us.' }); }
  } catch (_) { /* fail open */ }

  const call = async (fn, args) => {
    const r = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(args) });
    const data = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = data && data.code === 'P0001' && typeof data.message === 'string' ? data.message.slice(0, 220)
        : (r.status === 404 ? 'This feature is not set up yet.' : 'We could not do that right now. Please try again.');
      return { error: msg, status: r.status === 404 ? 503 : 400 };
    }
    return { data };
  };

  if (action === 'lookup') {
    const r = await call('shopper_order_lookup', { p_order_no: orderNo, p_phone: phone });
    return r.error ? json(res, r.status, { error: r.error }) : json(res, 200, r.data);
  }
  if (action === 'cancel') {
    const r = await call('shopper_cancel_order', { p_order_no: orderNo, p_phone: phone });
    if (r.error) return json(res, r.status, { error: r.error });
    await sendAlert({ url, key, subject: `Order ${orderNo} was cancelled by the customer`, rows: [['Order', orderNo], ['Customer', r.data && r.data.customer_name], ['Phone', phone]], link: `https://${host}/` });
    return json(res, 200, { ok: true });
  }
  const items = Array.isArray(b.items) ? b.items.slice(0, 60).map((i) => ({ id: clean(i && i.id, 64), quantity: Number(i && i.quantity) })) : [];
  if (!items.length || items.some((i) => !i.id || !Number.isInteger(i.quantity))) return json(res, 400, { error: 'Please check the quantities.' });
  const r = await call('shopper_edit_order', { p_order_no: orderNo, p_phone: phone, p_items: items, p_address: clean(b.address, 500), p_notes: clean(b.notes, 500) || null });
  if (r.error) return json(res, r.status, { error: r.error });
  await sendAlert({ url, key, subject: `Order ${orderNo} was edited by the customer`, rows: [['Order', orderNo], ['Customer', r.data && r.data.customer_name], ['New total', r.data && r.data.total], ['Changes', r.data && r.data.changes], ['Address', clean(b.address, 500)]], link: `https://${host}/` });
  return json(res, 200, { ok: true, total: r.data && r.data.total });
}
