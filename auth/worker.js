// Пиксельная война — вход через Discord (Cloudflare Worker).
// Discord не умеет OpenID Connect, поэтому Firebase не может принять его напрямую. Этот сервер:
//   1) /begin  — сайт присылает пропуск текущего игрока (ID token Firebase); сервер проверяет его и отдаёт подписанный state;
//   2) /start  — уводит на страницу входа Discord;
//   3) /cb     — Discord возвращает код; сервер узнаёт игрока Discord, находит или создаёт связку discord → uid
//                и выпускает custom token Firebase на этот uid. Ник, ходы и обоз остаются те же.
// Переменные: DISCORD_ID, FB_KEY, SITE (адрес сайта со слешем в конце).
// Секреты: DISCORD_SECRET (Client Secret приложения Discord), SA_JSON (ключ сервисного аккаунта Firebase целиком),
//          HOOK (вебхук форума «Штабы стран» на Discord-сервере игры).
// Хранилище KV: LINKS.

const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uStr = s => b64u(enc.encode(s));
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const json = (o, status, h) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json', ...(h || {}) } });

function siteOrigin(env) { return new URL(env.SITE).origin; }
function cors(env, req) {
  const o = req.headers.get('origin') || '';
  const ok = o === siteOrigin(env) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  return ok ? { 'access-control-allow-origin': o, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } : null;
}

// ---- подписанный state (HMAC на ключе из секрета Discord) ----
async function hmacKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('pixwar-state:' + env.DISCORD_SECRET));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function packState(env, obj) {
  const body = b64uStr(JSON.stringify(obj));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(body));
  return body + '.' + b64u(sig);
}
async function openState(env, s) {
  const [body, sig] = String(s || '').split('.');
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(env), unb64u(sig), enc.encode(body));
  if (!ok) return null;
  const o = JSON.parse(new TextDecoder().decode(unb64u(body)));
  return o && o.x > Date.now() ? o : null;
}

// ---- custom token Firebase ----
let saCache = null;
async function saKey(env) {
  if (saCache) return saCache;
  const sa = JSON.parse(env.SA_JSON);
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  saCache = { email: sa.client_email, key };
  return saCache;
}
async function customToken(env, uid, claims) {
  const { email, key } = await saKey(env);
  const now = Math.floor(Date.now() / 1000);
  const head = b64uStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const pay = b64uStr(JSON.stringify({
    iss: email, sub: email, iat: now, exp: now + 3600, uid, claims,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit'
  }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + pay));
  return head + '.' + pay + '.' + b64u(sig);
}

// пропуск игрока проверяет сам Firebase: по нему возвращается uid
async function uidFromIdToken(env, idToken) {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(env.FB_KEY), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken })
  });
  if (!r.ok) return null;
  const j = await r.json();
  return (j.users && j.users[0] && j.users[0].localId) || null;
}

// ---- страница, которая возвращает результат на сайт ----
function finish(env, mode, data) {
  const site = env.SITE, origin = siteOrigin(env);
  if (mode === 'r') {
    const u = new URL(site); u.hash = data.token ? 'pwdc=' + data.token : 'pwde=' + encodeURIComponent(data.error || 'error');
    return Response.redirect(u.toString(), 302);
  }
  const payload = JSON.stringify({ pwDiscord: data }).replace(/</g, '\\u003c');
  const back = new URL(site); back.hash = data.token ? 'pwdc=' + data.token : 'pwde=' + encodeURIComponent(data.error || 'error');
  const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Пиксельная война</title>' +
    '<body style="font:16px system-ui;background:#efe6d2;color:#2b2418;display:grid;place-items:center;height:100vh;margin:0">' +
    '<p id="m">' + (data.token ? 'Готово, возвращаемся в игру…' : 'Вход не получился. Можно закрыть это окно.') + '</p>' +
    '<script>(function(){var d=' + payload + ';try{if(window.opener&&!window.opener.closed){window.opener.postMessage(d,' + JSON.stringify(origin) + ');setTimeout(function(){window.close()},150);return}}catch(e){}' +
    'location.replace(' + JSON.stringify(back.toString()) + ')})()</script>';
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' } });
}


// ---- оповещения в ветки стран форума «Штабы стран» (через вебхук, секрет HOOK) ----
// Сайт присылает событие и пропуск игрока; текст собирается здесь из кода страны, поэтому подделать его нельзя.
// Одна и та же тревога для страны — не чаще раза в 30 минут (ключи в KV с временем жизни).
const COUNTRIES = {"ARG":["Аргентина","🇦🇷","Argentina",0],"URY":["Уругвай","🇺🇾","Uruguay",0],"IDN":["Индонезия","🇮🇩","Indonesia",0],"MYS":["Малайзия","🇲🇾","Malaysia",0],"CHL":["Чили","🇨🇱","Chile",0],"BOL":["Боливия","🇧🇴","Bolivia",0],"PER":["Перу","🇵🇪","Peru",0],"CYP":["Кипр","🇨🇾","Cyprus",0],"IND":["Индия","🇮🇳","India",0],"CHN":["Китай","🇨🇳","China",0],"ISR":["Израиль","🇮🇱","Israel",0],"PSE":["Палестина","🇵🇸","Palestine",0],"LBN":["Ливан","🇱🇧","Lebanon",0],"ETH":["Эфиопия","🇪🇹","Ethiopia",0],"SSD":["Южный Судан","🇸🇸","South Sudan",0],"SOM":["Сомали","🇸🇴","Somalia",0],"KEN":["Кения","🇰🇪","Kenya",0],"MWI":["Малави","🇲🇼","Malawi",0],"TZA":["Танзания","🇹🇿","Tanzania",0],"SYR":["Сирия","🇸🇾","Syria",0],"SOL":["Сомалиленд","","Somaliland",0],"SUR":["Суринам","🇸🇷","Suriname",0],"GUY":["Гайана","🇬🇾","Guyana",0],"KOR":["Южная Корея","🇰🇷","South Korea",0],"PRK":["КНДР","🇰🇵","North Korea",0],"MAR":["Марокко","🇲🇦","Morocco",0],"ESH":["Западная Сахара","🇪🇭","Western Sahara",0],"CRI":["Коста-Рика","🇨🇷","Costa Rica",0],"NIC":["Никарагуа","🇳🇮","Nicaragua",0],"COG":["Конго","🇨🇬","Congo",0],"COD":["ДР Конго","🇨🇩","DR Congo",0],"BTN":["Бутан","🇧🇹","Bhutan",0],"UKR":["Украина","🇺🇦","Ukraine",0],"BLR":["Беларусь","🇧🇾","Belarus",1],"NAM":["Намибия","🇳🇦","Namibia",0],"ZAF":["ЮАР","🇿🇦","South Africa",0],"ARE":["ОАЭ","🇦🇪","United Arab Emirates",0],"OMN":["Оман","🇴🇲","Oman",0],"UZB":["Узбекистан","🇺🇿","Uzbekistan",1],"KAZ":["Казахстан","🇰🇿","Kazakhstan",1],"TJK":["Таджикистан","🇹🇯","Tajikistan",1],"LTU":["Литва","🇱🇹","Lithuania",0],"BRA":["Бразилия","🇧🇷","Brazil",0],"MNG":["Монголия","🇲🇳","Mongolia",0],"RUS":["Россия","🇷🇺","Russia",1],"CZE":["Чехия","🇨🇿","Czechia",0],"DEU":["Германия","🇩🇪","Germany",0],"EST":["Эстония","🇪🇪","Estonia",0],"LVA":["Латвия","🇱🇻","Latvia",0],"NOR":["Норвегия","🇳🇴","Norway",0],"SWE":["Швеция","🇸🇪","Sweden",0],"FIN":["Финляндия","🇫🇮","Finland",0],"VNM":["Вьетнам","🇻🇳","Vietnam",0],"KHM":["Камбоджа","🇰🇭","Cambodia",0],"LUX":["Люксембург","🇱🇺","Luxembourg",0],"FRA":["Франция","🇫🇷","France",0],"BEL":["Бельгия","🇧🇪","Belgium",0],"GEO":["Грузия","🇬🇪","Georgia",0],"MKD":["Сев. Македония","🇲🇰","North Macedonia",0],"ALB":["Албания","🇦🇱","Albania",0],"AZE":["Азербайджан","🇦🇿","Azerbaijan",1],"UNK":["Косово","","Kosovo",0],"TUR":["Турция","🇹🇷","Turkey",0],"ESP":["Испания","🇪🇸","Spain",0],"LAO":["Лаос","🇱🇦","Laos",0],"KGZ":["Киргизия","🇰🇬","Kyrgyzstan",1],"ARM":["Армения","🇦🇲","Armenia",1],"DNK":["Дания","🇩🇰","Denmark",0],"LBY":["Ливия","🇱🇾","Libya",0],"TUN":["Тунис","🇹🇳","Tunisia",0],"ROU":["Румыния","🇷🇴","Romania",0],"HUN":["Венгрия","🇭🇺","Hungary",0],"SVK":["Словакия","🇸🇰","Slovakia",0],"POL":["Польша","🇵🇱","Poland",0],"IRL":["Ирландия","🇮🇪","Ireland",0],"GBR":["Великобритания","🇬🇧","United Kingdom",0],"GRC":["Греция","🇬🇷","Greece",0],"ZMB":["Замбия","🇿🇲","Zambia",0],"SLE":["Сьерра-Леоне","🇸🇱","Sierra Leone",0],"GIN":["Гвинея","🇬🇳","Guinea",0],"LBR":["Либерия","🇱🇷","Liberia",0],"CAF":["ЦАР","🇨🇫","Central African Rep.",0],"SDN":["Судан","🇸🇩","Sudan",0],"DJI":["Джибути","🇩🇯","Djibouti",0],"ERI":["Эритрея","🇪🇷","Eritrea",0],"AUT":["Австрия","🇦🇹","Austria",0],"IRQ":["Ирак","🇮🇶","Iraq",0],"ITA":["Италия","🇮🇹","Italy",0],"CHE":["Швейцария","🇨🇭","Switzerland",0],"IRN":["Иран","🇮🇷","Iran",0],"NLD":["Нидерланды","🇳🇱","Netherlands",0],"CIV":["Кот-д’Ивуар","🇨🇮","Ivory Coast",0],"SRB":["Сербия","🇷🇸","Serbia",0],"MLI":["Мали","🇲🇱","Mali",0],"SEN":["Сенегал","🇸🇳","Senegal",0],"NGA":["Нигерия","🇳🇬","Nigeria",0],"BEN":["Бенин","🇧🇯","Benin",0],"AGO":["Ангола","🇦🇴","Angola",0],"HRV":["Хорватия","🇭🇷","Croatia",0],"SVN":["Словения","🇸🇮","Slovenia",0],"QAT":["Катар","🇶🇦","Qatar",0],"SAU":["Саудовская Аравия","🇸🇦","Saudi Arabia",0],"BWA":["Ботсвана","🇧🇼","Botswana",0],"ZWE":["Зимбабве","🇿🇼","Zimbabwe",0],"PAK":["Пакистан","🇵🇰","Pakistan",0],"BGR":["Болгария","🇧🇬","Bulgaria",0],"THA":["Таиланд","🇹🇭","Thailand",0],"HTI":["Гаити","🇭🇹","Haiti",0],"DOM":["Доминикана","🇩🇴","Dominican Republic",0],"TCD":["Чад","🇹🇩","Chad",0],"KWT":["Кувейт","🇰🇼","Kuwait",0],"SLV":["Сальвадор","🇸🇻","El Salvador",0],"GTM":["Гватемала","🇬🇹","Guatemala",0],"TLS":["Восточный Тимор","🇹🇱","Timor-Leste",0],"BRN":["Бруней","🇧🇳","Brunei",0],"DZA":["Алжир","🇩🇿","Algeria",0],"MOZ":["Мозамбик","🇲🇿","Mozambique",0],"SWZ":["Свазиленд","🇸🇿","Eswatini",0],"BDI":["Бурунди","🇧🇮","Burundi",0],"RWA":["Руанда","🇷🇼","Rwanda",0],"MMR":["Мьянма","🇲🇲","Myanmar",0],"BGD":["Бангладеш","🇧🇩","Bangladesh",0],"AFG":["Афганистан","🇦🇫","Afghanistan",0],"MNE":["Черногория","🇲🇪","Montenegro",0],"BIH":["Босния и Герц.","🇧🇦","Bosnia and Herzegovina",0],"UGA":["Уганда","🇺🇬","Uganda",0],"CUB":["Куба","🇨🇺","Cuba",0],"HND":["Гондурас","🇭🇳","Honduras",0],"ECU":["Эквадор","🇪🇨","Ecuador",0],"COL":["Колумбия","🇨🇴","Colombia",0],"PRY":["Парагвай","🇵🇾","Paraguay",0],"PRT":["Португалия","🇵🇹","Portugal",0],"MDA":["Молдавия","🇲🇩","Moldova",1],"TKM":["Туркмения","🇹🇲","Turkmenistan",1],"JOR":["Иордания","🇯🇴","Jordan",0],"NPL":["Непал","🇳🇵","Nepal",0],"LSO":["Лесото","🇱🇸","Lesotho",0],"CMR":["Камерун","🇨🇲","Cameroon",0],"GAB":["Габон","🇬🇦","Gabon",0],"NER":["Нигер","🇳🇪","Niger",0],"BFA":["Буркина-Фасо","🇧🇫","Burkina Faso",0],"TGO":["Того","🇹🇬","Togo",0],"GHA":["Гана","🇬🇭","Ghana",0],"GNB":["Гвинея-Бисау","🇬🇼","Guinea-Bissau",0],"USA":["США","🇺🇸","United States",0],"CAN":["Канада","🇨🇦","Canada",0],"MEX":["Мексика","🇲🇽","Mexico",0],"BLZ":["Белиз","🇧🇿","Belize",0],"PAN":["Панама","🇵🇦","Panama",0],"VEN":["Венесуэла","🇻🇪","Venezuela",0],"PNG":["Папуа — Н. Гвинея","🇵🇬","Papua New Guinea",0],"EGY":["Египет","🇪🇬","Egypt",0],"YEM":["Йемен","🇾🇪","Yemen",0],"MRT":["Мавритания","🇲🇷","Mauritania",0],"GNQ":["Экв. Гвинея","🇬🇶","Equatorial Guinea",0],"GMB":["Гамбия","🇬🇲","Gambia",0],"CYN":["Северный Кипр","","Northern Cyprus",0],"AUS":["Австралия","🇦🇺","Australia",0],"MDG":["Мадагаскар","🇲🇬","Madagascar",0],"PHL":["Филиппины","🇵🇭","Philippines",0],"LKA":["Шри-Ланка","🇱🇰","Sri Lanka",0],"TWN":["Тайвань","🇹🇼","Taiwan",0],"JPN":["Япония","🇯🇵","Japan",0],"ISL":["Исландия","🇮🇸","Iceland",0],"TTO":["Тринидад и Тобаго","🇹🇹","Trinidad and Tobago",0],"JAM":["Ямайка","🇯🇲","Jamaica",0],"BHS":["Багамы","🇧🇸","Bahamas",0],"SLB":["Соломоновы о-ва","🇸🇧","Solomon Islands",0],"FJI":["Фиджи","🇫🇯","Fiji",0],"VUT":["Вануату","🇻🇺","Vanuatu",0],"NZL":["Новая Зеландия","🇳🇿","New Zealand",0]};
// [русское имя, флаг, английское имя, 1 — тревоги в ветке по-русски]
const ruOf = id => COUNTRIES[id] && COUNTRIES[id][3] === 1;
const cn = (id, ru) => COUNTRIES[id] ? COUNTRIES[id][ru ? 0 : 2] : '';
// ветки называются по-английски; у русскоязычных стран — ещё и по-русски
const thName = id => ((COUNTRIES[id][1] ? COUNTRIES[id][1] + ' ' : '') + COUNTRIES[id][2] + (ruOf(id) ? ' / ' + COUNTRIES[id][0] : '')).slice(0, 90);
async function alertRoute(env, req, h) {
  if (!env.HOOK) return json({ error: 'off' }, 503, h);
  const b = await req.json().catch(() => ({}));
  const k = String(b.k || ''), a = String(b.a || ''), o = String(b.b || ''), n = Math.max(0, Math.min(9999, Math.floor(Number(b.n) || 0)));
  const i = Number.isInteger(b.i) && b.i >= 0 && b.i < 5e6 ? b.i : -1;
  if (!['brk', 'cap', 'capatk', 'fall', 'rally'].includes(k) || !COUNTRIES[a] || (o && !COUNTRIES[o])) return json({ error: 'bad' }, 400, h);
  const uid = typeof b.t === 'string' ? await uidFromIdToken(env, b.t) : null;
  if (!uid) return json({ error: 'bad_token' }, 401, h);
  // не больше 20 тревог в час с одного аккаунта
  const uk = 'au:' + uid + ':' + Math.floor(Date.now() / 36e5), used = Number(await env.LINKS.get(uk)) || 0;
  if (used >= 20) return json({ skip: 'user' }, 200, h);
  // «Сбор!» — раз в сутки с аккаунта
  const dk = k === 'rally' ? 'rl:' + uid + ':' + new Date().toISOString().slice(0, 10) : '';
  if (dk && await env.LINKS.get(dk)) return json({ skip: 'today' }, 200, h);
  const rk = 'al:' + a + ':' + k;
  if (await env.LINKS.get(rk)) return json({ skip: 'recent' }, 200, h);
  if (dk) await env.LINKS.put(dk, '1', { expirationTtl: 90000 });
  await env.LINKS.put(rk, '1', { expirationTtl: 1800 });
  await env.LINKS.put(uk, String(used + 1), { expirationTtl: 3700 });
  const link = env.SITE + '?from=discord' + (i >= 0 ? '&go=' + i : '');
  const ru = ruOf(a), A = cn(a, ru), O = o ? cn(o, ru) : '—';
  const nick = String(b.nick || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 20) || (ru ? 'Командир' : 'Commander');
  const rank = n >= 5 ? (ru ? 'Генерал' : 'General') : (ru ? 'Полковник' : 'Colonel');
  const TXT = ru ? {
    rally: '📣 **Сбор!** ' + rank + ' ' + nick + ' зовёт всех в бой. Заходите — сейчас важна каждая клетка!',
    brk: '⚔️ **Прорыв фронта!** Противник: ' + O + '. Мы потеряли ' + (n || 30) + ' клеток за 10 минут — нужна оборона!',
    capatk: '🚨 **Атакуют столицу!** Противник: ' + O + ', в зоне столицы уже ' + n + ' кл. Отбивайте, пока не пала!',
    cap: '🏛️ **Столица пала.** Её держит: ' + O + '. Отбейте зону столицы — боты страны вернутся в строй.',
    fall: '✖️ **Страна исчезла с карты.** Последняя клетка ушла к: ' + O + '. Высаживайтесь на родной земле, чтобы вернуться.'
  } : {
    rally: '📣 **Rally!** ' + rank + ' ' + nick + ' calls everyone to battle. Join now — every tile counts!',
    brk: '⚔️ **Front broken!** Enemy: ' + O + '. We lost ' + (n || 30) + ' tiles in 10 minutes — defend now!',
    capatk: '🚨 **Capital under attack!** Enemy: ' + O + ', already ' + n + ' tiles inside the capital zone. Hold it before it falls!',
    cap: '🏛️ **Capital lost.** Held by: ' + O + '. Retake the capital zone to bring our bots back.',
    fall: '✖️ **' + A + ' is off the map.** The last tile went to: ' + O + '. Land on home soil to come back.'
  };
  const text = TXT[k];
  const body = { content: text + '\n<' + link + '>', username: 'HQ · Pixel War', allowed_mentions: { parse: [] } };
  const thKey = 'th:' + a; let th = await env.LINKS.get(thKey);
  let r;
  if (th) r = await fetch(env.HOOK + '?wait=true&thread_id=' + th, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!th || r.status === 404) {
    r = await fetch(env.HOOK + '?wait=true', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, thread_name: thName(a) }) });
    if (r.ok) { const m = await r.json(); if (m.channel_id) await env.LINKS.put(thKey, m.channel_id); }
  }
  return json({ ok: r.ok }, r.ok ? 200 : 502, h);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cb = url.origin + '/cb';
    try {
      if (url.pathname === '/begin') {
        const h = cors(env, req);
        if (req.method === 'OPTIONS') return new Response(null, { status: h ? 204 : 403, headers: h || {} });
        if (req.method !== 'POST' || !h) return json({ error: 'forbidden' }, 403);
        const body = await req.json().catch(() => ({}));
        const uid = body && typeof body.t === 'string' ? await uidFromIdToken(env, body.t) : null;
        if (!uid) return json({ error: 'bad_token' }, 401, h);
        const state = await packState(env, { u: uid, m: body.m === 'r' ? 'r' : 'p', x: Date.now() + 10 * 60 * 1000, r: b64u(crypto.getRandomValues(new Uint8Array(9))) });
        return json({ url: url.origin + '/start?s=' + encodeURIComponent(state) }, 200, h);
      }
      if (url.pathname === '/start') {
        const st = await openState(env, url.searchParams.get('s'));
        if (!st) return finish(env, 'r', { error: 'expired' });
        const a = new URL('https://discord.com/oauth2/authorize');
        a.search = new URLSearchParams({ client_id: env.DISCORD_ID, response_type: 'code', redirect_uri: cb, scope: 'identify', state: url.searchParams.get('s') }).toString();
        return new Response(null, { status: 302, headers: { location: a.toString(), 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' } });
      }
      if (url.pathname === '/cb') {
        const st = await openState(env, url.searchParams.get('state'));
        if (!st) return finish(env, 'r', { error: 'expired' });
        const code = url.searchParams.get('code');
        if (!code) return finish(env, st.m, { error: url.searchParams.get('error') === 'access_denied' ? 'denied' : 'no_code' });
        const tr = await fetch('https://discord.com/api/oauth2/token', {
          method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: cb, client_id: env.DISCORD_ID, client_secret: String(env.DISCORD_SECRET).trim() })
        });
        if (!tr.ok) return finish(env, st.m, { error: 'discord_token_' + tr.status + '_' + (await tr.text()).slice(0, 150) });
        const tok = await tr.json();
        const me = await fetch('https://discord.com/api/users/@me', { headers: { authorization: 'Bearer ' + tok.access_token } }).then(r => r.ok ? r.json() : null);
        if (!me || !me.id) return finish(env, st.m, { error: 'discord_user' });
        const key = 'd:' + me.id;
        let uid = await env.LINKS.get(key);
        const fresh = !uid;
        if (fresh) { uid = st.u; await env.LINKS.put(key, uid); }
        const name = String(me.global_name || me.username || '').slice(0, 40);
        const token = await customToken(env, uid, { dc: me.id, dn: name });
        return finish(env, st.m, { token, fresh, name });
      }
      if (url.pathname === '/alert') {
        const h = cors(env, req);
        if (req.method === 'OPTIONS') return new Response(null, { status: h ? 204 : 403, headers: h || {} });
        if (req.method !== 'POST' || !h) return json({ error: 'forbidden' }, 403);
        return await alertRoute(env, req, h);
      }
      if (url.pathname === '/') return new Response('Пиксельная война — вход через Discord работает.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
      return new Response('not found', { status: 404 });
    } catch (e) {
      return finish(env, 'r', { error: 'server' });
    }
  }
};
