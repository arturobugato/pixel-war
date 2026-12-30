// Напоминания о турнире. Сеть этот файл не трогает: только показывает уведомление, которое прислал сервер (без текста внутри).
const EN = /[?&]l=en/.test(self.location.search), T0 = Date.UTC(2027, 0, 3, 17);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  const soon = Date.now() < T0 - 3e5, test = Date.now() < T0 - 2 * 36e5;
  const [title, body] = EN
    ? test ? ['Battle for Europe', 'Reminders are on. We will call you an hour before the start.'] : soon ? ['Battle for Europe: one hour left', 'It starts at ' + new Date(T0).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }) + '. Get your army ready.'] : ['The Battle for Europe has begun!', 'Everyone has 50 moves and 3 bombs. Come in!']
    : test ? ['Битва за Европу', 'Напоминание включено. Позовём за час до старта.'] : soon ? ['Битва за Европу: остался час', 'Начало в ' + new Date(T0).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) + '. Готовь армию.'] : ['Битва за Европу началась!', 'У всех по 50 ходов и 3 бомбы. Заходи!'];
  e.waitUntil(self.registration.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'eu-start', renotify: true, requireInteraction: !test, vibrate: [200, 100, 200], data: '/' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(L => { const c = L.find(x => new URL(x.url).origin === self.location.origin); return c ? c.focus() : self.clients.openWindow('/'); }));
});
