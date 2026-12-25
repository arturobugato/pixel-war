// Подарки участникам Discord-сервера игры. Кто на сервере, говорит сам Discord: игрок при входе через Discord разрешает
// узнать, состоит ли он на НАШЕМ сервере (разрешение guilds.members.read). Список других серверов мы не запрашиваем.
//   привязал Discord — отметка link (игра даёт 50 жетонов);
//   состоит на сервере — отметка srv, один раз: 50 ходов в текущий сезон и рамка «Discord» навсегда (редкий ящик даёт игра);
//   раз в неделю, пока на сервере, — отметка wk (игра даёт сухпаёк).
// Отметки лежат в кошельке игрока (shopWalletV1/<uid>.dc), ходы и рамка — в книге покупок, по ней все одинаково считают карту.
import S from './catalog.js';
import { seasonAt } from './service.js';
import { createFirestore } from './firestore-rest.js';
import { userFrom } from './shop-worker.js';

export const DC_ENERGY = 50, DC_WEEK = 7 * 864e5;
const API = 'https://discord.com/api';

// true — на сервере, false — нет, null — Discord не ответил или разрешения нет
export async function inGuild(env, access, fetcher) {
  const r = await fetcher(API + '/users/@me/guilds/' + env.DISCORD_GUILD + '/member', { headers: { authorization: 'Bearer ' + access } });
  if (r.ok) return true; if (r.status === 404) return false; return null;
}
export async function bonus(db, uid, member, now) {
  return db.runTransaction(async tx => {
    const wr = db.doc('shopWalletV1/' + uid), br = db.doc('shopEffectsV1/' + uid);
    const [w0, b0] = await Promise.all([tx.get(wr), tx.get(br)]);
    const w = w0.data() || S.initial(), b = b0.data() || S.empty(uid), d = { link: 0, srv: 0, wk: 0, wt: 0, ...(w.dc || {}) }, got = [];
    let book = false;
    if (!d.link) { d.link = now; got.push('link'); }
    if (member === true && !d.srv) {
      const s = await seasonAt(tx, db, now);
      if (s && now >= s.start && now < s.start + 7 * 864e5) b.drops.push({ kind: 'energy', qty: DC_ENERGY, at: Math.max(s.start, now - 30000), start: s.start, n: s.n, src: 'dc' });
      else w.energy = (w.energy || 0) + DC_ENERGY; // между сезонами ходы ждут в резерве
      b.periods.push({ k: 'lookdc', from: now, to: S.FOREVER }); book = true;
      d.srv = now; d.wt = now; got.push('srv');
    } else if (member === true && now - d.wt >= DC_WEEK) { d.wk++; d.wt = now; got.push('week'); }
    if (typeof member === 'boolean') { d.m = member; d.t = now; }
    w.dc = d; tx.set(wr, w); if (book) tx.set(br, b);
    return { ...d, got };
  });
}
// пропуск Discord живёт неделю; храним его, чтобы раз в неделю проверить участие без нового входа
export const keepToken = (env, uid, tok, now) => env.LINKS.put('rt:' + uid, JSON.stringify({ a: tok.access_token, e: now + (tok.expires_in || 604800) * 1000, r: tok.refresh_token || '' }), { expirationTtl: 60 * 86400 });

export function makeDc(deps = {}) {
  return async function handle(req, env) {
    const fetcher = deps.fetch || ((...a) => fetch(...a)), clock = deps.clock || Date.now, origin = new URL(env.SITE).origin;
    const cors = req.headers.get('origin') === origin ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST,OPTIONS', vary: 'origin' } : {};
    const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST' || !cors.vary) return out({ error: 'request' }, 405);
    if (!env.DISCORD_GUILD) return out({ error: 'off' }, 503);
    try {
      const who = await (deps.user || userFrom)(env, req, fetcher); if (!who || !who.member) return out({ error: 'login' }, 401);
      const raw = await env.LINKS.get('rt:' + who.uid); if (!raw) return out({ need: 'auth' });
      let t = JSON.parse(raw); const now = clock();
      if (now > t.e - 60000) {
        const r = t.r ? await fetcher(API + '/oauth2/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.r, client_id: env.DISCORD_ID, client_secret: String(env.DISCORD_SECRET).trim() }) }) : null;
        if (!r || !r.ok) { if (r && r.status >= 500) return out({ error: 'discord' }, 502); await env.LINKS.delete('rt:' + who.uid); return out({ need: 'auth' }); }
        const j = await r.json(); await keepToken(env, who.uid, j, now); t = { a: j.access_token };
      }
      const m = await inGuild(env, t.a, fetcher);
      if (m === null) { await env.LINKS.delete('rt:' + who.uid); return out({ need: 'auth' }); }
      return out({ ok: true, member: m, dc: await bonus(deps.db || createFirestore(env.SA_JSON, { fetch: fetcher }), who.uid, m, now) });
    } catch (e) { return out({ error: 'server' }, 500); }
  };
}
// после входа через Discord (/cb): запомнить пропуск и сразу выдать положенное. Ошибка здесь вход не ломает
export async function afterLogin(env, uid, tok, fetcher = (...a) => fetch(...a), now = Date.now(), db) {
  if (!env.DISCORD_GUILD || !/guilds\.members\.read/.test(String(tok.scope || ''))) return null;
  try {
    await keepToken(env, uid, tok, now);
    return await bonus(db || createFirestore(env.SA_JSON, { fetch: fetcher }), uid, await inGuild(env, tok.access_token, fetcher), now);
  } catch (e) { return null; }
}
