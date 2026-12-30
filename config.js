window.PIXWAR_FB = {
  apiKey: "AIzaSyBiDkdO9xzKsVjz5f9z57LBU2TgAE8bOK8",
  authDomain: "pixel-war-dc398.firebaseapp.com",
  databaseURL: "https://pixel-war-dc398-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "pixel-war-dc398",
  storageBucket: "pixel-war-dc398.firebasestorage.app",
  messagingSenderId: "324766606538",
  appId: "1:324766606538:web:57df949579e6f75fe20033"
};
window.PIXWAR_OWNER = 'arturhamina@gmail.com';
window.PIXWAR_OWNER_UID = 'sBT2HaYByYhb4Pmyv933IKPlFm62'; // создатель вне рейтинга и наград
window.PIXWAR_DISCORD = { worker: 'https://pixel-war-auth.arturhamina.workers.dev', invite: 'https://discord.gg/kFRZ4fTa5q', bonus: true };
// магазин: тот же сервер; кнопки оплаты включаются сами, когда на сервере введены ключи Stripe
window.PIXWAR_SHOP = { endpoint: 'https://pixel-war-auth.arturhamina.workers.dev' };
// начало сезона 2: 27 декабря 00:00 по Хельсинки (26 декабря 22:00 UTC) — выбрал Артур.
// Этот же час берёт сервер магазина (payments/deploy.sh пишет его в next.js): менять вместе и выкладывать оба.
// Сезон 3: 8 января 2027, 19:00 по Хельсинки (17:00 UTC) — дату выбрал Артур; до него с 3 по 6 января «Битва за Европу».
window.PIXWAR_NEXT={1:1798322400000,2:1799427600000};
