'use strict';
// Stripe через обычные HTTP-запросы (без SDK), чтобы работало в Cloudflare Worker.
// Используются только Checkout Sessions, Charges и проверка подписи уведомлений.
const enc = new TextEncoder();

// Stripe принимает вложенные поля как line_items[0][price_data][currency]=usd
function form(obj, prefix, out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? prefix + '[' + k + ']' : k;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === 'object' ? form(x, key + '[' + i + ']', out) : out.append(key + '[' + i + ']', String(x))));
    else if (typeof v === 'object') form(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

function createStripe(secret, opt = {}) {
  const fetcher = opt.fetch || ((...a) => fetch(...a));
  const api = 'https://api.stripe.com/v1/';
  async function call(method, path, params, idem) {
    const headers = { authorization: 'Bearer ' + secret, 'stripe-version': '2025-03-31.basil' };
    let body;
    if (params) { headers['content-type'] = 'application/x-www-form-urlencoded'; body = form(params).toString(); }
    if (idem) headers['idempotency-key'] = idem;
    const r = await fetcher(api + path, { method, headers, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = Error('stripe-' + r.status); e.type = j.error && j.error.type; e.detail = j.error && [j.error.param, j.error.code, j.error.message].filter(Boolean).join(' | ').slice(0, 300); throw e; }
    return j;
  }
  return {
    checkout: { sessions: {
      create: (params, o) => call('POST', 'checkout/sessions', params, o && o.idempotencyKey),
      retrieve: id => call('GET', 'checkout/sessions/' + encodeURIComponent(id)),
      expire: id => call('POST', 'checkout/sessions/' + encodeURIComponent(id) + '/expire'),
    } },
    charges: { retrieve: id => call('GET', 'charges/' + encodeURIComponent(id)) },
  };
}

// Подпись уведомления: заголовок Stripe-Signature "t=…,v1=…", подписано "t.тело" ключом whsec_…
async function verifyWebhook(raw, header, secret, now = Date.now(), tolerance = 300) {
  const parts = Object.create(null), v1 = [];
  for (const kv of String(header || '').split(',')) { const [k, v] = kv.split('='); if (k === 'v1') v1.push(v); else if (k) parts[k] = v; }
  const t = Number(parts.t);
  if (!t || !v1.length) throw Error('signature');
  if (Math.abs(now / 1000 - t) > tolerance) throw Error('signature');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(t + '.' + raw)));
  const hex = [...mac].map(b => b.toString(16).padStart(2, '0')).join('');
  // сравнение без раннего выхода
  const ok = v1.some(s => s.length === hex.length && [...s].reduce((d, c, i) => d | (c.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
  if (!ok) throw Error('signature');
  return JSON.parse(raw);
}
module.exports = { createStripe, verifyWebhook, form };
