// Один Cloudflare Worker «pixel-war-auth»: вход через Discord и тревоги (worker.js) + магазин (shop-worker.js).
// Магазину нужен тот же ключ сервисного аккаунта SA_JSON, что уже лежит в секретах входа.
import { makeAuth } from '../../wargame/sitebuild/discord/worker.js';
import { makeHandler } from './shop-worker.js';
import { makeNick } from './nick-worker.js';
import { makeDc, afterLogin } from './discord-bonus.js';
const shop = makeHandler(), nick = makeNick(), dc = makeDc(), auth = makeAuth({ afterLogin });
const SHOP = new Set(['/checkout', '/verify', '/use', '/accept', '/webhook', '/status']);
export default {
  fetch(req, env, ctx) {
    if (new URL(req.url).pathname === '/nick') return nick(req, env);
    if (new URL(req.url).pathname === '/dc') return dc(req, env);
    return SHOP.has(new URL(req.url).pathname) ? shop(req, env) : auth.fetch(req, env, ctx);
  }
};
