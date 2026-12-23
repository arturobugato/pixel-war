// Ники без повторов. GET /nick?n=… — свободен ли; POST /nick {n} с пропуском игрока — занять.
// nickV1/<отпечаток> = { u, n, t } — кто держит ник; names/<uid> — сам ник. Обе записи меняются одной транзакцией,
// а правила базы не дают браузеру менять ник напрямую, поэтому обойти проверку нельзя.
// Владелец игры: POST {act, u, n} — reset (сбросить и запереть, старый ник освобождается), allow (отпереть), give (поставить ник).
import { createFirestore } from './firestore-rest.js';
import { userFrom } from './shop-worker.js';
import { cleanName, nameFault, nickKey } from '../../wargame/sitebuild/nick.js';

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const nickId = async n => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nickKey(n)))).slice(0, 40);
let seeded = false;
// один раз заносим уже существующие ники: при повторе держит тот, кто взял раньше
async function seed(db) {
  if (seeded) return;
  if ((await db.doc('nickV1/_seed').get()).exists) { seeded = true; return; }
  const all = (await db.list('names')).filter(x => typeof x.data.n === 'string' && nickKey(x.data.n)).sort((a, b) => (a.data.t || 0) - (b.data.t || 0));
  for (const x of all) {
    const id = await nickId(x.data.n);
    await db.runTransaction(async tx => { const r = db.doc('nickV1/' + id); if (!(await tx.get(r)).exists) tx.create(r, { u: x.id, n: x.data.n, t: x.data.t || 0 }); });
  }
  await db.doc('nickV1/_seed').set({ t: Date.now(), n: all.length }); seeded = true;
}
async function rule(db, act, uid, n) {
  if (!['reset', 'allow', 'give'].includes(act) || !/^[\w-]{1,128}$/.test(uid)) return { error: 'request' };
  if (act === 'give') { const f = nameFault(n); if (f) return { error: f }; }
  const now = Date.now(), nid = act === 'give' ? await nickId(n) : '';
  return db.runTransaction(async tx => {
    const nr = db.doc('names/' + uid), cur = await tx.get(nr); if (!cur.exists) return { error: 'none' };
    const { mod, was, ...c } = cur.data();
    if (act === 'allow') { tx.set(nr, c); return { n: c.n }; }
    const kr = act === 'give' ? db.doc('nickV1/' + nid) : null, key = kr ? await tx.get(kr) : null;
    if (key && key.exists && key.data().u !== uid) {
      // ник числится за другим: забрать можно, только если тот сейчас играет уже под другим именем
      const h = await tx.get(db.doc('names/' + key.data().u));
      if (h.exists && nickKey(h.data().n) === nickKey(n)) return { error: 'taken' };
    }
    const oldId = c.n ? await nickId(c.n) : '';
    if (oldId && oldId !== nid) { const or = db.doc('nickV1/' + oldId), o = await tx.get(or); if (o.exists && o.data().u === uid) tx.delete(or); }
    if (act === 'give') { tx.set(kr, { u: uid, n, t: now }); tx.set(nr, { ...c, n, t: now }); return { n }; }
    const z = 'Игрок ' + (1000 + Math.floor(Math.random() * 9000));
    tx.set(nr, { ...c, n: z, t: now, m: '', mod: true, was: mod ? was || '' : c.n }); return { n: z, was: mod ? was || '' : c.n };
  });
}
export function makeNick(deps = {}) {
  return async function handle(req, env) {
    const fetcher = deps.fetch || ((...a) => fetch(...a)), url = new URL(req.url), origin = new URL(env.SITE).origin;
    const cors = req.headers.get('origin') === origin ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-max-age': '86400', vary: 'origin' } : {};
    const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const db = deps.db || createFirestore(env.SA_JSON, { fetch: fetcher });
    try {
      if (req.method === 'GET') {
        const n = cleanName(url.searchParams.get('n')), f = nameFault(n); if (f) return out({ free: false, error: f });
        await seed(db); const k = await db.doc('nickV1/' + await nickId(n)).get(), u = url.searchParams.get('u');
        return out({ free: !k.exists, ...(u ? { mine: k.exists && k.data().u === u } : {}) });
      }
      if (req.method !== 'POST') return out({ error: 'request' }, 405);
      const who = await (deps.user || userFrom)(env, req, fetcher); if (!who || !who.member) return out({ error: 'member' }, 401);
      const body = await req.json().catch(() => ({}));
      if (body.act) {
        if (!who.owner) return out({ error: 'owner' }, 403);
        await seed(db); const r = await rule(db, String(body.act), String(body.u || ''), cleanName(body.n));
        return r.error ? out(r, r.error === 'taken' ? 409 : 400) : out({ ok: true, ...r });
      }
      const n = cleanName(body.n), f = nameFault(n); if (f) return out({ error: f }, 400);
      await seed(db);
      const id = await nickId(n), now = Date.now();
      const err = await db.runTransaction(async tx => {
        const nr = db.doc('names/' + who.uid), kr = db.doc('nickV1/' + id), cur = await tx.get(nr), key = await tx.get(kr), c = cur.exists ? cur.data() : null;
        if (c && c.mod) return 'mod';
        if (key.exists && key.data().u !== who.uid) return 'taken';
        if (c && c.n === n && key.exists) return '';
        if (c && now - (c.t || 0) < 4000) return 'slow';
        const oldId = c && c.n ? await nickId(c.n) : '';
        if (oldId && oldId !== id) { const or = db.doc('nickV1/' + oldId), o = await tx.get(or); if (o.exists && o.data().u === who.uid) tx.delete(or); }
        tx.set(kr, { u: who.uid, n, t: now });
        if (c) tx.update(nr, { n, t: now }); else tx.create(nr, { n, t: now });
        return '';
      });
      return err ? out({ error: err }, err === 'taken' ? 409 : 400) : out({ ok: true, n });
    } catch (e) { return out({ error: 'server' }, 500); }
  };
}
