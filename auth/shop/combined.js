// Один Cloudflare Worker «pixel-war-auth»: вход через Discord и тревоги (worker.js) + магазин (shop-worker.js).
// Магазину нужен тот же ключ сервисного аккаунта SA_JSON, что уже лежит в секретах входа.
import auth from '../worker.js';
import { makeHandler } from './shop-worker.js';
const shop = makeHandler();
const SHOP = new Set(['/checkout', '/verify', '/use', '/accept', '/webhook', '/status']);
export default {
  fetch(req, env, ctx) {
    return SHOP.has(new URL(req.url).pathname) ? shop(req, env) : auth.fetch(req, env, ctx);
  }
};
