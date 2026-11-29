import config from './_shop.js';
// Email alerts for new orders and trade offers, sent with Resend (https://resend.com).
// Vercel environment variables:
//   RESEND_API_KEY   the key from your Resend account            (required, alerts stay off without it)
//   ALERT_EMAIL_TO   who gets the alerts; separate several with commas   (required)
//   ALERT_FROM       optional sender, e.g. "My Shop <alerts@yourdomain.com>".
//                    Without a verified domain Resend only allows its test sender, which can email YOUR OWN
//                    Resend login address, so use that address in ALERT_EMAIL_TO until you add a domain.
//   SHOP_NAME        optional, shown in the subject; defaults to the name in shop.config.js
// A failed email never blocks an order or trade offer. The superadmin "Email alerts" switch can turn it off.
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const peso = (n) => new Intl.NumberFormat(config.locale, { style: 'currency', currency: config.currency }).format(Number(n) || 0);

export function alertsConfigured() {
  return !!(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_TO);
}

async function flagOn(url, key) {
  try {
    const r = await fetch(`${String(url).replace(/\/+$/, '')}/rest/v1/app_feature_flags?key=eq.alerts&select=enabled&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' } });
    if (!r.ok) return true;
    const rows = await r.json();
    return !(rows && rows[0] && rows[0].enabled === false);
  } catch (_) { return true; }
}

export async function sendAlert({ url, key, subject, rows, link, force, to: toOverride, footer, linkText }) {
  try {
    if (!alertsConfigured()) return { ok: false, reason: 'not-configured' };
    if (!force && url && key && !(await flagOn(url, key))) return { ok: false, reason: 'off' };
    const shop = process.env.SHOP_NAME || config.shopName;
    const to = (toOverride && toOverride.length ? toOverride : String(process.env.ALERT_EMAIL_TO).split(',')).map((x) => x.trim()).filter(Boolean).slice(0, 5);
    const html = `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;color:${config.theme.primaryDark}">
<h2 style="margin:0 0 12px;font-size:18px">${esc(subject)}</h2>
<table style="border-collapse:collapse;width:100%;font-size:14px">${rows.filter((r) => r && r[1] !== '' && r[1] != null).map((r) => `<tr><td style="padding:6px 10px 6px 0;color:#64748b;vertical-align:top;white-space:nowrap">${esc(r[0])}</td><td style="padding:6px 0;font-weight:600;white-space:pre-wrap">${esc(r[1])}</td></tr>`).join('')}</table>
${link ? `<p style="margin-top:16px"><a href="${esc(link)}" style="background:${config.theme.primary};color:#fff;text-decoration:none;font-weight:800;padding:10px 16px;border-radius:10px;display:inline-block">Open ${esc(shop)}</a></p>` : ''}
<p style="margin-top:18px;font-size:12px;color:#94a3b8">${esc(footer || 'You get this because email alerts are on. Turn them off under Admin → Feature switches.')}</p></div>`;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: ctl.signal,
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.ALERT_FROM || `${shop} <onboarding@resend.dev>`, to, subject: `${subject} · ${shop}`.slice(0, 200), html }),
    });
    clearTimeout(t);
    if (!r.ok) { console.error('alert email failed', r.status, (await r.text()).slice(0, 200)); return { ok: false, reason: 'send-failed', status: r.status }; }
    return { ok: true };
  } catch (e) {
    console.error('alert email error', e && e.message);
    return { ok: false, reason: 'error' };
  }
}

export { peso };
