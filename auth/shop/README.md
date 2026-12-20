# Магазин «Пиксельной войны» — как включить оплату

Сейчас оплата **выключена**: в `config.js` стоит `PIXWAR_SHOP = { endpoint: '', live: false }`.
Игра при этом работает как раньше, а эффекты покупок (если они есть в базе) у всех считаются одинаково.

## Тестовые платежи (деньги не списываются)
1. Stripe: зарегистрироваться, оставить режим **Test**, взять `sk_test_…`.
2. Cloudflare: `npx wrangler deploy` в этой папке; ввести секреты `STRIPE_SECRET_KEY`, `SA_JSON`.
3. Stripe → Developers → Webhooks → адрес `https://pixel-war-shop.<аккаунт>.workers.dev/webhook`, события:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
   `checkout.session.expired`, `charge.refunded`, `charge.dispute.created`. Секрет `whsec_…` → `STRIPE_WEBHOOK_SECRET`.
4. В `wrangler.toml` вписать `TEST_UID` (свой uid) и задеплоить снова.
5. Правила Firestore: добавить блок магазина из `rules/firestore.rules` (пять строк `shop…V1`).
6. В `config.js` сайта: `endpoint: 'https://pixel-war-shop.<аккаунт>.workers.dev', live: false`.
7. Оплатить тестовой картой 4242 4242 4242 4242.

## Настоящие платежи
Stripe: активировать аккаунт (данные, банк, налоги/VAT для Финляндии), политика возвратов и условия на сайте.
Затем `sk_live_…`, новый live‑webhook с новым `whsec_…`, `PAYMENTS_MODE = "live"`, в `config.js` — `live: true`.

## Проверки
`node --test ../tests/payments.test.cjs` и `node --test ../tests/worker.test.mjs` (нужна сборка `build/shop-worker.mjs`).
