# Вход через Discord

Firebase не принимает Discord напрямую, поэтому вход идёт через маленький сервер на Cloudflare Workers:
`https://pixel-war-auth.arturhamina.workers.dev` (код — `worker.js`).

1. Сайт отправляет на `/begin` пропуск текущего игрока (ID token Firebase), сервер проверяет его и отдаёт ссылку.
2. `/start` уводит на страницу входа Discord, Discord возвращает на `/cb`.
3. Сервер узнаёт игрока Discord, связывает его с аккаунтом игры (хранилище KV `pixel-war-links`)
   и выдаёт пропуск Firebase на тот же аккаунт — ник, ходы и обоз сохраняются.

Настройки воркера: переменные `DISCORD_ID`, `FB_KEY`, `SITE`; секреты `DISCORD_SECRET`, `SA_JSON`
(ключ сервисного аккаунта Firebase); привязка KV `LINKS`. Секреты в репозитории не хранятся.
