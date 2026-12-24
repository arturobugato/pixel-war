// Пиксельная война — сервер магазина (Cloudflare Worker).
// Маршруты: POST /checkout, /verify, /use — от сайта с пропуском игрока; POST /webhook — от Stripe.
// Переменные: SITE (адрес сайта со слешем), FB_KEY (публичный ключ Firebase), PAYMENTS_MODE (test|live),
//   TEST_UID (в тестовом режиме платить может только этот игрок).
// Секреты: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SA_JSON (ключ сервисного аккаунта Firebase).
// Выдача покупок идёт только через транзакцию settle после проверки сессии Stripe — страница «успех» ничего не выдаёт.
import { createService, valid } from './service.js';
import { createFirestore } from './firestore-rest.js';
import { createStripe, verifyWebhook } from './stripe-rest.js';

const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const ERRS = ['request', 'closed', 'no-pass', 'expired', 'owned', 'unknown', 'empty', 'limit', 'season', 'pending', 'reconcile'];

// Пропуск игрока проверяет сам Firebase (accounts:lookup); из проверенного пропуска берём uid и способ входа.
export async function userFrom(env, req, fetcher) {
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!tok || tok.split('.').length !== 3) return null;
  const r = await fetcher('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(env.FB_KEY),
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: tok }) });
  if (!r.ok) return null;
  const j = await r.json(), u = j.users && j.users[0];
  if (!u || u.disabled) return null;
  let claims = {};
  try { claims = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return null; }
  if (claims.sub !== u.localId) return null;
  const member = !!((claims.firebase && claims.firebase.identities && claims.firebase.identities['google.com']) || typeof claims.dc === 'string');
  const owner = !!(env.OWNER && u.emailVerified && String(u.email || '').toLowerCase() === String(env.OWNER).toLowerCase());
  return { uid: u.localId, member, owner };
}

export function makeHandler(deps = {}) {
  return async function handle(req, env) {
    const fetcher = deps.fetch || ((...a) => fetch(...a));
    const url = new URL(req.url), origin = new URL(env.SITE).origin;
    const cors = req.headers.get('origin') === origin ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST,OPTIONS', vary: 'origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const mode = env.PAYMENTS_MODE, live = mode === 'live';
    const sk = (env.STRIPE_SECRET_KEY || '').trim();
    const ready = ['live', 'test'].includes(mode) && (live ? /^[sr]k_live_/ : /^[sr]k_test_/).test(sk) && !!env.SA_JSON;
    const testers = String(env.TEST_UID || '').split(',').map(s => s.trim()).filter(Boolean);
    const mkdb = () => deps.db || createFirestore(env.SA_JSON, { fetch: fetcher });
    // Настоящие продажи открыты там, где действует лимит взрывов: в сезоне shopRules или с момента SALES_FROM,
    // когда лимит включился в первом сезоне. Проверяющий может купить раньше.
    const saleOpen = async uid => {
      if (testers.includes(uid)) return true;
      if (!live) return false;
      const from = Number(env.SALES_FROM), at = deps.clock ? deps.clock() : Date.now();
      if (from > 0 && at >= from) return true;
      const s = (await mkdb().doc('game/pixelV2').get()).data();
      return !!s && s.shopRules === 1;
    };
    // сайт спрашивает, включена ли оплата: кнопки «Купить» оживают сами, как только ключи Stripe введены
    if (url.pathname === '/status' && req.method === 'GET') {
      const u = url.searchParams.get('u') || '';
      return json({ ready: ready && !!env.STRIPE_WEBHOOK_SECRET, live, open: ready && !!env.STRIPE_WEBHOOK_SECRET && await saleOpen(u).catch(() => false) }, 200, cors);
    }
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    if (!ready) return json({ error: 'config' }, 503, cors);
    const stripe = deps.stripe || createStripe(sk, { fetch: fetcher });
    const db = mkdb();
    const api = createService(db, stripe, env.SITE, live, deps.clock);

    if (url.pathname === '/webhook') {
      const raw = await req.text();
      let event;
      try { event = await verifyWebhook(raw, req.headers.get('stripe-signature'), (env.STRIPE_WEBHOOK_SECRET || '').trim(), deps.clock ? deps.clock() : Date.now()); }
      catch (e) { return new Response(null, { status: 400 }); }
      if (event.livemode !== live) return new Response(null, { status: 400 });
      const obj = event.data && event.data.object || {};
      try {
        let order = obj.metadata && obj.metadata.order;
        if (event.type === 'charge.dispute.created' && obj.charge) { const ch = await stripe.charges.retrieve(obj.charge); order = ch.metadata && ch.metadata.order; }
        if (!valid(order)) return new Response(null, { status: 200 });
        if (['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired'].includes(event.type)) {
          // данные сессии берём у Stripe заново, а не из тела уведомления
          const session = await stripe.checkout.sessions.retrieve(obj.id);
          await api.settle(order, session);
        }
        if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created')
          await db.collection('shopReviewV1').doc(event.id).set({ order, type: event.type, at: Date.now() });
        return new Response(null, { status: 200 });
      } catch (e) { return new Response(null, { status: 500 }); }
    }

    if (req.headers.get('origin') !== origin || !(req.headers.get('content-type') || '').startsWith('application/json')) return new Response(null, { status: 403 });
    const user = await userFrom(env, req, fetcher);
    if (!user) return json({ error: 'login' }, 401, cors);
    if (!user.member) return json({ error: 'login' }, 403, cors);
    if (!live && !testers.includes(user.uid)) return json({ error: 'tester' }, 403, cors);
    const body = await req.json().catch(() => ({}));
    try {
      if (url.pathname === '/checkout') {
        if (body.live !== live) return json({ error: 'config' }, 409, cors);
        if (!await saleOpen(user.uid)) return json({ error: 'config' }, 409, cors);
        return json(await api.checkout(user.uid, body.id, body.nonce), 200, cors);
      }
      if (url.pathname === '/verify') return json(await api.verify(user.uid, body.order, body.cancel === true), 200, cors);
      if (url.pathname === '/accept') return json(await api.accept(user.uid, body.order, body.start, body.keep === true), 200, cors);
      if (url.pathname === '/use') return json(await api.use(user.uid, body.kind, body.nonce, body.start), 200, cors);
      return new Response(null, { status: 404, headers: cors });
    } catch (e) {
      if (ERRS.includes(e.message)) return json({ error: e.message }, 409, cors);
      // в тестовом режиме (его видит только проверяющий) отдаём код причины: db-403, stripe-401…
      return json({ error: 'failed', ...(live ? {} : { why: String(e.message).slice(0, 80), type: e.type, detail: e.detail }) }, 500, cors);
    }
  };
}
export default { fetch: (req, env) => makeHandler()(req, env) };
