/* Пиксельная война — карта мира из клеток, как общий холст NotPixel, только за страны.
   Всё в одном файле: загрузка сетки, отрисовка на трёх холстах, ввод, энергия, боты, сезон, бусты и таймлапс. */
'use strict';
{
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // ---------- язык: английский у всех, чей браузер не на русском (или выбран вручную в Штабе) ----------
  // europe-map.html: карта турнира только для просмотра, открывается в рамке внутри игры (см. euViewPage)
  const VIEW = !!window.PIXWAR_VIEW;
  const LANG = (() => {
    if (VIEW) return /[?&]l=ru/.test(location.search) ? 'ru' : 'en';
    if (window.PIXWAR_LANG === 'ru') return 'ru'; // адрес /ru/
    try { const v = localStorage.getItem('pixwar-lang'); if (v === 'ru' || v === 'en') return v; } catch (e) { /* */ }
    const l = String((navigator.languages && navigator.languages[0]) || navigator.language || 'ru').toLowerCase();
    return /^(ru|be|kk|ky|uz|tg|hy|az)\b/.test(l) ? 'ru' : 'en';
  })();
  const EN = (LANG === 'en' && window.PIXWAR_EN) || { s: {}, c: {}, city: {}, strait: {} };
  const WAS_HERE = (() => { try { for (let q = 0; q < localStorage.length; q++) { const k = localStorage.key(q); if (k && k.startsWith('pixwar') && k !== 'pixwar-news' && k !== 'pixwar-lang') return true; } } catch (e) { /* */ } return false; })();
  // перевод строки интерфейса: ключ — русский текст; чего нет в словаре, остаётся как есть
  const T = LANG === 'en' ? s => { const v = EN.s[s]; return v === undefined ? s : v; } : s => s;
  const LOC = LANG === 'en' ? 'en-GB' : 'ru-RU', DC = LANG === 'en' ? '.' : ',';
  // цена в евро: «0,70 €» → «€0.70» для английской версии
  const eur = p => LANG === 'en' ? '€' + p.replace(/\s*€/, '').replace(',', '.') : p;
  document.documentElement.lang = LANG;
  const plural = (n, a, b, c) => { if (LANG === 'en') return Math.abs(n) === 1 ? a : c; const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k >= 2 && k <= 4 ? b : c; };
  const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, LANG === 'en' ? ',' : '\u202f');
  // «5-е место» / «5th place»
  const ord = n => LANG === 'en' ? n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th') : n + '-е';
  function setLang(l) { try { localStorage.setItem('pixwar-lang', l); } catch (e) { /* */ } location.reload(); }
  // статичный текст страницы (кнопки, подсказки, заголовок) — по словарю EN.h
  if (LANG === 'en') {
    const H = Object.assign({}, EN.s, EN.h); // чего нет в словаре страницы, берётся из общего
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) { const t = n.nodeValue.trim(); if (t && H[t]) n.nodeValue = n.nodeValue.replace(t, H[t]); }
    for (const el of document.querySelectorAll('[aria-label],[title],[placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) { const v = el.getAttribute(a); if (v && H[v]) el.setAttribute(a, H[v]); }
  }
  document.title = LANG === 'en' ? 'Pixel War Game: Conquer the World Map as Your Country' : 'Пиксельная война: захвати карту мира за свою страну';
  // страницы о игре: на языке игрока
  for (const a of document.querySelectorAll('a[data-p]')) a.href = (LANG === 'ru' ? '/ru' : '') + a.getAttribute('href').replace(/^\/ru\//, '/');
  // заставка с названием живёт только до первой загрузки карты
  { const h = $('#hello'), l = $('#load'); if (h) new MutationObserver((m, o) => { if (l.hidden) { h.remove(); o.disconnect(); } }).observe(l, { attributes: true, attributeFilter: ['hidden'] }); }
  for (const lb of document.querySelectorAll('.langbtn')) { { lb.textContent = LANG === 'en' ? 'Русский' : 'English'; lb.lang = LANG === 'en' ? 'ru' : 'en'; } }
  document.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (!b) return; const v = b.dataset.lang; setLang(v === 'toggle' ? (LANG === 'en' ? 'ru' : 'en') : v); });
  const KEY = 'pixwar-v2';
  // демо-темп: в настоящей игре заряд копится минуты, здесь — секунды, чтобы сразу почувствовать цикл
  // «Битва за Европу»: с EU_T0 три дня сайт играет на отдельной карте Европы, ещё день показывает итоги; потом снова мир.
  // Для сервера и журнала это сезон с номером 101. ?world=1 — посмотреть карту мира во время турнира.
  const EU_LH = /^localhost$/.test(location.hostname), EU_T0 = EU_LH && window.__euT0 || Date.UTC(2027, 0, 3, 17), EU_T1 = EU_T0 + 3 * 864e5, EU_T2 = EU_T1 + 864e5, EU_N = 101, EU_N0 = 2;
  // В турнире у всех одно и то же: стартовый набор 50 ходов (полный запас 20 и ещё 30 сверху) и 3 бомбы, запас 20 и одна скорость.
  // Звания, серия дней, приглашения и донат на бой не влияют. Обоз, покупки и подарки ходов работают с первого дня
  const EU_CAP = 20, EU_KIT = 30, EU_BOMB = 3;
  const euNow = () => Date.now() >= EU_T0 && Date.now() < EU_T2 && !/[?&]world=1/.test(location.search), EUM = VIEW || euNow(), SDAYS = EUM ? 3 : 7;
  const REGEN = 8000, BASE_MAX = 10, SEASON = SDAYS * 864e5, BOT_SLOW = 2.5, LOG_CAP = 240000;
  const WATER = 0, GRAY = 255;
  let LAND = 0, W = null, C = [null], N = 0, own, orig, COLS = 0, ROWS = 0, S = 1, cities = [];
  let me = 0, st = null;
  const view = { x: 0, y: 0, w: 1000 };
  const stage = $('#stage');
  const cv = { cells: $('#cells'), vec: $('#vec'), fx: $('#fx') };
  const cx = { cells: cv.cells.getContext('2d'), vec: cv.vec.getContext('2d'), fx: cv.fx.getContext('2d') };
  let grid, gctx, gimg, rgb = [], full = [], paths = {};
  let dpr = Math.min(2, window.devicePixelRatio || 1), CW = 1, CH = 1;
  let cellsOf = [], posOf, paintsBy = [];
  let myDirty = true, gridDirty = true, cellsDirty = true, vecDirty = true, rq = 0;
  let flashes = [], hover = -1, bombArmed = false, lapse = null, labels = [], log = new Uint32Array(1024), logN = 0;
  // ---------- загрузка ----------
  async function load() {
    if(window.__PXWORLD)return window.__PXWORLD;
    if(location.protocol==='file:'){
      const world=await new Promise((resolve,reject)=>{
        const el=document.createElement('script');el.src='world-local.js';
        el.onload=()=>resolve(window.__PXWORLD);el.onerror=reject;document.head.appendChild(el);
      });
      if(world)return world;
    }
    const res = await fetch(EUM ? 'europe.json' : 'world.json');
    if (!res.ok) throw new Error('http ' + res.status);
    const rd = res.body && res.body.getReader ? res.body.getReader() : null;
    if (!rd) return res.json();
    const parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('#load').textContent = T('Загружаю карту… ') + Math.round(got / 1024) + T(' КБ'); }
    const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    return JSON.parse(new TextDecoder().decode(all));
  }
  const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgbHex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
  // тон политической карты: светлее и спокойнее исходного цвета, оттенок тот же — соседи остаются различимыми
  const SEA_H0 = 160, SEA_H1 = 245;
  function hsl(c) {
    const [r, g2, b] = c.map(x => x / 255), mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0; const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    if (d) h = mx === r ? ((g2 - b) / d) % 6 : mx === g2 ? (b - r) / d + 2 : (r - g2) / d + 4;
    h *= 60; if (h < 0) h += 360;
    return [h, sat, l];
  }
  function rgbOf(h, S2, L) {
    const C2 = (1 - Math.abs(2 * L - 1)) * S2, X = C2 * (1 - Math.abs((h / 60) % 2 - 1)), m0 = L - C2 / 2;
    const [r1, g1, b1] = h < 60 ? [C2, X, 0] : h < 120 ? [X, C2, 0] : h < 180 ? [0, C2, X] : h < 240 ? [0, X, C2] : h < 300 ? [X, 0, C2] : [C2, 0, X];
    return [(r1 + m0) * 255, (g1 + m0) * 255, (b1 + m0) * 255].map(Math.round);
  }
  // суша не бывает синей, как море: весь круг оттенков сжимается в 300° и обходит полосу моря — порядок цветов и разница соседей сохраняются
  const landHue = h => { const t = h * (360 - (SEA_H1 - SEA_H0)) / 360; return t < SEA_H0 ? t : t + (SEA_H1 - SEA_H0); };
  function landFull(c) { const [h, sat, l] = hsl(c); return rgbOf(landHue(h), sat, l); }
  // тон политической карты: светлее и спокойнее исходного цвета
  function tint(c) { const [h, sat, l] = hsl(c); return rgbOf(landHue(h), Math.min(0.7, sat * 0.9), 0.58 + 0.3 * l); }
  function unrle(r, n) { const a = new Uint8Array(n); let o = 0; for (let i = 0; i < r.length; i += 2) { a.fill(r[i], o, o + r[i + 1]); o += r[i + 1]; } return a; }
  function rle(a) { const r = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i] && j - i < 65535) j++; r.push(a[i], j - i); i = j; } return r; }
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  // ---------- клетки ----------
  const land = v => v !== WATER && v !== GRAY;
  // карта замкнута по долготе: левый край касается правого (Чукотка лежит по обе стороны 180-го меридиана)
  function nbs(i) { const c = i % COLS, r = (i - c) / COLS, o = EUM ? [] : [c > 0 ? i - 1 : i + COLS - 1, c < COLS - 1 ? i + 1 : i - COLS + 1]; if (EUM) { if (c > 0) o.push(i - 1); if (c < COLS - 1) o.push(i + 1); } if (r > 0) o.push(i - COLS); if (r < ROWS - 1) o.push(i + COLS); return o; }
  // ---------- морские пути ----------
  // Конец пути — «порт»: клетки суши вокруг точки на берегу. Есть твоя клетка в порту на одном конце — можно красить порт на другом.
  let routes=[],portOf=new Map();
  const ownsAny = (c, cells) => { for (const i of cells) if (own[i] === c) return true; return false; };
  const HOLD = 24 * 3600e3;
  let core = null, since = null;
  function resetCore() { core = orig.slice(); since = new Float64Array(own.length); }
  const seasonT=()=>simClock!==null?simClock:LIVE?(season?timeNow():0):st?Math.min(SEASON,Math.max(0,Date.now()-st.season.start)):0;
  // homeN — сколько клеток у страны на её исконной земле
  let homeN = new Int32Array(1);
  // coastN — сколько клеток страны выходят к морю или океану (Каспий не в счёт: это озеро)
  let coastN = new Int32Array(1);
  const ocean = i => shoreW[i] >= 0 && shoreW[i] !== caspW;
  function indexCells() {
    cellsOf = []; for (let c = 0; c <= N; c++) cellsOf.push([]);
    posOf = new Int32Array(own.length).fill(-1); homeN = new Int32Array(N + 1); coastN = new Int32Array(N + 1);
    dmg = new Uint8Array(own.length); dmgT = new Float64Array(own.length); dmgBy = new Uint8Array(own.length); dmgSet.clear(); resetOut();
    if (!core || core.length !== own.length) resetCore();
    if (!seaM || seaM.length !== own.length) buildSea();
    for (let i = 0; i < own.length; i++) { const v = own[i]; if (land(v)) { posOf[i] = cellsOf[v].length; cellsOf[v].push(i); if (core[i] === v) homeN[v]++; if (ocean(i)) coastN[v]++; } }
  }
  // P — палитра: на живой карте с учётом режима фокуса, в таймлапсе всегда полные цвета
  function pix(img, i, v, P) {
    const o = i * 4, d = img.data;
    if (v === WATER) { d[o + 3] = 0; return; }
    const c = v === GRAY ? (EUM ? [22, 33, 60] : [214, 209, 197]) : (P || pal || rgb)[v]; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }
  // изменённые клетки: в видеопамять уходит только прямоугольник вокруг них, а не вся карта
  let partDirty = false, dx0 = 1e9, dy0 = 1e9, dx1 = -1, dy1 = -1;
  function markCell(i) { const c = i % COLS, r = (i - c) / COLS; if (c < dx0) dx0 = c; if (c > dx1) dx1 = c; if (r < dy0) dy0 = r; if (r > dy1) dy1 = r; partDirty = true; }
  function logPaint(i, v) {
    if (logN >= log.length) { const n = new Uint32Array(log.length * 2); n.set(log); log = n; }
    log[logN++] = (i << 8 | v) >>> 0;
    if (logN > LOG_CAP) trimLog();
  }
  // слишком длинный журнал: первую половину «впекаем» в начальное состояние таймлапса
  function trimLog() {
    const half = logN >> 1, base = st && st.base ? unrle(st.base, own.length) : orig.slice();
    for (let k = 0; k < half; k++) { const e = log[k]; base[e >>> 8] = e & 255; }
    log.copyWithin(0, half, logN); logN -= half;
    if (st) { st.base = rle(base); st.marks = (st.marks || []).map(([t, n]) => [t, n - half]).filter(m => m[1] >= 0); }
  }
  // Прочность клеток: обычная — 1 удар, исконная земля хозяина — 2, город — 3, столица — 5.
  // Маленькие страны крепче у себя дома: если на старте меньше 20 клеток — родная земля, города и столица ×3,
  // от 20 до 49 клеток — ×2. Захваченная ими чужая земля остаётся обычной.
  // Удары копятся на клетке (от любых врагов); минута без ударов — прочность восстанавливается.
  const HP_CORE = 2, HP_CITY = 3, HP_CAP = 5, HP_REST = 60000, HIT_F = 0x80000000;
  let dmg = new Uint8Array(0), dmgT = new Float64Array(0), dmgBy = new Uint8Array(0);
  const dmgSet = new Set(), cityHP = new Map(), seenHit = new Map();
  const smallMul = c => { const n = start0[c] || 0; return n > 0 && n < 20 ? 3 : n > 0 && n < 50 ? 2 : 1; };
  // Помощь отстающим: страна потеряла половину своей земли — родные клетки крепче ×1,5, три четверти — ×2.
  // Вместе с бонусом маленьких стран — не больше ×3. Считается по карте в момент удара, поэтому у всех одинаково.
  // С BIG_T0: у больших стран (от 10 000 клеток на старте) обычная клетка — родная и давно захваченная — берётся с одного удара,
  // города и столица держат свои 3 и 5, помощь отстающим им не положена. Остальным помощь идёт, только пока за страну играют люди
  // (последние 12 часов). Сыгранное до BIG_T0 считается по-старому.
  const BIG_N = EUM ? 30000 : 10000, BIG_T0 = (/^localhost$/.test(location.hostname) && window.__bigT0) || Date.UTC(2026, 11, 27, 4, 15);
  // С EQ_T0 (Артур, 28.12) помощи отстающим нет ни у кого: родная клетка держит не больше 2 ударов, город 3, столица 5
  // (маленькие страны — по smallMul, как раньше). С этого же времени нет дневных лимитов на предметы обоза и обычные бомбы.
  const EQ_T0 = (/^localhost$/.test(location.hostname) && window.__eqT0) || Date.UTC(2026, 11, 28, 23, 10), eqOn = t => !LIVE || t >= EQ_T0;
  const bigOn = () => LIVE && worldNow() >= BIG_T0;
  // Казахстан с ONE_T0 (Артур, 30.12) берётся как самые большие: обычная клетка с одного удара. Сыгранное раньше считается по-старому.
  const ONE_T0 = (/^localhost$/.test(location.hostname) && window.__oneT0) || Date.UTC(2026, 11, 30, 16, 45);
  const oneHit = c => !!C[c] && C[c].id === 'KAZ' && worldNow() >= ONE_T0;
  const bigLand = c => ((start0[c] || 0) >= BIG_N || oneHit(c)) && bigOn();
  const lagMul = c => { const n = start0[c] || 0; if (!n || LIVE && eqOn(worldNow()) || bigOn() && (n >= BIG_N || !playerLand(c, seasonT()))) return 1; const left = homeN[c] / n; return left <= 0.25 ? 2 : left <= 0.5 ? 1.5 : 1; };
  const homeMul = c => Math.min(3, smallMul(c) * lagMul(c));
  // Ежедневный штурм: 20:00–20:30 по Москве (17:00–17:30 UTC) — клетки вдвое слабее, опыт ×2
  const STORM_AT = 17 * 36e5, STORM_LEN = 30 * 6e4;
  const stormOn = t => { const d = ((t % 864e5) + 864e5) % 864e5; return d >= STORM_AT && d < STORM_AT + STORM_LEN; };
  const stormNext = t => { const d0 = t - (((t % 864e5) + 864e5) % 864e5); let s = d0 + STORM_AT; if (s + STORM_LEN <= t) s += 864e5; return s; };
  const hpOf = i => { if (dirHP.size) { const w = dirHP.get(i); if (w && w[0] > seasonT() && w[2] === own[i]) return w[1] === 2 ? 1 : Math.max(1, Math.ceil(hpRaw(i) / 2)); } return hpRaw(i); };
  const hpRaw = i => { const o = own[i], home = orig[i] === o, b0 = cityHP.get(i) || (home && !bigLand(o) || fortified(i) ? HP_CORE : 1), b = home ? Math.ceil(b0 * homeMul(o)) : b0; return (stormOn(worldNow()) ? Math.ceil(b / 2) : b) + shieldHP(i) + (home && reb.hold.length && rebHard(o) ? 1 : 0); };
  const dmgOf = i => (dmg[i] && worldNow() - dmgT[i] < HP_REST ? dmg[i] : 0);
  // удар по клетке: true — прочность кончилась и клетка переходит к атакующему, false — только повреждена
  function hitCell(i, v) {
    const d = dmgOf(i) + 1;
    if (d >= hpOf(i)) return true;
    dmg[i] = d; dmgT[i] = worldNow(); dmgBy[i] = v; dmgSet.add(i); vecDirty = true;
    return false;
  }
  function clearDmg(i) { dmg[i] = 0; dmgSet.delete(i); vecDirty = true; }
  function dmgTick() {
    const now = Date.now();
    for (const i of dmgSet) if (now - dmgT[i] >= HP_REST) { if(!LIVE)clearDmg(i);else vecDirty=true; }
    for (const [k, t] of seenHit) if (now - t > HP_REST + 10000) seenHit.delete(k);
    if (vecDirty) req();
  }
  const CAPIT_MAX = 20, CAPIT_WAIT = 32000;
  // Страна сдаётся, когда у неё осталось меньше 7% от стартового размера (считается вся её земля). Маленькие страны
  // из-за округления держатся до последних клеток. В первом сезоне правило действует с момента PCT_T0: более ранние ходы
  // пересчитываются по-старому. Вернувшаяся после капитуляции страна под 7% не попадает, пока снова их не перерастёт (spared).
  const CAPIT_PCT = 7, PCT_T0 = (/^localhost$/.test(location.hostname) && window.__pctT0) || Date.UTC(2026, 11, 23, 3, 50);
  let pctRule = false, spared = new Set();
  const pctLim = c => Math.ceil((start0[c] || 0) * CAPIT_PCT / 100); // столько клеток нужно, чтобы не сдаться
  const pctLow = c => pctRule && !spared.has(c) && cellsOf[c].length < pctLim(c);
  const pctRuleAt = () => LIVE && season && season.shopRules !== 1 ? Math.max(0, PCT_T0 - season.start) : 0;
  // Выбывание: страна без единой клетки (пала или капитулировала) закрыта на 12 часов — её игроки не могут высадиться,
  // но могут пока воевать за другую страну. Потом 2 часа открыта: высаживайся на исконные клетки. Если к концу этих
  // 2 часов у страны меньше 20 клеток — снова капитуляция и снова 12 часов. Время падения берётся из журнала, у всех одинаковое.
  const OUT_MS = 12 * 3600e3, BACK_MS = 2 * 3600e3, BACK_MIN = 20, CYCLE = OUT_MS + BACK_MS;
  let fallAt = [], backBy = [];
  function resetOut() { fallAt = new Array(N + 1).fill(null); backBy = new Array(N + 1).fill(0); }
  // для страны без клеток: { out: true, until } — закрыта до until; { out: false, until } — открыта, вернуться можно до until
  const wallOf = t => (LIVE ? (season ? season.start : 0) : (st && st.season ? st.season.start : 0)) + t;
  // «до 17:04», «до 03:05 завтра»
  const untilTxt = t => { const d = new Date(wallOf(t)), now = new Date(), tm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return T('до ') + tm + (d.toDateString() === now.toDateString() ? '' : d.toDateString() === new Date(now.getTime() + 864e5).toDateString() ? T(' завтра') : ' ' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0')); };
  const hhmm = t => { const d = new Date(wallOf(t)), now = new Date(); const tm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return d.toDateString() === now.toDateString() ? T('сегодня в ') + tm : (d.getDate() === new Date(now.getTime() + 864e5).getDate() ? T('завтра в ') + tm : d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + T(' в ') + tm); };
  // повторная капитуляция: клетки уходят соседям (кого вокруг больше), отрезанный остаток — тому, кто держит больше её земли
  function giveBack(c) {
    const left = new Set(cellsOf[c]), to = new Map();
    for (let pass = 0; pass < 80 && left.size; pass++) {
      const now = [];
      for (const i of left) {
        const cnt = new Map();
        for (const n of nbs(i)) { const v = to.get(n) || own[n]; if (land(v) && v !== c) cnt.set(v, (cnt.get(v) || 0) + 1); }
        let best = 0, bn = 0; for (const [v, k] of cnt) if (k > bn || (k === bn && v < best)) { best = v; bn = k; }
        if (best) now.push([i, best]);
      }
      if (!now.length) break;
      for (const [i, v] of now) { to.set(i, v); left.delete(i); }
    }
    if (left.size) {
      const hold = new Int32Array(N + 1); for (let j = 0; j < own.length; j++) if (core[j] === c && land(own[j]) && own[j] !== c) hold[own[j]]++;
      let best = 0; for (let v = 1; v <= N; v++) if (hold[v] > hold[best]) best = v;
      if (best) for (const i of left) to.set(i, best);
    }
    return [...to];
  }
  // страна игрока до выбывания: если он временно воюет за другую — та, к которой можно вернуться
  const homeIdx = () => (st && st.home ? C.findIndex(x => x && x.id === st.home) : 0) || 0;
  function saveOut() {
    if (LIVE || !st) return;
    st.fall = {}; st.back = {};
    for (let c = 1; c <= N; c++) { if (fallAt[c] != null) st.fall[C[c].id] = fallAt[c]; if (backBy[c]) st.back[C[c].id] = backBy[c]; }
  }
  function loadOut() {
    if (LIVE || !st) return;
    for (const [id, t] of Object.entries(st.fall || {})) { const c = C.findIndex(x => x && x.id === id); if (c > 0) fallAt[c] = t; }
    for (const [id, t] of Object.entries(st.back || {})) { const c = C.findIndex(x => x && x.id === id); if (c > 0) backBy[c] = t; }
  }
  // попапы: страна выбыла / страна снова может вернуться
  function showOutPopup(c) {
    if(!st||lapse||st.season.over||c!==me||sealed)return;
    const o = outOf(c); if (!o) return;
    // стёрли во время окна возвращения: высадиться ещё раз или уйти в другую страну
    if (!o.out) { if (LIVE && freeSwap()) showBackPopup(c, o); return; }
    const capit = Date.now() - (capitDone.get(c) || 0) < 15000;
    if (EUM) {
      const free = C.filter((x, q) => x && q !== c && cellsOf[q].length && !euHolder(q, Date.now(), uid)).length, el = $('#away');
      el.innerHTML = '<div class="awh"><b>' + esc(T('Тебя стёрли с карты')) + '</b><button type="button" data-x="awayx" aria-label="' + esc(T('Закрыть')) + '">×</button></div><p>' + esc(capit ? T('Страна капитулировала.') : T('Страна потеряла последнюю клетку.')) + ' ' + esc(T('Для тебя турнир не окончен: возьми любую свободную страну и захватывай дальше.')) + '</p><p>' + esc(T('Свободных стран: ')) + '<b>' + free + '</b></p><button type="button" class="btn gold" data-x="swap">' + esc(T('Выбрать другую страну')) + '</button>';
      el.hidden = false; clearTimeout(awayT); return;
    }
    let h = '<div class="awh"><b>' + esc(C[c].n) + T(' выбыла</b><button type="button" data-x="awayx" aria-label="Закрыть">×</button></div>') +
      '<p>' + (capit ? T('Страна капитулировала.') : T('Страна потеряла последнюю клетку.')) + T(' Высадиться снова можно через 12 часов — <b>') + hhmm(o.until) + T('</b>. Тогда у неё будет 2 часа, чтобы набрать ') + goal(c) + T(' клеток, иначе она снова капитулирует.</p>') +
      T('<p>А пока можно воевать за другую страну. Когда ') + esc(C[c].n) + T(' откроется, предложим вернуться.</p>') +
      T('<button type="button" class="btn gold" data-x="swap">Выбрать другую страну</button>');
    const el = $('#away'); el.innerHTML = h; el.hidden = false; clearTimeout(awayT);
  }
  function showBackPopup(c, o) {
    const away = me !== c;
    let h = '<div class="awh"><b>' + esc(C[c].n) + T(' может вернуться</b><button type="button" data-x="awayx" aria-label="Закрыть">×</button></div>') +
      T('<p>Высаживайся на любую стартовую клетку страны — <b>') + untilTxt(o.until) + T('</b> нужно набрать ') + goal(c) + T(' клеток, иначе она снова капитулирует на 12 часов.</p>') +
      (away ? T('<button type="button" class="btn gold" data-x="goback">Вернуться за ') + esc(accName(C[c].n)) + '</button>' : T('<button type="button" class="btn gold" data-x="awaygo">Показать мою страну</button>') + (LIVE && freeSwap() ? ' ' + T('<button type="button" class="btn" data-x="swap">Выбрать другую страну</button>') : ''));
    const el = $('#away'); el.innerHTML = h; el.hidden = false; clearTimeout(awayT);
  }
  // сменить страну: на время выбывания своей или вернуться к ней
  let swapMode = false, outK = 0;
  const capitSince = new Map(), capitDone = new Map();
  let homeless = false;
  // страна потеряла последнюю клетку или вернулась на карту — сообщаем всем
  let fallT = 0;
  function fallen(c, by) {
    if (lapse) return;
    if (LIVE && warOn() && c !== me && by !== me) return; // в войну чужие падения — только в сводке
    // последние клетки были чужой землёй и их было мало — это капитуляция
    const capit = capitSince.has(c) || Date.now() - (capitDone.get(c) || 0) < 5000;
    if (capit) countryStamp(c, 'capit', T('Осталось слишком мало земли'));
    else countryStamp(c, 'fall', C[by] ? T('Последний удар — ') + C[by].n : '');
    if (c === me) setTimeout(() => showOutPopup(c), 3400);
  }
  function risen(c) {
    if (lapse) return;
    countryStamp(c, 'rise', backBy[c] ? T('Нужно набрать ') + goal(c) + ' ' + plural(goal(c), T('клетку'), T('клетки'), T('клеток')) + ' ' + untilTxt(backBy[c]) : T('Снова держит свою землю'));
  }
  // ---------- штамп «страна пала / снова на карте» — видят все игроки ----------
  const CSQ = [], csSeen = new Map(); let csT = 0, csBusy = false;
  function countryStamp(c, kind, sub) {
    if (lapse || !C[c]) return;
    const key = c + kind, now = Date.now();
    if (now - (csSeen.get(key) || 0) < 20000) return; csSeen.set(key, now);
    if (CSQ.length >= 3) CSQ.shift();
    CSQ.push({ c, kind, sub: sub || '' });
    if (!csBusy) csNext();
  }
  function csNext() {
    const el = $('#cstamp'), q = CSQ.shift();
    if (!q) { csBusy = false; el.hidden = true; el.innerHTML = ''; return; }
    csBusy = true;
    const { c, kind, sub } = q, rise = kind === 'rise';
    const word = rise ? T('Снова на карте') : kind === 'capit' ? T('Капитуляция') : T('Пала');
    const fl = hasFlag(c) ? flagImg(c, 30) : '<span class="csw" style="background:' + C[c].col + '"></span>';
    el.innerHTML = '<button type="button" class="cst ' + kind + '" data-cst="' + c + '" aria-label="' + esc(C[c].n + ' — ' + word + (sub ? '. ' + sub : '') + T('. Показать на карте')) + '">' +
      '<span class="cpole" aria-hidden="true"><i class="pl"></i><span class="cfl">' + fl + '</span></span>' +
      '<span class="cbd"><b class="cnm">' + esc(C[c].n) + '</b>' + (sub ? '<span class="csb">' + esc(sub) + '</span>' : '') + '</span>' +
      '<span class="cwd" aria-hidden="true">' + esc(word) + '</span></button>';
    el.hidden = false; el.className = ''; void el.offsetWidth; el.className = 'on';
    setTimeout(() => SFX.stamp(), 60);
    setTimeout(() => SFX.card(0), rise ? 380 : 520);
    setTimeout(() => SFX.stamp(), rise ? 1330 : 1480);
    clearTimeout(csT); csT = setTimeout(csHide, 5400);
  }
  function csHide() { clearTimeout(csT); const el = $('#cstamp'); if (el.hidden) return; el.className = 'off'; csT = setTimeout(csNext, 420); }
  const xyOf = i => { const c = i % COLS, r = (i - c) / COLS; return [c * S, r * S]; };
  function inView(i) { const [x, y] = xyOf(i); return x + S > view.x && x < view.x + view.w && y + S > view.y && y < view.y + view.w * CH / CW; }
  // ---------- правило соседства ----------
  // красить можно клетку, которая касается твоей территории; если родной земли не осталось — любую исконно свою (высадка домой)
  function canPaint(c, j) {
    const v = own[j];
    if (!land(v)) return v === GRAY ? 'gray' : 'sea';
    if (v === c) return 'own';
    if (!cellsOf[c].length) { const o = outOf(c); if (o && o.out) return 'out'; }
    if (!homeN[c] && core[j] === c && !dropOn()) return '';
    for (const n of nbs(j)) if (own[n] === c) return '';
    const pl = portOf.get(j); if (pl) for (const x of pl) if (ownsAny(c, x.to.cells)) return '';
    return 'far';
  }
  // ---------- высадка домой (Артур, 29.12): раз в 10 минут на всю страну, сразу 3×3, две минуты клетки держат на удар больше ----------
  // Только для ходов игроков: боты больше не ставят точки на потерянной родине, им нужна общая граница.
  const DROP_T0 = (/^localhost$/.test(location.hostname) && window.__dropT0) || Date.UTC(2026, 11, 29, 19, 20), DROP_GAP = 6e5, DROP_HOLD = 12e4; let dropAt = new Map();
  const dropOn = () => LIVE && !!season && worldNow() >= DROP_T0;
  const dropLeft = c => dropAt.has(c) ? Math.max(0, dropAt.get(c) + DROP_GAP - seasonT()) : 0;
  // можно ли игроку ходить в клетку: обычное правило соседства или высадка
  function mayPaint(c, j) { const w = canPaint(c, j); return w !== 'far' || !dropOn() || homeN[c] || core[j] !== c ? w : cityHP.has(j) ? 'city' : dropLeft(c) > 0 ? 'wait' : ''; }
  const dropMs = c => { const x = Math.max(0, Math.ceil(dropLeft(c) / 1000)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
  const dropWhy = (c, w) => w === 'wait' ? T('Высадка домой раз в 10 минут. Следующая через ') + dropMs(c) : w === 'city' ? T('В город сразу не высадиться. Выбери родную клетку рядом с ним') : '';
  function dropHome(c, j, actor) {
    const x = j % COLS, y = Math.floor(j / COLS), t = seasonT(), taken = [], from = {}; strikeU = actor;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = cellIndex(x + dx, y + dy); if (i >= 0 && core[i] === c && land(own[i]) && own[i] !== c && !cityHP.has(i)) taken.push(i); }
    for (const i of taken) { from[own[i]] = (from[own[i]] || 0) + 1; setCell(i, c, 'live'); }
    for (const [i, q] of shields) if (q[1] <= t) shields.delete(i);
    for (const i of taken) shields.set(i, [c, t + DROP_HOLD]);
    dropAt.set(c, t); const hr = Math.floor(t / 36e5); capHr[hr] = (capHr[hr] || 0) + taken.length; vecDirty = true; reconcile(seasonT());
    return { list: taken.slice(), hits: [], taken, pocket: [], from, drop: true };
  }
  // плашка и подсветка: когда высадка снова открыта, родные клетки загораются
  let dropSeen = '';
  function dropRow() {
    if (!me || !dropOn() || !seasonActive() || homeN[me] || outOf(me)?.out) return []; const left = dropLeft(me), z = capOf[me];
    return [{ k: 'god', gd: 1, id: 'dr', ph: left ? 'wait' : 'on', ic: 'g:reb', fl: flagImg(me, 18), b: T('Высадка домой'), p: left ? T('раз в 10 минут на всю страну') : T('нажми на любую родную клетку: возьмёшь участок 3×3'), at: 0, tx: left ? dropMs(me) : T('можно'), i: z ? z.core : -1 }];
  }
  function dropTick() {
    const k = !me || !dropOn() || homeN[me] || outOf(me)?.out ? '' : dropLeft(me) ? 'w' : 'r'; if (k === dropSeen) return; const was = dropSeen; dropSeen = k; myDirty = true; vecDirty = true; req();
    if (k === 'r' && !document.hidden && !liveLoading && !lapse) { toast(was === 'w' ? T('Высадка домой снова открыта') : T('Родной земли не осталось. Можно высадиться домой: нажми на любую родную клетку'), false, 5000); }
  }
  // ---------- онлайн: живые игроки по местному времени ----------
  const DAY = [0.32, 0.22, 0.16, 0.12, 0.12, 0.15, 0.24, 0.38, 0.5, 0.56, 0.6, 0.64, 0.68, 0.68, 0.66, 0.66, 0.7, 0.78, 0.88, 0.96, 1, 0.96, 0.8, 0.55];
  function localHour(c, t) { const d = new Date(t); return (d.getUTCHours() + d.getUTCMinutes() / 60 + C[c].lon / 15 + 48) % 24; }
  function botPower(c, t) {
    // активность по местному часу: ночью мало людей, днём средне, вечером пик
    if (capFall[c]) return 0; // столица пала — боты страны сдались
    const h = localHour(c, t), h0 = Math.floor(h), f = h - h0, act = DAY[h0] + (DAY[(h0 + 1) % 24] - DAY[h0]) * f;
    const wob = 0.14 * Math.sin(t / 7e5 + c * 1.7);
    // на общей карте боты не зависят от населения: страна отбивается тем сильнее, чем больше у неё отняли
    // выход к морю или океану — боты страны отбиваются на 10% сильнее
    const sea = coastN[c] > 0 ? SEA_BOT : 1;
    if (LIVE) return sea * (1 + Math.sqrt(lost[c] ? lost[c].size : 0) / 2) * Math.max(0.1, act + wob);
    return sea * C[c].on * Math.max(0, act + wob);
  }
  const SEA_BOT = 1.1;
  const online = (c, t) => Math.max(0, Math.round(botPower(c, t)));
  // ---------- столицы ----------
  // Зона столицы — клетки страны в квадрате 7×7 вокруг города. Больше половины зоны и сам город у одной чужой страны — столица пала:
  // боты страны сдаются, а захватчик получает +10% к скорости зарядов за каждую столицу (не больше +30%).
  let caps = [], capOf = [], capZone = new Map(), capFall = new Int32Array(1), start0 = new Int32Array(1), myCaps = 0;
  function buildCaps() {
    capFall = new Int32Array(N + 1); start0 = new Int32Array(N + 1);
    for (const v of orig) if (land(v)) start0[v]++;
    for (const ct of cities) {
      if (!ct.cap || !(ct.ci >= 1 && ct.ci <= N)) continue;
      // зона 7×7 вокруг города (49 клеток, у маленьких стран меньше — только свои клетки)
      const c0 = Math.floor(ct.x / S), r0 = Math.floor(ct.y / S), zone = [];
      for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) { const r = r0 + dr, c = wrapX(c0 + dc); if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue; const i = r * COLS + c; if (orig[i] === ct.ci) zone.push(i); }
      if (!zone.length) for (let dr = -8, bd = 1e9; dr <= 8; dr++) for (let dc = -8; dc <= 8; dc++) { const r = r0 + dr, c = wrapX(c0 + dc); if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue; const i = r * COLS + c; if (orig[i] === ct.ci && dr * dr + dc * dc < bd) { bd = dr * dr + dc * dc; zone[0] = i; } }
      if (!zone.length) continue;
      // центр — клетка самого города: без неё столица не падает
      let core = zone[0], cd = 1e9; for (const i of zone) { const c = i % COLS, r = (i - c) / COLS, d = (c - c0) * (c - c0) + (r - r0) * (r - r0); if (d < cd) { cd = d; core = i; } }
      const p = { ci: ct.ci, n: ct.n, zone: zone.slice(), core, by: 0, hit: false, hitT: 0, foe: 0, mine: 0, bx: 1e9, by0: 1e9, bx1: -1 }; caps.push(p); capOf[ct.ci] = p;
      for (const i of zone) { const [x, y] = xyOf(i); p.bx = Math.min(p.bx, x); p.by0 = Math.min(p.by0, y); p.bx1 = Math.max(p.bx1, x + S); p.by1 = Math.max(p.by1 || 0, y + S); }
      for (const i of p.zone) capZone.set(i, p);
      // контур зоны столицы по краям клеток — рисуется красной линией
      const zs = new Set(p.zone); p.path = new Path2D();
      for (const i of p.zone) {
        const c = i % COLS, r = (i - c) / COLS, x = c * S, y = r * S;
        if (!zs.has(i - 1) || c === 0) { p.path.moveTo(x, y); p.path.lineTo(x, y + S); }
        if (!zs.has(i + 1) || c === COLS - 1) { p.path.moveTo(x + S, y); p.path.lineTo(x + S, y + S); }
        if (!zs.has(i - COLS)) { p.path.moveTo(x, y); p.path.lineTo(x + S, y); }
        if (!zs.has(i + COLS)) { p.path.moveTo(x, y + S); p.path.lineTo(x + S, y + S); }
      }
      // подступы — клетки в 2 шагах вокруг зоны: если там чужая захваченная земля, враг на подходе
      const rg = new Set();
      for (const i of p.zone) { const c = i % COLS, r = (i - c) / COLS; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const rr = r + dr, cc = wrapX(c + dc); if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue; const j = rr * COLS + cc; if (!zs.has(j) && land(orig[j])) rg.add(j); } }
      p.ring = [...rg]; p.near = false;
    }
    buildCityHP();
    capCoreSet = new Set(caps.map(p => p.core));
  }
  // клетки городов — прочность 3, клетка столицы (центр её зоны) — 5.
  // Города, добавленные 23.12.2026 (cities2), прочнее обычной земли только со 2-го сезона: ходы первого сезона сыграны без них
  // Города у самой границы, которые попали к соседу: с 3-го сезона стоят в своей стране.
  // Раньше нельзя: клетка города прочнее обычной, и уже сыгранные ходы второго сезона дали бы другую карту
  const CITY_FIX = [['Эль-Айн', 654.8, 249.2, 'ARE'], ['Кипуши', 575.6, 350.8, 'COD'], ['Сен-Луи', 454.8, 274, 'SEN']]; let cityFixed = false;
  function buildCityHP() {
    if (!cityFixed && !EUM && season && season.n >= 3 && season.n < EU_N) {
      cityFixed = true; for (const [n, x, y, id] of CITY_FIX) { const c = (citiesAll || cities).find(q => q.ru === n), ci = cidOf(id); if (c && ci > 0) { c.x = x; c.y = y; c.ci = ci; } } cityAt = cityWas = null;
    }
    cityHP.clear();
    for (const ct of cities) {
      if (!(ct.ci >= 1 && ct.ci <= N) || (ct.z && !(season && season.shopRules === 1))) continue;
      const c0 = Math.floor(ct.x / S), r0 = Math.floor(ct.y / S); let best = -1, bd = 9;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const r = r0 + dr, c = c0 + dc; if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue; const i = r * COLS + c; if (orig[i] === ct.ci && dr * dr + dc * dc < bd) { bd = dr * dr + dc * dc; best = i; } }
      if (best >= 0) cityHP.set(best, HP_CITY);
    }
    for (const p of caps) cityHP.set(p.core, HP_CAP);
  }
  function capTick(quiet) {
    let mine = 0;
    for (const p of caps) {
      // столица пала: одна чужая страна держит больше половины зоны (25 из 49) И саму клетку города
      const cnt = new Map(); let foe = 0;
      for (const i of p.zone) { const v = own[i]; if (!land(v)) continue; if (v !== p.ci) foe++; cnt.set(v, (cnt.get(v) || 0) + 1); }
      const cv0 = own[p.core], by = land(cv0) && cv0 !== p.ci && (cnt.get(cv0) || 0) * 2 > p.zone.length ? cv0 : 0;
      const hit = foe > 0; p.foe = foe; p.mine = me ? (cnt.get(me) || 0) : 0;
      // контур показываем, только когда враг в зоне или уже захватил землю у её подступов (исходные границы не в счёт)
      // и только если это касается тебя: враг у твоей столицы или ты сам подошёл к чужой
      let near = false;
      if (me && p.ci === me) { near = hit; if (!near && p.ring) for (const i of p.ring) { const v = own[i]; if (land(v) && v !== me && v !== orig[i]) { near = true; break; } } }
      else if (me) { for (const i of p.zone) if (own[i] === me) { near = true; break; } if (!near && p.ring) for (const i of p.ring) if (own[i] === me && orig[i] !== me) { near = true; break; } }
      // взятую столицу не обводим, пока на неё не нападут: у держателя отняли клетку зоны — пунктир на минуту
      const hold = by ? (cnt.get(by) || 0) : 0;
      if (by && by === p.by && !quiet && p.hold != null && hold < p.hold) p.atkT = Date.now();
      if (by !== p.by) p.atkT = 0;
      p.hold = hold;
      if (by && !(Date.now() - (p.atkT || 0) < CAP_ATK_MS)) near = false;
      if (near !== p.near) { p.near = near; vecDirty = true; if (near && !quiet && me && p.ci !== me && !p.by) hintOnce('cap', T('Рядом столица ') + p.n + ' (' + C[p.ci].n + T('). Красный пунктир — её зона. Возьми сам город и больше половины зоны: боты страны сдадутся, а твоя энергия будет копиться на 10% быстрее.'), 8000); }
      if (hit && !p.hit && !by && !quiet && !lapse && p.ci === me && Date.now() - p.hitT > 60000) { p.hitT = Date.now(); toast(T('Столицу ') + p.n + T(' атакуют! Враг вошёл в её зону — отбивай, пока не взяли половину и сам город'), true, 6000); }
      if (foe >= 3 && !by && !quiet && !lapse) { let atk = 0, an = 0; for (const [v, n] of cnt) if (v !== p.ci && land(v) && n > an) { an = n; atk = v; } if (atk) sendAlert('capatk', p.ci, atk, foe, p.core); }
      p.hit = hit;
      if (by && by === me) mine++;
      if (by !== p.by) { const was = p.by; p.by = by; capFall[p.ci] = by; vecDirty = true; if (!quiet && !lapse) capNews(p, was); }
      if(p.disputed&&cv0===p.ci&&(cnt.get(p.ci)||0)*2>p.zone.length){p.disputed=false;if(!quiet&&p.ci===me)stamp(T('Столица отбита'),p.n)}
    }
    myCaps = mine;
    // выход к морю у своей страны: появился — штамп, пропал — предупреждение
    const has = !!me && coastN[me] > 0;
    if (seaFor === me && has !== seaHas && !quiet && !lapse) {
      if (has) stamp(T('Выход к морю'), T('боты страны отбиваются на 10% сильнее'));
      else if (cellsOf[me].length && !homeless) toast(T('Выход к морю потерян: боты твоей страны больше не получают +10%'), true, 5000);
    }
    seaFor = me; seaHas = has;
    cityTick(quiet);
  }
  let seaFor = -1, seaHas = false;
  const CAP_ATK_MS = 60000;
  const capBonus = () => 1 + 0.1 * Math.min(3, myCaps);
  // кто из игроков последним закрасил клетку города-столицы: его называем, когда столица падёт
  const capTaker = new Map(); let capCoreSet = new Set();
  function noteTaker(t, e, u) {
    if (e >= HIT_F || !u) return; const i = e >>> 8; if (!capCoreSet.has(i)) return;
    const o = capTaker.get(i); if (!o || t >= o.t) capTaker.set(i, { u, t, v: e & 255 });
  }
  function takerOf(p) {
    const o = capTaker.get(p.core); if (!o || o.v !== p.by) return null;
    const mineU = uid || devId || 'me';
    return o.u === mineU ? 'me' : (publicName(o.u));
  }
  function capNews(p, was) {
    const cn = C[p.ci].n;
    if (p.by) {
      const tk = takerOf(p), who = tk && tk !== 'me' ? tk : '';
      if (p.ci === me) { stamp(T('Столица пала'), p.n + T(' · держит ') + C[p.by].n, true); toast(T('Пала твоя столица ') + p.n + T('! Захватчик — ') + C[p.by].n + (who ? T(', последний удар по городу — ') + who : '') + T('. Боты страны сдались. Отбей город и половину зоны'), true, 6000); }
      else if (p.by === me) {
        // столицу взяла твоя страна — показываем всем её игрокам, кто это сделал
        if (tk === 'me') { onMyCapital(p); stamp(T('Столица взята'), p.n + T(' · энергия копится на 10% быстрее')); toast(T('Ты взял столицу ') + p.n + ' (' + cn + T('): её боты сдались, у всей команды энергия копится на 10% быстрее'), false, 5000); }
        else if (who) { stamp(T('Столица взята'), p.n + T(' · последний удар — ') + who); toast(T('Наша страна взяла столицу ') + p.n + ' (' + cn + T('). Последний удар по городу — ') + who + T('. Её боты сдались, у всей команды энергия копится на 10% быстрее'), false, 7000); }
        else { stamp(T('Столица взята'), p.n + T(' · энергия копится на 10% быстрее')); toast(T('Наша страна взяла столицу ') + p.n + ' (' + cn + T('): её боты сдались, у всей команды энергия копится на 10% быстрее'), false, 6000); }
      }
      else if (!(LIVE && warOn())) toast(T('Пала столица ') + p.n + ' (' + cn + T('). Захватчик — ') + C[p.by].n + (who ? T(', последний удар — ') + who : ''), false, 4500);
    } else if (was) {
      if(own[p.core]!==p.ci||p.foe*2>=p.zone.length){p.disputed=true;if(p.ci===me||was===me)toast(T('Спорная столица · ')+p.n+T('. Единого захватчика нет.'));return}
      if (p.ci === me) { stamp(T('Столица отбита'), p.n + T(' · боты снова в строю')); }
      else if (was === me) toast(T('Столицу ') + p.n + T(' у нас отбили'), true, 4000);
    }
  }
  // штамп на большое событие: котёл, столица, звание, конец сезона
  let stampT = 0;
  function stamp(big, small, bad) {
    if (lapse) return;
    const el = $('#stamp'); el.hidden = false; el.className = '';
    el.innerHTML = '<div class="stamp' + (bad ? ' bad' : '') + '"><b>' + esc(big) + '</b>' + (small ? '<span>' + esc(small) + '</span>' : '') + '</div>';
    void el.offsetWidth; el.className = 'on';
    clearTimeout(stampT); stampT = setTimeout(() => { el.className = 'off'; stampT = setTimeout(() => { el.hidden = true; }, 520); }, 2600);
  }
  // подсказки в нужный момент — по одной, один раз на устройстве
  let hintsSeen = {}; try { hintsSeen = JSON.parse(localStorage.getItem('pixwar-hints') || '{}') || {}; } catch (e) { hintsSeen = {}; }
  function hintOnce(key, text, ms) {
    if (hintsSeen[key] || lapse) return false;
    hintsSeen[key] = 1; try { localStorage.setItem('pixwar-hints', JSON.stringify(hintsSeen)); } catch (e) { /* */ }
    toast(text, false, ms || 7000); return true;
  }
  // ---------- котлы ----------
  // Чужой участок до 15 клеток, со всех сторон окружённый твоими клетками (море, серые земли и край карты — стена),
  // переходит к тебе. Участок со столицей котлом не взять — только штурмом.
  // Земля больших стран (от 5 000 клеток на старте) уходит котлом до 30 клеток; остальных стран в нём не больше 15.
  // То же с их родными осколками (homeCut). Включается с WIDE_T0: сыгранное раньше считается по-старому.
  const POCKET_MAX = 15, WIDE_N = 5000, WIDE_MAX = 30, WIDE_T0 = (/^localhost$/.test(location.hostname) && window.__wideT0) || Date.UTC(2026, 11, 27, 21, 45);
  let wideRule = false;
  const wideRuleAt = () => LIVE && season ? Math.max(0, WIDE_T0 - season.start) : 0;
  // Новые морские пути (Артур, 28.12): Каттегат и Большой Бельт, раньше Копенгаген был связан только со Швецией.
  // Включаются с EQ_T0: сыгранное раньше считается без них.
  const SEA_NEW = [['Каттегат', [216911, 216910, 215661, 215660, 216909, 218160, 218159, 218158], [214416, 214417, 213166, 215666, 213167, 215667, 216917, 214418], 0], ['Большой Бельт', [229411, 229410, 228160, 230661, 230660, 228159, 229409], [228163, 228164, 226913, 226914, 229414, 228165, 229415, 226915], 0]];
  let seaRule = false;
  const seaRuleAt = () => LIVE && season ? Math.max(0, EQ_T0 - season.start) : 0;
  function seaSet(on) { if (on === seaRule) return; seaRule = on; if (!W || !orig) return; buildRoutes(); portIdx = null; landIdx = null; narrowMap = null; vecDirty = myDirty = true; }
  const wideLand = c => wideRule && (start0[c] || 0) >= WIDE_N;
  function pockets(c, painted) {
    const taken = new Set(), out = [], max = wideRule ? WIDE_MAX : POCKET_MAX; let few = 0;
    for (const p of painted) for (const n of nbs(p)) {
      if (taken.has(n) || !land(own[n]) || own[n] === c) continue;
      const vis = new Set([n]), q = [n]; let big = false, hasCap = false, sm = wideLand(own[n]) ? 0 : 1;
      while (q.length && !big) {
        const i = q.pop(); if (capCoreSet.has(i)) hasCap = true;
        for (const m of nbs(i)) { if (vis.has(m) || !land(own[m]) || own[m] === c) continue; vis.add(m); q.push(m); if (!wideLand(own[m])) sm++; if (sm > POCKET_MAX || vis.size > max) { big = true; break; } }
      }
      if(!big&&!hasCap) for(const j of vis)if(portOf.get(j)?.some(link=>link.to.cells.some(t=>!vis.has(t)&&own[t]===own[j]))){big=true;break}
      if (!big && !hasCap && few + sm <= POCKET_MAX && out.length + vis.size <= max) { few += sm; for (const i of vis) { taken.add(i); out.push(i); } }
    }
    return out;
  }
  // ---------- награды сезона ----------
  // Империя — больше всех клеток; Экспансия — больше всех чужой земли; Прорыв — рост от стартового размера (база не меньше 200 клеток)
  function awardData() {
    const conq = new Int32Array(N + 1);
    for (let i = 0; i < own.length; i++) { const v = own[i], o = orig[i]; if (land(v) && land(o) && v !== o) conq[v]++; }
    const grow = c => (cellsOf[c].length - start0[c]) / Math.max(start0[c], 200) * 100;
    // в номинациях только страны, за которые красили люди (создатель не в счёт); если таких нет — все
    const H = new Set(); if (LIVE) for (const p of players.values()) if (!isBoss(p.u)) for (const c in p.byCountry) if (p.byCountry[c] > 0) H.add(+c);
    const best = f => { let b = 0, bv = -Infinity; for (let c = 1; c <= N; c++) { if (H.size && (!H.has(c) || !cellsOf[c].length)) continue; const v = f(c); if (v > bv || (b && v === bv && cellsOf[c].length > cellsOf[b].length)) { bv = v; b = c; } } return b ? [b, bv] : [1, 0]; };
    return { conq, grow, imp: best(c => cellsOf[c].length), exp: best(c => conq[c]), pro: best(grow) };
  }
  const pct = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(v >= 100 || v <= -100 ? 0 : 1).replace('.', DC) + '%';
  function awardsHtml(a) {
    const row = (t, d, c, v) => '<div class="rw"><span><b>' + t + '</b> <span class="mute" style="font-size:12px">' + d + '</span></span><span>' + (c ? '<span class="chip" style="background:' + C[c].col + '"></span>' + flagImg(c, 10) + esc(C[c].n) + ' · ' + v : T('<span class="mute">пока никто</span>')) + '</span></div>';
    return '<div class="box awards">' + row(T('Империя'), T('больше всех клеток'), a.imp[0], fmt(a.imp[1])) + row(T('Экспансия'), T('больше всех чужой земли'), a.exp[1] > 0 ? a.exp[0] : 0, fmt(a.exp[1])) + row(T('Прорыв'), T('рост от старта'), a.pro[1] > 0 ? a.pro[0] : 0, pct(a.pro[1])) + '</div>';
  }
  // ---------- режим фокуса ----------
  // своя страна ярче, соседи и те, кто тебя атакует, — в обычном цвете, остальной мир приглушён
  let focus = true; try { focus = localStorage.getItem('pixwar-focus') !== '0'; } catch (e) { /* */ }
  let pal = null, focusKey = '', focusS = null;
  function focusTick(force) {
    const on = !!(focus && me);
    let s = null;
    if (on) { s = new Set([me]); if (myDirty) buildMine(); for (const i of myFront) { const v = own[i]; if (land(v)) s.add(v); } for (const [, v] of lostRecent) s.add(v); }
    const key = on ? [...s].sort((a, b) => a - b).join(',') : 'off';
    if (!force && key === focusKey) return;
    focusKey = key; focusS = s;
    pal = rgb.map((c, v) => { if (!c || !v) return c; if (v === me) return c.map((x,q)=>Math.round(.4*x+.6*full[v][q])); if (!on || s.has(v)) return c; return c.map((x, q) => Math.round(x * (EUM ? 0.6 : 0.55) + (EUM ? [16, 28, 56][q] * 0.4 : [226, 220, 205][q] * 0.45))); });
    for (let i = 0; i < own.length; i++) pix(gimg, i, own[i]);
    gridDirty = cellsDirty = vecDirty = true; req();
  }
  function renderFocusBtn() { const b = $('#zfocus'); if (!b) return; b.hidden = !me; b.setAttribute('aria-pressed', String(focus)); b.title = focus ? T('Фокус включён: твоя страна и соседи яркие, остальной мир приглушён') : T('Фокус выключен: все страны в полном цвете'); }
  // ---------- боты ----------
  function botPaint(c) {
    const list = cellsOf[c];
    if (!list.length) { // возрождение: бьём по своей исконной клетке (если страна не выбыла)
      const o = outOf(c); if (o && o.out) return;
      for (let t = 0; t < 30; t++) { const j = (Math.random() * own.length) | 0; if (core[j] === c && land(own[j])) { if (hitCell(j, c)) setCell(j, c, 'bot'); return; } }
      return;
    }
    for (let t = 0; t < 40; t++) {
      const i = list[(Math.random() * list.length) | 0], ns = nbs(i);
      for(const path of portOf.get(i)||[])ns.push(...path.to.cells);
      let j = -1;
      for (const n of ns) if (land(own[n]) && own[n] !== c && core[n] === c) { j = n; break; } // сначала вернуть своё
      if (j < 0) { const n = ns[(Math.random() * ns.length) | 0]; if (land(own[n]) && own[n] !== c) j = n; }
      if (j >= 0) { if (hitCell(j, c)) setCell(j, c, 'bot'); return; }
    }
  }
  function simStep(dt, t) {
    for (let c = 1; c <= N; c++) {
      const o = online(c, t); if (!o) continue;
      const e = o * dt / (REGEN * BOT_SLOW), n = Math.floor(e) + (Math.random() < e % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) botPaint(c);
    }
  }
  let simLast = 0;
  function simTick() {
    const now = performance.now(), dt = Math.min(1500, now - (simLast || now)); simLast = now;
    if(LIVE||!me||!st||st.season.over||seasonT()>=SEASON)return;
    settle(seasonT());simStep(dt,Date.now());reconcile(seasonT());
    if (st) { const m = st.marks || (st.marks = []); if (!m.length || Date.now() - m[m.length - 1][0] > 30000) { m.push([Date.now(), logN]); if (m.length > 4000) m.splice(0, m.length - 4000); } }
    if (cellsDirty) req();
  }
  // ---------- вид и отрисовка ----------
  const k = () => CW / view.w;
  const vh = () => view.w * CH / CW;
  // мир зациклен по горизонтали: рисуем столько копий карты, сколько попадает в экран
  function eachCopy(fn) {
    const WR = COLS * S, x0 = view.x; if (W.flat) { fn(); return; }
    try { for (let o = Math.floor(x0 / WR) * WR; o < x0 + view.w; o += WR) { view.x = x0 - o; fn(); } } finally { view.x = x0; }
  }
  function resize() {
    CW = stage.clientWidth || 1; CH = stage.clientHeight || 1; dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of Object.values(cv)) { c.width = Math.round(CW * dpr); c.height = Math.round(CH * dpr); }
    setView(view.x, view.y, view.w);
  }
  function setView(x, y, w) {
    const cx0 = x + w / 2, cy0 = y + w * CH / CW / 2;
    w = Math.max(W.W / 160, Math.min(W.W * (VIEW ? 3 : 1.05), w));
    const h = w * CH / CW;
    x = cx0 - w / 2; y = cy0 - h / 2;
    // идёт смена масштаба: готовые холсты моря и берега пока растягиваются, чётко перерисуются, когда масштаб замрёт
    if (view.w && Math.abs(w - view.w) > view.w * 1e-6) { zoomT = performance.now(); clearTimeout(zoomSettle); zoomSettle = setTimeout(() => { cellsDirty = vecDirty = true; req(); }, 180); }
    view.w = w;
    const WR = COLS * S;
    view.x = w >= W.W ? (W.W - w) / 2 : W.flat ? Math.max(-w * 0.35, Math.min(W.W - w * 0.65, x)) : ((x % WR) + WR) % WR;
    // весь мир по высоте влезает — его можно сдвинуть, но не за край экрана (нужно, когда часть экрана закрыта панелью)
    view.y = h >= W.H ? Math.max(W.H - h, Math.min(0, y)) : Math.max(-h * 0.2, Math.min(W.H - h * 0.8, y));
    cellsDirty = vecDirty = true; req();
  }
  let flyRaf = 0;
  function flyTo(x, y, w, ms) {
    cancelAnimationFrame(flyRaf);
    const x0 = view.x, y0 = view.y, w0 = view.w, t0 = performance.now(), Tv = ms === undefined ? 700 : ms, a = CH / CW;
    if (!W.flat) { const WR = COLS * S; x += Math.round(((x0 + w0 / 2) - (x + w / 2)) / WR) * WR; } // лететь к ближайшей копии мира
    if (Tv <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) { setView(x, y, w); return; }
    const step = now => {
      const t = Math.min(1, (now - t0) / Tv), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const ww = Math.exp(Math.log(w0) + (Math.log(w) - Math.log(w0)) * e);
      const mx = (x0 + w0 / 2) + ((x + w / 2) - (x0 + w0 / 2)) * e, my = (y0 + w0 * a / 2) + ((y + w * a / 2) - (y0 + w0 * a / 2)) * e;
      setView(mx - ww / 2, my - ww * a / 2, ww);
      if (t < 1) flyRaf = requestAnimationFrame(step);
    };
    flyRaf = requestAnimationFrame(step);
  }
  function fitWorld(ms, inset) {
    const b0 = inset ? inset.b : 0, a = (CH - b0) / CW, w = a > W.H / W.W ? W.W : Math.min(W.W * 1.05, W.H / a);
    flyTo((W.W - w) / 2, W.H / 2 - (CH - b0) / 2 * (w / CW), w, ms);
  }
  function centerOn(c, ms, inset) {
    const list = cellsOf[c].length ? (inset ? mainCells(c) : cellsOf[c]) : origCells(c); if (!list || !list.length) { fitWorld(ms); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const i of list) { const [x, y] = xyOf(i); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + S); y1 = Math.max(y1, y + S); }
    if(x1-x0>COLS*S/2){
      const xs=[...new Set(list.map(i=>i%COLS))].sort((a,b)=>a-b);
      let cut=0,space=xs[0]+COLS-xs.at(-1);
      for(let j=1;j<xs.length;j++)if(xs[j]-xs[j-1]>space){cut=j;space=xs[j]-xs[j-1]}
      if(cut){x0=xs[cut]*S;x1=(COLS+xs[cut-1]+1)*S}
    }
    // inset — сколько экрана слева/снизу закрыто панелью: страну ставим в центр видимой части
    const l = inset ? Math.min(inset.l, CW * 0.6) : 0, rr = inset && inset.r || 0, bt = inset ? Math.min(inset.b, CH * 0.7) : 0, vw = CW - l - rr, vhh = CH - bt;
    const ext = Math.max((x1 - x0) * CW / vw, (y1 - y0) * CW / vhh);
    let w = Math.max(W.W / 40, Math.min(W.W, ext * (inset ? inset.f || 2.2 : 3.2)));
    if(w>=W.W&&ext<W.W)w=Math.min(W.W*.998,ext*1.14);
    // на телефоне клетки должны быть крупными, чтобы попадать пальцем
    if (CW < 760 && !inset) w = Math.min(W.W, Math.max(ext * 1.3, Math.min(w, CW * S / 26)));
    const u = w / CW;
    flyTo((x0 + x1) / 2 - (l + vw / 2) * u, (y0 + y1) / 2 - (vhh / 2) * u, w, ms);
  }
  // самая большая часть страны (материк без дальних островов) — её и показываем при выборе и в кадре 9:16
  function mainCells(c) {
    const L = labels.find(x => x.c === c && x.main), all = cellsOf[c];
    if (!L || all.length < 2) return all;
    let i0 = -1, bd = Infinity;
    for (const i of all) { const [x, y] = xyOf(i), d = (x - L.x) * (x - L.x) + (y - L.y) * (y - L.y); if (d < bd) { bd = d; i0 = i; } }
    const seen = new Set([i0]), q = [i0];
    for (let h = 0; h < q.length; h++) for (const n of nbs(q[h])) if (own[n] === c && !seen.has(n)) { seen.add(n); q.push(n); }
    return q;
  }
  const origCells = c => { const o = []; for (let i = 0; i < orig.length; i++) if (orig[i] === c) o.push(i); return o; };
  const millerY = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
  const geo = (lon, lat) => [(lon + 180) / 0.36, (millerY(84) - millerY(lat)) * 1000 / (2 * Math.PI)];
  const EU_PARTS = [[T('Северная Европа'), -5, 5, 616, 428], [T('Западная Европа'), 51, 277, 357, 654], [T('Центральная Европа'), 290, 406, 548, 613], [T('Южная Европа'), 11, 520, 479, 807], [T('Балканы'), 385, 570, 649, 827], [T('Восточная Европа'), 487, 87, 1000, 632], [T('Турция и Кавказ'), 580, 542, 986, 810]];
  const PARTS = [[T('Европа'), -12, 34, 45, 71], [T('Ближний Восток и Кавказ'), 25, 12, 63, 44], [T('Азия'), 58, -2, 150, 56], [T('Африка'), -20, -36, 55, 38], [T('Северная Америка'), -170, 6, -50, 72], [T('Южная Америка'), -85, -56, -32, 13], [T('Океания'), 110, -48, 180, 2]];
  function goPart(i) { const [, a0, b0, a1, b1] = (EUM ? EU_PARTS : PARTS)[i], [x0, y1] = EUM ? [a0, b1] : geo(a0, b0), [x1, y0] = EUM ? [a1, b0] : geo(a1, b1), a = CH / CW, w = EUM && a > 1.2 ? Math.min((x1 - x0) * 1.06, (y1 - y0) / a * 1.7) : Math.max(x1 - x0, (y1 - y0) / a) * 1.06; flyTo((x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - w * a / 2, w); }
  function req() { if (!rq) rq = requestAnimationFrame(frame); }
  function frame(t) {
    rq = 0;
    if (cellsDirty) drawCells();
    if (vecDirty) drawVec();
    drawFx(t);
    xyTick();
    if (flashes.length || (lapse && lapse.play) || (!lapse && hot.length && !calmMotion)) req();
  }
  // в турнире карта ночная: тёмное море, яркие страны, светлый берег; у карты мира всё по-старому
  const NT = (day, night) => EUM ? night : day;
  const SEA = NT('#BCD7E4', '#0A1428'), SEA_LINE = NT('rgba(52,104,124,', 'rgba(74,108,176,');
  function drawCells() {
    cellsDirty = false;
    const g = cx.cells, kk = k() * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.cells.width, cv.cells.height);
    const src = lapse ? lapse.cv : grid;
    if (lapse) { if (lapse.dirty) { lapse.ctx.putImageData(lapse.img, 0, 0); lapse.dirty = false; } }
    else if (gridDirty) { gctx.putImageData(gimg, 0, 0); gridDirty = partDirty = false; dx0 = dy0 = 1e9; dx1 = dy1 = -1; }
    else if (partDirty) { gctx.putImageData(gimg, 0, 0, dx0, dy0, dx1 - dx0 + 1, dy1 - dy0 + 1); partDirty = false; dx0 = dy0 = 1e9; dx1 = dy1 = -1; }
    g.imageSmoothingEnabled = false;
    eachCopy(() => drawCellsAt(g, kk, src));
    // море с сеткой градусов и береговыми линиями подкладывается под сушу (швы клеток остаются только на суше).
    // На мелком масштабе весь мир моря рисуется один раз под текущий масштаб, а при сдвиге карты только копируется — без пересчёта
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over';
    const wb = worldBg(kk);
    if (wb) {
      const sc = kk / wbK, ww = wb.width * sc, hh = wb.height * sc, y0 = Math.round(-view.y * kk), y1 = y0 + hh, H2 = cv.cells.height;
      eachCopy(() => (sc === 1 ? g.drawImage(wb, Math.round(-view.x * kk), y0) : g.drawImage(wb, -view.x * kk, -view.y * kk, ww, hh)));
      // над и под миром (если он ниже экрана) — просто море
      g.fillStyle = SEA; if (y0 > 0) g.fillRect(0, 0, cv.cells.width, y0); if (y1 < H2) g.fillRect(0, y1, cv.cells.width, H2 - y1);
    } else { const v = viewBg(kk); blitView(g, v, v.cv, kk); }
    if (EUM) { g.fillStyle = SEA; g.fillRect(0, 0, cv.cells.width, cv.cells.height); }
    g.globalCompositeOperation = 'source-over';
  }
  let wbCv = null, wbK = 0, vb = null, zoomT = 0, zoomSettle = 0;
  const zooming = () => performance.now() - zoomT < 170;
  // крупный масштаб: море, сетка, береговые линии, а также берег, озёра и реки рисуются на холст чуть больше экрана (запас 15% с каждой стороны);
  // пока карта двигается в пределах запаса, холсты только копируются, перерисовка — когда вышли за запас или сменился масштаб
  function blitView(g, v, c, kk) {
    const sc = kk / v.kk, x = (v.x0 - view.x) * kk, y = (v.y0 - view.y) * kk;
    if (Math.abs(sc - 1) < 1e-6) g.drawImage(c, Math.round(x), Math.round(y)); else g.drawImage(c, x, y, c.width * sc, c.height * sc);
  }
  function viewBg(kk) {
    const kp = kk / dpr, vw = view.w, vhh = vh();
    if (vb && (Math.abs(vb.kk - kk) < 1e-6 || zooming()) && view.x >= vb.x0 && view.y >= vb.y0 && view.x + vw <= vb.x0 + vb.w && view.y + vhh <= vb.y0 + vb.h) return vb;
    const m = 0.15, w = vw * (1 + 2 * m), h = vhh * (1 + 2 * m), x0 = view.x - vw * m, y0 = view.y - vhh * m, W2 = Math.ceil(w * kk), H2 = Math.ceil(h * kk);
    if (vb && Math.abs(vb.kk - kk) < 1e-6 && vb.cv.width === W2 && vb.cv.height === H2) {
      // масштаб тот же: сдвигаем готовую картинку на целое число точек и дорисовываем только полосы, которые открылись по краям
      const dx = Math.round((x0 - vb.x0) * kk), dy = Math.round((y0 - vb.y0) * kk);
      if (Math.abs(dx) < W2 * 0.7 && Math.abs(dy) < H2 * 0.7) {
        for (const c of [vb.cv, vb.top]) { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.drawImage(c, -dx, -dy); g.globalCompositeOperation = 'source-over'; }
        vb.x0 += dx / kk; vb.y0 += dy / kk;
        if (dx) paintView(vb, kp, dx > 0 ? W2 - dx : 0, 0, Math.abs(dx), H2);
        if (dy) paintView(vb, kp, dx < 0 ? -dx : 0, dy > 0 ? H2 - dy : 0, W2 - Math.abs(dx), Math.abs(dy));
        return vb;
      }
    }
    const c1 = (vb && vb.cv) || document.createElement('canvas'), c2 = (vb && vb.top) || document.createElement('canvas');
    c1.width = W2; c1.height = H2; c2.width = W2; c2.height = H2;
    vb = { kk, x0, y0, w, h, cv: c1, top: c2 }; paintView(vb, kp, 0, 0, W2, H2);
    return vb;
  }
  // море и берег в прямоугольнике холста (в точках холста)
  function paintView(v, kp, rx, ry, rw, rh) {
    const kk = v.kk, WR = COLS * S, X0 = v.x0 + rx / kk, X1 = X0 + rw / kk, Y0 = v.y0 + ry / kk, Y1 = Y0 + rh / kk, b = v.cv.getContext('2d'), t = v.top.getContext('2d');
    for (const g of [b, t]) { g.setTransform(1, 0, 0, 1, 0, 0); g.save(); g.beginPath(); g.rect(rx, ry, rw, rh); g.clip(); }
    b.fillStyle = SEA; b.fillRect(rx, ry, rw, rh); t.clearRect(rx, ry, rw, rh);
    for (let o = W.flat ? 0 : Math.floor(X0 / WR) * WR; o < (W.flat ? 1 : X1); o += WR) {
      const r = [X0 - o, Y0, X1 - o, Y1];
      b.setTransform(kk, 0, 0, kk, (o - v.x0) * kk, -v.y0 * kk); b.lineWidth = 1 / kk; b.strokeStyle = NT('rgba(52,104,124,.09)', 'rgba(130,160,220,.08)'); b.stroke(paths.grat); waterLines(b, kp, r);
      t.setTransform(kk, 0, 0, kk, (o - v.x0) * kk, -v.y0 * kk); drawShores(t, kk, kp, r);
    }
    for (const g of [b, t]) g.restore();
  }
  // готовое море всего мира под точный масштаб: строится, когда меняется масштаб, пока картинка не шире 4096 px
  function worldBg(kk) {
    const w = Math.ceil(W.W * kk), h = Math.ceil(W.H * kk);
    if (w > 4096 || h > 4096 || !WL || k() < 0.55) return null;
    vb = null;
    if (wbCv && (Math.abs(wbK - kk) < 1e-6 || zooming())) return wbCv;
    if (!wbCv) wbCv = document.createElement('canvas');
    wbCv.width = w; wbCv.height = h; wbK = kk;
    const b = wbCv.getContext('2d'); b.fillStyle = SEA; b.fillRect(0, 0, w, h);
    b.setTransform(kk, 0, 0, kk, 0, 0); b.lineWidth = 1 / kk; b.strokeStyle = NT('rgba(52,104,124,.09)', 'rgba(130,160,220,.08)'); b.stroke(paths.grat);
    if (!wlImg) buildWL();
    b.imageSmoothingEnabled = true; b.drawImage(wlImg, 0, 0, W.W, W.H);
    return wbCv;
  }
  // береговые линии, как на гравированных картах: тонкие линии вдоль берега, всё дальше и бледнее.
  // Мелкий масштаб — одна заранее нарисованная картинка на весь мир; крупный — линии только для видимых кусков берега.
  let WL = true, wlImg = null;
  const WL_SC = 2.5;
  // Берег, реки и озёра разложены на короткие куски с рамками: вблизи обводим только то, что попадает на экран,
  // а не береговую линию целиком (из-за неё карта замирала при сдвиге). Озёра режем по контурам, иначе их не залить
  const chunks = {};
  function lineChunks(name) {
    if (chunks[name]) return chunks[name]; const out = [], whole = name === 'lakes', N2 = 16;
    for (const sp of W[name].split('M')) {
      if (!sp) continue; const v = sp.replace('Z', '').split('L'), q = v.map(t => t.split(',').map(Number));
      for (let a = 0; a === 0 || a < v.length - 1; a += whole ? v.length : N2) {
        const e = whole ? v.length : Math.min(v.length, a + N2 + 1); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let n = a; n < e; n++) { const [x, y] = q[n]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        out.push([x0, y0, x1, y1, whole ? 'M' + sp : 'M' + v.slice(a, e).join('L')]);
      }
    }
    return chunks[name] = out;
  }
  // путь из кусков, которые видны в прямоугольнике r с запасом m; без r — весь
  const seenPath = (name, r, m) => r ? new Path2D(lineChunks(name).filter(c => c[0] < r[2] + m && c[2] > r[0] - m && c[1] < r[3] + m && c[3] > r[1] - m).map(c => c[4]).join('')) : paths[name];
  function buildWL() {
    const c2 = document.createElement('canvas'); c2.width = Math.ceil(W.W * WL_SC); c2.height = Math.ceil(W.H * WL_SC);
    const g = c2.getContext('2d'); g.scale(WL_SC, WL_SC); g.lineJoin = 'round'; g.lineCap = 'round';
    for (const [d, a2] of [[5.6, 0.16], [2.8, 0.3]]) { g.lineWidth = 2 * d; g.strokeStyle = SEA_LINE + a2 + ')'; g.stroke(paths.coast); g.lineWidth = 2 * d - 0.5; g.strokeStyle = SEA; g.stroke(paths.coast); }
    wlImg = c2;
  }
  function waterLines(g, kp, r) {
    if (!WL || kp < 0.55 || !paths.coast) return;
    if (kp < 2.6) { if (!wlImg) buildWL(); g.imageSmoothingEnabled = true; g.drawImage(wlImg, 0, 0, W.W, W.H); return; }
    const pth = seenPath('coast', r || [view.x, view.y, view.x + view.w, view.y + vh()], 13 / kp);
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    for (const [d, a2] of [[12, 0.22], [7.5, 0.36], [3.6, 0.55]]) {
      g.lineWidth = 2 * d / kp; g.strokeStyle = SEA_LINE + a2 + ')'; g.stroke(pth);
      g.lineWidth = (2 * d - 1.3) / kp; g.strokeStyle = SEA; g.stroke(pth);
    }
    g.restore();
  }
  function drawCellsAt(g, kk, src) {
    g.setTransform(kk, 0, 0, kk, -view.x * kk, -view.y * kk);
    g.imageSmoothingEnabled = false;
    g.drawImage(src, 0, 0, COLS * S, ROWS * S);
    // при приближении клетки становятся «пикселями» с тонкими швами
    const cp = S * k();
    if (cp >= 7) {
      const c0 = Math.max(0, Math.floor(view.x / S)), c1 = Math.min(COLS, Math.ceil((view.x + view.w) / S)), r0 = Math.max(0, Math.floor(view.y / S)), r1 = Math.min(ROWS, Math.ceil((view.y + vh()) / S));
      // швы между клетками — едва заметные: сильной линией остаётся только граница стран
      g.strokeStyle = 'rgba(29,34,36,' + Math.min(0.16, 0.06 + (cp - 7) / 180).toFixed(3) + ')'; g.lineWidth = Math.max(0.75, Math.min(1.5, cp * 0.04)) / kk;
      g.globalCompositeOperation = 'source-atop'; g.beginPath();
      for (let c = c0; c <= c1; c++) { g.moveTo(c * S, r0 * S); g.lineTo(c * S, r1 * S); }
      for (let r = r0; r <= r1; r++) { g.moveTo(c0 * S, r * S); g.lineTo(c1 * S, r * S); }
      g.stroke(); g.globalCompositeOperation = 'source-over';
    }
    // границы между странами — тёмной линией по краям клеток: видно, где кончается одна страна и начинается другая, даже если цвета похожи
    if (cp >= 2.5) {
      const c0 = Math.max(0, Math.floor(view.x / S)), c1 = Math.min(COLS - 1, Math.ceil((view.x + view.w) / S)), r0 = Math.max(0, Math.floor(view.y / S)), r1 = Math.min(ROWS - 1, Math.ceil((view.y + vh()) / S));
      const cur = lapse ? lapse.own : own, at = i => cur[i];
      const pth = new Path2D();
      for (let r = r0; r <= r1; r++) {
        const row = r * COLS;
        for (let c = c0; c <= c1; c++) {
          const i = row + c, v = at(i); if (!land(v)) continue;
          if (c < COLS - 1) { const w2 = at(i + 1); if (land(w2) && w2 !== v) { pth.moveTo((c + 1) * S, r * S); pth.lineTo((c + 1) * S, (r + 1) * S); } }
          if (r < ROWS - 1) { const w2 = at(i + COLS); if (land(w2) && w2 !== v) { pth.moveTo(c * S, (r + 1) * S); pth.lineTo((c + 1) * S, (r + 1) * S); } }
        }
      }
      g.lineCap = 'square'; g.strokeStyle = NT('rgba(29,34,36,', 'rgba(10,20,40,') + Math.min(0.85, (EUM ? 0.62 : 0.45) + cp / 40).toFixed(2) + ')'; g.lineWidth = Math.max(1.2, Math.min(3, cp * 0.16)) / kk; g.stroke(pth);
    }
  }
  function drawVec() {
    vecDirty = false;
    const g = cx.vec, kk = k() * dpr, kp = k();
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.vec.width, cv.vec.height);
    const wt = worldTop(kk, kp);
    if (wt) { const sc = kk / wtK; eachCopy(() => (sc === 1 ? g.drawImage(wt, Math.round(-view.x * kk), Math.round(-view.y * kk)) : g.drawImage(wt, -view.x * kk, -view.y * kk, wt.width * sc, wt.height * sc))); }
    else { const v = viewBg(kk); blitView(g, v, v.top, kk); }
    eachCopy(() => drawVecAt(g, kk, kp));
    drawFrame(g, kp);
  }
  // Градусная рамка, как у листа топографической карты: чёрно-белые деления — настоящие градусы долготы и широты того,
  // что сейчас на экране; в углу — номер листа по разграфке миллионной карты (у Армении K-38).
  const lonAt = x => { let l = (view.x + x / k()) * 0.36 - 180; l = ((l + 180) % 360 + 360) % 360 - 180; return l; };
  const latAt = y => { const m = millerY(84) - (view.y + y / k()) * 2 * Math.PI / 1000; return (Math.atan(Math.exp(m / 1.25)) - Math.PI / 4) / 0.4 * 180 / Math.PI; };
  const yOfLat = lat => (geo(0, lat)[1] - view.y) * k();
  function sheetNo(lon, lat) {
    const row = 'ABCDEFGHIJKLMNOPQRSTUV'[Math.min(21, Math.floor(Math.abs(lat) / 4))], col = Math.min(60, Math.floor((lon + 180) / 6) + 1);
    return (lat < 0 ? 'S' : '') + row + '-' + col;
  }
  const degTxt = (v, pos, neg) => Math.round(Math.abs(v)) + '°' + (Math.round(v) === 0 ? '' : ' ' + (v > 0 ? pos : neg));
  let sheetTxt = '';
  function drawFrame(g, kp) {
    const B = CW > 760 ? 8 : 6, Tv = 3, o = B - Tv - 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = NT('#EEF1EC', '#0E1B33'); g.fillRect(0, 0, CW, B); g.fillRect(0, CH - B, CW, B); g.fillRect(0, 0, B, CH); g.fillRect(CW - B, 0, B, CH);
    // карта Европы в своей проекции: деления рамки ровные, без градусов
    if (W.flat) {
      const st = [5, 10, 20, 40, 80].find(x => x * kp >= 24) || 160; g.fillStyle = '#D9A02B';
      for (let L = Math.floor(view.x / st) * st; (L - view.x) * kp < CW; L += st) { const a = Math.max(B, (L - view.x) * kp), b = Math.min(CW - B, (L + st - view.x) * kp); if (b > a && Math.round(L / st) % 2 === 0) { g.fillRect(a, o, b - a, Tv); g.fillRect(a, CH - B + 1, b - a, Tv); } }
      for (let L = Math.floor(view.y / st) * st; (L - view.y) * kp < CH; L += st) { const a = Math.max(B, (L - view.y) * kp), b = Math.min(CH - B, (L + st - view.y) * kp); if (b > a && Math.round(L / st) % 2 === 0) { g.fillRect(o, a, Tv, b - a); g.fillRect(CW - B + 1, a, Tv, b - a); } }
      g.strokeStyle = '#D9A02B'; g.lineWidth = 1; g.strokeRect(B - 0.5, B - 0.5, CW - 2 * B + 1, CH - 2 * B + 1);
      if (sheetTxt !== 'EU') { sheetTxt = 'EU'; const el = $('#sheetno'); if (el) el.innerHTML = T('Битва за Европу') + T('<small>одна клетка ≈ 8 км</small>'); }
      return;
    }
    // шаг делений по масштабу: деление не уже ~24 px
    const degPx = kp / 0.36, steps = [0.5, 1, 2, 5, 10, 15, 30, 45], st = steps.find(x => x * degPx >= 24) || 90;
    g.fillStyle = '#1D2224';
    // долгота — сверху и снизу
    const l0 = (view.x) * 0.36 - 180, first = Math.floor(l0 / st) * st;
    const labels = [];
    for (let L = first; ; L += st) {
      const x0 = Math.max(B, (L + 180) / 0.36 * kp - view.x * kp), x1 = Math.min(CW - B, (L + st + 180) / 0.36 * kp - view.x * kp);
      if (x0 >= CW - B) break;
      if (x1 > x0 && Math.round(L / st) % 2 === 0) { g.fillRect(x0, o, x1 - x0, Tv); g.fillRect(x0, CH - B + 1, x1 - x0, Tv); }
      const xt = (L + 180) / 0.36 * kp - view.x * kp; if (xt > B + 30 && xt < CW - B - 30 && Math.round(L / st) % 2 === 0) labels.push([xt, 'x', ((L + 180) % 360 + 360) % 360 - 180]);
    }
    // широта — слева и справа (шаг тот же в градусах, проекция растягивает к полюсам)
    const latTop = latAt(B), latBot = latAt(CH - B);
    for (let L = Math.floor(latBot / st) * st; L < latTop + st; L += st) {
      const ya = yOfLat(Math.min(84, L + st)), yb = yOfLat(Math.max(-60, L)), y0 = Math.max(B, ya), y1 = Math.min(CH - B, yb);
      if (y1 > y0 && Math.round(L / st) % 2 === 0) { g.fillRect(o, y0, Tv, y1 - y0); g.fillRect(CW - B + 1, y0, Tv, y1 - y0); }
      const yt = yOfLat(L); if (L > -60 && L < 84 && yt > B + 24 && yt < CH - B - 24 && Math.round(L / st) % 2 === 0) labels.push([yt, 'y', L]);
    }
    g.strokeStyle = '#1D2224'; g.lineWidth = 1; g.strokeRect(B - 0.5, B - 0.5, CW - 2 * B + 1, CH - 2 * B + 1);
    // подписи градусов — у верхнего и левого края, бледно, чтобы не спорить с картой
    if (CW > 520) {
      g.font = '500 11px "Golos Text", system-ui, sans-serif'; g.textBaseline = 'top'; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(238,241,236,.9)'; g.fillStyle = 'rgba(29,34,36,.7)';
      let lastX = -99, lastY = -99;
      for (const [p, ax, v] of labels) {
        if (ax === 'x') { const t = degTxt(v, T('в. д.'), T('з. д.')); if (p - lastX < 70) continue; lastX = p; g.textAlign = 'center'; g.strokeText(t, p, B + 3); g.fillText(t, p, B + 3); }
        else { const t = degTxt(v, T('с. ш.'), T('ю. ш.')); if (p - lastY < 40) continue; lastY = p; g.textAlign = 'left'; g.strokeText(t, B + 4, p - 6); g.fillText(t, B + 4, p - 6); }
      }
    }
    const cl = lonAt(CW / 2), ca = latAt(CH / 2), t = sheetNo(cl, Math.max(-87, Math.min(87, ca)));
    if (t !== sheetTxt) { sheetTxt = t; const el = $('#sheetno'); if (el) el.innerHTML = T('Лист ') + t + T('<small>в центре ≈ ') + Math.round(32 * Math.cos(Math.max(-80, Math.min(80, ca)) * Math.PI / 180)) + T(' км по ширине</small>'); }
  }
  function drawShores(g, kk, kp, r) {
    const m = 3 / kp, lk = seenPath('lakes', r, m);
    g.lineJoin = 'round';
    g.fillStyle = SEA; g.fill(lk);
    g.lineWidth = 0.9 / kk; g.strokeStyle = NT('rgba(52,104,124,.7)', 'rgba(120,150,210,.55)'); g.stroke(lk);
    if (kp > 1.6) { g.lineWidth = Math.min(1.6, 0.4 + kp * 0.08) / kk; g.strokeStyle = NT('rgba(52,104,124,.55)', 'rgba(14,30,66,.5)'); g.stroke(seenPath('rivers', r, m)); }
    g.lineWidth = 1.15 / kk; g.strokeStyle = NT('rgba(37,78,94,.9)', 'rgba(150,178,232,.9)'); g.stroke(seenPath('coast', r, m));
  }
  let wtCv = null, wtK = 0;
  function worldTop(kk, kp) {
    const w = Math.ceil(W.W * kk), h = Math.ceil(W.H * kk);
    if (w > 4096 || h > 4096) return null;
    if (wtCv && (Math.abs(wtK - kk) < 1e-6 || zooming())) return wtCv;
    if (!wtCv) wtCv = document.createElement('canvas');
    wtCv.width = w; wtCv.height = h; wtK = kk;
    const b = wtCv.getContext('2d'); b.setTransform(kk, 0, 0, kk, 0, 0); drawShores(b, kk, kp);
    return wtCv;
  }
  function drawVecAt(g, kk, kp) {
    // берег, озёра и реки уже скопированы из кэша в drawVec
    g.setTransform(kk, 0, 0, kk, -view.x * kk, -view.y * kk);
    g.lineJoin = 'round';
    if (layers.damage&&dmgSet.size && !lapse) drawSplit(g, kk);
    // начальная территория своей страны — сплошной чёрной линией, видна только тому, кто за неё играет
    if (me&&layers.borders) {
      if (origFor !== me) buildOrigBorder();
      g.save(); g.lineCap = 'square'; g.lineJoin = 'miter'; g.lineWidth = Math.max(1.6, Math.min(3, 1.2 + kp * 0.14)) / kk; g.strokeStyle = NT('rgba(29,34,36,.95)', 'rgba(255,244,205,.95)'); g.stroke(origPath); g.restore();
    }
    // столичный регион (зона 7×7) — красной обводкой, когда клетки уже различимы
    if (layers.caps&&!lapse && S * kp >= 2) {
      g.save(); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.lineWidth = Math.max(1.6, Math.min(2.8, 1.2 + kp * 0.12)) / kk;
      g.setLineDash([7 / kp, 4.5 / kp]); g.strokeStyle = '#B8322A';
      for (const p of caps) if (p.path && (p.near||capZone.get(targetCell?.i)===p)) g.stroke(p.path);
      g.restore();
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if(layers.names)drawLabels(g, kp);
  }
  // подбитая клетка заполняется цветом нападающего с той стороны, откуда идёт атака:
  // нападающий снизу — заливка растёт снизу вверх, сбоку — сбоку, с угла — от угла по диагонали.
  // Доля = сколько ударов уже нанесено из прочности: при прочности 2 после первого удара — ровно половина.
  function atkDir(i, v) {
    const c = i % COLS, r = (i - c) / COLS; let ax = 0, ay = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const rr = r + dy; if (rr < 0 || rr >= ROWS) continue;
      if (own[rr * COLS + (c + dx + COLS) % COLS] !== v) continue;
      const w = dx && dy ? 0.6 : 1; ax += dx * w; ay += dy * w;
    }
    if (Math.abs(ax) < 1e-6 && Math.abs(ay) < 1e-6) return [0, 1]; // через море, бомбой или со всех сторон — снизу
    const k = Math.round(Math.atan2(ay, ax) / (Math.PI / 4));
    return [Math.round(Math.cos(k * Math.PI / 4)), Math.round(Math.sin(k * Math.PI / 4))];
  }
  // многоугольник заливки и линия раздела в координатах карты
  function splitShape(x, y, f, dx, dy) {
    if (!dx || !dy) {
      const L = f * S;
      if (dy > 0) return [[[x, y + S - L], [x + S, y + S - L], [x + S, y + S], [x, y + S]], [[x, y + S - L], [x + S, y + S - L]]];
      if (dy < 0) return [[[x, y], [x + S, y], [x + S, y + L], [x, y + L]], [[x, y + L], [x + S, y + L]]];
      if (dx > 0) return [[[x + S - L, y], [x + S, y], [x + S, y + S], [x + S - L, y + S]], [[x + S - L, y], [x + S - L, y + S]]];
      return [[[x, y], [x + L, y], [x + L, y + S], [x, y + S]], [[x + L, y], [x + L, y + S]]];
    }
    // угол: (u, w) — от угла внутрь клетки
    const ox = dx > 0 ? x + S : x, oy = dy > 0 ? y + S : y, su = dx > 0 ? -1 : 1, sw = dy > 0 ? -1 : 1, P = (u, w) => [ox + su * u, oy + sw * w];
    if (f <= 0.5) { const a = Math.sqrt(2 * f) * S; return [[P(0, 0), P(a, 0), P(0, a)], [P(a, 0), P(0, a)]]; }
    const b = Math.sqrt(2 * (1 - f)) * S;
    return [[P(0, 0), P(S, 0), P(S, S - b), P(S - b, S), P(0, S)], [P(S, S - b), P(S - b, S)]];
  }
  function drawSplit(g, kk) {
    const P = pal || rgb, px = 1 / kk * dpr;
    g.save(); g.lineWidth = 1 * px; g.strokeStyle = 'rgba(29,34,36,.45)';
    for (const i of dmgSet) {
      const d = dmgOf(i); if (!d || !inView(i)) continue;
      const v = dmgBy[i], c = P[v]; if (!c) continue;
      const [x, y] = xyOf(i), f = Math.min(1, d / hpOf(i)), [dx, dy] = atkDir(i, v), [poly, cut] = splitShape(x, y, f, dx, dy);
      g.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      g.beginPath(); poly.forEach(([px2, py2], q) => q ? g.lineTo(px2, py2) : g.moveTo(px2, py2)); g.closePath(); g.fill();
      // линия раздела — чтобы части читались и на похожих цветах
      g.beginPath(); g.moveTo(cut[0][0], cut[0][1]); g.lineTo(cut[1][0], cut[1][1]); g.stroke();
    }
    g.restore();
  }
  // подпись зоны столицы: звезда, город и сколько клеток зоны у тебя (или у врага, если столица твоя)
  function capLabel(g, p, kp, below) {
    const own0 = p.ci === me, tot = p.zone.length;
    const txt = p.by ? (p.by === me ? p.n + T(' · взята тобой') : p.n + T(' пала · держит ') + C[p.by].n) : own0 ? p.n + T(' · у врага ') + p.foe + T(' из ') + tot : p.n + T(' · твоих ') + p.mine + T(' из ') + tot + (own[p.core] === me ? T(' · город твой') : '');
    g.font = '600 12px "Golos Text", system-ui, sans-serif';
    const tw = g.measureText(txt).width, h = 22, w = tw + 30;
    let x = sx(p.bx), y = below ? sy(p.by1) + 5 : sy(p.by0) - h - 5;
    if (x > CW || x + w < 0 || y > CH || y + h + (p.bx1 - p.bx) * kp < 0) return;
    // не залезать под колонку кнопок справа (на телефоне она стоит поверх карты)
    let rx = CW; const ce = document.getElementById('ctl');
    if (ce) { const r = ce.getBoundingClientRect(), cr = cv.fx.getBoundingClientRect(); if (r.width && y + h > r.top - cr.top && y < r.bottom - cr.top) rx = Math.min(rx, r.left - cr.left - 4); }
    x = Math.max(6, Math.min(rx - w - 6, x)); y = Math.max(6, y);
    g.fillStyle = 'rgba(246,247,243,.96)'; g.strokeStyle = '#B8322A'; g.lineWidth = 1.2;
    g.beginPath(); g.rect(x, y, w, h); g.fill(); g.stroke();
    // звезда рисуется линиями, без символа шрифта
    const cx2 = x + 13, cy2 = y + h / 2 + 0.5; g.beginPath();
    for (let q = 0; q < 10; q++) { const r = q % 2 ? 2.6 : 6, an = -Math.PI / 2 + q * Math.PI / 5; g.lineTo(cx2 + r * Math.cos(an), cy2 + r * Math.sin(an)); }
    g.closePath(); g.fillStyle = own0 ? '#2457A6' : '#B8322A'; g.fill();
    g.fillStyle = '#1D2224'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + 23, y + h / 2 + 0.5);
  }
  // граница начальной территории своей страны по краям клеток, ступеньками (по берегу не рисуется — там береговая линия)
  let origPath = null, origFor = -1;
  function buildOrigBorder() {
    origFor = me; origPath = new Path2D(); if (!me) return;
    for (let i = 0; i < orig.length; i++) {
      if (orig[i] !== me) continue;
      const c = i % COLS, r = (i - c) / COLS;
      const side = (j, x0, y0, x1, y1) => { const w2 = orig[j]; if (w2 !== WATER && w2 !== me) { origPath.moveTo(x0, y0); origPath.lineTo(x1, y1); } };
      if (c > 0) side(i - 1, c * S, r * S, c * S, (r + 1) * S);
      if (c < COLS - 1) side(i + 1, (c + 1) * S, r * S, (c + 1) * S, (r + 1) * S);
      if (r > 0) side(i - COLS, c * S, r * S, (c + 1) * S, r * S);
      if (r < ROWS - 1) side(i + COLS, c * S, (r + 1) * S, (c + 1) * S, (r + 1) * S);
    }
  }
  const sx = x => (x - view.x) * k(), sy = y => (y - view.y) * k();
  const STAR = '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" style="vertical-align:-1px"><path d="M6 .6l1.6 3.4 3.7.5-2.7 2.5.7 3.7L6 8.9 2.7 10.7l.7-3.7L.7 4.5l3.7-.5z" fill="currentColor"/></svg>';
  const STAR_O = STAR.replace('fill="currentColor"', 'fill="none" stroke="currentColor" stroke-width="1.2"');
  const TICK = T('<svg width="14" height="14" viewBox="0 0 14 14" aria-label="есть" style="vertical-align:-2px"><path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  function drawLabels(g, kp) {
    const boxes = [], hit = b => boxes.some(o => o[0] < b[2] && b[0] < o[2] && o[1] < b[3] && b[1] < o[3]);
    if(lapse&&$('#lbox').classList.contains('frame')){
      const margin=(CW-$('#lbox').getBoundingClientRect().width)/2;
      boxes.push([-1e6,-1e6,margin+10,1e6],[CW-margin-10,-1e6,1e6,1e6],[0,0,CW,76],[0,CH-74,CW,CH]);
    }
    labDrawn.clear(); labOff.clear(); if (VIEW) labLog = [];
    // порядок важности: твоя страна → столицы → другие страны → остальные города
    const myL = labels.filter(L => L.c === me), others = labels.filter(L => L.c !== me);
    const shown = [];
    if (VIEW) evFade(g);
    if (EUM && !towns) euTowns();
    for (const c of EUM ? towns : cities) {
      const need = EUM ? (c.cap ? 0.8 : c.big ? 2.2 : c.pop >= 500 ? 3.4 : c.pop >= 120 ? Math.max(4.6, Math.min(7, c.zm)) : Math.max(6.4, Math.min(9, c.zm))) : c.cap ? 2.6 : Math.max(c.zm, c.pop >= 500 ? 4 : 6);
      if (kp < need) continue;
      const x = sx(c.x), y = sy(c.y); if (x < -40 || y < -20 || x > CW + 40 || y > CH + 20) continue;
      shown.push({ c, x, y });
    }
    shown.sort((a, b) => b.c.cap - a.c.cap || b.c.pop - a.c.pop);
    const caps = shown.filter(s2 => s2.c.cap), rest = shown.filter(s2 => !s2.c.cap);
    countryLabels(g, kp, myL, boxes, hit);
    if (lapse) { countryLabels(g, kp, others, boxes, hit); cityLabels(g, caps, boxes, hit); cityLabels(g, rest, boxes, hit); return; }
    cityLabels(g, caps, boxes, hit);
    countryLabels(g, kp, others, boxes, hit);
    roamNames(g, kp, boxes, hit);
    if (VIEW) evMarks(g, kp, boxes);
    cityLabels(g, rest, boxes, hit);
  }
  // города турнира: рисунок из eu-cities.png, под ним название; взятый город минуту горит, потом над ним флаг захватчика
  let towns = null, euArt = null, euArtImg = null, euFireT = 0;
  const EU_REG = {"NOR":"n","SWE":"n","FIN":"n","ISL":"n","DNK":"n","EST":"n","LVA":"n","LTU":"n","GBR":"b","IRL":"b","FRA":"w","BEL":"w","NLD":"w","LUX":"w","DEU":"w","CHE":"w","AUT":"w","PRT":"s","ESP":"s","ITA":"s","GRC":"s","CYP":"s","HRV":"s","MNE":"s","MKD":"s","ALB":"s","POL":"c","CZE":"c","SVK":"c","HUN":"c","SVN":"c","SRB":"c","BIH":"c","ROU":"c","BGR":"c","MDA":"c","UNK":"c","RUS":"e","UKR":"e","BLR":"e","TUR":"t","AZE":"t","CYN":"t","ARM":"k","GEO":"k"}, EU_FAM = 'Стамбул,Барселона,Санкт-Петербург,Милан,Мюнхен,Венеция,Флоренция,Кёльн,Краков,Одесса,Эдинбург,Севилья,Казань,Гданьск,Салоники'.split(',');
  function euTowns() {
    towns = cities.concat((W.town3 || []).map(([n, x, y, pop, ci, z]) => ({ n: LANG === 'en' && EN.city[n] || n, ru: n, x, y, pop, cap: 0, ci, z: 0, zm: z })));
    towns.forEach((c, q) => {
      const id = C[c.ci].id, fam = !c.cap && EU_FAM.includes(c.ru); let h = 7; for (const x of c.ru) h = (h * 31 + x.charCodeAt(0)) >>> 0;
      c.sp = c.cap ? id : fam ? c.ru : EU_REG[id] + (c.pop >= 500 ? 2 : c.pop >= 120 ? 1 : 0) + h % 4; c.big = c.cap || fam ? 1 : 0;
      const x0 = Math.floor(c.x / S), y0 = Math.floor(c.y / S); let b = -1, bd = 99; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = cellIndex(x0 + dx, y0 + dy); if (i >= 0 && orig[i] === c.ci && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; b = i; } } c.i = c.cap && capOf[c.ci] ? capOf[c.ci].core : b;
    });
    const im = new Image(); im.onload = () => { euArtImg = im; vecDirty = true; req(); }; im.src = 'eu-cities.png'; fetch('eu-cities.json').then(r => r.json()).then(j => { euArt = j; vecDirty = true; req(); $('#lgbody').innerHTML = legendHtml(); }).catch(() => {});
  }
  // во сколько раз увеличить рисунок: целое число точек экрана, иначе пиксели размоются
  const euScale = c => { const f = c < 3.6 ? 0.5 : c < 13 ? 1 : c < 22 ? 1.5 : c < 38 ? 2 : 3, n = Math.max(1, Math.round(f * dpr)); return n / dpr; };
  function euCities(g, list, boxes, hit) {
    const cp = S * k(), F = euScale(cp), now = seasonT(), draw = []; let fire = false;
    for (const { c, x, y } of list) {
      const a = euArt[c.sp]; if (!a) continue; const w = a[2] * F, h = a[3] * F, yb = Math.round((y + cp * 0.45) * dpr) / dpr, x0 = Math.round((x - a[4] * F) * dpr) / dpr, b = [x0, yb - h, x0 + w, yb];
      if (hit([b[0] + 2, b[1] + 2, b[2] - 2, b[3]])) continue; boxes.push(b);
      const o = c.i >= 0 ? own[c.i] : c.ci, took = land(o) && o !== c.ci, burn = took && !lapse && now - since[c.i] < 60000, fell = c.cap && capOf[c.ci] && capOf[c.ci].by; let lb = null;
      if (cp >= 3.6) { const fs = c.cap ? 12.5 : 11.5; g.font = (c.cap ? 700 : 600) + ' ' + fs + 'px "Golos Text", system-ui, sans-serif'; const tw = g.measureText(c.n).width; lb = [x - tw / 2 - 2, yb + 1, x + tw / 2 + 2, yb + fs + 4]; if (hit(lb)) lb = null; else boxes.push(lb); }
      draw.push({ c, a, x, w, h, x0, yb, o, took, burn, fell, lb }); if (burn) fire = true;
    }
    // дальние (выше на экране) рисуем первыми
    draw.sort((p, q) => p.yb - q.yb); g.imageSmoothingEnabled = F * dpr < 1; const t = calmMotion ? 0 : Date.now(), spr = (n, x, y, z) => { const q = euArt[n]; if (q) g.drawImage(euArtImg, q[0], q[1], q[2], q[3], Math.round((x - q[4] * z) * dpr) / dpr, Math.round((y - q[3] * z) * dpr) / dpr, q[2] * z, q[3] * z); };
    for (const d of draw) {
      if (F >= 1) { g.fillStyle = 'rgba(10,20,40,.34)'; g.beginPath(); g.ellipse(d.x0 + d.w / 2 + 1, d.yb, d.w / 2 + 1, 2.2 * F, 0, 0, 6.29); g.fill(); }
      g.drawImage(euArtImg, d.a[0], d.a[1], d.a[2], d.a[3], d.x0, d.yb - d.h, d.w, d.h);
      if (d.burn && F >= 1) {
        const sd = d.c.i; for (let q = 0; q < (d.c.big ? 3 : 2); q++) { const fx = d.x0 + d.w * (0.2 + 0.6 * ((sd * (q + 3) * 37 % 100) / 100)), fy = d.yb - d.h * (0.1 + 0.42 * ((sd * (q + 1) * 53 % 100) / 100)), n = Math.floor(t / 140 + q * 1.7 + sd) % 4; spr('s' + (Math.floor(t / 260 + q) % 4), fx + 2 * F, fy - 5 * F, F); spr('f' + n, fx, fy, F); }
      } else if (d.took) {
        const v = d.fell || d.o, hh = Math.max(8, 6 * F), ww = hh * 1.5, fx = d.x0 + d.w / 2, top = d.yb - d.h - hh - 5;
        g.fillStyle = '#0A1428'; g.fillRect(fx - 1.5, top - 1.5, 3, hh + 9); g.fillRect(fx, top - 1.5, ww + 3, hh + 3); g.fillStyle = '#FFFFFF'; g.fillRect(fx - 0.5, top - 0.5, 1, hh + 6);
        if (hasFlag(v)) g.drawImage(flagBitmap(C[v].id, Math.round(hh)), fx + 1.5, top, ww, hh); else { g.fillStyle = C[v].colFull; g.fillRect(fx + 1.5, top, ww, hh); }
      }
      if (d.lb) {
        g.textAlign = 'center'; g.textBaseline = 'top'; g.font = (d.c.cap ? 700 : 600) + ' ' + (d.c.cap ? 12.5 : 11.5) + 'px "Golos Text", system-ui, sans-serif'; g.lineJoin = 'round'; g.lineWidth = 3.2; g.strokeStyle = 'rgba(10,20,40,.88)'; g.fillStyle = d.fell ? '#FFB4A8' : d.c.cap ? '#FFE9A6' : '#FFFFFF'; g.strokeText(d.c.n, d.x, d.yb + 3); g.fillText(d.c.n, d.x, d.yb + 3);
      }
    }
    g.textAlign = 'start'; g.textBaseline = 'middle';
    if (fire && !calmMotion && !euFireT && !document.hidden) euFireT = setTimeout(() => { euFireT = 0; vecDirty = true; req(); }, 150);
  }
  function cityLabels(g, list, boxes, hit) {
    if (EUM && euArt && euArtImg) { euCities(g, list, boxes, hit); return; }
    g.textAlign = 'start'; g.textBaseline = 'middle';
    for (const { c, x, y } of list) {
      const fs = c.cap ? 12.5 : 11.5; g.font = (c.cap ? 700 : 500) + ' ' + fs + 'px "Golos Text", system-ui, sans-serif';
      const cp2 = c.cap ? capOf[c.ci] : null, holder=cp2?(lapse?holderAt(cp2,lapse.own):cp2.by):0,fell=!!holder, pin = c.cap && !fell && hasFlag(c.ci);
      const tw = g.measureText(c.n).width, mb = pin ? [x - 4, y - 18, x + 18, y + 4] : [x - 5, y - 5, x + 5, y + 5];
      if (hit(mb)) continue;
      const lb = [x + 8, y - fs * 0.62, x + 10 + tw, y + fs * 0.62], lb2 = [x - 10 - tw, y - fs * 0.62, x - 8, y + fs * 0.62];
      const L = !hit(lb) ? lb : !hit(lb2) ? lb2 : null;
      // столица — квадрат с точкой, город — кружок (как на картах); павшая столица — цвета захватчика в красной рамке
      if (pin) drawPin(g, c.ci, x, y);
      else if (c.cap) { g.fillStyle = fell ? C[holder].colFull : '#F6F7F3'; g.strokeStyle = fell ? '#B8322A' : '#1D2224'; g.lineWidth = fell ? 2.2 : 1.4; g.beginPath(); g.rect(x - 4.5, y - 4.5, 9, 9); g.fill(); g.stroke(); g.fillStyle = '#1D2224'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
      else { g.fillStyle = '#F6F7F3'; g.strokeStyle = '#1D2224'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 2.8, 0, 6.29); g.fill(); g.stroke(); }
      boxes.push(mb);
      if (!L) continue;
      boxes.push(L);
      g.lineWidth = 3; g.strokeStyle = 'rgba(246,247,243,.92)'; g.fillStyle = c.cap ? '#1D2224' : '#3A4449';
      g.strokeText(c.n, L[0], y); g.fillText(c.n, L[0], y);
    }
  }
  // ---------- флаги ----------
  // Только страны, за которые реально играют. Рисуются упрощённо, «атласными» красками штабной карты:
  // приглушённые цвета, бумажная подложка и чернильная рамка — как отпечатанные на листе, а не яркие картинки.
  // Пропорции у всех одинаковые, 3:2. Мелкие гербы заменены простыми знаками — на 12–20 пикселях их всё равно не видно.
  const FC = { R: '#B5382E', W: '#F3F1E8', B: '#2C539A', N: '#1F3463', L: '#4F86C2', S: '#3E9BC3', G: '#2E7A4C', D: '#1E5B3A', Y: '#D8A83A', O: '#D9803A', K: '#2A2D2F', M: '#7D2A34', T: '#8A5A2E' };
  const UJ = ['uj'];
  const FLAGS = {
    RUS: [['h', 'WBR']], UKR: [['h', 'BY']], POL: [['h', 'WR']], DEU: [['h', 'KRY']], FRA: [['v', 'BWR']], ITA: [['v', 'GWR']],
    BLR: [['h', 'RG', [2, 1]], ['r', 'W', 0, 0, 0.32, 2], ...[0.25, 0.75, 1.25, 1.75].map(y => ['p', 'R', [0.16, y - 0.18, 0.27, y, 0.16, y + 0.18, 0.05, y]])],
    GBR: [['r', 'N', 0, 0, 3, 2], UJ],
    ESP: [['h', 'RYR', [1, 2, 1]], ['r', 'M', 0.62, 0.72, 0.32, 0.56]],
    PRT: [['v', 'GR', [2, 3]], ['c', 'Y', 1.2, 1, 0.42], ['c', 'R', 1.2, 1, 0.27], ['c', 'W', 1.2, 1, 0.15]],
    NLD: [['h', 'RWB']], BEL: [['v', 'KYR']], AUT: [['h', 'RWR']], IRL: [['v', 'GWO']], HUN: [['h', 'RWG']], ROU: [['v', 'BYR']], BGR: [['h', 'WGR']],
    CHE: [['r', 'R', 0, 0, 3, 2], ['r', 'W', 1.31, 0.45, 0.38, 1.1], ['r', 'W', 0.95, 0.81, 1.1, 0.38]],
    SWE: [['r', 'B', 0, 0, 3, 2], ['x', 'Y', 1.1, 0.36]], DNK: [['r', 'R', 0, 0, 3, 2], ['x', 'W', 1.1, 0.3]], FIN: [['r', 'W', 0, 0, 3, 2], ['x', 'B', 1.1, 0.46]],
    NOR: [['r', 'R', 0, 0, 3, 2], ['x', 'W', 1.1, 0.52], ['x', 'N', 1.1, 0.26]],
    EST: [['h', 'LKW']], LVA: [['h', 'MWM', [2, 1, 2]]], LTU: [['h', 'YGR']],
    CZE: [['h', 'WR'], ['p', 'B', [0, 0, 1.4, 1, 0, 2]]],
    SVK: [['h', 'WBR'], ['p', 'W', [0.62, 0.48, 1.38, 0.48, 1.38, 1.18, 1, 1.56, 0.62, 1.18]], ['p', 'R', [0.7, 0.56, 1.3, 0.56, 1.3, 1.14, 1, 1.46, 0.7, 1.14]], ['r', 'W', 0.96, 0.66, 0.08, 0.6], ['r', 'W', 0.82, 0.86, 0.36, 0.08]],
    MDA: [['v', 'BYR'], ['r', 'T', 1.32, 0.68, 0.36, 0.64]],
    SRB: [['h', 'RBW'], ['r', 'W', 0.6, 0.48, 0.5, 0.86], ['r', 'R', 0.65, 0.53, 0.4, 0.76], ['r', 'W', 0.82, 0.55, 0.06, 0.72], ['r', 'W', 0.67, 0.87, 0.36, 0.06]],
    HRV: [['h', 'RWB'], ...[0, 1, 2, 3].flatMap(a => [0, 1, 2, 3, 4].map(b => ['r', (a + b) % 2 ? 'W' : 'R', 1.26 + a * 0.12, 0.62 + b * 0.15, 0.12, 0.15]))],
    GRC: [['h', 'BWBWBWBWB'], ['r', 'B', 0, 0, 1.11, 1.11], ['r', 'W', 0.45, 0, 0.21, 1.11], ['r', 'W', 0, 0.45, 1.11, 0.21]],
    GEO: [['r', 'W', 0, 0, 3, 2], ['r', 'R', 1.3, 0, 0.4, 2], ['r', 'R', 0, 0.8, 3, 0.4], ...[[0.65, 0.4], [2.35, 0.4], [0.65, 1.6], [2.35, 1.6]].flatMap(([x, y]) => [['r', 'R', x - 0.06, y - 0.2, 0.12, 0.4], ['r', 'R', x - 0.2, y - 0.06, 0.4, 0.12]])],
    ARM: [['h', 'RBO']],
    AZE: [['h', 'SRG'], ['cr', 'W', 1.38, 1, 0.3, 0.1, 'R'], ['s', 'W', 1.76, 1, 0.13, 8]],
    KAZ: [['r', 'S', 0, 0, 3, 2], ['c', 'Y', 1.55, 0.9, 0.34], ['r', 'Y', 0.16, 0, 0.12, 2]],
    UZB: [['h', 'SRWRG', [10, 1, 10, 1, 10]], ['cr', 'W', 0.5, 0.33, 0.2, 0.08, 'S'], ['s', 'W', 0.95, 0.2, 0.06], ['s', 'W', 1.15, 0.2, 0.06], ['s', 'W', 1.35, 0.2, 0.06], ['s', 'W', 0.95, 0.45, 0.06], ['s', 'W', 1.15, 0.45, 0.06]],
    KGZ: [['r', 'R', 0, 0, 3, 2], ['c', 'Y', 1.5, 1, 0.48], ['c', 'R', 1.5, 1, 0.27], ['l', 'R', 1.5, 0.74, 1.5, 1.26, 0.06], ['l', 'R', 1.26, 1, 1.74, 1, 0.06]],
    TJK: [['h', 'RWG', [2, 3, 2]], ['p', 'Y', [1.3, 1.12, 1.3, 0.88, 1.4, 0.98, 1.5, 0.82, 1.6, 0.98, 1.7, 0.88, 1.7, 1.12]]],
    TKM: [['r', 'G', 0, 0, 3, 2], ['r', 'M', 0.38, 0, 0.42, 2], ...[0.3, 0.7, 1.1, 1.5].map(y => ['p', 'Y', [0.59, y, 0.7, y + 0.2, 0.59, y + 0.4, 0.48, y + 0.2]]), ['cr', 'W', 1.3, 0.48, 0.24, 0.1, 'G']],
    MNG: [['v', 'RBR'], ['r', 'Y', 0.4, 0.62, 0.2, 0.92], ['c', 'Y', 0.5, 0.42, 0.1]],
    TUR: [['r', 'R', 0, 0, 3, 2], ['cr', 'W', 1.12, 1, 0.5, 0.13, 'R'], ['s', 'W', 1.66, 1, 0.2]],
    ISR: [['r', 'W', 0, 0, 3, 2], ['r', 'B', 0, 0.22, 3, 0.3], ['r', 'B', 0, 1.48, 3, 0.3], ['sp', 'B', [1.5, 0.62, 1.83, 1.2, 1.17, 1.2], 0.07], ['sp', 'B', [1.5, 1.38, 1.83, 0.8, 1.17, 0.8], 0.07]],
    IRN: [['h', 'GWR'], ['c', 'R', 1.5, 1, 0.2]],
    SAU: [['r', 'D', 0, 0, 3, 2], ['r', 'W', 0.78, 0.88, 1.4, 0.07], ['r', 'W', 0.78, 0.77, 0.09, 0.18], ['r', 'W', 0.93, 0.61, 0.09, 0.34], ['r', 'W', 1.07, 0.83, 0.09, 0.12], ['r', 'W', 1.21, 0.69, 0.09, 0.26], ['r', 'W', 1.36, 0.55, 0.09, 0.40], ['r', 'W', 1.50, 0.81, 0.09, 0.14], ['r', 'W', 1.65, 0.65, 0.09, 0.30], ['r', 'W', 1.79, 0.75, 0.09, 0.20], ['r', 'W', 1.94, 0.59, 0.09, 0.36], ['r', 'W', 2.08, 0.83, 0.09, 0.12], ['r', 'W', 0.85, 1.22, 1.3, 0.06], ['r', 'W', 2.1, 1.16, 0.06, 0.18]],
    ARE: [['h', 'GWK'], ['r', 'R', 0, 0, 0.75, 2]],
    EGY: [['h', 'RWK'], ['c', 'Y', 1.5, 1, 0.17]],
    ZAF: [['h', 'RB'], ['p', 'W', [0, 0, 0.9, 0, 1.75, 0.74, 3, 0.74, 3, 1.26, 1.75, 1.26, 0.9, 2, 0, 2]], ['p', 'G', [0, 0.2, 0.75, 0.2, 1.62, 0.86, 3, 0.86, 3, 1.14, 1.62, 1.14, 0.75, 1.8, 0, 1.8]], ['p', 'Y', [0, 0.4, 0.82, 1, 0, 1.6]], ['p', 'K', [0, 0.52, 0.66, 1, 0, 1.48]]],
    CHN: [['r', 'R', 0, 0, 3, 2], ['s', 'Y', 0.5, 0.5, 0.3], ['s', 'Y', 1, 0.2, 0.1], ['s', 'Y', 1.2, 0.4, 0.1], ['s', 'Y', 1.2, 0.7, 0.1], ['s', 'Y', 1, 0.9, 0.1]],
    JPN: [['r', 'W', 0, 0, 3, 2], ['c', 'R', 1.5, 1, 0.6]],
    KOR: [['r', 'W', 0, 0, 3, 2], ['c', 'B', 1.5, 1, 0.5], ['a', 'R', 1.5, 1, 0.5, Math.PI, 2 * Math.PI], ['c', 'R', 1.25, 1, 0.25], ['c', 'B', 1.75, 1, 0.25], ['l', 'K', 0.634, 0.738, 0.832, 0.390, 0.08], ['l', 'K', 0.521, 0.674, 0.719, 0.326, 0.08], ['l', 'K', 0.408, 0.610, 0.606, 0.262, 0.08], ['l', 'K', 2.168, 0.390, 2.366, 0.738, 0.08], ['l', 'K', 2.281, 0.326, 2.479, 0.674, 0.08], ['l', 'K', 2.394, 0.262, 2.592, 0.610, 0.08], ['l', 'K', 0.832, 1.610, 0.634, 1.262, 0.08], ['l', 'K', 0.719, 1.674, 0.521, 1.326, 0.08], ['l', 'K', 0.606, 1.738, 0.408, 1.390, 0.08], ['l', 'K', 2.366, 1.262, 2.168, 1.610, 0.08], ['l', 'K', 2.479, 1.326, 2.281, 1.674, 0.08], ['l', 'K', 2.592, 1.390, 2.394, 1.738, 0.08]],
    PRK: [['h', 'BWRWB', [6, 1, 16, 1, 6]], ['c', 'W', 0.95, 1, 0.38], ['s', 'R', 0.95, 1, 0.33]],
    IND: [['h', 'OWG'], ['c', 'B', 1.5, 1, 0.22], ['c', 'W', 1.5, 1, 0.15], ['c', 'B', 1.5, 1, 0.05]],
    PAK: [['v', 'WD', [1, 3]], ['cr', 'W', 1.85, 1, 0.45, 0.13, 'D'], ['s', 'W', 2.16, 0.83, 0.13]],
    VNM: [['r', 'R', 0, 0, 3, 2], ['s', 'Y', 1.5, 1, 0.55]], IDN: [['h', 'RW']], THA: [['h', 'RWNWR', [1, 1, 2, 1, 1]]],
    USA: [['h', 'RWRWRWRWRWRWR'], ['r', 'N', 0, 0, 1.2, 1.08], ...[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3, 4].map(c => ['c', 'W', 0.15 + c * 0.225, 0.17 + r * 0.25, 0.045]))],
    CAN: [['v', 'RWR', [1, 2, 1]], ['p', 'R', [1.5, 0.35, 1.62, 0.62, 1.8, 0.55, 1.74, 0.86, 1.92, 0.82, 1.86, 1.04, 1.98, 1.1, 1.62, 1.32, 1.55, 1.62, 1.45, 1.62, 1.38, 1.32, 1.02, 1.1, 1.14, 1.04, 1.08, 0.82, 1.26, 0.86, 1.2, 0.55, 1.38, 0.62]]],
    MEX: [['v', 'GWR'], ['c', 'T', 1.5, 0.98, 0.22], ['a', 'G', 1.5, 1.02, 0.3, 0.2, 2.94]],
    BRA: [['r', 'G', 0, 0, 3, 2], ['p', 'Y', [0.28, 1, 1.5, 0.22, 2.72, 1, 1.5, 1.78]], ['c', 'N', 1.5, 1, 0.45], ['l', 'W', 1.07, 0.9, 1.93, 1.1, 0.08]],
    ARG: [['h', 'SWS'], ['c', 'Y', 1.5, 1, 0.17]],
    CHL: [['h', 'WR'], ['r', 'B', 0, 0, 1, 1], ['s', 'W', 0.5, 0.5, 0.25]],
    COL: [['h', 'YBR', [2, 1, 1]]],
    CUB: [['h', 'BWBWB'], ['p', 'R', [0, 0, 1.3, 1, 0, 2]], ['s', 'W', 0.43, 1, 0.22]],
    AUS: [['r', 'N', 0, 0, 3, 2], ['uj', 0, 0, 1.5, 1], ['s', 'W', 0.75, 1.5, 0.25, 7], ['s', 'W', 2.25, 0.45, 0.11, 7], ['s', 'W', 2.6, 0.92, 0.11, 7], ['s', 'W', 2.25, 1.65, 0.12, 7], ['s', 'W', 1.92, 0.85, 0.11, 7]],
    SOM: [['r', 'L', 0, 0, 3, 2], ['s', 'W', 1.5, 1, 0.55]],
    GTM: [['v', 'LWL'], ['c', 'G', 1.5, 1.03, 0.4], ['c', 'W', 1.5, 1.01, 0.3], ['p', 'W', [1.28, 0.5, 1.72, 0.5, 1.5, 1]], ['l', 'T', 1.3, 0.8, 1.7, 1.28, 0.05], ['l', 'T', 1.7, 0.8, 1.3, 1.28, 0.05], ['r', 'Y', 1.32, 0.98, 0.36, 0.2], ['p', 'G', [1.36, 0.72, 1.44, 0.66, 1.52, 0.68, 1.6, 0.82, 1.6, 0.98, 1.68, 1.3, 1.6, 1.3, 1.5, 1, 1.42, 0.92, 1.43, 0.76]], ['p', 'R', [1.45, 0.8, 1.53, 0.84, 1.52, 0.97, 1.44, 0.91]]],
    NZL: [['r', 'N', 0, 0, 3, 2], ['uj', 0, 0, 1.5, 1], ...[[2.25, 0.45], [2.58, 0.92], [2.25, 1.62], [1.94, 0.86]].flatMap(([x, y]) => [['s', 'W', x, y, 0.15], ['s', 'R', x, y, 0.1]])]
  };
  // Флаги остальных стран: только для аватарок в профиле (на карте и в списках остаются прежние)
  const FULL = c => ['r', c, 0, 0, 3, 2], EAGLE = [1.5, 0.52, 1.62, 0.36, 1.8, 0.46, 1.66, 0.64, 2.2, 0.62, 1.98, 0.95, 2.08, 1.14, 1.7, 1.2, 1.5, 1.7, 1.3, 1.2, 0.92, 1.14, 1.02, 0.95, 0.8, 0.62, 1.34, 0.64, 1.2, 0.46, 1.38, 0.36];
  const FLAGS2 = {
    URY: [['h', 'WBWBWBWBW'], ['r', 'W', 0, 0, 1.11, 1.11], ['s', 'Y', 0.55, 0.55, 0.42, 8], ['c', 'Y', 0.55, 0.55, 0.24]],
    MYS: [['h', 'RWRWRWRWRWRWRW'], ['r', 'N', 0, 0, 1.5, 1.14], ['cr', 'Y', 0.58, 0.57, 0.4, 0.1, 'N'], ['s', 'Y', 1, 0.57, 0.3, 11]],
    BOL: [['h', 'RYG'], ['c', 'T', 1.5, 1, 0.2]], PER: [['v', 'RWR']],
    CYP: [FULL('W'), ['p', 'O', [0.8, 0.95, 1.4, 0.78, 2.2, 0.42, 1.85, 0.98, 1.4, 1.24, 0.95, 1.2]], ['l', 'G', 1, 1.45, 1.5, 1.66, 0.08], ['l', 'G', 2, 1.45, 1.5, 1.66, 0.08]],
    PSE: [['h', 'KWG'], ['p', 'R', [0, 0, 1, 1, 0, 2]]],
    LBN: [['h', 'RWR', [1, 2, 1]], ['p', 'G', [1.5, 0.56, 2.05, 1.32, 0.95, 1.32]], ['r', 'T', 1.42, 1.3, 0.16, 0.16]],
    ETH: [['h', 'GYR'], ['c', 'B', 1.5, 1, 0.46], ['s', 'Y', 1.5, 1, 0.36]],
    SSD: [['h', 'KWRWG', [6, 1, 6, 1, 6]], ['p', 'B', [0, 0, 1.2, 1, 0, 2]], ['s', 'Y', 0.4, 1, 0.28]],
    KEN: [['h', 'KWRWG', [6, 1, 6, 1, 6]], ['p', 'K', [1.5, 0.3, 1.9, 1, 1.5, 1.7, 1.1, 1]], ['p', 'R', [1.5, 0.5, 1.76, 1, 1.5, 1.5, 1.24, 1]], ['c', 'W', 1.5, 1, 0.11]],
    MWI: [['h', 'KRG'], ['a', 'R', 1.5, 0.67, 0.42, Math.PI, 2 * Math.PI]],
    TZA: [['p', 'G', [0, 0, 3, 0, 0, 2]], ['p', 'S', [3, 0, 3, 2, 0, 2]], ['p', 'Y', [0, 2, 0, 1.4, 2.1, 0, 3, 0, 3, 0.6, 0.9, 2]], ['p', 'K', [0, 2, 0, 1.6, 2.4, 0, 3, 0, 3, 0.4, 0.6, 2]]],
    SYR: [['h', 'GWK'], ['s', 'R', 0.75, 1, 0.26], ['s', 'R', 1.5, 1, 0.26], ['s', 'R', 2.25, 1, 0.26]],
    SOL: [['h', 'GWR'], ['s', 'K', 1.5, 1, 0.3]], SUR: [['h', 'GWRWG', [2, 1, 4, 1, 2]], ['s', 'Y', 1.5, 1, 0.38]],
    GUY: [FULL('G'), ['p', 'W', [0, 0, 3, 1, 0, 2]], ['p', 'Y', [0, 0.1, 2.75, 1, 0, 1.9]], ['p', 'K', [0, 0, 1.6, 1, 0, 2]], ['p', 'R', [0, 0.14, 1.4, 1, 0, 1.86]]],
    MAR: [FULL('R'), ['s', 'D', 1.5, 1, 0.5]],
    ESH: [['h', 'KWG'], ['p', 'R', [0, 0, 1, 1, 0, 2]], ['cr', 'R', 1.62, 1, 0.24, 0.07, 'W'], ['s', 'R', 1.98, 1, 0.13]],
    CRI: [['h', 'BWRWB', [1, 1, 2, 1, 1]]], NIC: [['h', 'LWL'], ['p', 'L', [1.5, 0.76, 1.76, 1.2, 1.24, 1.2]], ['p', 'Y', [1.5, 0.92, 1.64, 1.15, 1.36, 1.15]]],
    COG: [['p', 'G', [0, 0, 2, 0, 0, 2]], ['p', 'Y', [1.9, 0, 3, 0, 3, 0.1, 1.1, 2, 0, 2, 0, 1.9]], ['p', 'R', [3, 0, 3, 2, 1, 2]]],
    COD: [FULL('S'), ['p', 'Y', [0, 2, 0, 1.45, 2.35, 0, 3, 0, 3, 0.5, 0.6, 2]], ['p', 'R', [0, 2, 0, 1.6, 2.5, 0, 3, 0, 3, 0.36, 0.45, 2]], ['s', 'Y', 0.6, 0.45, 0.36]],
    BTN: [['p', 'Y', [0, 0, 3, 0, 0, 2]], ['p', 'O', [3, 0, 3, 2, 0, 2]], ['l', 'W', 0.6, 1.5, 1.2, 1.3, 0.24], ['l', 'W', 1.1, 1.35, 1.8, 0.7, 0.24], ['l', 'W', 1.7, 0.72, 2.4, 0.5, 0.24]],
    NAM: [['p', 'B', [0, 0, 3, 0, 0, 2]], ['p', 'G', [3, 0, 3, 2, 0, 2]], ['p', 'W', [0, 2, 0, 1.35, 2.05, 0, 3, 0, 3, 0.65, 0.95, 2]], ['p', 'R', [0, 2, 0, 1.5, 2.25, 0, 3, 0, 3, 0.5, 0.75, 2]], ['s', 'Y', 0.65, 0.5, 0.36, 12], ['c', 'Y', 0.65, 0.5, 0.22]],
    OMN: [['h', 'WRG'], ['r', 'R', 0, 0, 0.8, 2], ['c', 'W', 0.4, 0.34, 0.13]],
    KHM: [['h', 'BRB', [1, 2, 1]], ['r', 'W', 0.95, 1.15, 1.1, 0.2], ['r', 'W', 1.08, 0.92, 0.18, 0.25], ['r', 'W', 1.41, 0.72, 0.18, 0.45], ['r', 'W', 1.74, 0.92, 0.18, 0.25]],
    LUX: [['h', 'RWS']],
    MKD: [FULL('R'), ...[[0, 0, 0.45, 0], [1.25, 0, 1.75, 0], [2.55, 0, 3, 0], [0, 2, 0.45, 2], [1.25, 2, 1.75, 2], [2.55, 2, 3, 2], [0, 0.78, 0, 1.22], [3, 0.78, 3, 1.22]].map(q => ['p', 'Y', [1.5, 1, ...q]]), ['c', 'R', 1.5, 1, 0.44], ['c', 'Y', 1.5, 1, 0.36]],
    ALB: [FULL('R'), ['p', 'K', EAGLE]], MNE: [FULL('Y'), ['r', 'R', 0.16, 0.13, 2.68, 1.74], ['p', 'Y', EAGLE]],
    UNK: [FULL('B'), ['p', 'Y', [1.25, 0.9, 1.55, 0.68, 1.9, 1.05, 1.72, 1.38, 1.45, 1.62, 1.15, 1.25]], ...[[0.7, 0.5], [1.05, 0.36], [1.5, 0.3], [1.95, 0.36], [2.3, 0.5]].map(q => ['s', 'W', q[0], q[1], 0.12])],
    LAO: [['h', 'RBR', [1, 2, 1]], ['c', 'W', 1.5, 1, 0.4]],
    LBY: [['h', 'RKG', [1, 2, 1]], ['cr', 'W', 1.38, 1, 0.3, 0.08, 'K'], ['s', 'W', 1.84, 1, 0.15]],
    TUN: [FULL('R'), ['c', 'W', 1.5, 1, 0.6], ['cr', 'R', 1.46, 1, 0.42, 0.09, 'W'], ['s', 'R', 1.68, 1, 0.22]],
    ZMB: [FULL('G'), ['r', 'R', 1.95, 0.9, 0.35, 1.1], ['r', 'K', 2.3, 0.9, 0.35, 1.1], ['r', 'O', 2.65, 0.9, 0.35, 1.1], ['p', 'O', [1.95, 0.45, 2.3, 0.4, 2.47, 0.52, 2.65, 0.4, 3, 0.45, 2.47, 0.75]]],
    SLE: [['h', 'GWL']], GIN: [['v', 'RYG']], LBR: [['h', 'RWRWRWRWRWR'], ['r', 'N', 0, 0, 1.1, 0.91], ['s', 'W', 0.55, 0.46, 0.34]],
    CAF: [['h', 'NWGY'], ['r', 'R', 1.28, 0, 0.44, 2], ['s', 'Y', 0.5, 0.25, 0.2]], SDN: [['h', 'RWK'], ['p', 'G', [0, 0, 1, 1, 0, 2]]],
    DJI: [['h', 'LG'], ['p', 'W', [0, 0, 1.7, 1, 0, 2]], ['s', 'R', 0.56, 1, 0.26]],
    ERI: [['p', 'G', [0, 0, 3, 0, 3, 1]], ['p', 'L', [0, 2, 3, 2, 3, 1]], ['p', 'R', [0, 0, 3, 1, 0, 2]], ['c', 'Y', 0.8, 1, 0.34], ['c', 'R', 0.8, 1, 0.24], ['l', 'Y', 0.8, 0.8, 0.8, 1.3, 0.1]],
    IRQ: [['h', 'RWK'], ['r', 'G', 0.75, 1.02, 1.5, 0.09], ['r', 'G', 0.75, 0.86, 0.1, 0.2], ['r', 'G', 1, 0.78, 0.1, 0.26], ['r', 'G', 1.27, 0.9, 0.1, 0.14], ['r', 'G', 1.52, 0.78, 0.1, 0.26], ['r', 'G', 1.79, 0.78, 0.1, 0.26], ['r', 'G', 2.15, 0.86, 0.1, 0.2]],
    CIV: [['v', 'OWG']], MLI: [['v', 'GYR']], SEN: [['v', 'GYR'], ['s', 'G', 1.5, 1, 0.34]], NGA: [['v', 'GWG']], BEN: [['h', 'YR'], ['r', 'G', 0, 0, 1.2, 2]],
    AGO: [['h', 'RK'], ['s', 'Y', 1.42, 0.9, 0.26], ['l', 'Y', 1.1, 1.25, 1.95, 1.5, 0.1], ['l', 'Y', 1.9, 0.75, 1.98, 1.3, 0.1]],
    SVN: [['h', 'WBR'], ['p', 'B', [0.55, 0.36, 1.15, 0.36, 1.15, 0.86, 0.85, 1.12, 0.55, 0.86]], ['p', 'W', [0.62, 0.86, 0.85, 0.56, 1.08, 0.86, 0.85, 1.02]]],
    QAT: [['v', 'WM', [1, 2]], ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(q => ['p', 'W', [0.98, q * 0.2222, 1.36, (q + 0.5) * 0.2222, 0.98, (q + 1) * 0.2222]])],
    BWA: [['h', 'LWKWL', [9, 1, 4, 1, 9]]], ZWE: [['h', 'GYRKRYG'], ['p', 'W', [0, 0, 1.3, 1, 0, 2]], ['s', 'R', 0.46, 1, 0.34], ['c', 'Y', 0.46, 1, 0.13]],
    HTI: [['h', 'BR'], ['r', 'W', 1, 0.62, 1, 0.76], ['p', 'G', [1.5, 0.7, 1.8, 1.2, 1.2, 1.2]]], DOM: [FULL('B'), ['r', 'R', 1.5, 0, 1.5, 1], ['r', 'R', 0, 1, 1.5, 1], ['x', 'W', 1.5, 0.36], ['c', 'G', 1.5, 1, 0.13]],
    TCD: [['v', 'NYR']], KWT: [['h', 'GWR'], ['p', 'K', [0, 0, 0.8, 0.667, 0.8, 1.333, 0, 2]]], SLV: [['h', 'BWB'], ['c', 'Y', 1.5, 1, 0.24], ['c', 'B', 1.5, 1, 0.12]],
    TLS: [FULL('R'), ['p', 'Y', [0, 0, 1.6, 1, 0, 2]], ['p', 'K', [0, 0, 1.1, 1, 0, 2]], ['s', 'W', 0.38, 1, 0.26]],
    BRN: [FULL('Y'), ['p', 'W', [0, 0.1, 3, 1, 3, 1.45, 0, 0.55]], ['p', 'K', [0, 0.55, 3, 1.45, 3, 1.9, 0, 1]], ['l', 'R', 1.5, 0.55, 1.5, 1.4, 0.12], ['a', 'R', 1.5, 1, 0.42, 0.2, 2.94]],
    DZA: [['v', 'GW'], ['cr', 'R', 1.5, 1, 0.46, 0.11, 'W'], ['r', 'G', 1.34, 0.76, 0.16, 0.48], ['s', 'R', 1.74, 1, 0.22]],
    MOZ: [['h', 'GWKWY', [6, 1, 6, 1, 6]], ['p', 'R', [0, 0, 1.3, 1, 0, 2]], ['s', 'Y', 0.46, 1, 0.32]],
    SWZ: [['h', 'BYRYB', [3, 1, 8, 1, 3]], ['l', 'W', 0.6, 1.24, 2.4, 1.24, 0.06], ['p', 'K', [0.9, 1, 1.5, 0.7, 2.1, 1, 1.5, 1.3]], ['p', 'W', [1.4, 0.76, 1.5, 0.7, 1.6, 0.76, 1.6, 1.24, 1.5, 1.3, 1.4, 1.24]]],
    BDI: [FULL('R'), ['p', 'G', [0, 0, 1.5, 1, 0, 2]], ['p', 'G', [3, 0, 1.5, 1, 3, 2]], ['l', 'W', 0, 0, 3, 2, 0.26], ['l', 'W', 0, 2, 3, 0, 0.26], ['c', 'W', 1.5, 1, 0.52], ['s', 'R', 1.5, 0.74, 0.16, 6], ['s', 'R', 1.24, 1.17, 0.16, 6], ['s', 'R', 1.76, 1.17, 0.16, 6]],
    RWA: [['h', 'SYG', [2, 1, 1]], ['s', 'Y', 2.35, 0.46, 0.34, 12], ['c', 'Y', 2.35, 0.46, 0.2]], MMR: [['h', 'YGR'], ['s', 'W', 1.5, 1, 0.7]], BGD: [FULL('D'), ['c', 'R', 1.4, 1, 0.6]],
    AFG: [['v', 'KRG'], ['c', 'W', 1.5, 1, 0.34], ['c', 'R', 1.5, 1, 0.24], ['r', 'W', 1.34, 0.98, 0.32, 0.16], ['p', 'W', [1.5, 0.8, 1.68, 1, 1.32, 1]]],
    BIH: [FULL('N'), ['p', 'Y', [0.95, 0, 2.6, 0, 2.6, 1.8]], ...[[0.62, 0.02], [0.95, 0.38], [1.28, 0.74], [1.61, 1.1], [1.94, 1.46], [2.27, 1.82]].map(q => ['s', 'W', q[0], q[1], 0.16])],
    UGA: [['h', 'KYRKYR'], ['c', 'W', 1.5, 1, 0.36], ['p', 'K', [1.38, 0.8, 1.6, 0.86, 1.72, 1.2, 1.3, 1.2]], ['r', 'R', 1.42, 0.72, 0.12, 0.12]],
    HND: [['h', 'SWS'], ...[[1.5, 1], [1.2, 0.84], [1.8, 0.84], [1.2, 1.16], [1.8, 1.16]].map(q => ['s', 'S', q[0], q[1], 0.12])], ECU: [['h', 'YBR', [2, 1, 1]], ['c', 'T', 1.5, 0.95, 0.3], ['c', 'S', 1.5, 0.95, 0.19]],
    PRY: [['h', 'RWB'], ['c', 'G', 1.5, 1, 0.26], ['c', 'W', 1.5, 1, 0.18], ['s', 'Y', 1.5, 1, 0.14]], JOR: [['h', 'KWG'], ['p', 'R', [0, 0, 1.5, 1, 0, 2]], ['s', 'W', 0.52, 1, 0.2, 7]],
    NPL: [FULL('W'), ['p', 'B', [0.5, 0, 2.6, 1.12, 1.35, 1.12, 2.6, 2, 0.5, 2]], ['p', 'R', [0.64, 0.18, 2.2, 1.02, 1.05, 1.02, 2.25, 1.88, 0.64, 1.88]], ['c', 'W', 1.02, 0.74, 0.13], ['s', 'W', 1.06, 1.5, 0.22, 12]],
    LSO: [['h', 'BWG', [3, 4, 3]], ['p', 'K', [1.5, 0.66, 2, 1.3, 1, 1.3]]], CMR: [['v', 'GRY'], ['s', 'Y', 1.5, 1, 0.3]], GAB: [['h', 'GYB']], NER: [['h', 'OWG'], ['c', 'O', 1.5, 1, 0.26]], BFA: [['h', 'RG'], ['s', 'Y', 1.5, 1, 0.4]],
    TGO: [['h', 'GYGYG'], ['r', 'R', 0, 0, 1.4, 1.2], ['s', 'W', 0.7, 0.62, 0.4]], GHA: [['h', 'RYG'], ['s', 'K', 1.5, 1, 0.34]], GNB: [['h', 'YG'], ['r', 'R', 0, 0, 1.05, 2], ['s', 'K', 0.52, 1, 0.32]],
    BLZ: [['h', 'RBR', [1, 8, 1]], ['c', 'W', 1.5, 1, 0.62], ['c', 'G', 1.5, 1, 0.5], ['c', 'W', 1.5, 1, 0.4], ['c', 'T', 1.5, 1.05, 0.2], ['c', 'G', 1.5, 0.84, 0.16]],
    PAN: [FULL('W'), ['r', 'R', 1.5, 0, 1.5, 1], ['r', 'B', 0, 1, 1.5, 1], ['s', 'B', 0.75, 0.5, 0.32], ['s', 'R', 2.25, 1.5, 0.32]],
    VEN: [['h', 'YBR'], ...[-3, -2, -1, 0, 1, 2, 3].map(q => ['s', 'W', 1.5 + Math.sin(q * 0.42) * 0.75, 1.22 - Math.cos(q * 0.42) * 0.42, 0.1])],
    PNG: [['p', 'R', [0, 0, 3, 0, 3, 2]], ['p', 'K', [0, 0, 3, 2, 0, 2]], ['p', 'Y', [1.7, 0.36, 2.1, 0.5, 2.5, 0.3, 2.35, 0.62, 2.72, 0.86, 2.2, 0.8, 1.95, 0.72]], ...[[0.75, 0.95], [0.75, 1.72], [0.35, 1.3], [1.15, 1.3], [0.92, 1.46]].map((q, k) => ['s', 'W', q[0], q[1], k === 4 ? 0.08 : 0.15])],
    YEM: [['h', 'RWK']], MRT: [['h', 'RGR', [1, 4, 1]], ['c', 'Y', 1.5, 1.06, 0.46], ['c', 'G', 1.5, 0.88, 0.46], ['s', 'Y', 1.5, 0.78, 0.22]], GNQ: [['h', 'GWR'], ['p', 'B', [0, 0, 0.8, 1, 0, 2]], ['p', 'G', [1.3, 0.8, 1.7, 0.8, 1.7, 1.06, 1.5, 1.22, 1.3, 1.06]]],
    GMB: [['h', 'RWBWG', [6, 1, 4, 1, 6]]], CYN: [FULL('W'), ['r', 'R', 0, 0.22, 3, 0.22], ['r', 'R', 0, 1.56, 3, 0.22], ['cr', 'R', 1.3, 1, 0.4, 0.1, 'W'], ['s', 'R', 1.82, 1, 0.2]], MDG: [['h', 'RG'], ['r', 'W', 0, 0, 1, 2]],
    PHL: [['h', 'BR'], ['p', 'W', [0, 0, 1.7, 1, 0, 2]], ['s', 'Y', 0.6, 1, 0.34, 8], ['c', 'Y', 0.6, 1, 0.2], ['s', 'Y', 0.17, 0.32, 0.1], ['s', 'Y', 0.17, 1.68, 0.1], ['s', 'Y', 1.35, 1, 0.1]],
    LKA: [FULL('Y'), ['r', 'G', 0.14, 0.14, 0.36, 1.72], ['r', 'O', 0.5, 0.14, 0.36, 1.72], ['r', 'M', 1, 0.14, 1.86, 1.72], ['p', 'Y', [1.4, 0.72, 1.62, 0.5, 1.8, 0.78, 2.5, 0.84, 2.5, 1.5, 2.32, 1.5, 2.22, 1.18, 1.8, 1.18, 1.72, 1.5, 1.52, 1.5]], ['l', 'Y', 1.3, 0.42, 1.3, 1.1, 0.08]],
    TWN: [FULL('R'), ['r', 'N', 0, 0, 1.5, 1], ['s', 'W', 0.75, 0.5, 0.4, 12], ['c', 'N', 0.75, 0.5, 0.23], ['c', 'W', 0.75, 0.5, 0.2]], ISL: [FULL('B'), ['x', 'W', 1.1, 0.5], ['x', 'R', 1.1, 0.24]],
    TTO: [FULL('R'), ['p', 'W', [0.25, 0, 1.1, 0, 2.75, 2, 1.9, 2]], ['p', 'K', [0.42, 0, 0.93, 0, 2.58, 2, 2.07, 2]]], JAM: [FULL('G'), ['p', 'K', [0, 0, 1.5, 1, 0, 2]], ['p', 'K', [3, 0, 1.5, 1, 3, 2]], ['l', 'Y', 0, 0, 3, 2, 0.3], ['l', 'Y', 0, 2, 3, 0, 0.3]],
    BHS: [['h', 'SYS'], ['p', 'K', [0, 0, 1.4, 1, 0, 2]]], SLB: [['p', 'B', [0, 0, 3, 0, 0, 2]], ['p', 'D', [3, 0, 3, 2, 0, 2]], ['l', 'Y', 0, 2, 3, 0, 0.12], ...[[0.35, 0.28], [0.95, 0.28], [0.65, 0.53], [0.35, 0.78], [0.95, 0.78]].map(q => ['s', 'W', q[0], q[1], 0.13])],
    FJI: [FULL('L'), ['uj', 0, 0, 1.5, 1], ['r', 'W', 1.85, 0.66, 0.8, 0.84], ['r', 'R', 1.85, 0.66, 0.8, 0.22], ['l', 'R', 2.25, 0.8, 2.25, 1.5, 0.08], ['l', 'R', 1.85, 1.16, 2.65, 1.16, 0.08]],
    VUT: [['h', 'RG'], ['l', 'K', 0, 1, 3, 1, 0.4], ['l', 'Y', 0, 1, 3, 1, 0.14], ['p', 'Y', [0, 0, 1.45, 1, 0, 2]], ['p', 'K', [0, 0.14, 1.25, 1, 0, 1.86]], ['cr', 'Y', 0.42, 1, 0.24, 0.05, 'K']]
  };
  const hasFlag = c => !!(c && C[c] && (FLAGS[C[c].id] || EUM && FLAGS2[C[c].id]));
  // флаг в прямоугольник w×h (3:2) на контексте g
  function paintFlag(g, id, x0, y0, w, h) {
    const spec = FLAGS[id] || FLAGS2[id]; if (!spec) return;
    const kx = w / 3, ky = h / 2, X = v => x0 + v * kx, Y = v => y0 + v * ky, R = v => v * ky;
    const col = c => FC[c] || c;
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    const stripes = (dir, cols, wts) => { const ws = wts || [...cols].map(() => 1), tot = ws.reduce((a, b) => a + b, 0); let a = 0; [...cols].forEach((c, k) => { g.fillStyle = col(c); const t = ws[k] / tot; if (dir === 'h') g.fillRect(x0, Y(a * 2), w, ty(t)); else g.fillRect(X(a * 3), y0, t * w + 0.5, h); a += t; }); };
    const ty = t => t * h + 0.5;
    const star = (cx, cy, r, n = 5) => { g.beginPath(); for (let q = 0; q < n * 2; q++) { const rr = q % 2 ? r * 0.42 : r, an = -Math.PI / 2 + q * Math.PI / n; g.lineTo(X(cx) + Math.cos(an) * R(rr), Y(cy) + Math.sin(an) * R(rr)); } g.closePath(); g.fill(); };
    const uj = (bx, by, bw, bh) => {
      const sx2 = bw / 3, sy2 = bh / 2, P = (a, b) => [X(bx + a * sx2), Y(by + b * sy2)];
      g.save(); g.beginPath(); g.rect(X(bx), Y(by), bw * kx, bh * ky); g.clip();
      g.fillStyle = FC.N; g.fillRect(X(bx), Y(by), bw * kx, bh * ky);
      const line = (c, wd) => { g.strokeStyle = c; g.lineWidth = R(wd * sy2); g.beginPath(); g.moveTo(...P(0, 0)); g.lineTo(...P(3, 2)); g.moveTo(...P(0, 2)); g.lineTo(...P(3, 0)); g.stroke(); };
      line(FC.W, 0.42); line(FC.R, 0.16);
      g.fillStyle = FC.W; g.fillRect(...P(1.25, 0), 0.5 * sx2 * kx, bh * ky); g.fillRect(...P(0, 0.75), bw * kx, 0.5 * sy2 * ky);
      g.fillStyle = FC.R; g.fillRect(...P(1.35, 0), 0.3 * sx2 * kx, bh * ky); g.fillRect(...P(0, 0.85), bw * kx, 0.3 * sy2 * ky);
      g.restore();
    };
    for (const op of spec) {
      const [t, c] = op;
      if (t === 'uj') { op.length > 1 ? uj(op[1], op[2], op[3], op[4]) : uj(0, 0, 3, 2); continue; }
      g.fillStyle = col(c);
      switch (t) {
        case 'h': case 'v': stripes(t, c, op[2]); break;
        case 'r': g.fillRect(X(op[2]), Y(op[3]), op[4] * kx, op[5] * ky); break;
        case 'c': g.beginPath(); g.arc(X(op[2]), Y(op[3]), R(op[4]), 0, 6.2832); g.fill(); break;
        case 'a': g.beginPath(); g.arc(X(op[2]), Y(op[3]), R(op[4]), op[5], op[6]); g.closePath(); g.fill(); break;
        case 's': star(op[2], op[3], op[4], op[5] || 5); break;
        case 'p': { const a = op[2]; g.beginPath(); for (let q = 0; q < a.length; q += 2) g.lineTo(X(a[q]), Y(a[q + 1])); g.closePath(); g.fill(); break; }
        case 'sp': { const a = op[2]; g.strokeStyle = col(c); g.lineWidth = R(op[3]); g.lineJoin = 'miter'; g.beginPath(); for (let q = 0; q < a.length; q += 2) g.lineTo(X(a[q]), Y(a[q + 1])); g.closePath(); g.stroke(); break; }
        case 'x': g.fillRect(X(op[2] - op[3] / 2), y0, op[3] * kx, h); g.fillRect(x0, Y(1 - op[3] / 2), w, op[3] * ky); break;
        case 'l': g.strokeStyle = col(c); g.lineWidth = R(op[6]); g.beginPath(); g.moveTo(X(op[2]), Y(op[3])); g.lineTo(X(op[4]), Y(op[5])); g.stroke(); break;
        case 'cr': g.beginPath(); g.arc(X(op[2]), Y(op[3]), R(op[4]), 0, 6.2832); g.fill(); g.fillStyle = col(op[6]); g.beginPath(); g.arc(X(op[2] + op[5] * 2), Y(op[3]), R(op[4] * 0.8), 0, 6.2832); g.fill(); break;
      }
    }
    // «отпечатано на бумаге»: лёгкая бумажная дымка приглушает краски, сверху — чернильная рамка
    g.fillStyle = 'rgba(246,247,243,.1)'; g.fillRect(x0, y0, w, h);
    g.restore();
  }
  // готовые картинки флагов: кэш по стране и высоте в пикселях экрана
  const flagCache = new Map();
  function flagBitmap(id, hpx) {
    const dpr = Math.min(3, window.devicePixelRatio || 1), H = Math.max(6, Math.round(hpx * dpr)), W = Math.round(H * 1.5), key = id + ':' + H;
    let cv2 = flagCache.get(key); if (cv2) return cv2;
    cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H;
    const g = cv2.getContext('2d'); paintFlag(g, id, 0, 0, W, H);
    const lw = Math.max(1, Math.round(dpr * 0.8)); g.strokeStyle = 'rgba(29,34,36,.78)'; g.lineWidth = lw; g.strokeRect(lw / 2, lw / 2, W - lw, H - lw);
    if (flagCache.size > 400) flagCache.clear();
    flagCache.set(key, cv2); return cv2;
  }
  const flagUrls = new Map();
  // флаг для интерфейса: <img> высотой h пикселей (или пусто, если у страны флага нет)
  function flagImg(c, h = 12, any) {
    if (!hasFlag(c) && !(any && C[c] && FLAGS2[C[c].id])) return '';
    const id = C[c].id, key = id + ':' + h;
    let url = flagUrls.get(key); if (!url) { try { url = flagBitmap(id, h).toDataURL('image/png'); } catch (e) { return ''; } flagUrls.set(key, url); }
    return '<img class="flag" src="' + url + '" width="' + Math.round(h * 1.5) + '" height="' + h + '" alt="" aria-hidden="true">';
  }
  // Флаг на карте ставится рядом с названием (слева, справа, сверху или снизу) только туда, где под ним нет сухопутной
  // границы: ни чужой земли, ни своих клеток, соседствующих с чужими. Закрашивать можно лишь клетки у границ (и у портов),
  // так что флаг их не закрывает. Над морем флаг стоять может. Нет такого места — остаётся одно название.
  function flagSpot(c, b, f, x, y, hit, src) {
    if (f < 11) { flagWhy.small++; return null; }
    const fh = Math.min(18, Math.max(8, Math.round(f * 0.72))), fw = Math.round(fh * 1.5), gap = Math.max(3, f * 0.28), d = fh * 0.7;
    // слева от названия, справа, сверху, снизу и чуть выше или ниже боковых мест
    const cand = [[b[0] - gap - fw, y - fh / 2], [b[2] + gap, y - fh / 2], [x - fw / 2, b[1] - gap - fh], [x - fw / 2, b[3] + gap],
      [b[0] - gap - fw, y - fh / 2 - d], [b[0] - gap - fw, y - fh / 2 + d], [b[2] + gap, y - fh / 2 - d], [b[2] + gap, y - fh / 2 + d]];
    const step = Math.max(1, Math.min(4, k() * S * 0.8));
    for (const [fx, fy] of cand) {
      const box = [fx - 2, fy - 2, fx + fw + 2, fy + fh + 2];
      if (box[0] < 0 || box[1] < 0 || box[2] > CW || box[3] > CH) { flagWhy.off++; continue; }
      if (hit(box)) { flagWhy.hit++; continue; }
      let ok = true;
      // под флагом может быть море или своя земля без соседей; чужая земля и клетки у сухопутной границы — нельзя
      const fore = n => land(src[n]) && src[n] !== c;
      for (let yy = box[1]; yy <= box[3] && ok; yy += step) for (let xx = box[0]; xx <= box[2]; xx += step) {
        const j = cellAt(xx, yy); if (j < 0) { ok = false; break; }
        if (!land(src[j])) continue;
        if (src[j] !== c) { ok = false; flagWhy.foreign++; break; }
        const col = j % COLS, row = (j - col) / COLS;
        if ((row > 0 && fore(j - COLS)) || (row < ROWS - 1 && fore(j + COLS)) || fore(col > 0 ? j - 1 : j + COLS - 1) || fore(col < COLS - 1 ? j + 1 : j - COLS + 1)) { ok = false; flagWhy.edge++; break; }
      }
      if (ok) return { x: fx, y: fy, w: fw, h: fh, box };
    }
    return null;
  }
  let flagN = [], flagWhy = { off: 0, hit: 0, foreign: 0, edge: 0, small: 0 };
  // Флажок на булавке у столицы, как на штабной карте: точка — сама столица, флаг — над ней справа.
  // Стоит, пока столица держится; павшую столицу по-прежнему отмечает квадрат цвета захватчика в красной рамке.
  function drawPin(g, c, x, y) {
    flagN.push(C[c].id);
    const fh = 8, fw = 12, top = y - 16, bm = flagBitmap(C[c].id, fh);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(246,247,243,.9)'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, top); g.stroke();
    g.strokeStyle = '#1D2224'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, top); g.stroke();
    g.fillStyle = 'rgba(246,247,243,.9)'; g.fillRect(x - 0.5, top - 1, fw + 2, fh + 2);
    g.drawImage(bm, x + 0.5, top, fw, fh);
    g.fillStyle = '#F6F7F3'; g.strokeStyle = '#1D2224'; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, 2.6, 0, 6.2832); g.fill(); g.stroke();
    g.fillStyle = '#1D2224'; g.beginPath(); g.arc(x, y, 1, 0, 6.2832); g.fill();
    g.lineCap = 'butt';
  }
  function drawFlagAt(g, c, sp, dim) {
    flagN.push(C[c].id);
    const bm = flagBitmap(C[c].id, sp.h);
    g.save(); if (dim) g.globalAlpha = 0.45;
    // бумажная подложка, как у подписей, чтобы флаг читался на любом цвете
    g.fillStyle = 'rgba(246,247,243,.85)'; g.fillRect(sp.x - 1.5, sp.y - 1.5, sp.w + 3, sp.h + 3);
    g.drawImage(bm, sp.x, sp.y, sp.w, sp.h);
    g.restore();
  }
  // зелёная точка с числом игроков онлайн — под названием страны (или справа, если снизу занято)
  function onlineBadge(g, on, b, f, x, y, hit, boxes, dim) {
    const fs = Math.max(10, Math.min(13, f * 0.6)), txt = String(on);
    g.font = '700 ' + fs.toFixed(1) + 'px "Golos Text", system-ui, sans-serif';
    const w = g.measureText(txt).width + fs * 1.25 + 9, h = Math.round(fs + 7);
    let bx = x - w / 2, by = b[3] + 2;
    if (hit([bx, by, bx + w, by + h])) { bx = b[2] + 4; by = y - h / 2; if (hit([bx, by, bx + w, by + h])) return; }
    boxes.push([bx, by, bx + w, by + h]);
    g.save(); if (dim) g.globalAlpha = 0.5;
    g.beginPath(); g.roundRect(bx, by, w, h, h / 2); g.fillStyle = 'rgba(246,247,243,.94)'; g.fill(); g.lineWidth = 1; g.strokeStyle = 'rgba(46,125,79,.6)'; g.stroke();
    g.beginPath(); g.arc(bx + 5 + fs * 0.32, by + h / 2, fs * 0.3, 0, 6.29); g.fillStyle = '#2E7D4F'; g.fill();
    g.fillStyle = '#1D2224'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, bx + 7 + fs * 0.7, by + h / 2 + 0.5);
    g.restore(); g.textAlign = 'center'; g.textBaseline = 'middle';
  }
  const labDrawn = new Map(); let labLog = null; // страна → клеток в самом большом подписанном куске
  // ---------- название видно при любом приближении ----------
  // Обычно оно стоит в центре страны. Центр ушёл за экран или под панель — подпись переезжает на видимую часть страны
  // и стоит там, пока это место на виду, чтобы не дёргаться при каждом сдвиге карты.
  const labOff = new Set(), roam = new Map(); let roamT = 0, hudT = -1e9, hudR = [];
  function hudRects() {
    if (VIEW) return evR;
    const now = performance.now(); if (now - hudT < 400) return hudR; hudT = now; hudR = [];
    const o = cv.fx.getBoundingClientRect();
    for (const q of ['#me', '#mepr', '#tactics', '#lvl', '#season', '#storm', '#coord', '.ctl', '.dock', '#energy', '#legend', '#sheet', '#upd', '#feed']) {
      const e = $(q); if (!e || e.hidden) continue; const b = e.getBoundingClientRect();
      if (b.width && b.height) hudR.push([b.left - o.left - 4, b.top - o.top - 4, b.right - o.left + 4, b.bottom - o.top + 4]);
    }
    return hudR;
  }
  const inHud = (x, y) => hudRects().some(o => x > o[0] && x < o[2] && y > o[1] && y < o[3]);
  function roamNames(g, kp, boxes, hit) {
    const cp = S * kp, step = Math.max(1, Math.round(6 / cp)), copy = view.x < 0 ? 1 : 0;
    const c0 = Math.max(0, Math.floor(view.x / S)), c1 = Math.min(COLS - 1, Math.floor((view.x + view.w) / S)), r0 = Math.max(0, Math.floor(view.y / S)), r1 = Math.min(ROWS - 1, Math.floor((view.y + vh()) / S));
    if (c0 > c1 || r0 > r1) return;
    const cnt = new Int32Array(C.length), mx = new Float64Array(C.length), my = new Float64Array(C.length);
    for (let y = r0; y <= r1; y += step) for (let x = c0, i = y * COLS + c0; x <= c1; x += step, i += step) { const c = own[i]; if (land(c)) { cnt[c]++; mx[c] += x; my[c] += y; } }
    const hud = hudRects(), free = b => b[0] > 4 && b[1] > 4 && b[2] < CW - 4 && b[3] < CH - 4 && !hud.some(o => o[0] < b[2] && b[0] < o[2] && o[1] < b[3] && b[1] < o[3]) && !hit(b);
    const list = []; for (let c = 1; c < C.length; c++) if (cnt[c] && C[c]) list.push(c);
    list.sort((a, b) => (b === me) - (a === me) || cnt[b] - cnt[a]);
    if (roam.size > 300) roam.clear();
    // места не нашлось — ищем снова не чаще раза в полсекунды, а не на каждом кадре
    const now = performance.now(), later = () => { if (!roamT) roamT = setTimeout(() => { roamT = 0; vecDirty = true; req(); }, 520); };
    for (const c of list) {
      const key = c * 2 + copy, cells = cnt[c] * step * step;
      if (labDrawn.has(c) ? labDrawn.get(c) >= cells * 0.3 : kp < 2.6 && !labOff.has(c)) { roam.delete(key); continue; }
      const txt = C[c].n.toUpperCase(), side = Math.sqrt(cells) * cp; let was = roam.get(key);
      const width = f => { g.font = '400 ' + f.toFixed(1) + 'px Osifont, "Golos Text", sans-serif'; return g.measureText(txt).width + txt.length * f * 0.14; };
      const boxAt = (i, f, tw, dx = 0) => { const X = sx((i % COLS + 0.5) * S) + dx * kp, Y = sy((Math.floor(i / COLS) + 0.5) * S); return [X - tw / 2 - 2, Y - f * 0.6, X + tw / 2 + 2, Y + f * 0.6]; };
      if (was && was.i < 0) { if (now - was.t < 500 && Math.abs(Math.log(kp / was.kp)) < 0.05 && Math.abs(was.vx - view.x) + Math.abs(was.vy - view.y) < view.w * 0.08) { if (was.vx !== view.x || was.vy !== view.y) later(); continue; } was = null; }
      if (was && (own[was.i] !== c || Math.abs(Math.log(kp / was.kp)) > 0.25)) was = null;
      if (was && !free(boxAt(was.i, was.f, width(was.f), was.dx))) was = null;
      if (!was) {
        roam.delete(key);
        const f0 = Math.min(26, side * 0.2); if (f0 < 11 && (kp < 2.6 || side * side < width(11) * 13)) continue;
        const ax = mx[c] / cnt[c], ay = my[c] / cnt[c], st2 = step * Math.max(1, Math.ceil(Math.sqrt(cnt[c] / 500)));
        // последний заход: виден только узкий край страны — слово сдвигаем внутрь экрана
        for (const [f, slide] of [[Math.max(11, f0), 0], [Math.max(11, f0 * 0.75), 0], [11, 0], [11, 1]]) {
          const tw = width(f), hw = Math.max(1, Math.round(tw / 2 / cp)), hh = Math.max(1, Math.round(f / cp)); let best = -1, bd = 1e18, bdx = 0;
          for (let y = r0; y <= r1; y += st2) for (let x = c0; x <= c1; x += st2) {
            const i = y * COLS + x; if (own[i] !== c) continue;
            // лучше там, где и края слова лежат на своей земле
            let miss = 0; for (const [q, w] of [[x - hw, y], [x + hw, y], [x - (hw >> 1), y], [x + (hw >> 1), y], [x, y - hh], [x, y + hh]]) if (q < 0 || w < 0 || q >= COLS || w >= ROWS || own[w * COLS + q] !== c) miss++;
            const d = ((x - ax) * (x - ax) + (y - ay) * (y - ay)) * cp * cp + miss * 60000; if (d >= bd) continue;
            let dx = 0; if (slide) { const X = sx((x + 0.5) * S), m = tw / 2 + 8; dx = (Math.max(m, Math.min(CW - m, X)) - X) / kp; }
            if (free(boxAt(i, f, tw, dx))) { bd = d; best = i; bdx = dx; }
          }
          if (best >= 0) { was = { i: best, f, kp, dx: bdx }; roam.set(key, was); break; }
        }
        if (!was) { roam.set(key, { i: -1, t: now, kp, vx: view.x, vy: view.y }); continue; }
      }
      const f = was.f, b = boxAt(was.i, f, width(f), was.dx);
      drawName(g, kp, { c, main: true, cnt: cells }, txt, f, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b, boxes, hit);
    }
    g.textAlign = 'start';
  }
  function drawName(g, kp, L, txt, f, x, y, b, boxes, hit) {
    boxes.push(b); labDrawn.set(L.c, Math.max(labDrawn.get(L.c) || 0, L.cnt)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 ' + f.toFixed(1) + 'px Osifont, "Golos Text", sans-serif'; if (labLog) labLog.push([L.c, b.slice(), f, x, y]);
    try { g.letterSpacing = (f * 0.14).toFixed(1) + 'px'; } catch (e) { /* */ }
    const dim = focusS && !focusS.has(L.c) && L.c !== me;
    g.lineJoin = 'round'; g.lineWidth = Math.min(3.5, f * 0.32); g.strokeStyle = EUM ? 'rgba(10,20,40,' + (dim ? '.4)' : '.8)') : dim ? 'rgba(238,241,236,.5)' : 'rgba(246,247,243,.82)'; g.strokeText(txt, x, y);
    g.fillStyle = EUM ? (dim ? 'rgba(255,255,255,.55)' : '#FFFFFF') : dim ? 'rgba(29,34,36,.42)' : '#1D2224'; g.fillText(txt, x, y);
    // чертёжный шрифт тонкий — своё название наводим ещё раз, чтобы читалось жирнее
    if (L.c === me) { g.lineWidth = 0.7; g.strokeStyle = NT('#1D2224', '#FFFFFF'); g.strokeText(txt, x, y); }
    try { g.letterSpacing = '0px'; } catch (e) { /* */ }
    if (L.main && kp < 2.6 && hasFlag(L.c)) { const sp = flagSpot(L.c, b, f, x, y, hit, lapse ? lapse.own : own); if (sp) { boxes.push(sp.box); drawFlagAt(g, L.c, sp, dim); g.textAlign = 'center'; g.textBaseline = 'middle'; } }
    if (LIVE && !lapse && L.main) { const on = playersNow(L.c); if (on > (L.c === me ? 1 : 0)) onlineBadge(g, on, b, f, x, y, hit, boxes, dim); }
  }
  function countryLabels(g, kp, list, boxes, hit) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const L of list) {
      // в таймлапсе подписываем каждую страну (главный кусок): шрифт можно мельче, до 7 px
      const minF = lapse ? 7 : 11, fs = Math.min(26, L.ext * kp * 0.2);
      if (fs < minF && !(lapse ? L.main : L.c === me && L.main)) continue;
      let f = Math.max(fs, minF), x = sx(L.x), y = sy(L.y); const txt = L.n.toUpperCase();
      const boxAt = (ff, yy) => { g.font = '400 ' + ff.toFixed(1) + 'px Osifont, "Golos Text", sans-serif'; const tw = g.measureText(txt).width + txt.length * ff * 0.14; return [x - tw / 2 - 2, yy - ff * 0.6, x + tw / 2 + 2, yy + ff * 0.6]; };
      let b = boxAt(f, y);
      if (b[2] < 0 || b[0] > CW || b[3] < 0 || b[1] > CH) { if (L.main) labOff.add(L.c); continue; }
      if (!lapse && (x < 8 || x > CW - 8 || y < 8 || y > CH - 8 || inHud(x, y))) { labOff.add(L.c); continue; }
      // таймлапс: место занято — пробуем чуть выше или ниже и чуть мельче, чтобы подписать каждую страну
      if (hit(b) && lapse && L.main) {
        const f0 = f;
        search: for (const ff of [f0, Math.max(6, f0 * 0.8)]) for (const dy of [0, -1, 1, -2, 2]) {
          const yy = y + dy * ff * 0.95, bb = boxAt(ff, yy); if (!hit(bb)) { f = ff; b = bb; break search; }
        }
        y = (b[1] + b[3]) / 2;
      }
      if (hit(b)) continue;
      drawName(g, kp, L, txt, f, x, y, b, boxes, hit);
    }
    g.textAlign = 'start';
  }
  function computeLabels() {
    // название ставится на каждый отдельный кусок страны (кусок от 12 клеток), самый большой — главный.
    // В таймлапсе — по карте того момента, который сейчас показан, а не по сегодняшней.
    const src = lapse ? lapse.own : own;
    const seen = new Uint8Array(src.length), q = new Int32Array(src.length), byC = new Map();
    for (let s0 = 0; s0 < src.length; s0++) {
      const c = src[s0]; if (seen[s0] || !land(c) || !C[c]) continue;
      let h = 0, t = 0, sxx = 0, syy = 0; q[t++] = s0; seen[s0] = 1;
      while (h < t) {
        const i = q[h++], col = i % COLS, row = (i - col) / COLS; sxx += col; syy += row;
        if (col > 0 && !seen[i - 1] && src[i - 1] === c) { seen[i - 1] = 1; q[t++] = i - 1; }
        if (col < COLS - 1 && !seen[i + 1] && src[i + 1] === c) { seen[i + 1] = 1; q[t++] = i + 1; }
        if (row > 0 && !seen[i - COLS] && src[i - COLS] === c) { seen[i - COLS] = 1; q[t++] = i - COLS; }
        if (row < ROWS - 1 && !seen[i + COLS] && src[i + COLS] === c) { seen[i + COLS] = 1; q[t++] = i + COLS; }
      }
      // подпись — в клетке куска, ближайшей к его центру (лучше внутренней): у изогнутых стран центр бывает вне страны
      const mx = sxx / t, my = syy / t; let best = q[0], bd = 1e18, bin = false;
      for (let k = 0; k < t; k++) {
        const i = q[k], col = i % COLS, row = (i - col) / COLS, d = (col - mx) * (col - mx) + (row - my) * (row - my);
        const inn = col > 0 && col < COLS - 1 && src[i - 1] === c && src[i + 1] === c && src[i - COLS] === c && src[i + COLS] === c;
        if ((inn && !bin) || (inn === bin && d < bd)) { bd = d; best = i; bin = inn; }
      }
      const col = best % COLS, row = (best - col) / COLS;
      const part = { c, n: C[c].n, x: (col + 0.5) * S, y: (row + 0.5) * S, ext: Math.sqrt(t) * S, cnt: t, main: false };
      const a2 = byC.get(c); if (a2) a2.push(part); else byC.set(c, [part]);
    }
    const out = [];
    for (const parts of byC.values()) {
      parts.sort((a, b) => b.cnt - a.cnt); parts[0].main = true;
      for (const p of parts) if (p.main || p.cnt >= 12) out.push(p);
    }
    out.sort((a, b) => (b.c === me) - (a.c === me) || b.main - a.main || b.cnt - a.cnt);
    labels = out; vecDirty = true; req();
  }
  // открытое море: вода в большом водоёме (не меньше SEA_MIN клеток) и не в узкой полосе — так озёра и реки отсекаются.
  // 500, а не 800: Чёрное море в сетке — 784 клетки, Каспий — 621, а самое большое озеро (Верхнее) — 150.
  // Каспий — озеро: синей обводки вдоль него нет и выхода к морю он не даёт.
  const SEA_MIN = 500;
  let seaM = null, shoreW = new Int32Array(0), caspW = -2, wComp = null, wSize = [];
  function buildSea() {
    const n = own.length, comp = new Int32Array(n).fill(-1), sizes = [], q = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      if (own[s] !== WATER || comp[s] >= 0) continue;
      const id = sizes.length; let h = 0, t = 0; q[t++] = s; comp[s] = id;
      while (h < t) { const i = q[h++]; for (const m of nbs(i)) if (own[m] === WATER && comp[m] < 0) { comp[m] = id; q[t++] = m; } }
      sizes.push(t);
    }
    const at = (r, c) => r < 0 || r >= ROWS ? -1 : r * COLS + ((c % COLS) + COLS) % COLS;
    const blk = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (own[i] !== WATER || sizes[comp[i]] < SEA_MIN) continue;
      const c = i % COLS, r = (i - c) / COLS; let ok = 1;
      for (let dr = -1; dr <= 1 && ok; dr++) for (let dc = -1; dc <= 1; dc++) { const j = at(r + dr, c + dc); if (j < 0 || own[j] !== WATER) { ok = 0; break; } }
      blk[i] = ok;
    }
    seaM = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (own[i] !== WATER || sizes[comp[i]] < SEA_MIN) continue;
      const c = i % COLS, r = (i - c) / COLS;
      for (let dr = -1; dr <= 1 && !seaM[i]; dr++) for (let dc = -1; dc <= 1; dc++) { const j = at(r + dr, c + dc); if (j >= 0 && blk[j]) { seaM[i] = 1; break; } }
    }
    // Каспий — водоём, в котором лежит точка 51° в. д., 42° с. ш. (или ближайшая к ней вода)
    wComp = comp; wSize = sizes;
    caspW = -2; { const [gx, gy] = EUM ? [950, 573.7] : geo(51, 42), c0 = Math.floor(gx / S), r0 = Math.floor(gy / S);
      for (let d = 0; d <= 6 && caspW === -2; d++) for (let dr = -d; dr <= d && caspW === -2; dr++) for (let dc = -d; dc <= d; dc++) { const j = at(r0 + dr, c0 + dc); if (j >= 0 && seaM[j]) { caspW = comp[j]; break; } } }
    // берег: клетка суши рядом с открытой водой большого водоёма — у неё номер этого водоёма
    shoreW = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      if (own[i] === WATER) continue;
      let w = -1; for (const m of nbs(i)) if (seaM[m]) { w = comp[m]; if (w !== caspW) break; }
      shoreW[i] = w;
    }
  }
  const isSea = j => { if (!seaM || seaM.length !== own.length) buildSea(); return own[j] === WATER && seaM[j] === 1 && wComp[j] !== caspW; };
  function outlineOf(c) {
    const P = new Path2D();
    for (const i of cellsOf[c]) {
      const [x, y] = xyOf(i), cc = i % COLS, r = (i - cc) / COLS;
      const fr = j => (land(own[j]) && own[j] !== c) || isSea(j);
      if (cc > 0 && fr(i - 1)) { P.moveTo(x, y); P.lineTo(x, y + S); }
      if (cc < COLS - 1 && fr(i + 1)) { P.moveTo(x + S, y); P.lineTo(x + S, y + S); }
      if (r > 0 && fr(i - COLS)) { P.moveTo(x, y); P.lineTo(x + S, y); }
      if (r < ROWS - 1 && fr(i + COLS)) { P.moveTo(x, y + S); P.lineTo(x + S, y + S); }
    }
    return P;
  }
  // своя территория: обводка по краям клеток и точки там, куда можно ходить
  let mySeg = null, myFront = [];
  function buildMine() {
    myDirty = false; mySeg = new Path2D(); myFront = [];
    if (!me) return;
    const seen = new Set();
    for (const i of cellsOf[me]) {
      const [x, y] = xyOf(i), c = i % COLS, r = (i - c) / COLS;
      // синяя обводка — по суше и вдоль моря; у озёр и рек её нет
      const fr = j => (land(own[j]) && own[j] !== me) || isSea(j);
      if (fr(cellIndex(c-1,r))) { mySeg.moveTo(x, y); mySeg.lineTo(x, y + S); }
      if (fr(cellIndex(c+1,r))) { mySeg.moveTo(x + S, y); mySeg.lineTo(x + S, y + S); }
      if (r > 0 && fr(i - COLS)) { mySeg.moveTo(x, y); mySeg.lineTo(x + S, y); }
      if (r < ROWS - 1 && fr(i + COLS)) { mySeg.moveTo(x, y + S); mySeg.lineTo(x + S, y + S); }
      for (const n of nbs(i)) if (land(own[n]) && own[n] !== me && !seen.has(n)) { seen.add(n); myFront.push(n); }
    }
    for (const r of routes) for (const [p, q] of [[r.a, r.b], [r.b, r.a]]) if (ownsAny(me, p.cells)) for (const n of q.cells) if (land(own[n]) && own[n] !== me && !seen.has(n)) { seen.add(n); myFront.push(n); }
    // родной земли не осталось — точки на всей исконной земле: туда можно высадиться
    const ou = outOf(me);
    if (!homeN[me] && !(ou && ou.out) && !(dropOn() && dropLeft(me))) for (let i = 0; i < core.length; i++) if (core[i] === me && own[i] !== me && !seen.has(i) && !(dropOn() && cityHP.has(i))) { seen.add(i); myFront.push(i); }
  }
  function drawFx(t) {
    const g = cx.fx, kk = k() * dpr, kp = k(), cp = S * kp;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.fx.width, cv.fx.height);
    if (lapse) return;
    eachCopy(() => drawFxAt(g, kk, kp, cp, t));
    // подпись зоны столицы — всплывает, только когда наводишь на её клетки
    const hc = hoverCap();
    // на телефоне подпись — под зоной, чтобы не спорить с подсказкой у пальца
    if (hc) { const low = !(hover >= 0 && capZone.get(hover) === hc); g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); eachCopy(() => capLabel(g, hc, kp, low)); g.restore(); }
  }
  let touchCap = null, touchCapT = 0;
  function hoverCap() {
    if (hover >= 0 && capZone.has(hover)) return capZone.get(hover);
    if (touchCap && performance.now() - touchCapT < 3000) return touchCap;
    return null;
  }
  function drawFxAt(g, kk, kp, cp, t) {
    g.setTransform(kk, 0, 0, kk, -view.x * kk, -view.y * kk);
    if(layers.ports)drawRoutes(g, kk);
    if (me) {
      if (myDirty) buildMine();
      // куда можно ходить: точки в соседних клетках
      if (layers.dots&&cp >= 6) {
        g.fillStyle = 'rgba(29,34,36,.62)'; const r = Math.min(S * 0.13, 2.6 / kp);
        for (const i of myFront) { if (!inView(i)) continue; const [x, y] = xyOf(i); g.beginPath(); if(cp>=14&&hpOf(i)-dmgOf(i)>1)g.rect(x+S/2-r,y+S/2-r,r*2,r*2);else g.arc(x + S / 2, y + S / 2, r, 0, 6.29); g.strokeStyle='#fff';g.lineWidth=1.6/kk;g.stroke();g.fill(); }
      }
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.lineWidth=4.8/kk;g.strokeStyle='rgba(255,255,255,.92)';g.stroke(mySeg);
      g.lineWidth = 2.6 / kk; g.strokeStyle = '#2457A6'; g.stroke(mySeg);
      drawHot(g, kk, t);
      drawOnb(g, kk, t);
    }
    // просмотр страны при выборе: её граница светится
    if (!me && pv) {
      if (pvFor !== pv) { pvFor = pv; pvPath = outlineOf(pv); }
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.lineWidth = 6 / kk; g.strokeStyle = 'rgba(36,87,166,.22)'; g.stroke(pvPath);
      g.lineWidth = 2.4 / kk; g.strokeStyle = '#2457A6'; g.stroke(pvPath);
    }
    drawMarks(g);
    g.setTransform(kk, 0, 0, kk, -view.x * kk, -view.y * kk);
    drawSelection(g,kk);
    drawShields(g,kk,cp);
    drawCuts(g,kk,cp);
    drawRaid(g,kk,cp);
    drawGod(g,kk,cp);
    drawTrail(g,kk);
    drawMarch(g,kk,cp);
    drawTrees(g,cp);
    g.setTransform(kk, 0, 0, kk, -view.x * kk, -view.y * kk);
    drawSparks(g);
    // наведённая клетка (и площадь бомбы)
    if (!targetCell && hover >= 0) {
      const [x, y] = xyOf(hover), why = me ? bombArmed ? canPaint(me, hover) : mayPaint(me, hover) : 'nome';
      const ok = why === 'nome' ? land(own[hover]) : why === '' && (bombArmed ? (availableBombs() > 0 || unl()) : true);
      g.lineWidth = 2.2 / kk; g.strokeStyle = ok ? '#2457A6' : '#B8322A';
      if(bombArmed){for(const i of splash(hover,me)){const [u,v]=xyOf(i);g.strokeRect(u,v,S,S)}} else g.strokeRect(x, y, S, S);
    }
    // отказ: клетка мигает красным рядом с подсказкой
    const now = performance.now();
    if (ping && now - ping.t < 3200) { const [x, y] = xyOf(ping.i), u = (now - ping.t) / 3200, p2 = (Math.sin(u * Math.PI * 6) + 1) / 2, pad = S * (0.6 + 1.4 * p2); g.lineWidth = 3 / kk; g.strokeStyle = 'rgba(184,50,42,' + (0.9 * (1 - u)).toFixed(3) + ')'; g.strokeRect(x - pad, y - pad, S + 2 * pad, S + 2 * pad); g.lineWidth = 2 / kk; g.strokeStyle = 'rgba(21,43,68,' + (1 - u * 0.7).toFixed(3) + ')'; g.strokeRect(x, y, S, S); req(); } else ping = null;
    if (rej && now - rej.t < 900) { const [x, y] = xyOf(rej.i), a = 1 - (now - rej.t) / 900; g.lineWidth = 2.4 / kk; g.strokeStyle = 'rgba(184,50,42,' + a.toFixed(3) + ')'; g.strokeRect(x, y, S, S); req(); } else rej = null;
    // вспышки закрасок
    flashes = flashes.filter(f => now - f.t < (f.s ? 900 : f.c ? 700 : f.m ? 800 : 520));
    for (const f of flashes) {
      const [x, y] = xyOf(f.i), life = f.s ? 900 : f.c ? 700 : f.m ? 800 : 520, u = (now - f.t) / life, a = 1 - u;
      if (f.c) {
        // цвет вспышки донатного звания; у Мецената и Основателя — ещё и салют
        g.globalAlpha = Math.max(0, a * 0.85); g.fillStyle = f.c; g.fillRect(x, y, S, S);
        if (f.s && !calmMotion) for (let q = 0; q < 8; q++) { const ang = q * Math.PI / 4 + f.i % 7, d = S * (0.6 + 2.2 * u), r = S * 0.22 * (1 - u * 0.6); g.fillRect(x + S / 2 + Math.cos(ang) * d - r / 2, y + S / 2 + Math.sin(ang) * d - r / 2, r, r); }
        g.globalAlpha = 1;
      } else { g.fillStyle = 'rgba(255,255,255,' + (a * (f.m ? 0.8 : 0.55)).toFixed(3) + ')'; g.fillRect(x, y, S, S); }
    }
  }
  function drawRoutes(g, kk) {
    if (!routes.length) return;
    g.save(); g.lineCap = 'round';
    for (const raw of routes) {
      if(k()*S<(raw.small?7:1.55))continue;
      const span=S*COLS;
      const r={...raw,b:{...raw.b,x:raw.b.x+span*Math.round((raw.a.x-raw.b.x)/span)}};
      const mine = me && (ownsAny(me, r.a.cells) || ownsAny(me, r.b.cells));
      const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y, len = Math.hypot(dx, dy), mx = (r.a.x + r.b.x) / 2 - dy * 0.18, my = (r.a.y + r.b.y) / 2 + dx * 0.18;
      if (Math.max(r.a.x, r.b.x, mx) < view.x - 5 || Math.min(r.a.x, r.b.x, mx) > view.x + view.w + 5 || Math.max(r.a.y, r.b.y, my) < view.y - 5 || Math.min(r.a.y, r.b.y, my) > view.y + vh() + 5) continue;
      const col = mine ? NT('#2457A6', '#8FC3FF') : NT('rgba(37,78,94,.6)', 'rgba(190,208,245,.65)');
      g.setLineDash([5 / kk, 4 / kk]); g.lineWidth = (mine ? 2.2 : 1.6) / kk; g.strokeStyle = col;
      g.beginPath(); g.moveTo(r.a.x, r.a.y); g.quadraticCurveTo(mx, my, r.b.x, r.b.y); g.stroke();
      g.setLineDash([]); g.lineWidth = 1.5 / kk; g.fillStyle = '#F6F7F3';
      for (const p of [r.a, r.b]) { g.beginPath(); g.arc(p.x, p.y, 3.4 / kk, 0, 6.29); g.fill(); g.stroke(); }
      if (r.n && len && k() * len > 160 && k() > 2.2) {
        g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const lx = sx(0.25 * r.a.x + 0.5 * mx + 0.25 * r.b.x), ly = sy(0.25 * r.a.y + 0.5 * my + 0.25 * r.b.y);
        g.font = 'italic 500 12px "Golos Text", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = NT('rgba(188,215,228,.92)', 'rgba(10,20,40,.9)'); g.fillStyle = mine ? NT('#2457A6', '#8FC3FF') : NT('#254E5E', '#BFD0F2');
        g.strokeText(r.n, lx, ly); g.fillText(r.n, lx, ly); g.restore();
      }
    }
    g.restore();
  }
  // ---------- ввод ----------
  const pts = new Map(); let drag = null;
  const pinch = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const toMap = (px, py) => { const r = cv.fx.getBoundingClientRect(); return [view.x + (px - r.left) / k(), view.y + (py - r.top) / k()]; };
  function cellAt(px, py) { const [x0, y] = toMap(px, py), WR = COLS * S, x = W.flat ? x0 : ((x0 % WR) + WR) % WR, c = Math.floor(x / S), r = Math.floor(y / S); return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c; }
  cv.fx.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && xyMouse) { xyMouse = false; xyCell = -1; }
    if (!W) return;
    if(e.button!==0)return;cancelAnimationFrame(flyRaf);if(pts.size)clearTarget(false);
    cv.fx.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, vw: view.w, moved: pts.size > 1, pd: pts.size === 2 ? pinch() : 0 };
    $('#tip').hidden = true; $('#why').hidden = true; closeMenus();
  });
  cv.fx.addEventListener('pointermove', e => {
    if (!W) return;
    if (!pts.has(e.pointerId)) { onHover(e); return; }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && drag && drag.pd&&pinch()>0) { const [a, b] = [...pts.values()], [mx, my] = toMap((a.x + b.x) / 2, (a.y + b.y) / 2), nw = drag.vw / (pinch() / drag.pd); zoomAt(view.w / nw, mx, my); return; }
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) { if(!drag.moved)clearTarget(false); drag.moved = true; cv.fx.classList.add('drag'); }
    if (drag.moved) setView(drag.vx - dx / k(), drag.vy - dy / k(), view.w);
  });
  function up(e) {
    const was = drag; pts.delete(e.pointerId); if(pts.size){const p=pts.values().next().value;drag={sx:p.x,sy:p.y,vx:view.x,vy:view.y,moved:true};return}
    drag = null; cv.fx.classList.remove('drag');
    if (e.type==="pointerup"&&was && !was.moved) tap(e.clientX, e.clientY, e.pointerType);
  }
  cv.fx.addEventListener('pointerup', up);
  cv.fx.addEventListener('pointercancel',up);
  cv.fx.addEventListener('pointerleave', () => { $('#tip').hidden = true; if (hover >= 0) { hover = -1; req(); } });
  cv.fx.addEventListener('wheel', e => { if (!W) return; e.preventDefault(); const [x, y] = toMap(e.clientX, e.clientY); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, x, y); }, { passive: false });
  function zoomAt(f, ux, uy) { const nw = view.w / f, a = CH / CW; setView(ux - (ux - view.x) * nw / view.w, uy - (uy - view.y) * nw * a / (view.w * a), nw); }
  const NEAR = { sea: T('Море не закрасить'), gray: T('Эта земля вне игры'), far: T('Далеко. Крась клетки с точками — рядом со своей землёй или на том конце морского пути') };
  let whyT = 0, rej = null;
  function nope(j, px, py, text) {
    const el = $('#why'), r = stage.getBoundingClientRect();
    el.textContent = text; el.hidden = false;
    const x = Math.max(130, Math.min(r.width - 130, px - r.left)), y = Math.max(56, py - r.top - 16);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    clearTimeout(whyT); whyT = setTimeout(() => { el.hidden = true; }, 2200);
    rej = { i: j, t: performance.now() }; req();
  }
  const WHY = { out: T('Страна выбыла: высадиться можно, когда пройдут 12 часов'), sea: T('Это море — его не закрасить'), gray: T('Эта земля вне игры'), own: T('Это уже твоя клетка'), far: T('Далеко: красить можно только клетки рядом со своей территорией или на том конце морского пути'), nome: T('Нажми — посмотреть эту страну') };
  function onHover(e) {
    if (VIEW) return;
    if ((e.pointerType === 'mouse') !== xyMouse) { xyMouse = e.pointerType === 'mouse'; xyCell = -1; req(); }
    if (e.pointerType !== 'mouse' || lapse) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i !== hover) { hover = i; req(); }
    const tip = $('#tip');
    if (i < 0 || !land(own[i])) { tip.hidden = true; return; }
    const v = own[i], why = me ? bombArmed ? canPaint(me, i) : mayPaint(me, i) : 'nome', was = orig[i];
    tip.innerHTML = '<b>' + flagImg(v, 11) + esc(C[v].n) + '</b>' + (v === me ? T(' · твоя') : '') + ' <span class="xyt">' + xyOfCell(i) + '</span><br><span style="color:var(--muted)">' + (LIVE ? (playersNow(v) > (v === me ? 1 : 0) ? T('игроков сейчас: ') + playersNow(v) + T(' · ботов: ') : T('ботов: ')) + botsNow(v, Date.now()) : T('ботов: ') + online(v, Date.now())) + T(' · клеток: ') + fmt(cellsOf[v].length) + (coastN[v] > 0 ? T(' · выход к морю') : '') + '</span>' +
      (was!==v?T('<br>Родина · ')+esc(C[was].n)+(cityHP.has(i)||bigLand(v)?'':fortified(i)?T(' · укреплено'):T(' · укрепление через ')+durTxt(HOLD-(seasonT()-since[i]))):'') +
      (hpOf(i) > 1 || dmgOf(i) ? T('<br>прочность ') + (hpOf(i) - dmgOf(i)) + T(' из ') + hpOf(i) + ' · ' + (shieldHP(i) ? T('щит · ') : '') + (cityHP.get(i) === HP_CAP ? T('столица') : cityHP.has(i) ? T('город') : fortified(i)?T('укрепление'):T('родина')) + (dmgOf(i) ? T(' · <span style="color:var(--muted)">восстановится через ') + Math.max(1, Math.ceil((HP_REST - (Date.now() - dmgT[i])) / 1000)) + T(' с</span>') : '') : '') +
      (portOf.has(i) ? T('<br>⚓ порт: ') + [...new Set(portOf.get(i).map(x => x.r.n || T('морской путь')))].map(esc).join(', ') : '') +
      (capZone.has(i) ? '<br>' + (capZone.get(i).core === i ? T('Город-столица ') : T('Зона столицы ')) + esc(capZone.get(i).n) + T(' · у врагов ') + capZone.get(i).foe + T(' из ') + capZone.get(i).zone.length + (capZone.get(i).by ? T(' — <span style="color:var(--foe)">пала, держит ') + esc(C[capZone.get(i).by].n) + '</span>' : '') : '') +
      '<br>' + (why === 'nome' ? T('<span style="color:var(--gold)">нажми — посмотреть страну</span>') : why === '' ? '<span style="color:var(--gold)">' + (bombArmed ? (splash(i,me).length?T('нажми, и бомба ударит по участку 3×3'):T('нужна сухопутная граница')) : lookMode?T('нажми для осмотра'): hpOf(i) - dmgOf(i) > 1 ? T('нажми — ударить') : T('нажми — закрасить')) + '</span>' : esc(WHY[why] || dropWhy(me, why)));
    tip.hidden = false;
    tip.style.left = Math.min(innerWidth - 270, e.clientX + 16) + 'px'; tip.style.top = Math.min(innerHeight - tip.offsetHeight - 8, e.clientY + 18) + 'px';
  }
  // ---------- энергия ----------
  const today=()=>dayUTC(Date.now());
  const maxE=()=>LIVE&&players.has(myPid)?capacity(players.get(myPid)):Math.min(30,BASE_MAX+(st.streak.days>=2?5:0)+(st.streak.days>=7?5:0)+Math.min(10,st.invites*2));
  const regenMs=()=>LIVE&&players.has(myPid)?interval(players.get(myPid)):REGEN/Math.min(2,(st.streak.days>=3?1.5:1)*capBonus()*(B&&B.march>Date.now()?1.5:1));
  function tickEnergy(){
    if(!st)return;
    if(LIVE){const a=players.get(myPid);if(!a)return;const p={...a,energy:{...a.energy}};charge(p,season.start+timeNow());st.energy={n:p.energy.n,t:Date.now()-p.energy.f*interval(p)};return}
    const e = st.energy, now = Date.now(), m = maxE(), r = regenMs();
    const prior=e.period||r;
    if(e.n<m&&prior!==r){const units=Math.max(0,now-e.t)/prior;e.n=Math.min(m,e.n+Math.floor(units));e.t=now-r*(units%1)}
    e.period=r;
    if (e.n >= m) { e.n=m;e.t = now; return; }
    while (e.n < m && now - e.t >= r) { e.n++; e.t += r; }
    if (e.n >= m) e.t = now;
  }
  // бонус новичка: штамп при вступлении, когда +100 потрачены и когда ускорение закончилось
  let welWas = null, welSeen = '';
  function welNote(n, fast) {
    const now = n ? 'n' : fast ? 'f' : '', was = welWas; welWas = now;
    // о бонусе говорим один раз за сезон, когда экран свободен
    if (n === (EUM ? EU_KIT : WEL_N) && me && !liveLoading && !lapse && !crBusy() && $('#start').hidden) {
      const key = 'pixwar-wel:' + uid + ':' + season.n; let seen = welSeen === key; try { seen = seen || localStorage.getItem(key) === '1'; localStorage.setItem(key, '1'); } catch (e) { /* */ }
      if (!seen) setTimeout(() => EUM ? stamp(T('50 ходов и 3 бомбы'), T('одинаковый старт для всех')) : stamp(T('+100 энергии'), T('приветственный бонус: тратится первым')), 700); welSeen = key;
    }
    if (was === null || was === now || !me || liveLoading || lapse) return;
    if (now === 'f') { stamp(T('Энергия ×4'), T('4 часа энергия копится в 4 раза быстрее')); jingle('city-won'); }
    else if (was === 'f') toast(T('Ускорение новичка закончилось: энергия копится как обычно'), false, 5000);
  }
  // подарок создателя: окно у получателя один раз за подарок, когда экран свободен
  function giftNote(p) {
    if (!p || !p.gift || !me || !B || !bagReady || liveLoading || lapse || document.hidden || crBusy() || season.start === undefined) return;
    const seen = B.gf.s === season.start ? B.gf.n : 0, n = p.gift.tot - seen; if (n <= 0) return;
    B.gf = { s: season.start, n: p.gift.tot }; bagTouch(); closeMenus();
    const el = document.createElement('div'), from = document.activeElement;
    el.id = 'giftbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'gfh');
    el.innerHTML = '<div class="pinc"><span class="gfi" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.500-4-6-4.500-6-1.800C6 7 9 7 12 7c3 0 6 0 6-1.800C18 2.500 13.500 3 12 7z"/></svg></span>' +
      '<p class="gff">' + esc(T('От создателя игры')) + '</p><h2 id="gfh">' + esc(T('Тебе подарок')) + '</h2><p class="gfn">+' + n + '</p><p class="gfs">' + esc(plural(n, T('бонусный ход'), T('бонусных хода'), T('бонусных ходов'))) + '</p>' +
      '<p>' + esc(T('Создатель Pixel War подарил их лично тебе. Они тратятся, когда кончается обычная энергия, и хранятся до конца сезона.')) + '</p>' +
      '<div class="pnb"><button type="button" class="btn gold">' + esc(T('Забрать')) + '</button></div></div>';
    const close = () => { el.remove(); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); toast('+' + n + ' · ' + T('подарок создателя'), false, 3000); };
    el.addEventListener('click', e => { if (e.target.closest('button')) close(); });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Tab') e.preventDefault(); });
    document.body.appendChild(el); el.querySelector('button').focus({ preventScroll: true }); jingle('city-won');
  }
  // подарок от игроков: одно окно на все новые подарки
  function friendNote(p) {
    if (!p || !p.fr2 || !me || !B || !bagReady || liveLoading || lapse || document.hidden || crBusy() || season.start === undefined) return;
    const seen = B.gf.s === season.start ? B.gf.f || 0 : 0; let n = p.fr2.tot - seen; if (n <= 0) return;
    const from = []; let k = n; for (const x of p.fr2.l.slice().reverse()) { if (k <= 0) break; k -= x[1]; if (!from.includes(x[0])) from.push(x[0]); }
    // чужой текст показываем, только если он проходит те же правила, что при отправке, и автор не скрыт
    const says = []; k = n; for (const x of p.fr2.l.slice().reverse()) { if (k <= 0) break; k -= x[1]; const s = msgText(x[2]); if (s && !msgFault(s) && !B.mu.includes(x[0]) && !isHiddenU(x[0]) && says.length < 3) says.push([x[0], s]); }
    if (from.some(u => !names.get(u) && !isHiddenU(u)) && Date.now() - frWait < 8000) { if (!frWait) { frWait = Date.now(); refreshNames(); } return; } frWait = 0;
    B.gf = { s: season.start, n: B.gf.s === season.start ? B.gf.n : 0, f: p.fr2.tot }; bagTouch(); closeMenus();
    const el = document.createElement('div'), back = document.activeElement, one = from.length === 1 && !isHiddenU(from[0]) ? from[0] : '';
    el.id = 'giftbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'gfh');
    el.innerHTML = '<div class="pinc"><span class="gfi" aria-hidden="true">' + GIFT_SVG + '</span><p class="gff">' + esc((from.length > 1 ? T('От игроков: ') : T('От игрока ')) + from.map(u => publicName(u)).join(', ')) + '</p><h2 id="gfh">' + esc(T('Тебе подарок')) + '</h2><p class="gfn">+' + n + '</p><p class="gfs">' + esc(plural(n, T('ход'), T('хода'), T('ходов'))) + '</p>' + says.map(([u, s]) => '<blockquote><p>' + esc(s) + '</p>' + (from.length > 1 ? '<cite>' + esc(publicName(u)) + '</cite>' : '') + (msgOwn(u, p) ? '<button type="button" class="gfm" data-g="mute" data-u="' + esc(u) + '">' + esc(T('Не показывать сообщения этого игрока')) + '</button>' : '') + '</blockquote>').join('') +
      '<p>' + esc(T('Подаренные ходы тратятся, когда кончается обычная энергия, и хранятся до конца сезона.')) + '</p><div class="pnb">' + (one ? '<button type="button" class="btn" data-g="re">' + esc(T('Подарить в ответ')) + '</button>' : '') + '<button type="button" class="btn gold" data-g="ok">' + esc(T('Забрать')) + '</button></div></div>';
    const close = () => { el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.g === 'mute') { if (!B.mu.includes(b.dataset.u)) B.mu = B.mu.concat(b.dataset.u).slice(-200); bagTouch(); b.closest('blockquote').remove(); toast(T('Сообщения этого игрока больше не покажем'), false, 3000); return; } close(); if (b.dataset.g === 're') sendBox(one); });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    document.body.appendChild(el); el.querySelector('[data-g=ok]').focus({ preventScroll: true }); jingle('city-won');
  }
  let frWait = 0;
  const SEC_SVG = '<svg viewBox="0 0 24 24"><path d="M3 6h18v12H3zM3 7l9 7 9-7"/></svg>', SEC_MAX = 160;
  const secPost = body => store.post('secret', body).then(() => true, e => { toast(({ season: T('Сейчас сезон не идёт'), unknown: T('Этот игрок не найден'), login: T('Сначала войди в игру') })[e && e.message] || T('Не получилось отправить. Попробуй ещё раз'), true, 5000); return false; });
  function secNote() {
    if (!B || !bagReady || liveLoading || lapse || document.hidden || !amOwner || !store.so().length || crBusy()) return;
    const r = store.so().filter(m => m.rt > B.sr).sort((a, b) => a.rt - b.rt)[0]; if (r) { B.sr = r.rt; bagTouch(); toast(T('Ответ тайному источнику · ') + (publicName(r.u) || T('Игрок')) + ': «' + r.r + '»', false, 9000); if (panel === 'god') renderPanel(); return; }
  }
  function secBox() {
    const L = store.so().slice().reverse().slice(0, 12), hm = t => new Date(t).toLocaleString(LOC, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return '<div class="box god" id="secbox"><h3>' + esc(T('Тайный источник')) + '</h3><p class="mute gd2">' + esc(T('Подари игроку ходы с текстом. Он увидит подпись «Тайный источник», а ответ придёт только тебе.')) + '</p><button type="button" class="btn gold" data-x="secsend">' + esc(T('Написать игроку')) + '</button> <button type="button" class="btn" data-x="landsend">' + esc(T('Написать стране')) + '</button>' +
      (L.length ? '<ul class="glog secl">' + L.map(m => '<li><time>' + hm(m.t) + '</time><span><b>' + esc(m.c ? (C.find(v => v && v.id === m.c) || {}).n || m.c : publicName(m.u) || T('Игрок')) + '</b>' + (m.n ? ' · +' + m.n : '') + (m.x ? ' · «' + esc(msgText(m.x)) + '»' : '') + (m.r ? '<em>' + esc(T('Ответ: ')) + '«' + esc(m.r) + '»</em>' : '') + '</span></li>').join('') + '</ul>' : '') + '</div>';
  }
  // ---------- счёт ранца на сервере (Артур, 29.12): предмет применяется только с номером, который выдал сервер ----------
  // Номера и время их выдачи лежат в game/itemsV1s<сезон>, пишет их только сервер. Ход принимается, если такой номер есть,
  // ещё не потрачен и ход не раньше выдачи больше чем на 10 минут (часы у игроков бывают неточные).
  const PASS_T0 = (/^localhost$/.test(location.hostname) && window.__passT0) || Date.UTC(2026, 11, 29, 16, 50), passOn = t => LIVE && t >= PASS_T0;
  let passU = {}, passUnsub = null, passReady = false, itemBusy = ''; const passWait = new Map();
  const passList = (u, k) => { const m = passU[u]; return m ? m[ITEM_KEYS.indexOf(k)] || [] : []; };
  function passWatch() {
    if (passUnsub) try { passUnsub(); } catch (e) { /* */ } passUnsub = null; passU = {}; passReady = false; passWait.clear(); if (!LIVE || !db || !season) return; const st0 = season.start;
    try {
      passUnsub = db.doc('game/itemsV1s' + season.n).onSnapshot(d => {
        if (!season || season.start !== st0) return; const v = d.exists && d.data(), u = {};
        if (v && v.s === st0 && v.u) for (const x in v.u) u[x] = v.u[x].map(z => z ? String(z).split(' ').map(q => parseInt(q, 36)) : []);
        // свой номер мог прийти в ответе сервера раньше документа
        for (const x in passU) { const a = passU[x], b = u[x] || (u[x] = [[], [], [], []]); for (let q = 0; q < 4; q++) if (a[q].length > b[q].length) b[q] = a[q]; }
        passU = u; passReady = true; passCheck();
      }, () => { passReady = true; });
    } catch (e) { passReady = true; }
  }
  // ход пришёл раньше номера: когда номер появился, карта пересчитывается с этого места
  function passCheck() {
    if (liveLoading || sealed) return; let from = Infinity;
    for (const w of passWait.values()) { const L = passList(w.u, w.k); if (w.o <= L.length && season.start + w.t >= season.start + L[w.o - 1] * 1000 - 6e5) from = Math.min(from, w.t); }
    if (from < Infinity) { dirtyFrom = Math.min(dirtyFrom, from); applyStream(); }
  }
  function passOk(p, e, t) {
    if (!passOn(t)) return true; const o = e.a | 0, L = passList(e.u, e.k), used = p.itU && p.itU[e.k] || 0;
    if (o > used && o <= L.length && e.t >= L[o - 1] * 1000 - 6e5) { passWait.delete(e.id); return true; }
    if (o > used) passWait.set(e.id, { t: e.t, u: e.u, k: e.k, o }); return false;
  }
  // номер на одно применение: непотраченный с прошлого раза или новый от сервера
  async function itemPass(k) {
    if (!passOn(Date.now())) return 0;
    const p = players.get(myPid), used = p && p.itU && p.itU[k] || 0; if (passList(uid, k).length > used) return used + 1;
    const j = await store.post('bag', { k, o: used, b: { c: B.coins, it: B.it, ch: B.ch } }); if (!j || !(j.o > used)) throw Error('net');
    const m = passU[uid] || (passU[uid] = [[], [], [], []]), L = m[ITEM_KEYS.indexOf(k)]; while (L.length < j.o) L.push(j.s); return used + 1 <= j.o ? j.o : 0;
  }
  const passFault = e => ({ login: T('Нужен вход через Google или Discord'), bag: T('Сервер пока не подтвердил этот предмет: за сутки в ранце появилось слишком много. Попробуй завтра'), empty: T('Этого предмета нет в ранце'), season: T('Общая карта пока недоступна') })[e && e.message] || T('Сервер не ответил, предмет остался в ранце. Попробуй ещё раз');
  // ---------- сообщения странам: пишет любой игрок любой стране, видят её игроки; хранятся сутки ----------
  const LAND_KEEP = 864e5; let landMsgs = [], landUnsub = null;
  function landWatch() {
    if (landUnsub) try { landUnsub(); } catch (e) { /* */ } landUnsub = null; if (!LIVE || !db) return;
    try { landUnsub = db.doc('game/msgV1').onSnapshot(d => { const l = d.exists && d.data() && d.data().l; landMsgs = (Array.isArray(l) ? l : []).filter(m => m && typeof m.x === 'string' && typeof m.c === 'string' && m.t > 0 && (m.s === 1 || m.s === 2 && typeof m.g === 'string' || typeof m.u === 'string' && m.u)); const b = $('#landbox'); if (b) b.outerHTML = mailBox(); mail.draw(); }, () => {}); } catch (e) { /* */ }
  }
  const landAt = t => new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
  // свои письма без подписи и со своей подписью в общем списке не помечены: помним их номера на устройстве
  let sentIds = []; try { sentIds = JSON.parse(localStorage.getItem('pixwar-sent') || '[]'); } catch (e) { sentIds = []; }
  // в первые минуты после обновления браузер может держать старую страницу без mail.js: игра идёт, просто без писем
  const mail = (window.PWMail || (() => ({ write() {}, tick() {}, draw() {}, open() {}, desk() {}, inbox: () => [], unread: () => 0, icon: '' })))({
    lang: LANG, esc, calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches, msgText: x => msgText(x), bag: () => bagReady && mrReady ? B : null, me: () => me, uid: () => uid, owner: () => amOwner, live: () => LIVE && !!uid && !lapse && !!season,
    land: () => landMsgs, mine: () => sentIds, sentMine: i => { sentIds = [...sentIds, i].slice(-60); try { localStorage.setItem('pixwar-sent', JSON.stringify(sentIds)); } catch (e) { /* */ } }, store: () => ({ ml: () => store.ml(), sec: () => store.sec() }),
    idOf: c => C[c] ? C[c].id : '', country: c => C[c] ? C[c].n : '', flag: (c, h) => c > 0 ? flagImg(c, h) : '', flagOf: u => { const p = players.get(safeId(u)); return p ? flagImg(p.ci, 13) : ''; }, whereOf: u => { const p = players.get(safeId(u)); return p && C[p.ci] ? C[p.ci].n : ''; },
    name: u => publicName(u), known: u => !!names.get(u) || isHiddenU(u), hidden: u => isHiddenU(u), fault: x => msgFault(x), joined: () => { const p = players.get(myPid); return p ? p.t : 0; }, movesTxt: n => plural(n, T('ход'), T('хода'), T('ходов')),
    touch: () => { bagTouch(); mrSave(); }, stage: () => stage, busy: () => crBusy() || liveLoading || !!CR || !!panel || !(me || isObs()) || typeof OPN !== 'undefined' && !!OPN || !$('#away').hidden || !$('#onb').hidden, closeMenus: () => closeMenus(), toast: (t, b, m) => toast(t, b, m, true), received: f => f().slice(-30),
    sfx: { card: q => SFX.card(q), stamp: () => SFX.stamp(), burst: () => SFX.pop(), tick: q => SFX.tick(q), wings: ms => SFX.wings(ms) }, post: b => store.post('mail', b), postSecret: b => store.post('secret', b), time: t => landAt(t),
    count: c => { let n = 0; for (const p of players.values()) if (!p.obs && p.ci === c) n++; return n; },
    countries: all => { const k = new Map(); for (const p of players.values()) if (!p.obs) k.set(p.ci, (k.get(p.ci) || 0) + 1); const L = all ? C.map((x, c) => x && cellsOf[c].length ? c : 0).filter(Boolean) : [...k.keys()].filter(c => C[c]); return L.sort((a, b) => (k.get(b) || 0) - (k.get(a) || 0) || C[a].n.localeCompare(C[b].n, LANG)); },
    people: () => { refreshNames(); return [...players.values()].filter(p => p.u !== uid && !isHiddenU(p.u) && names.get(p.u) && C[p.ci]).map(p => ({ u: p.u, n: names.get(p.u), c: p.ci, k: (p.ci === me ? 1e6 : 0) + (p.stats.painted || 0) })).sort((a, b) => b.k - a.k); },
    canWrite: () => !LIVE || !uid ? T('Общая карта пока недоступна') : !season || !seasonActive() || liveLoading ? T('Написать можно, когда идёт сезон') : !canWrite || !players.get(myPid) && !amOwner ? T('Сначала выбери страну') : ''
  });
  // блок в «Бустах»
  function mailBox() {
    const n = mail.inbox().length;
    return '<div class="box" id="landbox"><h3>' + esc(T('Письма')) + '</h3><p class="mute" style="margin:0 0 6px">' + esc(T('Напиши стране или игроку: позови в союз, предложи мир или договорись, куда бить. Подписаться можно ником, своей подписью или никак.')) + '</p><button type="button" class="btn" data-x="mail">' + esc(T('Написать письмо')) + '</button>' + (n ? ' <button type="button" class="btn" data-x="maildesk">' + esc(T('Полученные: ')) + n + '</button>' : '') + '</div>';
  }
  // создателю: письма за неделю с настоящими авторами, жалобы сверху; лишнее можно убрать, автору закрыть письма
  let mailLog = null, mailBusy = false;
  async function mailLoad() { if (mailBusy) return; mailBusy = true; try { mailLog = (await store.post('mail', { act: 'list' })).l || []; } catch (e) { mailLog = mailLog || []; toast(T('Не получилось загрузить письма'), true); } mailBusy = false; const z = $('#landadm'); if (z) z.outerHTML = landAdm(); }
  function landAdm() {
    const to = m => m.to ? publicName(m.to) : (C.find(v => v && v.id === m.c) || {}).n || m.c, as = m => m.m === 'anon' ? T(' · без подписи') : m.m === 'own' ? T(' · подпись: ') + m.g : '', L = (mailLog || []).slice().sort((a, b) => (b.r > 0) - (a.r > 0) || b.t - a.t).slice(0, 60);
    return '<div class="box god" id="landadm"><h3>' + esc(T('Письма игроков')) + '</h3>' + (!mailLog ? '<button type="button" class="btn" data-x="mailload">' + esc(T('Показать письма и авторов')) + '</button>' : L.length ? '<ul class="glog secl">' + L.map(m => '<li><time>' + landAt(m.t) + '</time><span>' + (m.r ? '<em>' + esc(T('Жалоб: ')) + m.r + ' · </em>' : '') + '<b>' + esc(publicName(m.u)) + '</b> → ' + esc(to(m)) + esc(as(m)) + ' · «' + esc(m.x) + '»</span><button type="button" class="textlink" data-x="maildrop" data-i="' + esc(m.i) + '">' + esc(T('Убрать')) + '</button><button type="button" class="textlink" data-x="mailban" data-i="' + esc(m.i) + '" data-on="' + (m.ban ? 0 : 1) + '">' + esc(m.ban ? T('Вернуть письма') : T('Закрыть письма')) + '</button></li>').join('') + '</ul>' : '<p class="mute" style="margin:0">' + esc(T('За неделю игроки ничего не писали.')) + '</p>') + '</div>';
  }
  // Сообщение к подарку: готовая фраза (#номер — у каждого на своём языке) или свой текст до 60 знаков
  const MSGS = [T('Держи, пригодится!'), T('Спасибо за помощь!'), T('Прикрой наш фронт!'), T('Вместе прорвёмся!'), T('С Новым годом!')];
  const msgText = s => { const m = /^#(\d)$/.exec(s || ''); return m ? MSGS[+m[1]] || '' : String(s || ''); };
  const msgOwn = (u, p) => p.fr2.l.some(x => x[0] === u && x[2] && !/^#\d$/.test(x[2]));
  function msgFault(s) {
    if (!s) return ''; const A = window.PIXWAR_AUTH;
    if (/https?:|www\.|t\.me|@|discord|телеграм|telegram|whats?app|вотсап|ватсап|instagram|инстаграм|snapchat|tiktok|\S\.(com|ru|gg|net|org|me|io|xyz|info|link|app|site|online|shop|su|рф)(?![\p{L}\p{N}])/iu.test(s) || (s.match(/\d/g) || []).length > 6) return T('Без ссылок, телефонов и контактов');
    if (!/^[\p{L}\p{N}\p{P}\p{S}\p{Zs}\p{M}\u200d]+$/u.test(s)) return T('Здесь есть знаки, которые не подойдут');
    return A && A.badText && A.badText(s) ? T('Такое сообщение не подойдёт') : '';
  }
  // подаренные за сезон ходы копятся в орден «Боевое братство»
  function giftCount() {
    const p = LIVE && players.get(myPid); if (!p || !p.snt || !B || !bagReady || !season) return;
    if (B.gv.s !== season.start) B.gv = { s: season.start, n: 0 }; if (p.snt <= B.gv.n) return;
    B.tot.gv += p.snt - B.gv.n; B.gv.n = p.snt; ordTick(false); bagTouch();
  }
  const GIFT_SVG = '<svg viewBox="0 0 24 24"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.500-4-6-4.500-6-1.800C6 7 9 7 12 7c3 0 6 0 6-1.800C18 2.500 13.500 3 12 7z"/></svg>';
  // «Подарить ходы»: поиск по нику → сколько → отправить
  function sendBox(u0, sec = false) {
    sec = sec && amOwner; if (!LIVE || !uid) return; const why = !season || !seasonActive() || liveLoading ? T('Подарить можно, когда идёт сезон') : sec ? '' : !me || !players.get(myPid) ? T('Сначала выбери страну') : !canWrite ? T('Сначала войди в игру') : '';
    if (why) { toast(why, true); return; }
    $('#sendbox')?.remove(); closeMenus(); refreshNames();
    const el = document.createElement('div'), back = document.activeElement; let to = u0 && players.get(safeId(u0)) ? u0 : '', q = '', n = 10, busy = false, sent = 0, msg = '', err = '', sid = '';
    el.id = 'sendbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'sdh');
    el.innerHTML = '<div class="pinc"><button type="button" class="sdx" data-s="x" aria-label="' + esc(T('Закрыть')) + '">×</button><h2 id="sdh">' + esc(sec ? T('Тайный источник') : T('Подарить ходы')) + '</h2><div class="sdb"></div></div>';
    const box = el.querySelector('.sdb'), P0 = () => players.get(myPid), norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/^@/, '').trim();
    const row = (u, chosen) => { const p = players.get(safeId(u)), on = onlineU.has(u); return (chosen ? '<div class="sdr on">' : '<button type="button" class="sdr" data-s="to" data-u="' + esc(u) + '">') + avatarHtml(u) + '<span><b>' + esc(publicName(u)) + '</b><i>' + flagImg(p.ci, 11) + esc(C[p.ci].n) + (on ? ' · <em>' + esc(T('в игре')) + '</em>' : '') + '</i></span>' + (chosen ? '<button type="button" class="sdc" data-s="no">' + esc(T('Другой')) + '</button></div>' : '</button>'); };
    const list = () => {
      const s = norm(q), L = [...players.values()].filter(p => (p.u !== uid || sec) && !p.anon && !isHiddenU(p.u) && names.get(p.u)).map(p => [p.u, norm(names.get(p.u)), p]).filter(x => !s || x[1].includes(s));
      L.sort((a, b) => (s ? b[1].startsWith(s) - a[1].startsWith(s) : 0) || onlineU.has(b[0]) - onlineU.has(a[0]) || (b[2].ci === me) - (a[2].ci === me) || (a[1] < b[1] ? -1 : 1));
      return L.length ? L.slice(0, 30).map(x => row(x[0])).join('') : '<p class="mute">' + esc(s ? T('Такого ника нет среди игроков сезона. Дарить можно тем, кто уже выбрал страну.') : T('Других игроков в этом сезоне пока нет')) + '</p>';
    };
    const room = () => { const p = P0(), t = Date.now(); charge(p, t); return sendRoom(p, players.get(safeId(to)), t); };
    const amt = () => {
      if (sec) return '<p class="sdl">' + esc(T('Сколько')) + '</p><div class="sdn">' + [5, 10, 20, 50, 100].map(x => '<button type="button" data-s="n" data-n="' + x + '" aria-pressed="' + (x === n) + '">' + x + '</button>').join('') + '</div><p class="sdm">' + esc(T('Твоя энергия не тратится. Подпись будет «Тайный источник», твоего имени игрок не увидит.')) + '</p>';
      const [a, b] = room(), m = Math.min(SEND_MAX, a + b), opts = [...new Set([5, 10, 20, 50, 100].filter(x => x < m).concat(m > 0 ? [m] : []))]; if (!opts.includes(n)) n = opts.includes(10) ? 10 : opts[opts.length - 1] || 0;
      const p = P0(), low = p.stats.painted < SEND_MIN && !unl();
      return '<p class="sdl">' + esc(T('Сколько')) + '</p>' + (m ? '<div class="sdn">' + opts.map(x => '<button type="button" data-s="n" data-n="' + x + '" aria-pressed="' + (x === n) + '">' + (x === m ? esc(T('Все')) + ' · ' : '') + x + '</button>').join('') + '</div>' : '') +
        '<p class="sdm">' + esc(m ? T('Обычных: ') + a + T(' · купленных: ') + b + T('. Сначала уйдут обычные, их можно дарить до 50 в день.') : low ? T('Обычные ходы можно дарить после 30 закрашенных клеток. Купленные — сразу.') : p.energy.n < 1 ? T('Сейчас нет свободных ходов. Подожди, пока накопится энергия.') : T('На сегодня лимит обычных ходов исчерпан: 50 в день на того, кто дарит, и на того, кто получает. Купленные дарить можно.')) + '</p>';
    };
    const go = () => {
      const [a, b] = sec ? [1, 0] : room(), m = a + b;
      return '<div class="pnb"><button type="button" class="btn gold" data-s="go"' + (m && !busy ? '' : ' disabled') + '>' + esc(n ? (sec ? T('Отправить тайно · ') + '+' : T('Подарить ')) + n + ' ' + plural(n, T('ход'), T('хода'), T('ходов')) : T('Подарить')) + '</button></div>';
    };
    const note = () => '<label class="sdl" for="sdt">' + esc(T('Сообщение, если хочешь')) + '</label><input id="sdt" type="text" maxlength="' + (sec ? SEC_MAX : 60) + '" autocomplete="off" placeholder="' + esc(sec ? T('До 160 знаков') : T('До 60 знаков')) + '" value="' + esc(msgText(msg)) + '"><div class="sdq">' + MSGS.map((s, k) => '<button type="button" data-s="msg" data-k="' + k + '" aria-pressed="' + (msg === '#' + k) + '">' + esc(s) + '</button>').join('') + '</div><p class="sde" role="alert"' + (err ? '' : ' hidden') + '>' + esc(err) + '</p>';
    const draw = () => {
      if (sent) box.innerHTML = '<div class="sdok"><span class="gfi" aria-hidden="true">' + GIFT_SVG + '</span><p class="gfn">+' + sent + '</p><p class="gfs">' + esc(T('Отправлено игроку ') + publicName(to)) + '</p>' + (sec ? '<p class="sdm">' + esc(T('Если он ответит, увидишь это там же, где писал.')) + '</p>' : '') + '</div><div class="pnb"><button type="button" class="btn" data-s="more">' + esc(T('Подарить ещё')) + '</button><button type="button" class="btn gold" data-s="x">' + esc(T('Готово')) + '</button></div>';
      else if (to) box.innerHTML = '<p class="sdl">' + esc(T('Кому')) + '</p>' + row(to, true) + '<div class="sda">' + amt() + '</div><div class="sdt">' + note() + '</div><div class="sdgo">' + go() + '</div>';
      else { box.innerHTML = '<label class="sdl" for="sdq">' + esc(T('Кому: ник игрока')) + '</label><input id="sdq" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="24" placeholder="' + esc(T('Найти по нику')) + '" value="' + esc(q) + '"><div class="sdlist">' + list() + '</div>'; }
    };
    const close = () => { clearInterval(tick); el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    // энергия копится, ники догружаются — обновляем, не трогая поле ввода
    let was = ''; const tick = setInterval(() => { if (!el.isConnected) return clearInterval(tick); if (sent || busy) return; const h = to ? amt() + go() : list(); if (h === was) return; was = h; if (to) { const q1 = el.querySelector('.sda'), q2 = el.querySelector('.sdgo'); if (q1) { q1.innerHTML = amt(); q2.innerHTML = go(); } } else { const l = el.querySelector('.sdlist'); if (l) l.innerHTML = h; } }, 1000);
    el.addEventListener('input', e => { if (e.target.id === 'sdq') { q = e.target.value; const l = el.querySelector('.sdlist'); l.innerHTML = list(); l.scrollTop = 0; } else if (e.target.id === 'sdt') { sid = ''; msg = e.target.value; err = ''; const z = el.querySelector('.sde'); z.hidden = true; for (const x of el.querySelectorAll('.sdq button')) x.setAttribute('aria-pressed', 'false'); } });
    el.addEventListener('click', async e => {
      if (e.target === el) return close(); const b = e.target.closest('[data-s]'); if (!b || b.disabled) return; const k = b.dataset.s;
      if (k === 'x') return close(); if (k !== 'go') sid = '';
      if (k === 'to') { to = b.dataset.u; draw(); el.querySelector('[data-s=go]').focus({ preventScroll: true }); }
      else if (k === 'no' || k === 'more') { to = k === 'more' ? to : ''; sent = 0; draw(); el.querySelector('#sdq')?.focus({ preventScroll: true }); }
      else if (k === 'n') { n = +b.dataset.n; el.querySelector('.sda').innerHTML = amt(); el.querySelector('.sdgo').innerHTML = go(); }
      else if (k === 'msg') { const v = '#' + b.dataset.k; msg = msg === v ? '' : v; err = ''; el.querySelector('.sdt').innerHTML = note(); }
      else if (k === 'go' && sec && n && !busy) {
        busy = true; b.disabled = true; sid = sid || crypto.randomUUID(); const x = /^#\d$/.test(msg) ? msg : String(msg || '').trim().slice(0, SEC_MAX), m = n;
        if (await secPost({ act: 'send', to, n: m, x, i: sid })) { sent = m; msg = ''; sid = ''; jingle('city-won'); }
        busy = false; if (el.isConnected) { draw(); el.querySelector('.btn.gold')?.focus({ preventScroll: true }); }
      }
      else if (k === 'go' && n && !busy) { const tx = msgIn(msg); err = /^#\d$/.test(tx) ? '' : msgFault(tx); if (err) { el.querySelector('.sdt').innerHTML = note(); el.querySelector('#sdt').focus(); return; } busy = true; const g = safeId(to), m = n; try { if (await submit('send', { g, n: m, ...(tx ? { m: tx } : {}) }) === true) { sent = m; msg = ''; flushTurns(); renderEnergy(); jingle('city-won'); } } finally { busy = false; if (el.isConnected) { draw(); el.querySelector('.btn.gold')?.focus({ preventScroll: true }); } } }
    });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Enter' && e.target.id === 'sdq') { const f = el.querySelector('.sdlist [data-s=to]'); if (f) f.click(); } });
    document.body.appendChild(el); draw(); (el.querySelector('#sdq') && matchMedia('(pointer:fine)').matches ? el.querySelector('#sdq') : el.querySelector('.sdx')).focus({ preventScroll: true });
  }
  function renderEnergy() {
    if (!st) return;
    tickEnergy();
    const e = st.energy, m = maxE(), r = regenMs(), part = e.n < m ? (Date.now() - e.t) / r : 0;
    const segs = $('#segs');
    if (segs.children.length !== m) segs.innerHTML = '<i></i>'.repeat(m);
    [...segs.children].forEach((el, n) => { el.className = n < e.n ? 'on' : n === e.n && part > 0 ? 'part' : ''; if (n === e.n) el.style.setProperty('--p', Math.round(part * 100) + '%'); });
    const spare=storeRemaining().energy;
    const wp = LIVE ? players.get(myPid) : null, gn = unl() ? 0 : giftLeft(wp) + frLeft(wp) + qxLeft(wp), wl = unl() ? 0 : welLeft(wp), wn = gn + wl, wf = !unl() && !wl && welFast(wp, Date.now()), rl = rushLeft(), inf = unl() || rl > 0, box = $('#energy');
    if (rl) for (const el of segs.children) el.className = 'on';
    box.classList.toggle('rush', rl > 0);
    $('#ecount').textContent = inf ? '∞' : e.n + '/' + m + (spare?' +'+spare:'');
    const wt = $('#ewel'); wt.hidden = !wn && !wf; box.classList.toggle('wel', !!wn); box.classList.toggle('fast', wf && !wn);
    if (wn || wf) { const x = wn ? '+' + wn : '×' + WEL_X; if (wt.textContent !== x) wt.textContent = x; wt.title = gn && !wl ? T('Подаренные ходы: тратятся после обычной энергии') : wn ? EUM ? T('Стартовый набор: тратится первым') : T('Приветственный бонус: тратится первым') : T('Энергия копится в 4 раза быстрее'); box.style.setProperty('--wel', (wn ? Math.min(1, wn / (EUM ? EU_KIT : WEL_N)) : (wp.wel.until - Date.now()) / WEL_MS) * 100 + '%'); }
    welNote(wl, wf); giftNote(wp); friendNote(wp); secNote(); mail.tick();
    const sec = Math.ceil((r - (Date.now() - e.t)) / 1000);
    $('#etimer').textContent = (rl ? T('ещё ') + rdTime(rl) + T(' · взято ') + rushTaken() : unl() ? T('безлимит') : wl ? EUM ? T('стартовый набор') : T('бонус новичка') : e.n >= m ? (gn ? T('подаренные ходы') : wf ? T('ускорение ещё ') + fmtLeft(wp.wel.until - Date.now()) : T('полный запас')) : T('+1 через ') + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')) + (marchLeft() > 0 ? T(' · марш') : '');
    const fill = inf ? 1 : Math.min(1, (e.n + part) / m);
    $('#ebarf').style.width = (fill * 100).toFixed(1) + '%';
    $('#ringf').style.strokeDashoffset = (113.1 * (1 - fill)).toFixed(1);
    $('#ringn').textContent = inf ? '∞' : wn ? '+' + wn : e.n;
    const bn = unl() ? '∞' : String(availableBombs()); if (!(bn === '0' && $('#bomb').classList.contains('ref'))) $('#bombn').textContent = bn; $('#bomb').disabled = !unl() && !availableBombs() && !bombArmed;
    renderRefill();
  }
  // ---------- ход игрока ----------
  let toastT = 0;
  // Телефон (Артур, 30.12): белое окошко снизу над картой больше не всплывает. Остаётся ответ на нажатие внутри открытого окна
  // (лавка, письма, настройки, меню) и предупреждение, что ходы не сохраняются (must).
  const PHQ = matchMedia('(max-width:760px),(max-height:520px)'), PHN = () => PHQ.matches; let winTap = -1e9;
  document.addEventListener('pointerdown', e => { const q = e.target; winTap = q && q.closest && !q.closest('canvas,#dock,.ctl>button,#energy,#lvl,#me,#mepr,#tactics,#euw,#eulead,#raid,#brk,#lmsg,#evc,#toast') ? performance.now() : -1e9; }, true);
  function toast(t, bad, ms, must) { if (PHN() && !must && performance.now() - winTap > 4000) return; const el = $('#toast'); el.textContent = t; el.classList.toggle('bad', !!bad); el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms || 2200); }
  function renderBomb() { $('#bomb').setAttribute('aria-pressed', String(bombArmed)); cv.fx.style.cursor = bombArmed ? 'cell' : ''; renderEnergy(); req(); }
  // вид шкалы энергии: сегменты, полоса, кольцо или просто цифры — запоминается на устройстве
  const EMODES = [['seg', T('сегменты')], ['bar', T('полоса')], ['ring', T('кольцо')], ['num', T('цифры')]];
  let emode = 'seg'; try { emode = localStorage.getItem('pixwar-emode') || 'seg'; } catch (e) { /* */ }
  if (!EMODES.some(m => m[0] === emode)) emode = 'seg';
  function applyEmode() { $('#energy').dataset.mode = emode; }
  applyEmode();
  function emodeSet(k) { if (!EMODES.some(m => m[0] === k)) return; emode = k; try { localStorage.setItem('pixwar-emode', emode); } catch (e) { /* */ } applyEmode(); renderEnergy(); }
  // ---------- закончилась энергия или бомбы: одна кнопка — взять из запасов, а если их нет — купить ----------
  const refBusy={};
  // откуда взять: предмет в обозе (сухпаёк, бомба) → купленный резерв → ничего (тогда покупка)
  function refFrom(kind){
    const k=kind==='energy'?'ration':'bomb';
    if(B&&bagReady&&B.it[k]>0&&!itemCap(k))return 'item';
    return store.canUse(kind)?'store':kind==='energy'&&store.canUse('inf')?'inf':'';
  }
  function refCan(){return !!(st&&me&&!lapse&&!unl()&&!rushLeft()&&(LIVE?canWrite&&seasonActive()&&!liveLoading:!st.season.over))}
  function refill(kind){
    if(!refCan()||Date.now()-(refBusy[kind]||0)<1200)return;
    const from=refFrom(kind);
    if(from==='item'){refBusy[kind]=Date.now();useItem(kind==='energy'?'ration':'bomb')}
    else if(from==='store'||from==='inf'){refBusy[kind]=Date.now();store.useKind(from==='inf'?'inf':kind)}
    else refBuy(kind);
  }
  function refBuy(kind){
    $('#refbox')?.remove();
    const en=kind==='energy',k=en?'ration':'bomb',it=ITEMS[k],d=today();
    const why=!B||!bagReady?T('Обоз ещё загружается'):itemCap(k)?T('Сегодня уже использовано ')+it.day+T(' из ')+it.day:B.coins<it.price?T('Не хватает жетонов: у тебя ')+B.coins:'';
    const el=document.createElement('div');el.id='refbox';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','refh');
    const row=(act,name,sub,price,off)=>'<button type="button" class="btn" data-ref="'+act+'"'+(off?' disabled':'')+'><span>'+esc(name)+'<small>'+esc(sub)+'</small></span><b>'+esc(price)+'</b></button>';
    let h='<div><h2 id="refh">'+(en?T('Энергия закончилась'):T('Бомб больше нет'))+'</h2><p>'+(en?T('Она восстановится и сама, но можно не ждать.'):T('Запасов нет. Можно взять новые.'))+'</p>'+
      row('coin',en?T('Сухпаёк · +10 энергии'):T('1 бомба'),why||T('Сразу применится · у тебя ')+B.coins+' '+plural(B.coins,T('жетон'),T('жетона'),T('жетонов')),it.price+' '+T('жет.'),!!why);
    if(store.payOpen()&&store.opened())for(const id of en?['e200','inf1']:['b10','b35'])h+=row(id,(window.PWStore.catalog[id]||{})[LANG==='en'?'en':'ru'],T('Оплата картой'),store.price(id));
    el.innerHTML=h+'<button type="button" class="btn x" data-ref="x">'+T('Закрыть')+'</button></div>';
    const close=()=>{el.remove();window.removeEventListener('keydown',key,true)},key=e=>{e.stopPropagation();if(e.key==='Escape')close();if(e.key==='Tab'){const f=[...el.querySelectorAll('button:not([disabled])')],i=f.indexOf(document.activeElement);e.preventDefault();f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus()}};
    window.addEventListener('keydown',key,true);document.body.append(el);setTimeout(()=>el.querySelector('button:not([disabled])')?.focus({preventScroll:true}),40);
    el.addEventListener('click',e=>{
      if(e.target===el){close();return}
      const b=e.target.closest('[data-ref]');if(!b||b.disabled)return;const a=b.dataset.ref;close();
      if(a==='coin'){const n=B.it[k];buy(k);if(B.it[k]>n)useItem(k)}
      else if(a!=='x')store.buyNow(a);
    });
  }
  $('#refE').onclick=()=>refill('energy');
  function renderRefill(){
    const can=refCan(),eDry=can&&st.energy.n===0&&!extraLeft(LIVE&&players.get(myPid))&&!storeRemaining().energy,bDry=can&&!bombArmed&&!['own','paid'].includes(myBlast());
    const e=$('#refE'),b=$('#bomb'),ef=eDry&&refFrom('energy'),bf=bDry&&refFrom('bombs');
    const et=!eDry?'':ef==='item'?T('Восполнить +10'):ef==='store'?T('Восполнить +')+store.part('energy'):ef==='inf'?T('Включить безлимит'):T('Купить энергию');
    if(e.textContent!==et)e.textContent=et;e.hidden=!eDry;$('#energy').classList.toggle('dry',eDry);
    b.classList.toggle('ref',bDry);
    if(bDry){b.disabled=false;const x=bf?T('Взять'):T('Купить');if($('#bombn').textContent!==x)$('#bombn').textContent=x;b.setAttribute('aria-label',bf?T('Взять бомбу из запасов'):T('Купить бомбы'))}
    else b.removeAttribute('aria-label');
  }
  $('#bomb').onclick=()=>{if($('#bomb').classList.contains('ref')){refill('bombs');return}
    if(!st||lapse||(!availableBombs()&&!unl()&&!bombArmed))return;
    const on=!bombArmed; clearTarget();bombArmed=on;renderBomb();
    if(on)toast(T('Нажми на клетку у своей границы, и бомба ударит по участку 3×3. Чтобы отменить, нажми на бомбу ещё раз.'),false,3000)};
  // ---------- шапка ----------
  let rankPrev = null;
  function ranking() { const a = []; for (let c = 1; c <= N; c++) a.push(c); return a.sort((x, y) => cellsOf[y].length - cellsOf[x].length); }
  function renderMe() {
    if (!me) return;
    $('#me').classList.toggle('pw-gilt',!!(currentPerks().tier||currentPerks().don>=4||B?.pass?.frame));
    const rk = ranking(), place = rk.indexOf(me) + 1, cnt = cellsOf[me].length, on = online(me, Date.now()) + 1;
    const onTxt = LIVE ? (playersNow(me) > 1 ? T('<i class="dot" style="background:var(--good)"></i> игроков сейчас: ') + playersNow(me) + T(' · ботов: ') : T('ботов: ')) + botsNow(me, Date.now()) : T('ботов · ') + (on-1);
    const d = snaps.length ? cnt - (snaps[0].cnt[me] || 0) : 0;
    $('#me').innerHTML = '<span class="sw" style="background:' + C[me].colFull + '"></span><span class="mt"><span class="nm">' + flagImg(me, 12) + esc(C[me].n) + (LIVE && playersNow(me) > 1 ? '<span class="monl"> · <i class="dot" style="background:var(--good)"></i>' + playersNow(me) + '</span>' : '') + (dayTxt ? '<span class="sd"> · ' + dayTxt + '</span>' : '') + '</span><span class="ln"><b>' + fmt(cnt) + '</b> ' + plural(cnt, T('клетка'), T('клетки'), T('клеток')) + ' · ' + ord(place) + T(' место') +
      (d ? ' · <span class="' + (d > 0 ? 'up' : 'dn') + '">' + (d > 0 ? '+' : '−') + Math.abs(d) + T(' за ')+Math.max(1,Math.round((Date.now()-snaps[0].t)/1000))+T(' с</span>') : '') + '</span><span class="ln on">' + onTxt + '</span></span>';
    renderMyAv();
    $('#me').setAttribute('aria-label', C[me].n + ': ' + cnt + T(' клеток, ') + ord(place) + T(' место. Показать на карте'));
  }
  // Кто на карте. Людей меньше десяти — пишем «Карта в эфире» без числа; ботов всегда называем ботами
  // и считаем только тех, кто бил за последние 10 минут. Захваты — за последние 24 часа.
  const CROWD_MIN = 10, BOT_FRESH = 6e5;
  const botFights = c => !!(season && botT[c] && timeNow() - botT[c] < BOT_FRESH);
  const botsNow = (c, t) => LIVE && botFights(c) ? Math.max(1, online(c, t)) : online(c, t);
  const peopleNow = () => { let n = 0; for (let c = 1; c <= N; c++) n += realOn[c] || 0; return Math.max(n, me ? 1 : 0); };
  function botsFighting() { let n = 0; if (season && botT.length > N) { const t = Date.now(); for (let c = 1; c <= N; c++) if (botFights(c)) n += botsNow(c, t); } return n; }
  function capsDay() { if (!season) return 0; const h = Math.floor(timeNow() / 36e5); let n = 0; for (let q = Math.max(0, h - 23); q <= h; q++) n += capHr[q] || 0; return n; }
  function crowdTxt() {
    const p = peopleNow(), b = botsFighting(), dot = '<i class="dot" style="background:var(--good)"></i> ', bt = b ? fmt(b) + ' ' + plural(b, T('бот'), T('бота'), T('ботов')) : '';
    if (p < CROWD_MIN) return dot + '<b>' + T('Карта в эфире') + '</b>' + (b ? ' · ' + T('в бою ') + bt : '');
    const pt = fmt(p) + ' ' + plural(p, T('игрок'), T('игрока'), T('игроков'));
    return dot + (b ? '<b>' + T('В бою ') + fmt(p + b) + '</b>: ' + pt + ' + ' + bt : '<b>' + pt + '</b>' + T(' на карте'));
  }
  function totalsTxt(short) {
    const n = capsDay(), p = players.size, a = [];
    if (n >= 50) a.push(T('За сутки захвачено ') + '<b>' + fmt(n) + '</b> ' + plural(n, T('клетка'), T('клетки'), T('клеток')));
    if (p >= CROWD_MIN) a.push(T('Игроков за сезон: ') + '<b>' + fmt(p) + '</b>');
    return (short ? a.slice(0, 1) : a).join('<br>');
  }
  // бонус обещаем только тому, кто его получит: ещё не играл в этом и прошлых сезонах
  const welPromo = () => LIVE && season && seasonActive() && !liveLoading && !me && !players.has(myPid) && welNew(Object.prototype.hasOwnProperty.call(seasonSeed, myPid) ? 1 : null, Date.now());
  let dayTxt = '';
  function renderSeason() {
    if (LIVE) { signTick(); renderSignBar(); }
    dayTxt = '';
    if (LIVE) {
      const mine = me && C[me] ? playersNow(me) : 0, chip = crowdTxt() + (mine > 1 ? T(' · за ') + esc(accName(C[me].n)) + ' <b>' + mine + '</b>' : '');
      const tot = totalsTxt(), sl = $('#stlive'); if (sl) { sl.innerHTML = season ? crowdTxt() + (tot ? '<br>' + tot : '') + (welPromo() ? '<span class="welp">' + T('Новичкам: <b>+100 энергии</b>, потом 4 часа она копится в 4 раза быстрее') + '</span>' : '') : ''; if (season && euOpen()) sl.innerHTML += '<button type="button" class="eust" data-x="eu"><b>' + esc(T('Битва за Европу')) + '</b> ' + esc(new Date(EU_T0).toLocaleDateString(LOC, { day: 'numeric', month: 'long' }) + ' · ' + (euMine() ? T('твоя страна: ') + euName(euMine()) : T('займи страну'))) + '</button>'; sl.hidden = !season; sl.classList.toggle('w', !!season && !!welPromo()); }
      if (!season) { $('#stxt').innerHTML = chip + T(' · сезон не начат'); $('#sbar').style.width = '0'; return; }
      const el = Date.now() - season.start, left = Math.max(0, closedAt - el), day = Math.min(SDAYS, Math.floor(el / 864e5) + 1);
      dayTxt = left > 0 ? T('день ') + day + (EUM ? T(' из 3') : T(' из 7')) : T('сезон окончен');
      const dd = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 36e5), mm = Math.floor(left % 36e5 / 6e4);
      $('#stxt').innerHTML = chip + (EUM ? '<br>' + esc(T('Битва за Европу')) : T('<br>Сезон ') + season.n) + T(' · <b>день ') + day + (EUM ? T(' из 3') + '</b> · ' : T(' из 7</b> · ')) + (left > 0 ? T('осталось ') + (dd ? dd + T(' д ') : '') + hh + T(' ч') + (dd ? '' : ' ' + mm + T(' мин')) : T('окончен')) + (tot && left > 0 ? '<br>' + totalsTxt(true) : '');
      $('#sbar').style.width = Math.min(100, el / SEASON * 100) + '%';
      if (left <= 0 && overFor !== season.n && !liveLoading) tryFinish();
      const nx = nextSeasonAt();
      if (nx) { $('#stxt').innerHTML = chip + (EUM ? '<br>' + esc(T('Битва за Европу окончена')) + ' · <b>' + esc(T('мир через ')) : T('<br>Сезон ') + season.n + T(' окончен · <b>новый через ')) + leftTxt(nx - Date.now()) + '</b>'; dayTxt = (EUM ? T('мир через ') : T('новый через ')) + leftTxt(nx - Date.now()); if (Date.now() >= nx) chainCheck(); }
      return;
    }
    if (!st) { $('#stxt').innerHTML = T('Сезон 1 · <b>выбери страну</b>'); return; }
    const el = Date.now() - st.season.start, left = Math.max(0, SEASON - el), day = Math.min(7, Math.floor(el / 864e5) + 1);
    dayTxt = T('день ') + day + T(' из 7');
    const dd = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 36e5), mm = Math.floor(left % 36e5 / 6e4);
    $('#stxt').innerHTML = T('Сезон ') + st.season.n + T(' · <b>день ') + day + T(' из 7</b> · осталось ') + (dd ? dd + T(' д ') : '') + hh + T(' ч') + (dd ? '' : ' ' + mm + T(' мин'));
    $('#sbar').style.width = Math.min(100, el / SEASON * 100) + '%';
    if (left <= 0 && !st.season.over) endSeason();
  }
  // ---------- ежедневный штурм: плашка с отсчётом за час до начала и во время ----------
  let stormTxt = '', stormWas = false;
  // войну ботов видят все игроки: у каждого режима своя плашка, штамп и сообщение о конце
  const WAR_UI=[
    {b:T('ПОГРАНИЧНЫЕ КОНФЛИКТЫ'),n:T('Пограничные конфликты'),s:T('боты пробуют границы соседей'),e:T('Пограничные конфликты закончились')},
    {b:T('БОЛЬШАЯ ВОЙНА'),n:T('Большая война'),s:T('боты всех стран пошли в атаку'),e:T('Большая война окончена')},
    {b:T('МЯСОРУБКА'),n:T('Мясорубка'),s:T('боты бьют изо всех сил по всей карте'),e:T('Мясорубка окончена')}];
  const warUi=()=>WAR_UI[warOrder?warOrder.lv:1]||WAR_UI[1];
  let warWas=null,warWasUi=WAR_UI[1];
  function warUI(){
    if(!LIVE||!season||liveLoading||lapse)return;
    const on=warOn();
    if(warWas!==null&&on!==warWas&&me){
      if(on){stamp(warUi().n,warUi().s,true);jingle('war-'+warOrder.lv)} // музыку не трогаем: сигнал звучит поверх неё
      else toast(warWasUi.e,false,6000);
    }
    warWas=on;if(on)warWasUi=warUi();renderStorm();
  }
  // плашка войны и штурма всегда стоит под плашкой сезона, какой бы высоты та ни была
  function placeStorm() { const q = $('#season'); if (q && q.offsetHeight) $('#stage').style.setProperty('--sb', (q.offsetTop + q.offsetHeight + 7) + 'px'); }
  if (window.ResizeObserver) new ResizeObserver(placeStorm).observe($('#season'));
  function renderStorm() {
    const el = $('#storm'); if (!el) return;
    const now = Date.now(), on = stormOn(now), at = stormNext(now), live = LIVE ? !!(season && seasonActive()) : !!(st && !st.season.over);
    const mmss = ms => { const x = Math.max(0, Math.ceil(ms / 1000)); const p = v => String(v).padStart(2, '0'); return x >= 3600 ? Math.floor(x / 3600) + ':' + p(Math.floor(x % 3600 / 60)) + ':' + p(x % 60) : Math.floor(x / 60) + ':' + p(x % 60); };
    let txt = '', cls = '';
    if (live && on) { txt = '<b>' + T('⚡ ШТУРМ') + '</b> · ' + T('опыт ×2 · ударов нужно вдвое меньше') + ' · ' + mmss(at + STORM_LEN - now); cls = 'on'; }
    else if (live && LIVE && warOn()) { txt = '<i class="wl" aria-hidden="true"><u></u><u></u><u></u></i><b>' + warUi().b + '</b> · <span class="wm">' + T('ещё ') + '</span>' + mmss(warOrder.until - timeNow()); cls = 'on w' + warOrder.lv; }
    else if (live && at - now <= 36e5) txt = T('⚡ Штурм через ') + mmss(at - now) + T(' · опыт ×2, ударов нужно вдвое меньше');
    if (live && on && !stormWas && me) { toast(T('Штурм начался! 30 минут опыта вдвое больше, а на вражеские клетки нужно вдвое меньше ударов.'), false, 6000); jingle('storm'); }
    stormWas = live && on;
    if (txt === stormTxt) return;
    stormTxt = txt; el.innerHTML = txt; el.className = cls; el.hidden = !txt;
    $('#stage').classList.toggle('stormy', !!txt);
  }
  // лента событий: кто растёт быстрее всех и кто атакует тебя
  const snaps = []; let lostRecent = [];
  // места больших потерь за 10 минут — пульсируют красным, видит только игрок этой страны
  let lossLog = [], hot = [];
  const HOT_WIN = 600000, HOT_MIN = 5, HOT_B = 8;
  function hotTick() {
    const now = Date.now(); lossLog = lossLog.filter(x => now - x[0] < HOT_WIN); if (lossLog.length > 20000) lossLog = lossLog.slice(-20000);
    hot=[];if(!layers.threat)return;
    const bins = new Map();
    for (const [, i] of lossLog) {
      if (own[i] === me) continue; // отбил — уже не горит
      const c = i % COLS, r = (i - c) / COLS, key = ((r / HOT_B) | 0) * 100000 + ((c / HOT_B) | 0);
      let b = bins.get(key); if (!b) bins.set(key, b = { s: new Set(), c0: 1e9, r0: 1e9, c1: -1, r1: -1 });
      if (b.s.has(i)) continue; b.s.add(i);
      b.c0 = Math.min(b.c0, c); b.c1 = Math.max(b.c1, c); b.r0 = Math.min(b.r0, r); b.r1 = Math.max(b.r1, r);
    }
    for (const b of bins.values()) if (b.s.size >= HOT_MIN) hot.push({ x: b.c0 * S, y: b.r0 * S, w: (b.c1 - b.c0 + 1) * S, h: (b.r1 - b.r0 + 1) * S });
    if (hot.length) req();
  }
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function drawHot(g, kk, t) {
    if (!hot.length) return;
    const a = calmMotion ? 0.7 : 0.5 + 0.5 * Math.sin(t / 260), pad = Math.max(S, 6 / k());
    for (const h of hot) {
      const x = h.x - pad, y = h.y - pad, w = h.w + 2 * pad, hh = h.h + 2 * pad;
      if (x + w < view.x || x > view.x + view.w || y + hh < view.y || y > view.y + vh()) continue;
      g.fillStyle = 'rgba(255,77,64,' + (0.1 + 0.18 * a).toFixed(3) + ')'; g.fillRect(x, y, w, hh);
      g.lineWidth = (1.5 + 1.5 * a) / kk; g.strokeStyle = 'rgba(255,90,77,' + (0.55 + 0.4 * a).toFixed(3) + ')'; g.strokeRect(x, y, w, hh);
    }
  }
  function snap() { const cnt = new Int32Array(N + 1); for (let c = 1; c <= N; c++) cnt[c] = cellsOf[c].length; snaps.push({ t: Date.now(), cnt }); while (snaps.length > 30) snaps.shift(); }
  function feedTick() {
    if (lapse) return;
    hotTick();
    const now = Date.now(); lostRecent = lostRecent.filter(x => now - x[0] < 30000);
    let msg = '';
    if (me && lostRecent.length >= 2) {
      const by = {}; for (const [, v] of lostRecent) by[v] = (by[v] || 0) + 1;
      const top = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
      msg = T('Атака! ') + C[top].n + ': −' + by[top] + ' ' + plural(by[top], T('клетка'), T('клетки'), T('клеток')) + T(' за 30 с — отбивай!');
    } else if (wLast && now - wLast.at < 10000) {
      msg = WICON[wLast.e.k] + ' ' + wText(wLast.e);
    } else if (snaps.length > 6) {
      const a = snaps[snaps.length - 7].cnt, b = snaps[snaps.length - 1].cnt; let best = 0, bd = 0;
      for (let c = 1; c <= N; c++) { const d = b[c] - a[c]; if (d > bd) { bd = d; best = c; } }
      if (best) msg = C[best].n + T(' растёт быстрее всех: +') + bd + T(' за минуту');
    }
    $('#feed').textContent = msg;
  }
  // ---------- сводка «пока тебя не было» ----------
  // сравнивает карту на момент ухода (b) с нынешней: сколько клеток у твоей страны, кто больше всех отнял, что со столицей
  const AWAY_MIN = 5 * 6e4;
  let awayT = 0, awayChecked = false;
  function durTxt(ms) {
    const m = Math.round(ms / 6e4), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
    return d ? d + T(' д ') + h + T(' ч') : h ? h + T(' ч') + (mm ? ' ' + mm + T(' мин') : '') : Math.max(1, mm) + T(' мин');
  }
  function showAway(b, ms) {
    if (!me || !b) return;
    const cntB = new Int32Array(N + 1), by = new Map(); let lostN = 0, gain = 0;
    for (let i = 0; i < own.length; i++) {
      const x = b[i], y = own[i]; if (land(x)) cntB[x]++;
      if (x === y) continue;
      if (x === me && land(y)) { lostN++; by.set(y, (by.get(y) || 0) + 1); } else if (y === me) gain++;
    }
    const n0 = cntB[me], n1 = cellsOf[me].length, place = (arr, v) => { let q = 1; for (let c = 1; c <= N; c++) if (arr(c) > v) q++; return q; };
    const p0 = place(c => cntB[c], n0), p1 = place(c => cellsOf[c].length, n1), d = n1 - n0;
    const top = [...by.entries()].sort((a, c) => c[1] - a[1]).slice(0, 3), cap = capOf[me];
    const head = T('<div class="awh"><b>Пока тебя не было</b><span class="mute">· ') + durTxt(ms) + T('</span><button type="button" data-x="awayx" aria-label="Закрыть сводку">×</button></div>');
    let h = '';
    if (!lostN && !gain) h += T('<p>Границы ') + esc(C[me].n) + T(' не изменились: ') + fmt(n1) + ' ' + plural(n1, T('клетка'), T('клетки'), T('клеток')) + ', ' + ord(p1) + T(' место.</p>');
    else {
      h += '<p><b>' + esc(C[me].n) + '</b>: ' + fmt(n0) + ' → ' + fmt(n1) + ' ' + plural(n1, T('клетка'), T('клетки'), T('клеток')) + (d ? ' <span class="' + (d > 0 ? 'ok' : '') + '" style="' + (d < 0 ? 'color:var(--foe);font-weight:700' : '') + '">(' + (d > 0 ? '+' : '−') + fmt(Math.abs(d)) + ')</span>' : '') + (p0 !== p1 ? T(' · место ') + p0 + ' → ' + p1 : '') + '</p>';
      if (top.length) h += T('<p>Больше всех отняли: ') + top.map(([c, n]) => '<span class="chip" style="background:' + C[c].col + '"></span>' + esc(C[c].n) + ' ' + fmt(n)).join(', ') + '</p>';
      if (gain) h += '<p>' + (LIVE ? T('Твоя команда и боты взяли и вернули') : T('Твоя команда взяла и вернула')) + ': +' + fmt(gain) + '</p>';
    }
    if (cap) h += '<p>' + (capFall[me] ? T('<span style="color:var(--foe);font-weight:700">Столица ') + esc(cap.n) + T(' пала</span> — её держит ') + esc(C[capFall[me]].n) + T('. Отбей город и половину зоны.') : T('Столица ') + esc(cap.n) + T(' держится') + (cap.foe ? T(', но в её зоне враг: ') + cap.foe + T(' из ') + cap.zone.length : '') + '.') + '</p>';
    if (LIVE && dir2()) {
      const p = players.get(myPid), o = dirC.get(me), L = o && o.rev ? Object.keys(o.rev).map(Number).filter(v => o.rev[v].due && cellsOf[v].length && !capFall[v]).sort((x, y) => o.rev[x].due - o.rev[y].due).slice(0, 3) : [];
      if (L.length) h += '<p>' + T('Готовят месть: ') + L.map(v => flagImg(v, 11) + esc(C[v].n)).join(', ') + '</p>';
      if (p && p.lh && Date.now() - p.lh >= REV_GAP) h += '<p class="revl"><b>' + T('Реванш: 10 минут двойного опыта') + '</b><br>' + T('Время пойдёт с первого удара.') + '</p>';
    }
    if(lostN){let j=b.findIndex((v,i)=>v===me&&own[i]!==me&&capZone.has(i));if(j<0)j=b.findIndex((v,i)=>v===me&&own[i]!==me);
      h+='<button type="button" class="btn" data-jump="'+j+T('">Показать потерю</button>')}
    h += T('<button type="button" class="btn" data-x="awaygo">Показать мою страну</button>');
    if (reportDue() && showReport(T('<p class="awsub"><b>Пока тебя не было</b> · ') + durTxt(ms) + '</p>' + h)) return;
    const el = $('#away'); el.innerHTML = head + h; el.hidden = false;
    clearTimeout(awayT); awayT = setTimeout(() => { el.hidden = true; }, 45000);
  }
  // общая карта: состояние на момент ухода собираем из журнала — у клетки побеждает последняя закраска до этого времени
  function ownAtLive(Tv){const a=orig.slice();for(let i=0;i<recN&&recT[i]<=Tv;i++)a[recE[i]>>>8]=recE[i]&255;return a}
  function awayLive() {
    if (!LIVE || !me || !st || !season || liveLoading) return;
    if (recMiss) { recWait.push(awayLive); recNeed(); return; }
    const a = st.away, now = Date.now(); awayChecked = true;
    if (a && a.n === season.n && now - a.t >= AWAY_MIN && a.t > season.start) showAway(ownAtLive(a.t - season.start), now - a.t);
    st.away = { t: now, n: season.n };
  }
  function markSeen() { if (LIVE && awayChecked && st && season && me && !document.hidden && !liveLoading) st.away = { t: Date.now(), n: season.n }; }
  // ---------- сезон, сохранение ----------
  function newState(id) {
    return { v: 2, me: id, season: { start: Date.now(), n: (st && st.season ? st.season.n + 1 : 1) }, energy: { n: BASE_MAX, t: Date.now() },
      stats: { hits:0,byCountry:{},painted: 0, captured: 0, retaken: 0, bombs: 0 }, streak: { days: 1, last: today() }, invites: 0, bombs: 1, bombDay: today(), seen: 0, marks: [], base: null };
  }
  function streakTick() {
    const t = today(); if (st.streak.last === t) return;
    const ys=dayUTC(Date.now()-KDAY);
    tickEnergy();st.streak.days = st.streak.last === ys ? st.streak.days + 1 : 1; st.streak.last = t;
    if (st.streak.days >= 5 && st.bombDay !== t) { st.bombs=Math.min(10,st.bombs+1); st.bombDay = t; }
  }
  let saveT = 0;
  function saveSoon() { clearTimeout(saveT); saveT = setTimeout(save, 800); }
  function save() {
    if (!W) return;
    if(LIVE){saveLive();return}
    if(!st||!me)return;
    saveOut();st.injury=[...dmgSet].filter(i=>dmgOf(i)).map(i=>[i,dmg[i],dmgT[i],dmgBy[i]]);
    st.capTimers=[...capitSince];st.captures=[...capTaker];
    try {
      const hold = []; for (let i = 0; i < own.length; i++) if (land(own[i]) && own[i] !== core[i]) hold.push(i, Math.max(0, Math.round(since[i])));
      const o = Object.assign({}, st || {}, { own: rle(own),  hold: b64(new Uint8Array(new Uint32Array(hold).buffer)), saved: Date.now(), log: b64(new Uint8Array(log.buffer, 0, logN * 4)), paintsBy });
      localStorage.setItem(KEY, JSON.stringify(o));
    }catch{if(!saveFailed){saveFailed=true;toast(T('Устройство не сохранило игру. Проверь свободное место и доступ к хранилищу.'),true,7000,true)}}
  }
  function restore() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    if (!o || o.v!==2 || !o.season || !o.me || !o.own) return null;
    try {
      own = unrle(o.own, COLS * ROWS);
      if(own.some((v,i)=>land(orig[i])?!C[v]:v!==orig[i]))throw Error('map');
      if (o.log) { const u = unb64(o.log); log = new Uint32Array(Math.max(1024, u.length / 4 * 2)); log.set(new Uint32Array(u.buffer, 0, u.length / 4)); logN = u.length / 4; }
      paintsBy = o.paintsBy || [];
      resetCore();
      const now0 = o.season && o.season.start ? Date.now() - o.season.start : 0;
      for (let i = 0; i < own.length; i++) if (land(own[i]) && own[i] !== core[i]) since[i] = now0;
      if (o.hold) { const u = unb64(o.hold), h = new Uint32Array(u.buffer, 0, u.length >> 2); for (let q = 0; q + 1 < h.length; q += 2) since[h[q]] = h[q + 1]; }
    } catch (e) { own = orig.slice(); resetCore(); logN = 0; return null; }
    const s = o.me ? o : null;
    if (s) { delete s.own; delete s.log; delete s.paintsBy; delete s.core; delete s.hold; }
    return { s, saved: o.saved || Date.now() };
  }
  function endSeason() {
    st.season.over = true; save();
    clearTarget();if(lapse)closeLapse();tacticalStatus();
    const rk = ranking().slice(0, 10), place = ranking().indexOf(me) + 1;
    $('#overc').innerHTML = T('<h2 id="oh" class="stamp"><b>Сезон ') + st.season.n + T(' окончен</b></h2>') + awardsHtml(awardData()) +
      '<p>' + esc(C[me].n) + ': ' + ord(place) + T(' место. Ты закрасил ') + fmt(st.stats.painted) + ' ' + plural(st.stats.painted, T('клетку'), T('клетки'), T('клеток')) + '.</p><div class="sbody" style="padding:0;overflow:auto">' + rankTable(rk) + '</div>' +
      T('<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" class="btn gold" data-x="lapse">Смотреть таймлапс</button><button type="button" class="btn" data-x="newseason">Новый сезон</button></div>');
    $('#over').hidden = false;
  }
  function newSeason() {
    const keep = st;
    own = orig.slice(); resetCore(); indexCells(); cuts.clear(); cutChk.clear(); for (let i = 0; i < own.length; i++) pix(gimg, i, own[i]);
    logN = 0; paintsBy = []; snaps.length = 0;
    resetUI();st=null;me=0;
    st = newState(keep.home||keep.me); st.season.n = keep.season.n + 1; me = C.findIndex(c => c && c.id === keep.home||keep.me);
    st.streak=keep.streak;st.bombDay=keep.bombDay;streakTick();showHUD();capTick(true);focusTick(true);
    gridDirty = cellsDirty = myDirty = true; computeLabels(); save(); $('#over').hidden = true; renderAll();
    centerOn(me);
  }
  // ---------- выбор страны ----------
  // Список слева (на телефоне — снизу), карта рядом: страну можно выбрать в списке или нажать на карте.
  // Сначала просмотр — карта подлетает к стране, видны соседи, столица и игроки — и только потом «Играть за …».
  let pv = 0, pvPath = null, pvFor = -1, nbr = [], invSel = '';
  // ссылка-приглашение ?by=<игрок>: запоминаем, чтобы пережить вход через Google/Discord с перезагрузкой
  const URL_BY = (() => { let b = ''; try { b = new URLSearchParams(location.search).get('by') || ''; if (/^[A-Za-z0-9_-]{4,64}$/.test(b)) localStorage.setItem('pixwar-by', b); else b = localStorage.getItem('pixwar-by') || ''; } catch (e) { /* */ } return /^[A-Za-z0-9_-]{4,64}$/.test(b) ? b : ''; })();
  // Счётчик посещений: только «+1 за день» в общей базе, без имени. В браузере для статистики ничего не хранится,
  // поэтому считаются загрузки страницы, а не люди: каждое событие один раз, пока страница открыта.
  const tracked = new Set();
  function track(k) { const q = k + today(); if (tracked.has(q)) return; tracked.add(q); try { const A = window.PIXWAR_AUTH; if (A && A.stat) A.stat(k); } catch (e) { /* */ } }
  // отметки прежних версий стираем
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('pixwar-f-')) localStorage.removeItem(k); } catch (e) { /* */ }
  function buildNbr() {
    nbr = []; for (let c = 0; c <= N; c++) nbr.push(new Set());
    for (let i = 0; i < orig.length; i++) {
      const v = orig[i]; if (!land(v)) continue;
      const c = i % COLS, r = (i - c) / COLS, R = c < COLS - 1 ? i + 1 : i - COLS + 1, D = r < ROWS - 1 ? i + COLS : -1;
      for (const j of [R, D]) { if (j < 0) continue; const w2 = orig[j]; if (land(w2) && w2 !== v) { nbr[v].add(w2); nbr[w2].add(v); } }
    }
  }
  // насколько трудный старт: сколько соседей и сколько из них намного (втрое и больше) крупнее страны
  function startLevel(c) {
    const nb = [...(nbr[c] || [])], me0 = Math.max(1, start0[c]);
    const sea = coastN[c] > 0 ? T(' Есть выход к морю: боты страны на 10% сильнее.') : T(' Выхода к морю нет — пробейся к нему, и боты станут на 10% сильнее.');
    if (!nb.length) return { k: 'i', t: T('остров'), why: T('Соседей по суше нет: напасть сюда можно только по морским путям.') + sea };
    const big = nb.filter(n => start0[n] >= me0 * 3).sort((a, b2) => start0[b2] - start0[a]);
    const ns = nb.length + ' ' + plural(nb.length, T('сосед'), T('соседа'), T('соседей'));
    const why = big.length ? ns + T(', из них намного крупнее тебя: ') + big.slice(0, 4).map(n => C[n].n).join(', ') + (big.length > 4 ? T(' и ещё ') + (big.length - 4) : '') + '.' : ns + T(', и никто из них не крупнее тебя втрое.');
    if (nb.length <= 2 && !big.length) return { k: 'e', t: T('лёгкий старт'), why: why + sea };
    if (big.length >= 2 || (nb.length >= 6 && big.length)) return { k: 'h', t: T('трудный старт'), why: why + sea };
    return { k: 'm', t: T('средний старт'), why: why + sea };
  }
  // «Играть за Армению»: винительный падеж для названий стран
  const ACC_X = { 'Папуа — Новая Гвинея': 'Папуа — Новую Гвинею', 'Гвинея-Бисау': 'Гвинею-Бисау' };
  function accName(n) {
    if (LANG === 'en') return n;
    if (ACC_X[n]) return ACC_X[n];
    return n.split(' ').map(w => {
      const parts = w.split('-'), last = parts.pop(); let x = last;
      if (/^[А-ЯЁ]/.test(last) || /ая$/.test(last)) {
        if (/ая$/.test(last)) x = last.slice(0, -2) + 'ую';
        else if (/[уо]а$/.test(last)) x = last;
        else if (/я$/.test(last)) x = last.slice(0, -1) + 'ю';
        else if (/а$/.test(last)) x = last.slice(0, -1) + 'у';
      }
      return parts.concat(x).join('-');
    }).join(' ');
  }
  const sizePlace = c => { let n = 1; const v = cellsOf[c].length; for (let x = 1; x <= N; x++) if (cellsOf[x].length > v) n++; return n; };
  function pickRow(c, t) {
    const L = startLevel(c), n = cellsOf[c].length, tm = LIVE ? teamOf(c) : 0;
    const sg = LIVE && signOpen() ? signCounts()[c] : 0;
    const right = LIVE && signOpen() ? (sg ? '<span class="pp">' + esc(T('записались ') + fmt(sg)) + '</span>' : '') : LIVE ? (tm ? '<span class="pp">' + (playersNow(c) ? playersNow(c) + T(' сейчас') : T('в команде ') + tm) + '</span>' : '') : '<span class="pp">' + online(c, t) + ' '+plural(online(c,t),T('бот'),T('бота'),T('ботов'))+'</span>';
    const ou = outOf(c), nw = LIVE && !EUM ? nrvNew(c) : 0, eh = EUM && LIVE && season ? euHolder(c, Date.now(), uid) : null;
    if (EUM && LIVE) return '<li><button type="button" data-pv="' + c + '"><span class="chip" style="background:' + C[c].col + '"></span><span class="pn"><b>' + flagImg(c, 11) + esc(C[c].n) + '</b><span class="pm">' + esc(cellsN(n)) + ' · <span class="lv ' + (eh || ou && ou.out ? 'h' : 'e') + '">' + (ou && ou.out ? T('выбыла ') + untilTxt(ou.until) : eh ? esc(T('занята')) : esc(T('свободна'))) + '</span></span></span>' + (eh ? '<span class="pp">' + esc(publicName(eh.u)) + '</span>' : '') + '</button></li>';
    return '<li><button type="button" data-pv="' + c + '"><span class="chip" style="background:' + C[c].col + '"></span><span class="pn"><b>' + flagImg(c, 11) + esc(C[c].n) + '</b><span class="pm">' + fmt(n) + ' ' + plural(n, T('клетка'), T('клетки'), T('клеток')) + ' · <span class="lv ' + (nw ? 'e' : ou && ou.out ? 'h' : L.k) + '">' + (nw ? esc(T('пала, её можно вернуть')) : ou && ou.out ? T('выбыла ') + untilTxt(ou.until) : L.t) + '</span>' + (smallMul(c) > 1 ? ' <span class="lv i" title="' + esc(T('Маленькая страна: на её родные клетки нужно больше ударов')) + '">' + esc(T('прочность ×')) + smallMul(c) + '</span>' : '') + '</span></span>' + right + '</button></li>';
  }
  // ---------- первые 30 секунд: своя страна сверху списка ----------
  // по часовому поясу (где человек сейчас) и по языку браузера (откуда он родом); до двух вариантов
  const GEO = {"tz":{"Asia/Dubai":"ARE","Asia/Kabul":"AFG","Europe/Tirane":"ALB","Asia/Yerevan":"ARM","Africa/Luanda":"AGO","America/Argentina/Buenos_Aires":"ARG","America/Argentina/Cordoba":"ARG","America/Argentina/Salta":"ARG","America/Argentina/Jujuy":"ARG","America/Argentina/Tucuman":"ARG","America/Argentina/Catamarca":"ARG","America/Argentina/La_Rioja":"ARG","America/Argentina/San_Juan":"ARG","America/Argentina/Mendoza":"ARG","America/Argentina/San_Luis":"ARG","America/Argentina/Rio_Gallegos":"ARG","America/Argentina/Ushuaia":"ARG","Europe/Vienna":"AUT","Australia/Lord_Howe":"AUS","Antarctica/Macquarie":"AUS","Australia/Hobart":"AUS","Australia/Melbourne":"AUS","Australia/Sydney":"AUS","Australia/Broken_Hill":"AUS","Australia/Brisbane":"AUS","Australia/Lindeman":"AUS","Australia/Adelaide":"AUS","Australia/Darwin":"AUS","Australia/Perth":"AUS","Australia/Eucla":"AUS","Asia/Baku":"AZE","Europe/Sarajevo":"BIH","Asia/Dhaka":"BGD","Europe/Brussels":"BEL","Africa/Ouagadougou":"BFA","Europe/Sofia":"BGR","Africa/Bujumbura":"BDI","Africa/Porto-Novo":"BEN","Asia/Brunei":"BRN","America/La_Paz":"BOL","America/Noronha":"BRA","America/Belem":"BRA","America/Fortaleza":"BRA","America/Recife":"BRA","America/Araguaina":"BRA","America/Maceio":"BRA","America/Bahia":"BRA","America/Sao_Paulo":"BRA","America/Campo_Grande":"BRA","America/Cuiaba":"BRA","America/Santarem":"BRA","America/Porto_Velho":"BRA","America/Boa_Vista":"BRA","America/Manaus":"BRA","America/Eirunepe":"BRA","America/Rio_Branco":"BRA","America/Nassau":"BHS","Asia/Thimphu":"BTN","Africa/Gaborone":"BWA","Europe/Minsk":"BLR","America/Belize":"BLZ","America/St_Johns":"CAN","America/Halifax":"CAN","America/Glace_Bay":"CAN","America/Moncton":"CAN","America/Goose_Bay":"CAN","America/Blanc-Sablon":"CAN","America/Toronto":"CAN","America/Iqaluit":"CAN","America/Atikokan":"CAN","America/Winnipeg":"CAN","America/Resolute":"CAN","America/Rankin_Inlet":"CAN","America/Regina":"CAN","America/Swift_Current":"CAN","America/Edmonton":"CAN","America/Cambridge_Bay":"CAN","America/Inuvik":"CAN","America/Vancouver":"CAN","America/Creston":"CAN","America/Dawson_Creek":"CAN","America/Fort_Nelson":"CAN","America/Whitehorse":"CAN","America/Dawson":"CAN","Africa/Kinshasa":"COD","Africa/Lubumbashi":"COD","Africa/Bangui":"CAF","Africa/Brazzaville":"COG","Europe/Zurich":"CHE","Africa/Abidjan":"CIV","America/Santiago":"CHL","America/Coyhaique":"CHL","America/Punta_Arenas":"CHL","Pacific/Easter":"CHL","Africa/Douala":"CMR","Asia/Shanghai":"CHN","Asia/Urumqi":"CHN","America/Bogota":"COL","America/Costa_Rica":"CRI","America/Havana":"CUB","Asia/Nicosia":"CYP","Asia/Famagusta":"CYP","Europe/Prague":"CZE","Europe/Berlin":"DEU","Europe/Busingen":"DEU","Africa/Djibouti":"DJI","Europe/Copenhagen":"DNK","America/Santo_Domingo":"DOM","Africa/Algiers":"DZA","America/Guayaquil":"ECU","Pacific/Galapagos":"ECU","Europe/Tallinn":"EST","Africa/Cairo":"EGY","Africa/El_Aaiun":"ESH","Africa/Asmara":"ERI","Europe/Madrid":"ESP","Africa/Ceuta":"ESP","Atlantic/Canary":"ESP","Africa/Addis_Ababa":"ETH","Europe/Helsinki":"FIN","Pacific/Fiji":"FJI","Europe/Paris":"FRA","Africa/Libreville":"GAB","Europe/London":"GBR","Asia/Tbilisi":"GEO","Africa/Accra":"GHA","Africa/Banjul":"GMB","Africa/Conakry":"GIN","Africa/Malabo":"GNQ","Europe/Athens":"GRC","America/Guatemala":"GTM","Africa/Bissau":"GNB","America/Guyana":"GUY","America/Tegucigalpa":"HND","Europe/Zagreb":"HRV","America/Port-au-Prince":"HTI","Europe/Budapest":"HUN","Asia/Jakarta":"IDN","Asia/Pontianak":"IDN","Asia/Makassar":"IDN","Asia/Jayapura":"IDN","Europe/Dublin":"IRL","Asia/Jerusalem":"ISR","Asia/Kolkata":"IND","Asia/Baghdad":"IRQ","Asia/Tehran":"IRN","Atlantic/Reykjavik":"ISL","Europe/Rome":"ITA","America/Jamaica":"JAM","Asia/Amman":"JOR","Asia/Tokyo":"JPN","Africa/Nairobi":"KEN","Asia/Bishkek":"KGZ","Asia/Phnom_Penh":"KHM","Asia/Pyongyang":"PRK","Asia/Seoul":"KOR","Asia/Kuwait":"KWT","Asia/Almaty":"KAZ","Asia/Qyzylorda":"KAZ","Asia/Qostanay":"KAZ","Asia/Aqtobe":"KAZ","Asia/Aqtau":"KAZ","Asia/Atyrau":"KAZ","Asia/Oral":"KAZ","Asia/Vientiane":"LAO","Asia/Beirut":"LBN","Asia/Colombo":"LKA","Africa/Monrovia":"LBR","Africa/Maseru":"LSO","Europe/Vilnius":"LTU","Europe/Luxembourg":"LUX","Europe/Riga":"LVA","Africa/Tripoli":"LBY","Africa/Casablanca":"MAR","Europe/Chisinau":"MDA","Europe/Podgorica":"MNE","Indian/Antananarivo":"MDG","Europe/Skopje":"MKD","Africa/Bamako":"MLI","Asia/Yangon":"MMR","Asia/Ulaanbaatar":"MNG","Asia/Hovd":"MNG","Africa/Nouakchott":"MRT","Africa/Blantyre":"MWI","America/Mexico_City":"MEX","America/Cancun":"MEX","America/Merida":"MEX","America/Monterrey":"MEX","America/Matamoros":"MEX","America/Chihuahua":"MEX","America/Ciudad_Juarez":"MEX","America/Ojinaga":"MEX","America/Mazatlan":"MEX","America/Bahia_Banderas":"MEX","America/Hermosillo":"MEX","America/Tijuana":"MEX","Asia/Kuala_Lumpur":"MYS","Asia/Kuching":"MYS","Africa/Maputo":"MOZ","Africa/Windhoek":"NAM","Africa/Niamey":"NER","Africa/Lagos":"NGA","America/Managua":"NIC","Europe/Amsterdam":"NLD","Europe/Oslo":"NOR","Asia/Kathmandu":"NPL","Pacific/Auckland":"NZL","Pacific/Chatham":"NZL","Asia/Muscat":"OMN","America/Panama":"PAN","America/Lima":"PER","Pacific/Port_Moresby":"PNG","Pacific/Bougainville":"PNG","Asia/Manila":"PHL","Asia/Karachi":"PAK","Europe/Warsaw":"POL","Asia/Gaza":"PSE","Asia/Hebron":"PSE","Europe/Lisbon":"PRT","Atlantic/Madeira":"PRT","Atlantic/Azores":"PRT","America/Asuncion":"PRY","Asia/Qatar":"QAT","Europe/Bucharest":"ROU","Europe/Belgrade":"SRB","Europe/Kaliningrad":"RUS","Europe/Moscow":"RUS","Europe/Simferopol":"UKR","Europe/Kirov":"RUS","Europe/Volgograd":"RUS","Europe/Astrakhan":"RUS","Europe/Saratov":"RUS","Europe/Ulyanovsk":"RUS","Europe/Samara":"RUS","Asia/Yekaterinburg":"RUS","Asia/Omsk":"RUS","Asia/Novosibirsk":"RUS","Asia/Barnaul":"RUS","Asia/Tomsk":"RUS","Asia/Novokuznetsk":"RUS","Asia/Krasnoyarsk":"RUS","Asia/Irkutsk":"RUS","Asia/Chita":"RUS","Asia/Yakutsk":"RUS","Asia/Khandyga":"RUS","Asia/Vladivostok":"RUS","Asia/Ust-Nera":"RUS","Asia/Magadan":"RUS","Asia/Sakhalin":"RUS","Asia/Srednekolymsk":"RUS","Asia/Kamchatka":"RUS","Asia/Anadyr":"RUS","Africa/Kigali":"RWA","Asia/Riyadh":"SAU","Pacific/Guadalcanal":"SLB","Africa/Khartoum":"SDN","Europe/Stockholm":"SWE","Europe/Ljubljana":"SVN","Europe/Bratislava":"SVK","Africa/Freetown":"SLE","Africa/Dakar":"SEN","Africa/Mogadishu":"SOM","America/Paramaribo":"SUR","Africa/Juba":"SSD","America/El_Salvador":"SLV","Asia/Damascus":"SYR","Africa/Mbabane":"SWZ","Africa/Ndjamena":"TCD","Africa/Lome":"TGO","Asia/Bangkok":"THA","Asia/Dushanbe":"TJK","Asia/Dili":"TLS","Asia/Ashgabat":"TKM","Africa/Tunis":"TUN","Europe/Istanbul":"TUR","America/Port_of_Spain":"TTO","Asia/Taipei":"TWN","Africa/Dar_es_Salaam":"TZA","Europe/Kyiv":"UKR","Africa/Kampala":"UGA","America/New_York":"USA","America/Detroit":"USA","America/Kentucky/Louisville":"USA","America/Kentucky/Monticello":"USA","America/Indiana/Indianapolis":"USA","America/Indiana/Vincennes":"USA","America/Indiana/Winamac":"USA","America/Indiana/Marengo":"USA","America/Indiana/Petersburg":"USA","America/Indiana/Vevay":"USA","America/Chicago":"USA","America/Indiana/Tell_City":"USA","America/Indiana/Knox":"USA","America/Menominee":"USA","America/North_Dakota/Center":"USA","America/North_Dakota/New_Salem":"USA","America/North_Dakota/Beulah":"USA","America/Denver":"USA","America/Boise":"USA","America/Phoenix":"USA","America/Los_Angeles":"USA","America/Anchorage":"USA","America/Juneau":"USA","America/Sitka":"USA","America/Metlakatla":"USA","America/Yakutat":"USA","America/Nome":"USA","America/Adak":"USA","Pacific/Honolulu":"USA","America/Montevideo":"URY","Asia/Samarkand":"UZB","Asia/Tashkent":"UZB","America/Caracas":"VEN","Asia/Ho_Chi_Minh":"VNM","Pacific/Efate":"VUT","Asia/Aden":"YEM","Africa/Johannesburg":"ZAF","Africa/Lusaka":"ZMB","Africa/Harare":"ZWE","Europe/Kiev":"UKR","Asia/Calcutta":"IND","Asia/Saigon":"VNM","Asia/Katmandu":"NPL","Asia/Rangoon":"MMR","America/Buenos_Aires":"ARG","Asia/Istanbul":"TUR","Europe/Nicosia":"CYP","Asia/Ashkhabad":"TKM"},"a2":{"AF":"AFG","AO":"AGO","AL":"ALB","AE":"ARE","AR":"ARG","AM":"ARM","AU":"AUS","AT":"AUT","AZ":"AZE","BI":"BDI","BE":"BEL","BJ":"BEN","BF":"BFA","BD":"BGD","BG":"BGR","BS":"BHS","BA":"BIH","BY":"BLR","BZ":"BLZ","BO":"BOL","BR":"BRA","BN":"BRN","BT":"BTN","BW":"BWA","CF":"CAF","CA":"CAN","CH":"CHE","CL":"CHL","CN":"CHN","CI":"CIV","CM":"CMR","CD":"COD","CG":"COG","CO":"COL","CR":"CRI","CU":"CUB","CY":"CYP","CZ":"CZE","DE":"DEU","DJ":"DJI","DK":"DNK","DO":"DOM","DZ":"DZA","EC":"ECU","EG":"EGY","ER":"ERI","EH":"ESH","ES":"ESP","EE":"EST","ET":"ETH","FI":"FIN","FJ":"FJI","FR":"FRA","GA":"GAB","GB":"GBR","GE":"GEO","GH":"GHA","GN":"GIN","GM":"GMB","GW":"GNB","GQ":"GNQ","GR":"GRC","GT":"GTM","GY":"GUY","HN":"HND","HR":"HRV","HT":"HTI","HU":"HUN","ID":"IDN","IN":"IND","IE":"IRL","IR":"IRN","IQ":"IRQ","IS":"ISL","IL":"ISR","IT":"ITA","JM":"JAM","JO":"JOR","JP":"JPN","KZ":"KAZ","KE":"KEN","KG":"KGZ","KH":"KHM","KR":"KOR","KW":"KWT","LA":"LAO","LB":"LBN","LR":"LBR","LY":"LBY","LK":"LKA","LS":"LSO","LT":"LTU","LU":"LUX","LV":"LVA","MA":"MAR","MD":"MDA","MG":"MDG","MX":"MEX","MK":"MKD","ML":"MLI","MM":"MMR","ME":"MNE","MN":"MNG","MZ":"MOZ","MR":"MRT","MW":"MWI","MY":"MYS","NA":"NAM","NE":"NER","NG":"NGA","NI":"NIC","NL":"NLD","NO":"NOR","NP":"NPL","NZ":"NZL","OM":"OMN","PK":"PAK","PA":"PAN","PE":"PER","PH":"PHL","PG":"PNG","PL":"POL","KP":"PRK","PT":"PRT","PY":"PRY","PS":"PSE","QA":"QAT","RO":"ROU","RU":"RUS","RW":"RWA","SA":"SAU","SD":"SDN","SN":"SEN","SB":"SLB","SL":"SLE","SV":"SLV","SO":"SOM","RS":"SRB","SS":"SSD","SR":"SUR","SK":"SVK","SI":"SVN","SE":"SWE","SZ":"SWZ","SY":"SYR","TD":"TCD","TG":"TGO","TH":"THA","TJ":"TJK","TM":"TKM","TL":"TLS","TT":"TTO","TN":"TUN","TR":"TUR","TW":"TWN","TZ":"TZA","UG":"UGA","UA":"UKR","UY":"URY","US":"USA","UZ":"UZB","VE":"VEN","VN":"VNM","VU":"VUT","YE":"YEM","ZA":"ZAF","ZM":"ZMB","ZW":"ZWE"}}, LANGC = {"ru":"RUS","uk":"UKR","be":"BLR","kk":"KAZ","hy":"ARM","ka":"GEO","az":"AZE","uz":"UZB","ky":"KGZ","tg":"TJK","tk":"TKM","ro":"ROU","fi":"FIN","sv":"SWE","nb":"NOR","no":"NOR","da":"DNK","et":"EST","lv":"LVA","lt":"LTU","pl":"POL","cs":"CZE","sk":"SVK","hu":"HUN","bg":"BGR","sr":"SRB","hr":"HRV","sl":"SVN","mk":"MKD","sq":"ALB","el":"GRC","tr":"TUR","de":"DEU","fr":"FRA","it":"ITA","es":"ESP","pt":"PRT","nl":"NLD","ja":"JPN","ko":"KOR","zh":"CHN","vi":"VNM","th":"THA","id":"IDN","ms":"MYS","hi":"IND","he":"ISR","fa":"IRN","ar":"SAU","mn":"MNG","is":"ISL","ga":"IRL","en":"USA"};
  function guessCountries() {
    const out = [], add = a3 => { const c = a3 ? C.findIndex(x => x && x.id === a3) : -1; if (c > 0 && !out.includes(c)) out.push(c); };
    const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']).slice(0, 3);
    for (const l of langs) { const [lang, reg] = String(l).split('-'), r = (reg || '').toUpperCase(); if (lang !== 'en' || r) add(r && GEO.a2[r] ? GEO.a2[r] : LANGC[lang]); if (out.length) break; }
    try { add(GEO.tz[Intl.DateTimeFormat().resolvedOptions().timeZone]); } catch (e) { /* */ }
    if (!out.length) for (const l of langs) add(LANGC[String(l).split('-')[0]]);
    return out.slice(0, 2);
  }
  function renderPicks() {
    const q = $('#q').value.trim().toLowerCase().replaceAll('ё','е'), t = Date.now(), all = [];
    for (let c = 1; c <= N; c++) all.push(c);
    all.sort((a, b) => C[a].n.localeCompare(C[b].n, LANG));
    let h = '';
    if (q) {
      const list = all.filter(c => C[c].n.toLowerCase().replaceAll('ё','е').includes(q)||C[c].ru.toLowerCase().replaceAll('ё','е').includes(q)||C[c].id.toLowerCase()===q||capOf[c]?.n.toLowerCase().replaceAll('ё','е').includes(q));
      h = list.length ? list.map(c => pickRow(c, t)).join('') : T('<li class="none">Такой страны нет. Попробуй часть названия, например «Кор» — найдутся обе Кореи.</li>');
    } else {
      const sc = LIVE && signOpen() ? signCounts() : null;
      const act = sc ? all.filter(c => sc[c] > 0).sort((a, b) => sc[b] - sc[a] || a - b).slice(0, 8)
        : LIVE ? all.filter(c => teamOf(c) > 0).sort((a, b) => playersNow(b) - playersNow(a) || teamOf(b) - teamOf(a)).slice(0, 8)
        : all.slice().sort((a, b) => online(b, t) - online(a, t)).slice(0, 6);
      const mine = me ? [] : guessCountries();
      if (mine.length) h += '<li class="sec">' + esc(T('Твоя страна?')) + '</li>' + mine.map(c => pickRow(c, t)).join('');
      if (sc && act.length) h += '<li class="sec">' + esc(T('Больше всего записалось')) + '</li>' + act.map(c => pickRow(c, t)).join('');
      else if (sc) h += '<li class="sec">' + esc(T('Больше всего записалось')) + '</li><li class="none">' + esc(T('Пока никто не записался — будь первым, и твоя страна окажется здесь.')) + '</li>';
      // восставшие страны: за них можно сразу играть
      const up = LIVE && !sc && reb.last && !rebOver() ? reb.last.list.map(q => q[0]).filter(c => cellsOf[c].length && !teamOf(c)).slice(0, 5) : [];
      if (up.length) h += '<li class="sec">' + esc(T('Восстали и ждут игроков')) + '</li>' + up.map(c => pickRow(c, t)).join('');
      if (!sc && act.length) h += '<li class="sec">' + (LIVE ? T('Где играют сейчас') : T('Где сейчас активны боты')) + '</li>' + act.map(c => pickRow(c, t)).join('');
      else if (!sc && LIVE) h += T('<li class="sec">Где играют сейчас</li><li class="none">В этом сезоне ещё никто не выбрал страну — начни первым, и твоя страна окажется здесь.</li>');
      h += T('<li class="sec">Все страны · ') + all.length + '</li>' + all.map(c => pickRow(c, t)).join('');
    }
    $('#picks').innerHTML = h;
  }
  function openStart() {
    if(swapMode)$('#q').value='';clearTarget();listFull(false);$('#start').hidden = false; stage.classList.add('picking'); pv = 0; renderPreview();
    if (LIVE) renderStartX(); renderPicks();
    if(!LIVE)$('#stintro').textContent=T('Локальная игра с ботами · 7 дней. Выбери страну или найди её на карте. Прогресс хранится в этом браузере.');
    if(!LIVE)$('#startx').innerHTML=me?T('<button class="btn" data-x="watch">Остаться в текущей команде</button>'):'';
    if (CW <= 760 && W) requestAnimationFrame(() => fitWorld(400, startInset()));
    setTimeout(() => { try { if (innerWidth > 760 && !$('#q').hidden) $('#q').focus(); } catch (e) { /* */ } }, 50);
  }
  // Телефон: список открывается на полэкрана и раскрывается, как только его начинают листать (или ищут страну)
  function listFull(on) {
    const el = $('#start'), g = $('#stgrip'); if (el.classList.contains('full') === on) return;
    el.classList.toggle('full', on); g.setAttribute('aria-expanded', String(on)); g.setAttribute('aria-label', on ? T('Свернуть список') : T('Развернуть список'));
  }
  $('#stgrip').addEventListener('click', () => listFull(!$('#start').classList.contains('full')));
  $('#q').addEventListener('focus', () => listFull(true));
  $('#picks').addEventListener('wheel', e => { if (e.deltaY > 0) listFull(true); }, { passive: true });
  $('#picks').addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'Tab') listFull(true); });
  // быстрый взмах: браузер прокручивает сам и движений пальца не присылает — смотрим на саму прокрутку
  let lsT = 0, lsY = 0; $('#picks').addEventListener('scroll', () => { if (Date.now() - lsT < 1500 && $('#picks').scrollTop > lsY + 8) listFull(true); }, { passive: true });
  for (const el of [$('#picks'), $('#sthd'), $('#stgrip')]) {
    let y0 = 0, top0 = false;
    el.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; if (el === $('#picks')) { lsT = Date.now(); lsY = el.scrollTop; } top0 = el !== $('#picks') || el.scrollTop <= 0; }, { passive: true });
    // вверх — раскрыть; вниз от самого начала списка или за шапку — свернуть
    el.addEventListener('touchmove', e => { const d = e.touches[0].clientY - y0; if (d < -8) listFull(true); else if (top0 && d > 60) listFull(false); }, { passive: true });
  }
  function closeStart() { swapMode = false; listFull(false); $('#start').hidden = true; stage.classList.remove('picking'); pv = 0; renderPreview(); req(); }
  // часть экрана, закрытая панелью выбора: карту центрируем в оставшейся
  function startInset() {
    const el = $('#start'); if (el.hidden) return null;
    const r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    return CW > 760 ? { l: r.right - sr.left, b: 0 } : { l: 0, b: sr.bottom - r.top };
  }
  function previewCountry(c) {
    if (!(c >= 1 && c <= N)) return;
    pv = c; renderPreview(); req();
    requestAnimationFrame(() => centerOn(c, 700, startInset()));
  }
  function renderPreview() {
    const box = $('#stpv'), on = !!pv && !$('#start').hidden;
    $('#start').classList.toggle('pv', on); $('#start').classList.toggle('lst', !$('#q').hidden); $('#sthd').hidden = on; $('#picks').hidden = on || !!$('#q').hidden; box.hidden = !on;
    if (!on) { box.innerHTML = ''; return; }
    const c = pv, L = startLevel(c), n = cellsOf[c].length, nb = [...(nbr[c] || [])].sort((a, b) => start0[b] - start0[a]), cap = capOf[c], t = Date.now();
    const nbTxt = nb.length ? nb.slice(0, 5).map(x => esc(C[x].n)).join(', ') + (nb.length > 5 ? T(' и ещё ') + (nb.length - 5) : '') : T('только море');
    const ppl = LIVE && signOpen() ? (signCounts()[c] ? fmt(signCounts()[c]) + T(' записались на сезон ') + signNext() : T('пока никто — запишись первым')) : LIVE ? (teamOf(c) ? T('в команде ') + teamOf(c) + (playersNow(c) ? T(', сейчас на карте ') + playersNow(c) : '') : T('пока никого — будешь первым')) : online(c,t);
    const others = LIVE&&!me ? [...players.entries()].filter(([id]) => id !== myPid) : [];
    box.innerHTML = T('<div class="pvh"><button type="button" data-x="pvback" aria-label="Назад к списку стран"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><span class="sw" style="background:') + C[c].col + '"></span><h2 id="pvh">' + flagImg(c, 16) + esc(C[c].n) + '</h2></div>' +
      T('<div class="rw"><span>Сейчас</span><b>') + fmt(n) + ' ' + plural(n, T('клетка'), T('клетки'), T('клеток')) + ' · ' + ord(ranking().indexOf(c)+1) + T(' место</b></div>') +
      T('<div class="rw"><span>В начале сезона</span><b>')+fmt(start0[c])+' · '+(n>=start0[c]?'+':'')+fmt(n-start0[c])+'</b></div>'+compareView(c)+
      T('<div class="rw"><span>Соседи на старте</span><span>') + nbTxt + '</span></div>' +
      (cap ? T('<div class="rw"><span>Столица</span><span>') + esc(cap.n) + (capFall[c] ? T(' — <span style="color:var(--foe)">пала, держит ') + esc(C[capFall[c]].n) + '</span>' : '') + '</span></div>' : '') +
      '<div class="rw"><span>' + (LIVE ? T('Игроки') : T('Активные боты')) + '</span><span>' + ppl + '</span></div>' +
      '<p class="lvp"><span class="lv ' + L.k + '">' + L.t + '</span> ' + esc(L.why) + '</p>' +
      (others.length ? T('<label>Кто тебя позвал? Бонус после 5 разных захватов<select id="inv"><option value="">Никто, я сам</option>') + others.map(([id, p]) => { const ci = C.findIndex(c2 => c2 && c2.id === p.c); return '<option value="' + esc(id) + '"' + (id === (invSel || URL_BY) ? ' selected' : '') + '>' + esc(nameOf(p)) + (ci > 0 ? ' — ' + esc(C[ci].n) : '') + '</option>'; }).join('') + '</select></label>' : '') +
      (backBy[c]?T('<p>Окно возвращения ')+untilTxt(backBy[c])+T(' · нужно ')+goal(c)+T(' клеток.</p>'):capitSince.has(c)?T('<p class="warn">Опасность капитуляции: осталось слишком мало земли.</p>'):outOf(c)&&!outOf(c).out?T('<p>Высадка ')+untilTxt(outOf(c).until)+'</p>':'')+
      (LIVE&&(!me||signOpen())?'<label class="layer"><input id="anon" type="checkbox" '+(maskPref?'checked':'')+T('>Скрыть имя в игре и титрах</label>'):'')+
      (LIVE && signOpen() ? (canWrite ? '<button type="button" class="btn gold" data-x="sign">' + esc((mySign() && cidOf(mySign().c) === c ? T('Ты записан за ') : T('Записаться за ')) + accName(C[c].n)) + '</button><p class="warn">' + esc(T('Сезон ') + signNext() + (nextSeasonAt() ? T(' начнётся через ') + leftTxt(nextSeasonAt() - Date.now()) : T(' скоро начнётся')) + T('. Сменить страну можно до старта.')) + '</p>' : '') :
      EUM && euHolder(c, Date.now(), uid) ? '<p class="warn">' + esc(T('За эту страну играет ') + publicName(euHolder(c, Date.now(), uid).u) + T('. Место освободится, если он 15 часов не будет ходить.')) + '</p>' :
      nrvNew(c) ? '<button type="button" class="btn gold" data-x="play">' + esc(T('Вернуть на карту ') + accName(C[c].n)) + '</button><p class="warn">' + esc(T('Страна пала, но с тобой она вернётся: ') + cellsN(nrvNew(c)) + (capOf[c] ? T(' вокруг столицы') : '') + T('. Первые 30 минут врагу нужно на один удар больше, чтобы взять её родную клетку.')) + '</p>' :
      outOf(c) && outOf(c).out ? T('<p class="warn">Страна выбыла — вернуться за неё можно ') + hhmm(!me && nrvOk(c, seasonT()) && nrvLeft(c, seasonT()) ? Math.min(outOf(c).until, nrvAt.get(c) + NRV_GAP) : outOf(c).until) + '</p>' :
      T('<button type="button" class="btn gold" data-x="play">Играть за ') + esc(accName(C[c].n)) + '</button>' +
      '<p class="warn">' + (bossFree() && players.has(myPid) ? esc(T('Менять страну можно когда угодно. Закрашенное останется прежней стране.')) : swapMode && !EUM ? T('Пока ') + esc(C[me].n) + T(' выбыла, воюешь за эту страну. Когда она откроется, сможешь вернуться') : EUM ? esc(T('Один игрок на страну. Если 15 часов не ходить, место может занять другой. Сменить страну можно, только если твою стёрли с карты.')) : T('Выбор на весь сезон. После выбывания можно временно сменить команду.')) + '</p>');
    box.setAttribute('aria-labelledby', 'pvh');
    setTimeout(() => { try { if (!box.hidden) box.querySelector('.btn.gold').focus({ preventScroll: true }); } catch (e) { /* */ } }, 30);
  }
  // гость нажал «Играть»/«Записаться» → окно входа; после входа страница перезагрузится, и карточка этой страны откроется снова
  function authPend(c) { try { sessionStorage.setItem('pixwar-pend', String(c)); } catch (e) { /* */ } }
  function authResume() {
    let c = 0; try { c = Number(sessionStorage.getItem('pixwar-pend')) || 0; sessionStorage.removeItem('pixwar-pend'); } catch (e) { /* */ }
    if (c >= 1 && c <= N && window.PIXWAR_AUTH && window.PIXWAR_AUTH.member && window.PIXWAR_AUTH.member()) setTimeout(() => { try { if (!$('#start').hidden) previewCountry(c); } catch (e) { /* */ } }, 1200);
  }
  // ---------- создатель игры: смена страны когда угодно и режим наблюдателя ----------
  const BOSS = () => window.PIXWAR_OWNER_UID || (season && season.owner) || '', isBoss = u => !!u && u === BOSS();
  const bossFree = () => LIVE && amOwner && canWrite && !!season && bossT(Date.now()) && seasonActive() && !liveLoading && !sealed;
  let obsKey = ''; try { obsKey = localStorage.getItem('pixwar-obs') || ''; } catch (e) { /* */ }
  const isObs = () => { if (!LIVE || !amOwner && !(EUM && players.get(myPid)?.obs) || !season || me || !seasonActive()) return false; const p = players.get(myPid); return p ? !!p.obs : obsKey === String(season.start); };
  function obsOn() {
    me = 0; myDirty = true; markArmed = ''; clearTarget(); $('#away').hidden = true; closeStart(); hideHUD(); setTimeout(folkCue, 0);
    if (room?.presence) try { Promise.resolve(room.presence({ c: 0 })).catch(() => {}); } catch (e) { /* */ }
    capTick(true); focusTick(true); renderMarkBtn(); renderFocusBtn(); computeLabels(); renderAll(); renderObs();
  }
  function goObs() {
    if (!bossFree()) { toast(T('Сменить страну можно, когда идёт сезон'), true); return; }
    if (players.has(myPid)) { submit('switch', { c: 0 }); return; }
    obsKey = String(season.start); try { localStorage.setItem('pixwar-obs', obsKey); } catch (e) { /* */ } obsOn();
  }
  function renderObs() { const el = $('#obs'), on = isObs() && $('#start').hidden && !lapse && !CER; if (el.hidden === on) el.hidden = !on; if (on && !el.innerHTML) el.innerHTML = '<span class="obi" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></span><span class="obt"><b>' + esc(T('Наблюдатель')) + '</b><i>' + esc(T('ты ни за одну страну')) + '</i></span><button type="button" class="btn gold" data-x="bossswap">' + esc(T('Выбрать страну')) + '</button>'; }
  function bossBox() {
    const p = players.get(myPid), o = isObs(), late = !bossT(Date.now());
    return '<div class="box god"><h3>' + esc(T('Моя страна')) + '</h3><p class="bmc">' + (me ? flagBig(me, 16) + ' <b>' + esc(C[me].n) + '</b> · ' + esc(cellsN(cellsOf[me].length)) : '<b>' + esc(o ? T('Наблюдатель') : T('Страна не выбрана')) + '</b>') + '</p><p class="mute gd2">' +
      esc(late ? T('Менять страну можно будет через несколько минут.') : T('Меняй когда угодно. Закрашенное останется стране, а опыт, обоз и энергия перейдут с тобой. В рейтинге и наградах ты не участвуешь.')) + '</p>' +
      (late ? '' : '<div class="gb"><button type="button" class="btn gold" data-x="bossswap">' + esc(me ? T('Сменить страну') : T('Выбрать страну')) + '</button>' + (o ? '' : '<button type="button" class="btn" data-x="bossobs">' + esc(T('Наблюдать')) + '</button>') + '</div>') + '</div>';
  }
  function play(c) {
    if (EUM && c && players.has(myPid)) { if (c === me) { closeStart(); showHUD(); return; } if (!canWrite || !seasonActive()) return; submit('switch', { c }); return; }
    if (bossFree() && c && players.has(myPid)) { if (c === me) { closeStart(); showHUD(); return; } submit('switch', { c }); return; }
    if (!c||me&&!swapMode&&c!==homeIdx()||LIVE&&(!canWrite||!seasonActive())) return;
    if (me && (swapMode || c === homeIdx())) { switchTo(c); return; }
    { const o = outOf(c); if (o && o.out && !nrvNew(c)) { toast(C[c].n + T(' выбыла — вернуться можно ') + hhmm(o.until), true); return; } }
    if (LIVE && window.PIXWAR_SITE && window.PIXWAR_AUTH && window.PIXWAR_AUTH.member && !window.PIXWAR_AUTH.member()) { authPend(c); window.PIXWAR_AUTH.gate({ reason: 'play' }); return; }
    if (LIVE && window.PIXWAR_SITE && window.PIXWAR_AUTH && !window.PIXWAR_AUTH.hasName()) { window.PIXWAR_AUTH.askName(() => play(c)); return; }
    if (LIVE) { joinLive(c); return; }
    me = c; st = newState(C[c].id); myDirty = true;
    closeStart(); showHUD(); capTick(true); focusTick(true); renderFocusBtn(); renderAll(); centerOn(me); save();
    if (onbDone()) eventNote(PHN()?T('Нажми на клетку с точкой у своей границы.'):T('Нажми «К фронту», затем выбери клетку с точкой.'),capOf[c]?.core,true); else onbStart();
  }
  function showHUD() { $('#me').hidden = !me; $('#energy').hidden = !me || (LIVE && !canWrite); $('#dock').hidden = false; $('#legend').hidden = !me; $('#sheetno').hidden = false;tacticalStatus(); }
  // ---------- панели ----------
  let panel = null, rankTab = 'c';
  function rankTable(list) {
    const land0 = LAND || 1, t = Date.now();
    const rk = ranking();
    return T('<table><thead><tr><th class="n">#</th><th>Страна</th><th class="n">Клеток</th>') + onHead() + '</tr></thead><tbody>' + list.map(c => '<tr' + (c === me ? ' class="mine"' : '') + '><td class="n">' + (rk.indexOf(c) + 1) + '</td><td><span class="chip" style="background:' + C[c].col + '"></span>' + esc(C[c].n) + '</td><td class="n">' + fmt(cellsOf[c].length) + '<br><span class="mute" style="font-size:11px">' + (cellsOf[c].length / land0 * 100).toFixed(1).replace('.', DC) + '%</span></td>' + onCells(c, t) + '</tr>').join('') + '</tbody></table>';
  }
  // на общей карте — живые игроки и боты отдельными колонками, в демо — одна колонка «в сети»
  const onHead = () => LIVE ? T('<th class="n">Игроки</th><th class="n">Боты</th>') : T('<th class="n">Боты</th>');
  const onCells = (c, t) => LIVE ? '<td class="n">' + playersNow(c) + '</td><td class="n mute">' + online(c, t) + '</td>' : '<td class="n">' + (online(c, t)) + '</td>';
  let rankSort = 'imp';
  function awardTable(a) {
    const val = { imp: c => cellsOf[c].length, exp: c => a.conq[c], pro: c => a.grow(c) }[rankSort];
    const list = []; for (let c = 1; c <= N; c++) list.push(c);
    list.sort((x, y) => val(y) - val(x) || cellsOf[y].length - cellsOf[x].length);
    const top = list.slice(0, 20); if (me && !top.includes(me)) top.push(me);
    const t = Date.now(), head = { imp: T('Клеток'), exp: T('Чужой земли'), pro: T('Рост') }[rankSort];
    const cell = c => rankSort === 'imp' ? fmt(cellsOf[c].length) + '<br><span class="mute" style="font-size:11px">' + (cellsOf[c].length / (LAND || 1) * 100).toFixed(1).replace('.', DC) + '%</span>'
      : rankSort === 'exp' ? fmt(a.conq[c]) : pct(a.grow(c)) + '<br><span class="mute" style="font-size:11px">' + fmt(start0[c]) + ' → ' + fmt(cellsOf[c].length) + '</span>';
    const prior=list[list.indexOf(me)-1],gap=prior?val(prior)-val(me):0;
    const hint=!me?'':!prior?T('<p>Твоя страна на первом месте.</p>'):T('<p>Впереди «')+esc(C[prior].n)+T('» · разрыв ')+(rankSort==='pro'?gap.toFixed(2).replace('.',DC)+T(' п. п.'):fmt(gap)+' '+plural(gap,T('клетка'),T('клетки'),T('клеток')))+'</p>';
    return hint+T('<table><thead><tr><th class="n">#</th><th>Страна</th><th class="n">') + head + '</th>' + onHead() + '</tr></thead><tbody>' +
      top.map(c => '<tr' + (c === me ? ' class="mine"' : '') + '><td class="n">' + (list.indexOf(c) + 1) + '</td><td><span class="chip" style="background:' + C[c].col + '"></span>' + flagImg(c, 10) + esc(C[c].n) + (capFall[c] ? T(' <span title="столица пала" style="color:var(--foe)">') + STAR + '</span>' : '') + '</td><td class="n">' + cell(c) + '</td>' + onCells(c, t) + '</tr>').join('') + '</tbody></table>';
  }
  function rankView() {
    if (EUM) rankSort = 'exp';
    const rk = ranking(), top = rk.slice(0, 20); if (me && !top.includes(me)) top.push(me);
    const tabs = LIVE ? [['c', T('Страны')], ['e', T('Сводка')], ['p', T('Игроки')], ['h', T('Зал славы')], ['s', T('Поддержали')], ['y', T('Ты')]] : [['c', T('Страны')], ['y', T('Ты')]];
    let h = T('<div class="tabs seg" role="group" aria-label="Что показать">') + tabs.map(([k, t]) => '<button type="button" data-tab="' + k + '" aria-pressed="' + (rankTab === k) + '">' + t + '</button>').join('') + '</div>';
    if (rankTab === 'c') {
      const a = awardData();
      if (EUM) return h + euRaceHtml() + euBetHtml() + '<details class="box"><summary>' + esc(T('Все страны')) + '</summary>' + awardTable(a) + '</details>';
      return h + T('<p class="mute" style="margin:0 0 6px;font-size:13px">Три награды сезона — сейчас лидируют:</p>') + awardsHtml(a) +
        T('<div class="sorts" role="group" aria-label="Сортировка"><span>Сортировать:</span>') + [['imp', T('Империя')], ['exp', T('Экспансия')], ['pro', T('Прорыв')]].map(([k2, t2]) => '<button type="button" data-rsort="' + k2 + '" aria-pressed="' + (rankSort === k2) + '">' + t2 + '</button>').join('') + '</div>' +
        awardTable(a) + '<p class="mute" style="font-size:13px">' + (LIVE ? T('«Прорыв» показывает, насколько страна выросла с начала сезона. Маленькие страны считаются так, будто начинали с 200 клеток. Чем больше земли у страны отняли, тем сильнее её боты отбиваются, а когда столица пала, они сдаются. Звезда у названия значит, что столица пала.') : T('Прорыв считается от стартового размера страны, но не меньше чем от 200 клеток. Активность меняется по местному времени: вечером больше ботов, ночью меньше.')) + '</p>';
    }
    if (rankTab === 'e') return h + wfeedView();
    if (rankTab === 'p' && LIVE) return h + playersTab() + cbTop();
    if (rankTab === 'h' && LIVE) return h + hallTab();
    if (rankTab === 's' && LIVE) return h + supTab();
    if (!me) return h + T('<p class="mute">Сначала выбери страну.</p>');
    const s=st.stats,contribution=(LIVE?players.get(myPid)?.byCountry:s.byCountry)?.[me]||0,share=paintsBy[me]?Math.min(100,Math.round(contribution/paintsBy[me]*100)):0;
    return h + '<div class="box"><h3>' + esc(C[me].n) + T('</h3><div class="rw"><span>Ударов по клеткам</span><b>')+fmt(s.hits)+'</b></div>'+(LIVE?T('<div class="rw"><span>Очки сезона</span><b>')+s.points+'</b></div>':'')+T('<div class="rw"><span>Всего взято</span><b>') + fmt(s.painted) + T('</b></div><div class="rw"><span>Захвачено у других</span><b>') + fmt(s.captured) + T('</b></div><div class="rw"><span>Отбито своих клеток</span><b>') + fmt(s.retaken) + T('</b></div><div class="rw"><span>Бомб взорвано</span><b>') + s.bombs + T('</b></div><div class="rw"><span>Доля захватов за эту страну</span><b>') + share + '%</b></div></div>' +
      (LIVE ? (amOwner ? '<button type="button" class="btn gold" data-open="god">' + T('Режим бога') + '</button>' + T('<button type="button" class="btn" data-open="admin">Админка<small>Только для тебя как владельца: смена сезона и оформление профиля</small></button>') : '') :
      T('<button type="button" class="btn" data-x="reset">Начать сезон заново<small>Демо: карта вернётся к началу, страну можно выбрать другую</small></button>'));
  }
  function boostView() {
    if (!me) return T('<p class="mute">Сначала выбери страну.</p>');
    if (LIVE) return EUM ? boostCore() + rankBox() : rankBox() + boostCore();
    return boostCore();
  }
  function boostCore() {
    if (EUM) {
      const w0 = LIVE ? players.get(myPid) : null, wl = welLeft(w0), rw = (a, b) => '<div class="rw"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>';
      return '<div class="box welb"><h3>' + esc(T('Равные условия')) + '</h3><p style="margin:0 0 6px">' + esc(T('В турнире у всех одно и то же. Звания, серия дней, приглашения и донат на бой не влияют.')) + '</p>' +
        rw(T('Стартовый набор'), T('50 ходов и 3 бомбы')) + rw(T('Запас энергии'), String(EU_CAP)) + rw(T('Новый ход'), T('каждые ') + LIVE_REGEN / 1500 + T(' с')) + (wl ? rw(T('Осталось от набора'), String(wl)) : '') +
        '<p class="mute" style="margin:6px 0 0">' + esc(T('Обоз, покупки и подарки ходов работают с первого дня.')) + '</p></div>';
    }
    const d = st.streak.days, rows = [[2, T('+5 к запасу энергии')], [3, T('энергия копится в 1,5 раза быстрее')], [5, T('+1 бомба каждый день')], [7, T('ещё +5 к запасу энергии')]];
    const wp = LIVE ? players.get(myPid) : null, wn = welLeft(wp), wf = welFast(wp, Date.now());
    const gl = giftLeft(wp);
    const fl = frLeft(wp);
    let h = !fl ? '' : '<div class="box welb"><h3>' + T('Подарки от игроков') + '</h3><p style="margin:0">' + T('Осталось подаренных ходов: ') + '<b>' + fl + '</b>. ' + T('Они тратятся, когда кончается обычная энергия, и хранятся до конца сезона.') + '</p></div>';
    h += !gl ? '' : '<div class="box welb"><h3>' + T('Подарок от создателя') + '</h3><p style="margin:0">' + T('Осталось бонусных ходов: ') + '<b>' + gl + '</b>. ' + T('Они тратятся, когда кончается обычная энергия, и хранятся до конца сезона.') + '</p></div>';
    h += !wn && !wf ? '' : '<div class="box welb"><h3>' + T('Бонус новичка') + '</h3><p style="margin:0">' + (wn ? T('Осталось ') + '<b>' + wn + '</b>' + T(' из 100 бонусной энергии. Она тратится первой, а обычная пока остаётся целой. Когда бонус закончится, энергия 4 часа будет копиться в 4 раза быстрее.') : T('Энергия копится в 4 раза быстрее ещё ') + '<b>' + fmtLeft(wp.wel.until - Date.now()) + '</b>.') + '</p></div>';
    h += T('<div class="box"><h3>Серия дней: ') + d + T('</h3><p class="mute" style="margin:0 0 4px">Смена дня в 00:00 UTC. Заходи каждый день — награды копятся. Пропустил день — серия начнётся заново.</p>') +
      rows.map(([n, t]) => '<div class="rw"><span>' + n + ' ' + plural(n, T('день'), T('дня'), T('дней')) + T(' подряд: ') + t + '</span>' + (d >= n ? '<span class="ok">' + TICK + '</span>' : T('<span class="lock">ещё ') + (n - d) + '</span>') + '</div>').join('') + '</div>';
    if (LIVE) h += T('<div class="box"><h3>Приглашения: ') + st.invites + T('</h3><p class="mute" style="margin:0 0 6px">Отправь другу свою ссылку. Когда он захватит 5 разных клеток, ты получишь +2 к запасу энергии, бомбу и 100 опыта. До 5 друзей за сезон.</p>') +
      '<button type="button" class="btn" data-x="invite">' + T('Пригласить друга') + '</button></div>' +
      '<div class="box"><h3>' + T('Подарить ходы') + '</h3><p class="mute" style="margin:0 0 6px">' + T('Отправь свою энергию другому игроку: найди его по нику и выбери, сколько.') + '</p><button type="button" class="btn" data-x="send">' + T('Выбрать игрока') + '</button></div>' + mailBox() + dcBoost();
    else h+=T('<div class="box">В локальной игре нет приглашений и общего рейтинга. Включить тренировку можно в разделе «Штаб».</div>');
    h += T('<div class="box"><h3>Сейчас</h3><div class="rw"><span>Запас энергии</span><b>') + maxE() + T('</b></div><div class="rw"><span>1 энергия копится за</span><b>') + (regenMs() / 1000).toFixed(1).replace('.0', '').replace('.', DC) + T(' с</b></div><div class="rw"><span>Бомбы</span><b>') + st.bombs + '</b></div>' + (myTier() ? T('<div class="rw"><span>Звание за игру</span><b style="color:') + RANKS[myTier()].col + '">' + STAR_O + ' ' + RANKS[myTier()].n + '</b></div>' : '') + (paidTier() ? T('<div class="rw"><span>Донатное звание</span><b style="color:') + DONS[paidTier()].col + '">' + STAR + ' ' + DONS[paidTier()].n + '</b></div>' : '') + T('<p class="mute" style="font-size:12.5px;margin:6px 0 0">Бомба бьёт один раз по каждой клетке участка 3×3. Играя, можно дойти до запаса в 30 энергии, двойной скорости и 10 бомб.') + (LIVE ? '' : T(' В демо заряды идут в разы быстрее, чем в настоящей игре.')) + '</p></div>';
    return store.link()+h;
  }
  // условные знаки: каждый значок нарисован так же, как на карте
  const euIc = (n, z) => { const a = euArt && euArt[n]; return a ? '<i style="display:inline-block;width:' + a[2] * z + 'px;height:' + a[3] * z + 'px;background:url(eu-cities.png) -' + a[0] * z + 'px -' + a[1] * z + 'px/' + 512 * z + 'px auto;image-rendering:pixelated"></i>' : ''; };
  function legendHtml() {
    const sv = b => '<svg viewBox="0 0 44 26" aria-hidden="true">' + b + '</svg>';
    const rows = [
      [sv('<rect x="1" y="3" width="42" height="20" fill="#E39AA8"/><path d="M1 3h28v8h14" fill="none" stroke="#2457A6" stroke-width="2.6"/><rect x="29" y="11" width="14" height="12" fill="#D8C98F"/>'), T('Твоя страна — в полном цвете, контур синим карандашом')],
      [sv('<rect x="1" y="3" width="42" height="20" fill="#D8C98F"/><g fill="rgba(29,34,36,.62)"><circle cx="8" cy="9" r="2"/><circle cx="17" cy="9" r="2"/><circle cx="26" cy="9" r="2"/><circle cx="8" cy="18" r="2"/></g>'), T('Точки — клетки, которые можно закрасить')],
      [sv('<rect x="12" y="3" width="20" height="20" fill="#C8DDA5"/><rect x="12" y="13" width="20" height="10" fill="#E39AA8"/><path d="M12 13h20" stroke="rgba(29,34,36,.45)" stroke-width="1"/>'), T('Клетка в двух цветах — её атакуют: цвет нападающего заходит с его стороны, а доля показывает, сколько ударов уже нанесено')],
      [sv('<rect x="1" y="3" width="42" height="20" fill="#C8DDA5"/><rect x="8" y="8" width="16" height="12" fill="rgba(184,50,42,.32)" stroke="#B8322A" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M8 14l6-6M8 20l12-12M14 20l10-10M20 20l4-4" stroke="rgba(184,50,42,.7)" stroke-width="1"/><rect x="26" y="4" width="17" height="9" rx="4.5" fill="#F6F4EC" stroke="#B8322A"/><path d="M30 8.5h9" stroke="#B8322A" stroke-width="1.4"/>'), T('Красная штриховка с отсчётом — участок твоей страны отрезан от своих. Через 60 секунд он будет потерян, если не пробиться к нему.')],
      [sv('<rect x="1" y="3" width="42" height="20" fill="#E39AA8"/><path d="M1 17h12v-8h14v-5h16" fill="none" stroke="#1D2224" stroke-width="2.2"/>'), T('Граница твоей страны на старте сезона. Её видишь только ты')],
      [sv('<rect x="1" y="3" width="21" height="20" fill="#B9C9E6"/><rect x="22" y="3" width="21" height="20" fill="#C8DDA5"/><path d="M22 3v20" stroke="rgba(29,34,36,.8)" stroke-width="1.6"/>'), T('Граница между странами сейчас')],
      [sv('<rect x="1" y="3" width="42" height="20" fill="#C8DDA5"/><rect x="9" y="6" width="26" height="15" fill="none" stroke="#B8322A" stroke-width="1.8" stroke-dasharray="4 2.5"/><rect x="18" y="9.5" width="8" height="8" fill="#F6F7F3" stroke="#1D2224" stroke-width="1.3"/><rect x="20.6" y="12.1" width="2.8" height="2.8" fill="#1D2224"/>'), T('Зона столицы включает домашние клетки в квадрате 7×7. Захвати город и больше половины зоны.')],
      [sv('<rect x="5" y="8" width="10" height="10" fill="#F6F7F3" stroke="#1D2224" stroke-width="1.4"/><rect x="8.5" y="11.5" width="3" height="3" fill="#1D2224"/><circle cx="31" cy="13" r="3.2" fill="#F6F7F3" stroke="#1D2224" stroke-width="1.3"/>'), T('Столица и город')],
      [sv('<path d="M9 21V6" stroke="#1D2224" stroke-width="1.4"/><rect x="9.5" y="5" width="15" height="10" fill="#B5382E" stroke="rgba(29,34,36,.78)"/><rect x="9.5" y="5" width="15" height="3.3" fill="#B5382E"/><rect x="9.5" y="8.3" width="15" height="3.4" fill="#2C539A"/><rect x="9.5" y="11.7" width="15" height="3.3" fill="#D9803A"/><circle cx="9" cy="21" r="2.6" fill="#F6F7F3" stroke="#1D2224" stroke-width="1.3"/>'), T('Флажок — столица держится. Флаги есть у 67 стран, за которые чаще всего играют')],
      [sv('<rect x="0" y="0" width="44" height="26" fill="#BCD7E4"/><path d="M5 20Q22 2 39 18" fill="none" stroke="#254E5E" stroke-width="1.6" stroke-dasharray="4 3"/><circle cx="5" cy="20" r="3" fill="#F6F7F3" stroke="#254E5E" stroke-width="1.4"/><circle cx="39" cy="18" r="3" fill="#F6F7F3" stroke="#254E5E" stroke-width="1.4"/>'), T('Морской путь между портами')],
      [sv('<rect x="0" y="0" width="44" height="26" fill="#BCD7E4"/><path d="M0 9h12v8h14v9" fill="#D8C98F" stroke="rgba(37,78,94,.9)" stroke-width="1.2"/><path d="M0 4h16v8h14v14" fill="none" stroke="rgba(52,104,124,.5)" stroke-width="1"/><path d="M0 0h20v8h14v18" fill="none" stroke="rgba(52,104,124,.3)" stroke-width="1"/>'), T('Море и береговые линии')],
      [sv('<circle cx="12" cy="13" r="9" fill="rgba(184,50,42,.85)"/><path d="M8 13h8M12 9v8" stroke="#fff" stroke-width="2"/><circle cx="32" cy="13" r="9" fill="rgba(36,87,166,.85)"/><path d="M32 7.5l4 2.2-1 4.8-3 3-3-3-1-4.8z" fill="none" stroke="#fff" stroke-width="1.8"/>'), T('Метки союзникам: атака и защита')],
      [sv('<g transform="rotate(-6 22 13)"><rect x="3" y="5" width="38" height="16" fill="none" stroke="#5A3E9E" stroke-width="2"/><rect x="5.5" y="7.5" width="33" height="11" fill="none" stroke="#5A3E9E" stroke-width=".8"/></g>'), T('Штамп — большое событие: котёл, столица, звание')],
      [sv('<rect x="0" y="0" width="44" height="26" fill="#EEF1EC"/><g fill="#1D2224"><rect x="0" y="4" width="11" height="3"/><rect x="22" y="4" width="11" height="3"/></g><path d="M0 9.5h44" stroke="#1D2224"/>'), T('Рамка: чёрно-белые деления — градусы долготы и широты на экране')]
      , [sv('<circle cx="10" cy="12" r="3" fill="#172531"/><rect x="28" y="9" width="6" height="6" fill="#172531"/>'), T('Вблизи круг значит, что клетку можно взять одним ударом, а квадрат — что нужно два или больше.')]
    ];
    if (EUM) {
      const b = q => '<b style="display:inline-flex;align-items:flex-end;justify-content:center;flex:none;width:44px;height:38px">' + q + '</b>', city = T('Столица и город'), frame = T('Рамка: чёрно-белые деления — градусы долготы и широты на экране');
      const L = rows.flatMap(r => r[1] === city ? [[b(euIc('DEU', 1)), T('Столица или известный город')], [b(euIc('w12', 1)), T('Обычный город: вид зависит от региона и размера')], [b(euIc('f1', 2)), T('Горит минуту после захвата')], [b(flagImg(cidOf('CZE'), 14, 1)), T('Флаг над городом: кто его захватил')]] : r[1] === frame ? [] : [r]);
      return L.map(([i, t]) => '<div>' + i + '<span>' + t + '</span></div>').join('');
    }
    return rows.map(([i, t]) => '<div>' + i + '<span>' + t + '</span></div>').join('') + T('<p>Номер листа (например, K-38) — как у листов миллионной карты: ряд по широте и колонна по долготе.</p>');
  }
  function legendView() { return '<div class="lg">' + legendHtml() + '</div>'; }
  function lapseView() {
    return T('<p>Таймлапс проигрывает переходы территории, записанные к моменту открытия. В длинной локальной игре ранние ходы объединяются в стартовый кадр. В начале — заставка сезона, в конце — итоги.</p><p class="mute" style="font-size:13px">Записано закрасок: ') + fmt(LIVE ? recN : logN) + T('. Для TikTok и Reels включи кадр 9:16 и «Без кнопок», наведи карту на свою страну и запиши экран.</p><button type="button" class="btn gold" data-x="lapse">Смотреть таймлапс</button>');
  }
  const TITLES = { bag:T('Обоз'),tools:T('Штаб'),rank: T('Рейтинг'), boost: T('Бусты'), lapse: T('Таймлапс'), rules: T('Как играть'), sup: T('Донат'), prog: T('Прогресс'), admin: T('Админка'), god: T('Режим бога'), legend: T('Условные знаки') };
  function renderPanel() {
    document.querySelectorAll('.dock button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.open === panel)));
    if (!panel) { $('#sheet').hidden = true; euRPlayed = false; return; }
    $('#stitle').textContent = TITLES[panel];
    const sb = $('#sbody'), keep = sb.dataset.p === panel ? sb.scrollTop : 0;
    sb.innerHTML = { bag:bagView,tools:toolsView,rank: rankView, boost: boostView, lapse: lapseView, rules: rulesView, sup: supView, prog: () => store.progressView(), admin: adminView, god: godView, legend: legendView }[panel]();
    sb.scrollTop = keep; sb.dataset.p = panel; $('#sheet').hidden = false;
    // таблица гонки переезжает в новую разметку целиком: иначе при каждой перерисовке панели строки прыгали бы на место без движения
    if (EUM && panel === 'rank' && rankTab === 'c') { const n = sb.querySelector('.erace'); if (euBoxEl && euRPlayed) n.replaceWith(euBoxEl); else euBoxEl = n; if (!euRP) euRace(!euRPlayed); euRPlayed = true; } else { euRPlayed = false; euRP = euBoxEl = null; }
    if (panel === 'boost' && st) { st.seen = boostLevel(); $('#bd-boost').hidden = true; }
  }
  const boostLevel = () => [2, 3, 5, 7].filter(n => st.streak.days >= n).length + st.invites;
  function openPanel(p) { if(lapse)return;atkSel=null;clearTarget();$('#toast').hidden=true; panel = panel === p ? null : p; renderPanel(); if (panel) $('#sbody').scrollTop = 0; }
  // ---------- таймлапс ----------
  function openLapse() {
    if (LIVE && recMiss) { withRec(openLapse); return; }
    clearTarget();$('#tactics').hidden=true;
    panel = null; renderPanel(); $('#over').hidden = true;
    const cvs = document.createElement('canvas'); cvs.width = COLS; cvs.height = ROWS;
    const c2 = cvs.getContext('2d'), img = c2.createImageData(COLS, ROWS);
    lapse = { cv: cvs, ctx: c2, img, pos: 0, base: st && st.base ? unrle(st.base, COLS * ROWS) : orig, end: logN, play: true, speed: 1, last: performance.now(), dirty: true, snap: log.slice(0, logN), times: null };
    lapse.awards=awardData();lapse.finished=LIVE?sealed:st?.season.over;lapse.credits=LIVE?credits():'';
    lapse.marks=(st?.marks||[]).map(x=>x.slice());
    if (LIVE) {
      lapse.snap=recE.slice(0,recN);lapse.times=recT.slice(0,recN);
      lapse.base = orig; lapse.end = recN;
    }
    buildChapters();
    resetLapse(); computeLabels();
    for (const id of ['#energy', '#dock', '#me', '#season', '#feed', '#legend', '#sheetno']) $(id).style.visibility = 'hidden';
    $('#away').hidden = true; $('#why').hidden = true; closeMenus();
    $('#lapsebar').hidden = false; $('#lbox').hidden = false; $('#tip').hidden = true;
    fitWorld(500); lapseTitle(); lapseUI(); req();
  }
  const SVG_PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>', SVG_PAUSE = '<svg viewBox="0 0 24 24"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg>';
  const lapseN = () => LIVE ? (season ? season.n : 1) : (st ? st.season.n : 1);
  // заставка: название, сезон и сколько всего было закрасок; карта стоит, пока заставка на экране
  function lapseTitle() {
    const L = lapse, el = $('#ltitle'); if (!L) return;
    el.innerHTML = (EUM ? '<h2>' + esc(T('Пиксельная война')) + '</h2><div class="stamp"><b>' + esc(T('Битва за Европу')) : T('<h2>Пиксельная война</h2><div class="stamp"><b>Сезон ') + lapseN()) + T('</b><span>Хроника карты</span></div><div class="s2">') + fmt(L.end) + ' ' + plural(L.end, T('закраска'), T('закраски'), T('закрасок')) + (LIVE && players.size ? ' · ' + players.size + ' ' + plural(players.size, T('игрок'), T('игрока'), T('игроков')) : '') + ' · ' + N + ' ' + plural(N, T('страна'), T('страны'), T('стран')) + '</div>';
    el.classList.remove('out'); el.hidden = false; void el.offsetWidth;
    L.hold = performance.now() + 2200; L.play = true;
    clearTimeout(L.titleT); L.titleT = setTimeout(() => { el.classList.add('out'); setTimeout(() => { if (el.classList.contains('out')) el.hidden = true; }, 480); }, 1900);
  }
  // итоги в конце: три награды и кто поддержал сезон
  function lapseEnd() {
    const cr=$('#credits'),over=lapse.finished,sup=lapse.credits;
    const html = '<h3>' + (over ? (EUM ? T('Итоги турнира') : T('Итоги сезона ') + lapseN()) : T('Лидеры на сейчас')) + '</h3>' + awardsHtml(lapse.awards) + (sup || '');
    if (cr.dataset.t !== html) { cr.innerHTML = html; cr.dataset.t = html; }
    cr.hidden = false;
  }
  function resetLapse() { const L = lapse; for (let i = 0; i < L.base.length; i++) pix(L.img, i, L.base[i], rgb); L.own = L.base.slice(); L.pos = 0; L.dirty = true; }
  function lapseTo(p) {
    const L = lapse; p = Math.max(0, Math.min(L.end, Math.round(p)));
    if (p < L.pos) resetLapse();
    for (let k2 = L.pos; k2 < p; k2++) { const e = L.snap[k2]; pix(L.img, e >>> 8, e & 255, rgb); L.own[e >>> 8] = e & 255; }
    L.pos = p; L.dirty = true; cellsDirty = true;
    const now = performance.now(); if (!L.play || p >= L.end || now - (L.labT || 0) > 300) { L.labT = now; computeLabels(); }
  }
  function lapseTime(p) {
    if (lapse && lapse.times) {
      if (!p || !season) return '';
      const el = lapse.times[Math.min(p, lapse.times.length) - 1], h = new Date(season.start + el);
      return T('День ') + (Math.floor(el / 864e5) + 1) + ' · ' + String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0');
    }
    const m = lapse?.marks || []; if (!m.length) return '';
    let t = m[0][0];
    for (let n = 0; n < m.length; n++) { if (m[n][1] <= p) t = m[n][0]; else break; }
    const el = t - (st ? st.season.start : t), d = Math.floor(el / 864e5) + 1, h = new Date(t);
    return T('День ') + d + ' · ' + String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0');
  }
  function lapseUI() {
    const L = lapse, end = L.pos >= L.end && !L.play, tm = lapseTime(L.pos) || T('Начало сезона');
    if (end && !L.cer) lapseEnd(); else $('#credits').hidden = true;
    $('#lpos').value = L.end ? Math.round(L.pos / L.end * 1000) : 1000; $('#ltime').textContent = tm;
    $('#ltag1').textContent = EUM ? T('Битва за Европу') : T('Пиксельная война · сезон ') + lapseN(); $('#ltag2').textContent = tm;
    const pl = L.play ? 'p' : 's'; if ($('#lplay').dataset.s !== pl) { $('#lplay').innerHTML = L.play ? SVG_PAUSE : SVG_PLAY; $('#lplay').dataset.s = pl; }
    $('#lplay').setAttribute('aria-label', L.play ? T('Пауза') : T('Играть')); $('#lspeed').textContent = '×' + L.speed;
  }
  function lapseFrame() {
    if (!lapse || !lapse.play) return;
    const now = performance.now(), dt = now - lapse.last; lapse.last = now;
    if (lapse.hold && now < lapse.hold) { lapseUI(); return; }
    const duration=Math.max(3000,Math.min(24000,lapse.end*350));
    lapse.part=(lapse.part||0)+Math.min(dt,250)*lapse.end*lapse.speed/duration;
    const advance=Math.floor(lapse.part);lapse.part-=advance;
    if(advance)lapseTo(lapse.pos+advance);
    if (lapse.pos >= lapse.end) lapse.play = false;
    lapseUI(); req();
  }
  function closeLapse() {
    const wasCer = !!(lapse && lapse.cer);
    if (lapse) clearTimeout(lapse.titleT);
    lapse = null; gridDirty = cellsDirty = true; computeLabels();
    for (const id of ['#energy', '#dock', '#me', '#season', '#feed', '#legend', '#sheetno']) $(id).style.visibility = '';
    $('#lapsebar').hidden = true; $('#lbox').hidden = true; $('#credits').hidden = true; $('#ltitle').hidden = true; $('#lhint').hidden = true;
    stage.classList.remove('clean'); $('#lbox').classList.remove('frame'); $('#lframe').setAttribute('aria-pressed', 'false');
    if (me) centerOn(me); req();
    tacticalStatus();if(!wasCer&&(sealed||st?.season.over))$('#over').hidden=false;
  }
  $('#lplay').onclick = () => { if (!lapse) return; if (lapse.pos >= lapse.end) { resetLapse(); lapseTitle();cellsDirty=vecDirty=true; } else { lapse.play = !lapse.play; lapse.hold = 0; } lapse.last = performance.now(); lapseUI(); req(); };
  $('#lframe').onclick = () => {
    const on = !$('#lbox').classList.contains('frame'); $('#lbox').classList.toggle('frame', on); $('#lframe').setAttribute('aria-pressed', String(on));
    vecDirty=true;req();if (on && me) requestAnimationFrame(() => { const fw = $('#lbox').getBoundingClientRect().width, side = Math.max(0, (CW - fw) / 2); centerOn(me, 600, { l: side, r: side, b: 0, f: 6 }); });
  };
  // режим без кнопок для записи экрана: вернуть кнопки — нажать на карту или Esc
  let hintT = 0;
  function cleanMode(on) { stage.classList.toggle('clean', on); const h = $('#lhint'); h.hidden = !on; clearTimeout(hintT); if (on) hintT = setTimeout(() => { h.hidden = true; }, 1600); }
  $('#lclean').onclick = () => cleanMode(true);
  $('#lspeed').onclick = () => { if (!lapse) return; lapse.speed = lapse.speed === 1 ? 2 : lapse.speed === 2 ? 4 : 1; lapseUI(); };
  $('#lpos').oninput = e => { if (!lapse) return; lapse.play = false; lapse.hold = 0; lapseTo(lapse.end * e.target.value / 1000); lapseUI(); req(); };
  $('#lclose').onclick = closeLapse;
  // ---------- кнопки ----------
  function closeMenus() { $('#more').hidden = true; $('#zmore').setAttribute('aria-expanded', 'false'); $('#marks').hidden = true; $('#zmark').setAttribute('aria-expanded', 'false'); }
  $('#zme').onclick = () => { clearTarget(); if (me) centerOn(me); else fitWorld(); };
  $('#zworld').onclick = () => {clearTarget();fitWorld()};
  $('#mepr').onclick = () => { try { localStorage.setItem('pixwar-prof', '1'); } catch (e) { /* */ } $('#mepr').classList.remove('nw'); openMe(); };
  $('#me').onclick = () => { clearTarget(); if (me) centerOn(me); };
  setTimeout(() => { $('#lgbody').innerHTML = legendHtml(); }, 0);
  if (EUM) { const z = $('#zworld'); z.lastChild.textContent = T('Европа'); z.title = T('Показать всю Европу'); }
  $('#parts').innerHTML = (EUM ? EU_PARTS : PARTS).map((p, i) => '<button type="button" role="menuitem" data-part="' + i + '">' + p[0] + '</button>').join('');
  $('#zfocus').onclick = () => { focus = !focus; try { localStorage.setItem('pixwar-focus', focus ? '1' : '0'); } catch (e) { /* */ } focusTick(true); renderFocusBtn(); toast(focus ? T('Фокус: твоя страна и соседи яркие, остальной мир приглушён') : T('Фокус выключен: все страны в полном цвете')); };
  $('#zmark').onclick = openMarkMenu;
  if ($('#zmail')) { $('#zmail').innerHTML = mail.icon + '<span>' + esc(T('Письмо')) + '</span><i hidden></i>'; $('#zmail').onclick = () => { closeMenus(); mail.open(); }; }
  $('#marks').addEventListener('click', e => {
    const b = e.target.closest('[data-mk]'); if (!b) return; closeMenus();
    if (b.dataset.mk === 'x') { removeMark(); return; }
    clearTarget();if(!canMark())return;
    markArmed = b.dataset.mk; cv.fx.style.cursor = 'crosshair'; renderMarkBtn();
    toast(T('Нажми на карту — туда встанет метка «') + (markArmed === 'a' ? T('Атака') : T('Защита')) + T('»'));
  });
  $('#zmore').onclick = () => { const m = $('#more'), open = m.hidden; closeMenus(); m.hidden = !open; $('#zmore').setAttribute('aria-expanded', String(open)); if (open) { const f = m.querySelector('button'); if (f) f.focus({ preventScroll: true }); } };
  $('#more').addEventListener('click', e => { if (e.target.closest('[data-open]')) closeMenus(); });
  $('#parts').addEventListener('click', e => { const b = e.target.closest('[data-part]'); if (!b) return; clearTarget();goPart(Number(b.dataset.part)); closeMenus(); });
  $('#q').addEventListener('input', renderPicks);
  document.addEventListener('change', e => {
    if (e.target && e.target.id === 'inv') invSel = e.target.value;
    if(e.target.id==='anon')maskPref=e.target.checked;
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cst) { const c = Number(b.dataset.cst); csHide(); if (C[c]) centerOn(c, 900); return; }
    if (b.dataset.pv) { previewCountry(Number(b.dataset.pv)); return; }
    if (b.dataset.open) { if (b.closest('#sbody')) panel = null; openPanel(b.dataset.open); return; }
    if (b.dataset.tab) { rankTab = b.dataset.tab; renderPanel(); $('#sbody').scrollTop = 0; return; }
    if (b.dataset.wgo) { gotoCell(Number(b.dataset.wgo)); return; }
    if (b.dataset.psort) { plSort = b.dataset.psort; renderPanel(); return; }
    if (b.dataset.rsort) { rankSort = b.dataset.rsort; renderPanel(); return; }
    const x = b.dataset.x; if (!x) return;
    if (x === 'dcb') { if (!DCB() || !store.dc()) { window.open(window.PIXWAR_DISCORD.invite, '_blank', 'noopener'); return; } closeProfile(); dcBox(); return; }
    if (x === 'send') { closeProfile(); sendBox(b.dataset.u || ''); return; }
    if (x === 'mail' || x === 'landsend') { closeMenus(); closeProfile(); mail.write({ c: Number(b.dataset.c) || 0, u: b.dataset.u || '' }); return; }
    if (x === 'maildesk') { mail.desk(); return; }
    if (x === 'mailload') { b.disabled = true; mailLoad(); return; }
    if (x === 'maildrop' || x === 'mailban') { b.disabled = true; store.post('mail', { act: x === 'maildrop' ? 'drop' : 'ban', i: b.dataset.i, on: b.dataset.on === '1' }).then(mailLoad, () => { b.disabled = false; toast(T('Не получилось. Попробуй ещё раз'), true); }); return; }
    if (x === 'secsend') { closeProfile(); sendBox(b.dataset.u || '', true); return; }
    if (x === 'close') { panel = null; renderPanel(); }
    else if(x==='play'){if(!(bossFree()&&players.has(myPid))&&!armButton(b,T('Подтвердить выбор · ')+C[pv].n))return;play(pv)}
    else if(x==='sign')doSign(pv);
    else if(x==='rally')sendRally();
    else if(x==='fxset'){const A=window.PIXWAR_AUTH;if(A&&A.setExtra)A.setExtra({fx:Number(b.dataset.fx)||0}).then(()=>{toast(T('Цвет вспышки сохранён'));openProfile(uid)}).catch(e=>toast(e.message||T('Не получилось'),true))}
    else if(x==='acname'&&window.PIXWAR_AUTH)window.PIXWAR_AUTH.askName(()=>{if(panel==='tools')renderPanel();renderMeBtn();if(!$('#pcard').hidden){names.set(uid,window.PIXWAR_AUTH.name());openProfile(uid)}},{edit:true});
    else if(x==='me')openMe();
    else if(x==='look'){const A=window.PIXWAR_SITE&&window.PIXWAR_AUTH;if(!A)return;if(A.member&&A.member()&&A.hasName())openLook();else openMe()}
    else if(x==='acgoogle'&&window.PIXWAR_AUTH)window.PIXWAR_AUTH.linkGoogle().catch(err=>toast(err.message,true,7000));
    else if(x==='acdiscord'&&window.PIXWAR_AUTH){b.disabled=true;window.PIXWAR_AUTH.linkDiscord().catch(err=>toast(err.message,true,7000)).finally(()=>{b.disabled=false});}
    else if(x==='acout'&&window.PIXWAR_AUTH)window.PIXWAR_AUTH.signOut();
    else if((x==='modname'||x==='freename'||x==='givename')&&window.PIXWAR_AUTH&&amOwner){
      const u=b.dataset.u,A=window.PIXWAR_AUTH,v=($('#pcnick')||{}).value||'';b.disabled=true;
      (x==='modname'?A.modName(u):x==='freename'?A.freeName(u):A.giveName(u,v)).then(n=>{
        names.set(u,n);toast((x==='modname'?T('Ник сброшен: '):x==='freename'?T('Теперь игрок может сменить ник: '):T('Ник поставлен: '))+n,false,4500);closeProfile();if(panel)renderPanel();
      }).catch(e=>{b.disabled=false;toast(e&&e.message||T('Не получилось'),true)});
    }
    else if(x==='signopen'){$('#over').hidden=true;openStart()}
    else if (x === 'awayx') $('#away').hidden = true;
    else if (x === 'eudq') {
      const u = b.dataset.u, off = euDq(u); if (!EUM || !amOwner) return;
      // снять — с подтверждением: второе нажатие в течение 4 секунд
      if (!off && b.dataset.y !== '1') { b.dataset.y = '1'; b.textContent = T('Точно снять? Нажми ещё раз'); setTimeout(() => { if (b.isConnected && b.dataset.y === '1') { b.dataset.y = ''; b.textContent = T('Снять с турнира'); } }, 4000); return; }
      submit('grant', { g: 'dq:' + u, on: !off }).then(r => { b.dataset.y = ''; if (r !== true) return; toast(off ? T('Игрок снова может играть в турнире') : T('Игрок снят, его страна свободна'), false, 4000); b.textContent = off ? T('Снять с турнира') : T('Вернуть в турнир'); });
    }
    else if (x === 'swap') { $('#away').hidden = true; panel=null;renderPanel();swapMode = true; openStart(); }
    else if (x === 'goback') { const h = homeIdx(); if (h) switchTo(h); }
    else if (x === 'awaygo') { $('#away').hidden = true; if (me) centerOn(me); }
    else if (x === 'pvback') { const was = pv; pv = 0; renderPreview(); setTimeout(() => { const e2 = $('#picks [data-pv="' + was + '"]'); if (e2) { e2.focus({ preventScroll: true }); e2.scrollIntoView({ block: 'center' }); } }, 0); }
    else if (x === 'lapse') openLapse();
    else if (x === 'news') { panel = null; renderPanel(); showNews(NEWS.slice(0, 5)); }
    else if (x === 'newseason') { if (LIVE) startNextSeason(false); else newSeason(); }
    else if (x === 'cergo') { const h = hall.get('s' + b.dataset.n); if (h && !cerCheck(h, true)) { $('#over').hidden = true; startCeremony(h, { replay: true }); } }
    else if (x === 'cerskip') { const h = hall.get('s' + b.dataset.n); if (h) cerPass(h); }
    else if (x === 'cer') { const h = hall.get('s' + b.dataset.n); if (h) { $('#over').hidden = true; startCeremony(h, { replay: true }); } }
    else if (x === 'firstseason') startNextSeason(false);
    else if (x === 'grant') grantSup(false);
    else if (x === 'revoke') grantSup(true);
    else if (x === 'closeover') $('#over').hidden = true;
    else if (x === 'cntoff') { cntOff = season ? season.n : 0; brkTick(); }
    else if (x === 'watch') { closeStart(); if (isObs()) { hideHUD(); renderObs(); } else showHUD(); }
    else if (x === 'bossswap') { if (!bossFree() && !(EUM && players.get(myPid)?.obs)) return toast(T('Сменить страну можно, когда идёт сезон'), true); panel = null; renderPanel(); GF.arm = false; GF.i = -1; godBar(); swapMode = 'boss'; openStart(); renderObs(); }
    else if (x === 'bossobs') goObs();
    else if (x === 'nextseason') {
      if(!amOwner)return;
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.firstChild.textContent = T('Точно? Карта сбросится у всех — нажми ещё раз'); return; }
      panel = null; renderPanel(); startNextSeason(true);
    }
    else if (x === 'invite') copyInvite(b);
    else if (x === 'copy') { try { navigator.clipboard.writeText(LIVE && me ? inviteUrl('copy') : location.href).then(() => toast(T('Ссылка скопирована — отправь друзьям')), () => toast(T('Не удалось скопировать: скопируй адрес страницы вручную'), true)); } catch (er) { toast(T('Не удалось скопировать: скопируй адрес страницы вручную'), true); } }
    else if (x === 'reset') {
      if(LIVE)return;
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.firstChild.textContent = T('Точно? Нажми ещё раз'); return; }
      resetUI();hideHUD();
      own = orig.slice(); resetCore(); indexCells(); cuts.clear(); cutChk.clear(); for (let i = 0; i < own.length; i++) pix(gimg, i, own[i]);
      logN = 0; paintsBy = []; snaps.length = 0; st = null; me = 0; panel = null;
      try { localStorage.removeItem(KEY); } catch (er) { /* */ }
      gridDirty = cellsDirty = myDirty = true; computeLabels(); renderPanel();
      for (const id of ['#me', '#energy', '#dock']) $(id).hidden = true;
      focusTick(true);renderSeason(); fitWorld(); openStart();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') { hotkey(e); return; }
    if (!$('#chestov').hidden) { closeChest(); return; }
    if (shieldArmed) { shieldArmed = false; cv.fx.style.cursor = ''; toast(T('Щит отменён')); return; }
    if (markArmed) { markArmed = ''; cv.fx.style.cursor = ''; renderMarkBtn(); return; }
    if (lapse) { if (stage.classList.contains('clean')) cleanMode(false); else closeLapse(); }
    else if (!$('#more').hidden || !$('#marks').hidden) closeMenus();
    else if (bombArmed||targetCell) { clearTarget(); }
    else if (panel) { panel = null; renderPanel(); }
    else if (!$('#start').hidden && pv) { const was = pv; pv = 0; renderPreview(); const e2 = $('#picks [data-pv="' + was + '"]'); if (e2) e2.focus({ preventScroll: true }); }
    else if (!$('#start').hidden && (me || (LIVE && season))) { closeStart(); showHUD(); }
  });
  // горячие клавиши: B — бомба, F — фокус, M — метка, H — домой, + и − — масштаб (по месту клавиши, работает и в русской раскладке)
  function hotkey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target; if (t && (t.closest('input,select,textarea,[contenteditable=true]'))) return;
    if (liveLoading||!W || !$('#over').hidden) return;
    const k2 = e.code, cx2 = view.x + view.w / 2, cy2 = view.y + vh() / 2;
    if (k2 === 'Equal' || k2 === 'NumpadAdd') { zoomAt(1.5, cx2, cy2); e.preventDefault(); return; }
    if (k2 === 'Minus' || k2 === 'NumpadSubtract') { zoomAt(1 / 1.5, cx2, cy2); e.preventDefault(); return; }
    if(keyAction(e))return;
    if (lapse) return;
    if (k2 === 'KeyH') { if (me) centerOn(me); else fitWorld(); }
    else if (k2 === 'KeyB') { if (me && st && !$('#energy').hidden) $('#bomb').click(); }
    else if (k2 === 'KeyF') { if (me) $('#zfocus').click(); }
    else if (k2 === 'KeyM') { if (!$('#zmark').hidden) $('#zmark').click(); }
    else return;
    e.preventDefault();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { markSeen(); save(); } else setTimeout(awayLive, 400); });
  window.addEventListener('pagehide', save);
  function renderAll() { renderMe(); renderSeason(); renderEnergy(); renderPanel(); req(); }
  // ---------- общая карта: все игроки красят один мир ----------
  // Ходы хранятся журналами: каждый игрок дописывает свои закраски в свои документы базы.
  // Карта у всех одна и та же — это все журналы, сложенные по времени: у клетки побеждает последняя закраска.
  const LIVE_REGEN = 15000, PAGE = 1500, LKEY = 'pixwar-live-v2';
  let BOT_DEF = 7; // во сколько раз защитник медленнее игрока
  let LIVE = false, db = null, room = null, usr = null, uid = null, devId = '', myPid = '', canWrite = true, amOwner = false, wroteOk = false, canEmit = true;
  let season = null, seasonUnsub = null, subs = [], lastT = null, lost = [], liveLoading = false, gotLog = false, gotPl = false, loadTimer = 0, overFor = 0;
  let recT = new Uint32Array(8192), recE = new Uint32Array(8192), recN = 0;
  const docSeen = new Map(), players = new Map(), names = new Map(), statU = new Map();
  let realOn = new Int32Array(1), viewers = 0, onlineU = new Set(), myW = null, botW = null, isHost = false, hostKey = '', botAcc = null, sentP = -1, invN = 0, quotaSaid = false;
  const safeId = s => ('u' + String(s).replace(/[^A-Za-z0-9_\-~:@+]/g, '_')).slice(0, 80);
  const rnd = n => { let s = ''; const a = 'abcdefghijkmnpqrstuvwxyz23456789'; for (let q = 0; q < n; q++) s += a[(Math.random() * a.length) | 0]; return s; };
  const sPath = () => 'seasonsV2/' + season.n;
  const seasonActive = () => !!season&&!sealed && Date.now() < season.start + SEASON;
  const wait = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
  async function connectCaps() {
    if(new URLSearchParams(location.search).get('demo')==='1')return false;
    try { devId = localStorage.getItem('pixwar-dev') || ''; if (!devId) { devId = rnd(12); localStorage.setItem('pixwar-dev', devId); } } catch (e) { devId = devId || rnd(12); }
    const cl = window.claude; if (!cl || typeof cl.use !== 'function') return false;
    db = await wait(cl.use('db'), 10000); if (!db) return null;
    [usr, room] = await Promise.all([wait(cl.use('user'), 5000), wait(cl.use('room'), 5000)]);
    if (usr) {
      try { uid = await wait(usr.id(), 4000); } catch (e) { uid = null; }
      try { amOwner = !!(await wait(usr.isOwner(), 4000)); } catch (e) { amOwner = false; }
      try { if ((await wait(usr.can('data.write'), 4000)) !== true) canWrite = false; } catch (e) { canWrite=false; }
    }
    if(!uid)canWrite=false;
    myPid = safeId(uid || devId); hostKey = myPid + '-' + rnd(5);
    return true;
  }
  function showLoad(t) { const el = $('#load'); el.textContent = t; el.hidden = false; }
  function noSeason() {
    season = null; $('#load').hidden = true; me = 0; hideHUD(); renderSeason(); openStart();
  }
  function setMe(ci, fly) {
    setTimeout(folkCue, 0);
    me = ci; myDirty = true; st.me = C[ci].id;
    closeStart(); showHUD(); capTick(true); focusTick(true); renderMarkBtn(); renderFocusBtn();
    if(room?.presence)try{Promise.resolve(room.presence({c:ci})).catch(()=>{})}catch{}
    computeLabels(); renderAll(); if (fly) centerOn(me, 900);
  }
  function hideHUD() { $('#tactics').hidden=true;$('#me').hidden = true; $('#energy').hidden = true; $('#dock').hidden = !(LIVE && season); $('#legend').hidden = true; }
  // Ники игроков. Запрос, пришедший во время другого, не теряем — повторим сразу после него; не загрузился ник — пробуем ещё, всё реже.
  let namesBusy = false, namesAgain = false, namesT = 0; const nameMiss = new Map();
  async function refreshNames() {
    if (!usr) return;
    if (namesBusy) { namesAgain = true; return; }
    clearTimeout(namesT);
    const all = [...players.values()].filter(p=>!p.anon).map(p=>p.u), now = Date.now();
    for (const s of sups.values()) all.push(s.u);
    for (const v of Object.values(euL)) if (Array.isArray(v)) all.push(v[0]); // кто занял страны в турнире
    for (const h of hall.values()) for (const r of h.pl) if (Array.isArray(r)) all.push(r[0]); if (BOSS()) all.push(BOSS());
    const lack = [...new Set(all.filter(u => typeof u === 'string' && u && !names.get(u)))], due = lack.filter(u => !(nameMiss.get(u)?.next > now)), ids = due.slice(0, 200);
    if (ids.length) {
      namesBusy = true; let ps = null, got = false;
      try { ps = await wait(usr.profiles(ids), 7000); } catch (e) { /* без имён */ }
      for (const id of ids) {
        const n = (ps && ps[id] && ps[id].name) || '';
        if (n) { names.set(id, n); nameMiss.delete(id); got = true; }
        else { const k = (nameMiss.get(id)?.k || 0) + 1; nameMiss.set(id, { k, next: Date.now() + Math.min(600000, 4000 * 3 ** (k - 1)) }); }
      }
      namesBusy = false;
      if (got) {
        if (panel === 'rank' || panel === 'sup') renderPanel();
        if (panel === 'admin') adminNames();
        if (!$('#start').hidden) renderStartX();
        if (euV === 'pick') euDraw();
      }
    }
    if (namesAgain || due.length > ids.length) { namesAgain = false; refreshNames(); return; }
    let next = Infinity; for (const u of lack) if (!names.get(u) && nameMiss.has(u)) next = Math.min(next, nameMiss.get(u).next);
    if (next < Infinity) namesT = setTimeout(refreshNames, Math.max(500, next - Date.now()));
  }
  // в админке меняем только подписи: выбранные страны и галочки остаются как были
  const adminRow = p => publicName(p.u, T('Игрок')) + ' — ' + (p.obs ? T('Наблюдатель') : C[p.ci].n);
  function adminNames() { for (const el of document.querySelectorAll('#sbody [data-apid]')) { const p = players.get(el.dataset.apid); if (p) el.textContent = adminRow(p); } }
  const nameOf = p => publicName(p.u);
  function countPeers(peers) {
    realOn = new Int32Array(N + 1); viewers = 0; onlineU = new Set();
    const seen = new Set(), seenV = new Set();
    for (const p of peers || []) {
      if (!p || p.kind !== 'viewer') continue;
      const key = p.by || p.peer; if (p.by) onlineU.add(p.by);
      if (!seenV.has(key)) { seenV.add(key); viewers++; }
      const c = p.presence && p.presence.c;
      if (Number.isInteger(c) && c >= 1 && c <= N && !seen.has(key)) { seen.add(key); realOn[c]++; }
    }
    try { if (season) { renderSeason(); renderMe(); } req(); } catch (e) { /* */ }
  }
  const playersNow = c => (realOn[c] || 0) + (c === me && !(realOn[c] > 0) ? 1 : 0);
  // само окно итогов открывается один раз; потом итоги — по кнопке на плашке
  function overAuto() {
    if (EUM) { overFor = season.n; if (euHall) euShow(true); return; }
    let was = 0; try { was = Number(localStorage.getItem('pixwar-over')) || 0; } catch (e) { /* */ }
    if (was >= season.n || playedIn(hall.get('s' + season.n)) && B && Array.isArray(B.cer) && B.cer.includes(season.n)) { overFor = season.n; return; }
    seasonOverLive();
  }
  function seasonOverLive() {
    if (EUM) { euShow(true); return; }
    overFor = season.n; try { localStorage.setItem('pixwar-over', season.n); } catch (e) { /* */ }
    clearTarget();closeStart();tacticalStatus();
    const rk = ranking(), top = rk.slice(0, 10), place = me ? rk.indexOf(me) + 1 : 0;
    const nx = nextSeasonAt(), hh = hall.get('s' + season.n);
    $('#overc').innerHTML = '<h2 id="oh" class="stamp"><b>' + esc(T('Итоги сезона ') + season.n) + '</b></h2>' + awardsHtml(awardData()) +
      (nx ? '<p class="cnn row"><span>' + esc(T('Сезон ') + (season.n + 1) + T(' начнётся через')) + '</span><strong data-cd>' + cdTxt(nx - Date.now()) + '</strong></p>' : '') +
      (me ? '<p>' + esc(C[me].n) + ': ' + ord(place) + T(' место. Ты закрасил ') + fmt(st.stats.painted) + ' ' + plural(st.stats.painted, T('клетку'), T('клетки'), T('клеток')) + '.</p>' : '') +
      '<div class="sbody" style="padding:0;overflow:auto">' + rankTable(top) + '</div>' +
      T('<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" class="btn gold" data-x="lapse">Смотреть таймлапс</button>') +
      (hh ? '<button type="button" class="btn" data-x="cer" data-n="' + season.n + '">' + esc(T('Смотреть церемонию')) + '</button>' : '') +
      (signOpen() && canWrite ? '<button type="button" class="btn gold" data-x="signopen">' + esc(T('Записаться на сезон ') + (season.n + 1)) + '</button>' : '') +
      (canWrite&&amOwner ? T('<button type="button" class="btn" data-x="newseason">Начать сезон ') + (season.n + 1) + '</button>' : '') + T('<button type="button" class="btn" data-x="closeover">Закрыть</button></div>');
    $('#over').hidden = false;
  }
  // ---------- торжество конца сезона ----------
  // Церемония по шагам: горн и штамп, таймлапс сезона, номинации по одной с салютом, «Достойны упоминания»,
  // личный наградной лист (картинкой 9:16) и награды. Видят все, кто играл в сезоне, — один раз, сразу или при следующем входе.
  // Через 48 часов после конца (или в назначенный час) следующий сезон начинается сам: его начало считается по записи зала славы, одинаково у всех.
  const BREAK = 48 * 36e5;
  // начало следующего сезона: через 48 часов после конца либо в час, который назначил создатель (PIXWAR_NEXT в config.js)
  const sNm = n => n === EU_N ? T('Битва за Европу') : T('Сезон ') + n;
  const nextAt = (n, end) => { if (n === EU_N) return Math.max(EU_T2, end); const t = window.PIXWAR_NEXT && Number(window.PIXWAR_NEXT[n]); return t > end ? t : end + BREAK; };
  const NOMS = [
    ['imp', T('Империя'), T('больше всех клеток'), '#B8911C', x => fmt(x) + ' ' + plural(x, T('клетка'), T('клетки'), T('клеток'))],
    ['exp', T('Экспансия'), T('больше всех чужой земли'), '#B8322A', x => fmt(x) + ' ' + plural(x, T('клетка'), T('клетки'), T('клеток'))],
    ['pro', T('Прорыв'), T('рост от старта'), '#2457A6', x => pct(x)]
  ];
  let CER = null, chaining = false;
  const cidOf = id => C.findIndex(x => x && x.id === id);
  const leftTxt = ms => { const m = Math.max(1, Math.ceil(ms / 6e4)), h = Math.floor(m / 60); return h ? h + T(' ч ') + (m % 60) + T(' мин') : m + T(' мин'); };
  function nextSeasonAt() { const h = season && hall.get('s' + season.n); return LIVE && sealed && h && h.end ? nextAt(h.n, h.end) : 0; }
  // ---------- перерыв между сезонами: всем сразу видно, что сезон окончен, итоги считаются и сколько ждать ----------
  function pauseInfo() {
    if (!LIVE || !season) return null; const h = hall.get('s' + season.n), end = h && h.end || season.start + SEASON, now = Date.now(); if (now < end) return null;
    const next = nextAt(season.n, end); if (now >= next) return null; return { n: season.n, next, wait: !(sealed && !liveLoading && h) };
  }
  const spinHtml = '<i class="bspin" aria-hidden="true"></i>';
  let cntOff = 0, cntOn = false, brkKey = '';
  function brkTick() {
    const b = pauseInfo(), el = $('#brk'), box = $('#cnt'), busy = !!lapse || !!CER || !$('#cer').hidden;
    // окно: пока итоги считаются, его видят все; закрыл — остаётся плашка
    const on = !!b && b.wait && cntOff !== b.n && !busy;
    if (on !== cntOn) {
      cntOn = on; box.hidden = !on;
      if (on) { $('#cntc').innerHTML = '<h2 id="cnth" class="stamp"><b>' + esc(EUM ? T('Битва за Европу окончена') : T('Сезон ') + b.n + T(' окончен')) + '</b></h2><p class="cnw" role="status">' + spinHtml + '<b>' + esc(T('Подсчитываем результаты…')) + '</b></p><p class="mute">' + esc(T('Обычно меньше минуты. Итоги и награды откроются сами.')) + '</p><p class="cnn"><span>' + esc(EUM ? T('Карта мира вернётся через') : T('Сезон ') + (b.n + 1) + T(' начнётся через')) + '</span><strong data-cd></strong></p><button type="button" class="btn" data-x="cntoff">' + esc(T('Смотреть карту')) + '</button>'; if (seasonSeen && document.hasFocus() && !document.querySelector('.nbox,[role=dialog]:focus-within')) box.querySelector('button').focus({ preventScroll: true }); }
    }
    const key = !b || on || busy || !$('#start').hidden || !$('#over').hidden ? '' : [b.n, b.wait, euOn(), signOpen() && canWrite, (mySign() || {}).c].join();
    if (key !== brkKey) {
      brkKey = key; el.hidden = !key; stage.classList.toggle('hasbrk', !!key);
      if (key) el.innerHTML = '<div class="bkh"><span><b>' + esc(EUM ? T('Битва за Европу окончена') : T('Сезон ') + b.n + T(' окончен')) + '</b><i>' + (b.wait ? spinHtml + esc(T('Подсчитываем результаты…')) : esc(EUM ? T('до карты мира') : T('до сезона ') + (b.n + 1))) + '</i></span><strong data-cd></strong></div>' + (b.wait ? '' : '<div class="bkb"><button type="button" data-act="results">' + esc(T('Итоги')) + '</button>' + (euOn() ? '<button type="button" data-x="eu">' + esc(T('Битва за Европу')) + '</button>' : '') + (signOpen() && canWrite ? '<button type="button" data-x="signopen">' + (mySign() ? flagBig(cidOf(mySign().c), 12) + ' ' + esc(C[cidOf(mySign().c)].n + ' · ' + T('Сменить')) : esc(T('Записаться на сезон ') + (b.n + 1))) + '</button>' : '') + '</div>');
    }
    const line = b && EUM ? T('Битва за Европу окончена') + '. ' + T('Карта мира вернётся через') + ' ' : b ? T('Сезон ') + b.n + T(' окончен') + (b.wait ? T(', подсчитываем результаты') : '') + '. ' + T('Сезон ') + (b.n + 1) + T(' начнётся через ') : '', cd = b ? cdTxt(b.next - Date.now()) : '';
    for (const x of document.querySelectorAll('[data-cd]')) if (x.textContent !== cd) x.textContent = cd;
    for (const x of document.querySelectorAll('[data-brk]')) { if (x.hidden === !!b) x.hidden = !b; const v = b ? line + cd : ''; if (x.textContent !== v) x.textContent = v; }
  }
  setInterval(brkTick, 500);
  function chainCheck() {
    if (EUM || !LIVE || !season || !sealed || liveLoading || CER || chaining) return;
    const h = hall.get('s' + season.n); if (!h || !h.end || Date.now() < nextAt(h.n, h.end)) return;
    chaining = true;
    const old = season.n, d = { n: old + 1, start: nextAt(h.n, h.end), shopRules: 1, profiles: (euHall && old === EU_N0 && euHall.profiles || h.profiles) || '{}', own: season.owner || '' };
    try { enterSeason(d); } finally { chaining = false; }
    if (amOwner && canWrite) persistChain(d, old);
  }
  async function persistChain(d, old) {
    try {
      const ref = db.doc('game/pixelV2'), lock = await ref.acquire({ holder: hostKey, ttlMs: 15000 }); if (!lock?.acquired) return;
      const q = await ref.get(); if ((q.exists ? q.data().n : 0) === old) await ref.set(d);
    } catch (e) { /* следующий вход повторит */ }
  }
  // данные церемонии из записи зала славы
  // тройка игроков и тройка стран: за первый сезон — как было объявлено, со второго втрое меньше
  const podCoin = (n, k) => (n >= 2 ? [70, 40, 25] : [200, 120, 80])[k] || 0, landCoin = (n, k) => (n >= 2 ? [35, 20, 10] : [100, 60, 30])[k] || 0;
  function cerFor(h) {
    const aw = [];
    for (const [k, t, d, col, f] of NOMS) {
      const r = h.aw && h.aw[k]; if (!Array.isArray(r) || typeof r[0] !== 'string' || !r[0] || !(Number(r[1]) > 0)) continue;
      const c = cidOf(r[0]); if (c < 1) continue;
      aw.push({ k, t, d, col, c, v: f(Number(r[1])), tops: Array.isArray(r[2]) ? r[2].filter(x => Array.isArray(x) && typeof x[0] === 'string').slice(0, 3) : [] });
    }
    if (!aw.length && h.win && cidOf(h.win) > 0) aw.push({ k: 'imp', t: NOMS[0][1], d: NOMS[0][2], col: NOMS[0][3], c: cidOf(h.win), v: NOMS[0][4](Number(h.cells) || 0), tops: [] });
    const hm = [], ok = r => Array.isArray(r) && typeof r[0] === 'string' && Number(r[2]) > 0, M = h.hm || {};
    if (ok(M.don) && DONS[M.don[2]]) hm.push([T('Самый большой донат'), M.don, DONS[M.don[2]].n]);
    if (ok(M.ses)) hm.push([T('Самый долгий сеанс'), M.ses, hdur(Number(M.ses[2]))]);
    if (ok(M.cells)) hm.push([T('Больше всех закрасил'), M.cells, fmt(Number(M.cells[2]))]);
    if (ok(M.city)) hm.push([T('Решающие удары по городам'), M.city, fmt(Number(M.city[2]))]);
    const pl = Array.isArray(h.pl) ? h.pl.filter(r => Array.isArray(r) && typeof r[0] === 'string') : [];
    const pod = pl.filter(r => Number(r[2]) > 0 || Number(r[6]) > 0).slice(0, 5).map((r, i) => ({ u: r[0], c: Math.max(0, cidOf(r[1])), n: Number(r[6]) || Number(r[2]) || 0, pt: !(Number(r[6]) > 0), coins: podCoin(h.n, i) }));
    const k = uid ? pl.findIndex(r => r[0] === uid) : -1;
    let mine = null;
    if (k >= 0) {
      const r = pl[k], c = cidOf(r[1]), p = season && season.n === h.n ? players.get(myPid) : null;
      let painted = Number(r[6]) || (p && p.stats.painted) || 0, city = Number(r[7]) || (p && p.stats.city) || 0, best = 0, bestD = '', sum = 0;
      if (B && B.h) for (const d in B.h) {
        const t = Date.parse(d + 'T12:00:00Z'); if (!(t >= h.start - 12 * 36e5 && t <= h.end + 12 * 36e5)) continue;
        const v = Number(B.h[d][0]) || 0; sum += v; if (v > best) { best = v; bestD = d; }
      }
      if (!painted) painted = sum;
      let cplace = h.cr && Number(h.cr[r[1]]) || 0;
      if (!cplace && Array.isArray(h.top)) cplace = h.top.findIndex(x => Array.isArray(x) && x[0] === r[1]) + 1;
      if (!cplace && season && season.n === h.n && c > 0) cplace = ranking().indexOf(c) + 1;
      mine = { c, pts: Number(r[2]) || 0, cap: Number(r[3]) || 0, ret: Number(r[4]) || 0, painted, city, best, bestD, place: k + 1, of: pl.length, cplace, rw: B && B.rw ? B.rw['v2:' + h.n] || null : null };
    }
    return { n: h.n, start: h.start, end: h.end, aw, hm, pod, mine, pl: pl.length, nc: new Set(pl.map(r => r[1])).size, h };
  }
  // создатель игры вне зачёта: его строку из итогов убираем при чтении, следующие игроки поднимаются на место выше
  function noBoss(h) {
    const u = BOSS(); if (!u || h.v1) return h; const k = h.pl.findIndex(r => Array.isArray(r) && r[0] === u); if (k >= 0) { h.boss = h.pl[k]; h.pl = h.pl.filter((_, n) => n !== k); }
    if (h.aw) for (const x in h.aw) if (Array.isArray(h.aw[x]) && Array.isArray(h.aw[x][2])) h.aw[x][2] = h.aw[x][2].filter(r => !Array.isArray(r) || r[0] !== u);
    const M = h.hm, top = n => { let b = null; for (const r of h.pl) if (Array.isArray(r) && Number(r[n]) > 0 && (!b || Number(r[n]) > Number(b[n]))) b = r; return b ? [b[0], b[1], Number(b[n])] : null; };
    if (M) for (const [x, n] of [['cells', 6], ['city', 7], ['ses', 0], ['don', 0]]) if (Array.isArray(M[x]) && M[x][0] === u) M[x] = n ? top(n) : null;
    return h;
  }
  const FIX = window.PIXWAR_FIX || {};
  const cerWanted = h => !!h && h.end > Date.now() - 14 * KDAY && !(B && Array.isArray(B.cer) && B.cer.includes(h.n));
  const playedIn = h => !!(uid && h && Array.isArray(h.pl) && (h.boss && h.boss[0] === uid || h.pl.some(r => Array.isArray(r) && r[0] === uid)));
  // кому и когда показать: один раз каждому, кто играл; старше двух недель — молча отмечаем
  // церемония начинается только по нажатию: сначала приглашение без имён и мест, чтобы не раскрыть итоги раньше времени
  let cerInv = 0;
  function cerInvite(h) {
    if (cerInv === h.n) return true; cerInv = h.n; overFor = season ? season.n : overFor; closeStart(); clearTarget();
    const nx = nextSeasonAt();
    $('#overc').innerHTML = '<h2 id="oh" class="stamp"><b>' + esc(T('Итоги сезона ') + h.n) + '</b></h2><p class="inv1">' + esc(T('Всё подсчитано')) + '</p><p class="mute inv2">' + esc(sealed && season && season.n === h.n ? T('Таймлапс сезона, номинации, лучшие игроки и твоя награда.') : T('Номинации, лучшие игроки и твоя награда.')) + '</p>' +
      '<div class="invb"><button type="button" class="btn gold" data-x="cergo" data-n="' + h.n + '">' + esc(T('Смотреть церемонию')) + '</button><button type="button" class="btn" data-x="cerskip" data-n="' + h.n + '">' + esc(T('Сразу к итогам')) + '</button></div>' +
      (nx ? '<p class="cnn row"><span>' + esc(T('Сезон ') + (season.n + 1) + T(' начнётся через')) + '</span><strong data-cd>' + cdTxt(nx - Date.now()) + '</strong></p>' : '');
    $('#over').hidden = false; $('#overc').querySelector('[data-x=cergo]').focus({ preventScroll: true }); return true;
  }
  function cerPass(h) {
    seasonRewards(h); if (B && Array.isArray(B.cer) && !B.cer.includes(h.n)) { B.cer.push(h.n); bagTouch(); }
    if (LIVE && sealed && season.n === h.n) seasonOverLive(); else { $('#over').hidden = true; toast(T('Итоги — в «Рейтинг» → «Зал славы»'), false, 5000); setTimeout(chainCheck, 400); }
  }
  function cerCheck(h0, go) {
    if (EUM) return false;
    if (!LIVE || !B || !bagReady || !uid || CER || OPN || opnWait || liveLoading) return false;
    if (!Array.isArray(B.cer)) B.cer = [];
    const list = (h0 ? [h0] : [...hall.values()]).filter(h => h && h.n >= 1 && !(h.v1 && h.early) && playedIn(h) && !B.cer.includes(h.n)).sort((a, b) => b.n - a.n);
    if (!list.length) return false;
    let ch = false;
    for (const h of list.slice(1)) if (!B.cer.includes(h.n)) { B.cer.push(h.n); ch = true; }
    const h = list[0];
    if (h.end < Date.now() - 14 * KDAY) { B.cer.push(h.n); bagTouch(); return false; }
    if (!go) return cerInvite(h);
    seasonRewards(h);
    B.cer.push(h.n); bagTouch();
    startCeremony(h, { fresh: true });
    return true;
  }
  const medalSvg = (col, inner) => '<svg class="cmedal" viewBox="0 0 120 156" aria-hidden="true"><path d="M30 0h26l12 44H44z" fill="' + col + '"/><path d="M90 0H64L52 44h24z" fill="' + col + '" style="filter:brightness(.8)"/><path d="M41 0h9M70 0h9" stroke="#F6F1DF" stroke-width="3"/>' +
    '<circle cx="60" cy="98" r="48" fill="#F6F1DF" stroke="#1D2224" stroke-width="3.5"/><circle cx="60" cy="98" r="39" fill="none" stroke="' + col + '" stroke-width="6"/>' + inner + '</svg>';
  const starP = '<path d="M60 70l8.2 16.6 18.3 2.7-13.2 12.9 3.1 18.2L60 111.8l-16.4 8.6 3.1-18.2-13.2-12.9 18.3-2.7z" fill="#1D2224"/>';
  const ordMedal = (k, n) => { const x = NOMS.find(o => o[0] === k); return x ? medalSvg(x[3], starP) : medalSvg('#5A3E9E', '<text x="60" y="113" text-anchor="middle" font-family="Osifont, sans-serif" font-size="' + (n > 99 ? 30 : 42) + '" fill="#1D2224">' + n + '</text>'); };
  const ordName = (k, n) => { const x = NOMS.find(o => o[0] === k); return x ? T('Орден «') + x[1] + T('» · сезон ') + n : T('Участник сезона ') + n; };
  const flagBig = (c, h) => c > 0 && hasFlag(c) ? flagImg(c, h) : '<span class="cerfsw" style="background:' + (C[c] ? C[c].col : '#999') + ';width:' + Math.round(h * 1.5) + 'px;height:' + h + 'px"></span>';
  function startCeremony(h, opt) {
    if (LIVE && recMiss && season && season.n === h.n && sealed) { withRec(() => startCeremony(h, opt)); return; }
    if (!h || CER) return;
    const D = cerFor(h);
    closeMenus(); clearTarget(); $('#away').hidden = true; $('#news').hidden = true; $('#over').hidden = true; $('#cstamp').hidden = true;
    if (panel) { panel = null; renderPanel(); }
    if (!$('#chestov').hidden) closeChest();
    const live = LIVE && season && season.n === h.n && sealed && recN > 0;
    const steps = ['open']; D.aw.forEach((_, i) => steps.push('aw' + i)); if (D.pod.length) steps.push('pod'); if (D.hm.length) steps.push('hm'); if (D.mine) steps.push('me'); steps.push('end');
    CER = { D, steps, i: -1, timers: [], live, opt: opt || {}, dl: null };
    try { if (window.claude && typeof window.claude.use === 'function') CER.dl = window.claude.use('downloads').catch(() => null); } catch (e) { CER.dl = null; }
    const el = $('#cer');
    el.innerHTML = '<canvas class="cfx" aria-hidden="true"></canvas><div class="cbar"><span class="ctag">' + esc(T('Пиксельная война · сезон ') + h.n) + '</span><button type="button" class="cskip" data-cer="skip">' + esc(T('Пропустить')) + '</button></div>' +
      '<div class="cday" hidden></div><div class="cstage" aria-live="polite"></div><div class="cfoot"><span class="cdots">' + steps.map(() => '<i></i>').join('') + '</span><span class="chint">' + esc(T('Нажми, чтобы продолжить')) + '</span></div>';
    el.setAttribute('aria-label', T('Итоги сезона ') + h.n); el.hidden = false; el.className = ''; stage.classList.add('cering');
    fxInit(el.querySelector('.cfx'));
    if (live) {
      openLapse(); const L = lapse; L.cer = true; clearTimeout(L.titleT); $('#ltitle').hidden = true; L.hold = 0; L.play = false;
      $('#lapsebar').hidden = true; $('#lbox').hidden = true; $('#credits').hidden = true;
      L.speed = Math.max(1, Math.max(3000, Math.min(24000, L.end * 350)) / 11000);
    } else fitWorld(600);
    cerNext();
  }
  const cerLater = (f, ms) => { if (CER) CER.timers.push(setTimeout(() => { if (CER) f(); }, ms)); };
  function cerClear() { if (!CER) return; for (const t of CER.timers) clearTimeout(t); CER.timers = []; clearInterval(CER.tick); clearTimeout(CER.endT); CER.endT = 0; }
  function cerNext() {
    if (!CER) return; cerClear();
    CER.i = Math.min(CER.i + 1, CER.steps.length - 1);
    cerShow(CER.steps[CER.i]);
  }
  function cerSkip() { if (!CER) return; cerClear(); CER.i = CER.steps.indexOf(CER.D.mine ? 'me' : 'end') - 1; if (lapse && lapse.cer) { lapse.play = false; lapseTo(lapse.end); } cerNext(); }
  function cerShow(s) {
    const el = $('#cer'), st0 = el.querySelector('.cstage'), D = CER.D;
    el.querySelectorAll('.cdots i').forEach((d, k) => d.classList.toggle('on', k <= CER.i));
    el.dataset.step = s.replace(/\d+$/, ''); st0.className = 'cstage'; el.querySelector('.cday').hidden = true;
    el.querySelector('.chint').hidden = s === 'me' || s === 'end';
    if (s === 'open') {
      el.classList.remove('dim');
      const paints = CER.live ? lapse.end : 0;
      st0.innerHTML = '<div class="cop cin"><div class="stamp"><b>' + esc(T('Сезон ') + D.n) + '</b><span>' + esc(dmy(D.start) + ' — ' + dmy(D.end)) + '</span></div><p class="csum">' +
        esc(fmt(D.pl) + ' ' + plural(D.pl, T('игрок'), T('игрока'), T('игроков')) + ' · ' + fmt(D.nc) + ' ' + plural(D.nc, T('страна'), T('страны'), T('стран')) + (paints ? ' · ' + fmt(paints) + ' ' + plural(paints, T('закраска'), T('закраски'), T('закрасок')) : '')) + '</p></div>';
      SFX.fanfare(); cerLater(() => SFX.stamp(), 160);
      if (CER.live) {
        cerLater(() => {
          const op = st0.querySelector('.cop'); if (op) { op.classList.remove('cin'); void op.offsetWidth; op.classList.add('up'); } const L = lapse; if (!L) return;
          L.play = true; L.hold = 0; L.last = performance.now(); req();
          const day = el.querySelector('.cday'); day.hidden = false;
          CER.tick = setInterval(() => {
            if (!CER || !lapse) return; day.textContent = (lapseTime(lapse.pos) || T('Начало сезона')).replace(/ · .*$/, '');
            if (lapse.pos >= lapse.end && !lapse.play && !CER.endT) CER.endT = setTimeout(() => { if (CER) { CER.endT = 0; cerNext(); } }, 1300);
          }, 120);
        }, 2000);
      } else cerLater(cerNext, 3800);
      return;
    }
    el.classList.add('dim');
    if (s.startsWith('aw')) {
      const a = D.aw[+s.slice(2)];
      st0.classList.add('low');
      st0.innerHTML = '<div class="cnpre cin"><span>' + esc(T('Номинация')) + '</span><b>' + esc(a.t) + '</b><em>' + esc(a.d) + '</em></div>';
      SFX.roll();
      if (CER.live && cellsOf[a.c].length) centerOn(a.c, 900, { l: 0, b: CH * 0.5 });
      cerLater(() => {
        const tops = a.tops.length ? '<ol class="cawt">' + a.tops.map(x => '<li>' + nameHtml(x[0]) + (Number(x[1]) > 0 ? ' <span>· ' + fmt(Number(x[1])) + ' ' + plural(Number(x[1]), T('очко'), T('очка'), T('очков')) + '</span>' : '') + '</li>').join('') + '</ol>' : '';
        st0.innerHTML = '<div class="cawd cin" style="--nc:' + a.col + '">' + medalSvg(a.col, starP) + '<div class="cawh"><span>' + esc(T('Номинация')) + '</span><b>' + esc(a.t) + '</b><em>' + esc(a.d) + '</em></div>' +
          '<div class="cawc">' + flagBig(a.c, 46) + '<b>' + esc(C[a.c].n) + '</b></div><div class="cawv">' + esc(a.v) + '</div>' + (tops ? '<p class="cawl">' + esc(T('Лучшие игроки страны')) + '</p>' + tops : '') + '</div>';
        SFX.stamp(); cerLater(() => SFX.fanfare(), 120);
        const p = cerSpot(a.c); fxBurst(p[0], p[1], [a.col, C[a.c].col, '#B8322A', '#2457A6']); cerLater(() => fxBurst(p[0] + 70, p[1] - 30, [C[a.c].col, '#B8911C']), 380); cerLater(() => fxBurst(p[0] - 80, p[1] - 10, ['#2E7D4F', a.col]), 720);
        fxConfetti(60, C[a.c].col);
        cerLater(cerNext, 5600);
      }, 1250);
      return;
    }
    if (s === 'pod') { podShow(st0, D); return; }
    if (s === 'hm') {
      st0.innerHTML = '<div class="chm"><h3 class="cin">' + esc(T('Достойны упоминания')) + '</h3><div class="chmg">' + D.hm.map(([t, r, v], k) => {
        const c = cidOf(r[1]);
        return '<div class="chmc cin" style="animation-delay:' + (0.35 + k * 0.45).toFixed(2) + 's"><span class="t">' + esc(t) + '</span><b>' + nameHtml(r[0]) + '</b><span class="c">' + (c > 0 ? flagBig(c, 12) + ' ' + esc(C[c].n) : '') + '</span><em>' + esc(v) + '</em></div>';
      }).join('') + '</div></div>';
      D.hm.forEach((_, k) => cerLater(() => SFX.stamp(), 380 + k * 450));
      cerLater(cerNext, 2600 + D.hm.length * 450 + 2600);
      return;
    }
    if (s === 'me') {
      const m = D.mine;
      st0.innerHTML = sheetHtml(D) + '<div class="cbtns cin" style="animation-delay:.5s"><button type="button" class="btn gold" data-cer="png">' + esc(T('Сохранить картинку')) + '</button><button type="button" class="btn" data-cer="next">' + esc(T('Дальше')) + '</button></div>';
      cerLater(() => SFX.stamp(), 700); if (m.rw && m.rw.ord) m.rw.ord.forEach((_, k) => cerLater(() => SFX.stamp(), 1000 + k * 260));
      return;
    }
    // финал: награды, отсчёт до нового сезона
    const rw = D.mine && D.mine.rw && !CER.opt.replay ? D.mine.rw : null, nx = nextSeasonAt(), own = LIVE && season && season.n === D.n && sealed;
    let h = '<div class="cend cin"><h3>' + esc(rw ? T('Награды за сезон ') + D.n : T('Сезон ') + D.n + T(' в Зале славы')) + '</h3>';
    if (rw) {
      h += '<div class="cmeds">' + (rw.ord || []).map(k => '<figure>' + ordMedal(k, D.n) + '<figcaption>' + esc(ordName(k, D.n)) + '</figcaption></figure>').join('') + '</div><ul class="crw">' +
        (rw.coins ? '<li>' + COIN + ' <b>+' + fmt(rw.coins) + '</b> ' + esc(plural(rw.coins, T('жетон'), T('жетона'), T('жетонов'))) + '</li>' : '') +
        (rw.s ? '<li><i class="cbx" style="--cc:' + CHESTS.s.col + '"></i> ' + esc(CHESTS.s.n) + ' × ' + rw.s + '</li>' : '') +
        (rw.g ? '<li><i class="cbx" style="--cc:' + CHESTS.g.col + '"></i> ' + esc(CHESTS.g.n) + ' × ' + rw.g + '</li>' : '') + '</ul>';
    }
    h += '<p class="cnext">' + (own && nx ? esc(T('Сезон ') + (D.n + 1) + T(' начнётся сам через ')) + '<b data-cleft>' + esc(leftTxt(nx - Date.now())) + '</b>' : season && season.n > D.n ? esc(T('Сезон ') + season.n + T(' уже идёт — вперёд, за свою страну!')) : '') + '</p>';
    h += '<div class="cbtns">' + (signOpen() && canWrite && signNext() === D.n + 1 && !mySign() ? '<button type="button" class="btn gold" data-cer="sign">' + esc(T('Записаться на сезон ') + (D.n + 1)) + '</button>' : '') + (rw && B && B.ch.s > 0 ? '<button type="button" class="btn gold" data-cer="chest">' + esc(T('Вскрыть посылку')) + '</button>' : '') +
      (own && canWrite && amOwner ? '<button type="button" class="btn" data-cer="newseason">' + esc(T('Начать сезон ') + (D.n + 1) + T(' сейчас')) + '</button>' : '') +
      '<button type="button" class="btn' + (rw && B && B.ch.s > 0 ? '' : ' gold') + '" data-cer="close">' + esc(T('Закрыть')) + '</button></div></div>';
    st0.innerHTML = h;
    SFX.fanfare(); fxConfetti(90); const w = FX.w || CW, hh = FX.h || CH;
    cerLater(() => fxBurst(w * 0.25, hh * 0.25, ['#B8911C', '#B8322A']), 300); cerLater(() => fxBurst(w * 0.75, hh * 0.22, ['#2457A6', '#2E7D4F']), 700);
    if (own && nx) CER.tick = setInterval(() => { const b = $('#cer [data-cleft]'); if (b) b.textContent = leftTxt(nx - Date.now()); }, 1000);
  }
  // где на экране страна: центр её главного куска
  function cerSpot(c) {
    const w = FX.w || CW, h = FX.h || CH;
    if (!CER || !CER.live || !cellsOf[c].length) return [w / 2, h * 0.3];
    const list = mainCells(c); let x = 0, y = 0; for (const i of list) { const p = xyOf(i); x += p[0]; y += p[1]; }
    const px = sx(x / list.length + S / 2), py = sy(y / list.length + S / 2);
    return [Math.max(40, Math.min(w - 40, px)), Math.max(60, Math.min(h * 0.55, py))];
  }
  // ---------- пьедестал: лучшие игроки сезона выходят по одному, с третьего места ----------
  const podUnit = q => q.pt ? plural(q.n, T('очко'), T('очка'), T('очков')) : plural(q.n, T('клетка'), T('клетки'), T('клеток'));
  function podShow(st0, D) {
    const P = D.pod, col = [1, 0, 2].filter(i => P[i]);
    st0.innerHTML = '<div class="cpod"><h3 class="cin">' + esc(T('Лучшие игроки сезона')) + '</h3><div class="cpods">' + col.map(i => {
      const q = P[i], L = lookOf(q.u);
      return '<div class="cpo p' + (i + 1) + (q.u === uid ? ' me' : '') + '" data-p="' + i + '"><div class="cpw">' + (i ? '' : '<svg class="cpc" viewBox="0 0 34 20" aria-hidden="true"><path d="M2 18L1 5l8 6 8-10 8 10 8-6-1 13z" fill="#F2C230" stroke="#1D2224" stroke-width="2" stroke-linejoin="round"/></svg>') + avImg(L.av, L.ac, 'cpa') +
        '<b class="cpn">' + nameHtml(q.u) + '</b><span class="cpf">' + (q.c > 0 ? flagBig(q.c, 13) + ' <i>' + esc(C[q.c].n) + '</i>' : '') + '</span></div>' +
        '<div class="cpb"><strong>' + (i + 1) + '</strong><b>' + fmt(q.n) + '</b><small>' + esc(podUnit(q)) + '</small><ul>' + (q.coins ? '<li>' + COIN + ' +' + q.coins + '</li>' : '') + '<li title="' + esc(CHESTS.g.n) + '"><i class="cbx" style="--cc:' + CHESTS.g.col + '"></i> × 1</li></ul></div></div>';
    }).join('') + '</div>' + (P.length > 3 ? '<ol class="cpr" start="4">' + P.slice(3).map((q, k) => '<li><b>' + (k + 4) + '</b>' + avatarHtml(q.u) + '<span>' + nameHtml(q.u) + '</span><em>' + fmt(q.n) + ' ' + esc(podUnit(q)) + '</em></li>').join('') + '</ol>' : '') +
      '<div class="cbtns cpbt"><button type="button" class="btn gold" data-cer="podpng">' + esc(T('Сохранить картинку')) + '</button><button type="button" class="btn" data-cer="next">' + esc(T('Дальше')) + '</button></div></div>';
    const box = st0.firstChild, up = i => {
      const e = box.querySelector('[data-p="' + i + '"]'); if (!e || e.classList.contains('on')) return; e.classList.add('on'); SFX.stamp();
      const a = $('#cer').getBoundingClientRect(), b = e.querySelector('.cpa').getBoundingClientRect(), x = b.left - a.left + b.width / 2, y = a.height * (i ? .34 : .26), q = P[i], cc = [q.c > 0 ? C[q.c].col : '#2457A6', ['#B8911C', '#8C98A4', '#B3672E'][i], '#B8322A'];
      fxBurst(x, y, cc); if (!i) { cerLater(() => SFX.fanfare(), 120); fxConfetti(120, cc[0]); cerLater(() => fxBurst(x - 90, y + 26, ['#2457A6', '#B8911C']), 320); cerLater(() => fxBurst(x + 90, y + 10, ['#B8322A', '#2E7D4F']), 620); }
    };
    CER.podUp = () => { cerClear(); for (const i of [2, 1, 0]) { const e = box.querySelector('[data-p="' + i + '"]'); if (e && !e.classList.contains('on')) { if (i) e.classList.add('on'); else up(0); } } box.classList.add('done'); CER.podUp = null; };
    let t = 350; for (const i of [2, 1, 0]) if (P[i]) { cerLater(() => SFX.roll(), t); t += i ? 1250 : 1700; cerLater(() => up(i), t); t += i ? 900 : 1300; }
    cerLater(() => { box.classList.add('done'); CER.podUp = null; }, t);
  }
  // пьедестал картинкой 9:16 — для TikTok и Discord
  async function podPng(D) {
    try { await Promise.all([document.fonts.load('400 40px Osifont'), document.fonts.load('400 40px "Golos Text"'), document.fonts.load('700 40px "Golos Text"')]); } catch (e) { /* */ }
    const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), P = D.pod, INK = '#1D2224', MUT = '#5C625F', BC = ['#F2C230', '#B9C3CC', '#CF8A55'];
    const disp = s => '400 ' + s + 'px Osifont, "Golos Text", sans-serif', golos = (w, s) => w + ' ' + s + 'px "Golos Text", system-ui, sans-serif';
    const sp = (txt, x, y, ls) => { try { g.letterSpacing = ls + 'px'; } catch (e) { /* */ } g.fillText(txt, x, y); try { g.letterSpacing = '0px'; } catch (e) { /* */ } };
    const cut = (s, w) => { while (g.measureText(s).width > w && s.length > 3) s = s.replace(/.…?$/, '') + '…'; return s; };
    const pic = await Promise.all(P.map(q => new Promise(ok => { const L = lookOf(q.u), im = new Image(); im.onload = () => ok([im, L.av >= LK.FL0]); im.onerror = () => ok(null); im.src = avSrc(L.av, L.ac); })));
    const face = (k, x, y, s) => { if (!pic[k]) return; g.imageSmoothingEnabled = pic[k][1]; g.drawImage(pic[k][0], x, y, s, s); g.imageSmoothingEnabled = true; g.strokeStyle = INK; g.lineWidth = Math.max(4, s / 26); g.strokeRect(x, y, s, s); };
    const flg = (c, x, y, h) => { const w = h * 1.5; if (!(c > 0)) return; if (hasFlag(c)) { try { g.drawImage(flagBitmap(C[c].id, 64), x, y, w, h); } catch (e) { /* */ } } else { g.fillStyle = C[c].col; g.fillRect(x, y, w, h); } g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x, y, w, h); };
    g.fillStyle = '#F1ECDD'; g.fillRect(0, 0, W, H);
    // лучи за победителем
    g.save(); g.translate(W / 2, 700); g.fillStyle = 'rgba(242,194,48,.26)'; for (let k = 0; k < 18; k++) { const a = k * Math.PI / 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 1500, Math.sin(a) * 1500); g.lineTo(Math.cos(a + Math.PI / 18) * 1500, Math.sin(a + Math.PI / 18) * 1500); g.fill(); } g.restore();
    g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(36, 36, W - 72, H - 72); g.lineWidth = 2; g.strokeRect(50, 50, W - 100, H - 100);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = INK;
    g.font = disp(44); sp(T('Пиксельная война').toUpperCase(), W / 2, 150, 9);
    g.font = disp(92); sp((T('Сезон ') + D.n).toUpperCase(), W / 2, 258, 8);
    g.font = golos(700, 40); g.fillText(T('Лучшие игроки сезона'), W / 2, 326); g.font = golos(500, 32); g.fillStyle = MUT; g.fillText(dmy(D.start) + ' — ' + dmy(D.end), W / 2, 374);
    const bw = 296, base = 1370, bh = [560, 440, 330], bx = [W / 2 - bw / 2, W / 2 - bw * 1.5 - 8, W / 2 + bw / 2 + 8];
    [1, 2, 0].forEach(i => {
      const q = P[i]; if (!q) return; const x = bx[i], y = base - bh[i], cx = x + bw / 2, av = i ? 170 : 210;
      g.fillStyle = BC[i]; g.fillRect(x, y, bw, bh[i]); g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(x, y, bw, bh[i]);
      g.fillStyle = INK; g.font = golos(800, i ? 110 : 140); g.fillText(String(i + 1), cx, y + (i ? 112 : 142));
      g.font = golos(800, 58); g.fillText(fmt(q.n), cx, y + (i ? 184 : 226)); g.font = golos(600, 28); g.fillText(podUnit(q), cx, y + (i ? 222 : 266));
      if (q.coins) { g.font = golos(700, 30); g.fillText('+' + q.coins + ' ' + plural(q.coins, T('жетон'), T('жетона'), T('жетонов')), cx, y + (i ? 278 : 330)); }
      const ay = y - av - 104; face(i, cx - av / 2, ay, av);
      if (!i) { g.save(); g.translate(cx - 85, ay - 104); g.scale(5, 5); const p = new Path2D('M2 18L1 5l8 6 8-10 8 10 8-6-1 13z'); g.fillStyle = '#F2C230'; g.fill(p); g.strokeStyle = INK; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke(p); g.restore(); }
      g.fillStyle = INK; g.font = golos(800, 36); g.fillText(cut(publicName(q.u), bw - 12), cx, y - 60);
      const nm = q.c > 0 ? C[q.c].n : ''; g.font = golos(600, 27); const t = cut(nm, bw - 60), tw = g.measureText(t).width; flg(q.c, cx - (tw + 46) / 2, y - 42, 24); g.fillStyle = INK; g.textAlign = 'left'; g.fillText(t, cx - (tw + 46) / 2 + 46, y - 20); g.textAlign = 'center';
    });
    g.fillStyle = INK; g.fillRect(70, base, W - 140, 10);
    P.slice(3).forEach((q, k) => {
      const y = 1424 + k * 116; g.fillStyle = '#FBF8EE'; g.fillRect(96, y, W - 192, 98); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(96, y, W - 192, 98);
      g.textAlign = 'left'; g.fillStyle = INK; g.font = golos(800, 44); g.fillText(String(k + 4), 124, y + 65); face(k + 3, 176, y + 13, 72); flg(q.c, 276, y + 34, 30); g.fillStyle = INK; g.font = golos(700, 36); g.fillText(cut(publicName(q.u), 330), 340, y + 62);
      g.textAlign = 'right'; g.fillText(fmt(q.n), W - 124, y + 62); g.textAlign = 'center';
    });
    g.fillStyle = INK; g.fillRect(96, 1690, W - 192, 122); g.fillStyle = '#FBF8EE'; g.font = disp(62); sp('PIXELWARGAME.COM', W / 2, 1772, 6);
    return cv;
  }
  function sheetHtml(D) {
    const m = D.mine, c = m.c, name = publicName(uid), rw = m.rw;
    const cell = (v, t) => '<div><b>' + esc(v) + '</b><span>' + esc(t) + '</span></div>';
    return '<div class="csheet cin"><div class="csh"><span>' + esc(T('Пиксельная война')) + '</span><b>' + esc(T('Наградной лист')) + '</b><em>' + esc(T('Сезон ') + D.n + ' · ' + dmy(D.start) + ' — ' + dmy(D.end)) + '</em></div>' +
      '<p class="cnm2">' + esc(name) + '</p><p class="ccn">' + flagBig(c, 22) + ' ' + esc(c > 0 ? C[c].n : '') + '</p>' +
      '<p class="cpl">' + esc((m.cplace ? T('Страна — ') + ord(m.cplace) + T(' место') + ' · ' : '') + T('ты — ') + ord(m.place) + T(' место из ') + fmt(m.of)) + '</p>' +
      '<div class="cgrid">' + cell(fmt(m.pts), T('очков')) + cell(fmt(m.painted), T('закрашено')) + cell(fmt(m.cap), T('захвачено')) + cell(fmt(m.ret), T('отбито')) +
      cell(m.best ? fmt(m.best) : '—', m.best ? T('лучший день · ') + dmy(Date.parse(m.bestD + 'T12:00:00Z')) : T('лучший день')) + cell(fmt(m.city), T('удары по городам')) + '</div>' +
      '<div class="cords">' + (rw && rw.ord ? rw.ord : ['p']).map((k, i) => '<span class="cord" style="animation-delay:' + (0.7 + i * 0.26).toFixed(2) + 's" title="' + esc(ordName(k, D.n)) + '">' + ordMedal(k, D.n) + '</span>').join('') + '</div></div>';
  }
  function cerClose() {
    if (!CER) return; cerClear(); clearTimeout(CER.endT);
    const el = $('#cer'); el.hidden = true; el.innerHTML = ''; fxStop(); stage.classList.remove('cering');
    const wasLive = CER.live; CER = null;
    if (wasLive && lapse && lapse.cer) closeLapse();
    if (LIVE && sealed) renderSeason();
    setTimeout(chainCheck, 400);
  }
  // ---------- наградной лист картинкой 9:16 ----------
  async function sheetPng(D) {
    try { await Promise.all([document.fonts.load('400 40px Osifont'), document.fonts.load('400 40px "Golos Text"'), document.fonts.load('700 40px "Golos Text"')]); } catch (e) { /* */ }
    const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), m = D.mine, c = m.c, INK = '#1D2224', MUT = '#5C625F';
    const disp = s => '400 ' + s + 'px Osifont, "Golos Text", sans-serif', golos = (w, s) => w + ' ' + s + 'px "Golos Text", system-ui, sans-serif';
    const sp = (txt, x, y, ls) => { try { g.letterSpacing = ls + 'px'; } catch (e) { /* */ } g.fillText(txt, x, y); try { g.letterSpacing = '0px'; } catch (e) { /* */ } };
    g.fillStyle = '#E8E2CF'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#FBF8EE'; g.fillRect(54, 70, W - 108, H - 140);
    g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(72, 88, W - 144, H - 176); g.lineWidth = 2; g.strokeRect(86, 102, W - 172, H - 204);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = INK;
    g.font = disp(44); sp(T('Пиксельная война').toUpperCase(), W / 2, 200, 9);
    g.font = disp(96); sp(T('Наградной лист').toUpperCase(), W / 2, 320, 6);
    g.font = golos(500, 38); g.fillStyle = MUT; g.fillText(T('Сезон ') + D.n + ' · ' + dmy(D.start) + ' — ' + dmy(D.end), W / 2, 384);
    g.fillStyle = INK; g.fillRect(150, 430, W - 300, 3);
    let nm = publicName(uid); g.font = golos(700, 78); while (g.measureText(nm).width > W - 220 && nm.length > 4) nm = nm.slice(0, -2) + '…';
    g.fillText(nm, W / 2, 540);
    // флаг и страна
    const cn = c > 0 ? C[c].n.toUpperCase() : ''; g.font = disp(64);
    const tw = g.measureText(cn).width + cn.length * 4, fw = 96, fh = 64, x0 = W / 2 - (tw + fw + 26) / 2;
    if (c > 0 && hasFlag(c)) { try { g.drawImage(flagBitmap(C[c].id, 64), x0, 588, fw, fh); } catch (e) { /* */ } } else if (c > 0) { g.fillStyle = C[c].col; g.fillRect(x0, 588, fw, fh); }
    g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x0, 588, fw, fh);
    g.fillStyle = INK; g.textAlign = 'left'; sp(cn, x0 + fw + 26, 644, 4); g.textAlign = 'center';
    g.font = golos(500, 38); g.fillStyle = MUT; g.fillText((m.cplace ? T('Страна — ') + ord(m.cplace) + T(' место') + ' · ' : '') + T('ты — ') + ord(m.place) + T(' место из ') + fmt(m.of), W / 2, 724);
    // показатели: три колонки, два ряда
    const cells = [[fmt(m.pts), T('очков')], [fmt(m.painted), T('закрашено')], [fmt(m.cap), T('захвачено')], [fmt(m.ret), T('отбито')], [m.best ? fmt(m.best) : '—', T('лучший день')], [fmt(m.city), T('удары по городам')]];
    cells.forEach(([v, t], k) => {
      const col = k % 3, row = (k / 3) | 0, bx = 121 + col * 286, by = 776 + row * 168;
      g.strokeStyle = 'rgba(29,34,36,.35)'; g.lineWidth = 2; g.strokeRect(bx, by, 266, 148);
      g.fillStyle = INK; g.font = golos(700, 64); g.fillText(v, bx + 133, by + 82); g.fillStyle = MUT; g.font = golos(500, 27); g.fillText(t, bx + 133, by + 124);
    });
    const hasMap = !!(CER && CER.live && lapse && lapse.own);
    // ордена — круглые печати
    // без карты — строка о победителе сезона
    if (!hasMap && D.aw[0]) { const a0 = D.aw[0]; g.font = golos(600, 34); g.fillStyle = MUT; g.fillText(a0.t + ' ' + T('сезона') + ' — ' + C[a0.c].n + ' · ' + a0.v, W / 2, 1200); }
    const ords = m.rw && m.rw.ord ? m.rw.ord : ['p'], my = hasMap ? 1218 : 1440;
    ords.forEach((k, i) => {
      const x = W / 2 + (i - (ords.length - 1) / 2) * 236, nom = NOMS.find(o => o[0] === k), col = nom ? nom[3] : '#5A3E9E';
      g.save(); g.translate(x, my); g.rotate(-0.1 + i * 0.09);
      g.fillStyle = '#FBF8EE'; g.beginPath(); g.arc(0, 0, 96, 0, 6.29); g.fill();
      g.strokeStyle = col; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 94, 0, 6.29); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 78, 0, 6.29); g.stroke();
      g.fillStyle = col; g.font = disp(nom ? 30 : 27); sp((nom ? nom[1] : T('Участник')).toUpperCase(), 0, -4, 2); g.font = disp(26); sp((T('сезон ') + D.n).toUpperCase(), 0, 32, 2);
      g.restore();
    });
    // карта сезона: своя страна яркая, остальной мир бумажный
    if (hasMap) {
      const src = lapse.own, mc = document.createElement('canvas'); mc.width = COLS; mc.height = ROWS;
      const mg = mc.getContext('2d'), img = mg.createImageData(COLS, ROWS), d = img.data, hex = s2 => [1, 3, 5].map(j => parseInt(s2.slice(j, j + 2), 16));
      const mine = c > 0 ? hex(C[c].colFull || C[c].col) : [0, 0, 0], cache = new Map();
      for (let i = 0; i < src.length; i++) {
        const v = src[i]; let rgb;
        if (!land(v)) rgb = [214, 226, 228]; else if (v === c) rgb = mine;
        else { rgb = cache.get(v); if (!rgb) { const q = C[v] ? hex(C[v].col) : [200, 200, 200]; rgb = q.map(x => Math.round(x * 0.25 + 228 * 0.75)); cache.set(v, rgb); } }
        d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255;
      }
      mg.putImageData(img, 0, 0);
      const mw = 840, mh = Math.round(mw * ROWS / COLS), my2 = 1346; g.imageSmoothingEnabled = true; g.drawImage(mc, (W - mw) / 2, my2, mw, mh);
      g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect((W - mw) / 2, my2, mw, mh);
    }
    g.font = disp(30); g.fillStyle = MUT; sp(T('Пиксельная война').toUpperCase() + ' · ' + new Date(D.end).getFullYear(), W / 2, H - 128, 6);
    return cv;
  }
  // Приглашения всегда на английском, на каком бы языке ни играл сам игрок: их получают друзья из любых стран
  const nameE = c => C[c].e || C[c].n;
  const inviteUrl = (from = 'card') => location.origin + location.pathname.replace(/index\.html$/, '') + '?by=' + encodeURIComponent(myPid) + '&from=' + from;
  function qrDraw(g, text, x, y, size) {
    const Q = window.PWQR && (window.PWQR.default || window.PWQR); if (!Q) return false;
    const q = Q(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), cell = Math.floor(size / (n + 4)), off = Math.floor((size - cell * n) / 2);
    g.fillStyle = '#fff'; g.fillRect(x, y, size, size); g.fillStyle = '#1D2224';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(x + off + c * cell, y + off + r * cell, cell, cell);
    return true;
  }
  async function cerPng(pod) {
    if (!CER || !(pod ? CER.D.pod.length : CER.D.mine) || CER.busy) return; CER.busy = true;
    const btn = $('#cer [data-cer="' + (pod ? 'podpng' : 'png') + '"]'); if (btn) btn.disabled = true;
    try {
      const cv = await (pod ? podPng : sheetPng)(CER.D), blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      if (!blob) throw new Error('png');
      const dl = CER && CER.dl ? await CER.dl : null, name = 'pixel-war-season-' + CER.D.n + (pod ? '-podium' : '') + '.png';
      if (dl) {
        try { await dl.save({ filename: name, data: blob }); toast(T('Картинка сохранена')); return; }
        catch (e) { if (e && e.code === 'declined') return; }
      }
      // сохранять файлы страница не может — показываем картинку: её можно сохранить из меню браузера
      const url = URL.createObjectURL(blob), box = document.createElement('div'); box.className = 'cimg';
      box.innerHTML = '<img alt="' + esc(pod ? T('Лучшие игроки сезона') : T('Наградной лист')) + '"><p>' + esc(T('Зажми картинку и выбери «Сохранить изображение». На компьютере — правая кнопка мыши.')) + '</p><button type="button" class="btn gold" data-cer="imgx">' + esc(T('Готово')) + '</button>';
      box.querySelector('img').src = url; $('#cer').appendChild(box);
    } catch (e) { toast(T('Не получилось собрать картинку'), true); }
    finally { if (CER) CER.busy = false; if (btn) btn.disabled = false; }
  }
  $('#cer').addEventListener('click', e => {
    if (!CER) return;
    const b = e.target.closest('button');
    if (b && b.dataset.cer) {
      const a = b.dataset.cer;
      if (a === 'skip') cerSkip();
      else if (a === 'next') cerNext();
      else if (a === 'png') cerPng();
      else if (a === 'podpng') { if (CER.podUp) CER.podUp(); cerPng(true); }
      else if (a === 'imgx') { const box = b.closest('.cimg'); const im = box && box.querySelector('img'); if (im) URL.revokeObjectURL(im.src); if (box) box.remove(); }
      else if (a === 'chest') { cerClose(); setTimeout(() => openChest('s'), 300); }
      else if (a === 'newseason') { cerClose(); startNextSeason(false); }
      else if (a === 'sign') { cerClose(); setTimeout(openStart, 300); }
      else if (a === 'close') cerClose();
      return;
    }
    if (b || e.target.closest('a,.cimg')) return;
    const s = CER.steps[CER.i];
    if (s === 'me' || s === 'end') return;
    if (s === 'pod' && CER.podUp) { CER.podUp(); return; } // первое нажатие показывает всех сразу
    if (s === 'open' && lapse && lapse.cer && lapse.pos < lapse.end) { lapse.play = false; lapseTo(lapse.end); req(); return; }
    cerNext();
  });
  document.addEventListener('keydown', e => {
    if (!CER || e.key === 'Tab' || !$('#pcard').hidden) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); if ($('#cer .cimg')) $('#cer .cimg [data-cer="imgx"]').click(); else if (CER.steps[CER.i] === 'end') cerClose(); else cerSkip(); }
    else if ((e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') && !e.target.closest('button')) { e.preventDefault(); const s = CER.steps[CER.i]; if (s !== 'me' && s !== 'end') cerNext(); }
  }, true);
  // ---------- запись за страну до начала сезона ----------
  // В перерыве между сезонами и до первого сезона игрок выбирает страну заранее: документ signV2/<его id> = {u, c, t, anon}.
  // Когда сезон начался, первый зашедший записывает состав rosterV2/s<n>; все записавшиеся вступают в команды в нулевую секунду —
  // это обычные события «join» с t = 0, поэтому у всех игроков картина одинаковая.
  const signs = new Map(); let signUnsub = null, signFromNow = -1, signCache = null, rosterDoc = null, rosterBusy = false, hallReady = false;
  function signFrom() {
    if (season) { const h = hall.get('s' + season.n); return h && h.end ? h.end : season.start + SEASON; }
    let e = 0; for (const h of hall.values()) if (h.end > e) e = h.end; return e;
  }
  const signOpen = () => !!(LIVE && !EUM && db && seasonSeen && hallReady && (!season || sealed));
  const signNext = () => season ? season.n + 1 : (hall.size ? Math.max(...[...hall.values()].map(h => h.n)) + 1 : 1);
  const signOk = d => !!d && typeof d.c === 'string' && cidOf(d.c) > 0 && Number(d.t) > signFrom();
  const mySign = () => { const d = uid && signs.get(uid); return signOpen() && signOk(d) ? d : null; };
  function signCounts() {
    if (signCache) return signCache;
    const n = new Int32Array(N + 1), from = signFrom();
    for (const d of signs.values()) if (d && Number(d.t) > from) { const c = cidOf(d.c); if (c > 0) n[c]++; }
    return (signCache = n);
  }
  // подписка на записи только пока запись открыта
  function signTick() {
    const open = signOpen();
    if (open && (!signUnsub || signFromNow !== signFrom())) {
      if (signUnsub) try { signUnsub(); } catch (e) { /* */ }
      signs.clear(); signCache = null; signFromNow = signFrom();
      const col = db.collection('signV2'), q = typeof col.where === 'function' ? col.where('t', '>', signFromNow) : col;
      signUnsub = q.onSnapshot(qs => {
        if (qs.metadata?.fromCache) return;
        for (const ch of qs.docChanges()) { if (ch.type === 'removed') signs.delete(ch.doc.id); else { const d = ch.doc.data(); if (d && d.u === ch.doc.id) signs.set(ch.doc.id, d); } }
        signCache = null; renderSignBar();
        if (!$('#start').hidden) { if (pv) renderPreview(); else { renderStartX(); renderPicks(); } }
      }, () => {});
    } else if (!open && signUnsub) { try { signUnsub(); } catch (e) { /* */ } signUnsub = null; signs.clear(); signCache = null; signFromNow = -1; }
  }
  async function doSign(c) {
    if (!signOpen() || !canWrite || !uid || !(c >= 1 && c <= N)) return;
    if (window.PIXWAR_SITE && window.PIXWAR_AUTH && window.PIXWAR_AUTH.member && !window.PIXWAR_AUTH.member()) { authPend(c); window.PIXWAR_AUTH.gate({ reason: 'sign' }); return; }
    if (window.PIXWAR_SITE && window.PIXWAR_AUTH && !window.PIXWAR_AUTH.hasName()) { window.PIXWAR_AUTH.askName(() => doSign(c)); return; }
    const d = { u: uid, c: C[c].id, t: Date.now(), anon: !!$('#anon')?.checked }, n = signNext();
    signs.set(uid, d); signCache = null;
    try { localStorage.setItem('pixwar-sign', JSON.stringify({ n, c: d.c, t: d.t })); } catch (e) { /* */ }
    try {
      await db.collection('signV2').doc(uid).set(d);
      const at = nextSeasonAt();
      toast(T('Запись принята: ') + C[c].n + T(' · сезон ') + n + (at ? T(' · старт через ') + leftTxt(at - Date.now()) : ''), false, 5000);
    } catch (e) { signs.delete(uid); signCache = null; toast(T('Не получилось записаться — попробуй ещё раз'), true); }
    closeStart(); if (me) showHUD(); renderSignBar();
  }
  function renderSignBar() {
    const el = $('#signbar'); if (!el) return;
    const on = signOpen() && canWrite && $('#start').hidden && !CER && $('#over').hidden && !pauseInfo();
    el.hidden = !on; if (!on) return;
    const my = mySign(), at = nextSeasonAt(), n = signNext(), c = my ? cidOf(my.c) : 0;
    const when = at ? T('старт через ') + leftTxt(at - Date.now()) : T('скоро старт');
    const html = my ? '<span>' + flagBig(c, 12) + ' ' + esc(T('Ты записан за ') + accName(C[c].n) + T(' на сезон ') + n + ' · ' + when) + '</span><button type="button" class="btn" data-x="signopen">' + esc(T('Сменить')) + '</button>'
      : '<span>' + esc(T('Сезон ') + n + ' · ' + when + T(' — выбери страну заранее')) + '</span><button type="button" class="btn gold" data-x="signopen">' + esc(T('Выбрать страну')) + '</button>';
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }
  // состав на старте сезона
  function applyRoster(d) {
    if (!season || !d || Number(d.n) !== season.n || !Array.isArray(d.pl)) return;
    rosterDoc = d; let add = 0;
    for (const r of d.pl) {
      if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'string' || r[0] !== safeId(r[1])) continue;
      const c = cidOf(r[2]); if (c < 1) continue;
      const e = { id: '!' + r[0], op: 'join', t: 0, c, anon: r[3] === 1, by: null, u: r[1], pid: r[0] };
      if (!ledger.has(e.id)) { addEvent(e); add++; }
    }
    if (add && !liveLoading) { applyStream(); refreshNames(); renderAll(); if (!$('#start').hidden && !pv) renderPicks(); }
    if (me) $('#load').hidden = true;
  }
  async function ensureRoster() {
    if (EUM || !LIVE || !season || sealed || rosterDoc || rosterBusy || !canWrite || !hallReady || Date.now() < season.start) return;
    rosterBusy = true;
    const n = season.n, ref = db.doc('rosterV2/s' + n), epoch = sessionKey;
    try {
      const lock = await ref.acquire({ holder: hostKey, ttlMs: 15000 }); if (!lock?.acquired || epoch !== sessionKey) return;
      const q = await ref.get(); if (q.exists) { applyRoster(q.data()); return; }
      const prev = hall.get('s' + (n - 1)), from = prev && prev.end ? prev.end : 0;
      const col = db.collection('signV2'), qs = await (typeof col.where === 'function' ? col.where('t', '>', from) : col).get();
      const pl = [];
      for (const doc of qs.docs) {
        const d = doc.data(); if (!d || typeof d.u !== 'string' || doc.id !== d.u) continue;
        const t = Number(d.t), c = cidOf(d.c); if (!(t > from && t < season.start) || c < 1) continue;
        pl.push([safeId(d.u), d.u, C[c].id, d.anon ? 1 : 0]);
      }
      pl.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
      if (epoch !== sessionKey) return;
      await ref.set({ n, at: Date.now(), pl });
    } catch (e) { /* следующий заход повторит */ } finally { rosterBusy = false; }
  }
  // записывался на этот сезон с этого устройства — ждём состав, а не показываем выбор страны
  function seedPending() {
    try { const d = JSON.parse(localStorage.getItem('pixwar-sign') || 'null'); return !!(d && season && d.n === season.n && d.t < season.start && !rosterDoc); } catch (e) { return false; }
  }
  // ---------- карточка игрока ----------
  // Нажатие на имя игрока где угодно открывает его карточку: сезон, главный противник, сеансы, карьера по Залу славы.
  const agoTxt = ms => { const m = Math.floor(ms / 6e4); if (m < 1) return T('только что'); if (m < 60) return m + T(' мин назад'); const h = Math.floor(m / 60); if (h < 48) return h + T(' ч назад'); return Math.floor(h / 24) + ' ' + plural(Math.floor(h / 24), T('день'), T('дня'), T('дней')) + T(' назад'); };
  let pcFrom = null;
  function profileData(u) {
    const p = LIVE ? players.get(safeId(u)) || null : null, hist = [], ords = [], ments = [];
    let best = 0, painted = 0;
    for (const h of [...hall.values()].filter(h => h && Array.isArray(h.pl)).sort((a, b) => b.n - a.n)) {
      const pl = h.pl.filter(r => Array.isArray(r) && typeof r[0] === 'string'), k = pl.findIndex(r => r[0] === u), bs = k < 0 && h.boss && h.boss[0] === u; if (k < 0 && !bs) continue;
      const r = bs ? h.boss : pl[k];
      hist.push({ n: h.n, c: cidOf(r[1]), place: k + 1, of: pl.length, pts: Number(r[2]) || 0, painted: Number(r[6]) || 0, cap: Number(r[3]) || 0, ret: Number(r[4]) || 0, inv: Number(r[5]) || 0, city: Number(r[7]) || 0 });
      painted += Number(r[6]) || 0; if (bs) continue;
      if (!best || k + 1 < best) best = k + 1;
      ords.push([h.n, 'p']);
      for (const x of NOMS) { const a = h.aw && h.aw[x[0]]; if (Array.isArray(a) && a[0] === r[1] && Number(a[1]) > 0) ords.push([h.n, x[0]]); }
      const M = h.hm || {};
      for (const [key, t] of [['don', T('Самый большой донат')], ['ses', T('Самый долгий сеанс')], ['cells', T('Больше всех закрасил')], ['city', T('Решающие удары по городам')]]) if (Array.isArray(M[key]) && M[key][0] === u) ments.push([h.n, t]);
    }
    const cur = !!(p && season && !hall.has('s' + season.n));
    if (cur) painted += p.stats.painted || 0;
    return { u, p, cur, hist, best, painted, seasons: hist.length + (cur ? 1 : 0), ords, ments };
  }
  // ---------- оформление профиля: аватарка, фон и рамка, витрина, девиз ----------
  // Выбор лежит в names/<uid>, право на него — в покупках и званиях. Показываем только то, на что у игрока есть право,
  // поэтому дописать себе чужое оформление нельзя, а после конца звания выбор не теряется.
  const LK = window.PWLook, LI = LANG === 'en' ? 1 : 0, LOOK_KEY = 'pixwar-look';
  const LOOK_NEED = { av: ['lookav', 1], show: ['lookshow', 2], motto: ['lookmotto', 3], card: ['lookcard', 4], own: ['', 5], dc: ['', 0] };
  const lookOpen = u => {
    const d = supOfU(u), b = shopBookOf(u), n = Date.now(), has = k => !!(b && b.periods && b.periods.some(p => p.k === k && p.from <= n && n < p.to)), own = founderU(u);
    return { av: d >= 1 || has('lookav'), show: d >= 2 || has('lookshow'), motto: d >= 3 || has('lookmotto'), card: d >= 4 || own || has('lookcard'), own, dc: has('lookdc') };
  };
  const luckyAv = u => { let h = 2166136261; for (const q of String(u)) h = Math.imul(h ^ q.charCodeAt(0), 16777619); return (h >>> 0) % LK.FREE; };
  // raw — черновик из редактора: показываем как есть, без проверки прав
  // флаг-аватарка: квадратная картинка, рисуется один раз
  const okAv = v => LK.okA(v) || (Number.isInteger(v) && v >= LK.FL0 && v < LK.FL0 + LK.FLAG.length), flagSq = new Map();
  function flagAv(v) {
    const id = LK.FLAG[v - LK.FL0]; let q = flagSq.get(id);
    if (!q) { const c = document.createElement('canvas'); c.width = c.height = 96; paintFlag(c.getContext('2d'), id, 0, 0, 96, 96); q = c.toDataURL(); flagSq.set(id, q); } return q;
  }
  const avSrc = (av, ac) => av >= LK.FL0 ? flagAv(av) : LK.avatarUrl(av, ac >= 0 ? ac : undefined);
  function lookOf(u, raw) {
    const x = raw || extraOf(u), o = raw ? { av: 1, show: 1, motto: 1, card: 1, own: 1, dc: 1 } : lookOpen(u), I = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : -1;
    let av = okAv(x.av) ? x.av : -1; if (av < 0 || (av >= LK.FREE && !o.av)) av = luckyAv(u);
    let bg = o.card ? Math.max(0, I(x.bg, LK.BG.length)) : 0, f0 = Math.max(0, I(x.fr, LK.FR.length)), fr = (f0 === LK.EU_FR || (f0 === LK.DC_FR ? o.dc : o.card)) ? f0 : 0;
    if (bg === LK.FOUND_BG && !o.own) bg = 0; if (fr === LK.FOUND_FR && !o.own) fr = 0; if (fr === LK.EU_FR || !f0) fr = (raw ? f0 && euWon(uid) : euWon(u)) ? LK.EU_FR : 0;
    return { av, ac: o.av ? I(x.ac, LK.COL.length) : -1, bg, fr, sh: o.show && Array.isArray(x.sh) ? x.sh.filter(q => typeof q === 'string').slice(0, 3) : [], sf: o.show && LSTAT.some(q => q[0] === x.sf) ? x.sf : '', m: o.motto && typeof x.m === 'string' ? x.m.slice(0, 40) : '' };
  }
  const avImg = (av, ac, cls) => '<img class="' + cls + (av >= LK.FL0 ? ' fl' : '') + '" src="' + avSrc(av, ac) + '" alt="">';
  const avatarHtml = u => { const L = lookOf(u); return avImg(L.av, L.ac, 'av'); };
  const lookIcon = id => id === 'lookav' ? avImg(6, -1, 'av big') : id === 'lookshow' ? medal(3) : id === 'lookcard' ? '<img class="av big" src="' + LK.bgUrl(4) + '" alt="" style="object-fit:cover">' : '<b style="font-size:22px">«»</b>';
  const LSTAT = [['painted', T('Всего закрашено')], ['cap', T('Захвачено')], ['ret', T('Отбито')], ['city', T('Удары по городам')], ['days', T('Дней подряд')], ['best', T('Лучшее место')], ['inv', T('Друзей позвал')]];
  function lookStat(P, k) {
    const p = P.cur ? P.p : null, sum = f => P.hist.reduce((n, r) => n + (r[f] || 0), 0);
    if (k === 'painted') return fmt(P.painted); if (k === 'best') return P.best ? ord(P.best) : '—';
    if (k === 'days') return fmt(p && p.streak ? p.streak.days || 0 : 0);
    if (k === 'inv') return fmt(sum('inv') + (p ? p.invites || 0 : 0));
    return fmt(sum(k) + (p ? p.stats[{ cap: 'captured', ret: 'retaken', city: 'city' }[k]] || 0 : 0));
  }
  // награда из витрины: «o.storm.2» — личный орден и степень, «s.1.p» — орден сезона (его сверяем с залом славы)
  function lookAward(q, P) {
    const [a, k, v] = q.split('.');
    if (a === 'o') { const o = ORDERS.find(z => z[0] === k), lv = +v; return o && lv >= 1 && lv <= 3 ? [medal(lv), o[1] + ' · ' + ORD_LV[lv - 1]] : null; }
    if (a === 's' && P.ords.some(z => String(z[0]) === k && z[1] === v)) return [ordMedal(v, +k), ordName(v, +k)];
    return null;
  }
  let euSeed = '{}';
  // победитель «Битвы за Европу»: {u, c, n: захвачено клеток}; записывается в results.js после турнира
  const euWon = u => { const w = window.PIXWAR_EUWIN; return !!(w && u && w.u === u && !isBoss(u) && cidOf(w.c) > 0); };
  const CUP = ['..KKKKKKK', 'KKKYLLYYY', 'KYKYLYYYW', 'KYKYLYYWW', 'KYKYLYWWW', 'KYKYLYYWW', 'KYYKLYYWY', '.KYKYYYYY', '..KKYYYYY', '...KKYYYY', '....KKYYY', '.....KKYY', '......KYY', '......KYy', '.....KYYY', '...KKKKKK', '..KBBBBBB', '..KBYYYYY', '..KBBBBBB', '..KKKKKKK'];
  const CUPC = [0, { Y: '#F2B632', L: '#FFE9A6', y: '#B47C12' }, { Y: '#C4CEDA', L: '#FFFFFF', y: '#7F8D9E' }, { Y: '#CD8245', L: '#F6CDA4', y: '#8A4E20' }];
  const euPlace = u => { const L = window.PIXWAR_EUTOP; return u && Array.isArray(L) && !isBoss(u) ? L.findIndex(r => r[0] === u) + 1 : euWon(u) ? 1 : 0; };
  const cupSvg = (cls, pl) => { const P = { K: '#1D2224', W: '#FFFFFF', B: '#1B3F8F', ...CUPC[pl || 1] }; let h = ''; CUP.forEach((r, y) => { const q = r + [...r.slice(0, 8)].reverse().join(''); for (let x = 0; x < 17;) { let z = x; while (z < 17 && q[z] === q[x]) z++; if (P[q[x]]) h += '<path fill="' + P[q[x]] + '" d="M' + x + ' ' + y + 'h' + (z - x) + 'v1h-' + (z - x) + 'z"/>'; x = z; } }); return '<svg class="' + cls + '" viewBox="0 0 17 20" shape-rendering="crispEdges" aria-hidden="true">' + h + '</svg>'; };
  const euCard = u => {
    const pl = euPlace(u) || 1, L = window.PIXWAR_EUTOP, w = window.PIXWAR_EUWIN, r = pl > 1 ? L[pl - 1] : [w.u, w.c, w.n], c = cidOf(r[1]); if (!(c > 0)) return '';
    return '<div class="eucard p' + pl + '" role="img" aria-label="' + esc(T('Карточка Битвы за Европу')) + '"><img class="eum" src="' + esc(w && w.map || 'eu-map.png') + '" alt=""><span class="euno">№ ' + pl + '</span>' + cupSvg('eucup', pl) + '<div><small>' + esc([0, T('Победитель'), T('Второе место'), T('Третье место')][pl]) + '</small><strong>' + esc(T('Битва за Европу')) + '</strong><b>' + esc(publicName(u)) + '</b><p>' + flagImg(c, 15, 1) + ' ' + esc(C[c].n) + '</p><p>' + esc(T('Захвачено: ') + fmt(r[2]) + ' ' + plural(r[2], T('клетка'), T('клетки'), T('клеток'))) + '</p><em>' + esc(T('3–6 января 2027')) + '</em></div></div>';
  };
  function showcase(u, L, P) {
    const A = L.sh.map(q => lookAward(q, P)).filter(Boolean), st = L.sf && LSTAT.find(q => q[0] === L.sf);
    if (!A.length && !st) return '';
    return '<div class="pshow">' + A.map(q => '<figure>' + q[0] + '<figcaption>' + esc(q[1]) + '</figcaption></figure>').join('') + (st ? '<div class="pstat"><b>' + esc(lookStat(P, st[0])) + '</b><span>' + esc(st[1]) + '</span></div>' : '') + '</div>';
  }
  const profHead = (u, L, sub) => '<div class="pcb" style="background-image:url(' + LK.bgUrl(L.bg) + ')"></div><div class="pch"><span class="pavw">' + avImg(L.av, L.ac, 'pav') + '</span><div><b class="pcn">' + nameHtml(u, '', true) + '</b>' + (L.m ? '<span class="motto">«' + esc(L.m) + '»</span>' : '') + (sub || '') + '</div></div>';
  function renderMyAv() {
    const b = $('#mepr'), A = window.PIXWAR_SITE && window.PIXWAR_AUTH, on = !!(me && A && A.member && A.member()); b.hidden = !on; stage.classList.toggle('haspr', on); if (!on) return;
    const L = lookOf(uid), src = avSrc(L.av, L.ac), im = b.querySelector('img'); if (im.src !== src) im.src = src; im.classList.toggle('fl', L.av >= LK.FL0);
    let seen = '1'; try { seen = localStorage.getItem('pixwar-prof'); } catch (e) { /* */ } b.classList.toggle('nw', !seen);
  }
  // ---------- редактор ----------
  let LE = null;
  function openLook(tab) {
    const A = window.PIXWAR_AUTH; if (!A || !A.setExtra) return;
    const x = extraOf(uid), c = lookOf(uid); let d = null;
    try { d = JSON.parse(localStorage.getItem(LOOK_KEY)); localStorage.removeItem(LOOK_KEY); } catch (e) { /* */ }
    if (!d || typeof d !== 'object') d = { av: c.av, ac: c.ac, bg: c.bg, fr: c.fr, sh: Array.isArray(x.sh) ? x.sh.slice(0, 3) : [], sf: x.sf || '', m: mottoOf(uid) };
    LE = { tab: tab || d.tab || 'av', d }; drawLook();
  }
  // что из выбранного пока закрыто
  function lookLocks(d) {
    const o = lookOpen(uid), out = [];
    if (!o.av && (d.av >= LK.FREE || d.ac >= 0)) out.push('av');
    if (!o.own && (d.bg === LK.FOUND_BG || d.fr === LK.FOUND_FR)) out.push('own'); else if (!o.card && (d.bg > 0 || d.fr > 0 && d.fr !== LK.DC_FR && d.fr !== LK.EU_FR)) out.push('card'); else if (!o.dc && d.fr === LK.DC_FR) out.push('dc');
    if (!o.show && (d.sh.length || d.sf)) out.push('show');
    if (!o.motto && d.m) out.push('motto');
    return out;
  }
  const LTABS = { av: ['av'], card: ['card', 'own', 'dc'], show: ['show'], motto: ['motto'] };
  function lookFoot() {
    const lock = lookLocks(LE.d).find(k => LTABS[LE.tab].includes(k)); if (!lock) return '';
    if (lock === 'dc') return '<div class="lkbuy"><p>' + LOCK + ' ' + esc(T('Рамка «Discord» — подарок участникам нашего сервера')) + '</p><button type="button" class="btn gold" data-x="dcb">' + esc(T('Как получить')) + '</button></div>';
    const [id, rk] = LOOK_NEED[lock], pay = store.payOpen(), item = id && Shop.catalog[id], don = Shop.catalog['don' + rk];
    const what = { av: T('Эта аватарка или цвет — из полного набора'), card: T('Фоны и рамки пока закрыты'), show: T('Витрина наград пока закрыта'), motto: T('Девиз пока закрыт'), own: T('Этот фон и рамка — только у Основателя') }[lock];
    return '<div class="lkbuy"><p><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M4 7V5a4 4 0 0 1 8 0v2h1v7H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor"/></svg> ' + esc(what) + '</p>' +
      (item ? '<button type="button" class="btn gold" data-lk="buy" data-id="' + id + '"' + (pay ? '' : ' disabled') + '>' + esc(T('Открыть навсегда · ') + store.price(id)) + '</button>' : '') +
      '<button type="button" class="btn" data-lk="buy" data-id="don' + rk + '"' + (pay ? '' : ' disabled') + '>' + esc((item ? T('Или со званием «') : T('Звание «')) + DONS[rk].n + T('» · ') + store.price('don' + rk) + T(' · 30 дней')) + '</button></div>';
  }
  // все флаги одной картинкой: 171 отдельная тормозила бы список
  function flagSheet() {
    if (document.getElementById('flcss')) return; const n = LK.FLAG.length, w = 15, h = Math.ceil(n / w), s = 52, c = document.createElement('canvas'), x = document.createElement('style'); c.width = w * s; c.height = h * s;
    const q = c.getContext('2d'); LK.FLAG.forEach((id, k) => paintFlag(q, id, (k % w) * s, Math.floor(k / w) * s, s, s)); x.id = 'flcss';
    // показываем плитку без крайних двух точек, чтобы не выглядывал соседний флаг
    const r = s / (s - 4), at = (k, m) => ((k + 2 / s) * r / (m * r - 1) * 100).toFixed(3) + '%';
    x.textContent = '.fla{background-image:url(' + c.toDataURL() + ');background-size:' + w * r * 100 + '% ' + h * r * 100 + '%}' + LK.FLAG.map((id, k) => '.fla.f' + k + '{background-position:' + at(k % w, w) + ' ' + at(Math.floor(k / w), h) + '}').join(''); document.head.append(x);
  }
  // картинки фонов рисуются по нескольку сразу после открытия списка: он появляется без задержки, пустых мест почти не видно
  function lazyBg(root) {
    const all = [...root.querySelectorAll('img[data-bgl]')], step = () => {
      if (!root.isConnected) return; const t = performance.now();
      while (all.length && performance.now() - t < 10) { const i = all.shift(); i.src = LK.bgUrl(+i.dataset.bgl); i.removeAttribute('data-bgl'); }
      if (all.length) setTimeout(step, 4);
    }; if (all.length) setTimeout(step, 0);
  }
  const cntN = id => { const c = C.find(q => q && q.id === id); return c ? c.n : ''; };
  // своя страна первой, остальные по алфавиту
  const homeFirst = (a, id) => { const my = me && C[me] ? C[me].id : ''; return a.sort((p, q) => (id(q) === my) - (id(p) === my) || cntN(id(p)).localeCompare(cntN(id(q)), LANG)); };
  // строка над списком: чем открыто или как открыть
  function lookWhy(key) {
    const [id, rk] = LOOK_NEED[key], dn = supOfU(uid), o = lookOpen(uid)[key];
    if (o) return '<p class="lkwhy ok">✓ ' + esc(dn >= rk ? T('Открыто: твоё звание — ') + DONS[dn].n : T('Открыто навсегда')) + '</p>';
    return '<p class="lkwhy"><b>' + LOCK + esc({ av: T('Бесплатно — первые шесть. Аватарки с замком закрыты'), card: T('Бесплатно — первый фон и простая рамка. Всё с замком закрыто'), show: T('Витрина закрыта'), motto: T('Девиз закрыт') }[key]) + '</b><span>' + esc(T('Откроется со званием ') + (LI ? '“' + DONS[rk].n + '”' : '«' + DONS[rk].n + '»') + T(' или навсегда за ') + store.price(id)) + '</span></p>';
  }
  const LOCK = '<svg class="lksvg" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7V5a4 4 0 0 1 8 0v2h1v7H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor"/></svg>';
  const lookH = (t, open) => '<h4>' + esc(t) + (open == null ? '' : '<i class="lkst' + (open ? ' ok' : '') + '">' + (open ? '✓ ' + esc(T('открыто')) : LOCK + esc(T('закрыто'))) + '</i>') + '</h4>';
  function drawLook() {
    const el = $('#pcard'), d = LE.d, L = lookOf(uid, d), P = profileData(uid), o = lookOpen(uid), old = el.querySelector('.lkbody'), keep = old && el.dataset.tab === LE.tab ? old.scrollTop : 0;
    const tab = (k, t) => '<button type="button" role="tab" aria-selected="' + (LE.tab === k) + '" data-lk="tab" data-k="' + k + '">' + esc(t) + '</button>', lockI = '<i class="lki" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4 7V5a4 4 0 0 1 8 0v2h1v7H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor"/></svg></i>';
    const pick = (act, k, on, inner, name, locked, cls) => '<button type="button" class="lkp ' + (cls || '') + (locked ? ' no' : '') + '" data-lk="' + act + '" data-k="' + esc(k) + '" aria-pressed="' + !!on + '" aria-label="' + esc(name + (locked ? T(' · закрыто') : '')) + '" title="' + esc(name) + '">' + inner + (locked ? lockI : '') + '</button>';
    let body = '';
    if (LE.tab === 'av') {
      flagSheet(); const fk = homeFirst(LK.FLAG.map((id, k) => k), k => LK.FLAG[k]);
      body = lookWhy('av') + lookH(T('Бесплатные'), true) + '<div class="lkg">' + LK.AV.slice(0, LK.FREE).map((a, k) => pick('av', k, d.av === k, avImg(k, d.av === k ? d.ac : -1, 'av'), a[LI])).join('') + '</div>' +
        lookH(T('Полный набор'), !!o.av) + '<div class="lkg">' + LK.AV.slice(LK.FREE).map((a, i) => pick('av', i + LK.FREE, d.av === i + LK.FREE, avImg(i + LK.FREE, d.av === i + LK.FREE ? d.ac : -1, 'av'), a[LI], !o.av)).join('') + '</div>' +
        (d.av < LK.FL0 ? lookH(T('Цвет фона'), !!o.av) + '<div class="lkc">' + LK.COL.map((c, k) => pick('ac', k, d.ac === k || (d.ac < 0 && LK.AV[d.av][2] === k), '', T('Цвет ') + (k + 1), !o.av && LK.AV[d.av][2] !== k, 'c').replace(/class="lkp c( no)?"/, '$& style="background:' + c + '"')).join('') + '</div>' : '') +
        lookH(T('Флаги стран · ') + LK.FLAG.length, !!o.av) + '<div class="lkg">' + fk.map(k => pick('av', LK.FL0 + k, d.av === LK.FL0 + k, '<span class="fla f' + k + '"></span>', cntN(LK.FLAG[k]), !o.av)).join('') + '</div>';
    } else if (LE.tab === 'card') {
      const bg = (k, sub) => pick('bg', k, d.bg === k, (k < LK.SIGHT || LK.hasBg(k) ? '<img src="' + LK.bgUrl(k) + '" alt="">' : '<img data-bgl="' + k + '" alt="">') + '<span>' + esc(LK.BG[k][LI]) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>', LK.BG[k][LI] + (sub ? ', ' + sub : ''), k > 0 && !(k === LK.FOUND_BG ? o.own : o.card), 'b');
      const sg = homeFirst(LK.BG.map((b, k) => k).slice(LK.SIGHT), k => LK.BG[k][3]);
      body = lookWhy('card') + lookH(T('Фон'), !!o.card) + '<div class="lkb">' + LK.BG.slice(0, LK.SIGHT).map((b, k) => bg(k, k === LK.FOUND_BG ? T('только у Основателя') : k ? '' : T('бесплатно'))).join('') + '</div>' +
        lookH(T('Рамка'), !!o.card) + '<div class="lkf">' + LK.FR.map((f, k) => k === LK.EU_FR && !euWon(uid) ? '' : pick('fr', k, d.fr === k, '<span class="fs" data-fr="' + k + '"></span><span>' + esc(f[LI]) + '</span>', f[LI], k > 0 && !(k === LK.FOUND_FR ? o.own : k === LK.DC_FR ? o.dc : k === LK.EU_FR ? true : o.card), 'f')).join('') + '</div>' +
        lookH(T('Достопримечательности · ') + sg.length, !!o.card) + '<div class="lkb">' + sg.map(k => bg(k, cntN(LK.BG[k][3]))).join('') + '</div>';
    } else if (LE.tab === 'show') {
      const mine = []; for (const z of ORDERS) { const lv = B && B.ord ? B.ord[z[0]] || 0 : 0; if (lv) mine.push('o.' + z[0] + '.' + lv); } for (const z of P.ords) mine.push('s.' + z[0] + '.' + z[1]);
      d.sh = d.sh.map(q => mine.find(m => m.split('.').slice(0, 2).join('.') === q.split('.').slice(0, 2).join('.') && (q[0] === 'o' || m === q))).filter(Boolean);
      body = lookWhy('show') + '<h4>' + esc(T('Награды · до трёх')) + '</h4>' + (mine.length ? '<div class="lkm">' + mine.map(q => { const a = lookAward(q, P); return pick('sh', q, d.sh.includes(q), a[0] + '<span>' + esc(a[1]) + '</span>', a[1], !o.show, 'm'); }).join('') + '</div>' : '<p class="mute">' + esc(T('Наград пока нет. Ордена дают за удары, серию дней, задания и сезоны: смотри «Обоз» → «Ордена».')) + '</p>') +
        '<h4>' + esc(T('Любимая цифра')) + '</h4><div class="lks">' + LSTAT.map(([k, t]) => pick('sf', k, d.sf === k, '<b>' + esc(lookStat(P, k)) + '</b><span>' + esc(t) + '</span>', t, !o.show, 's')).join('') + '</div>';
    } else {
      body = lookWhy('motto') + '<h4><label for="lkmot">' + esc(T('Девиз под ником')) + '</label></h4><input id="lkmot" maxlength="40" autocomplete="off" value="' + esc(d.m) + '" placeholder="' + esc(T('Например: Ни шагу назад')) + '"><p class="mute">' + esc(T('До 40 знаков. Его видят все: в карточке и в рейтинге. Грубые слова не пройдут.')) + '</p>';
    }
    el.innerHTML = '<div class="pc lk" role="document" data-fr="' + L.fr + '"><button type="button" class="pcx" data-pcx aria-label="' + esc(T('Закрыть')) + '">×</button>' + profHead(uid, L) + '<div id="lkshow">' + showcase(uid, L, P) + '</div>' +
      '<div class="lktabs" role="tablist">' + tab('av', T('Аватар')) + tab('card', T('Карточка')) + tab('show', T('Награды')) + tab('motto', T('Девиз')) + '</div><div class="lkbody">' + body + '</div>' +
      '<div class="lkfoot"><div id="lkbuy">' + lookFoot() + '</div><div class="lkrow"><button type="button" class="btn" data-lk="back">' + esc(T('Назад')) + '</button><button type="button" class="btn gold" data-lk="save">' + esc(T('Сохранить')) + '</button></div></div></div>';
    el.dataset.tab = LE.tab; el.hidden = false; el.setAttribute('aria-label', T('Настроить профиль')); const lb = el.querySelector('.lkbody'); lb.scrollTop = keep; lazyBg(lb);
  }
  async function saveLook(btn) {
    const d = LE.d, lock = lookLocks(d), out = {};
    if (!lock.includes('av')) { out.av = d.av; out.ac = d.ac; }
    if (!lock.includes('card') && !lock.includes('own')) { out.bg = d.bg; out.fr = d.fr; }
    if (!lock.includes('show')) { out.sh = d.sh; out.sf = d.sf; }
    if (!lock.includes('motto')) out.m = d.m;
    btn.disabled = true;
    try { await window.PIXWAR_AUTH.setExtra(out); } catch (e) { btn.disabled = false; return toast(e && e.message || T('Не получилось'), true, 5000); }
    LE = null; renderMyAv(); if (panel === 'rank') renderPanel(); openProfile(uid);
    toast(lock.length ? T('Сохранено. Закрытое появится после покупки') : T('Профиль сохранён'), false, 4000);
  }
  $('#pcard').addEventListener('click', e => {
    const b = e.target.closest('[data-lk]'); if (!b || b.disabled) return; const a = b.dataset.lk, k = b.dataset.k, d = LE && LE.d;
    if (a === 'open') return openLook(); if (!LE) return;
    if (a === 'back') { LE = null; return openProfile(uid); }
    if (a === 'save') return void saveLook(b);
    if (a === 'buy') { try { localStorage.setItem(LOOK_KEY, JSON.stringify({ ...d, tab: LE.tab })); } catch (x) { /* */ } store.buyNow(b.dataset.id); return; }
    if (a === 'tab') LE.tab = k;
    else if (a === 'av') { d.av = +k; d.ac = -1; } else if (a === 'ac') d.ac = d.av >= LK.FL0 || LK.AV[d.av][2] === +k ? -1 : +k;
    else if (a === 'bg') d.bg = +k; else if (a === 'fr') d.fr = +k; else if (a === 'sf') d.sf = d.sf === k ? '' : k;
    else if (a === 'sh') { if (d.sh.includes(k)) d.sh = d.sh.filter(q => q !== k); else if (d.sh.length < 3) d.sh = d.sh.concat(k); else return toast(T('В витрине три места: сними одну награду'), true); }
    drawLook(); const f = $('#pcard').querySelector('[data-lk="' + a + '"][data-k="' + k + '"]'); if (f) f.focus({ preventScroll: true });
  });
  $('#pcard').addEventListener('input', e => {
    if (e.target.id !== 'lkmot' || !LE) return; LE.d.m = e.target.value.replace(/\s+/g, ' ').trimStart();
    const h = $('#pcard').querySelector('.pch > div'), old = h.querySelector('.motto'); if (old) old.remove();
    if (LE.d.m) h.querySelector('.pcn').insertAdjacentHTML('afterend', '<span class="motto">«' + esc(LE.d.m) + '»</span>'); $('#lkbuy').innerHTML = lookFoot();
  });
  $('#pcard').addEventListener('keydown', e => { if (e.target.matches && e.target.matches('input') && e.key !== 'Escape') e.stopPropagation(); });
  function openProfile(u, n0) {
    if (!u || isHiddenU(u)) return;
    const P = profileData(u), p = P.p, sn = n0 || (CER ? CER.D.n : season ? season.n : 0);
    const live = !!(p && season && season.n === sn), hrow = P.hist.find(x => x.n === sn) || (!live ? P.hist[0] : null);
    const c = live ? p.obs ? 0 : p.ci : hrow ? hrow.c : P.hist[0] ? P.hist[0].c : 0;
    const cell = (v, t) => '<div><b>' + esc(v) + '</b><span>' + esc(t) + '</span></div>';
    const row = (t, v) => '<div class="rw"><span>' + esc(t) + '</span><b>' + v + '</b></div>';
    // шапка: имя, где сейчас, звание и поддержка
    const on = onlineU && onlineU.has(u), last = p && p.ses ? p.ses[1] : 0; // p.ses — обычное время, начало сезона прибавлять не нужно
    const status = on ? '<i class="dot" style="background:var(--good)"></i> ' + esc(T('в игре сейчас')) : last ? esc(T('был в игре ') + agoTxt(Date.now() - last)) : P.hist[0] ? esc(T('играл в сезоне ') + P.hist[0].n) : '';
    const er = earnedOfU(u), sp = supOfU(u), xp = u === uid ? myXp() : xp30(xps.get(u));
    const L = lookOf(u);
    let h = '<div class="pc' + (alTitle(u) ? ' alfr' : '') + '" role="document" data-fr="' + L.fr + '"><button type="button" class="pcx" data-pcx aria-label="' + esc(T('Закрыть')) + '">×</button>' +
      profHead(u, L, '<span class="pcs">' + status + (live && p.obs ? ' · ' + esc(T('наблюдает за войной')) : c > 0 ? ' · ' + flagBig(c, 11) + ' ' + esc((live ? T('играет за ') : T('играл за ')) + accName(C[c].n)) : '') + '</span>') +
      '<div class="pcr"><span class="pchip" style="--tc:' + (er ? RANKS[er].col : 'var(--muted)') + '">' + esc(T('Звание: ') + (er ? RANKS[er].n : T('Новобранец'))) + ' · ' + esc(fmt(xp) + T(' опыта за 30 дней')) + '</span>' +
      (sp ? '<span class="pchip" style="--tc:' + DONS[sp].col + '">' + STAR + ' ' + esc(T('Поддержал игру · ') + DONS[sp].n) + '</span>' : '') + (isBoss(u) ? '<span class="pchip" style="--tc:#7A4E00">' + esc(T('Создатель игры · вне рейтинга и наград')) + '</span>' : '') + (founderU(u) ? '<span class="pchip" style="--tc:#A06A00">' + esc(T('Основатель игры')) + '</span>' : '') + (alTitle(u) ? '<span class="pchip altt" style="--tc:#A06A00">' + esc(alTitle(u)) + '</span>' : '') + '</div>' +
      (euPlace(u) ? euCard(u) : '') + showcase(u, L, P);
    const A = window.PIXWAR_SITE && window.PIXWAR_AUTH;
    if (A && u === uid && A.member && A.member()) {
      if (A.setExtra) h += '<button type="button" class="btn gold pced" data-lk="open">' + esc(T('Настроить профиль')) + '</button>';
      const g = A.hasGoogle && A.hasGoogle(), d = A.hasDiscord && A.hasDiscord();
      h += '<h4>' + esc(T('Аккаунт')) + '</h4><div class="pcl">' + row(T('Ник'), esc(A.name() || T('не выбран'))) +
        row(T('Вход'), esc([g ? 'Google · ' + A.email() : '', d ? 'Discord · ' + A.discordName() : ''].filter(Boolean).join(' · '))) + '</div>' +
        (sp >= 2 && A.setExtra ? '<h4>' + esc(T('Цвет вспышки')) + '</h4><div class="fxrow" role="group" aria-label="' + esc(T('Цвет вспышки')) + '">' + FX_COLORS.map((c2, k) => '<button type="button" data-x="fxset" data-fx="' + k + '" aria-pressed="' + ((Number(extraOf(uid).fx) || 0) === k) + '" style="background:' + c2 + '" aria-label="' + esc(T('Цвет вспышки ') + (k + 1)) + '"></button>').join('') + '</div>' +
          '' : '') +
        '<div class="row pcacc"><button type="button" class="btn" data-x="acname">' + esc(T('Сменить ник')) + '</button>' +
        (!g ? '<button type="button" class="btn" data-x="acgoogle">' + esc(T('Привязать Google')) + '</button>' : '') +
        (!d && A.discordOn && A.discordOn() ? '<button type="button" class="btn" data-x="acdiscord">' + esc(T('Привязать Discord')) + '</button>' : '') +
        '<button type="button" class="btn" data-x="acout">' + esc(T('Выйти')) + '</button></div>';
    }
    if (live && u !== uid && me && !isHiddenU(u)) h += '<button type="button" class="btn gold pced" data-x="send" data-u="' + esc(u) + '">' + esc(T('Подарить ходы')) + '</button><button type="button" class="btn pced" data-x="mail" data-u="' + esc(u) + '">' + esc(T('Написать письмо')) + '</button>';
    if (EUM && live && u !== uid && amOwner) h += '<button type="button" class="btn pced' + (euDq(u) ? '' : ' eudq') + '" data-x="eudq" data-u="' + esc(u) + '">' + esc(euDq(u) ? T('Вернуть в турнир') : T('Снять с турнира')) + '</button>';
    if (live && u !== uid && amOwner && !isHiddenU(u)) h += '<button type="button" class="btn pced" data-x="secsend" data-u="' + esc(u) + '">' + esc(T('Написать как «Тайный источник»')) + '</button>';
    // сезон
    if (live || hrow) {
      const n = live ? season.n : hrow.n;
      h += '<h4>' + esc(sNm(n) + (live && !sealed ? T(' · идёт') : '')) + '</h4>';
      if (live) {
        const boss = isBoss(u), order = [...players.values()].filter(x => !isBoss(x.u)).sort((a, b) => b.stats.points - a.stats.points), et = EUM ? euTop() : null, pl = et ? et.findIndex(r => r[0] === u) + 1 : order.indexOf(p) + 1;
        h += '<div class="pcg">' + (boss ? cell('—', T('вне зачёта')) : cell(pl ? ord(pl) + T(' из ') + fmt(et ? et.length : order.length) : '—', T('место'))) + cell(fmt(p.stats.points), T('очков')) + cell(fmt(p.stats.painted), T('закрашено')) +
          cell(fmt(p.stats.captured), T('захвачено')) + cell(fmt(p.stats.retaken), T('отбито')) + cell(fmt(p.stats.city || 0), T('удары по городам')) + '</div>';
        const vs = Object.entries(p.vs || {}).filter(([k]) => C[+k]).sort((a, b) => b[1] - a[1])[0];
        h += '<div class="pcl">' + (vs ? row(T('Главный противник'), flagBig(+vs[0], 12) + ' ' + esc(C[+vs[0]].n) + ' <span class="mute">· ' + esc(fmt(vs[1]) + ' ' + plural(vs[1], T('клетка'), T('клетки'), T('клеток'))) + '</span>') : '') +
          (p.ses && p.ses[2] > 0 ? row(T('Самый долгий сеанс'), esc(hdur(p.ses[2]))) : '') +
          (p.cb && p.cb.best >= 10 ? row(T('Рекорд натиска'), esc(cellsN(p.cb.best) + T(' подряд'))) : '') + (alN(u) ? row(T('Альбом трофеев'), esc(alN(u) + T(' из ') + AL_ALL.length)) : '') +
          (p.streak && p.streak.days ? row(T('Дней подряд'), esc(fmt(p.streak.days))) : '') +
          (p.invites ? row(T('Позвал в игру'), esc(fmt(p.invites))) : '') + (p.snt ? row(T('Подарил ходов'), esc(fmt(p.snt))) : '') + (u === uid && B && B.rb ? row(T('Рекорд за безлимит'), esc(cellsN(B.rb))) : '') + '</div>';
      } else {
        h += '<div class="pcg">' + (hrow.place ? cell(ord(hrow.place) + T(' из ') + fmt(hrow.of), T('место')) : cell('—', T('вне зачёта'))) + cell(fmt(hrow.pts), T('очков')) + cell(hrow.painted ? fmt(hrow.painted) : '—', T('закрашено')) +
          cell(fmt(hrow.cap), T('захвачено')) + cell(fmt(hrow.ret), T('отбито')) + cell(fmt(hrow.city), T('удары по городам')) + '</div>' +
          '<p class="mute pcnote">' + esc(T('Главный противник и сеансы хранятся только для идущего сезона')) + '</p>';
      }
    }
    // за всю игру
    h += '<h4>' + esc(T('За всю игру')) + '</h4><div class="pcg">' + cell(fmt(P.seasons), plural(P.seasons, T('сезон'), T('сезона'), T('сезонов'))) +
      cell(P.best ? ord(P.best) : '—', T('лучшее место')) + cell(fmt(P.painted), T('всего закрашено')) + '</div>';
    if (P.ords.length) h += '<div class="sords pcords">' + P.ords.map(([n, k]) => '<span class="sord">' + ordMedal(k, n) + '<b>' + esc(ordName(k, n)) + '</b></span>').join('') + '</div>';
    if (P.ments.length) h += '<ul class="pcm">' + P.ments.map(([n, t]) => '<li><b>' + esc(T('Достоин упоминания')) + '</b> · ' + esc(t) + ' · ' + esc(T('сезон ') + n) + '</li>').join('') + '</ul>';
    const rows = (P.cur ? [{ n: season.n, c: p.obs ? 0 : p.ci, place: 0, pts: p.stats.points, now: true }] : []).concat(P.hist);
    if (rows.length) h += '<table class="pct"><thead><tr><th>' + esc(T('Сезон')) + '</th><th>' + esc(T('Страна')) + '</th><th class="n">' + esc(T('Место')) + '</th><th class="n">' + esc(T('Очков')) + '</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + r.n + '</td><td>' + (r.c > 0 ? flagBig(r.c, 11) + ' ' + esc(C[r.c].n) : '—') + '</td><td class="n">' + (r.now ? esc(T('идёт')) : r.place ? esc(ord(r.place)) : '—') + '</td><td class="n">' + fmt(r.pts) + '</td></tr>').join('') + '</tbody></table>';
    if (window.PIXWAR_SITE && amOwner && u !== uid) {
      const ex = window.PIXWAR_AUTH && window.PIXWAR_AUTH.extra && window.PIXWAR_AUTH.extra(u) || {}, q = (k, t) => '<button type="button" class="btn" data-x="' + k + '" data-u="' + esc(u) + '">' + esc(t) + '</button>';
      h += '<div class="pcadm"><label for="pcnick">' + esc(T('Ник игрока · видно только тебе')) + '</label><div class="pcar"><input id="pcnick" maxlength="20" autocomplete="off" value="' + esc(ex.mod && ex.was ? ex.was : publicName(u)) + '">' + q('givename', T('Поставить')) + '</div>' +
        (ex.mod ? '<p class="mute">' + esc(T('Ник сброшен: сам игрок сменить его не может.')) + '</p>' + q('freename', T('Разрешить сменить ник')) : q('modname', T('Сбросить ник')) + '<p class="mute">' + esc(T('После сброса игрок не сможет сменить ник, пока ты не разрешишь здесь же.')) + '</p>') + '</div>';
    }
    h += '</div>';
    const el = $('#pcard'); pcFrom = document.activeElement; el.innerHTML = h; el.setAttribute('aria-label', T('Карточка игрока ') + publicName(u)); el.hidden = false;
    el.querySelector('.pcx').focus();
  }
  function closeProfile() { const el = $('#pcard'); if (el.hidden) return; el.hidden = true; el.innerHTML = ''; try { pcFrom && pcFrom.focus && pcFrom.focus(); } catch (e) { /* */ } pcFrom = null; }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-pu]');
    if (t && !t.closest('#pcard')) { e.preventDefault(); e.stopPropagation(); openProfile(t.dataset.pu); return; }
    if (!$('#pcard').hidden && (e.target.closest('[data-pcx]') || e.target.id === 'pcard')) { e.preventDefault(); e.stopPropagation(); closeProfile(); }
  }, true);
  document.addEventListener('keydown', e => {
    if (!$('#pcard').hidden && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeProfile(); return; }
    const t = e.target && e.target.closest && e.target.closest('[data-pu]');
    if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopImmediatePropagation(); openProfile(t.dataset.pu); }
  }, true);
  // ---------- салют и конфетти ----------
  const FX = { cv: null, g: null, parts: [], raf: 0, w: 0, h: 0 };
  const CONF = ['#B8322A', '#2457A6', '#B8911C', '#2E7D4F', '#1D2224', '#5A3E9E'];
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function fxInit(cv) { FX.cv = cv; FX.g = cv.getContext('2d'); FX.parts = []; fxSize(); }
  function fxSize() { if (!FX.cv) return; const r = FX.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); FX.w = r.width; FX.h = r.height; FX.cv.width = Math.max(1, r.width * d); FX.cv.height = Math.max(1, r.height * d); FX.g.setTransform(d, 0, 0, d, 0, 0); }
  function fxStop() { cancelAnimationFrame(FX.raf); FX.raf = 0; FX.parts = []; FX.cv = null; }
  function fxBurst(x, y, cols, n) {
    if (!FX.cv || calm()) return; n = n || 60;
    for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n + Math.random() * 0.15, v = 3 + Math.random() * 4; FX.parts.push({ k: 'f', x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, dec: 0.011 + Math.random() * 0.01, col: cols[i % cols.length] }); }
    FX.parts.push({ k: 'r', x, y, r: 4, life: 1, col: cols[0] }); SFX.pop(); fxRun();
  }
  function fxConfetti(n, extra) {
    if (!FX.cv || calm()) return; const cols = extra ? CONF.concat([extra, extra]) : CONF;
    for (let i = 0; i < n; i++) FX.parts.push({ k: 'c', x: Math.random() * FX.w, y: -10 - Math.random() * FX.h * 0.5, vx: (Math.random() - 0.5) * 1.4, vy: 1.6 + Math.random() * 2, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.22, w: 7 + Math.random() * 7, hh: 4 + Math.random() * 4, col: cols[(Math.random() * cols.length) | 0], t: Math.random() * 6 });
    fxRun();
  }
  function fxRun() {
    if (FX.raf || !FX.cv) return;
    let last = performance.now();
    const step = now => {
      FX.raf = 0; if (!FX.cv) return;
      const k = Math.max(0, Math.min(3, (now - last) / 16.7)); last = Math.max(last, now); const g = FX.g; g.clearRect(0, 0, FX.w, FX.h);
      const next = [];
      for (const p of FX.parts) {
        if (p.k === 'f') {
          p.px = p.x; p.py = p.y; p.vx *= Math.pow(0.975, k); p.vy = p.vy * Math.pow(0.975, k) + 0.05 * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= p.dec * k;
          if (p.life <= 0) continue;
          g.globalAlpha = Math.max(0, Math.min(1, p.life * 1.3)); g.strokeStyle = p.col; g.lineWidth = 3.4; g.lineCap = 'round';
          g.beginPath(); g.moveTo(p.px - p.vx * 3.2, p.py - p.vy * 3.2); g.lineTo(p.x, p.y); g.stroke(); g.fillStyle = '#FBF8EE'; g.fillRect(p.x - 1, p.y - 1, 2, 2);
          if (p.life < 0.5 && Math.random() < 0.08) { g.fillStyle = p.col; g.fillRect(p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, 2, 2); }
        } else if (p.k === 'r') {
          p.r += 3.2 * k; p.life -= 0.05 * k; if (p.life <= 0) continue;
          g.globalAlpha = p.life * 0.7; g.strokeStyle = p.col; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, Math.max(0.5, p.r), 0, 6.29); g.stroke();
        } else {
          p.t += 0.05 * k; p.x += (p.vx + Math.sin(p.t) * 0.6) * k; p.y += p.vy * k; p.r += p.vr * k;
          if (p.y > FX.h + 20) continue;
          g.globalAlpha = 1; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.abs(Math.cos(p.t * 1.3)) * 0.8 + 0.2); g.fillStyle = p.col; g.fillRect(-p.w / 2, -p.hh / 2, p.w, p.hh); g.restore();
        }
        next.push(p);
      }
      g.globalAlpha = 1; FX.parts = next;
      if (next.length) FX.raf = requestAnimationFrame(step); else g.clearRect(0, 0, FX.w, FX.h);
    };
    FX.raf = requestAnimationFrame(step);
  }
  addEventListener('resize', () => { if (CER || OPN) fxSize(); });
  // ---------- открытие сезона: карта прошлого сезона возвращается к исходным границам, потом надпись и конфетти ----------
  // Каждому один раз за сезон, при первом входе в первые трое суток (?opening=1 — показать ещё раз).
  // Карта конца прошлого сезона лежит на сайте: journal/s<n-1>-end.bin (пары «страна, длина», gzip); нет файла — только надпись.
  let OPN = null, opnWait = false, opnMem = 0, opnMap = null, opnT = 0; const opnQ = [], OPN_KEY = EUM ? 'pixwar-open-eu' : 'pixwar-open', opnForce = /[?&]opening=1/.test(location.search);
  const opnSeen = () => { try { return Math.max(opnMem, Number(localStorage.getItem(OPN_KEY)) || 0); } catch (e) { return opnMem; } };
  const opnDue = () => LIVE && !!season && season.n >= 2 && seasonActive() && !/[?&](quiz|pay)=/.test(location.search) && (opnForce ? opnMem < season.n : Date.now() - season.start < 3 * 864e5 && opnSeen() < season.n);
  // окна входа («Что нового», «Пока тебя не было», приглашение на церемонию) ждут конца открытия
  const afterOpen = f => { if (OPN || opnWait) opnQ.push(f); else f(); };
  const opnFlush = () => { opnWait = false; for (const f of opnQ.splice(0)) setTimeout(f, 200); };
  function opnLoad(n) {
    return fetch('journal/s' + n + '-end.bin').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(b => {
      const u = new Uint8Array(b), a = new Uint8Array(COLS * ROWS); let p = 0, i = 0;
      while (p < u.length) { const v = u[p++]; let k = 0, h = 0, x; do { x = u[p++]; k |= (x & 127) << h; h += 7; } while (x & 128); a.fill(v, i, i += k); }
      return i === a.length ? a : null;
    }).catch(() => null);
  }
  function opnStart() { if (OPN || !opnDue()) return; opnWait = true; opnT = Date.now(); opnMap = opnLoad(season.n - 1); setTimeout(opnTry, 60); }
  function opnTry() {
    if (!opnWait) return; if (!opnDue()) { opnFlush(); return; }
    // сначала окно входа или ника, потом открытие
    const A = window.PIXWAR_SITE && window.PIXWAR_AUTH; let watch = false; try { watch = sessionStorage.getItem('pixwar-watch') === '1'; } catch (e) { /* */ }
    const gate = document.getElementById('namebox') || (A && A.member && !A.member() && !watch && Date.now() - opnT < 9000);
    if (gate || document.hidden || CER || liveLoading || !$('#load').hidden || !$('#chestov').hidden) { setTimeout(opnTry, 250); return; }
    const n = season.n; Promise.race([opnMap, new Promise(ok => setTimeout(() => ok(null), 2500))]).then(a => { if (opnWait && !OPN && season && season.n === n) openSeason(a); else opnFlush(); });
  }
  const OSEA = NT('#BBD7E3', '#0A1428'); // море заставки: в турнире карта ночная
  function openSeason(A) {
    const n = season.n, from = document.activeElement, el = document.createElement('div'); opnMem = n; try { localStorage.setItem(OPN_KEY, String(n)); } catch (e) { /* */ }
    if (calm()) A = null;
    el.id = 'opn'; el.style.background = OSEA; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', sNm(n));
    el.innerHTML = '<canvas class="om" aria-hidden="true"></canvas><p class="ocap">' + (A ? esc(T('Так закончился сезон ') + (n - 1)) : '') + '</p><div class="ott' + (EUM ? ' eu' : '') + '"><b>' + esc(sNm(n)) + '</b><i>' + esc(EUM ? T('началась') : T('начался')) + '</i><small>' + esc(EUM ? T('Три дня. Один игрок на страну.') : T('Карта начинается заново')) + '</small></div><canvas class="cfx" aria-hidden="true"></canvas><button type="button" class="oskip">' + esc(T('Пропустить')) + '</button>';
    stage.appendChild(el); const cvs = el.querySelector('.om'), g = cvs.getContext('2d'), cap = el.querySelector('.ocap'); cap.hidden = !A;
    // растр карты: клетка — точка; цвета сразу числами, чтобы кадр был дешёвым
    const ras = document.createElement('canvas'); ras.width = COLS; ras.height = ROWS; const rg = ras.getContext('2d'), im = rg.createImageData(COLS, ROWS), px = new Uint32Array(im.data.buffer), cur = A || orig;
    const one = rg.createImageData(1, 1), o32 = new Uint32Array(one.data.buffer), col = new Uint32Array(256), hot = new Uint32Array(256);
    for (let v = 0; v < 256; v++) { if (v && v !== GRAY && !C[v]) continue; pix(one, 0, v, rgb); if (!v) o32[0] = 0; col[v] = o32[0]; if (v) for (let k = 0; k < 3; k++) one.data[k] = Math.round(one.data[k] * 0.3 + 255 * 0.7); hot[v] = o32[0]; }
    for (let i = 0; i < cur.length; i++) px[i] = col[cur[i]];
    rg.putImageData(im, 0, 0);
    // волна: каждая страна расправляется от своей столицы до старой границы
    const NB = 110, HOT = 6, bk = new Uint32Array(NB + 1); let ord = null;
    if (A) {
      const cx = new Float64Array(256).fill(-1), cy = new Float64Array(256), far = new Float64Array(256).fill(1), dst = new Float32Array(A.length);
      for (const c of citiesAll || cities) if (c.cap && cx[c.ci] < 0) { cx[c.ci] = c.x / S; cy[c.ci] = c.y / S; }
      let m = 0;
      for (let i = 0; i < A.length; i++) { const v = orig[i]; if (A[i] === v) continue; m++; const x = i % COLS, y = (i - x) / COLS; if (cx[v] < 0) { cx[v] = x; cy[v] = y; } const d = dst[i] = Math.hypot(x - cx[v], y - cy[v]); if (d > far[v]) far[v] = d; }
      ord = new Uint32Array(m); const at = new Uint8Array(A.length);
      for (let i = 0; i < A.length; i++) if (A[i] !== orig[i]) { at[i] = Math.min(NB - 1, (dst[i] / far[orig[i]] * 0.74 + (i % COLS) / COLS * 0.2 + Math.random() * 0.06) * NB); bk[at[i] + 1]++; }
      for (let q = 0; q < NB; q++) bk[q + 1] += bk[q]; const w = bk.slice();
      for (let i = 0; i < A.length; i++) if (A[i] !== orig[i]) ord[w[at[i]]++] = i;
    }
    const paintB = (q, pal2) => { for (let k = bk[q]; k < bk[q + 1]; k++) px[ord[k]] = pal2[orig[ord[k]]]; };
    // берег и озёра рисуем один раз под размер экрана
    let W0 = 0, H0 = 0, sc = 1, line = null; const d = Math.min(2, devicePixelRatio || 1);
    const size = () => {
      const q = el.getBoundingClientRect(); W0 = Math.max(1, q.width); H0 = Math.max(1, q.height); cvs.width = W0 * d; cvs.height = H0 * d;
      sc = Math.max(W0 / (COLS * S), (W0 < H0 ? 0.62 : 1) * H0 / (ROWS * S)); line = document.createElement('canvas'); line.width = Math.min(4096, COLS * S * sc * d); line.height = line.width * ROWS / COLS;
      const lg = line.getContext('2d'), z = line.width / (COLS * S); lg.scale(z, z); lg.lineJoin = 'round'; lg.fillStyle = OSEA; lg.fill(paths.lakes); lg.strokeStyle = NT('#4A6378', '#7E9BD6'); lg.lineWidth = 0.9 * d / z; lg.stroke(paths.coast);
    };
    size();
    const o = OPN = { el, end: A ? 7800 : 3900, q: 0, k: 0 }, tT = A ? 4700 : 700, t0 = performance.now(), ez = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2, c01 = x => Math.max(0, Math.min(1, x));
    const ev = [[0, () => el.classList.add('in')], [A ? 1000 : 1e9, () => { cap.textContent = T('Границы возвращаются'); SFX.card(2); }], [A ? tT - 1000 : 1e9, () => SFX.roll()], [tT, () => {
      cap.hidden = true; el.classList.add('t'); SFX.stamp(); fxInit(el.querySelector('.cfx')); fxConfetti(W0 < 700 ? 110 : 200, me ? C[me].col : ''); fxBurst(W0 * 0.2, H0 * 0.3, ['#B8322A', '#F2B632', '#2457A6']); fxBurst(W0 * 0.8, H0 * 0.3, ['#2E7D4F', '#F2B632', '#5A3E9E']);
    }], [tT + 260, () => SFX.fanfare()], [tT + 900, () => { fxBurst(W0 * 0.5, H0 * 0.2, ['#F2B632', '#B8322A', '#2457A6']); fxConfetti(W0 < 700 ? 70 : 130, me ? C[me].col : ''); }]];
    const stop = () => { if (OPN !== o) return; OPN = null; fxStop(); removeEventListener('resize', size); document.removeEventListener('keydown', key, true); el.remove(); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); opnFlush(); };
    const skip = () => { const n0 = performance.now() - t0; if (n0 < o.end) o.end = n0; };
    const key = e => { if (e.key === 'Tab') { e.preventDefault(); return; } e.stopImmediatePropagation(); if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skip(); } };
    addEventListener('resize', size); document.addEventListener('keydown', key, true); el.addEventListener('click', e => { e.stopPropagation(); skip(); });
    const step = now => {
      if (OPN !== o) return; const ms = Math.max(0, now - t0);
      if (ms >= o.end) { if (!o.out) { o.out = ms; el.classList.remove('in'); } if (ms - o.out > 380) { stop(); return; } } else while (o.k < ev.length && ms >= ev[o.k][0]) ev[o.k++][1]();
      if (A) { const to = Math.floor(ez(c01((ms - 1000) / 3500)) * (NB + HOT)); if (o.q < to) { for (; o.q < to; o.q++) { if (o.q < NB) paintB(o.q, hot); if (o.q >= HOT) paintB(o.q - HOT, col); } rg.putImageData(im, 0, 0); } }
      // камера медленно плывёт с запада на восток
      const e = ez(c01(ms / (A ? 7000 : 3600))), mw = COLS * S, mh = ROWS * S, hw = W0 / sc / 2, cx = Math.max(hw, Math.min(mw - hw, mw * (0.47 + 0.2 * e))), x = W0 / 2 - cx * sc, y = H0 / 2 - mh * sc / 2;
      g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = OSEA; g.fillRect(0, 0, W0, H0); g.imageSmoothingEnabled = false; g.drawImage(ras, x, y, mw * sc, mh * sc); g.imageSmoothingEnabled = true; g.drawImage(line, x, y, mw * sc, mh * sc);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step); el.querySelector('.oskip').focus({ preventScroll: true });
  }
  // экран входа в общую карту
  // кнопка профиля в шапке панели выбора страны: ник игрока или «Войти» для гостя
  function renderMeBtn() {
    const A = window.PIXWAR_SITE && window.PIXWAR_AUTH, br = $('#sthd .brand'); if (!A || !br) return;
    let b = $('#mebtn');
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'mebtn'; b.className = 'mebtn'; b.dataset.x = 'me'; br.appendChild(b); }
    const mem = A.member && A.member(), nm = A.name();
    b.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 14.5c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span>' + esc(mem ? (nm || T('Профиль')) : T('Войти')) + '</span>';
    b.setAttribute('aria-label', mem ? T('Мой профиль') : T('Войти в игру'));
  }
  function openMe() {
    const A = window.PIXWAR_SITE && window.PIXWAR_AUTH; if (!A) return;
    if (!(A.member && A.member())) { A.gate({ reason: 'play' }); return; }
    if (!A.hasName()) { A.askName(() => { renderMeBtn(); openMe(); }); return; }
    names.set(uid, A.name()); openProfile(uid);
  }
  function renderStartX() {
    startX(); $('#start').classList.toggle('lst', !$('#q').hidden);
    // на телефоне кнопка «к карте» стоит в строке заголовка, поэтому подпись короткая
    const w = $('#startx>[data-x=watch]'); if (w && innerWidth <= 760 && !$('#q').hidden) w.textContent = T('На карту');
  }
  function startX() {
    renderMeBtn();
    const x = $('#startx');
    if (signOpen() && canWrite) {
      const n = signNext(), at = nextSeasonAt(), my = mySign(), c = my ? cidOf(my.c) : 0;
      for (const el of [$('#q'), $('#picks'), $('#qhint')]) el.hidden = false;
      $('#sth').textContent = T('Запись на сезон ') + n;
      $('#stintro').textContent = (at ? T('Сезон начнётся через ') + leftTxt(at - Date.now()) + '. ' : T('Сезон скоро начнётся. ')) + T('Выбери страну заранее — с первой секунды сезона будешь в её команде. Сменить можно до старта.');
      const A = window.PIXWAR_SITE && window.PIXWAR_AUTH, keep = A && A.uid() && (A.member ? !A.member() : A.isAnon());
      x.innerHTML = (my ? '<p class="signed">' + flagBig(c, 12) + ' ' + esc(T('Ты записан за ') + accName(C[c].n)) + '</p>' : '') +
        (keep ? '<p class="savep">' + esc(T('Войди, чтобы играть:')) + ' <button type="button" class="textlink" data-x="acgoogle">Google</button>' +
          (A.discordOn && A.discordOn() ? ' · <button type="button" class="textlink" data-x="acdiscord">Discord</button>' : '') +
          '<span>' + esc(T('красить клетки и записываться за страну можно после входа')) + '</span></p>' : '') +
        (!season && amOwner ? '<button type="button" class="btn gold" data-x="firstseason">' + esc(T('Начать сезон ') + n) + '</button>' : '') +
        (season ? T('<button data-x="watch" class="btn">Смотреть карту</button>') : '');
      return;
    }
    const pick = !!season && seasonActive() && canWrite;
    for (const el of [$('#q'), $('#picks'), $('#qhint')]) el.hidden = !pick;
    if (!pick && pv) { pv = 0; renderPreview(); }
    $('#stintro').textContent = !season ? T('Карта общая: все игроки красят один и тот же мир вживую, а в конце недели смотрят таймлапс войны.') : !canWrite ? T('Карта общая: здесь вживую воюют приглашённые игроки.') : T('Страна — твоя команда на весь сезон. Карта общая: все игроки красят один мир вживую, а страны без игроков защищают боты.');
    if (!season) {
      $('#sth').textContent = T('Сезон ещё не начался');
      x.innerHTML = canWrite&&amOwner ? '<button type="button" class="btn gold" data-x="firstseason">' + esc(T('Начать сезон ') + signNext()) + '</button>' : T('<p class="mute" style="margin:0">Как только владелец карты начнёт сезон, карта оживёт.</p>');
      return;
    }
    if(!seasonActive()){$('#sth').textContent=T('Перерыв между сезонами');x.innerHTML='<p class="bline" data-brk hidden></p>'+T('<button data-x="watch" class="btn">Смотреть карту</button>');return}
    if (!canWrite) {
      $('#sth').textContent = T('Общая карта');
      x.innerHTML = T('<p style="margin:0">Ты смотришь войну вживую. Красить могут только приглашённые в игру: попроси владельца карты пригласить тебя по почте с правом редактирования.</p><button type="button" class="btn gold" data-x="watch">Смотреть карту</button>');
      return;
    }
    $('#sth').textContent = T('Выбери страну'); x.innerHTML = me?T('<button class="btn" data-x="watch">Остаться в текущей команде</button>'):'';
    if (bossFree()) x.innerHTML += '<button type="button" class="btn" data-x="' + (isObs() ? 'watch' : 'bossobs') + '">' + esc(isObs() ? T('Остаться наблюдателем') : T('Просто наблюдать, без страны')) + '</button>';
  }
  const teamOf = c => { let n = 0; for (const p of players.values()) if (p.c === C[c].id && !p.obs) n++; return n; };
  // ---------- поддержка игры: уровни и плюшки ----------
  // Оплата появится, когда игра переедет на свой сайт; пока это витрина, а статус может выдать владелец карты.
  // ---------- звания: две лестницы ----------
  // RANKS — за игру (опыт за последние 30 дней), DONS — донатные (на 30 дней).
  // Игровые бонусы двух лестниц не складываются: действует больший. Оформление складывается.
  const RANKS = [null,
    { n: T('Ефрейтор'), col: '#5E7A6B', e: 2, r: 1 },
    { n: T('Сержант'), col: '#2457A6', e: 4, r: 1.1 },
    { n: T('Лейтенант'), col: '#2E7D4F', e: 6, r: 1.2 },
    { n: T('Полковник'), col: '#7A3E9D', e: 8, r: 1.35 },
    { n: T('Генерал'), col: '#A06A00', e: 10, r: 1.5 }];
  // e и r действовали до SHOP2_T0 (больший из двух лестниц, в общих пределах 30 и ×2); с него донатное звание прибавляет
  // запас (e2) и ускоряет заряд (r2) поверх этих пределов: иначе у активных игроков покупка ничего не меняла. b — бомб в день.
  const DONS = [null,
    { n: T('Сторонник'), price: '$2', col: '#2457A6', e: 0, r: 1, e2: 5, r2: 1.1, b: 0 },
    { n: T('Знаменосец'), price: '$5', col: '#2E7D4F', e: 3, r: 1, e2: 10, r2: 1.2, b: 0 },
    { n: T('Покровитель'), price: '$10', col: '#B5541C', e: 5, r: 1.1, e2: 15, r2: 1.35, b: 1 },
    { n: T('Меценат'), price: '$20', col: '#7A3E9D', e: 7, r: 1.2, e2: 20, r2: 1.5, b: 2 },
    { n: T('Основатель'), price: '$50', col: '#A06A00', e: 10, r: 1.25, e2: 30, r2: 1.75, b: 3 }];
  // новый магазин: звания сильнее, купленный безлимит и набеги. Сыгранное раньше считается по-старому
  const SHOP2_T0 = (/^localhost$/.test(location.hostname) && window.__shop2) || Date.UTC(2026, 11, 30, 7, 25);
  const DON_PERKS = [null,
    [T('+5 к запасу энергии, и копится она в 1,1 раза быстрее'), T('Звезда ★ и синее имя в рейтинге'), T('Все аватарки, флаги стран и цвета фона'), T('Имя в титрах таймлапса: «Сезон поддержали»')],
    [T('+10 к запасу энергии, и копится она в 1,2 раза быстрее'), T('Всё оформление Сторонника'), T('Витрина наград в профиле'), T('Свой цвет вспышки, когда ты закрашиваешь клетку, — её видят все'), T('Рамка флага в списке игроков')],
    [T('+15 к запасу энергии, и копится она в 1,35 раза быстрее'), T('+1 бомба каждый день'), T('Всё оформление Знаменосца'), T('Девиз под ником в карточке и рейтинге'), T('Сияющая звезда у имени')],
    [T('+20 к запасу энергии, и копится она в 1,5 раза быстрее'), T('+2 бомбы каждый день'), T('Всё оформление Покровителя'), T('Фоны и рамки карточки, 50 достопримечательностей'), T('Салют на карте, когда ты берёшь клетку'), T('Золотая рамка на карточке 9:16')],
    [T('+30 к запасу энергии, и копится она в 1,75 раза быстрее'), T('+3 бомбы каждый день'), T('Всё оформление Мецената'), T('Свои фон и рамка карточки — навсегда'), T('Вечное место в «Зале основателей»'), T('Первая строка титров таймлапса')]];
  const sups = new Map(), hall = new Map();
  const unl=()=>LIVE?grantMap.get(myPid)===true:!!st?.practice;
  let supUnsub = null, hallUnsub = null, plSort = 'p';
  // донатное звание в момент t: по периодам из supportersV2 (их никогда не укорачивают задним числом,
  // поэтому пересчёт карты с любого места даёт у всех один и тот же результат)
  // оформление из names/<uid>: девиз (m) и цвет вспышки (fx); показываем, только если звание это разрешает
  const FX_COLORS = ['#F2B630', '#E8463C', '#3BA55C', '#3C7BE8', '#B64FD6', '#FFFFFF'];
  const extraOf = u => { try { const A = window.PIXWAR_AUTH; return (A && A.extra && A.extra(u)) || {}; } catch (e) { return {}; } };
  const mottoOf = u => { const m = extraOf(u).m; return typeof m === 'string' ? m.slice(0, 40) : ''; };
  const fxOf = u => { const t = supOfU(u); if (t < 2) return null; const k = Number(extraOf(u).fx); return { c: FX_COLORS[k >= 0 && k < 6 ? k : 0], s: t >= 4 }; };
  const supsByU = new Map();
  let shopBookOf = () => null;  // подключается, когда создан магазин
  const donAt = (u, t) => {
    if (!u) return 0; let m = 0;
    const a = supsByU.get(u); if (a) for (const q of a) if (q.s <= t && t < q.e && q.t > m) m = q.t;
    const b = shopBookOf(u); if (b && b.periods) for (const p of b.periods) { const r = /^don([1-5])$/.exec(p.k); if (r && p.from <= t && t < p.to && +r[1] > m) m = +r[1]; }
    return m;
  };
  const supOfU = u => donAt(u, Date.now());
  const founderU = u => { for (const s of sups.values()) if (s.u === u && s.f) return true; const b = shopBookOf(u); return !!(b && b.periods && b.periods.some(p => p.k === 'don5')); };
  const paidTier = () => (LIVE ? supOfU(uid) : 0);
  const myTier = () => (LIVE ? rankOf(myXp()) : 0);
  const tierE = () => { const t = myTier(); return t ? RANKS[t].e : 0; };
  const tierR = () => { const t = myTier(); return t ? RANKS[t].r : 1; };
  const dmy = t => { const d = new Date(t); return LANG === 'en' ? d.getDate() + ' ' + d.toLocaleDateString('en-GB', { month: 'short' }) : d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0'); };
  const isHiddenU = u => !!(players.get(safeId(u))?.anon || [...hall.values()].some(h => h.hidden?.includes(u)));
  if (window.PIXWAR_AUTH) window.PIXWAR_AUTH.onName = (u, n) => { names.set(u, n); if (panel === 'rank' || panel === 'tools') renderPanel(); renderMeBtn(); renderMyAv(); };
  if (window.PIXWAR_AUTH && window.PIXWAR_AUTH.takeNotice) window.PIXWAR_AUTH.ready.then(() => { const n = window.PIXWAR_AUTH.takeNotice(); if (n) setTimeout(() => toast(n, false, 5000), 1500); authResume(); renderMeBtn(); });
  function nameHtml(u, fallback, plain) {
    const p = supOfU(u), e = earnedOfU(u), nm = esc(publicName(u,fallback));
    const tip = [e ? RANKS[e].n + T(' — звание за игру') : '', p ? DONS[p].n + T(' — поддержал игру') : ''].filter(Boolean).join(' · ');
    const inner = p ? '<span style="color:' + DONS[p].col + ';font-weight:700" title="' + esc(tip) + '"><span class="' + (p >= 3 ? 'stk' : '') + '">' + STAR + '</span> ' + nm + '</span>'
      : e ? '<span style="color:' + RANKS[e].col + ';font-weight:700" title="' + esc(tip) + '">' + STAR_O + ' ' + nm + '</span>' : nm;
    if (plain || !u || typeof u !== 'string' || isHiddenU(u)) return inner;
    return '<span class="pn" data-pu="' + esc(u) + '" role="button" tabindex="0" aria-label="' + esc(T('Карточка игрока ') + publicName(u, fallback)) + '">' + inner + '</span>';
  }
  let supReady = false, supTimer = 0; const supWait = [];
  function watchExtra() {
    store.watch(db,uid);store.start();landWatch();
    supTimer = setTimeout(() => { supReady = true; while (supWait.length) { try { supWait.shift()(); } catch (e) { /* */ } } }, 8000);
    supUnsub = db.collection('supportersV2').onSnapshot(qs => {
      if (qs.metadata?.fromCache && !supReady) return;
      let from = Infinity;
      const perOf = d => {
        const a = Array.isArray(d.p) ? d.p : [{ t: d.tier, s: d.since, e: d.until }];
        return a.map(q => ({ t: Math.floor(Number(q && q.t)), s: Number(q && q.s) || 0, e: Number(q && q.e) || 0 })).filter(q => q.t >= 1 && q.t <= 5 && q.e > q.s);
      };
      // с какого момента у игрока что-то изменилось. Если у периода сдвинулся только конец (сняли или сменили
      // звание), до раннего из двух концов всё было так же — старое начало пересчитывать не нужно
      const touch = (a, b) => {
        const map = l => new Map((l || []).map(q => [q.t + ':' + q.s, q])), A = map(a), B = map(b);
        for (const [k, q] of A) { const w = B.get(k); if (!w) from = Math.min(from, q.s); else if (w.e !== q.e) from = Math.min(from, q.e, w.e); }
        for (const [k, q] of B) if (!A.has(k)) from = Math.min(from, q.s);
      };
      for (const ch of qs.docChanges()) {
        const old = sups.get(ch.doc.id);
        if (ch.type === 'removed') { if (old) touch(old.p, []); sups.delete(ch.doc.id); continue; }
        const d = ch.doc.data() || {};
        if (typeof d.u !== 'string' || ch.doc.id !== safeId(d.u)) { if (old) touch(old.p, []); sups.delete(ch.doc.id); continue; }
        const per = perOf(d); touch(old && old.p, per);
        sups.set(ch.doc.id, { u: d.u, p: per, f: d.f === true });
      }
      supsByU.clear(); for (const x of sups.values()) supsByU.set(x.u, x.p);
      const first = !supReady; supReady = true; clearTimeout(supTimer);
      while (supWait.length) { try { supWait.shift()(); } catch (e) { /* */ } }
      // изменились донатные звания: пересчитать карту с первого затронутого момента
      if (!first && from < Infinity && LIVE && season && !liveLoading && !sealed) { if (from <= season.start) dirtyHistory = true; else dirtyFrom = Math.min(dirtyFrom, from - season.start); applyStream(timeNow()); }
      refreshNames();  renderEnergy();
      if (panel === 'rank' || panel === 'sup' || panel === 'boost') renderPanel();
    }, () => {});
    hallUnsub = db.collection('hallV2').onSnapshot(qs => {if(qs.metadata?.hasPendingWrites||qs.metadata?.fromCache)return;hallReady=true;setTimeout(seasonRewards,0);
      for (const ch of qs.docChanges()) {
        if (ch.type === 'removed') { hall.delete(ch.doc.id); continue; }
        const d = ch.doc.data() || {};
        if (!(Number(d.n) >= 1)) continue;
        if (Number(d.n) === EU_N && !EUM) { euHall = d; euWinSet(d); continue; }
        if (EUM && Number(d.n) === EU_N0) euSeed = typeof d.profiles === 'string' ? d.profiles : '{}';
        if (EUM && Number(d.n) !== EU_N) continue;
        if (EUM) euWinSet(d);
        if (FIX[ch.doc.id]) Object.assign(d, FIX[ch.doc.id]);
        hall.set(ch.doc.id, noBoss({ v1:!!d.v1,fx:d.fx||0,hidden:d.hidden||[],entries:d.entries,n: Math.floor(Number(d.n)), start: Number(d.start) || 0, end: Number(d.end) || 0, early: !!d.early, win: String(d.win || ''), cells: Number(d.cells) || 0,
          top: Array.isArray(d.top) ? d.top.slice(0, 5) : [], aw: d.aw && typeof d.aw === 'object' ? d.aw : null, hm: d.hm && typeof d.hm === 'object' && !Array.isArray(d.hm) ? d.hm : null, pl: Array.isArray(d.pl) ? d.pl.slice(0, 5000) : [], sup: Array.isArray(d.sup) ? d.sup.slice(0, 100) : [], profiles: typeof d.profiles === 'string' ? d.profiles : '{}', cr: d.cr && typeof d.cr === 'object' && !Array.isArray(d.cr) ? d.cr : null }));
      }
      if (Object.keys(FIX).length) setTimeout(() => { if (amOwner && canWrite) for (const id in FIX) { const q = qs.docs.find(x => x.id === id), d = q && q.data(); if (d && !d.fx && d.start === FIX[id].start) db.doc('hallV2/' + id).set({ ...d, ...FIX[id] }).catch(() => {}); } }, 9000);
      refreshNames(); if(season)useFinish(hall.get('s'+season.n));
      if (panel === 'rank') renderPanel();
      setTimeout(() => { if (!liveLoading) { cerCheck(); chainCheck(); } }, 1500);
    }, () => {});
  }
  const invMap=()=>new Map([...players].map(([pid,p])=>[pid,p.invites]));
  const cName = id => { const c = C.find(x => x && x.id === id); return c ? c.n : '—'; };
  const cChip = id => { const k = C.findIndex(x => x && x.id === id), c = C[k]; return c ? '<span class="chip" style="background:' + c.col + '"></span>' + flagImg(k, 10) + esc(c.n) : '—'; };
  function playersTab() {
    const inv = invMap(), key = { p: T('Очки'), cap: T('Захватов'), ret: T('Отбито'), inv: T('Позвал') };
    const val = (pid, p) => plSort === 'inv' ? (inv.get(pid) || 0) : statOf(pid, p)[plSort];
    // создателя в списке игроков нет (Артур, 27.12): он вне рейтинга и наград
    const list = [...players.entries()].filter(([, p]) => !isBoss(p.u)).map(([pid, p]) => [pid, p, val(pid, p)]).sort((a, b) => b[2] - a[2]); let num = 0;
    let h = T('<div class="sorts" role="group" aria-label="Сортировка"><span>Сортировать:</span>') + Object.keys(key).map(k => '<button type="button" data-psort="' + k + '" aria-pressed="' + (plSort === k) + '">' + { p: T('Очки'), cap: T('Захватили'), ret: T('Отбили'), inv: T('Позвали') }[k] + '</button>').join('') + '</div>';
    if (!list.length) return h + T('<p class="mute">В этом сезоне пока никто не выбрал страну.</p>');
    h += T('<table><thead><tr><th class="n">#</th><th>Игрок</th><th>Страна</th><th class="n">') + key[plSort] + '</th></tr></thead><tbody>' + list.map(([pid, p, v], n) => {
      const on = onlineU.has(p.u) || pid === myPid;
      return '<tr' + (pid === myPid ? ' class="mine"' : '') + '><td class="n">' + (++num) + '</td><td>' + (on ? T('<i class="dot" style="background:var(--good)" title="на карте сейчас"></i> ') : '<i class="dot" style="border:1.5px solid var(--dim)"></i> ') + avatarHtml(p.u) + nameHtml(p.u) + (pid === myPid ? T(' <span class="mute">(ты)</span>') : '') + (lookOf(p.u).m ? '<span class="motto sm">«' + esc(lookOf(p.u).m) + '»</span>' : '') + '</td><td' + (supOfU(p.u) >= 2 ? ' class="ff"' : '') + '>' + (p.obs ? esc(T('наблюдает')) : cChip(p.c)) + '</td><td class="n">' + fmt(v) + '</td></tr>';
    }).join('') + '</tbody></table>';
    return h + T('<p class="mute" style="font-size:12.5px">«Захватили» — чужие клетки, «Отбили» — клетки своей страны, которые вернули. В столбце «Позвали» — друзья, за которых начислена награда. Очки даются за взятие клетки, повторно раз в пять минут.</p>');
  }
  // гонка участников: строки ездят вверх и вниз, когда кто-то кого-то обходит. Одна и та же отрисовка у топ-3 на карте и у большой таблицы
  const euList = () => euTop().map((r, k) => ({ u: r[0], c: cidOf(r[1]), s: r[2], k: k + 1, hot: euHot(r[0]) })), euHot = u => { for (const p of players.values()) if (p.u === u) return !sealed && season && Date.now() - (p.lh || 0) < 12e4; return false; };
  function euPaint(box, L, H, big) {
    const M = box.eum || (box.eum = new Map()), top = Math.max(1, ...L.map(r => r.s)), seen = new Set();
    L.forEach((r, i) => {
      let e = M.get(r.u); const fresh = !e;
      if (fresh) { e = document.createElement('div'); e.className = 'er'; e.innerHTML = '<i class="eb"></i><span class="ek"></span><span class="ef"></span><span class="en"></span><b class="es"></b>'; box.appendChild(e); M.set(r.u, e); e.ei = i; e.ec = e.es = -1; }
      seen.add(r.u);
      if (e.ei !== i) { const up = i < e.ei; e.classList.remove('up', 'dn'); void e.offsetWidth; e.classList.add(up ? 'up' : 'dn'); clearTimeout(e.et); e.et = setTimeout(() => e.classList.remove('up', 'dn'), 1500); e.ei = i; }
      e.style.transform = 'translateY(' + i * H + 'px)'; e.style.zIndex = String(60 - i);
      if (e.ec !== r.c) { e.ec = r.c; e.querySelector('.ef').innerHTML = flagImg(r.c, big ? 15 : 12, 1); e.querySelector('.en').innerHTML = big ? '<b>' + esc(publicName(r.u)) + '</b><small>' + esc(C[r.c].n) + '</small>' : esc(publicName(r.u)); e.querySelector('.eb').style.background = C[r.c].col; }
      const kt = String(r.k); const ke = e.querySelector('.ek'); if (ke.textContent !== kt) { ke.textContent = kt; e.dataset.k = r.k <= 3 ? r.k : ''; }
      if (e.es !== r.s) { e.es = r.s; e.querySelector('.es').textContent = '+' + fmt(r.s); }
      e.querySelector('.eb').style.transform = 'scaleX(' + (0.04 + 0.96 * r.s / top).toFixed(4) + ')'; e.classList.toggle('hot', !!r.hot); e.classList.toggle('mine', r.u === uid);
    });
    for (const [u, e] of M) if (!seen.has(u)) { e.remove(); M.delete(u); }
    box.style.height = Math.max(1, L.length) * H + 'px';
  }
  // топ-3 на карте: ниже — твоя строка, если ты не в тройке, и сколько клеток до следующего
  let euLK = 0, euLT = 0; const euFold = { get v() { try { return localStorage.getItem('pixwar-eu-fold') === '1'; } catch (e) { return false; } }, set v(x) { try { localStorage.setItem('pixwar-eu-fold', x ? '1' : '0'); } catch (e) { /* */ } } };
  function euLead() {
    let el = $('#eulead'); const on = EUM && LIVE && season && !liveLoading && !lapse && $('#start').hidden && $('#over').hidden;
    if (!el) { if (!on) return; el = document.createElement('section'); el.id = 'eulead'; el.className = 'hud'; el.setAttribute('aria-label', T('Кто больше захватил')); el.innerHTML = '<button type="button" class="elh" data-elead="fold"><span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="elb" data-elead="open"></div><p class="elm"></p><button type="button" class="elv" data-elead="open"></button>'; stage.appendChild(el); el.addEventListener('click', e => { const b = e.target.closest('[data-elead]'); if (!b) return; if (b.dataset.elead === 'fold') { euFold.v = !euFold.v; euLead(); } else { rankTab = 'c'; if (panel !== 'rank') openPanel('rank'); } }); }
    el.hidden = !on; if (!on) return; const L = euList(), me1 = L.findIndex(r => r.u === uid), fold = euFold.v, vis = fold ? [] : L.slice(0, 3); if (!fold && me1 > 2) vis.push(L[me1]);
    el.classList.toggle('fold', fold); el.querySelector('.elh span').textContent = fold && L.length ? '1. ' + publicName(L[0].u) + ' +' + fmt(L[0].s) : T('Лидеры'); el.querySelector('.elh').setAttribute('aria-expanded', String(!fold));
    const bx = el.querySelector('.elb'); bx.hidden = fold; euPaint(bx, vis, 25, false);
    const m = el.querySelector('.elm'), tx = fold ? '' : !L.length ? T('Пока никто ничего не захватил.') : me1 > 0 ? T('До ') + me1 + T('-го места ещё ') + fmt(L[me1 - 1].s - L[me1].s + 1) : me1 === 0 && L.length > 1 ? T('Отрыв от второго: ') + fmt(L[0].s - L[1].s) : ''; if (m.textContent !== tx) m.textContent = tx; m.hidden = !tx;
    const v = el.querySelector('.elv'), bt = fold || !euBetOpen() || euBets[uid] ? '' : T('Кто победит? 150 жетонов'); if (v.textContent !== bt) v.textContent = bt; v.hidden = !bt;
    // тебя обошли или ты обошёл — сразу видно, но не чаще раза в минуту
    if (me1 >= 0) { const k = me1 + 1; if (euLK && k !== euLK && Date.now() - euLT > 60000) { euLT = Date.now(); const o = L[k < euLK ? me1 + 1 : me1 - 1]; if (o) toast(k < euLK ? T('Ты обошёл: ') + publicName(o.u) + T('. Теперь ты ') + k + T('-й') : publicName(o.u) + T(' обходит тебя. Теперь ты ') + k + T('-й'), k > euLK, 4500); } euLK = k; }
  }
  // большая таблица: при открытии за пять секунд проигрывает весь турнир с начала, потом живёт сама
  let euRP = null, euRPlayed = false, euBoxEl = null;
  const euRaceHtml = () => '<div class="box erbox"><h3>' + esc(T('Гонка за Европу')) + '</h3><p class="mute">' + esc(T('Побеждает тот, кто к концу держит больше всех чужой земли. Стартовая земля не считается.')) + '</p><p class="ert" aria-hidden="true"></p><div class="erace"></div><button type="button" class="textlink" data-x="eurace">' + esc(T('Показать гонку с начала')) + '</button></div>';
  function euHistory() {
    const n = 64, now = Math.max(1, Math.min(seasonT(), closedAt)), cur = orig.slice(), cnt = new Int32Array(N + 1), P = euTop().map(r => { const p = [...players.values()].find(x => x.u === r[0]); return { u: r[0], c: cidOf(r[1]), t0: p.eut ? p.eut - season.start : 0, b: p.eub || 0 }; }), F = []; let q = 0;
    for (let k = 1; k <= n; k++) { const t = now * k / n; for (; q < recN && recT[q] <= t; q++) { const i = recE[q] >>> 8, v = recE[q] & 255, o = cur[i]; if (o === v) continue; if (land(o) && o !== orig[i]) cnt[o]--; if (land(v) && v !== orig[i]) cnt[v]++; cur[i] = v; } F.push({ t, L: P.map(p => ({ u: p.u, c: p.c, s: t >= p.t0 ? Math.max(0, cnt[p.c] - p.b) : 0 })).sort((a, b) => b.s - a.s || (a.u < b.u ? -1 : 1)).map((r, i) => ({ ...r, k: i + 1 })) }); }
    return F;
  }
  function euRace(play) {
    const box = $('#sbody .erace'); if (!box) { euRP = null; return; }
    const go = () => { if (!box.isConnected || recMiss) return; const F = euHistory(); if (F.length && F[F.length - 1].L.some(r => r.s > 0)) { euRP = { F, t: performance.now(), k: -1 }; euRStep(); } };
    if (play && !calmMotion) { if (!recMiss) go(); else { recWait.push(go); recNeed(); } }
    if (!euRP) euPaint(box, euList(), 46, true);
  }
  function euRStep() {
    const o = euRP, box = $('#sbody .erace'); if (!o) return; if (!box) { euRP = null; return; }
    const k = Math.min(o.F.length, Math.floor((performance.now() - o.t) / 85)), lab = $('#sbody .ert');
    if (k >= o.F.length) { euRP = null; if (lab) lab.textContent = ''; box.classList.remove('run'); euPaint(box, euList(), 46, true); return; }
    if (k !== o.k) { o.k = k; const f = o.F[k], h = Math.floor(f.t / 36e5); box.classList.add('run'); if (lab) lab.textContent = T('День ') + (Math.floor(h / 24) + 1) + ', ' + String(h % 24).padStart(2, '0') + ':00'; euPaint(box, f.L, 46, true); }
    requestAnimationFrame(euRStep);
  }
  // прогноз: первые сутки каждый может назвать победителя, угадавшим 150 жетонов. Записывает сервер (POST /eu {act:'bet', p})
  const EU_BET = 150, euBetOpen = () => EUM && !sealed && Date.now() < EU_T0 + 864e5; let euBets = {}, euBetUn = null, euBetBusy = false;
  function euBetWatch() { if (euBetUn || !db || !(EUM || Date.now() > EU_T1)) return; try { euBetUn = db.doc('game/euBetV1').onSnapshot(d => { const x = d.exists && d.data(); euBets = x && x.l && typeof x.l === 'object' ? x.l : {}; for (const k in euBets) if (!Array.isArray(euBets[k])) delete euBets[k]; else euBets[k] = euBets[k][0]; if (panel === 'rank' && rankTab === 'c') { const q = $('#sbody .eubet'); if (q) q.outerHTML = euBetHtml(); } euBetPay(); }, () => {}); } catch (e) { /* */ } }
  function euBetHtml() {
    const mine = euBets[uid], n = {}; let all = 0; for (const k in euBets) { n[euBets[k]] = (n[euBets[k]] || 0) + 1; all++; }
    const P = [...players.values()].filter(p => !p.obs && !isBoss(p.u) && !euDq(p.u)).map(p => ({ u: p.u, c: p.ci, v: n[p.u] || 0 })).sort((a, b) => b.v - a.v || (publicName(a.u) < publicName(b.u) ? -1 : 1)), open = euBetOpen(); if (!P.length || !open && !all) return '<div class="eubet"></div>';
    return '<div class="box eubet"><h3>' + esc(T('Кто победит?')) + '</h3><p class="mute">' + esc(open ? T('Угадай победителя и получи 150 жетонов. Выбор можно менять до ') + new Date(EU_T0 + 864e5).toLocaleString(LOC, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '.' : mine ? T('Твой прогноз: ') + publicName(mine) + '.' : T('Прогнозы закрыты.')) + '</p><div class="ebl">' +
      P.map(p => { const pc = all ? Math.round(p.v / all * 100) : 0; return '<button type="button" data-ebet="' + esc(p.u) + '" aria-pressed="' + (mine === p.u) + '"' + (!open || p.u === uid ? ' disabled' : '') + '><i style="transform:scaleX(' + pc / 100 + ')"></i>' + flagImg(p.c, 15, 1) + '<span>' + esc(publicName(p.u)) + '</span><b>' + pc + '%</b></button>'; }).join('') + '</div></div>';
  }
  async function euBetSend(u) {
    if (euBetBusy || !euBetOpen()) return; const A = window.PIXWAR_SITE && window.PIXWAR_AUTH; if (A && A.member && !A.member()) { A.gate({ reason: 'sign' }); return; }
    euBetBusy = true; const was = euBets[uid]; euBets[uid] = u; const q = () => { const e = $('#sbody .eubet'); if (e) e.outerHTML = euBetHtml(); }; q();
    try { await store.post('eu', { act: 'bet', p: u }); toast(T('Прогноз принят: ') + publicName(u), false, 3500); } catch (z) { if (was) euBets[uid] = was; else delete euBets[uid]; q(); toast(z && z.message === 'closed' ? T('Прогнозы закрыты.') : T('Не получилось. Попробуй ещё раз'), true, 4000); }
    euBetBusy = false;
  }
  // турнир кончился: угадавшему один раз начисляем жетоны
  function euBetPay() { const w = window.PIXWAR_EUWIN; if (!euHall || !w || !B || !bagReady || B.eub || !uid || euBets[uid] !== w.u) return; B.eub = 1; earn(EU_BET, T('победитель угадан')); bagTouch(); }
  setInterval(() => { if (!LIVE || !db) return; euBetWatch(); if (euHall) euBetPay(); if (!EUM) return; euLead(); if (!euRP && panel === 'rank' && rankTab === 'c') euRace(false); }, 1000);
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ebet],[data-x=eurace]'); if (!b || b.disabled) return; if (b.dataset.ebet) euBetSend(b.dataset.ebet); else if (!euRP) euRace(true); });
  // итоги турнира: победитель — первый в списке захвативших (eu в документе зала славы)
  let euHall = null;
  function euWinSet(d) { euHall = d; if (Array.isArray(d.eu)) window.PIXWAR_EUTOP = d.eu.filter(r => Array.isArray(r) && !isBoss(r[0]) && Number(r[2]) > 0).slice(0, 3).map(r => [String(r[0]), String(r[1]), Number(r[2])]); const w = Array.isArray(d.eu) && d.eu.find(r => Array.isArray(r) && !isBoss(r[0]) && Number(r[2]) > 0); if (w && !(window.PIXWAR_EUWIN && window.PIXWAR_EUWIN.u === w[0])) window.PIXWAR_EUWIN = { u: String(w[0]), c: String(w[1]), n: Number(w[2]) }; }
  const euRows = (L, k) => '<ol class="eutop">' + L.slice(0, k).map(r => { const c = cidOf(r[1]); return '<li' + (r[0] === uid ? ' class="mine"' : '') + '><span>' + (c > 0 ? flagImg(c, 14, 1) + ' ' + esc(C[c].n) : esc(r[1])) + '</span><small>' + nameHtml(r[0]) + '</small><b>+' + fmt(r[2]) + '</b></li>'; }).join('') + '</ol>';
  const euHallBox = () => { const d = euHall, L = d && Array.isArray(d.eu) ? d.eu : []; if (!L.length) return ''; const w = window.PIXWAR_EUWIN; return '<div class="box hallS"><h3>' + esc(T('Битва за Европу')) + '</h3><p class="mute" style="margin:0 0 8px;font-size:13px">' + dmy(d.start) + ' — ' + dmy(d.end) + '</p>' + (w ? euCard(w.u) : '') + euRows(L, 5) + '</div>'; };
  function hallTab() {
    if (EUM) return euHallBox() || '<p class="mute">' + esc(T('Здесь появится победитель турнира. Прошлые сезоны вернутся вместе с картой мира.')) + '</p>';
    const list = [...hall.values()].sort((a, b) => b.n - a.n);
    if (!list.length) return T('<p class="mute">Зал славы пополнится, когда закончится первый сезон: сюда попадут страна-победитель и лучшие игроки.</p>');
    const tot = new Map();
    for (const s of list) for (const r of s.pl) { if (!Array.isArray(r) || typeof r[0] !== 'string' || isBoss(r[0])) continue; const o = tot.get(r[0]) || { p: 0, cap: 0, inv: 0, n: 0 }; o.p += Number(r[2]) || 0; o.cap += Number(r[3]) || 0; o.inv += Number(r[5]) || 0; o.n++; tot.set(r[0], o); }
    const champs = [...tot.entries()].sort((a, b) => b[1].p - a[1].p).slice(0, 10);
    let h = euHallBox() + T('<div class="box"><h3>Лучшие игроки за всё время</h3>') + (champs.length ? T('<table><thead><tr><th class="n">#</th><th>Игрок</th><th class="n">Очков</th><th class="n">Сезонов</th></tr></thead><tbody>') + champs.map(([u, o], n) => '<tr' + (u === uid ? ' class="mine"' : '') + '><td class="n">' + (n + 1) + '</td><td>' + avatarHtml(u) + nameHtml(u) + '</td><td class="n">' + fmt(o.p) + '</td><td class="n">' + o.n + '</td></tr>').join('') + '</tbody></table>' : T('<p class="mute" style="margin:0">Пока пусто.</p>')) + '</div>';
    for (const s of list) {
      const best = s.pl.find(r => Array.isArray(r) && !isBoss(r[0])), inv = s.pl.filter(r => Number(r[5]) > 0 && !isBoss(r[0])).sort((a, b) => b[5] - a[5])[0];
      h += T('<div class="box hallS"><h3>Сезон ') + s.n + '</h3><p class="mute" style="margin:0 0 8px;font-size:13px">' + dmy(s.start) + ' — ' + dmy(s.end) + (s.early ? T(' · закончен досрочно') : '') + '</p>';
      if (s.aw) {
        for (const [k2, t2, d2, f] of [['imp', T('Империя'), T('больше всех клеток'), x => fmt(x) + ' ' + plural(x, T('клетка'), T('клетки'), T('клеток'))], ['exp', T('Экспансия'), T('больше всех чужой земли'), x => fmt(x) + ' ' + plural(x, T('клетка'), T('клетки'), T('клеток'))], ['pro', T('Прорыв'), T('рост от старта'), x => pct(x)]]) {
          const r = s.aw[k2]; if (!Array.isArray(r) || typeof r[0] !== 'string' || !r[0] || !(Number(r[1]) > 0)) continue;
          const tops = Array.isArray(r[2]) ? r[2].filter(x => Array.isArray(x) && typeof x[0] === 'string') : [];
          h += '<div class="nom ' + k2 + '"><div class="nh"><b>' + t2 + '</b><span>' + d2 + '</span></div><div class="nw">' + cChip(r[0]) + '<span class="nv">' + f(Number(r[1])) + '</span></div>' +
            (tops.length ? T('<div class="np"><span class="mute">Лучшие игроки страны:</span> ') + tops.map((x, q) => '<span class="pp">' + (q + 1) + '. ' + nameHtml(x[0]) + (Number(x[1]) > 0 ? ' · ' + fmt(Number(x[1])) + ' ' + plural(Number(x[1]), T('очко'), T('очка'), T('очков')) : '') + '</span>').join('') + '</div>' : '') + '</div>';
        }
      } else h += T('<div class="rw"><span>Победитель</span><b>') + cChip(s.win) + ', ' + fmt(s.cells) + '</b></div>';
      h += (best && best[2] > 0 ? T('<div class="rw"><span>Лучший игрок сезона</span><span>') + nameHtml(best[0]) + ' · ' + esc(cName(best[1])) + ' · ' + fmt(Number(best[2]) || 0) + '</span></div>' : '') +
        (inv ? T('<div class="rw"><span>Позвал больше всех</span><span>') + nameHtml(inv[0]) + ' · ' + inv[5] + '</span></div>' : '');
      const hm = s.hm && typeof s.hm === 'object' ? s.hm : null, ok = r => Array.isArray(r) && typeof r[0] === 'string' && Number(r[2]) > 0;
      if (hm && ['don', 'ses', 'cells', 'city'].some(k => ok(hm[k]))) {
        const who = r => nameHtml(r[0]) + (r[1] ? ' · ' + esc(cName(r[1])) : '');
        h += T('<div class="hm"><h4>Достойны упоминания</h4>') +
          (ok(hm.don) && DONS[hm.don[2]] ? T('<div class="rw"><span>Самый большой донат</span><span>') + who(hm.don) + ' · <b style="color:' + DONS[hm.don[2]].col + '">' + DONS[hm.don[2]].n + '</b></span></div>' : '') +
          (ok(hm.ses) ? T('<div class="rw"><span>Самый долгий сеанс</span><span>') + who(hm.ses) + ' · <b>' + hdur(Number(hm.ses[2])) + '</b></span></div>' : '') +
          (ok(hm.cells) ? T('<div class="rw"><span>Больше всех закрасил</span><span>') + who(hm.cells) + ' · <b>' + fmt(Number(hm.cells[2])) + '</b></span></div>' : '') +
          (ok(hm.city) ? T('<div class="rw"><span>Решающие удары по городам</span><span>') + who(hm.city) + ' · <b>' + fmt(Number(hm.city[2])) + '</b></span></div>' : '') + '</div>';
      }
      h += T('<div class="rw"><span>Игроков в сезоне</span><b>') + (s.pl.length + (s.boss ? 1 : 0)) + '</b></div>' + (s.pl.length ? '<button type="button" class="btn" data-x="cer" data-n="' + s.n + '">' + esc(T('Смотреть церемонию')) + '</button>' : '') + '</div>';
    }
    return h;
  }
  // длительность для зала славы: «2 ч 15 мин»
  const hdur = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + T(' ч') + (m % 60 ? ' ' + (m % 60) + T(' мин') : '') : m + T(' мин'); };
  function supTab() {
    const now = Date.now(), act = [...sups.values()].map(x => ({ u: x.u, t: supOfU(x.u), e: Math.max(0, ...x.p.filter(q => q.s <= now && now < q.e).map(q => q.e)) })).filter(x => x.t).sort((a, b) => b.t - a.t);
    let h = act.length ? T('<table><thead><tr><th>Игрок</th><th>Звание</th><th class="n">До</th></tr></thead><tbody>') + act.map(x => '<tr' + (x.u === uid ? ' class="mine"' : '') + '><td>' + nameHtml(x.u) + '</td><td>' + DONS[x.t].n + '</td><td class="n">' + dmy(x.e) + '</td></tr>').join('') + '</tbody></table>'
      : T('<p class="mute" style="margin:0">Пока никто не поддержал игру. Первые поддержавшие попадут сюда и в титры таймлапса.</p>');
    const fo = [...sups.values()].filter(x => x.f);
    if (fo.length) h += '<div class="box" style="margin-top:10px;border-color:#A06A00"><h3 style="color:#A06A00">' + esc(T('Зал основателей')) + '</h3><p class="mute" style="margin:0 0 6px;font-size:13px">' + esc(T('Все, кто был Основателем игры, — навсегда.')) + '</p>' + fo.map(x => nameHtml(x.u)).join(' · ') + '</div>';
    return h + T('<button type="button" class="btn gold" data-open="sup">Как поддержать игру</button>');
  }
  // ---------- магазин (Stripe, сервер на Cloudflare) ----------
  // Купленное ложится в shopEffectsV1 — его читают все, поэтому карта у всех считается одинаково.
  const Shop=window.PWStore;
  const store=window.createPWStore({
    lang:LANG, esc, toast:(t,b,m)=>toast(t,b,m,true), icons:()=>ICON, uid:()=>uid, lookIcon, openLook:()=>openLook(),
    donInfo:k=>DON_PERKS[k].join(' · '), donPerks:k=>DON_PERKS[k], shop2:()=>SHOP2_T0, eum:()=>EUM, infLeft:()=>infLeft(), raid:()=>raidBox(), donStar:k=>'<span style="color:'+DONS[k].col+'" class="'+(k>=3?'stk':'')+'">'+STAR+'</span>',
    state:()=>({live:LIVE,me,uid,ready:bagReady,bag:B,st,season:LIVE?season:st?.season,
      active:!!(me&&st&&!st.season.over&&!lapse&&(!LIVE||(seasonActive()&&!liveLoading&&canWrite))),
      player:LIVE?players.get(myPid):st, country:C[me], world:W, orig,own, cols:COLS, rows:ROWS,
      page:panel, inventory:storeRemaining(), max:maxE, interval:regenMs,
      isCapital:i=>capCoreSet.has(i), unlim:unl(), limitOn:bombLimitOn(Date.now())&&!eqOn(Date.now()),noLim:eqOn(Date.now()), lost:!!me&&homeN[me]<start0[me], capital:!!me&&!!capOf[me]&&capOf[me].zone.some(i=>own[i]!==me), territory:me?cellsOf[me].length:0}),
    rerender:()=>{if(panel==='sup'||panel==='prog')renderPanel();if(st)renderEnergy();renderLevel()},
    open:()=>{if(panel!=='sup')openPanel('sup');else renderPanel()},
    close:()=>{if(panel==='sup'){panel=null;renderPanel()}},
    // изменилась книга покупок: пересчитать карту с первого затронутого момента (как при опоздавшем ходе)
    changed:(from)=>{refreshNames();if(LIVE&&season&&!liveLoading&&!sealed){if(!(from>-Infinity)||from<=season.start)dirtyHistory=true;else if(from!==Infinity)dirtyFrom=Math.min(dirtyFrom,from-season.start);applyStream(timeNow())}
      if(st){renderEnergy();renderMe()}if(panel==='sup'||panel==='rank'||panel==='prog')renderPanel();req()},
    save:()=>{bagTouch();saveSoon()}, cheer:()=>jingle('city-won'),
    point:i=>{const [x,y]=xyOf(i);return [sx(x+S/2),sy(y+S/2)]}
  });
  // ---------- полоса прогресса сверху: уровень, шкала до следующего и подарок, если есть незабранные награды ----------
  let lvWas=null,lvT=0;
  function renderLevel(){
    const el=$('#lvl');if(!el)return;
    const on=me&&st&&bagReady&&!lapse&&$('#start').hidden&&!$('#dock').hidden;
    const hd=on&&B.h[today()]||[0,0,0];
    if(on)store.mark({taken:hd[0],back:hd[1],hits:hd[2],crate:B.dd===today()&&!B.ch.c&&(!CR||CR.k!=='c'),quiz:quiz._t.state().a.length>=3});
    const v=on?store.levelState():null;
    el.hidden=!v;if($('#stage').classList.contains('haslvl')!==!!v){$('#stage').classList.toggle('haslvl',!!v);placeStorm()}
    if(!v){lvWas=null;return}
    const key=v.level+':'+v.xp+':'+v.count;if(lvWas&&lvWas.key===key)return;
    const was=lvWas,bar=el.querySelector('.fill'),put=()=>{
      el.querySelector('.lv b').textContent=v.level;bar.style.width=v.xp+'%';
      el.querySelector('em').textContent=v.max?T('Прогресс · все уровни'):T('Прогресс')+' · '+v.xp+' / 100';
    };
    lvWas={...v,key};
    el.querySelector('.lv i').textContent=T('ур.');
    el.classList.toggle('gift',v.count>0);el.querySelector('.gf span').textContent=v.count||'';
    el.setAttribute('aria-label',T('Прогресс: уровень ')+v.level+(v.max?'':', '+v.xp+' / 100')+(v.count?T('. Наград ждёт: ')+v.count:''));
    if(was&&v.total>was.total){const f=el.querySelector('.gain');f.textContent='+'+(v.total-was.total);f.classList.remove('go');void f.offsetWidth;f.classList.add('go')}
    clearTimeout(lvT);
    if(was&&v.level>was.level){
      // шкала доезжает до конца, вспыхивает и начинается заново уже на новом уровне
      bar.style.width='100%';el.classList.add('up');toast(T('Новый уровень: ')+v.level+(v.count?T('. Забери награду сверху'):''),false,3500);
      lvT=setTimeout(()=>{bar.style.transition='none';bar.style.width='0%';void bar.offsetWidth;bar.style.transition='';put();setTimeout(()=>el.classList.remove('up'),700)},650);
    }else put();
  }
  setInterval(renderLevel,400);
  shopBookOf=u=>store.book(u);
  const myBook=()=>store.book(LIVE?uid:'local');
  const currentPerks=()=>Shop.perks(myBook(),Date.now());
  function reserve(p,t,book,clock){
    if(!clock||!p||!book?.drops?.length)return {bombs:0,energy:0,raids:0};
    const total=Shop.drops(book,clock,t);
    return {bombs:Math.max(0,total.bombs-(p.usedPaidBombs||0)),energy:Math.max(0,total.energy-(p.usedPaidEnergy||0)),raids:Math.max(0,total.raids-(p.usedRaids||0))};
  }
  // до какого времени у игрока действует купленный безлимит (0 — нет)
  const paidInf=(p,t)=>{if(!LIVE||!season||t<SHOP2_T0||!p)return 0;const b=store.book(p.u);return b&&b.drops&&b.drops.length?Shop.infEnd(b,season,t):0};
  function storeRemaining(){
    return reserve(LIVE?players.get(myPid):st,Date.now(),myBook(),LIVE?season:st?.season);
  }
  function availableBombs(){return (st?.bombs||0)+storeRemaining().bombs}
  // Не больше 5 взрывов за сутки (UTC): со второго сезона — всегда, в первом — с момента LIM_T0, когда открылись продажи.
  // Более ранние ходы пересчитываются по-старому. t — обычное время, не время сезона.
  const LIM_T0=(/^localhost$/.test(location.hostname)&&window.__limT0)||Date.UTC(2026,11,24,3,5);
  const bombLimitOn=t=>!LIVE||season?.shopRules===1||t>=LIM_T0;
  function bombLimit(p,t){
    if(!bombLimitOn(t)||eqOn(t))return false;
    return p?.storeDay===Shop.iso(t)&&(p.storeCount||0)>=Shop.LIMIT;
  }
  // С PAID_T0 лимит касается только обычных бомб: купленные взрываются сверх него и в счёт не идут.
  // own — обычная бомба, paid — купленная, limit — обычные на сегодня исчерпаны, none — бомб нет
  const PAID_T0=(/^localhost$/.test(location.hostname)&&window.__paidT0)||Date.UTC(2026,11,24,13,26);
  function blastFrom(p,t,paid){
    const cap=bombLimit(p,t);
    if(cap&&t<PAID_T0)return 'limit';
    if(!cap&&p.bombs>0)return 'own';
    if(paid()>0)return 'paid';
    return cap&&p.bombs>0?'limit':'none';
  }
  const myBlast=()=>LIVE?blastFrom(players.get(myPid)||st,Date.now(),()=>storeRemaining().bombs):blastFrom(st,Date.now(),()=>storeRemaining().bombs);
  function countBomb(p,t){
    const d=Shop.iso(t);
    if(p.storeDay!==d){p.storeDay=d;p.storeCount=0}
    p.storeCount++;
  }
  // ---------- донат: витрина с ценами (оплата появится на своём сайте) ----------
  const COIN_PACKS = [[300, '1 €'], [1000, '3 €', T('выгоднее на 10%')], [2500, '6 €', T('выгоднее на 28%')]];
  // предметы за деньги — наборами, по цене жетонов: 300 жетонов = 1 €
  const MONEY_ITEMS = { bomb: [5, '1 €'], ration: [5, '0,70 €'], march: [3, '0,50 €'], shield: [3, '0,80 €'] };
  const SOON = T('<small>скоро</small>');
  // ручная выдача донатных званий владельцем (без оплаты)
  function ownerGrantHtml() {
    let h = '';
      const list = [...players.entries()];
      h += T('<div class="box"><h3>Выдать статус вручную</h3><p class="mute" style="margin:0 0 8px;font-size:13px">Видно только тебе как владельцу. Оформление на 30 дней.</p>') +
        (list.length ? T('<label class="mute" style="font-size:13px;display:flex;flex-direction:column;gap:4px">Игрок<select id="gpl">') + list.map(([pid, p]) => '<option value="' + esc(pid) + '">' + esc(publicName(p.u)) + ' — ' + esc(cName(p.c)) + (pid === myPid ? T(' (ты)') : '') + '</option>').join('') + '</select></label>' +
        T('<label class="mute" style="font-size:13px;display:flex;flex-direction:column;gap:4px;margin-top:8px">Уровень<select id="gtier">') + DONS.slice(1).map((d, k) => '<option value="' + (k + 1) + '">' + esc(d.n) + '</option>').join('') + T('</select></label>') +
        T('<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn gold" data-x="grant">Выдать на 30 дней</button><button type="button" class="btn" data-x="revoke">Снять статус</button></div>')
        : T('<p class="mute" style="margin:0">В этом сезоне ещё нет игроков.</p>')) + '</div>';
    return h;
  }
  function supView() {
    if (store && window.PWStore) {
      let h2 = store.view();
      if (LIVE && amOwner) h2 += ownerGrantHtml();
      return h2;
    }
    const s = sups.get(myPid), pt = paidTier();
    let h = T('<p class="donlead">Донат помогает игре жить. Оплата пока не подключена: здесь витрина с ценами, кнопки заработают, когда игра переедет на свой сайт.</p>');
    h += T('<div class="box"><h3>Жетоны</h3><p class="mute" style="margin:0 0 4px;font-size:13px">Жетоны тратятся в лавке обоза на бомбы, сухпайки, марш-броски и щиты.</p>') +
      COIN_PACKS.map(([n, pr, note]) => '<div class="item">' + ICON.coins + '<div><b>' + fmt(n) + T(' жетонов</b>') + (note ? '<span class="mute">' + note + '</span>' : '') + '</div><button type="button" class="btn money" disabled>' + eur(pr) + SOON + '</button></div>').join('') + '</div>';
    h += T('<div class="box"><h3>Предметы</h3><p class="mute" style="margin:0 0 4px;font-size:13px">Попадают сразу в ранец. Применять можно без дневного лимита.</p>') +
      ITEM_KEYS.map(k => '<div class="item">' + ICON[k] + '<div><b>' + esc(ITEMS[k].n) + ' × ' + MONEY_ITEMS[k][0] + '</b><span>' + esc(ITEMS[k].d) + '</span></div><button type="button" class="btn money" disabled>' + eur(MONEY_ITEMS[k][1]) + SOON + '</button></div>').join('') + '</div>';
    h += donBox(true);
    return h;
  }
  // статус хранится как список периодов {t: звание, s: с, e: до}. Прошлое не переписывается:
  // снять — значит закончить текущий период сейчас, выдать — начать новый с этой минуты.
  async function grantSup(remove) {
    if(!LIVE||!amOwner||!canWrite)return;
    const pid = $('#gpl') && $('#gpl').value, p = pid && players.get(pid); if (!p) return;
    const ref = db.collection('supportersV2').doc(pid), now = Date.now(), old = sups.get(pid);
    const per = (old ? old.p : []).map(q => ({ t: q.t, s: q.s, e: q.e > now ? now : q.e })).filter(q => q.e > q.s).slice(-40);
    try {
      if (remove) { await ref.set({ u: p.u, tier: 0, since: now, until: now, p: per, f: !!(old && old.f) }); toast(T('Статус снят')); }
      else {
        const tier = Math.min(5, Math.max(1, Number($('#gtier').value) || 1));
        per.push({ t: tier, s: now, e: now + 30 * 864e5 });
        await ref.set({ u: p.u, tier, since: now, until: now + 30 * 864e5, p: per, f: !!(old && old.f) || tier === 5 });
        toast(T('Звание «') + DONS[tier].n + T('» выдано на 30 дней'));
      }
    } catch (e) { toast(T('Не удалось: менять статусы может только владелец карты'), true); }
  }
  // титры таймлапса: «Генералы сезона» (звание за игру на конец сезона) и «Сезон поддержали» (донат, основатели первыми)
  function credits() {
    if (!season) return '';
    const end = sealed && season ? Math.min(Date.now(), season.start + SEASON) : Date.now();
    const sup = [...sups.values()].map(x => ({ u: x.u, f: x.f, t: Math.max(0, ...x.p.filter(q => q.s < end && q.e > season.start).map(q => q.t)) })).filter(x => x.t)
      .sort((a, b) => (b.t === 5) - (a.t === 5) || b.t - a.t);
    const gen = [...players.values()].filter(p => p.rank >= 5 && !p.anon && !isBoss(p.u)).slice(0, 80);
    let h = '';
    if (gen.length) h += '<p class="sup"><span class="mute">' + esc(T('Генералы сезона:')) + '</span> ' + gen.map(p => nameHtml(p.u)).join(' · ') + '</p>';
    if (sup.length) h += '<p class="sup"><span class="mute">' + esc(T('Сезон поддержали:')) + '</span> ' + sup.map(x => nameHtml(x.u)).join(' · ') + '</p>';
    return h;
  }
  // ---------- звания за игру: опыт вместо доната ----------
  // Опыт даётся за полезные действия, а не за клики; за закраски есть дневной лимит.
  // Звание считается по опыту за последние 30 дней: бросил играть — звание постепенно уходит, как и платный статус через 30 дней.
  const XP_CAP = 200, XP_LOGIN = 20, XP_INV = 100, RANK = [0, 300, 1000, 2200, 3800, 5500];
  const xps = new Map(); // id игрока → { день: опыт }
  const xp30=days=>recentXp({xpDays:days},Date.now());
  const rankOf = x => { let r = 0; while (r < 5 && x >= RANK[r + 1]) r++; return r; };
  const myXp = () => xp30(st && st.xpDays);
  const earnedOfU = u => (u && u === uid ? rankOf(myXp()) : rankOf(xp30(xps.get(u))));
  // метки «Атака/Защита сюда» — с Лейтенанта
  const tierOfU = u => earnedOfU(u);
  // звания за игру: что даёт каждое — отдельной карточкой своего цвета
  const RANK_PERKS = [null,
    [T('Значок ☆ у имени'), T('+2 к запасу энергии')],
    [T('+4 к запасу энергии'), T('Энергия копится в 1,1 раза быстрее'), T('Синее имя в рейтинге')],
    [T('+6 к запасу энергии'), T('Энергия копится в 1,2 раза быстрее'), T('Метки союзникам: «Атака сюда» и «Защита сюда»'), T('+2 жетона в день')],
    [T('+8 к запасу энергии'), T('Энергия копится в 1,35 раза быстрее'), T('+1 бомба раз в 2 дня'), T('Кнопка «Сбор!»: раз в день зовёт твою страну в бой через Discord'), T('+2 жетона в день')],
    [T('+10 к запасу энергии'), T('Энергия копится в 1,5 раза быстрее'), T('+1 бомба каждый день'), T('Золотое имя и место в титрах «Генералы сезона»'), T('Всё остальное, что у Полковника')]];
  function rankBox() {
    const x = myXp(), r = rankOf(x), next = r < 5 ? RANK[r + 1] : 0, pct = next ? Math.min(100, Math.round((x - RANK[r]) / (next - RANK[r]) * 100)) : 100, g = st.xpDay === today() ? st.xpG || 0 : 0;
    let h = '<div class="box rkhead"' + (r ? ' style="--rc:' + RANKS[r].col + '"' : '') + T('><h3>Твоё звание</h3><p class="rknow">') + (r ? STAR_O + ' ' + RANKS[r].n : T('Новобранец')) + '</p>' +
      T('<div class="xpbar" role="img" aria-label="Прогресс звания"><i style="width:') + pct + '%"></i></div>' +
      '<p style="margin:6px 0 0">' + fmt(x) + T(' опыта за 30 дней') + (next ? T(' · до «') + RANKS[r + 1].n + T('» ещё ') + fmt(next - x) : T(' · высшее звание')) + '</p></div>';
    h += T('<div class="box"><h3>Звания за игру</h3><p class="mute" style="margin:0 0 4px;font-size:13px">Звание считается по опыту за последние 30 дней. Перестал играть — опыт уходит, и звание вместе с ним.</p>');
    for (let k = 1; k <= 5; k++) {
      const Tv = RANKS[k], got = r >= k, cur = r === k;
      h += '<div class="rk' + (got ? ' got' : '') + (cur ? ' cur' : '') + '" style="--rc:' + Tv.col + '"><div class="rh"><b>' + STAR_O + ' ' + Tv.n + '</b><span class="need">' + (cur ? T('твоё звание') : got ? TICK + T(' получено') : T('от ') + fmt(RANK[k]) + T(' опыта')) + '</span></div>' +
        '<ul>' + RANK_PERKS[k].map(t => '<li>' + t + '</li>').join('') + '</ul></div>';
    }
    h += T('</div><div class="box"><h3>Как получить опыт</h3>') +
      T('<div class="rw"><span>Удар по чужой земле</span><b>+2</b></div><div class="rw"><span>Удар по захваченной родине</span><b>+3</b></div>') +
      T('<div class="rw"><span>Зайти в игру за день</span><b>+') + XP_LOGIN + T('</b></div><div class="rw"><span>Друг взял 5 разных клеток</span><b>+') + XP_INV + '</b></div>' +
      T('<div class="rw"><span>Твоя страна в тройке сезона</span><b>до +150</b></div><div class="rw"><span>Ты в тройке игроков сезона</span><b>+100</b></div>') +
      T('<div class="rw"><span>Сегодня за закраски</span><b>') + g + ' / ' + XP_CAP + '</b></div>' +
      T('<p class="mute" style="margin:8px 0 0;font-size:13px">За одну и ту же клетку опыт даётся раз в минуту.</p>') +
      T('<p class="mute" style="margin:4px 0 0;font-size:13px">Очко рейтинга за её захват — раз в 5 минут.</p></div>');
    h += donBox(false);
    return h;
  }
  // донатные звания: отдельная лестница; игровые бонусы не складываются со званием за игру — действует больший
  function donBox(shop) {
    const pt = paidTier(), s = sups.get(myPid);
    let h = T('<div class="box"><h3>Донатные звания</h3><p class="mute" style="margin:0 0 4px;font-size:13px">На 30 дней. Бонусы прибавляются ко всему, что ты заработал игрой, даже если там уже максимум.</p>');
    for (let k = 1; k <= 5; k++) {
      const Tv = DONS[k], cur = pt === k;
      h += '<div class="rk' + (pt >= k ? ' got' : '') + (cur ? ' cur' : '') + '" style="--rc:' + Tv.col + '"><div class="rh"><b><span class="' + (k >= 3 ? 'stk' : '') + '">' + STAR + '</span> ' + Tv.n + '</b><span class="need">' + (cur ? T('твоё звание') : (shop ? '<button type="button" class="btn money" disabled>' + Tv.price + SOON + '</button>' : Tv.price + T(' / 30 дней'))) + '</span></div>' +
        '<ul>' + DON_PERKS[k].map(t => '<li>' + t + '</li>').join('') + '</ul></div>';
    }
    if (pt && s) h += '<p style="margin:8px 0 0">' + STAR + T(' Ты — ') + DONS[pt].n + T('. Действует до ') + dmy(Math.max(...(supsByU.get(uid) || []).filter(q => q.t === pt).map(q => q.e), Date.now())) + T('. Спасибо!') + '</p>';
    return h + '</div>';
  }
  // ---------- метки союзникам ----------
  // ---------- обоз: жетоны, ящики, задания дня, ордена, послужной список ----------
  // Кошелёк и прогресс — личный документ игрока (data/users/<id>/bag), общий для всех его устройств; в локальной игре — в браузере.
  // Предметы, которые меняют общую карту (бомба, сухпаёк, марш-бросок, щит), уходят событием в журнал сезона:
  // у всех игроков их действие считается одинаково, а дневной лимит на них проверяет сам журнал.
  const ITEMS = {
    bomb: { n: T('Бомба'), d: T('закрасить 3×3 у своей границы'), price: 60, day: 3 },
    ration: { n: T('Сухпаёк'), d: T('+10 энергии сразу, но не больше полного запаса'), price: 40, day: 3 },
    march: { n: T('Марш-бросок'), d: T('энергия копится в 1,5 раза быстрее в течение часа, с другими бонусами максимум в 2 раза'), price: 50, day: 2 },
    shield: { n: T('Щит'), d: T('прикрывает участок 3×3 твоей страны на 10 минут: на каждую клетку врагу нужно на один удар больше'), price: 80, day: 3 }
  };
  const ITEM_KEYS = ['bomb', 'ration', 'march', 'shield'];
  const SHIELD_MS = 600000, MARCH_MS = 3600000, COIN_LOGIN = 3, CELL_COIN_CAP = 20, CELL_COIN = 15, CAP_COIN = 17;
  const CHESTS = { s: { n: T('Сезонная посылка'), col: '#A9342B', how: T('за участие в сезоне') }, c: { n: T('Обычный ящик'), col: '#7C6A3E', how: T('каждый день за вход') }, r: { n: T('Редкий ящик'), col: '#2457A6', how: T('за все три задания дня') }, g: { n: T('Генеральский ящик'), col: '#8A5A00', how: T('за каждые 7 дней подряд и места в тройке сезона') } };
  const QPOOL = [['paint', 40, 8], ['foe', 20, 10], ['retake', 5, 10], ['hits', 10, 8], ['big', 10, 12], ['capz', 3, 13], ['city', 1, 13], ['bomb', 1, 7], ['pocket', 1, 13]];
  const cellsW = n => n + ' ' + plural(n, T('клетку'), T('клетки'), T('клеток'));
  const qText = (k, n) => ({ paint: T('Закрась ') + cellsW(n), foe: T('Захвати ') + cellsW(n) + T(' у других стран'), retake: T('Отбей ') + cellsW(n) + T(' своей страны'), hits: T('Нанеси ') + n + ' ' + plural(n, T('удар'), T('удара'), T('ударов')) + T(' по крепким клеткам'), big: T('Захвати ') + cellsW(n) + T(' у страны крупнее твоей'), capz: T('Закрась ') + cellsW(n) + T(' в зоне чужой столицы'), city: T('Возьми город'), bomb: T('Взорви бомбу'), pocket: T('Закрой котёл') }[k] || k);
  const ORDERS = [
    ['storm', T('Штурмовик'), T('клеток закрашено всего'), b => b.tot.p, [100, 1000, 10000]],
    ['capital', T('Взятие столицы'), T('столиц взято'), b => b.tot.cap, [1, 5, 20]],
    ['blitz', T('Ударник'), T('клеток за один день'), b => b.tot.best, [50, 150, 400]],
    ['loyal', T('Верность'), T('дней подряд в игре'), b => b.tot.sm, [3, 7, 30]],
    ['guard', T('Оборона'), T('своих клеток отбито'), b => b.tot.r, [20, 200, 1000]],
    ['sapper', T('Подрывник'), T('бомб взорвано'), b => b.tot.b, [1, 10, 50]],
    ['duty', T('Исполнительность'), T('заданий дня выполнено'), b => b.tot.q, [5, 30, 150]],
    ['recruit', T('Вербовщик'), T('друзей пришло по зову'), b => b.tot.inv, [1, 3, 10]],
    ['vet', T('Ветеран'), T('сезонов сыграно'), b => (b.szl || []).length, [2, 5, 10]],
    ['bond', T('Боевое братство'), T('ходов подарено другим'), b => b.tot.gv, [100, 500, 2000]],
    ['chest', T('Интендант'), T('ящиков вскрыто'), b => b.tot.ch, [5, 30, 100]]
  ];
  const ORD_COIN = [7, 17, 50], ORD_LV = [T('бронза'), T('серебро'), T('золото')], ORD_COL = ['#9A6A3A', '#7F8A93', '#B8911C'];
  const COIN = '<svg class="coin" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6"/><path d="M8 4.4l1.1 2.3 2.5.3-1.8 1.7.5 2.5L8 10l-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z"/></svg>';
  const ICON = {
    bomb: '<svg viewBox="0 0 24 24"><circle cx="10" cy="14" r="7" fill="currentColor" stroke="none"/><path d="M14.5 9.5l2.5-2.5"/><path d="M18.5 2.5v2M21.5 5.5h-2M20.6 3.4l-1.3 1.3"/></svg>',
    ration: '<svg viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="12" rx="2"/><path d="M4 11h16M9 7V5h6v2"/></svg>',
    march: '<svg viewBox="0 0 24 24"><path d="M4 7l5 5-5 5M11 7l5 5-5 5M18 7v10"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    coins: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7.5l1.3 2.8 3 .4-2.2 2 .6 3-2.7-1.5-2.7 1.5.6-3-2.2-2 3-.4z"/></svg>'
  };
  // «Разведка дня»: викторина «угадай страну» (quiz.js); награда — только жетоны и ящик
  const quiz = window.createPWQuiz({
    lang: LANG, esc, today: () => today(), world: () => ({ C, orig: origAll, cols: COLS }), flag: (c, h) => flagImg(c, h),
    bag: () => (bagReady ? B : null), save: () => bagTouch(), earn: n => earn(n), track: k => track(k), qr: qrDraw,
    member: () => !LIVE || !!(window.PIXWAR_AUTH && window.PIXWAR_AUTH.member && window.PIXWAR_AUTH.member()),
    pid: () => (LIVE && me ? myPid : ''), closed: () => { if (panel === 'bag') renderPanel(); quizDot(); }
  });
  let B = null, bagReady = false, bagDirtyF = false, bagBusy = false, bagRemoteT = 0, bagTab = 'q', shieldArmed = false;
  const shields = new Map(); // клетка → [страна, до какого времени сезона]
  const shieldHP = i => { const s = shields.get(i); return s && s[0] === own[i] && seasonT() < s[1] ? 1 : 0; };
  function newBag() {
    return { v: 1, t: 0, eub: 0, pass:{}, coins: 0, it: { bomb: 0, ration: 0, march: 0, shield: 0 }, ch: { c: 0, r: 0, g: 0, s: 0 }, dd: '', q: [], qr: 0, qChest: 0, rd: '', h: {},
      tot: { p: 0, r: 0, f: 0, hits: 0, cap: 0, b: 0, q: 0, best: 0, sm: 0, ch: 0, inv: 0, gv: 0 }, ord: {}, cc: { d: '', n: 0, a: 0 }, invS: '', buy: { d: '', n: {} }, szn: [], szl: [], caps: [], skd: '', inv0: 0, march: 0, snap: null, qz: {}, cer: [], sord: [], rw: {}, gf: { s: 0, n: 0 }, raid: { s: 0, c: 0, r: 0, d: '', n: 0, k: 0 }, dc: { l: 0, s: 0, w: 0, q: 0 }, rb: 0, gv: { s: 0, n: 0 }, mu: [], mh: [], lr: [], lp: 0, sx: 0, sr: 0, lm: 0, gd: { s: 0, coin: 0, c: 0, r: 0, g: 0 }, eco: 3, oc: { c: 0, r: 0, g: 0, s: 0 } };
  }
  // старые сохранения дополняем недостающими полями
  function fixBag(o) {
    const b = newBag(); if (!o || typeof o !== 'object') return b;
    for (const k in b) if (o[k] !== undefined && typeof o[k] === typeof b[k]) b[k] = o[k];
    if(!b.pass||typeof b.pass!=='object'||Array.isArray(b.pass))b.pass={};
    for (const k of ITEM_KEYS) b.it[k] = Math.max(0, Math.floor(Number(b.it[k]) || 0));
    for (const k in CHESTS) b.ch[k] = Math.max(0, Math.floor(Number(b.ch[k]) || 0));
    // жетонов стало втрое меньше: ящики, полученные до этого, открываются по старым правилам
    if (o.eco !== 3) { b.eco = 3; b.oc = { ...b.ch }; } b.oc = Object.assign(newBag().oc, b.oc);
    b.tot = Object.assign(newBag().tot, b.tot); b.coins = Math.max(0, Math.floor(Number(b.coins) || 0));
    if (!Array.isArray(b.q)) b.q = [];
    return b;
  }
  const bagKey = () => 'pixwar-bag' + (LIVE && uid ? ':' + uid : '');
  function bagLocal() { let o = null; try { o = JSON.parse(localStorage.getItem(bagKey()) || 'null'); } catch (e) { o = null; } return fixBag(o); }
  function bagSaveLocal() { try { localStorage.setItem(bagKey(), JSON.stringify(B)); } catch (e) { /* */ } }
  const bagDoc = () => db.collection('data/users/' + uid).doc('bag');
  // Отметки «прочитано» хранятся ещё и отдельно. Обоз сохраняется целиком, и вкладка со старой копией делала прочитанные письма снова новыми.
  // Отметки двух устройств складываем: прочитано хоть где-то — прочитано везде.
  const mrKey = () => 'pixwar-read' + (LIVE && uid ? ':' + uid : ''), MR_N = ['lm', 'lp', 'sx', 'sr'], mrPack = () => JSON.stringify({ lm: B.lm, lp: B.lp, sx: B.sx, sr: B.sr, lr: B.lr });
  let mrReady = false, mrSaved = '', mrUnsub = null;
  function mrMerge(o) {
    if (!B || !o || typeof o !== 'object') return; for (const k of MR_N) if (Number(o[k]) > B[k]) B[k] = Number(o[k]);
    if (Array.isArray(o.lr)) { const L = o.lr.filter(i => typeof i === 'string' && !B.lr.includes(i)); if (L.length) B.lr = [...L, ...B.lr].slice(-120); }
  }
  const mrLocal = () => { try { mrMerge(JSON.parse(localStorage.getItem(mrKey()) || 'null')); } catch (e) { /* */ } };
  function mrSave() {
    if (!B || !bagReady || !mrReady) return; const x = mrPack(); if (x === mrSaved) return; mrSaved = x; try { localStorage.setItem(mrKey(), x); } catch (e) { /* */ }
    if (LIVE && uid && db && canWrite) try { db.collection('data/users/' + uid).doc('read').set({ r: x, t: Date.now() }).then(() => {}, () => {}); } catch (e) { /* */ }
  }
  function mrStart() {
    if (!LIVE || !uid || !db) { mrReady = true; return; } setTimeout(() => { mrReady = true; }, 7000);
    try { mrUnsub = db.collection('data/users/' + uid).doc('read').onSnapshot(d => { const v = d.exists && d.data(); if (v && typeof v.r === 'string') { try { mrMerge(JSON.parse(v.r)); } catch (e) { /* */ } mrSaved = v.r; } mrReady = true; if (typeof mail !== 'undefined' && mail) mail.draw(); }, () => { mrReady = true; }); } catch (e) { mrReady = true; }
  }
  // загрузка: свежее из устройства и из базы побеждает по времени изменения
  function bagInit() {
    B = bagLocal(); mrLocal(); mrStart(); bagReady = !LIVE || !uid || !db;
    if (bagReady) { bagStart(); return; }
    let done = false; const fin = () => { if (done) return; done = true; bagReady = true; bagStart(); };
    setTimeout(fin, 6000);
    try {
      bagDoc().get().then(s => {
        const d = s.exists ? s.data() : null;
        if (d && typeof d.b === 'string') { let o = null; try { o = JSON.parse(d.b); } catch (e) { o = null; } if (o && (Number(o.t) || 0) > (B.t || 0)) { const was = JSON.parse(mrPack()); B = fixBag(o); mrMerge(was); bagSaveLocal(); } bagRemoteT = Number(d.t) || 0; }
        if (!d && B.t) bagDirtyF = true;
        fin();
      }, fin);
    } catch (e) { fin(); }
  }
  function bagStart() { bagDay(); quiz.claim(); ordTick(true); seasonRewards(); renderBagBadge(); setTimeout(() => { if (!liveLoading) cerCheck(); }, 1500); }
  function bagTouch() { if (!B) return; B.t = Date.now(); bagDirtyF = true; bagSaveLocal(); renderBagBadge(); if (panel === 'bag') renderPanel(); }
  function bagFlush() {
    if (!LIVE || !uid || !db || !bagReady || !bagDirtyF || bagBusy || !canWrite) return;
    bagDirtyF = false; bagBusy = true;
    let ref; try { ref = bagDoc(); } catch (e) { bagBusy = false; return; }
    ref.set({ t: B.t, b: JSON.stringify(B) }).then(() => { wroteOk = true; bagRemoteT = B.t; }, () => { bagDirtyF = true; }).then(() => { bagBusy = false; });
  }
  const hist = d => { const h = B.h[d] || (B.h[d] = [0, 0, 0, 0, 0]); return h; };
  function earn(n, why) { if (!n) return; B.coins += n; hist(today())[4] += n; if (why) toast('+' + n + ' ' + plural(n, T('жетон'), T('жетона'), T('жетонов')) + ' · ' + why, false, 2600); }
  // случайность заданий своя у каждого игрока и дня, но одинаковая на всех его устройствах
  function seeded(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
  function genQuests(d) {
    const r = seeded(d + ':' + (uid || devId)), pool = QPOOL.slice(1), out = [QPOOL[0]];
    while (out.length < 3) { const k = (r() * pool.length) | 0; out.push(pool.splice(k, 1)[0]); }
    return out.map(([k, n, c]) => ({ k, n, c, p: 0, done: 0 }));
  }
  // новый день (по UTC, как и серия входов): жетоны за вход, ящик дня, свежие задания
  function bagDay() {
    if (!B || !bagReady) return;
    const d = today();
    if (B.dd !== d) {
      B.dd = d; B.q = genQuests(d); B.qr = 0; B.qChest = 0;
      B.ch.c++; earn(COIN_LOGIN); B.cc = { d, n: 0, a: 0 };
      if (LIVE && nyOn(Date.now())) { B.ch.r++; setTimeout(() => { stamp(T('Подарок под ёлкой'), T('редкий ящик ждёт в обозе')); crateFall('r'); }, 6000); }
      const keep = dayUTC(Date.now() - 40 * KDAY); for (const k in B.h) if (k < keep) delete B.h[k];
      bagTouch();
    }
    if (LIVE && !liveLoading && myTier() >= 3 && B.rkd !== d) { B.rkd = d; earn(2); bagTouch(); }
    const sd = st && st.streak ? st.streak.days || 0 : 0;
    if (sd > B.tot.sm) { B.tot.sm = sd; bagTouch(); }
    if (sd >= 7 && sd % 7 === 0 && B.skd !== d) { B.skd = d; B.ch.g++; stamp(T('Генеральский ящик'), sd + T(' дней подряд')); bagTouch(); setTimeout(() => crateFall('g'), 2600); }
    const inv = st ? st.invites || 0 : 0;
    if (LIVE && inv > (B.inv0 || 0) && B.invS === seasonTag()) { B.tot.inv += inv - B.inv0; B.inv0 = inv; bagTouch(); }
    else if (LIVE && B.invS !== seasonTag()) { B.invS = seasonTag(); B.inv0 = inv; bagTouch(); }
  }
  const seasonTag = () => (LIVE ? 'v2:' + (season ? season.n : 0) : 'demo:' + (st && st.season ? st.season.start : 0));
  function qAdd(kind, n) {
    if (!B || !n || n < 0) return;
    for (const q of B.q) {
      if (q.k !== kind || q.done) continue;
      q.p = Math.min(q.n, q.p + n);
      if (q.p >= q.n) { q.done = 1; B.tot.q++; earn(q.c); stamp(T('Задание выполнено'), qText(q.k, q.n) + ' · +' + q.c); }
    }
    if (B.q.length && B.q.every(q => q.done) && !B.qChest) { B.qChest = 1; B.ch.r++; setTimeout(() => stamp(T('Все задания дня'), T('редкий ящик ждёт в обозе')), 2900); setTimeout(() => crateFall('r'), 3600); }
  }
  // сыгранный ход: история дня, итоги, задания, жетоны за захваты
  function onMyMove(op, c, res, ownerBefore) {
    if (!B || !bagReady || !res || !res.list) return;
    const h = hist(today()), taken = res.taken || [], hits = res.hits || [];
    let ret = 0, foe = 0, capz = 0, city = 0, big = 0;
    const bigFoe = ownerBefore && land(ownerBefore) && ownerBefore !== c && cellsOf[ownerBefore] && cellsOf[ownerBefore].length > cellsOf[c].length;
    for (const i of taken) {
      if (orig[i] === c) ret++; else { foe++; if (bigFoe) big++; }
      const z = capZone.get(i); if (z && z.ci !== c) capz++;
      if ((cityHP.get(i) || 0) >= HP_CITY) city++;
    }
    store.move({take:taken.length,back:ret,hits:res.list.length,
      defend:res.list.some(i=>capZone.get(i)?.ci===c)?1:0,
      assist:taken.some(i=>orig[i]===c&&ownerBefore!==c)?1:0},res,op,unl());
    h[0] += taken.length; h[1] += ret; h[2] += hits.length;
    B.tot.p += taken.length; B.tot.r += ret; B.tot.f += foe; B.tot.hits += hits.length;
    if (h[0] > B.tot.best) B.tot.best = h[0];
    if (op === 'area') { B.tot.b++; qAdd('bomb', 1); }
    qAdd('paint', taken.length); qAdd('foe', foe); qAdd('retake', ret); qAdd('hits', hits.length); qAdd('capz', capz); qAdd('city', city); qAdd('big', big);
    if (res.pocket && res.pocket.length) qAdd('pocket', 1);
    // 1 жетон за каждые 15 взятых клеток, не больше 20 в день
    if (B.cc.d !== today()) B.cc = { d: today(), n: 0, a: 0 };
    const cbM = LIVE && dir2() && evOn(timeNow()) && players.get(myPid) && players.get(myPid).cb ? CB[cbLvl(players.get(myPid).cb.n)][1] : 1, cbCap = cbM > 1 || B.cc.n >= CELL_COIN_CAP ? CELL_COIN_CAP + 10 : CELL_COIN_CAP;
    trailAdd(taken); B.cc.a += taken.length * cbM;
    while (B.cc.a >= CELL_COIN && B.cc.n < cbCap) { B.cc.a -= CELL_COIN; B.cc.n++; earn(1); }
    if (B.cc.n >= cbCap) B.cc.a = 0;
    const tag = seasonTag(); if (taken.length && !B.szl.includes(tag)) { B.szl.push(tag); if (B.szl.length > 60) B.szl.shift(); }
    ordTick(false); bagTouch();
  }
  // ты нанёс последний удар по столице
  function onMyCapital(p) {
    if (!B || !bagReady) return;
    const key = seasonTag() + ':' + p.ci; if (B.caps.includes(key)) return;
    B.caps.push(key); if (B.caps.length > 300) B.caps.shift();
    B.tot.cap++; hist(today())[3]++; earn(CAP_COIN, T('взята столица')); ordTick(false); bagTouch();
  }
  // итоги прошлых сезонов: личная тройка — жетоны и генеральский ящик, страна в тройке — ещё жетоны
  function seasonRewards(extra) {
    if (EUM || !LIVE || !B || !bagReady || !uid) return;
    if (!Array.isArray(B.sord)) B.sord = []; if (!B.rw || typeof B.rw !== 'object' || Array.isArray(B.rw)) B.rw = {};
    let ch = false;
    for (const h of [...hall.values(), extra]) {
      if (!h || !(h.n >= 1)) continue;
      const key = 'v2:' + h.n, had = B.szn.includes(key), again = had && h.fx && !(Array.isArray(B.szf) && B.szf.includes(key)); if (had && !again || !Array.isArray(h.pl) || (h.v1 && h.early)) continue;
      const k = h.pl.findIndex(r => Array.isArray(r) && r[0] === uid); if (k < 0) continue;
      // итоги пересчитаны: кто успел получить награду по неверным, получает недостающее; лишнее не отбираем
      const old = again && B.rw[key] || null; ch = true; if (!had) B.szn.push(key); if (h.fx) B.szf = [...(Array.isArray(B.szf) ? B.szf : []), key];
      if (again && Array.isArray(B.cer)) B.cer = B.cer.filter(n => n !== h.n);
      const row = h.pl[k], cp = Array.isArray(h.top) ? h.top.findIndex(r => Array.isArray(r) && r[0] === row[1]) : -1;
      const won = NOMS.map(x => x[0]).filter(x => h.aw && Array.isArray(h.aw[x]) && h.aw[x][0] === row[1] && Number(h.aw[x][1]) > 0);
      const coins = podCoin(h.n, k) + landCoin(h.n, cp), g = (k < 3 ? 1 : 0) + won.length;
      const c1 = Math.max(0, coins - (old ? old.coins || 0 : 0)), g1 = Math.max(0, g - (old ? old.g || 0 : 0)); if (!had) B.ch.s = (B.ch.s || 0) + 1; B.ch.g += g1; if (h.n < 2) { if (!had) B.oc.s++; B.oc.g += g1; }
      for (const w of ['p', ...won]) if (!B.sord.some(q => q[0] === h.n && q[1] === w)) B.sord.push([h.n, w]);
      if (c1) { B.coins += c1; hist(today())[4] += c1; }
      B.rw[key] = { coins, s: 1, g, ord: ['p', ...won], place: k + 1 };
      if (!B.szl.includes(key)) B.szl.push(key);
      // церемония покажет награды сама; если её уже не будет — короткий штамп
      if (!cerWanted(h)) stamp(T('Итоги сезона ') + h.n, (coins ? '+' + coins + T(' жетонов · ') : '') + T('сезонная посылка'));
    }
    if (ch) { ordTick(false); bagTouch(); }
  }
  function ordTick(quiet) {
    if (!B) return;
    for (const [k, nm, , f] of ORDERS) {
      const v = f(B) || 0, lv = ORDERS.find(o => o[0] === k)[4].filter(x => v >= x).length, was = B.ord[k] || 0;
      if (lv <= was) continue;
      for (let l = was; l < lv; l++) { B.coins += ORD_COIN[l]; hist(today())[4] += ORD_COIN[l]; }
      B.ord[k] = lv;
      if (!quiet) setTimeout(() => stamp(T('Орден «') + nm + T('»'), ORD_LV[lv - 1] + ' · +' + ORD_COIN[lv - 1] + T(' жетонов')), 600);
    }
  }
  // ---------- ящики ----------
  const pick = a => a[(Math.random() * a.length) | 0];
  function rollChest(k, old) {
    const out = { coins: 0, it: {} }, add = (i, n) => { out.it[i] = (out.it[i] || 0) + n; };
    if (k === 'c') { const r = Math.random(); if (r < 0.5) out.coins = old ? 15 + ((Math.random() * 16) | 0) : 5 + ((Math.random() * 6) | 0); else if (r < 0.65) add('bomb', 1); else if (r < 0.85) add('ration', 1); else add('march', 1); }
    else if (k === 'r') { out.coins = old ? 30 + ((Math.random() * 31) | 0) : 10 + ((Math.random() * 11) | 0); add(pick(ITEM_KEYS), 1); add(pick(ITEM_KEYS), 1); }
    else if (k === 's') { out.coins = old ? 80 + ((Math.random() * 41) | 0) : 27 + ((Math.random() * 14) | 0); add('bomb', 2); add('shield', 1); add(pick(ITEM_KEYS), 1); }
    else { out.coins = old ? 100 : 35; add('bomb', 3); add('shield', 2); add('march', 1); }
    return out;
  }
  function openChest(k, hit) {
    if (!B || !CHESTS[k] || B.ch[k] < 1) return;
    B.ch[k]--; B.tot.ch++;
    const old = B.oc[k] > 0; if (old) B.oc[k]--; const got = rollChest(k, old);
    B.coins += got.coins; hist(today())[4] += got.coins;
    for (const i in got.it) B.it[i] += got.it[i];
    ordTick(false); bagTouch(); showChest(k, got, hit);
  }
  // ---------- вскрытие ящика в духе Clash Royale ----------
  // Ящик падает, по нажатию трясётся и взрывается светом; награды вылетают по одной — каждая по нажатию; в конце сводка.
  // Награды уже лежат в обозе до анимации: закрыть можно в любой момент, ничего не пропадёт.
  let sndOn = true; try { sndOn = localStorage.getItem('pixwar-sound') !== '0'; } catch (e) { /* */ }
  let AC = null;
  function ac0() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume(); return AC; } catch (e) { return null; } }
  function ac() { return sndOn ? ac0() : null; }
  // громкость по видам звука: музыка, маркер, сигналы городов и стран, ящики и прочее; 100 — как задумано
  const VOL = { m: 100, pen: 100, jing: 100, fx: 100 }, BUS = {};
  try { const v = JSON.parse(localStorage.getItem('pixwar-vol') || '{}'); for (const k in VOL) if (v && Number.isFinite(v[k])) VOL[k] = Math.max(0, Math.min(100, v[k])); } catch (e) { /* */ }
  const volK = k => Math.pow(VOL[k] / 100, 1.6);
  function bus(k) { const a = ac0(); if (!BUS[k]) { BUS[k] = a.createGain(); BUS[k].gain.value = volK(k); BUS[k].connect(a.destination); } return BUS[k]; }
  function volSet(k, v) {
    VOL[k] = Math.max(0, Math.min(100, Math.round(v) || 0)); try { localStorage.setItem('pixwar-vol', JSON.stringify(VOL)); } catch (e) { /* */ }
    if (k === 'm') { if (!VOL.m) { if (mus) mus.pause(); } else if (musOn) { musStart(); musVol(musLvl(), 0.15); } } else if (BUS[k]) BUS[k].gain.value = volK(k);
  }
  const musLvl = () => MUS_VOL * volK('m');

  // ---------- фоновая музыка: шесть треков и пять песен из роликов (8 Ливия, 9 Италия, 10 Монголия, 11 Швеция, 12 Греция) вперемешку; война и штурм её не переключают, их сигнал звучит поверх ----------
  const MUS_ALL = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12], MUS_N = MUS_ALL.length, MUS_VOL = 0.19;
  let musOn = true; try { musOn = localStorage.getItem('pixwar-music') !== '0'; } catch (e) { /* */ }
  let FILM = false, mus = null, musG = null, musBag = [], musCur = 0, musBad = 0, touched = false;
  // народные мелодии: звучат через раз с общими, у каждого — своей страны (файлы audio/f-*.mp3); m8…m12 — песня из общей очереди, которая у своей страны звучит чаще
  const FOLK = {}; for (const [t, ids] of Object.entries({
    'rus1 rus2': 'RUS BLR', ukr: 'UKR', arm: 'ARM', geo: 'GEO AZE', jpn: 'JPN', kor: 'KOR PRK', chn: 'CHN TWN', fra: 'FRA BEL LUX', deu: 'DEU AUT CHE NLD', 'ita m9': 'ITA', 'can1 can4 can2 can3': 'CAN', esp: 'ESP PRT',
    'gbr1 gbr2': 'GBR', 'gbr2 irl': 'AUS NZL', irl: 'IRL', usa: 'USA', mex: 'MEX GTM HND SLV NIC CRI', bra: 'BRA', arg: 'ARG URY PRY', 'grc m12': 'GRC', grc: 'CYP', tur: 'TUR CYN', srb: 'SRB BIH HRV MNE MKD SVN UNK ALB BGR',
    rou: 'ROU MDA', hun: 'HUN', pol: 'POL CZE SVK LTU LVA', fin: 'FIN EST', 'swe m11': 'SWE', swe: 'NOR DNK ISL', isr: 'ISR', 'ara m8': 'LBY', ara: 'EGY SAU ARE IRQ SYR JOR LBN PSE KWT QAT OMN YEM TUN DZA MAR SDN MRT ESH', ind: 'IND PAK BGD NPL LKA BTN', irn: 'IRN AFG TJK', 'kaz m10': 'MNG', kaz: 'KAZ UZB KGZ TKM',
    per: 'PER BOL ECU CHL', cub: 'CUB DOM', col: 'COL PAN', ven: 'VEN', car: 'JAM HTI TTO BHS BLZ GUY SUR', idn: 'IDN MYS BRN TLS', phl: 'PHL', tha: 'THA LAO KHM MMR', vnm: 'VNM', pac: 'FJI PNG SLB VUT',
    afr: 'NGA GHA CIV SEN MLI NER BFA BEN TGO GIN SLE LBR GMB GNB CMR GAB GNQ COG COD CAF TCD SSD ETH ERI DJI SOM SOL KEN UGA TZA RWA BDI AGO ZMB MWI MOZ ZWE BWA NAM ZAF LSO SWZ MDG' })) for (const id of ids.split(' ')) FOLK[id] = t.split(' ');
  let folkOn = true, folkTurn = true, folkN = 0, folkFor = ''; try { folkOn = localStorage.getItem('pixwar-folk') !== '0'; } catch (e) { /* */ }
  const folkOf = () => (folkOn && me && C[me] && FOLK[C[me].id]) || null;
  // выбрал или сменил страну — музыка плавно переходит на её мелодию
  function folkCue() {
    const id = me && C[me] ? C[me].id : ''; if (id === folkFor) return; folkFor = id; folkTurn = true; folkN = 0;
    if (!mus || mus.paused || !folkOf() || !musG) return; musSwap();
  }
  function musSwap() { musVol(0.0001, 1.1); setTimeout(() => { if (!mus || !musOn) return; musNext(); musVol(musLvl(), 1.6); }, 1200); }
  function musPick() {
    const fk = folkOf(); if (fk && folkTurn) { folkTurn = false; const t = fk[folkN++ % fk.length]; return t[0] === 'm' && t[1] < 10 ? +t.slice(1) : 'f-' + t; } folkTurn = true;
    for (;;) {
      if (!musBag.length) { musBag = MUS_ALL.slice(); for (let i = MUS_N - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [musBag[i], musBag[j]] = [musBag[j], musBag[i]]; } }
      const n = musBag.pop(); if (n !== musCur && !(fk && fk.includes('m' + n))) return n; // не два раза подряд; песню своей страны игрок и так слышит через раз
    }
  }
  function musVol(v, sec) { if (!musG) return; const t = AC.currentTime, g = musG.gain; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t); g.linearRampToValueAtTime(v, t + sec); }
  function musNext() { if (!mus) return; musCur = musPick(); mus.src = 'audio/' + (typeof musCur === 'number' ? 'm' + musCur : musCur) + '.mp3'; musPlay(); }
  function musPlay() { if (!mus || !musOn || !VOL.m || document.hidden || FILM) return; const p = mus.play(); if (p) p.catch(() => { /* браузер ждёт касания — попробуем на следующем */ }); }
  function musStart() {
    if (FILM || !musOn || !VOL.m || !$('#load').hidden) return;
    const a = ac0(); if (!a) return;
    if (!mus) {
      mus = new Audio(); mus.preload = 'auto'; musG = a.createGain(); musG.gain.value = 0.0001; a.createMediaElementSource(mus).connect(musG).connect(a.destination);
      mus.addEventListener('ended', musNext); mus.addEventListener('playing', () => { musBad = 0; });
      mus.addEventListener('error', () => { if (++musBad < 4) setTimeout(musNext, 5000 * musBad); });
      musNext(); musVol(musLvl(), 4);
    } else if (mus.paused) musPlay();
  }
  function musSet(on) { musOn = on; try { localStorage.setItem('pixwar-music', on ? '1' : '0'); } catch (e) { /* */ } if (on) { musStart(); musVol(musLvl(), 1); } else if (mus) mus.pause(); }
  for (const ev of ['pointerup', 'keydown']) window.addEventListener(ev, () => { if (VIEW) return; if (!touched) { touched = true; setTimeout(() => { if (sndOn) for (const k in JING) if (JING[k] < 3) jingLoad(k); }, 8000); } if (musOn && (!mus || mus.paused)) musStart(); }, true);
  document.addEventListener('visibilitychange', () => { if (!mus) return; if (document.hidden) mus.pause(); else { ac0(); musPlay(); } });

  // ---------- судьба городов и стран: слышат только проигравшая и победившая стороны ----------
  const JING = { 'city-won': 1, 'city-lost': 1, 'country-won': 2, 'country-lost': 2, 'war-0': 3, 'war-1': 3, 'war-2': 3, storm: 3 }, jingBuf = {};
  let jing = null;
  function jingLoad(k) {
    return jingBuf[k] = jingBuf[k] || fetch('audio/' + k + '.mp3').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ac0().decodeAudioData(b, ok, no))).catch(e => { delete jingBuf[k]; throw e; });
  }
  function jingle(k) {
    if (!touched || !sndOn || document.hidden) return;
    // страна важнее города; одинаковые по важности не накладываются друг на друга
    if (jing && jing.p >= JING[k]) return;
    if (jing && jing.s) { try { jing.s.stop(); } catch (e) { /* */ } }
    const me0 = jing = { p: JING[k], s: null, k }; jingLog.push(k); if (jingLog.length > 20) jingLog.shift();
    jingLoad(k).then(buf => {
      const a = ac(); if (jing !== me0) return; if (!a || document.hidden) { jing = null; return; }
      const s = me0.s = a.createBufferSource(), g = a.createGain(); g.gain.value = 0.6; s.buffer = buf; s.connect(g).connect(bus('jing'));
      musVol(musLvl() * (JING[k] > 2 ? 0.4 : 0.15), 0.3); s.onended = () => { if (jing === me0) { jing = null; musVol(musLvl(), 2); } }; s.start();
    }).catch(() => { if (jing === me0) jing = null; });
  }
  const jingLog = [];
  // города: чья клетка города (у столиц — кто держит зону); первый проход и загрузка только запоминают
  let cityAt = null, cityWas = null, cityFor = 0; const cityT = new Map();
  function cityTick(quiet) {
    if (!cityAt) {
      cityAt = cities.map(ct => {
        if (ct.cap && capOf[ct.ci]) return -1 - ct.ci;
        const c = Math.floor(ct.x / S), r = Math.floor(ct.y / S);
        for (const [dr, dc] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { if (r + dr < 0 || r + dr >= ROWS) continue; const i = (r + dr) * COLS + wrapX(c + dc); if (orig[i] === ct.ci) return i; }
        return null;
      });
    }
    const now = cityAt.map(i => i === null ? 0 : i < 0 ? (capOf[-1 - i].by || -1 - i) : own[i]);
    if (!quiet && !lapse && !liveLoading && me && cityFor === me && cityWas) {
      let won = null, lost = null; const t = Date.now();
      for (let k = 0; k < now.length; k++) {
        const a = cityWas[k], b = now[k]; if (a === b || (a !== me && b !== me)) continue;
        const key = k + (b === me ? '+' : '-'); if (t - (cityT.get(key) || 0) < 60000) continue; // город на линии боя не трубит без конца
        cityT.set(key, t); if (b === me) won = won || cities[k]; else lost = lost || cities[k];
      }
      if (lost) { jingle('city-lost'); if (!lost.cap) toast(T('Город потерян: ') + lost.n, true, 5000); }
      else if (won) { jingle('city-won'); if (!won.cap) toast(T('Город взят: ') + won.n, false, 5000); }
    }
    cityWas = now; cityFor = me;
  }
  function tone(f, d, o = {}) {
    const a = ac(); if (!a) return; const t = a.currentTime + (o.at || 0), osc = a.createOscillator(), v = a.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + d);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(o.g || 0.2, t + (o.att || 0.005)); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(v).connect(bus('fx')); osc.start(t); osc.stop(t + d + 0.05);
  }
  let NOISE = null;
  function noise(d, o = {}) {
    const a = ac(); if (!a) return; const t = a.currentTime + (o.at || 0);
    if (!NOISE) { NOISE = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const ch = NOISE.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; }
    const src = a.createBufferSource(); src.buffer = NOISE; const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(o.lp || 2000, t); if (o.f2) lp.frequency.exponentialRampToValueAtTime(o.f2, t + d);
    const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = o.hp || 20;
    const v = a.createGain(); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(o.g || 0.2, t + (o.att || 0.01)); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(lp).connect(hp).connect(v).connect(bus('fx')); src.start(t); src.stop(t + d + 0.05);
  }
  // закраска клетки: настоящий штрих маркера, каждый раз другой; серия подряд чуть быстрее, по крепкой клетке — короткое тихое касание
  let PEN = null, penLast = -1, penRun = 0, penT = 0;
  function penSound(soft) {
    const a = ac(), src = window.PIXWAR_PEN; if (!a || !src) return;
    try {
      if (!PEN) PEN = src.map(b => { const r = atob(b), n = r.length >> 1, buf = a.createBuffer(1, n, 22050), x = buf.getChannelData(0); for (let i = 0; i < n; i++) { let v = r.charCodeAt(2 * i) | r.charCodeAt(2 * i + 1) << 8; if (v > 32767) v -= 65536; x[i] = v / 32768; } return buf; });
      let k; do k = (Math.random() * PEN.length) | 0; while (PEN.length > 1 && k === penLast); penLast = k;
      const now = performance.now(); penRun = now - penT < 900 ? Math.min(8, penRun + 1) : 0; penT = now;
      const s = a.createBufferSource(), g = a.createGain(), t = a.currentTime; s.buffer = PEN[k];
      s.playbackRate.value = (soft ? 0.85 : 1 + penRun * 0.025) * (0.96 + Math.random() * 0.08); g.gain.setValueAtTime(soft ? 0.45 : 0.8, t);
      if (soft) { g.gain.setValueAtTime(0.45, t + 0.045); g.gain.linearRampToValueAtTime(0.0001, t + 0.09); }
      s.connect(g).connect(bus('pen')); s.start(t); if (soft) s.stop(t + 0.1);
    } catch (e) { /* звук не должен мешать ходу */ }
  }
  // звуки «посылки из штаба»: дерево, сургуч, бумага, штамп и короткий горн
  const SFX = {
    drop() { noise(0.25, { g: 0.06, lp: 2500, f2: 500, att: 0.2 }); tone(120, 0.32, { f2: 48, g: 0.6, at: 0.3 }); noise(0.16, { g: 0.32, lp: 900, hp: 120, at: 0.3 }); noise(0.05, { g: 0.12, lp: 2200, hp: 700, at: 0.42 }); noise(0.05, { g: 0.08, lp: 2200, hp: 700, at: 0.5 }); },
    drop0() { tone(120, 0.32, { f2: 48, g: 0.6 }); noise(0.16, { g: 0.32, lp: 900, hp: 120 }); noise(0.05, { g: 0.12, lp: 2200, hp: 700, at: 0.12 }); noise(0.05, { g: 0.08, lp: 2200, hp: 700, at: 0.2 }); },
    hit(q) { noise(0.04, { g: 0.3, lp: 5200 + q * 900, hp: 1600 }); tone(150 + q * 26, 0.13, { f2: 70, g: 0.42 }); noise(0.09, { g: 0.16, lp: 1500, hp: 240 }); for (let k = 0; k < 2 + q * 2; k++) noise(0.02, { g: 0.06, lp: 8000, hp: 2600, at: 0.06 + k * 0.035 }); },
    wobble() { noise(0.05, { g: 0.07, lp: 1600, hp: 500 }); tone(150, 0.08, { type: 'triangle', g: 0.04 }); },
    rattle(q) { noise(0.045, { g: 0.13, lp: 1900 + q * 120, hp: 600 }); tone(140 + q * 12, 0.06, { type: 'triangle', g: 0.07 }); },
    burst() { noise(0.03, { g: 0.3, lp: 9000, hp: 3000 }); noise(0.06, { g: 0.2, lp: 7000, hp: 2500, at: 0.04 }); tone(90, 0.45, { f2: 40, g: 0.5, at: 0.02 }); tone(70, 0.5, { type: 'sawtooth', f2: 45, g: 0.03, at: 0.05 }); noise(0.5, { g: 0.12, lp: 4000, f2: 800, hp: 900, at: 0.1, att: 0.08 }); },
    card(q) { noise(0.26, { g: 0.1, lp: 5500, f2: 1200, hp: 1200, att: 0.1 }); noise(0.12, { g: 0.05, lp: 3000, hp: 800, at: 0.14 }); },
    wings(ms) { for (let t = 0, k = 0; t < ms / 1000; t += 0.13 + (k % 3) * 0.02, k++) noise(0.085, { g: 0.05, lp: 1500, f2: 500, hp: 180, at: t, att: 0.25 }); },
    stamp() { tone(130, 0.12, { f2: 60, g: 0.45 }); noise(0.07, { g: 0.22, lp: 1200, hp: 150 }); noise(0.03, { g: 0.08, lp: 6000, hp: 2500, at: 0.01 }); },
    // барабанная дробь перед объявлением: удары всё чаще, в конце тарелка
    roll() { let t = 0; for (let k = 0; k < 20; k++) { noise(0.06, { g: 0.05 + k * 0.006, lp: 1100, hp: 140, at: t }); tone(110, 0.05, { f2: 70, g: 0.05 + k * 0.004, at: t }); t += Math.max(0.03, 0.07 - k * 0.0025); } noise(0.7, { g: 0.12, lp: 9000, hp: 3500, at: t + 0.02 }); },
    pop() { noise(0.09, { g: 0.22, lp: 3200, hp: 250 }); tone(220, 0.16, { f2: 70, g: 0.16 }); for (let k = 0; k < 6; k++) noise(0.02, { g: 0.05, lp: 8000, hp: 3000, at: 0.18 + k * 0.05 + Math.random() * 0.04 }); },
    tick(q) { noise(0.025, { g: 0.05, lp: 7000, hp: 3500 }); tone(2200 + (q % 4) * 120, 0.02, { type: 'triangle', g: 0.012 }); },
    // горн: «соль — до — ми — соль … до»
    fanfare() { [[392, 0, 0.14], [523, 0.15, 0.14], [659, 0.3, 0.14], [784, 0.45, 0.34], [659, 0.82, 0.12], [784, 0.96, 0.55]].forEach(([f, t, d]) => { tone(f, d, { type: 'triangle', g: 0.13, at: t, att: 0.015 }); tone(f * 2, d, { type: 'sine', g: 0.025, at: t, att: 0.015 }); }); }
  };
  const SND_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>', SND_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>';
  // ящик нарисован чернилами по бумаге: доски, ремни цвета ящика, штриховка в тени, сургучная печать
  const crateSvg = no => '<svg class="crate2" viewBox="0 0 200 172" aria-hidden="true"><defs><pattern id="crh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v5" stroke="#1D2224" stroke-width="1.1"/></pattern></defs>' +
    '<ellipse class="sh" cx="100" cy="162" rx="84" ry="7"/>' +
    '<g class="body"><rect class="bx" x="18" y="66" width="164" height="90" rx="2"/><rect class="hz" x="160" y="68" width="20" height="86"/><path class="pl" d="M18 96h164M18 126h164"/><path class="gr" d="M28 80q16-3 30 0M70 111q18 3 40 0M30 141q14-3 26 0M118 82q14 3 22 0M116 141q16 3 30 0"/>' +
    '<rect class="band" x="40" y="66" width="18" height="90"/><rect class="band" x="140" y="66" width="18" height="90"/><g class="rv"><circle cx="49" cy="74" r="2"/><circle cx="49" cy="148" r="2"/><circle cx="149" cy="74" r="2"/><circle cx="149" cy="148" r="2"/></g>' +
    '<text class="st" x="99" y="119" text-anchor="middle">' + esc(T('ОБОЗ')) + '</text><text class="no" x="99" y="141" text-anchor="middle">№ ' + no + '</text></g>' +
    '<g class="lid"><rect class="bx" x="10" y="40" width="180" height="28" rx="2"/><rect class="hz" x="168" y="42" width="20" height="24"/><path class="pl" d="M10 54h180"/><rect class="band" x="38" y="40" width="18" height="28"/><rect class="band" x="144" y="40" width="18" height="28"/></g>' +
    '<g class="seal"><path d="M100 51c6 0 9 2 11.5 5 3.5 1 6 4.5 5.5 9 1.5 3.5 0 8-3.5 10-1.5 4-6 6-10 5-3 2-8 1.5-10-1-4.5-.5-7.5-4-7-8.5-2-3.5-.5-8 3-10 1-4 5.5-7 10.5-9.5z"/><path class="sv" d="M100 58l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/><path class="ck" d="M101 50l-3 7 4 4-5 6 4 5-2 8"/></g></svg>';
  // парашют ящика: купол полосами цвета ящика и стропы
  const CHUTE = '<svg class="chute" viewBox="0 0 220 150" aria-hidden="true"><path class="ln" d="M12 74L88 148M66 74L98 148M110 70V148M154 74L122 148M208 74L132 148"/><path class="cn" d="M8 76C8 30 52 4 110 4s102 26 102 72c-14-12-36-12-50 0-14-12-36-12-52 0-16-12-38-12-52 0-14-12-36-12-50 0z"/><path class="cs" d="M58 76C58 34 78 8 110 4c32 4 52 30 52 72-14-12-36-12-52 0-16-12-38-12-52 0z"/><path class="ln" d="M58 76C58 34 78 8 110 4M162 76C162 34 142 8 110 4M110 4v72"/></svg>';
  let CR = null, ARR = null, crThen = null, arrT = [];
  // занят ли экран окном, поверх которого ящик показывать нельзя
  const crBusy = () => !$('#chestov').hidden || !!document.querySelector('#namebox,#quiz,#pwbuy,#sndbox,#pinbox,#invbox,#giftbox,#sendbox,#dcbox,#mail,#euwin,#eudone') || !$('#news').hidden || !$('#cer').hidden || !$('#start').hidden || !$('#over').hidden;
  // ящик спускается на парашюте поверх карты и ждёт, пока его вскроют; then — что показать после
  function crateArrive(k, then) {
    const ov = $('#chestov'), day = k === 'c';
    ov.innerHTML = '<div class="arr" data-k="' + k + '" role="dialog" aria-modal="true" aria-labelledby="arrn" style="--cc:' + CHESTS[k].col + '"><div class="arrays" aria-hidden="true"></div>' +
      '<div class="arhead"><b id="arrn">' + esc(day ? T('Ящик дня') : CHESTS[k].n) + '</b><span>' + esc(day ? T('Награда за сегодняшний вход') : CHESTS[k].how) + '</span></div>' +
      '<div class="crchest">' + CHUTE + crateSvg(String(((B && B.tot.ch) || 0) + 1).padStart(4, '0')) + '<div class="sparks" aria-hidden="true"></div></div>' +
      '<div class="arbtn"><button type="button" class="btn gold" data-bag="arropen">' + esc(T('Вскрыть ящик')) + '</button><button type="button" class="arlater" data-bag="arrlater">' + esc(T('Потом, убрать в обоз')) + '</button></div></div>';
    ov.hidden = false; ov.classList.remove('open'); ARR = { k, t: Date.now() }; crThen = then || null;
    $('#away').hidden = true; $('#why').hidden = true; closeMenus();
    const el = ov.querySelector('.arr'), land = calm() ? 0 : 1500;
    arrT = [setTimeout(() => { if (!ARR) return; el.classList.add('land'); SFX.drop0(); sparks(el.querySelector('.sparks'), 14); }, land),
      setTimeout(() => { if (!ARR) return; el.classList.add('wait'); const b = el.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, land + 450)];
  }
  function arrEnd() { for (const t of arrT) clearTimeout(t); arrT = []; ARR = null; }
  function arrOpen() {
    if (!ARR || Date.now() - ARR.t < 350) return;
    const k = ARR.k; arrEnd(); if (!B || B.ch[k] < 1) { closeChest(); return; }
    openChest(k, true);
  }
  // «Потом»: ящик улетает на кнопку «Обоз» и ждёт там
  function arrLater() {
    if (!ARR) return;
    const c = $('#chestov .crchest .crate2'), b = $('#dock [data-open=bag]'); arrEnd();
    if (!c || !b || !b.offsetParent || calm()) { closeChest(); return; }
    const f = c.getBoundingClientRect(), t = b.getBoundingClientRect(), g = c.cloneNode(true);
    g.setAttribute('class', 'crate2 arfly'); g.style.cssText = 'left:' + f.left + 'px;top:' + f.top + 'px;width:' + f.width + 'px;height:' + f.height + 'px;--cc:' + getComputedStyle(c).getPropertyValue('--cc');
    document.body.appendChild(g); closeChest(); void g.getBoundingClientRect();
    g.style.transform = 'translate(' + (t.left + t.width / 2 - f.left - f.width / 2) + 'px,' + (t.top + t.height / 2 - f.top - f.height / 2) + 'px) scale(.14)'; g.style.opacity = '.2';
    setTimeout(() => { g.remove(); bagBump(); }, 560);
  }
  function bagBump() { const b = $('#dock [data-open=bag]'); if (!b) return; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); SFX.wobble(); setTimeout(() => b.classList.remove('bump'), 700); }
  // ящик за задания или серию: маленький, падает на кнопку «Обоз» и не мешает играть
  function crateFall(k) {
    const b = $('#dock [data-open=bag]'); if (!b || !b.offsetParent || lapse || document.hidden || calm()) { bagBump(); return; }
    const t = b.getBoundingClientRect(), d = document.createElement('div'); d.className = 'crfall'; d.dataset.k = k; d.style.cssText = '--cc:' + CHESTS[k].col + ';left:' + (t.left + t.width / 2 - 38) + 'px;--to:' + (t.top - 74) + 'px';
    d.innerHTML = '<div>' + CHUTE + crateSvg('') + '</div>'; document.body.appendChild(d); setTimeout(() => { d.remove(); bagBump(); }, 2350);
  }
  function showChest(k, got, hit) {
    const ov = $('#chestov'), C0 = CHESTS[k], no = String((B && B.tot.ch) || 1).padStart(4, '0');
    const list = [];
    if (got.coins) list.push({ ic: 'coins', n: got.coins, t: plural(got.coins, T('жетон'), T('жетона'), T('жетонов')), d: T('тратятся в лавке обоза'), coins: true });
    for (const [i, n] of Object.entries(got.it)) list.push({ ic: i, n, t: ITEMS[i].n, d: ITEMS[i].d });
    ov.innerHTML = '<div class="cr" data-k="' + k + '" role="dialog" aria-modal="true" aria-label="' + esc(C0.n) + '" style="--cc:' + C0.col + '">' +
      '<div class="rays" aria-hidden="true"></div><div class="glow" aria-hidden="true"></div><div class="crframe" aria-hidden="true"></div>' +
      '<div class="crtop"><button type="button" class="crsnd" data-bag="snd" aria-label="' + (sndOn ? T('Выключить звук') : T('Включить звук')) + '" aria-pressed="' + sndOn + '">' + (sndOn ? SND_ON : SND_OFF) + '</button>' +
      '<div class="crhead"><p class="crname">' + esc(C0.n) + '</p><p class="crsub">' + esc(T('Посылка из штаба')) + ' · № ' + no + ' · ' + dmy(Date.now()) + '</p></div>' +
      '<button type="button" class="crskip" data-bag="chskip">' + esc(T('Пропустить')) + '</button></div>' +
      '<div class="crstage"><div class="beam" aria-hidden="true"></div><div class="crchest">' + crateSvg(no) + '<div class="crleft" aria-live="polite"><b>' + list.length + '</b></div></div><div class="crcard" hidden></div><div class="sparks" aria-hidden="true"></div></div>' +
      '<p class="crhint">' + esc(T('Нажми, чтобы вскрыть печать')) + '</p><div class="crtray" aria-label="' + esc(T('Уже получено')) + '"></div><div class="crsum" hidden></div></div>';
    ov.hidden = false; ov.classList.remove('open');
    CR = { k, list, i: -1, phase: hit ? 'idle' : 'drop', lock: 0, timers: [], no, hit: 0 };
    const el = ov.querySelector('.cr'); void el.offsetWidth;
    if (hit) { el.classList.add('idle', 'from'); crLater(() => crTap(), 260); }
    else { el.classList.add('drop'); SFX.drop(); }
    if (!hit) crLater(() => { if (!CR || CR.phase !== 'drop') return; CR.phase = 'idle'; el.classList.remove('drop'); el.classList.add('idle'); }, 750);
    crLater(() => { if (CR && CR.phase === 'idle') SFX.wobble(); }, 1900);
    setTimeout(() => { const b = ov.querySelector('.cr'); if (b) { b.tabIndex = -1; b.style.outline = 'none'; b.focus({ preventScroll: true }); } }, 60);
  }
  function crLater(f, ms) { if (CR) CR.timers.push(setTimeout(f, ms)); }
  function crTap() {
    if (!CR || Date.now() < CR.lock) return;
    const el = $('#chestov .cr'); if (!el) return;
    if (CR.phase === 'idle' || CR.phase === 'drop') {
      // три удара: печать треснула, ремни лопнули и из щели бьёт свет, крышка вылетела
      CR.hit++; el.classList.remove('idle', 'drop', 'from', 'hit'); void el.offsetWidth; el.classList.add('hit', 'h' + CR.hit);
      const hint = el.querySelector('.crhint');
      if (CR.hit < 3) {
        CR.phase = 'idle'; CR.lock = Date.now() + 170; SFX.hit(CR.hit); sparks(el.querySelector('.sparks'), 5 + CR.hit * 5);
        hint.textContent = CR.hit === 1 ? T('Печать треснула! Ещё удар') : T('Последний удар!');
        const h = CR.hit; crLater(() => { if (CR && CR.phase === 'idle' && CR.hit === h) { el.classList.remove('hit'); el.classList.add('idle'); } }, 420);
        return;
      }
      CR.phase = 'opening'; el.classList.remove('hit'); el.classList.add('shake'); hint.textContent = '';
      for (let q = 0; q < 4; q++) crLater(() => SFX.rattle(q + 2), q * 70);
      crLater(() => { el.classList.remove('shake'); el.classList.add('burst'); SFX.burst(CR.k); sparks(el.querySelector('.sparks'), CR.k === 'c' ? 34 : 64, CR.k !== 'c'); }, 300);
      crLater(() => crNext(), 780);
      return;
    }
    if (CR.phase === 'card') crNext();
  }
  // клочки бумаги, крошки сургуча и брызги чернил
  function sparks(host, n, gold) {
    if (!host) return; host.innerHTML = '';
    for (let q = 0; q < n; q++) {
      const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 170, kind = q % 4, sp = document.createElement('i');
      const w = kind === 3 ? 5 + Math.random() * 3 : 7 + Math.random() * 10, h = kind === 3 ? w : 5 + Math.random() * 7;
      sp.className = gold && q % 3 ? 'gd' : ['pp', 'pp', 'wx', 'ik'][kind];
      sp.style.cssText = '--dx:' + (Math.cos(a) * r).toFixed(0) + 'px;--dy:' + (Math.sin(a) * r * 0.8 - 60).toFixed(0) + 'px;--r:' + ((Math.random() * 540 - 270) | 0) + 'deg;width:' + w.toFixed(0) + 'px;height:' + h.toFixed(0) + 'px;animation-delay:' + (Math.random() * 0.08).toFixed(2) + 's';
      host.appendChild(sp);
    }
  }
  const itemNo = q => CR.no + '-' + (q + 1);
  function crNext() {
    if (!CR) return;
    const el = $('#chestov .cr'); if (!el) return;
    const prev = CR.list[CR.i];
    if (prev) { const tr = el.querySelector('.crtray'), chip = document.createElement('span'); chip.className = 'chip2 ' + prev.ic; chip.innerHTML = ICON[prev.ic] + '<b>' + (prev.coins ? '+' : '×') + prev.n + '</b>'; tr.appendChild(chip); }
    CR.i++;
    if (CR.i >= CR.list.length) { crSummary(); return; }
    const it = CR.list[CR.i], card = el.querySelector('.crcard'), left = CR.list.length - CR.i - 1, q = CR.i;
    CR.phase = 'card'; CR.lock = Date.now() + 420;
    el.querySelector('.crleft b').textContent = left; el.querySelector('.crleft').classList.toggle('zero', !left);
    el.querySelector('.crhint').textContent = left ? T('Нажми — следующая накладная') : T('Нажми — к ведомости');
    card.hidden = false; card.className = 'crcard ' + it.ic; card.style.setProperty('--tilt', ((q % 2 ? 1 : -1) * (1 + (q % 3) * 0.6)).toFixed(1) + 'deg');
    card.innerHTML = '<div class="chd"><span>' + esc(T('Накладная')) + '</span><span>№ ' + itemNo(q) + '</span></div><div class="cic">' + ICON[it.ic] + '</div><b class="cn">' + (it.coins ? '+0' : '×' + it.n) + '</b><span class="ct">' + esc(it.t) + '</span><span class="cd">' + esc(it.d) + '</span><span class="cstamp">' + esc(T('Выдано')) + '</span>';
    void card.offsetWidth; card.classList.add('pop');
    SFX.card(q); crLater(() => { if (CR && CR.i === q) SFX.stamp(); }, 430);
    if (it.coins) {
      const nEl = card.querySelector('.cn'), t0 = performance.now() + 250, dur = Math.min(900, 300 + it.n * 6); let last = -1, k2 = 0;
      const step = now => {
        if (!CR || CR.list[CR.i] !== it) return;
        const u = Math.max(0, Math.min(1, (now - t0) / dur)), v = Math.round(it.n * (1 - Math.pow(1 - u, 3)));
        if (v !== last) { nEl.textContent = '+' + v; last = v; if (u > 0 && k2++ % 2 === 0) SFX.tick(k2); }
        if (u < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  }
  // итог — ведомость выдачи с подписью начальника обоза и круглой печатью
  function crSummary() {
    if (!CR) return;
    const el = $('#chestov .cr'); if (!el) return;
    for (const t of CR.timers) clearTimeout(t); CR.timers = [];
    CR.phase = 'sum'; el.classList.remove('drop', 'idle', 'shake'); el.classList.add('burst', 'done');
    const sum = el.querySelector('.crsum');
    sum.innerHTML = '<div class="crsheet"><h3>' + esc(T('Ведомость выдачи')) + '</h3><p class="shsub">' + esc(CHESTS[CR.k].n) + ' · № ' + CR.no + ' · ' + dmy(Date.now()) + '</p>' +
      '<ol class="shl">' + CR.list.map((it, q) => '<li class="' + it.ic + '" style="--d:' + q + '">' + ICON[it.ic] + '<span class="nm">' + esc(it.t) + '</span><span class="dl"></span><b>' + (it.coins ? '+' + it.n : '×' + it.n) + '</b></li>').join('') + '</ol>' +
      '<div class="shfoot"><span>' + esc(T('Выдал: начальник обоза')) + '</span><svg class="sig" viewBox="0 0 120 36" aria-hidden="true"><path d="M4 26c10-14 16-18 18-10s-6 14 2 10 12-20 18-16-4 16 4 14 10-12 16-10 0 10 8 8 14-12 22-10 10 4 22 0"/></svg>' +
      '<span class="rstamp" aria-hidden="true"><b>' + esc(T('Обоз')) + '</b><i>' + esc(T('Выдано')) + '</i></span></div></div>' +
      '<button type="button" class="btn gold" data-bag="chclose">' + esc(T('Забрать в обоз')) + '</button>';
    sum.hidden = false; el.querySelector('.crcard').hidden = true; el.querySelector('.crhint').textContent = '';
    SFX.fanfare(); crLater(() => SFX.stamp(), 700); sparks(el.querySelector('.sparks'), 20);
    setTimeout(() => { const b = sum.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, 60);
  }
  function sndSet(on) { sndOn = on; try { localStorage.setItem('pixwar-sound', on ? '1' : '0'); } catch (e) { /* */ } }
  // окно «Настройки»: звук (выключатели и ползунки; отпустил ползунок — слышишь пример), вид энергии, язык
  function sndBox() {
    if ($('#sndbox')) return; closeMenus();
    const el = document.createElement('div'), from = document.activeElement; el.id = 'sndbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'sbh');
    const AC = LIVE && window.PIXWAR_SITE && window.PIXWAR_AUTH && window.PIXWAR_AUTH.deleteAccount && window.PIXWAR_AUTH.member() && !amOwner ? window.PIXWAR_AUTH : null;
    const sw = (k, t, on) => '<label class="sbsw"><b>' + esc(t) + '</b><input type="checkbox" role="switch" data-sw="' + k + '"' + (on ? ' checked' : '') + '><i aria-hidden="true"></i></label>';
    const sl = (k, t) => '<label class="sbr"><span>' + esc(t) + '</span><output>' + VOL[k] + '%</output><input type="range" min="0" max="100" step="5" value="' + VOL[k] + '" data-v="' + k + '" style="--p:' + VOL[k] + '%"></label>';
    el.innerHTML = '<div class="sb"><h2 id="sbh">' + esc(T('Настройки')) + '</h2>' +
      '<section data-g="m">' + sw('m', T('Музыка'), musOn) + sl('m', T('Громкость музыки')) + sw('f', T('Народные мелодии моей страны'), folkOn).replace('sbsw', 'sbsw sub') + '</section>' +
      '<section data-g="s">' + sw('s', T('Звуки игры'), sndOn) + sl('pen', T('Фломастер')) + sl('jing', T('Города и столицы')) + sl('fx', T('Ящики и прочее')) + '</section>' +
      '<section><span class="sbt" id="sbe">' + esc(T('Вид энергии')) + '</span><div class="sbo" role="group" aria-labelledby="sbe">' + EMODES.map(m => '<button type="button" class="btn" data-em="' + m[0] + '" aria-pressed="' + (m[0] === emode) + '">' + esc(m[1]) + '</button>').join('') + '</div></section>' +
      (me ? '<section>' + sw('z', T('Режим фокуса'), focus) + '<p class="sbn">' + esc(T('Твоя страна и соседи яркие, остальной мир приглушён')) + '</p></section>' : '') +
      '<section><span class="sbt" id="sbl">' + (LANG === 'en' ? 'Language · Язык' : 'Язык · Language') + '</span><div class="sbo" role="group" aria-labelledby="sbl">' + [['ru', 'Русский'], ['en', 'English']].map(([k, n]) => '<button type="button" class="btn" lang="' + k + '" aria-pressed="' + (LANG === k) + '"' + (LANG === k ? '' : ' data-lang="' + k + '"') + '>' + n + '</button>').join('') + '</div></section>' +
      (AC ? '<section><span class="sbt">' + esc(T('Аккаунт')) + '</span><p class="sbn">' + esc([AC.hasGoogle() ? 'Google · ' + AC.email() : '', AC.hasDiscord() ? 'Discord · ' + AC.discordName() : ''].filter(Boolean).join(' · ')) + '</p><button type="button" class="sbdel" data-sb="del">' + esc(T('Удалить аккаунт')) + '</button></section>' : '') +
      '<button type="button" class="btn gold" data-sb="ok">' + esc(T('Готово')) + '</button></div>';
    const gate = () => { for (const [g, on] of [['m', musOn], ['s', sndOn]]) { const s = el.querySelector('[data-g=' + g + ']'); s.classList.toggle('off', !on); s.querySelectorAll('[type=range]').forEach(x => { x.disabled = !on; }); } };
    const close = () => { el.remove(); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); };
    el.addEventListener('input', e => { const k = e.target.dataset.v; if (!k) return; volSet(k, +e.target.value); e.target.style.setProperty('--p', VOL[k] + '%'); e.target.parentNode.querySelector('output').textContent = VOL[k] + '%'; });
    el.addEventListener('change', e => {
      const k = e.target.dataset.v, w = e.target.dataset.sw;
      if (w === 'm') musSet(e.target.checked); else if (w === 'f') { folkOn = e.target.checked; try { localStorage.setItem('pixwar-folk', folkOn ? '1' : '0'); } catch (x) { /* */ } folkTurn = true; if (mus && !mus.paused && (folkOn ? folkOf() : String(musCur).startsWith('f-'))) musSwap(); }
      else if (w === 'z') { if (e.target.checked !== focus) $('#zfocus').click(); }
      else if (w === 's') { sndSet(e.target.checked); if (sndOn) penSound(false); }
      if (w) gate(); if (!k || !VOL[k]) return;
      if (k === 'pen') penSound(false); else if (k === 'jing') jingle('city-won'); else if (k === 'fx') SFX.stamp();
    });
    el.addEventListener('click', e => {
      if (e.target === el || e.target.closest('[data-sb=ok]')) return close();
      if (e.target.closest('[data-sb=del]')) { close(); delBox(); return; }
      const m = e.target.closest('[data-em]'); if (m) { emodeSet(m.dataset.em); el.querySelectorAll('[data-em]').forEach(x => x.setAttribute('aria-pressed', String(x === m))); }
    });
    el.addEventListener('keydown', e => {
      e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return; const f = [...el.querySelectorAll('input:not([disabled]),button')], i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    });
    document.body.appendChild(el); gate(); el.querySelector('input').focus({ preventScroll: true });
  }
  $('#zset').onclick = sndBox;
  // Удаление аккаунта: стирает сервер, обратно не вернуть, поэтому нужно слово-подтверждение
  function delBox() {
    if ($('#delbox')) return; closeMenus();
    const el = document.createElement('div'), from = document.activeElement, word = T('УДАЛИТЬ'), mail = 'support@pixelwargame.com'; let busy = false;
    el.id = 'delbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'dbh');
    el.innerHTML = '<form class="sb" novalidate><h2 id="dbh">' + esc(T('Удалить аккаунт')) + '</h2>' +
      '<p>' + esc(T('Сотрутся ник, звание, жетоны, обоз и сам вход. Вернуть их не сможем даже мы.')) + '</p>' +
      '<p>' + esc(T('Закрашенные клетки останутся на карте, но без твоего имени.')) + '</p>' +
      '<p>' + esc(T('Неиспользованные покупки пропадут. Хочешь вернуть за них деньги? Сначала напиши нам: ')) + '<a href="mailto:' + mail + '">' + mail + '</a></p>' +
      '<label for="dbw">' + esc(T('Чтобы подтвердить, напиши слово ') + word) + '</label><input id="dbw" autocomplete="off" autocapitalize="characters" spellcheck="false">' +
      '<p class="dbe" role="alert"></p><div class="dbb"><button type="button" class="btn" data-db="x">' + esc(T('Отмена')) + '</button><button type="submit" class="btn dbgo" disabled>' + esc(T('Удалить навсегда')) + '</button></div></form>';
    const inp = el.querySelector('input'), go = el.querySelector('.dbgo'), err = el.querySelector('.dbe'), ok = () => inp.value.trim().toUpperCase() === word;
    const close = () => { if (busy) return; el.remove(); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); };
    inp.addEventListener('input', () => { go.disabled = !ok(); err.textContent = ''; });
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-db=x]')) close(); });
    el.addEventListener('submit', async e => {
      e.preventDefault(); if (busy || !ok()) return; busy = true; go.disabled = inp.disabled = true; go.textContent = T('Удаляем…');
      // пока идёт удаление, игра ничего не записывает: иначе прогресс вернулся бы в базу
      const was = canWrite; canWrite = false;
      try { await window.PIXWAR_AUTH.deleteAccount(); } catch (x) { canWrite = was; busy = false; go.disabled = inp.disabled = false; go.textContent = T('Удалить навсегда'); err.textContent = x && x.message || T('Не получилось'); }
    });
    el.addEventListener('keydown', e => {
      e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return; const f = [...el.querySelectorAll('a,input:not([disabled]),button:not([disabled])')], i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    });
    document.body.appendChild(el); el.querySelector('[data-db=x]').focus({ preventScroll: true });
  }
  // ---------- «Закрепи игру на телефоне» ----------
  // Только телефон в обычном браузере: на компьютере, планшете, внутри TikTok/Instagram и в уже закреплённой игре не показываем.
  const PIN_UA = navigator.userAgent || '', PIN_IOS = /iPhone|iPod/i.test(PIN_UA), PIN_AND = /Android/i.test(PIN_UA) && /Mobile/i.test(PIN_UA);
  const PIN_APP = /TikTok|musical_ly|Bytedance|Instagram|FBAN|FBAV|FB_IAB|FBIOS|Line\/|Snapchat|LinkedInApp|VKClient|OKApp|Twitter|Telegram|; wv\)/i.test(PIN_UA);
  const pinned = () => { try { return navigator.standalone === true || matchMedia('(display-mode:standalone)').matches || matchMedia('(display-mode:fullscreen)').matches; } catch (e) { return false; } };
  const pinPhone = () => (PIN_IOS || PIN_AND) && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) <= 540 && !PIN_APP && !pinned();
  const PIN_AFTER = 4 * 60, PIN_AGAIN = 7 * 864e5, PIN_MAX = 3; // секунд игры до первого показа; повтор через неделю, всего три раза
  let pinEv = null, PIN = { s: 0, n: 0, t: 0, off: 0 };
  try { Object.assign(PIN, JSON.parse(localStorage.getItem('pixwar-pin') || '{}')); } catch (e) { /* */ }
  const pinSave = () => { try { localStorage.setItem('pixwar-pin', JSON.stringify(PIN)); } catch (e) { /* */ } };
  // iPhone: без манифеста значок открывает игру в Safari, где игрок уже вошёл
  if (PIN_IOS) document.querySelectorAll('link[rel=manifest]').forEach(l => l.remove());
  addEventListener('beforeinstallprompt', e => { if (!pinPhone()) return; e.preventDefault(); pinEv = e; });
  addEventListener('appinstalled', () => { PIN.off = 1; pinSave(); pinEv = null; const b = $('#pinbox'); if (b) b.remove(); $('#pinm').hidden = true; });
  function pinBox() {
    if ($('#pinbox')) return; closeMenus();
    const el = document.createElement('div'), from = document.activeElement; el.id = 'pinbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pinh');
    const share = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 6.500L12 2.800l4 3.700M7.500 10H5.500v11h13V10h-2"/></svg>', plus = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.500"/><path d="M12 8.500v7M8.500 12h7"/></svg>', tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.500 12.500l5 5 10-11"/></svg>', dots = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.500v.01M12 12v.01M12 18.500v.01" stroke-width="3.400"/></svg>';
    const step = (n, ic, t) => '<li><b>' + n + '</b>' + ic + '<span>' + t + '</span></li>';
    const steps = PIN_IOS ? step(1, share, T('Нажми «Поделиться» в браузере')) + step(2, plus, T('Выбери «На экран „Домой“»')) + step(3, tick, T('Нажми «Добавить»')) :
      pinEv ? '' : step(1, dots, T('Открой меню браузера')) + step(2, plus, T('Выбери «Добавить на главный экран» или «Установить»'));
    el.innerHTML = '<div class="pinc"><div class="pnt"><img src="logo.svg" alt="" width="64" height="64"><div><h2 id="pinh">' + esc(T('Закрепи игру на телефоне')) + '</h2><p>' + esc(T('Значок на рабочем столе: одно касание — и ты на карте.')) + '</p></div></div>' +
      (steps ? '<ol>' + steps + '</ol>' : '') +
      '<div class="pnb">' + (steps ? '<button type="button" class="btn gold" data-pin="x">' + esc(T('Понятно')) + '</button>' : '<button type="button" class="btn gold" data-pin="go">' + esc(T('Закрепить')) + '</button><button type="button" class="btn" data-pin="x">' + esc(T('Позже')) + '</button>') + '</div>' +
      '<button type="button" class="pnn" data-pin="off">' + esc(T('Больше не показывать')) + '</button></div>';
    const close = () => { el.remove(); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); };
    el.addEventListener('click', async e => {
      if (e.target === el) return close();
      const b = e.target.closest('[data-pin]'); if (!b) return;
      if (b.dataset.pin === 'off') { PIN.off = 1; pinSave(); return close(); }
      if (b.dataset.pin === 'go' && pinEv) { const ev = pinEv; pinEv = null; close(); try { await ev.prompt(); } catch (x) { /* */ } return; }
      close();
    });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    document.body.appendChild(el); el.querySelector('[data-pin]').focus({ preventScroll: true });
  }
  // считаем только время живой игры: страна выбрана, вкладка на экране
  let pinHot = 0; addEventListener('pointerdown', () => { pinHot = Date.now(); }, true);
  setInterval(() => {
    if (!me || !LIVE || !season || document.hidden || lapse || PIN.off || !pinPhone() || Date.now() - pinHot > 60000) return;
    if (PIN.s < PIN_AFTER) { PIN.s += 5; pinSave(); return; }
    if (PIN.n >= PIN_MAX || Date.now() - PIN.t < PIN_AGAIN) return;
    // не посреди хода и не поверх другого окна
    if (Date.now() - pinHot < 2500 || crBusy() || panel || targetCell || bombArmed || !$('#away').hidden || !$('#cstamp').hidden) return;
    PIN.n++; PIN.t = Date.now(); pinSave(); pinBox();
  }, 5000);
  $('#pinm').onclick = pinBox; $('#pinm').hidden = !pinPhone();
  // ---------- «Позови друзей» ----------
  // Всплывает после 5 минут живой игры на любом устройстве; дальше — не чаще раза в 3 дня и всего 4 раза. Открыть самому — «Бусты».
  const INV_AFTER = 5 * 60, INV_AGAIN = 3 * 864e5, INV_MAX = 4;
  let INV = { s: 0, n: 0, t: 0, off: 0 }, invHot = 0;
  try { Object.assign(INV, JSON.parse(localStorage.getItem('pixwar-inv') || '{}')); } catch (e) { /* */ }
  const invSave = () => { try { localStorage.setItem('pixwar-inv', JSON.stringify(INV)); } catch (e) { /* */ } };
  // «Пригласить друга»: одно нажатие — ссылка в буфере. Не вышло (старый браузер, запрет) — показываем её, чтобы скопировать руками
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* пробуем по-старому */ }
    try { const a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.style.cssText = 'position:fixed;left:0;top:0;opacity:0'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (e) { return false; }
  }
  function showLink(el, url) { let f = el.querySelector('input'); if (!f) { f = document.createElement('input'); f.readOnly = true; f.value = url; f.setAttribute('aria-label', T('Ссылка-приглашение')); f.style.cssText = 'width:100%;margin-top:10px;min-height:44px;padding:0 10px;font:14px var(--ui)'; el.querySelector('.lnk').after(f); } f.focus(); f.select(); }
  async function copyInvite(b) {
    if (!me || !LIVE) return; const url = inviteUrl('btn'); track('share');
    if (!await copyText(url)) { invBox(false); const w = $('#invbox'); if (w) showLink(w, url); return; }
    toast(T('Ссылка скопирована — отправь другу'), false, 3500);
    if (b && !b.dataset.was) { b.dataset.was = b.textContent; b.textContent = T('Ссылка скопирована'); setTimeout(() => { b.textContent = b.dataset.was; delete b.dataset.was; }, 2500); }
  }
  function invBox(auto) {
    if ($('#invbox') || !me || !LIVE) return; closeMenus();
    const el = document.createElement('div'), from = document.activeElement, url = inviteUrl('pop'), got = Math.min(5, st.invites || 0);
    const text = 'I\'m fighting in Pixel War. My country: ' + nameE(me) + '. Join me on the world map: ', q = encodeURIComponent;
    el.id = 'invbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'invh');
    const li = (b, t) => '<li><b>' + b + '</b><span>' + esc(t) + '</span></li>';
    const tg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#2A9BD8" d="M21.500 4.200L2.900 11.400c-.9.4-.9 1.100 0 1.400l4.700 1.500 1.800 5.500c.3.700.8.800 1.300.3l2.600-2.400 4.800 3.500c.7.400 1.300.2 1.500-.8l3.100-14.800c.2-1-.4-1.700-1.200-1.400zM9.300 14.600l8.600-6.200-6.900 7.500-.3 3-1.400-4.300z"/></svg>';
    const wa = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#1FA855" stroke-width="2" stroke-linejoin="round" d="M4 20l1.200-4.200A8.300 8.300 0 1 1 8.400 19z"/><path fill="#1FA855" d="M9 7.800c.3-.4.900-.3 1.100.1l.7 1.600c.1.300 0 .6-.2.800l-.5.600c.6 1.200 1.500 2.100 2.700 2.700l.7-.6c.2-.2.5-.3.800-.1l1.500.8c.4.200.5.700.3 1.100-.5 1-1.600 1.500-2.700 1.200-2.700-.7-4.800-2.800-5.500-5.500-.2-1 .2-2 1.100-2.700z"/></svg>';
    el.innerHTML = '<div class="pinc"><div class="pnt"><img src="logo.svg" alt="" width="64" height="64"><div><h2 id="invh">' + esc(T('Позови друзей на фронт')) + '</h2><p>' + esc(T('Вместе фронт держать легче. За каждого друга, который захватит 5 клеток, ты получишь:')) + '</p></div></div>' +
      '<ol class="rwl">' + li('+2', T('к запасу энергии на сезон')) + li('+1', T('бомба')) + li('+' + XP_INV, T('опыта к званию')) + '</ol>' +
      '<p class="invn">' + esc(T('Друг начнёт с бонусом: +100 энергии. Награда — до 5 друзей за сезон, сейчас ') + got + T(' из 5.')) + '</p>' +
      '<div class="pnb"><button type="button" class="btn gold" data-inv="copy">' + esc(T('Пригласить друга')) + '</button><button type="button" class="btn" data-inv="x">' + esc(auto ? T('Позже') : T('Закрыть')) + '</button></div>' +
      '<div class="lnk"><a target="_blank" rel="noopener" data-inv="ext" href="https://t.me/share/url?url=' + q(url) + '&text=' + q(text.replace(/:\s*$/, '')) + '">' + tg + 'Telegram</a><a target="_blank" rel="noopener" data-inv="ext" href="https://wa.me/?text=' + q(text + url) + '">' + wa + 'WhatsApp</a></div>' +
      (auto ? '<button type="button" class="pnn" data-inv="off">' + esc(T('Больше не показывать')) + '</button>' : '<div style="height:10px"></div>') + '</div>';
    const close = () => { el.remove(); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); };
    el.addEventListener('click', async e => {
      if (e.target === el) return close();
      const b = e.target.closest('[data-inv]'); if (!b) return; const k = b.dataset.inv;
      if (k === 'off') { INV.off = 1; invSave(); return close(); }
      if (k === 'x') return close();
      track('share');
      if (k === 'ext') { setTimeout(close, 300); return; }
      if (await copyText(url)) { toast(T('Ссылка скопирована — отправь друзьям'), false, 3500); close(); } else showLink(el, url);
    });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); return; } if (e.key !== 'Tab') return; const f = [...el.querySelectorAll('a,button,input')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } });
    document.body.appendChild(el); el.querySelector('[data-inv]').focus({ preventScroll: true });
  }
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { invHot = Date.now(); }, true);
  setInterval(() => {
    if (!me || !LIVE || !uid || !season || document.hidden || lapse || INV.off || Date.now() - invHot > 60000) return;
    if (INV.s < INV_AFTER) { INV.s += 5; invSave(); return; }
    if (INV.n >= INV_MAX || Date.now() - INV.t < INV_AGAIN || (st.invites || 0) >= 5 || !seasonActive()) return;
    // не посреди хода, не поверх другого окна и не сразу после «Закрепи игру»
    if (Date.now() - invHot < 2500 || Date.now() - PIN.t < 60000 || crBusy() || panel || targetCell || bombArmed || !$('#away').hidden || !$('#cstamp').hidden || !$('#stamp').hidden) return;
    INV.n++; INV.t = Date.now(); invSave(); invBox(true);
  }, 5000);
  // ---------- подарки участникам Discord-сервера ----------
  // Кто на сервере, проверяет наш сервер у самого Discord; 50 ходов и рамку выдаёт он же. Жетоны, ящик и сухпаёк кладём в обоз здесь.
  const DC_COIN = 50, DC_MOVES = 50, DC_WEEK = 7 * 864e5, DC_AFTER = 10 * 60;
  const DC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M9 10.500h.01M12 10.500h.01M15 10.500h.01"/></svg>';
  function DCB() { const A = window.PIXWAR_AUTH, D = window.PIXWAR_DISCORD; return !!(LIVE && D && D.bonus && D.invite && A && A.dcCheck && A.member && A.member()); }
  let dcAgain = false, dcGot = [], dcAfter = false; try { dcAfter = sessionStorage.getItem('pwdcb') === '1'; } catch (e) { /* */ }
  const dcDays = d => Math.max(1, Math.ceil((d.wt + DC_WEEK - Date.now()) / 864e5));
  function dcTick() {
    const btn = $('#zdc'); if (!DCB() || !B || !bagReady) { btn.classList.remove('gift'); return; }
    const d = store.dc(); if (!d) return; const r = B.dc; let hit = false;
    btn.classList.toggle('gift', !d.srv || dcAgain);
    // d.x — подарок уже брали с удалённого аккаунта: 1 — жетоны, 2 — и ящик с ходами
    if (d.x && d.link && !r.l) { r.l = 1; hit = true; } if (d.x === 2 && d.srv && !r.s) { r.s = 1; hit = true; }
    if (d.link && !r.l) { r.l = 1; earn(DC_COIN); dcGot.push(['coin', '+' + DC_COIN, T('жетонов'), T('за привязку Discord')]); hit = true; }
    if (d.srv && !r.s) { r.s = 1; B.ch.r++; dcGot.push(['move', '+' + DC_MOVES, T('ходов'), seasonActive() ? T('уже в запасе на карте') : T('ждут в резерве до начала сезона')], ['box', '+1', T('редкий ящик'), T('лежит в обозе')], ['frame', '', T('Рамка «Discord»'), T('для карточки профиля, насовсем')]); hit = true; }
    if ((d.wk || 0) > r.w) { const n = d.wk - r.w; r.w = d.wk; B.it.ration += n; dcGot.push(['ration', '+' + n, T('сухпаёк'), T('подарок недели, лежит в обозе')]); hit = true; }
    if (hit) bagTouch();
    const free = !crBusy() && !lapse && !liveLoading && !document.hidden && $('#away').hidden;
    if (dcGot.length && free) { dcReward(); return; }
    // вернулись со страницы Discord, а на сервере игрока ещё нет — подсказываем следующий шаг
    if (dcAfter && free) { dcAfter = false; try { sessionStorage.removeItem('pwdcb'); } catch (e) { /* */ } if (d.link && !d.srv) dcBox(T('Discord привязан. Теперь вступи на сервер и нажми «Проверить».')); }
    // раз в неделю сами проверяем, что игрок ещё на сервере
    if (d.srv && !dcAgain && Date.now() - d.wt >= DC_WEEK && Date.now() - r.q > 36e5 && !document.hidden && canWrite) { r.q = Date.now(); window.PIXWAR_AUTH.dcCheck().then(j => { if (j && j.need) dcAgain = true; }, () => { /* в другой раз */ }); }
  }
  const DC_IC = { coin: () => COIN, move: () => '<svg viewBox="0 0 24 24" class="ln"><path d="M13 2L5 13h6l-1 9 9-12h-6z"/></svg>', box: () => crateSvg(''), ration: () => '<svg viewBox="0 0 24 24" class="ln"><path d="M5 8h14v12H5zM5 8l2-4h10l2 4M9 13h6"/></svg>', frame: () => '<span class="fs" data-fr="7"></span>' };
  function dcReward(L, title, svg) {
    if (!L) { L = dcGot; dcGot = []; } closeMenus();
    const el = document.createElement('div'), back = document.activeElement, fr = L.some(x => x[0] === 'frame');
    el.id = 'dcbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'dch');
    el.innerHTML = '<div class="pinc"><div class="dct"><span class="dci' + (svg ? ' gold' : '') + '">' + (svg || DC_SVG) + '</span><h2 id="dch">' + esc(title || T('Подарок участнику Discord')) + '</h2></div><ul class="dcg">' + L.map(x => '<li><span class="ic">' + DC_IC[x[0]]() + '</span><span><b>' + esc((x[1] ? x[1] + ' ' : '') + x[2]) + '</b><i>' + esc(x[3]) + '</i></span></li>').join('') + '</ul>' +
      '<div class="pnb">' + (fr ? '<button type="button" class="btn" data-d="frame">' + esc(T('Надеть рамку')) + '</button>' : '') + '<button type="button" class="btn gold" data-d="ok">' + esc(T('Забрать')) + '</button></div></div>';
    const close = () => { el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    el.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; close(); if (b.dataset.d === 'frame') { openLook('card'); if (LE) { LE.d.fr = LK.DC_FR; drawLook(); } } else if (L.some(x => x[0] === 'box')) crateFall('r'); });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    document.body.appendChild(el); el.querySelector('[data-d=ok]').focus({ preventScroll: true }); jingle('city-won');
  }
  function dcBox(msg, auto) {
    if ($('#dcbox') || !DCB()) return; const d0 = store.dc(); if (!d0) return; closeMenus();
    const el = document.createElement('div'), back = document.activeElement, inv = window.PIXWAR_DISCORD.invite; let note = msg || '', busy = false, was = '';
    el.id = 'dcbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'dch');
    const row = (ok, t, s, n) => '<li' + (ok ? ' class="ok"' : '') + '><span class="st">' + (ok ? TICK : n) + '</span><span><b>' + esc(t) + '</b><i>' + esc(s) + '</i></span></li>';
    const draw = () => {
      const d = store.dc() || d0, done = d.srv && !dcAgain;
      const h = '<div class="pinc"><button type="button" class="sdx" data-d="x" aria-label="' + esc(T('Закрыть')) + '">×</button><div class="dct"><span class="dci">' + DC_SVG + '</span><h2 id="dch">' + esc(T('Подарки участникам Discord')) + '</h2></div>' +
        '<p class="dcp">' + esc(T('Там ветка твоей страны, тревоги об атаках и другие игроки.')) + '</p><ol class="dcs">' +
        row(d.link, T('Привяжи Discord к игре'), '+' + DC_COIN + ' ' + T('жетонов'), 1) + row(d.srv, T('Будь на нашем сервере'), '+' + DC_MOVES + ' ' + T('ходов') + ', ' + T('редкий ящик') + ', ' + T('рамка «Discord» в профиле'), 2) +
        row(false, T('Каждую неделю'), done ? T('сухпаёк, следующий через ') + dcDays(d) + ' ' + plural(dcDays(d), T('день'), T('дня'), T('дней')) : T('сухпаёк, пока ты на сервере'), 3) + '</ol>' +
        '<p class="dcn" role="status"' + (note ? '' : ' hidden') + '>' + esc(note) + '</p><div class="pnb">' + (done ? '<a class="btn gold" href="' + esc(inv) + '" target="_blank" rel="noopener" data-d="go">' + esc(T('Открыть Discord')) + '</a>'
          : '<a class="btn" href="' + esc(inv) + '" target="_blank" rel="noopener" data-d="go">' + esc(T('Открыть сервер')) + '</a><button type="button" class="btn gold" data-d="chk"' + (busy ? ' disabled' : '') + '>' + esc(busy ? T('Проверяю…') : d.link ? T('Проверить') : T('Привязать')) + '</button>') + '</div>' +
        (done ? '' : '<p class="dcq">' + esc(T('Discord спросит разрешение. Мы увидим только твоё имя и то, есть ли ты на нашем сервере.')) + '</p>') + (auto ? '<button type="button" class="pnn" data-d="x">' + esc(T('Не сейчас')) + '</button>' : '') + '</div>';
      if (h !== was) { was = h; el.innerHTML = h; }
    };
    const close = () => { clearInterval(tick); el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    const auth = async () => { try { sessionStorage.setItem('pwdcb', '1'); } catch (e) { /* */ } try { save(); } catch (e) { /* */ } await window.PIXWAR_AUTH.linkDiscord({ bonus: 1 }); };
    const check = async () => {
      busy = true; note = ''; draw();
      try {
        // у кого Discord ещё не разрешал проверку, того сразу ведём на его страницу
        if (!(store.dc() || {}).link && !window.PIXWAR_AUTH.hasDiscord()) { await auth(); return; }
        const j = await window.PIXWAR_AUTH.dcCheck();
        if (j.need) { await auth(); return; }
        if (!j.ok) note = T('Discord сейчас не отвечает. Попробуй через минуту.');
        else if (!j.member) note = T('Пока не вижу тебя на сервере. Вступи и нажми «Проверить» ещё раз.');
        else { dcAgain = false; note = j.dc && j.dc.got && j.dc.got.length ? T('Готово! Подарки уже летят.') : T('Ты на сервере, подарки уже получены.'); if (j.dc && j.dc.got && j.dc.got.length) setTimeout(close, 900); }
      } catch (e) { note = e && e.message && e.message !== 'login' && !/fetch|network/i.test(e.message) ? e.message : T('Нет связи. Попробуй ещё раз.'); }
      finally { busy = false; if (el.isConnected) draw(); }
    };
    el.addEventListener('click', e => { if (e.target === el) return close(); const b = e.target.closest('[data-d]'); if (!b) return; const k = b.dataset.d; if (k === 'x') close(); else if (k === 'chk' && !busy) check(); });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    const tick = setInterval(() => { if (!el.isConnected) clearInterval(tick); else if (!busy) draw(); }, 1500);
    document.body.appendChild(el); draw(); el.querySelector('.btn.gold').focus({ preventScroll: true });
  }
  // кнопка Discord: пока подарок не получен, сначала показывает, что положено; потом просто открывает сервер
  $('#zdc').addEventListener('click', e => { const d = DCB() && store.dc(); if (d && (!d.srv || dcAgain)) { e.preventDefault(); dcBox(); } });
  function dcBoost() {
    if (!DCB() || !store.dc()) return ''; const d = store.dc();
    return '<div class="box"><h3>Discord</h3><p class="mute" style="margin:0 0 6px">' + (d.srv ? T('Ты на сервере: спасибо! Каждую неделю тебя ждёт сухпаёк.') : T('Участникам сервера: 50 ходов, редкий ящик и рамка в профиле, а каждую неделю сухпаёк.')) + '</p><button type="button" class="btn" data-x="dcb">' + (d.srv ? T('Подробнее') : T('Получить подарок')) + '</button></div>';
  }
  // окно само — один раз, после 10 минут живой игры, и только тем, кто подарок ещё не получил
  let DCW = { s: 0, n: 0 }; try { Object.assign(DCW, JSON.parse(localStorage.getItem('pixwar-dcw') || '{}')); } catch (e) { /* */ }
  setInterval(() => {
    if (DCW.n || !me || !season || document.hidden || lapse || !DCB() || Date.now() - invHot > 60000) return; const d = store.dc(); if (!d || d.srv) return;
    const keep = () => { try { localStorage.setItem('pixwar-dcw', JSON.stringify(DCW)); } catch (e) { /* */ } };
    if (DCW.s < DC_AFTER) { DCW.s += 5; keep(); return; }
    if (Date.now() - invHot < 2500 || Date.now() - PIN.t < 60000 || Date.now() - INV.t < 60000 || crBusy() || panel || targetCell || bombArmed || rushLeft() || !$('#away').hidden || !$('#raid').hidden || !$('#stamp').hidden || !$('#cstamp').hidden) return;
    DCW.n = 1; keep(); dcBox('', true);
  }, 5000);
  function crSound() {
    sndSet(!sndOn);
    const b = $('#chestov .crsnd'); if (b) { b.innerHTML = sndOn ? SND_ON : SND_OFF; b.setAttribute('aria-pressed', String(sndOn)); b.setAttribute('aria-label', sndOn ? T('Выключить звук') : T('Включить звук')); }
    if (sndOn && b) SFX.tick(1);
  }
  // ---------- предметы ----------
  function useItem(k) {
    if (!B || !ITEMS[k] || B.it[k] < 1 || !me || !st) return;
    if (LIVE && (!canWrite || !seasonActive() || liveLoading)) { toast(T('Общая карта пока недоступна'), true); return; }
    if (itemCap(k)) { toast(T('На сегодня лимит: ') + ITEMS[k].day + T(' в день'), true); return; }
    if (k === 'shield') { shieldArmed = true; bombArmed = false; panel = null; renderPanel(); renderBomb(); cv.fx.style.cursor = 'cell'; toast(T('Нажми на клетку своей страны — щит встанет на 3×3 вокруг неё'), false, 4000); return; }
    if (k === 'ration') { tickEnergy(); if (st.energy.n >= maxE()) { toast(T('Запас энергии и так полный'), true); return; } }
    if (k === 'bomb' && st.bombs >= 10) { toast(T('Бомб уже 10 — больше не помещается'), true); return; }
    applyItem(k, -1);
  }
  function applyItem(k, i) {
    if (LIVE) {
      if (itemBusy) return; itemBusy = k; if (panel === 'bag') renderPanel();
      itemPass(k).then(a => {
        if (!B || B.it[k] < 1) return null; B.it[k]--; bagTouch();
        return submit('item', { k, i: i >= 0 ? i : 0, c: me, ...(a ? { a } : {}) }).then(ok => {
          if (ok === true) itemDone(k);
          else { B.it[k]++; bagTouch(); if (ok == null) toast(T('Не получилось — предмет вернулся в обоз'), true); }
        });
      }).catch(e => toast(passFault(e), true, 5000)).then(() => { itemBusy = ''; if (panel === 'bag') renderPanel(); renderEnergy(); req(); });
      return;
    }
    B.it[k]--; bagTouch();
    // локальная игра: действие сразу
    const d = today(); if (st.itemDay !== d) { st.itemDay = d; st.itemN = {}; }
    st.itemN[k] = (st.itemN[k] || 0) + 1;
    if (k === 'bomb') st.bombs = Math.min(10, st.bombs + 1);
    else if (k === 'ration') { tickEnergy(); st.energy.n = Math.min(maxE(), st.energy.n + 10); }
    else if (k === 'march') { tickEnergy(); B.march = Math.max(B.march || 0, Date.now()) + MARCH_MS; bagTouch(); }
    else if (k === 'shield') putShield(i, me, seasonT());
    itemDone(k); saveSoon(); renderEnergy(); req();
  }
  function itemDone(k) {
    const msg = { bomb: T('Бомба в запасе'), ration: T('Сухпаёк: +10 энергии'), march: T('Марш-бросок: энергия целый час копится быстрее'), shield: T('Щит стоит 10 минут') }[k];
    toast(msg); if (panel === 'bag') renderPanel();
  }
  function putShield(j, c, t) {
    for (const [i, s] of shields) if (s[1] <= t) shields.delete(i);
    const x = j % COLS, y = Math.floor(j / COLS);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const i = cellIndex(x + dx, y + dy); if (i >= 0 && own[i] === c) shields.set(i, [c, t + SHIELD_MS]); }
    vecDirty = true;
  }
  function placeShield(j) {
    shieldArmed = false; cv.fx.style.cursor = '';
    if (!me || own[j] !== me) { toast(T('Щит ставится на клетку своей страны'), true); return; }
    if (!B || B.it.shield < 1) return;
    applyItem('shield', j);
  }
  // сколько раз предмет уже применён сегодня (лимит считает журнал сезона)
  const itemCap = k => !eqOn(Date.now()) && usedToday(k) >= ITEMS[k].day;
  function usedToday(k) {
    const d = today();
    if (LIVE) { const p = players.get(myPid); return p && p.itemDay === d && p.itemN ? p.itemN[k] || 0 : 0; }
    return st && st.itemDay === d && st.itemN ? st.itemN[k] || 0 : 0;
  }
  const marchLeft = () => { if (LIVE) { const p = players.get(myPid); return p ? Math.max(0, (p.march || 0) - Date.now()) : 0; } return B ? Math.max(0, (B.march || 0) - Date.now()) : 0; };
  // ---------- лавка ----------
  function buy(k) {
    if (!B || !ITEMS[k]) return;
    const d = today(); if (B.buy.d !== d) B.buy = { d, n: {} };
    if (B.coins < ITEMS[k].price) { toast(T('Не хватает жетонов'), true); return; }
    B.coins -= ITEMS[k].price; B.buy.n[k] = (B.buy.n[k] || 0) + 1; B.it[k]++; bagTouch(); toast(ITEMS[k].n + T(' — в обозе'));
  }
  function rerollQuest(n) {
    if (!B || B.qr || !B.q[n] || B.q[n].done) return;
    const have = new Set(B.q.map(q => q.k)), pool = QPOOL.filter(x => !have.has(x[0]) && !questNo(x[0])); if (!pool.length) return;
    const [k, cnt, c] = pick(pool); B.q[n] = { k, n: cnt, c, p: 0, done: 0 }; B.qr = 1; bagTouch(); toast(T('Задание заменено'));
  }
  // Задания, которые сейчас выполнить нельзя (отбивать нечего, крупнее тебя никого рядом нет), меняем сами: замена игрока не тратится
  const questNo = k => !me ? false : k === 'retake' ? homeN[me] >= start0[me] : k === 'big' ? !myDirty && myFront.length > 0 && !myFront.some(i => land(own[i]) && cellsOf[own[i]].length > cellsOf[me].length) : false;
  function swapQuests() {
    if (!B || !B.q || !me || !st || LIVE && (liveLoading || !seasonActive()) || st.season.over) return;
    let n = 0;
    B.q.forEach((q, i) => {
      if (q.done || !questNo(q.k)) return;
      const have = new Set(B.q.map(x => x.k)), pool = QPOOL.filter(x => !have.has(x[0]) && !questNo(x[0]) && x[0] !== 'pocket'); if (!pool.length) return;
      const [k, cnt, c] = pool[(seeded(today() + ':' + i + ':' + (uid || devId))() * pool.length) | 0]; B.q[i] = { k, n: cnt, c, p: Math.min(cnt - 1, Math.floor(q.p / q.n * cnt)), done: 0 }; n++;
    });
    if (n) bagTouch();
  }
  const bagAlert = () => !!B && (B.ch.c + B.ch.r + B.ch.g + (B.ch.s || 0) > 0);
  // красная точка на кнопке викторины, пока сегодняшняя разведка не сыграна
  // и сама кнопка мигает, пока в викторину сегодня не заходили
  let quizSeen = ''; try { quizSeen = localStorage.getItem('pixwar-quiz-seen') || ''; } catch (e) { /* */ }
  function quizDot() {
    const n = quiz._t.state().a.length, el = $('#bd-quiz'); if (el) el.hidden = n >= 3;
    $('#qzbtn').classList.toggle('blink', !n && quizSeen !== today());
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-qz=open]')) { closeMenus(); quizSeen = today(); try { localStorage.setItem('pixwar-quiz-seen', quizSeen); } catch (x) { /* */ } quizDot(); } });
  setInterval(quizDot, 60000);
  function renderBagBadge() { quizDot(); const el = $('#bd-bag'), n = B ? B.ch.c + B.ch.r + B.ch.g + (B.ch.s || 0) : 0, b = $('#dock [data-open=bag]'); if (el) el.hidden = !n;
    if (!b) return; b.classList.toggle('hot', n > 0); let m = b.querySelector('.mcr');
    if (n && !m) { m = document.createElement('span'); m.className = 'mcr'; m.setAttribute('aria-hidden', 'true'); b.prepend(m); m.innerHTML = crateSvg('') + '<i></i>'; }
    if (m) { m.hidden = !n; m.dataset.k = B.ch.s ? 's' : B.ch.g ? 'g' : B.ch.r ? 'r' : 'c'; m.style.setProperty('--cc', CHESTS[m.dataset.k].col); m.querySelector('i').textContent = n > 1 ? n : ''; }
  }
  // ---------- панель «Обоз» ----------
  const fmtLeft = ms => { const m = Math.ceil(ms / 6e4); return m >= 60 ? Math.floor(m / 60) + T(' ч ') + (m % 60) + T(' мин') : m + T(' мин'); };
  // отсчёт до ящика дня: новый день наступает в 00:00 UTC, время показываем местное
  const nextDayT = () => (Math.floor(Date.now() / KDAY) + 1) * KDAY;
  const cdTxt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), p = x => String(x).padStart(2, '0'); return Math.floor(s / 3600) + ':' + p(Math.floor(s % 3600 / 60)) + ':' + p(s % 60); };
  const nextCrate = () => { const t = nextDayT(); return '<div class="nextc" style="--cc:' + CHESTS.c.col + '">' + crateSvg('') + '<span><b>' + esc(T('Следующий ящик дня')) + '</b>' + esc(T('Можно забрать с ') + new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' })) + '</span><time role="timer" id="nextct">' + cdTxt(t - Date.now()) + '</time></div>'; };
  setInterval(() => { const el = document.getElementById('nextct'); if (el) el.textContent = cdTxt(nextDayT() - Date.now()); }, 1000);
  function bagView() {
    if (!B) return T('<p class="mute">Обоз загружается…</p>');
    const tabs = [['q', T('Задания')], ['i', T('Ранец')], ['s', T('Лавка')], ['h', T('Служба')], ['o', T('Ордена')]];
    let h = '<div class="wallet">' + COIN + '<b>' + fmt(B.coins) + '</b><span>' + plural(B.coins, T('жетон'), T('жетона'), T('жетонов')) + '</span></div>';
    const cs = Object.keys(CHESTS).filter(k => B.ch[k] > 0);
    if (cs.length) h += '<div class="chests">' + cs.map(k => '<button type="button" class="chestbtn" data-bag="open" data-k="' + k + '" style="--cc:' + CHESTS[k].col + '">' + crateSvg('') + '<span><b>' + esc(CHESTS[k].n) + (B.ch[k] > 1 ? ' × ' + B.ch[k] : '') + '</b>' + esc(CHESTS[k].how) + '</span><em>' + esc(T('Вскрыть')) + '</em></button>').join('') + '</div>';
    if (B.dd === today()) h += nextCrate();
    h += T('<div class="tabs seg" role="group" aria-label="Раздел обоза">') + tabs.map(([k, t]) => '<button type="button" data-bagtab="' + k + '" aria-pressed="' + (bagTab === k) + '">' + t + '</button>').join('') + '</div>';
    return h + ({ q: questView, i: kitView, s: shopView, h: serviceView, o: ordersView }[bagTab] || questView)();
  }
  function questView() {
    if (!B.q.length) return quiz.card() + T('<p class="mute">Задания появятся, когда выберешь страну.</p>');
    let h = quiz.card() + T('<div class="box"><h3>Задания дня</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Обновляются в 00:00 по UTC. Выполни все три — получишь редкий ящик.</p>');
    B.q.forEach((q, n) => {
      const pct = Math.round(q.p / q.n * 100);
      h += '<div class="quest' + (q.done ? ' done' : '') + '"><div class="qt"><span>' + (q.done ? TICK + ' ' : '') + esc(qText(q.k, q.n)) + '</span><b>' + COIN + q.c + '</b></div>' +
        T('<div class="xpbar" role="img" aria-label="Выполнено ') + q.p + T(' из ') + q.n + '"><i style="width:' + pct + '%"></i></div><div class="qs"><span class="mute">' + q.p + T(' из ') + q.n + '</span>' +
        (!q.done && !B.qr ? '<button type="button" class="linkbtn" data-bag="reroll" data-n="' + n + T('">Заменить</button>') : '') + '</div></div>';
    });
    h += '<p class="mute" style="margin:6px 0 0;font-size:12.5px">' + (B.qr ? T('Замену на сегодня уже использовал.') : T('Одно задание в день можно заменить на другое.')) + (B.qChest ? T(' Редкий ящик за сегодня получен.') : '') + '</p></div>';
    h += mrQuest() + pkBox();
    h += T('<div class="box"><h3>Жетоны</h3><div class="rw"><span>Вход в игру за день</span><span>+') + COIN_LOGIN + T(' и обычный ящик</span></div><div class="rw"><span>Задание дня</span><span>+7…13</span></div><div class="rw"><span>Каждые 15 взятых клеток</span><span>+1, до ') + CELL_COIN_CAP + T(' в день</span></div><div class="rw"><span>Последний удар по столице</span><span>+') + CAP_COIN + T('</span></div><div class="rw"><span>Орден</span><span>+7, +17, +50</span></div><div class="rw"><span>Тройка игроков сезона</span><span>+70, +40, +25 и генеральский ящик</span></div><div class="rw"><span>Твоя страна в тройке сезона</span><span>+35, +20, +10</span></div>') +
      T('<p class="mute" style="margin:6px 0 0;font-size:12.5px">Сегодня за захваты: ') + (B.cc.d === today() ? B.cc.n : 0) + T(' из ') + CELL_COIN_CAP + '.</p></div>';
    return h;
  }
  function kitView() {
    let h = T('<div class="box"><h3>Ранец</h3>');
    for (const k of ITEM_KEYS) {
      const n = B.it[k], used = usedToday(k), free = eqOn(Date.now());
      const off = !n || !!itemBusy || itemCap(k) || !me || (LIVE && !canWrite);
      h += '<div class="item">' + ICON[k] + '<div><b>' + esc(ITEMS[k].n) + (n ? ' × ' + n : '') + '</b><span>' + esc(ITEMS[k].d) + T('</span><span class="mute">Сегодня применено: ') + used + (free ? '' : T(' из ') + ITEMS[k].day) + '</span></div><div class="ibtns"><button type="button" class="btn" data-bag="use" data-k="' + k + '"' + (off ? ' disabled' : '') + '>'+T('Применить')+'</button></div></div>';
    }
    const ml = marchLeft(); if (ml > 0) h += T('<p style="margin:8px 0 0"><b>Марш-бросок</b> действует ещё ') + fmtLeft(ml) + '.</p>';
    return h + T('<p class="mute" style="margin:8px 0 0;font-size:12.5px">Предметы попадают в ранец из ящиков, лавки и доната. Применять их можно без дневного лимита.</p></div><button type="button" class="btn" data-open="sup">Все цены — во вкладке «Донат»</button>');
  }
  function shopView() {
    let h = T('<div class="box"><h3>Лавка</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Покупай за жетоны сколько угодно раз в день.</p>');
    for (const k of ITEM_KEYS) h += '<div class="item">' + ICON[k] + '<div><b>' + esc(ITEMS[k].n) + '</b><span>' + esc(ITEMS[k].d) + '</span><span class="mute">' + esc(T('В ранце: ')) + (B.it[k] || 0) + '</span></div><button type="button" class="btn" data-bag="buy" data-k="' + k + '"' + (B.coins < ITEMS[k].price ? ' disabled' : '') + '>' + COIN + ITEMS[k].price + '</button></div>';
    return h+'</div>'+store.link();
  }
  // послужной список: столбики по дням за 30 дней, рекорды и итоги
  function serviceView() {
    const days = []; for (let k = 29; k >= 0; k--) { const d = dayUTC(Date.now() - k * KDAY); days.push([d, (B.h[d] || [0])[0]]); }
    const mx = Math.max(10, ...days.map(x => x[1])), W2 = 300, H2 = 96, bw = W2 / 30;
    const bars = days.map(([d, v], k) => { const hh = v ? Math.max(3, v / mx * (H2 - 14)) : 0, x = k * bw + 1, dd = +d.slice(8), mm = +d.slice(5, 7);
      return '<g class="bar' + (k === 29 ? ' now' : '') + '" tabindex="0"><title>' + dd + '.' + String(mm).padStart(2, '0') + ': ' + fmt(v) + ' ' + plural(v, T('клетка'), T('клетки'), T('клеток')) + '</title><rect class="hit" x="' + (k * bw) + '" y="0" width="' + bw + '" height="' + H2 + '"/>' + (hh ? '<path d="M' + x.toFixed(1) + ' ' + H2 + 'V' + (H2 - hh + 2).toFixed(1) + 'q0 -2 2 -2h' + (bw - 6).toFixed(1) + 'q2 0 2 2V' + H2 + 'z"/>' : '') + '</g>'; }).join('');
    const sum = days.reduce((a, x) => a + x[1], 0), active = days.filter(x => x[1]).length;
    let h = T('<div class="box"><h3>Послужной список</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Клетки, взятые тобой за последние 30 дней. Наведи или нажми на столбик — увидишь день.</p>') +
      '<svg class="chart30" viewBox="0 0 ' + W2 + ' ' + (H2 + 14) + T('" role="img" aria-label="Клетки по дням за 30 дней, всего ') + sum + '"><path class="base" d="M0 ' + H2 + 'H' + W2 + '"/>' + bars +
      '<text x="0" y="' + (H2 + 12) + '">' + +days[0][0].slice(8) + '.' + days[0][0].slice(5, 7) + '</text><text x="' + W2 + '" y="' + (H2 + 12) + T('" text-anchor="end">сегодня</text><text x="0" y="9">') + fmt(mx) + '</text></svg>' +
      T('<div class="rw"><span>За 30 дней</span><b>') + fmt(sum) + T(' · дней в бою: ') + active + '</b></div></div>';
    const t = B.tot;
    h += T('<div class="box"><h3>Рекорды и итоги</h3>') + [[T('Лучший день'), fmt(t.best) + ' ' + plural(t.best, T('клетка'), T('клетки'), T('клеток'))], [T('Самая длинная серия'), t.sm + ' ' + plural(t.sm, T('день'), T('дня'), T('дней'))], [T('Клеток взято всего'), fmt(t.p)], [T('Из них своих отбито'), fmt(t.r)], [T('Ударов по крепким клеткам'), fmt(t.hits)], [T('Столиц взято'), t.cap], [T('Бомб взорвано'), t.b], [T('Заданий выполнено'), t.q], [T('Ящиков вскрыто'), t.ch], [T('Сезонов сыграно'), (B.szl || []).length]].map(([a, b]) => '<div class="rw"><span>' + a + '</span><b>' + b + '</b></div>').join('') + '</div>';
    if (LIVE) h += rankBox();
    return h;
  }
  function medal(lv) {
    const col = lv ? ORD_COL[lv - 1] : '#B9BDB6';
    return '<svg class="medal" viewBox="0 0 40 48" aria-hidden="true"><path d="M12 2h7l4 12h-7zM28 2h-7l-4 12h7z" fill="' + (lv ? '#B8322A' : '#C9CCC4') + '"/><circle cx="20" cy="30" r="14" fill="' + col + '"/><circle cx="20" cy="30" r="10.5" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/><path d="M20 22.5l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.4 5-.6z" fill="rgba(255,255,255,' + (lv ? '.92' : '.6') + ')"/></svg>';
  }
  function ordersView() {
    let h = alBox() + T('<div class="box"><h3>Ордена</h3><p class="mute" style="margin:0 0 6px;font-size:13px">У каждого ордена три степени: бронза, серебро, золото. За степень — 7, 17 и 50 жетонов.</p><div class="orders">');
    for (const [k, nm, what, f, th] of ORDERS) {
      const v = f(B) || 0, lv = B.ord[k] || 0, next = th[lv];
      h += '<div class="order">' + medal(lv) + '<div><b>' + esc(nm) + '</b><span>' + (lv ? ORD_LV[lv - 1] : T('ещё нет')) + '</span><span class="mute">' + (next ? fmt(Math.min(v, next)) + T(' из ') + fmt(next) + ' · ' + what : T('высшая степень · ') + fmt(v) + ' ' + what) + '</span></div></div>';
    }
    h += '</div></div>';
    // ордена сезонов: «Участник сезона N» и ордена номинаций
    const so = Array.isArray(B.sord) ? B.sord.filter(x => Array.isArray(x) && x[0] >= 1).slice().sort((x, y) => y[0] - x[0]) : [];
    if (so.length) h += T('<div class="box"><h3>Ордена сезонов</h3><div class="sords">') + so.map(([n, k]) => '<span class="sord">' + ordMedal(k, n) + '<b>' + esc(ordName(k, n)) + '</b></span>').join('') + '</div></div>';
    return h;
  }
  // ---------- «Донесение»: первый вход за день ----------
  const reportDue = () => !!B && bagReady && !!me && B.rd !== today() && !lapse && !onb;
  const dmyLong = d => { const [y, m, dd] = d.split('-'); return +dd + ' ' + [T('января'), T('февраля'), T('марта'), T('апреля'), T('мая'), T('июня'), T('июля'), T('августа'), T('сентября'), T('октября'), T('ноября'), T('декабря')][+m - 1]; };
  function reportHtml() {
    const yd = dayUTC(Date.now() - KDAY), y = B.h[yd], sd = st && st.streak ? st.streak.days || 0 : 0;
    let h = T('<div class="awh"><b>Донесение</b><span class="mute">· ') + dmyLong(today()) + T('</span><button type="button" data-x="awayx" aria-label="Закрыть донесение">×</button></div>');
    h += y && (y[0] || y[2]) ? T('<p><b>Вчера</b>: взято ') + fmt(y[0]) + ' ' + plural(y[0], T('клетка'), T('клетки'), T('клеток')) + (y[1] ? T(', из них своих ') + fmt(y[1]) : '') + T(', ударов по крепким ') + fmt(y[2]) + (y[3] ? T(', столиц ') + y[3] : '') + '.</p>' : T('<p>Вчера ты не воевал.</p>');
    if (me && cellsOf[me]) { const n = cellsOf[me].length, place = 1 + C.reduce((a, c, k) => a + (k && cellsOf[k] && cellsOf[k].length > n ? 1 : 0), 0); h += '<p>' + flagImg(me, 11) + esc(C[me].n) + ': ' + fmt(n) + ' ' + plural(n, T('клетка'), T('клетки'), T('клеток')) + ' · ' + ord(place) + T(' место.</p>'); }
    if (LIVE) { const x = myXp(), r = rankOf(x), next = r < 5 ? RANK[r + 1] : 0, pct = next ? Math.min(100, Math.round((x - RANK[r]) / (next - RANK[r]) * 100)) : 100;
      h += T('<p style="margin-bottom:2px">Звание: ') + (r ? RANKS[r].n : T('новобранец')) + (next ? T(' · до «') + RANKS[r + 1].n + T('» ещё ') + fmt(next - x) + T(' опыта') : T(' · высшее')) + T('</p><div class="xpbar" role="img" aria-label="Прогресс звания ') + pct + '%"><i style="width:' + pct + '%"></i></div>'; }
    const nx = [[2, T('+5 к запасу энергии')], [3, T('энергия копится в 1,5 раза быстрее')], [5, T('+1 бомба каждый день')], [7, T('ещё +5 к запасу энергии и генеральский ящик')]].find(([n]) => n > sd);
    h += T('<p>Серия: ') + sd + ' ' + plural(sd, T('день'), T('дня'), T('дней')) + T(' подряд') + (nx ? T(' · через ') + (nx[0] - sd) + ' ' + plural(nx[0] - sd, T('день'), T('дня'), T('дней')) + ': ' + nx[1] : '') + '.</p>';
    h += T('<p style="margin-top:6px"><b>Задания дня</b></p><ul class="rq">') + B.q.map(q => '<li' + (q.done ? ' class="done"' : '') + '>' + esc(qText(q.k, q.n)) + ' <span class="mute">+' + q.c + '</span></li>').join('') + '</ul>';
    h += '<p class="mute" style="margin:4px 0 0">+' + COIN_LOGIN + ' ' + plural(COIN_LOGIN, T('жетон'), T('жетона'), T('жетонов')) + T(' за вход · всего ') + fmt(B.coins) + '</p>';
    if (B.ch.c > 0) h += T('<button type="button" class="btn gold" data-bag="open" data-k="c">Вскрыть ящик дня</button>');
    return h;
  }
  function showReport(awayInner) {
    if (!reportDue() || crBusy()) return false;
    B.rd = today(); bagTouch();
    if (B.ch.c > 0) { crateArrive('c', () => reportOpen(awayInner)); return true; }
    reportOpen(awayInner); return true;
  }
  function reportOpen(awayInner) {
    if (!B || lapse) return;
    const el = $('#away');
    el.innerHTML = reportHtml() + (awayInner ? '<hr class="awsep">' + awayInner : T('<button type="button" class="btn" data-x="awaygo">Показать мою страну</button>'));
    el.hidden = false; clearTimeout(awayT); awayT = setTimeout(() => { el.hidden = true; }, 90000);
  }
  // каждые 2 с: новый день, донесение, отправка обоза в базу
  function bagTick() {
    if (!B || !bagReady) return;
    bagDay(); swapQuests(); dcTick(); giftCount();
    if (reportDue() && (!LIVE || !liveLoading) && $('#away').hidden && $('#start').hidden && $('#over').hidden && !crBusy()) setTimeout(() => { if (reportDue() && $('#away').hidden && !crBusy()) showReport(''); }, 1500);
    if (shields.size) { for (const [i, s] of shields) if (s[1] <= seasonT() && !LIVE) shields.delete(i); vecDirty = true; req(); }
    bagFlush(); mrSave();
  }
  // щиты на карте: двойная светлая рамка внутри клеток
  function closeChest() { if (CR) for (const t of CR.timers) clearTimeout(t); CR = null; arrEnd(); const then = crThen; crThen = null; if (then) setTimeout(then, 250); const ov = $('#chestov'); ov.hidden = true; ov.classList.remove('open'); ov.innerHTML = ''; if (panel === 'bag') renderPanel(); }
  function bagAct(b) {
    const k = b.dataset.k;
    switch (b.dataset.bag) {
      case 'open': openChest(k); break;
      case 'snd': crSound(); break;
      case 'chskip': crSummary(); break;
      case 'chclose': closeChest(); break;
      case 'arropen': arrOpen(); break;
      case 'arrlater': arrLater(); break;
      case 'use': useItem(k); break;
      case 'buy': buy(k); break;
      case 'reroll': rerollQuest(+b.dataset.n); break;
      case 'test': if (B && (amOwner || !LIVE)) { B.coins += 500; B.ch.c++; B.ch.r++; B.ch.g++; bagTouch(); toast(T('+500 жетонов и по ящику — для проверки')); } break;
    }
  }
  function drawShields(g, kk, cp) {
    if (!shields.size || cp < 4) return;
    const Tv = seasonT(); g.lineWidth = Math.max(1.2 / kk, S * 0.09);
    for (const [i, s] of shields) {
      if (s[1] <= Tv || s[0] !== own[i] || !inView(i)) continue;
      const [x, y] = xyOf(i), a = S * 0.14;
      g.strokeStyle = 'rgba(246,247,243,.95)'; g.strokeRect(x + a, y + a, S - 2 * a, S - 2 * a);
      g.strokeStyle = 'rgba(29,34,36,.55)'; g.strokeRect(x + a * 2, y + a * 2, S - 4 * a, S - 4 * a);
    }
  }
  // отрезанные участки своей страны (чужие не показываем): красная штриховка мигает, пунктир по краю и обратный отсчёт до стирания
  function drawCuts(g, kk, cp) {
    if (!cuts.size || lapse || !me) return;
    const Tv = seasonT(), now = performance.now(), pulse = (Math.sin(now / 260) + 1) / 2; let any = false;
    for (const z of cuts.values()) {
      if (z.c !== me) continue;
      const left = z.dl - Tv; if (left <= 0) continue;
      const cells = z.cells.filter(i => own[i] === z.c); if (!cells.length) continue;
      const set = new Set(cells); let ax = 0, ay = 0, vis = false;
      for (const i of cells) { const [x, y] = xyOf(i); ax += x; ay += y; if (inView(i)) vis = true; }
      if (!vis) continue; any = true;
      const cx = ax / cells.length + S / 2, cy = ay / cells.length + S / 2;
      g.save();
      if (cp >= 3) {
        g.fillStyle = 'rgba(184,50,42,' + (0.16 + 0.26 * pulse).toFixed(3) + ')';
        for (const i of cells) { const [x, y] = xyOf(i); g.fillRect(x, y, S, S); }
        if (cp >= 7) {
          g.beginPath(); g.lineWidth = Math.max(1 / kk, S * 0.08); g.strokeStyle = 'rgba(184,50,42,' + (0.45 + 0.4 * pulse).toFixed(3) + ')';
          for (const i of cells) { const [x, y] = xyOf(i); g.moveTo(x, y + S * 0.5); g.lineTo(x + S * 0.5, y); g.moveTo(x, y + S); g.lineTo(x + S, y); g.moveTo(x + S * 0.5, y + S); g.lineTo(x + S, y + S * 0.5); }
          g.stroke();
        }
        // пунктир по краю участка
        g.beginPath();
        for (const i of cells) {
          const [x, y] = xyOf(i), c = i % COLS;
          if (!set.has(c > 0 ? i - 1 : i + COLS - 1)) { g.moveTo(x, y); g.lineTo(x, y + S); }
          if (!set.has(c < COLS - 1 ? i + 1 : i - COLS + 1)) { g.moveTo(x + S, y); g.lineTo(x + S, y + S); }
          if (!set.has(i - COLS)) { g.moveTo(x, y); g.lineTo(x + S, y); }
          if (!set.has(i + COLS)) { g.moveTo(x, y + S); g.lineTo(x + S, y + S); }
        }
        g.setLineDash([4 / kk, 3 / kk]); g.lineDashOffset = -now / 60 / kk; g.lineWidth = 2 / kk; g.strokeStyle = '#B8322A'; g.stroke(); g.setLineDash([]);
      } else {
        g.beginPath(); g.arc(cx, cy, (10 + 4 * pulse) / kk, 0, 6.29); g.lineWidth = 2 / kk; g.strokeStyle = '#B8322A'; g.stroke();
      }
      // отсчёт — подпись в экранных пикселях над центром участка
      {
        const sec = Math.ceil(left / 1000), txt = '✂ ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const px = sx(cx), py = sy(cy) - Math.max(16, S * k() * 1.2);
        g.font = '700 12px "Golos Text", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const w = g.measureText(txt).width + 14;
        g.fillStyle = 'rgba(246,244,236,.96)'; g.strokeStyle = '#B8322A'; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(px - w / 2, py - 10, w, 20, 10); g.fill(); g.stroke();
        g.fillStyle = '#B8322A'; g.fillText(txt, px, py + 0.5);
      }
      g.restore();
    }
    if (any) req();
  }
  // ---------- набеги, события рядом и минута бесконечного заряда: что видит игрок ----------
  // Правила считает dirStep (одинаково у всех), здесь только показ, кнопки выбора и награды в обоз.
  const rdTime = ms => { const x = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
  const rushP = () => LIVE && me && !lapse && dirOn() ? players.get(myPid) : null;
  // купленный безлимит и бесплатная минута показываются одинаково; infOn — идёт купленный, infBase — счёт клеток до него
  let infOn = false, infBase = 0;
  const infLeft = () => { const p = rushP(); return p ? Math.max(0, paidInf(p, Date.now()) - Date.now()) : 0; };
  const rushLeft = () => { const p = rushP(); return p ? Math.max(0, (p.rush || 0) - Date.now(), infLeft()) : 0; };
  let rushOn = false, rushPopT = 0, rushHint = 0, rushCnt = 0, rushGod = false;
  // сколько клеток взято за эту минуту
  const rushTaken = () => { const p = rushP(); return p && infOn ? Math.max(0, p.stats.painted - infBase) : p && p.rushP != null ? Math.max(0, p.stats.painted - p.rushP) : 0; };
  const cellsN = n => n + ' ' + plural(n, T('клетка'), T('клетки'), T('клеток'));
  // искры от каждого своего удара, пока идёт бесконечный заряд; у взятой клетки всплывает счёт
  let golds = [];
  function rushHit(res, j) {
    if (!rushLeft()) return; rushCnt = rushTaken();
    const at = res.taken.length ? res.taken : [j]; at.slice(0, 9).forEach((i, k) => golds.push({ i, t: performance.now() + k * 40, big: !!res.taken.length, n: res.taken.length && !k ? rushCnt : 0, s: (i * 7919 + rushCnt * 31) % 997 }));
    if (golds.length > 40) golds = golds.slice(-40); req();
  }
  function drawSparks(g) {
    if (!golds.length) return; const now = performance.now(), D = 900; golds = golds.filter(q => now - q.t < D);
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const q of golds) {
      const a = (now - q.t) / D; if (a < 0) continue; const [x, y] = xyOf(q.i), px = sx(x + S / 2), py = sy(y + S / 2); if (px < -60 || py < -60 || px > CW + 60 || py > CH + 60) continue;
      if (!calmMotion) for (let k = 0, n = q.big ? 14 : 7; k < n; k++) {
        const r = Math.sin(q.s + k * 12.9898) * 43758.5453, f = r - Math.floor(r), an = (k + f) / n * 6.283, v = (q.big ? 46 : 28) * (0.55 + f * 0.7), e = 1 - (1 - a) * (1 - a), z = (q.big ? 5.5 : 4) * (1 - a * 0.7);
        g.globalAlpha = Math.max(0, 1 - a * a); g.fillStyle = ['#F2B632', '#FFE9A8', '#E8781E', '#FFFFFF'][k & 3];
        const X = px + Math.cos(an) * v * e, Y = py + Math.sin(an) * v * e + 26 * a * a; g.fillRect(Math.round(X - z / 2), Math.round(Y - z / 2), z, z); g.globalAlpha *= 0.6; g.strokeStyle = '#7A4E00'; g.lineWidth = 0.8; g.strokeRect(Math.round(X - z / 2), Math.round(Y - z / 2), z, z);
      }
      if (q.n) { g.globalAlpha = Math.min(1, (1 - a) * 2.2); g.font = '800 ' + Math.round(20 + 8 * Math.sin(Math.min(1, a * 5) * 1.57)) + 'px "Golos Text", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#FFF7DE'; g.fillStyle = '#7A4E00'; const Y = py - 20 - 30 * (calmMotion ? 0.4 : a); g.strokeText(q.n, px, Y); g.fillText(q.n, px, Y); }
    }
    g.restore(); if (golds.length) req();
  }
  // минута кончилась: сколько взял и личный рекорд
  function rushEnd(n) {
    const next = () => toast(T('Следующий безлимит будет через 15 минут игры'), false, 5000);
    if (!n || !B || !bagReady) { toast(T('Безлимит закончился. Следующий будет через 15 минут игры'), false, 5000); return; }
    if (rushGod) { stamp(cellsN(n), T('взял за безлимит')); return; }
    const best = B.rb || 0, rec = n > best; if (rec) { B.rb = n; bagTouch(); }
    stamp(cellsN(n) + T(' за минуту'), !best ? T('первый рекорд, побей его!') : rec ? T('новый рекорд! Прежний — ') + best : T('твой рекорд — ') + best); if (rec) jingle('city-won'); setTimeout(next, 3200);
  }
  function renderRush() {
    const p = rushP(), left = rushLeft(), on = left > 0, pop = $('#rushpop'), fx = $('#rushfx');
    if (!fx) return;
    const buy = !infOn && infLeft() > 0; if (buy) { infOn = true; infBase = p.stats.painted; }
    if (on !== rushOn || buy) {
      rushOn = on; fx.hidden = !on; stage.classList.toggle('rush', on); clearTimeout(rushPopT);
      if (on) {
        const min = Math.max(1, p.rushN || 1) * RUSH_EVERY / 6e4;
        pop.innerHTML = '<span class="ri" aria-hidden="true">∞</span><div><b>' + esc(T('Безлимит')) + '</b><p>' + esc(infOn ? T('Безлимит включён. Энергия не тратится: крась без остановки!') : p.rushG ? T('Создатель игры включил его для тебя. Энергия не тратится: крась без остановки!') : T('Ты в игре уже ') + min + T(' минут — это награда. Целую минуту энергия не тратится: крась без остановки!')) + '</p></div><i class="rt">' + rdTime(left) + '</i>';
        pop.className = ''; pop.hidden = false; jingle('city-won');
        rushPopT = setTimeout(() => { pop.className = 'off'; rushPopT = setTimeout(() => { pop.hidden = true; }, 450); }, 8000);
        rushCnt = rushTaken(); rushGod = !!p.rushG;
      } else { pop.hidden = true; const was = infOn; infOn = false; if (p && was) stamp(cellsN(rushCnt), T('взял за безлимит')); else if (p) rushEnd(rushCnt); }
      renderEnergy();
    }
    if (on) { rushCnt = rushTaken(); if (!pop.hidden) pop.querySelector('.rt').textContent = rdTime(left); return; }
    // за минуту до награды подсказываем, чтобы человек не ушёл
    if (p && p.ses && Date.now() - p.ses[1] < SES_GAP && seasonActive()) {
      const next = p.ses[0] + ((p.rushN || 0) + 1) * RUSH_EVERY, d = next - Date.now();
      if (d > 0 && d <= 60000 && rushHint !== next && !crBusy()) { rushHint = next; toast(T('Ещё минута игры, и на целую минуту включится безлимит: энергия не будет тратиться'), false, 6000); }
    }
  }
  $('#rushpop').onclick = () => { clearTimeout(rushPopT); $('#rushpop').hidden = true; };

  const RD_COIN = 3, RD_COIN_DAY = 30, RD_BOX_DAY = 3;
  // значки событий: rdHov — под мышкой, rdTap — раскрыт пальцем, rdNew — только появился, rdFold — свёрнутые набеги
  let rdKeyI = '', rdHov = '', rdHovT = 0, rdTap = '', rdTapT = 0, rdNew = '', rdNewT = 0, rdShown = '', rdWarm = false, rdPtr = '';
  const rdFold = new Set(), rdMet = new Set(), rdSvg = r => r.k === 'god' || r.gd ? GOD_IC[r.ic.slice(2)] : RD_IC[r.ic];
  let rdKey = '', rdBusy = false, rdHello = 0, rdSnd = '';
  const rdLive = () => !!(LIVE && me && !lapse && season && !liveLoading && dirOn() && seasonActive());
  const rdMe = () => uid || devId;
  // какой фронт показать: свой, если на нём что-то идёт; иначе — где союзникам нужна помощь
  function rdFront() {
    if (!rdLive()) return null;
    const L = dFronts(me); if (!L.length) return null;
    const p = players.get(myPid), own1 = p && p.fr && L.find(s => s.key === p.fr) || null;
    if (own1 && (dHot(own1) || own1.ev)) return own1;
    const hot = L.filter(s => s !== own1 && s.hit >= 0 && dHot(s)).sort((a, b) => (b.ph === 'raid') - (a.ph === 'raid') || b.from - a.from)[0];
    return hot || own1 || L[0];
  }
  // вход в игру: соседи просыпаются. Одна запись на заход, и только когда человек коснулся экрана, а в стране ещё никто не воюет
  function raidHello() {
    if (!rdLive() || !canWrite || sealed || document.hidden || !players.get(myPid)) return;
    if (Date.now() - invHot > 60000 || Date.now() - rdHello < 600000 || dFronts(me).length) return;
    rdHello = Date.now(); submit('dir', { c: me, k: 0 });
  }
  const rdFoe = s => s.z.map(z => C[z.foe].n).join(' + ');
  const rdWeak = (s, t) => s.ph === 'calm' && s.z.length && t < s.re + D_OPEN && s.z.some(z => { for (const w of dirHP.values()) if (w[1] === 1 && w[2] === z.foe && w[0] > t) return true; return false; });
  const RD_IC = {
    raid: '<svg viewBox="0 0 24 24"><path d="M5 3l11 11M4 15l5 5M3 21l3.500-3.500M19 3L8 14M20 15l-5 5M21 21l-3.500-3.500"/></svg>',
    mut: '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 5c4-3 7 3 12 0v8c-5 3-8-3-12 0"/></svg>',
    car: '<svg viewBox="0 0 24 24"><path d="M3 8h18v11H3zM3 8l3-4h12l3 4M12 8v11M8.500 13h7"/></svg>',
    ally: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM12 8v7M8.500 11.500h7"/></svg>',
    merc: '<svg viewBox="0 0 24 24"><path d="M4 18l5-6-5-6M11 18l5-6-5-6M18 18l3-6-3-6"/></svg>',
    cap: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V10h14v11M4 10l8-7 8 7M9 21v-6M15 21v-6"/></svg>',
    rev: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 1 2.500 5.800M4 12V6M4 12h6"/></svg>',
    mar: '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 5h11l-2 3.500 2 3.500H6M3 21h6M13 18h.01M17 16h.01M20 19h.01"/></svg>',
    pk: '<svg viewBox="0 0 24 24"><path d="M5 7l9-3 5 13-9 3zM3 10v10h6"/></svg>'
  };
  function rdRows(s, t) {
    const out = [], n = s.tk.filter(i => own[i] !== me).length, fl = s.z.map(z => flagImg(z.foe, 18)).join(''), p = players.get(myPid), ally = dHot(s) && !(p && p.fr === s.key), m = dN(s, t);
    const us = m > 1 ? T(' · наших в бою: ') + m : '', cells = k => k + ' ' + plural(k, T('клетка'), T('клетки'), T('клеток')), help = ally ? T('Союзникам нужна помощь') : '';
    if (s.ph === 'warn') {
      const z = s.z.flatMap(q => q.cells), sh = z.filter(i => { const q = shields.get(i); return q && q[0] === me && q[1] > t; }).length, g = s.need ? Math.min(dGot(s), s.need) : 0;
      out.push({ k: 'warn', ic: 'raid', fl, b: help || (s.rv ? T('Готовится месть') : s.z.length > 1 ? T('Готовится набег с двух сторон') : T('Готовится набег')), p: rdFoe(s) + (s.rv ? T(' · хочет вернуть отнятое') : '') + us + (s.need ? T(' · место сбора ') + g + '/' + s.need + T(' — возьми его, и набега не будет') : ''), at: s.at, i: s.z[0].cells[0], st: s.need ? s.st.find(i => own[i] !== me) ?? s.st[0] : -1, ask: 1, fort: s.fort[rdMe()] ? 2 : sh >= z.length ? 3 : 1, sh, zn: z.length });
    }
    else if (s.ph === 'raid') out.push({ k: 'raid', ic: 'raid', fl, b: help || (s.rv ? T('Месть!') : T('Набег!')), p: rdFoe(s) + ' · ' + (n ? '−' + cells(n) + T(', отбивай!') : T('держи границу')) + us, at: s.at, i: s.tk.find(i => own[i] !== me) ?? s.z[0].cells[0] });
    else if (s.ph === 'open') out.push({ k: 'open', ic: 'raid', fl, b: help || T('Набег выдохся'), p: n ? T('Верни свои клетки: ') + n + T('. Их граница вдвое слабее') : T('Их граница вдвое слабее — бей в ответ'), at: s.at, i: (s.tk.find(i => own[i] !== me) ?? s.z[0].cells[0]) });
    else if (!s.ev && rdWeak(s, t)) out.push({ k: 'open', ic: 'raid', fl, b: T('Контратака'), p: rdFoe(s) + T(' · граница вдвое слабее'), at: s.re + D_OPEN, i: s.z[0].cells[0] });
    if (ally) return out;
    const e = s.ev;
    if (e && e.k === 'cap') {
      const z = capOf[e.foe], city = own[z.core] === me, next = e.path.find(i => own[i] !== me) ?? (e.got >= e.need ? z.core : e.cells.find(i => own[i] !== me && z.zone.includes(i))) ?? z.core;
      out.push({ k: 'ev', pin: 1, ic: 'cap', fl: flagImg(e.foe, 18), b: T('Операция: ') + z.n, p: T('возьми столицу, пока она слаба · зона ') + Math.min(e.got, e.need) + '/' + e.need + (city ? T(' · город взят') : T(' и сам город')), at: e.until, i: next });
    } else if (e) out.push(e.k === 'mut' ? { k: 'ev', ic: 'mut', fl: flagImg(e.foe, 18), b: T('Бунт у соседа'), p: C[e.foe].n + T(' · клетки берутся с одного удара · ') + e.got + T(' из ') + e.need, at: e.until, i: e.cells.find(i => own[i] !== me) ?? e.cells[0] }
      : e.k === 'car' ? { k: 'ev', ic: 'car', fl: flagImg(e.foe, 18), b: T('Караван'), p: C[e.foe].n + T(' · захвати клетки с грузом · ') + e.got + T(' из ') + e.need, at: e.until, i: e.cells.find(i => own[i] !== me) ?? e.cells[0] }
      : e.k === 'ally' ? { k: 'ev', ic: 'ally', fl: flagImg(e.a, 18), b: T('Просят помощи'), p: C[e.a].n + T(' · отбей клетки у врага: ') + C[e.foe].n + ' · ' + Math.min(e.got, e.need) + T(' из ') + e.need, at: e.until, i: e.cells[0] }
      : { k: 'ev', ic: 'merc', fl: '', b: T('Подмога пришла'), p: T('Наёмники сами берут клетки рядом с твоими ударами · +') + e.got, at: e.until, i: s.j });
    return out;
  }
  // реванш: первые 10 минут после долгого отсутствия опыт вдвойне
  function revRow(t) {
    const p = players.get(myPid), left = p && p.rev ? p.rev - season.start - t : 0; if (!(left > 0)) return [];
    return [{ k: 'ev', id: 'rev', ph: 'on', ic: 'rev', fl: '', b: T('Реванш'), p: p.rvx >= REV_DAY ? T('дневной запас двойного опыта выбран') : T('двойной опыт за каждый удар') + (p.rvx > 0 && p.rvd === today() ? T(' · уже +') + p.rvx : ''), at: p.rev - season.start, i: -1 }];
  }
  function renderRaid() {
    const el = $('#raid'); if (!el) return;
    raidHello(); raidPay();
    const s = rdFront(), t = LIVE && season ? timeNow() : 0, rows = crBusy() ? [] : (s ? rdRows(s, t).map(r => Object.assign(r, { id: r.k === 'ev' ? 'e' + s.key + '.' + s.ev.id : 'r' + s.key + '.' + s.id, ph: r.k, own: r.k === 'warn' || r.k === 'raid' })) : []).concat(evRow(t), revRow(t), dropRow(), rebRows(t), godRows(t, s), funRows());
    const now = performance.now(), ids = new Set(rows.map(r => r.id)), onb = !$('#onb').hidden;
    if (rdHov && !ids.has(rdHov)) rdHov = ''; if (rdTap && (now > rdTapT || !ids.has(rdTap))) rdTap = '';
    // набег на свою страну раскрыт, пока игрок сам его не свернёт; прочее — первые пять секунд
    const pin = rows.find(r => (r.own || r.pin) && !rdFold.has(r.id));
    for (const r of rows) { const k = r.id + r.ph; if (r.now || rdMet.has(k)) continue; rdMet.add(k); if (!r.own && !r.pin && rdWarm && !document.hidden) { rdNew = r.id; rdNewT = now + 5000; } }
    rdWarm = LIVE && !!season && !liveLoading;
    if (rdNew && (now > rdNewT || !ids.has(rdNew))) rdNew = '';
    if (pin || onb) rdNew = '';
    const show = rdHov || rdTap || rdNew, open = rows.filter(r => r === pin || r.id === show), ic = rows.filter(r => r !== pin);
    const kI = ic.map(r => [r.id, r.k, r.b, r.i, r.id === show].join('|')).join('~'), kC = open.map(r => [r.id, r.k, r.b, r.p, r.fort || 0, r.sh || 0, r.i, r.st, r === pin].join('|')).join('~') + (rdBusy ? '#' : '');
    rdShown = show;
    if (kI !== rdKeyI || kC !== rdKey) {
      if (!el.firstChild) el.innerHTML = '<div class="rcs"></div><div class="ris"></div>';
      const foc = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.rk : '';
      if (kC !== rdKey) el.firstChild.innerHTML = open.map(r => '<div class="rr ' + r.k + (r.own ? ' own' : '') + '" data-rk="' + r.id + '"><button type="button" class="rg" data-rd="go" data-i="' + r.i + '"' + (r.i >= 0 ? ' title="' + esc(T('Показать на карте')) + '"' : '') + '><span class="ric" aria-hidden="true">' + rdSvg(r) + '</span><span class="rx"><b>' + esc(r.b) + '</b><span>' + r.fl + esc(r.p) + '</span></span><i class="rt" data-t="' + r.id + '"></i></button>' +
        (r === pin ? '<button type="button" class="rfold" data-rd="fold" data-f="' + r.id + '" aria-label="' + esc(T('Свернуть')) + '" title="' + esc(T('Свернуть')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' : '') +
        (r.ask ? '<div class="rb"><button type="button" data-rd="fort" data-i="' + r.i + '"' + (rdBusy || r.fort > 1 ? ' disabled' : '') + '>' + esc(r.fort > 1 ? T('Укреплено') : T('Укрепить')) + ' <em>' + r.sh + '/' + r.zn + '</em></button>' + (r.st >= 0 ? '<button type="button" data-rd="go" data-i="' + r.st + '">' + esc(T('К месту сбора')) + '</button>' : '') + '</div>' : '') + (r.act ? '<div class="rb"><button type="button" data-rd="act" data-a="' + r.act + '">' + esc(r.al) + '</button></div>' : '') + '</div>').join('');
      if (kI !== rdKeyI) el.lastChild.innerHTML = ic.map(r => '<button type="button" class="rk ' + r.k + (r.own ? ' own' : '') + (r.id === show ? ' on' : '') + '" data-rd="ic" data-rk="' + r.id + '" data-i="' + r.i + '"' + (r.now ? ' data-now="' + r.now + '"' : '') + ' aria-label="' + esc(r.b + '. ' + r.p) + '"><span class="ric" aria-hidden="true">' + rdSvg(r) + '</span><i class="rt" data-t="' + r.id + '" aria-hidden="true"></i></button>').join('');
      rdKeyI = kI; rdKey = kC; el.hidden = !rows.length;
      if (foc && !el.contains(document.activeElement)) { const b = el.querySelector('.rk[data-rk="' + foc + '"]'); if (b) b.focus({ preventScroll: true }); }
      stage.classList.toggle('hasraid', !!rows.length); rdPlace();
    }
    for (const r of rows) { const v = r.tx || rdTime(r.at - t), hot = !r.tx && r.at - t < 10000; for (const i of el.querySelectorAll('.rt[data-t="' + r.id + '"]')) if (i.textContent !== v) i.textContent = v; const b = el.querySelector('.rk[data-rk="' + r.id + '"]'); if (b && b.classList.contains('soon') !== hot) b.classList.toggle('soon', hot); }
    // звук и первая подсказка — на начало угрозы, набега и события
    const k = s ? s.ph + s.key + '.' + s.id + (s.ev ? 'e' + s.ev.id : '') : '';
    if (k !== rdSnd) {
      const was = rdSnd; rdSnd = k;
      if (s && was && !document.hidden) {
        if (s.ev && s.ev.k === 'cap' && !was.includes('e' + s.ev.id)) { stamp(T('Операция: ') + capOf[s.ev.foe].n, T('столица ослабла на 5 минут')); jingle('storm'); hintOnce('capop', T('Синим отмечены дорога и столица: клетки берутся с одного удара, сам город с нескольких. Возьмёшь город и больше половины зоны — получишь ящик и +40 опыта, а энергия будет копиться быстрее.'), 9000); }
        else if (s.ph === 'warn' && !was.startsWith('warn')) { jingle('war-0'); hintOnce('raid', T('Боты-соседи иногда нападают. Отбитый набег даёт опыт и жетоны, города и столицу они не трогают.'), 7000); }
        else if (s.ph === 'raid' && !was.startsWith('raid')) { if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) { /* */ } }
      }
    }
  }
  function rdPlace() { const el = $('#raid'); stage.style.setProperty('--rh', (el && !el.hidden ? el.offsetHeight + 8 : 0) + 'px'); }
  if (window.ResizeObserver) new ResizeObserver(rdPlace).observe($('#raid'));
  document.addEventListener('pointerdown', e => { rdPtr = e.pointerType === 'mouse' ? 'mouse' : 'touch'; if (rdTap && !(e.target.closest && e.target.closest('#raid'))) { rdTap = ''; renderRaid(); } }, true);
  document.addEventListener('keydown', () => { rdPtr = 'key'; }, true);
  $('#raid').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('[data-rk]'); if (!b) return; clearTimeout(rdHovT); if (rdHov !== b.dataset.rk && !b.dataset.now) { rdHov = b.dataset.rk; renderRaid(); } });
  $('#raid').addEventListener('pointerout', e => { if (e.pointerType !== 'mouse' || e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('#raid [data-rk]')) return; clearTimeout(rdHovT); rdHovT = setTimeout(() => { rdHov = ''; renderRaid(); }, 260); });
  $('#raid').addEventListener('focusin', e => { const b = e.target.closest('.rk'); if (b && rdPtr === 'key' && !b.dataset.now && rdHov !== b.dataset.rk) { rdHov = b.dataset.rk; renderRaid(); } });
  $('#raid').addEventListener('focusout', e => { if (rdPtr === 'key' && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('#raid'))) { rdHov = ''; setTimeout(renderRaid, 0); } });
  $('#raid').addEventListener('click', e => {
    const b = e.target.closest('[data-rd]'); if (!b) return; const k = b.dataset.rd, i = +b.dataset.i;
    if (k === 'act') { if (b.dataset.a === 'take') mrTake(); return; }
    if (b.dataset.now) { rdHov = rdTap = rdNew = ''; if (b.dataset.now === 'mr') mrOpen(); else { EV.off = '-'; renderEv(); } return; }
    if (k === 'fold') { rdFold.add(b.dataset.f); rdHov = rdTap = rdNew = ''; renderRaid(); return; }
    // мышь: значок раскрыт наведением, нажатие переносит; палец: первое нажатие раскрывает, второе переносит
    if (k === 'ic') { const id = b.dataset.rk; if (rdPtr === 'touch' && rdShown !== id) { rdTap = id; rdTapT = performance.now() + 8000; rdNew = ''; renderRaid(); return; } if (rdPtr === 'touch') rdTap = ''; if (i >= 0) gotoCell(i, false); renderRaid(); return; }
    if (k === 'go') { if (rdPtr === 'touch') rdTap = ''; if (i >= 0) gotoCell(i, false); return; }
    raidFort(+b.dataset.i);
  });
  async function raidFort(i) {
    if (!rdLive() || rdBusy) return; rdBusy = true;
    try { if (await submit('dir', { c: me, k: 1, i }) === true) { gotoCell(i, false); toast(T('Граница укреплена. Чем больше игроков укрепит, тем прочнее участок'), false, 4500); } }
    finally { rdBusy = false; renderRaid(); }
  }
  // ---------- события с выбором: карточка над картой ----------
  // Считает всё движок (qStep и vStep), здесь показ, кнопки и итог. Карту под карточкой видно, красить можно дальше.
  const EV = { key: '', html: '', from: 0, seen: 0, shown: 0, res: null, resT: 0, off: '', vote: '', busy: false, open: 0 }, EV_LOCK = 700;
  const EV_IC = {
    q: '<svg viewBox="0 0 24 24"><path d="M4 9h16v11H4zM8 9l9-6M8 14.500h3M15 13v3M18 13v3"/></svg>',
    s: '<svg viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5"/></svg>',
    v: '<svg viewBox="0 0 24 24"><path d="M4 11h16v10H4zM8 11l3-8 6 2-2 6M9 15h6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    p: RD_IC.pk, m: RD_IC.mar
  };
  const evFlag = (c, h) => { if (!C[c]) return ''; let u = ''; try { u = flagBitmap(C[c].id, h).toDataURL('image/png'); } catch (e) { return ''; } return '<img class="flag" src="' + u + '" width="' + Math.round(h * 1.5) + '" height="' + h + '" alt="">'; };
  const evMove = n => (n > 0 ? '+' : '−') + Math.abs(n) + ' ' + T('энергии');
  // что будет: коротко, теми же словами и до выбора, и в итоге
  function evEf(ef) {
    const L = []; if (ef.b > 0) L.push(T('+1 бомба')); if (ef.b < 0) L.push(T('−1 бомба')); if (ef.s) L.push(T('щит на 10 минут')); if (ef.w) L.push(T('граница слабее 2 минуты'));
    if (ef.e) L.push(evMove(ef.e)); if (ef.l) L.push(T('2 минуты энергия копится в 2 раза медленнее')); if (ef.f) L.push(T('3 минуты энергия копится в 2 раза быстрее'));
    return L.join(', ') || T('ничего не изменится');
  }
  // «до 21 клетки», «до 73 клеток»
  const cellsTo = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? T('клетки') : T('клеток'));
  function evEfV(ef, c, f) {
    const L = [], sz = Math.max(1, cellsOf[c].length), pc = n => { const p = Math.round(n / sz * 100); return p ? ' (' + p + '%)' : ''; };
    if (ef.g) { const n = vG(c, f, ef.g); L.push(T('забираем до ') + cellsTo(n)); } if (ef.x) { const n = vN(c, ef.x); L.push(T('теряем до ') + cellsTo(n) + pc(n)); }
    if (ef.e) L.push(T('всем ') + evMove(ef.e)); if (ef.tr) L.push(T('час мира с соседом')); return L.join(', ') || T('ничего не изменится');
  }
  const evBad = ef => (ef.b < 0 && !ef.e) || ef.e < 0 || ef.x > 0 || !!ef.w || (ef.l && !ef.f && !ef.s);
  const evOdds = (O, fx, tx) => O.map(([p, ef]) => { const q = fx(ef); return '<i class="' + (evBad(q) ? 'm' : 'p') + '">' + (O.length > 1 ? '<u>' + p + '%</u> ' : '') + esc(tx(q)) + '</i>'; }).join('');
  function evQuiz(c) {
    const y = c.a[c.y], n = i => C[c.a[i]].n;
    if (c.k === '?c') return { h: '<b class="evq">' + esc(T('Столица страны ') + C[y].n + '?') + '</b>', o: c.a.map(v => capOf[v].n) };
    if (c.k === '?o') return { h: '<b class="evq">' + esc(T('Столица какой страны: ') + capOf[y].n + '?') + '</b>', o: [n(0), n(1), n(2)] };
    return { h: '<b class="evq">' + esc(T('Чей это флаг?')) + '</b><span class="evf">' + evFlag(y, 54) + '</span>', o: [n(0), n(1), n(2)] };
  }
  // голоса по вариантам: доля в процентах и место; равные делят место, без голосов места нет
  const evShare = n => { const all = n.reduce((a, b) => a + b, 0); return n.map((k, o) => ({ o, k, pc: all ? Math.round(k / all * 100) : 0, pl: k ? 1 + n.filter(x => x > k).length : 0 })); };
  const evPl = x => '<em class="pl' + (x.pl === 1 ? ' top' : '') + '">' + (x.pl || '–') + '</em>';
  const evBar = x => '<span class="evp"><i style="width:' + x.pc + '%"></i></span>';
  // таблица мест: лидер сверху; порядок при равенстве — как в карточке
  const evRank = (O, n, my) => '<ol class="evr">' + evShare(n).sort((a, b) => b.k - a.k || a.o - b.o).map(x => '<li class="' + (x.pl === 1 ? 'top' : '') + (x.o === my ? ' my' : '') + '">' + evPl(x) + '<b>' + esc(O[x.o][0]) + (x.o === my ? ' <small>' + esc(T('твой голос')) + '</small>' : '') + '</b><strong>' + x.pc + '%</strong>' + evBar(x) + '</li>').join('') + '</ol>';
  const evCount = n => { const k = n.reduce((a, b) => a + b, 0); return k ? T('Проголосовало: ') + k : T('Пока никто не проголосовал'); };
  const evNow = () => { const p = rdLive() ? players.get(myPid) : null; return p && !p.obs && dir2() ? p : null; };
  function evHead(ic, small, big, foe) {
    return '<div class="evh"><span class="evi" aria-hidden="true">' + EV_IC[ic] + '</span><span class="evt"><small>' + esc(small) + '</small><b>' + esc(big) + '</b></span>' + (foe ? '<span class="evn">' + evFlag(foe, 12) + esc(C[foe].n) + '</span>' : '') + '<i class="evs"></i></div>';
  }
  function renderEv() {
    const el = $('#evc'); if (!el) return; const p = evNow(), t = LIVE && season ? timeNow() : 0, now = performance.now(), v = p && dCo(p.ci).v;
    // итог личной карточки: только что посчитан движком
    if (p && p.q && p.q.r) { const r = p.q.r; if (EV.seen !== r.id && t - r.t < 15000 && EV.shown === r.id) { EV.res = { q: r }; EV.resT = now + 5500; evDone(r); } EV.seen = r.id; }
    if (v && v.r) { const r = v.r, k = 'v' + r.id; if (EV.vote !== k && t - r.t < 20000 && EV.off !== '') evVoteDone(r); EV.vote = k; }
    if (EV.off === '') EV.off = '-'; // первый проход после входа: старые итоги не показываем
    let c = null, vote = false, html = '', till = 0, len = 1, loc = '';
    if (p && !crBusy() && $('#onb').hidden && $('#away').hidden && !document.hidden) {
      if (v && v.c && t < v.c.till && !(EV.res && now < EV.resT)) { c = v.c; vote = true; till = c.till; len = V_MS; }
      else if (EV.res && now < EV.resT) { c = EV.res; }
      else if (p.q && p.q.c && t < p.q.c.till && EV.off !== 'q' + p.q.c.id) { c = p.q.c; till = c.till; len = Q_MS; }
      else if (funOn() && mrCard()) { c = mrCard(); loc = 'm'; }
      else if (funOn() && pkCard(p) && EV.off !== 'p' + pkCard(p).id && !document.getElementById('giftbox')) { c = pkCard(p); loc = 'p'; }
    }
    if (!c) { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; EV.key = EV.html = ''; stage.classList.remove('hasev'); } return; }
    const key = loc ? loc + (loc === 'm' ? c.g + c.q : c.id) : c === EV.res ? 'r' + (c.q ? c.q.id : 'v' + c.v.id) : (vote ? 'v' : 'q') + c.id;
    if (key !== EV.key) { EV.key = key; EV.from = now; if (c !== EV.res) evBlip(vote); if (!vote && c !== EV.res && !loc) EV.shown = c.id; }
    if (loc) html = loc === 'm' ? mrHtml(c) : pkHtml(p, c);
    else if (c === EV.res) html = evResult(c);
    else if (vote) {
      const Q = VS[c.k], can = p.stats.painted >= V_MIN, my = c.vo[p.u], n = Q.o.map((_, o) => Object.values(c.vo).filter(x => x === o).length), W = evShare(n);
      // проголосовал или не может голосовать — карточка сжимается, чтобы не закрывать карту
      if ((my != null || !can) && EV.open !== c.id) html = evHead('v', T('Решает вся страна'), Q.t, c.f) + evRank(Q.o, n, my) + '<p class="evl">' + esc(can ? evCount(n) : T('Голосуют те, кто взял хотя бы 20 клеток за сезон')) + ' <button type="button" class="evmore" data-ev="open" data-o="' + c.id + '">' + esc(can ? T('Изменить') : T('Подробнее')) + '</button></p>';
      else html = evHead('v', T('Решает вся страна'), Q.t, c.f) + '<p>' + esc(Q.x) + '</p><div class="evo evv">' + Q.o.map(([a, O], o) => '<button type="button" data-ev="v" data-o="' + (c.id * 8 + o) + '"' + (can ? '' : ' disabled') + ' aria-pressed="' + (my === o) + '"><b>' + evPl(W[o]) + '<span class="nm">' + esc(a) + '</span><strong>' + W[o].pc + '% <small>' + esc(T('голосов')) + '</small></strong></b>' + evBar(W[o]) + '<span>' + evOdds(O, x => x, x => evEfV(x, p.ci, c.f)) + '</span></button>').join('') + '</div><p class="evl">' +
        esc(!can ? T('Голосуют те, кто взял хотя бы 20 клеток за сезон') : my == null ? evCount(n) + T('. Победит вариант, за который больше голосов') : T('Можно передумать, пока идёт отсчёт')) + '</p>';
    } else if (c.y != null) {
      const Q = evQuiz(c); html = evHead('q', T('Радиоперехват'), T('Назови пароль'), 0) + Q.h + '<div class="evo evw">' + Q.o.map((a, o) => '<button type="button" data-ev="q" data-o="' + (c.id * 8 + o) + '"><b>' + esc(a) + '</b></button>').join('') + '</div><p class="evl">' + esc(T('Верно: ') + evMove(Q_YES) + T(' · ошибка: ') + evMove(Q_NO)) + '</p>';
    } else {
      const Q = QS[c.k]; html = evHead('s', T('Событие для тебя'), Q.t, c.f) + '<p>' + esc(Q.x) + '</p><div class="evo">' + Q.o.map(([a, O], o) => '<button type="button" data-ev="q" data-o="' + (c.id * 8 + o) + '"><b>' + esc(a) + '</b><span>' + evOdds(O, x => qEf(x, c), evEf) + '</span></button>').join('') + '</div><p class="evl">' + esc(T('Не ответишь — ничего не потеряешь')) + '</p>';
    }
    if (html !== EV.html) {
      const f = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.o : ''; EV.html = html;
      el.innerHTML = html + (vote || c === EV.res && c.v ? '' : '<button type="button" class="evx" data-ev="x" aria-label="' + esc(T('Закрыть')) + '">' + EV_IC.x + '</button>') + '<span class="evb"><i></i></span>';
      el.className = loc ? 'loc l' + loc : c === EV.res ? 'res ' + (c.bad ? 'bad' : 'good') : vote ? 'vote' : ''; if (f) { const b = el.querySelector('[data-o="' + f + '"]'); if (b) b.focus({ preventScroll: true }); }
    }
    if (el.hidden) { el.hidden = false; stage.classList.add('hasev'); }
    rdPlace(); // высота строк под карточкой меняется вместе с текстом
    if (loc) { el.classList.remove('hot'); return; }
    const left = c === EV.res ? (EV.resT - now) / 5500 : Math.max(0, (till - t) / len), s = el.querySelector('.evs'), tx = c === EV.res ? '' : rdTime(till - t);
    if (s && s.textContent !== tx) s.textContent = tx; el.querySelector('.evb i').style.width = (Math.min(1, left) * 100).toFixed(1) + '%'; el.classList.toggle('hot', c !== EV.res && till - t < 10000);
  }
  function evResult(c) {
    if (c.q) {
      const r = c.q, y = r.y != null, Q = y ? null : QS[r.k]; c.bad = y ? r.x === 1 : evBad({ ...r.got, e: r.got.e || 0, w: r.got.w ? 1 : 0, s: r.got.s != null });
      const g = { ...r.got, s: r.got.s != null, w: r.got.w && r.got.w.length }, big = y ? (r.x ? T('Неверно') : T('Верно!')) : Q.o[r.o][1][r.x][2];
      const sub = y && r.x ? T('Правильный ответ: ') + (r.k === '?c' ? capOf[r.a[r.y]].n : C[r.a[r.y]].n) + ' · ' : '';
      return evHead(y ? 'q' : 's', y ? T('Радиоперехват') : Q.t, big, 0) + '<p class="evg">' + esc(sub + evEf(g)) + '</p>';
    }
    const r = c.v, Q = VS[r.k]; c.bad = r.d < 0; const gain = r.d ? (r.d > 0 ? '+' : '−') + cellsN(Math.abs(r.d)) : '', ef = Q.o[r.o][1][r.x][1];
    return evHead('v', T('Страна решила: ') + Q.o[r.o][0], (ef.x || ef.g) && !r.d ? T('Обошлось без боя.') : Q.o[r.o][1][r.x][2], r.f) + '<p class="evg">' + esc([gain, ef.e && r.who.includes(rdMe()) ? evMove(ef.e) : '', ef.tr ? T('час мира с соседом') : ''].filter(Boolean).join(' · ') || T('ничего не изменится')) + '</p>' + (r.d < 0 ? '<p class="evl">' + esc(T('10 минут эти клетки берутся с одного удара. Верните их!')) + '</p>' : '') + '<p class="evl evs3">' + evShare(r.n).sort((x, y) => y.k - x.k || x.o - y.o).map(x => '<span' + (x.o === r.o ? ' class="on"' : '') + '>' + esc(Q.o[x.o][0]) + ' <b>' + x.pc + '%</b></span>').join('') + '</p>';
  }
  function evBlip(vote) { if (vote) { jingle('war-0'); return; } if (document.hidden) return; tone(740, 0.07, { g: 0.1 }); tone(988, 0.1, { g: 0.1, at: 0.11 }); }
  function evDone(r) {
    const g = r.got, bad = r.y != null ? r.x === 1 : g.b < 0 && !g.e || g.e < 0 || g.w; renderEnergy();
    if (document.hidden) return; if (bad) { tone(330, 0.12, { g: 0.12 }); tone(220, 0.2, { g: 0.12, at: 0.13 }); } else { tone(784, 0.08, { g: 0.1 }); tone(1175, 0.14, { g: 0.1, at: 0.09 }); }
  }
  function evVoteDone(r) {
    if (r.o < 0) { if (!document.hidden) toast(T('Никто не проголосовал. Всё осталось как было'), false, 4000); return; }
    EV.res = { v: r }; EV.resT = performance.now() + 7000; renderEnergy(); if (r.d < 0) { jingle('city-lost'); if (navigator.vibrate) try { navigator.vibrate([60, 40, 60]); } catch (e) { /* */ } } else if (r.d > 0) jingle('city-won');
  }
  $('#evc').addEventListener('click', async e => {
    const b = e.target.closest('[data-ev]'); if (!b || b.disabled) return; const k = b.dataset.ev, p = evNow();
    if (k === 'open') { EV.open = +b.dataset.o; renderEv(); return; }
    if (k === 'mt' || k === 'mg') { if (performance.now() - EV.from < EV_LOCK) return; if (k === 'mt') mrTake(); else { mrAsk = 0; renderEv(); } return; }
    if (k === 'x') { if (EV.key[0] === 'm') { mrAsk = 0; renderEv(); return; } if (EV.key[0] === 'p') { const c = pkCard(p); if (c) EV.off = 'p' + c.id; renderEv(); renderRaid(); return; } if (EV.res) EV.resT = 0; else if (p && p.q && p.q.c) EV.off = 'q' + p.q.c.id; renderEv(); return; }
    // карточка только что появилась под пальцем: первое касание было не ей
    if (EV.busy || !p || performance.now() - EV.from < EV_LOCK) return; EV.busy = true;
    try { await submit('dir', { c: p.ci, k: k === 'v' ? 3 : 2, i: +b.dataset.o }); EV.open = 0; } finally { EV.busy = false; renderEv(); }
  });
  if (window.ResizeObserver) new ResizeObserver(() => stage.style.setProperty('--eh', ($('#evc').hidden ? 0 : $('#evc').offsetHeight + 8) + 'px')).observe($('#evc'));
  // земля, потерянная решением страны: 10 минут её легко вернуть
  const evLost = () => { const p = evNow(), r = p && dCo(p.ci).v && dCo(p.ci).v.r; return r && r.cells.length && timeNow() - r.t < V_BACK ? r : null; };
  function evRow(t) {
    const r = evLost(); if (!r) return []; const L = r.cells.filter(i => own[i] !== me); if (!L.length) return [];
    const j = L.find(i => nbs(i).some(n => own[n] === me));
    return [{ k: 'ev', id: 'vl' + r.id, ph: 'on', ic: 'mut', fl: flagImg(r.f, 18), b: T('Верните землю'), p: C[r.f].n + T(' · клетки берутся с одного удара · вернули ') + (r.cells.length - L.length) + T(' из ') + r.cells.length, at: r.t + V_BACK, i: j ?? L[0] }];
  }
  function drawEv(g, kk, cp) {
    const r = evLost(), p = evNow(), t = LIVE && season ? timeNow() : 0, now = performance.now(), a = calmMotion ? 0.3 : 0.24 + 0.12 * Math.sin(now / 260); let any = false; g.save();
    if (r) {
      if (!EV.pt || EV.pt.id !== r.id || now - EV.pt.t > 400) {
        const L = r.cells.filter(i => own[i] === r.f);
        if (!EV.pt || EV.pt.id !== r.id || EV.pt.n !== L.length) { const E = new Path2D(), F = new Path2D(); rdEdge({ beginPath() {}, moveTo: (x, y) => E.moveTo(x, y), lineTo: (x, y) => E.lineTo(x, y) }, L); for (const i of L) { const [x, y] = xyOf(i); F.rect(x, y, S, S); } EV.pt = { id: r.id, n: L.length, L, E, F, m: L.length ? rdMid(L) : null }; }
        EV.pt.t = now; EV.pt.see = L.some(inView);
      }
      const q = EV.pt; if (q.n && q.see) { any = true; if (cp >= 2 && q.n < 400) rdFill(g, kk, q.L, '184,50,42', a, cp >= 7); else if (cp >= 1) { g.fillStyle = 'rgba(184,50,42,' + a.toFixed(3) + ')'; g.fill(q.F); } g.lineWidth = 2.4 / kk; g.strokeStyle = '#B8322A'; g.stroke(q.E); rdChip(g, q.m[0], q.m[1], T('вернуть · 1 удар'), '#B8322A', 0); }
    }
    const w = p && p.q && p.q.r && p.q.r.got.w; if (w && t - p.q.r.t < Q_WEAK) { const L = w.filter(i => own[i] === me); if (L.length && L.some(inView)) { any = true; rdFill(g, kk, L, '184,50,42', a, cp >= 7); rdEdge(g, L); g.lineWidth = 2 / kk; g.strokeStyle = '#B8322A'; g.stroke(); } }
    g.restore(); if (any) req();
  }
  // итоги набегов и событий: штамп, жетоны и ящики каждому участнику. Номер последнего оплаченного лежит в обозе, второй раз не платим
  function raidPay() {
    if (!rdLive() || !B || !bagReady || !players.get(myPid)) return;
    const o = dirC.get(me), out = o ? o.out : [], d = today(), t = timeNow(), my = rdMe(), fr = players.get(myPid).fr; let r = B.raid;
    if (r.s !== season.start || r.c !== me) { r = B.raid = { s: season.start, c: me, r: out.length ? out[out.length - 1].id : 0, d, n: 0, k: 0 }; bagTouch(); }
    const L = out.filter(x => x.id > r.r && t - x.t > 2500); if (!L.length) return;
    if (r.d !== d) { r.d = d; r.n = 0; r.k = 0; }
    const coin = () => { const n = Math.min(RD_COIN, RD_COIN_DAY - r.n); if (n > 0) { r.n += n; earn(n); } return n > 0 ? T(' · +') + n + ' ' + plural(n, T('жетон'), T('жетона'), T('жетонов')) : ''; };
    const box = () => { if (r.k >= RD_BOX_DAY) return false; r.k++; B.ch.c++; setTimeout(() => crateFall('c'), 1200); return true; };
    for (const a of L) {
      r.r = a.id; const fresh = t - a.t < 120000 && !document.hidden, mine = a.who.includes(my), here = a.key === fr;
      if (a.k === 'held' || a.k === 'foil') {
        if (!mine) { if (fresh && here) toast(T('Набег отбит'), false, 3000); continue; }
        const c = coin(), x = a.win % 3 === 0 && box(), w = a.who.length > 1 ? T(' · вместе вас было ') + a.who.length : '';
        if (fresh) { stamp(a.k === 'foil' ? T('Набег сорван') : T('Набег отбит'), T('+15 опыта') + c + w); jingle('city-won'); if (x) setTimeout(() => toast(T('Три набега подряд отбиты: ящик в обозе'), false, 4500), 2700); }
      } else if (a.k === 'cap') {
        if (a.ok && mine) { const x = box(), c = coin(); if (fresh) { stamp(T('Операция удалась'), T('+40 опыта') + c + (x ? T(' · ящик в обозе') : '')); jingle('city-won'); } }
        else if (fresh && here) toast(a.ok ? T('Операция удалась') : T('Столица ') + capOf[a.foe].n + T(' устояла. Скоро будет новая цель'), false, 4000);
      } else if (a.k === 'lost') { if (fresh && (here || mine)) { stamp(T('Набег удался'), '−' + a.rem + ' ' + plural(a.rem, T('клетка'), T('клетки'), T('клеток')) + (a.help ? T(' · подмога в пути') : ''), true); jingle('city-lost'); } }
      else if (a.k === 'merc') { if (fresh && here && a.got) toast(T('Наёмники ушли. Взяли клеток: ') + a.got, false, 4000); }
      else if (a.ok && mine) {
        const x = a.k === 'car' && box(), c = x ? T(' · ящик в обозе') : coin();
        if (fresh) { stamp(a.k === 'mut' ? T('Бунт удался') : a.k === 'car' ? T('Караван взят') : T('Союзник спасён'), T('+15 опыта') + c + (a.k === 'ally' ? T(' · час не нападает') : '')); jingle('city-won'); }
      } else if (fresh && here && !a.ok) toast(a.k === 'mut' ? T('Бунт подавлен') : a.k === 'car' ? T('Караван ушёл') : T('Помощь не успела'), false, 3000);
    }
    bagTouch();
  }
  // ---- на карте ----
  function rdEdge(g, cells) {
    const set = new Set(cells); g.beginPath();
    for (const i of cells) {
      const [x, y] = xyOf(i), c = i % COLS;
      if (!set.has(c > 0 ? i - 1 : i + COLS - 1)) { g.moveTo(x, y); g.lineTo(x, y + S); }
      if (!set.has(c < COLS - 1 ? i + 1 : i - COLS + 1)) { g.moveTo(x + S, y); g.lineTo(x + S, y + S); }
      if (!set.has(i - COLS)) { g.moveTo(x, y); g.lineTo(x + S, y); }
      if (!set.has(i + COLS)) { g.moveTo(x, y + S); g.lineTo(x + S, y + S); }
    }
  }
  function rdFill(g, kk, cells, rgb, a, hatch) {
    g.fillStyle = 'rgba(' + rgb + ',' + a.toFixed(3) + ')'; for (const i of cells) { const [x, y] = xyOf(i); g.fillRect(x, y, S, S); }
    if (!hatch) return;
    g.beginPath(); g.lineWidth = Math.max(1 / kk, S * 0.08); g.strokeStyle = 'rgba(' + rgb + ',' + Math.min(1, a + 0.35).toFixed(3) + ')';
    for (const i of cells) { const [x, y] = xyOf(i); g.moveTo(x, y + S * 0.5); g.lineTo(x + S * 0.5, y); g.moveTo(x, y + S); g.lineTo(x + S, y); g.moveTo(x + S * 0.5, y + S); g.lineTo(x + S, y + S * 0.5); }
    g.stroke();
  }
  const rdMid = cells => { let x = 0, y = 0; for (const i of cells) { const q = xyOf(i); x += q[0]; y += q[1]; } return [x / cells.length + S / 2, y / cells.length + S / 2]; };
  function rdChip(g, x, y, txt, col, up) {
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const px = sx(x), py = sy(y) - (up || 0); g.font = '700 12px "Golos Text", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(txt).width + 14; g.fillStyle = 'rgba(246,244,236,.96)'; g.strokeStyle = col; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(px - w / 2, py - 10, w, 20, 10); g.fill(); g.stroke(); g.fillStyle = col; g.fillText(txt, px, py + 0.5); g.restore();
  }
  // стрелки наступления: от клеток нападающего к участку удара, размер в экранных пикселях
  function rdArrows(g, cells, foe, col, run, now) {
    let ax = 0, ay = 0, bx = 0, by = 0, n = 0;
    for (const i of cells) for (const q of nbs(i)) if (own[q] === foe) { const a = xyOf(q), b = xyOf(i); if (Math.abs(a[0] - b[0]) > S * 2) continue; ax += a[0]; ay += a[1]; bx += b[0]; by += b[1]; n++; }
    if (!n) return; let dx = (bx - ax) / n, dy = (by - ay) / n; let L = Math.hypot(dx, dy);
    if (L < S * 0.2) { const m = rdMid(cells); dx = m[0] - ax / n - S / 2; dy = m[1] - ay / n - S / 2; L = Math.hypot(dx, dy) || 1; } dx /= L; dy /= L;
    const px = sx(ax / n + S / 2), py = sy(ay / n + S / 2), z = Math.max(15, Math.min(34, S * k() * 1.7)), ph = calmMotion ? 0.5 : run ? (now / 900) % 1 : 0.35 + 0.12 * Math.sin(now / 300);
    if (px < -80 || py < -80 || px > CW + 80 || py > CH + 80) return;
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = 'round';
    for (const side of [-1, 0, 1]) {
      const sp = z * 1.5 * side, f = (ph + (side ? 0.18 : 0)) * z * 1.3 - z * 0.5, x = px - dy * sp + dx * f, y = py + dx * sp + dy * f;
      g.globalAlpha = run && !calmMotion ? Math.sin(Math.min(1, ph + 0.05) * Math.PI) * 0.75 + 0.25 : 0.95;
      g.beginPath(); const p = (u, v) => [x + dx * u * z - dy * v * z, y + dy * u * z + dx * v * z], pts = [p(0.62, 0), p(0.08, 0.46), p(0.08, 0.19), p(-0.6, 0.19), p(-0.6, -0.19), p(0.08, -0.19), p(0.08, -0.46)];
      pts.forEach((q, j) => j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.lineWidth = 3.5; g.strokeStyle = 'rgba(251,248,238,.95)'; g.stroke(); g.fillStyle = col; g.fill();
    }
    g.restore();
  }
  function rdIcon(g, x, y, kind, col) {
    const px = sx(x), py = sy(y); if (px < -20 || py < -20 || px > CW + 20 || py > CH + 20) return;
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(px, py); g.lineCap = g.lineJoin = 'round';
    if (kind === 'gift') { g.fillStyle = '#C62F27'; g.strokeStyle = '#3A0E0A'; g.lineWidth = 1.5; g.beginPath(); g.rect(-8, -5, 16, 13); g.fill(); g.stroke(); g.fillStyle = '#F2B632'; g.fillRect(-2, -5, 4, 13); g.fillRect(-8, -1, 16, 3); g.beginPath(); g.ellipse(-4, -7.5, 4, 2.6, 0.5, 0, 6.29); g.ellipse(4, -7.5, 4, 2.6, -0.5, 0, 6.29); g.fill(); g.lineWidth = 1; g.stroke(); }
    else if (kind === 'box') { g.fillStyle = '#C8944A'; g.strokeStyle = '#3A2700'; g.lineWidth = 1.6; g.beginPath(); g.rect(-8, -6, 16, 13); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-8, -1.5); g.lineTo(8, -1.5); g.moveTo(-2, -6); g.lineTo(-2, 7); g.moveTo(2, -6); g.lineTo(2, 7); g.stroke(); }
    else { g.beginPath(); g.arc(0, 0, 10, 0, 6.29); g.fillStyle = 'rgba(251,248,238,.94)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = col; g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(-5, -5); g.lineTo(5, 5); g.moveTo(5, -5); g.lineTo(-5, 5); g.moveTo(-6, 2.500); g.lineTo(-2.500, 6); g.moveTo(6, 2.500); g.lineTo(2.500, 6); g.stroke(); }
    g.restore();
  }
  function drawRaid(g, kk, cp) { if (rdLive()) { for (const s of dFronts(me)) drawFront(g, kk, cp, s); if (dir2()) drawEv(g, kk, cp); } }
  function drawFront(g, kk, cp, s) {
    const t = timeNow(), now = performance.now(), pulse = calmMotion ? 0.6 : (Math.sin(now / 260) + 1) / 2; let any = false;
    const vis = L => L.some(inView), line = (cells, col, w) => { rdEdge(g, cells); g.setLineDash([4 / kk, 3 / kk]); g.lineDashOffset = calmMotion ? 0 : -now / 60 / kk; g.lineWidth = (w || 2) / kk; g.strokeStyle = col; g.stroke(); g.setLineDash([]); };
    g.save();
    // стычки соседей между собой — только значок, чтобы было видно, что вокруг идёт война
    if (cp >= 3) for (const q of s.sk) { const f = (q.back ? q.tk : q.cells).filter(i => own[i] === (q.back ? q.a : q.b) && nbs(i).some(n => own[n] === (q.back ? q.b : q.a))); if (f.length && vis(f)) { const m = rdMid(f.slice(0, 6)); rdIcon(g, m[0], m[1], 'war', '#5B4636'); any = true; } }
    // ослабленная граница нападавшего и мятежные клетки
    const weak = [], rebel = []; for (const [i, w] of dirHP) if (w[0] > t && own[i] === w[2]) { if (w[1] === 1) { if (s.z.some(z => z.foe === w[2])) weak.push(i); } else if (s.ev && s.ev.k === 'mut' && s.ev.foe === w[2] && s.ev.cells.includes(i)) rebel.push(i); }
    if (weak.length && cp >= 3 && s.ph !== 'warn' && vis(weak)) { rdFill(g, kk, weak, '36,87,166', 0.1 + 0.1 * pulse); line(weak, '#2457A6', 1.6); any = true; }
    if (rebel.length && vis(rebel)) { rdFill(g, kk, rebel, '214,150,20', 0.22 + 0.24 * pulse, cp >= 7); line(rebel, '#8A5A00'); const m = rdMid(rebel); rdChip(g, m[0], m[1], T('бунт · 1 удар'), '#8A5A00', Math.max(18, S * k() * 1.4)); any = true; }
    if (s.ev && s.ev.k === 'cap') {
      const e = s.ev, z = capOf[e.foe], L = e.cells.filter(i => own[i] !== me);
      if (L.length && vis(L)) { any = true; rdFill(g, kk, L, '36,87,166', 0.16 + 0.2 * pulse, cp >= 7); line(L, '#2457A6', 2.4); const m = rdMid([z.core]); rdChip(g, m[0], m[1], '★ ' + z.n + ' · ' + rdTime(e.until - t), '#2457A6', Math.max(24, S * k() * 2)); }
    }
    if (s.ph === 'warn' && s.need) {
      const L = s.st.filter(i => own[i] !== me);
      if (L.length && vis(L)) { any = true; rdFill(g, kk, L, '36,87,166', 0.16 + 0.2 * pulse, cp >= 7); line(L, '#2457A6', 2.4); const m = rdMid(L); if (cp >= 3) rdChip(g, m[0], m[1], T('место сбора ') + Math.min(dGot(s), s.need) + '/' + s.need, '#2457A6', Math.max(20, S * k() * 1.6) * (m[1] < rdMid(s.z[0].cells)[1] ? 1 : -1)); }
    }
    if (s.ph === 'warn' || s.ph === 'raid' || s.ph === 'open') for (const z of s.z) {
      const mine = z.cells.filter(i => own[i] === me), lost = z.cells.filter(i => own[i] === z.foe && s.tk.includes(i)), raid = s.ph === 'raid', show = s.ph === 'open' ? lost : z.cells;
      if (!show.length || !vis(show)) continue; any = true;
      if (s.ph !== 'open' && mine.length) { rdFill(g, kk, mine, raid ? '184,50,42' : '214,120,20', 0.1 + (raid ? 0.2 : 0.16) * pulse, cp >= 7); line(mine, raid ? '#B8322A' : '#A65A00'); }
      if (lost.length) { rdFill(g, kk, lost, '184,50,42', 0.18 + 0.3 * pulse); line(lost, '#B8322A', 2.4); }
      if (s.ph !== 'open') rdArrows(g, z.cells, z.foe, raid ? '#B8322A' : '#A65A00', raid, now);
      const m = rdMid(show); rdChip(g, m[0], m[1], (s.ph === 'open' ? '↩ ' : '⚔ ') + rdTime(s.at - t), s.ph === 'warn' ? '#A65A00' : '#B8322A', Math.max(20, S * k() * 1.6));
    }
    const e = s.ev;
    if (e && e.k === 'car') { const L = e.cells.filter(i => own[i] !== me); if (L.length && vis(L)) { any = true; if (cp >= 3) line(L, '#8A5A00'); for (const i of L) { const [x, y] = xyOf(i); rdIcon(g, x + S / 2, y + S / 2, 'box'); } } }
    if (e && e.k === 'ally') { const L = e.cells.filter(i => own[i] === e.a || own[i] === e.foe); if (L.length && vis(L)) { any = true; rdFill(g, kk, L, '47,125,79', 0.1 + 0.12 * pulse); line(L, '#2F7D4F'); rdArrows(g, e.cells, e.foe, '#B8322A', true, now); const m = rdMid(L); rdChip(g, m[0], m[1], 'SOS · ' + C[e.a].n, '#2F7D4F', Math.max(20, S * k() * 1.6)); } }
    g.restore();
    if (any && !calmMotion) req();
  }
  // ---------- события создателя: что видят игроки ----------
  const GODN = { war: T('Война ботов'), auto: T('События без тебя'), inf: T('Безлимит'), gift: T('Подарок'), raid: T('Набег ботов'), mut: T('Бунт'), car: T('Караван'), merc: T('Наёмники'), met: T('Метеорит'), hunt: T('Охота на лидера'), gold: T('Золотая лихорадка'), say: T('Сообщение всем'), des: T('Десант в тылу'), ny: T('Подарки под ёлкой') };
  const GOD_IC = { reb: '<svg viewBox="0 0 24 24"><path d="M7 21l5-13M12 8l1.500-4M10 13c-2-2-5-1-6-3M12 8c3-3 5 1 8-2v7c-3 3-5-1-8 2z"/><path d="M3 21h9"/></svg>', war: RD_IC.raid, inf: '<svg viewBox="0 0 24 24"><path d="M12 12c-2-3-3.500-4-5.500-4a4 4 0 0 0 0 8c2 0 3.500-1 5.500-4zm0 0c2 3 3.500 4 5.500 4a4 4 0 0 0 0-8c-2 0-3.500 1-5.500 4z"/></svg>', gift: GIFT_SVG, raid: RD_IC.raid, mut: RD_IC.mut, car: RD_IC.car, merc: RD_IC.merc,
    met: '<svg viewBox="0 0 24 24"><circle cx="9" cy="15" r="5"/><path d="M13 11l7-7M15 14l5-4M10 9l4-5"/></svg>', hunt: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg>',
    gold: '<svg viewBox="0 0 24 24"><path d="M4 9h16l-2 10H6zM8 9l2-4h4l2 4M9 14h6"/></svg>', say: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/></svg>',
    des: '<svg viewBox="0 0 24 24"><path d="M3 11a9 8 0 0 1 18 0M3 11l9 8M21 11l-9 8M9 11l3 8M15 11l-3 8M3 11h18M10 21h4"/></svg>', ny: '<svg viewBox="0 0 24 24"><path d="M12 2v2M12 4l5 6h-3l4 5h-4M12 4l-5 6h3l-4 5h4M5 19h14M10 15v4M14 15v4M8 19v2h8v-2"/></svg>' };
  const godLive = () => LIVE && season && seasonActive() && !liveLoading && !lapse && dirOn() ? gods.filter(g => g.st === 'wait' || g.st === 'on') : [];
  const godWho = g => g.c ? C[g.c].n : T('весь мир');
  function godNear(g) { const p = players.get(myPid), j = p && p.lj >= 0 ? p.lj : me && capOf[me] ? capOf[me].core : 0; let b = -1, bd = Infinity; for (const i of g.box || []) { const d = dDist(i, j); if (d < bd) { bd = d; b = i; } } return b; }
  function godRows(t, s) {
    const mp = players.get(myPid), rush = mp && mp.rush > season.start + t;
    return godLive().filter(g => !(g.k === 'des' && g.c !== me) && !(g.k === 'inf' && g.st === 'on' && rush) && !(g.k === 'met' && g.st === 'on' && !g.box) && !(g.k === 'raid' && g.st === 'on' && s && g.fr && g.fr.includes(s.key) && dHot(s))).sort((a, b) => a.id - b.id).map(g => {
      const w = g.st === 'wait', at = w ? g.from : g.until, F = C[g.c] ? flagImg(g.c, 18) : ''; let p = godWho(g), i = g.i;
      if (g.k === 'inf') { p = (g.c ? godWho(g) : T('всем игрокам')) + ' · ' + g.m + ' ' + T('мин'); i = -1; }
      else if (g.k === 'met') { p += w ? g.au ? T(' · в воронке будут осколки с добычей') : T(' · уходи из круга') : g.box ? T(' · клетки воронки берутся с одного удара · осколков: ') + g.box.length : T(' · упал'); if (!w && g.box) i = godNear(g); }
      else if (g.k === 'war') { p = T('страны без игроков бьются между собой') + (w ? '' : T(' · их клетки дают двойной опыт')); i = -1; }
      else if (g.k === 'mut') p += w ? '' : T(' · клетки берутся с одного удара · ') + (g.cells || []).filter(x => own[x] === g.c).length;
      else if (g.k === 'des') { p = w ? T('враг высадится у тебя в тылу, рядом с боем') : C[g.foe].n + T(' · выбей всех, осталось клеток: ') + desLeft(g); i = w ? g.i : g.cells.find(x => own[x] === g.foe) ?? g.i; }
      else if (g.k === 'ny') { p = w ? T('подарки появятся рядом с твоим фронтом') : T('осталось подарков: ') + (g.box || []).length; if (!w) i = godNear(g); }
      else if (g.k === 'car' || g.k === 'gold') { p = (g.k === 'car' ? godWho(g) + ' · ' : '') + (w ? T('готовься искать ящики') : T('осталось ящиков: ') + (g.box || []).length); if (!w) i = godNear(g); }
      else if (g.k === 'merc') p += w ? '' : ' · +' + g.n;
      else if (g.k === 'hunt') { p += g.au ? T(' · её клетки дают двойной опыт') : T(' · её клетки дают тройной опыт'); i = capOf[g.c] ? capOf[g.c].core : cellsOf[g.c][0] ?? -1; }
      else if (g.k === 'raid') { p += w ? T(' · готовьте оборону') : g.fr && g.fr.length ? T(' · бой на фронте') : ' · −' + g.n; if (i < 0) i = g.cells ? g.cells[0] : capOf[g.c] ? capOf[g.c].core : -1; }
      return { k: g.k === 'raid' && g.c === me ? 'raid' : 'god', gd: 1, id: 'g' + g.id, ph: g.st, ic: 'g:' + g.k, fl: F, b: (w ? T('Скоро: ') : '') + GODN[g.k], p, at, i: i ?? -1 };
    });
  }
  // объявление за минуту и штамп на старте — один раз на событие; сообщение создателя — окном
  let godSeen = null, godSays = [];
  function godTick() {
    if (!LIVE || !season || liveLoading || lapse || !dirOn()) return; const t = timeNow(), key = 'pixwar-god:' + season.start;
    if (!godSeen) { godSeen = new Map(); let last = 0; try { last = +localStorage.getItem(key) || 0; } catch (e) { /* */ } for (const g of gods) godSeen.set(g.id, g.k === 'say' && g.id > last && Date.now() - season.start - g.t < 6e5 ? '' : g.st); }
    for (const g of gods) {
      const was = godSeen.get(g.id); if (was === g.st) continue; godSeen.set(g.id, g.st); if (document.hidden && g.k !== 'say') continue;
      if (g.k === 'say') { const s = LANG === 'en' ? g.y || g.x : g.x || g.y; godSays.push([g.id, s]); continue; }
      if (g.k === 'gift' || g.k === 'des' && g.c !== me) continue;
      if (g.k === 'des' && was === 'on' && g.st === 'end') { stamp(g.ok ? T('Десант выбит!') : T('Десант закрепился'), g.ok ? ((g.who[uid] || 0) >= 3 ? T('+20 опыта и ящик уже у тебя') : T('тыл снова наш')) : (g.link ? T('враг пробил коридор к своим · −') : T('враг держит клеток: ')) + (g.rem + (g.add || 0)), !g.ok); jingle(g.ok ? 'city-won' : 'city-lost'); continue; }
      const mine = !g.c || g.c === me || g.au || ['met', 'hunt', 'mut', 'car', 'gold'].includes(g.k);
      if (g.st === 'wait') { stamp(GODN[g.k], (g.au ? T('через минуту · ') : g.by ? T('его заказал игрок · через минуту · ') : T('событие от создателя · через минуту · ')) + (g.k === 'inf' && !g.c ? T('всем') : godWho(g))); jingle('war-0'); }
      else if (g.st === 'on' && was === 'wait') { if (g.k !== 'inf' && g.k !== 'war') { stamp(GODN[g.k], T('началось · ') + godWho(g), g.k === 'raid' && g.c === me); jingle(mine ? 'storm' : 'war-0'); } if (g.k === 'met') metAt = { g, t: performance.now() }; }
      else if (g.st === 'end' && g.by && g.by === uid) { stamp(T('Твой набег окончен'), C[g.c].n + (g.n ? ' · −' + cellsN(g.n) + (g.foe === me ? T(' · земля твоя') : '') : T(' · бой был на их фронте'))); }
      else if (g.st === 'stop') toast(GODN[g.k] + T(': создатель остановил событие'), false, 4000);
      else if (g.st === 'end' && was === 'on' && g.k === 'met' && !metAt) metAt = { g, t: performance.now() };
    }
    if (godSays.length && !crBusy() && $('#away').hidden && !document.hidden) { const [id, s] = godSays.shift(); try { localStorage.setItem(key, String(id)); } catch (e) { /* */ } godSay(s); }
    godPay(); nyPay(); pkTick(); rebTick(); dropTick();
  }
  function godSay(s) {
    const el = document.createElement('div'), back = document.activeElement; el.id = 'giftbox'; el.className = 'say'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'gfh');
    el.innerHTML = '<div class="pinc"><span class="gfi" aria-hidden="true">' + GOD_IC.say + '</span><h2 id="gfh">' + esc(T('Сообщение от создателя')) + '</h2><p class="sayt">' + esc(s) + '</p><div class="pnb"><button type="button" class="btn gold">' + esc(T('Понятно')) + '</button></div></div>';
    const close = () => { el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    el.addEventListener('click', e => { if (e.target.closest('button')) close(); }); el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    document.body.appendChild(el); el.querySelector('button').focus({ preventScroll: true }); jingle('city-won');
  }
  // жетоны и ящики от событий: в журнале копится сумма за сезон, в обоз кладём разницу
  function godPay() {
    const p = players.get(myPid); if (!p || !p.gg || !B || !bagReady) return; let x = B.gd; if (x.s !== season.start) x = B.gd = { s: season.start, id: 0, coin: 0, c: 0, r: 0, g: 0 };
    const d = k => Math.max(0, (p.gg[k] || 0) - (x[k] || 0)), L = [], m = d('coin'), N1 = { c: T('обычный ящик'), r: T('редкий ящик'), g: T('генеральский ящик') };
    if (!m && !d('c') && !d('r') && !d('g') || crBusy()) return;
    if (m) { earn(m); L.push(['coin', '+' + m, plural(m, T('жетон'), T('жетона'), T('жетонов')), T('на лавку обоза')]); }
    for (const k of ['c', 'r', 'g']) { const n = d(k); if (n) { B.ch[k] += n; L.push(['box', '+' + n, N1[k], T('лежит в обозе')]); } x[k] = Math.max(x[k] || 0, p.gg[k] || 0); }
    x.coin = Math.max(x.coin || 0, p.gg.coin || 0); let gid = 0; for (const g of gods) if (g.k === 'gift' && g.a > 0 && (!g.c || g.c === p.ci)) gid = g.id; const gift = gid > (x.id || 0); if (gift) x.id = gid; bagTouch();
    // ящик, взятый в бою, — штампом, чтобы не прерывать ход; подарок — окном
    if (!gift) { const box = L.some(q => q[0] === 'box'); stamp(box ? T('Ящик твой!') : T('Трофей'), L.map(q => q[1] + ' ' + q[2]).join(' · ')); if (box) crateFall('c'); jingle('city-won'); }
    else dcReward(L, T('Подарок от создателя'), GIFT_SVG);
  }
  // ---- на карте ----
  let metAt = null, godLineC = 0, godLineT = 0, godLineP = null;
  function godRing(g, i, r, col, now, txt) {
    const [x, y] = xyOf(i), px = sx(x + S / 2), py = sy(y + S / 2), R = Math.max(14, r * S * k()); if (px < -R || py < -R || px > CW + R || py > CH + R) return false;
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); const a = calmMotion ? 0.5 : (Math.sin(now / 240) + 1) / 2;
    g.beginPath(); g.arc(px, py, R, 0, 6.29); g.fillStyle = col + '2E'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(251,248,238,.9)'; g.stroke(); g.setLineDash([9, 6]); g.lineDashOffset = calmMotion ? 0 : -now / 45; g.lineWidth = 2.6; g.strokeStyle = col; g.stroke(); g.setLineDash([]);
    g.beginPath(); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(px + u * R * (0.62 + 0.1 * a), py + v * R * (0.62 + 0.1 * a)); g.lineTo(px + u * R * 1.12, py + v * R * 1.12); } g.lineWidth = 2.6; g.stroke(); g.restore();
    if (txt) rdChip(g, x + S / 2, y + S / 2, txt, col, 0); return true;
  }
  function drawGod(g, kk, cp) {
    if (!season) return; const L = godLive(), now = performance.now(), t = timeNow(); let any = false; if (!L.length && !metAt && !GF.arm) return;
    for (const e of L) {
      const w = e.st === 'wait', tm = rdTime((w ? e.from : e.until) - t);
      if (e.k === 'met' && w) any = godRing(g, e.i, MET_R[e.a - 1], '#C23B12', now, GODN.met + ' ' + tm) || any;
      if (e.k === 'des' && e.c !== me) continue;
      if (w && e.k === 'des') any = godRing(g, e.i, 3.2, '#B8322A', now, GODN.des + ' ' + tm) || any;
      if (w && ['mut', 'car', 'merc'].includes(e.k)) any = godRing(g, e.i, 3, '#8A5A00', now, GODN[e.k] + ' ' + tm) || any;
      if (w && e.k === 'raid' && e.i >= 0) any = godRing(g, e.i, 3, '#B8322A', now, GODN.raid + ' ' + tm) || any;
      g.save();
      if (!w && e.k === 'mut') { const q = e.cells.filter(i => own[i] === e.c); if (q.length && q.some(inView)) { any = true; rdFill(g, kk, q, '214,150,20', 0.3 + (calmMotion ? 0 : 0.14 * Math.sin(now / 260)), cp >= 7); const m = rdMid(q); rdEdge(g, q); g.lineWidth = 2 / kk; g.strokeStyle = '#8A5A00'; g.stroke(); rdChip(g, m[0], m[1], T('бунт · 1 удар'), '#8A5A00', Math.max(18, S * k() * 1.4)); } }
      if (!w && e.k === 'met' && e.box) { const q = e.cells.filter(i => { const z = dirHP.get(i); return z && z[1] === 2 && z[2] === own[i]; }); if (q.length && q.some(inView)) { any = true; rdFill(g, kk, q, '194,59,18', 0.26 + (calmMotion ? 0 : 0.12 * Math.sin(now / 260)), cp >= 7); rdEdge(g, q); g.lineWidth = 2 / kk; g.strokeStyle = '#C23B12'; g.stroke(); } }
      if (!w && e.box) for (const i of e.box) if (inView(i)) { any = true; const [x, y] = xyOf(i); if (cp >= 3) { g.lineWidth = 2 / kk; g.strokeStyle = '#8A5A00'; g.strokeRect(x, y, S, S); } rdIcon(g, x + S / 2, y + S / 2, e.k === 'ny' ? 'gift' : 'box'); }
      if (!w && e.k === 'des' && e.cells) { const q = e.cells.filter(i => own[i] === e.foe); if (q.length && q.some(inView)) { any = true; rdFill(g, kk, q, '184,50,42', 0.3 + (calmMotion ? 0 : 0.16 * Math.sin(now / 240)), cp >= 7); rdEdge(g, q); g.lineWidth = 3 / kk; g.strokeStyle = '#B8322A'; g.stroke(); const m = rdMid(q); rdChip(g, m[0], m[1], '☂ ' + q.length + ' · ' + tm, '#B8322A', Math.max(20, S * k() * 1.6)); } }
      if (!w && e.k === 'raid' && e.cells) { const q = e.cells.filter(i => own[i] === e.c); if (q.some(inView)) { any = true; rdFill(g, kk, q, '184,50,42', 0.22, cp >= 7); rdArrows(g, e.cells, e.foe, '#B8322A', true, now); } }
      if (!w && e.k === 'merc') any = godRing(g, e.i, 2, '#2F7D4F', now, GODN.merc + ' +' + e.n) || any;
      if (e.k === 'hunt' && cellsOf[e.c].length) { if (godLineC !== e.c || now - godLineT > 2500) { godLineC = e.c; godLineT = now; godLineP = outlineOf(e.c); } any = true; g.lineJoin = 'round'; g.lineWidth = 7 / kk; g.strokeStyle = 'rgba(184,50,42,' + (calmMotion ? 0.4 : (0.3 + 0.2 * Math.sin(now / 300))).toFixed(2) + ')'; g.stroke(godLineP); g.setLineDash([8 / kk, 6 / kk]); g.lineDashOffset = calmMotion ? 0 : -now / 50 / kk; g.lineWidth = 2.6 / kk; g.strokeStyle = '#B8322A'; g.stroke(godLineP); g.setLineDash([]); }
      g.restore();
    }
    // удар метеорита: вспышка, ударная волна и обломки
    if (metAt) {
      const a = (now - metAt.t) / 1700, e = metAt.g; if (a >= 1) metAt = null; else {
        any = true; const [x, y] = xyOf(e.i), px = sx(x + S / 2), py = sy(y + S / 2), R = Math.max(30, MET_R[e.a - 1] * S * k()); g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (!calmMotion && a < 0.16) { g.globalAlpha = 1 - a / 0.16; g.fillStyle = '#FFF4CE'; g.fillRect(0, 0, CW, CH); }
        const q = 1 - (1 - a) * (1 - a); g.globalAlpha = 1 - a; g.lineWidth = 10 * (1 - a) + 2; g.strokeStyle = '#E8781E'; g.beginPath(); g.arc(px, py, R * (0.3 + 1.5 * q), 0, 6.29); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#7A1E10'; g.beginPath(); g.arc(px, py, R * (0.2 + 1.1 * q), 0, 6.29); g.stroke();
        if (!calmMotion) for (let z = 0; z < 26; z++) { const f = Math.abs(Math.sin(z * 91.7 + e.id) * 43758.5) % 1, an = z / 26 * 6.283 + f, v = R * (0.6 + 1.3 * f) * q, s = (4 + 7 * f) * (1 - a * 0.6); g.fillStyle = ['#E8781E', '#5B4636', '#F2B632', '#7A1E10'][z & 3]; g.fillRect(px + Math.cos(an) * v - s / 2, py + Math.sin(an) * v + 60 * a * a - s / 2, s, s); }
        g.restore();
      }
    }
    if (GF.arm) { any = drawGodPlan(g, kk, cp, now) || any; }
    if (any) req();
  }
  // ---------- «Натиск», силы дня, поход и альбом: показ ----------
  const funOn = () => { if (!rdLive() || !dir2() || !evOn(timeNow())) return null; const p = players.get(myPid); return p && !p.obs ? p : null; };
  const nowAbs = () => season.start + timeNow();
  // ---- множитель: только икс и полоса до следующей ступени, без надписей, на свободном месте экрана (Артур 28.12), огненный след за ударами, рамка на ×5 ----
  let cboL = -1, cboN = 0; const TRAIL = [];
  function trailAdd(L) { const p = funOn(); if (!p || !L.length) return; const l = cbAt(p, nowAbs()).l, t = performance.now(); for (const i of L.slice(0, 40)) TRAIL.push({ i, t, l }); if (TRAIL.length > 160) TRAIL.splice(0, TRAIL.length - 160); renderCbo(); req(); }
  function renderCbo() {
    const el = $('#cbo'); if (!el) return; const p = funOn(), a = p ? cbAt(p, nowAbs()) : null, on = !!a && a.n >= 3 && a.left > 0 && !crBusy(), b = el.querySelector('b'), bar = el.querySelector('.cb');
    if (!on) { if (!el.hidden && !el.classList.contains('bye')) { el.classList.remove('low'); el.classList.add('bye'); setTimeout(() => { if (el.classList.contains('bye')) { el.hidden = true; el.classList.remove('bye'); } }, 260); } cboL = -1; cboN = 0; stage.classList.remove('onfire'); return; }
    const l = a.l, nx = CB[l + 1], w = nx ? Math.max(4, (a.n - CB[l][0]) / (nx[0] - CB[l][0]) * 100) : 100, was = cboL; el.classList.remove('bye'); el.hidden = false;
    if (l !== was) {
      el.dataset.l = l; b.textContent = '×' + String(CB[l][1]).replace('.', LANG === 'en' ? '.' : ',');
      if (l > was && l > 0) {
        if (!calmMotion) { b.animate([{ transform: 'scale(.4) rotate(-14deg)' }, { transform: 'scale(' + (l === 4 ? 2 : 1.65) + ') rotate(8deg)', offset: 0.4 }, { transform: 'scale(.9) rotate(-3deg)', offset: 0.7 }, { transform: 'none' }], { duration: l === 4 ? 700 : 480, easing: 'ease-out' }); cboSpark(el, 8 + l * 4, 1); }
        if (!document.hidden) { tone(520 + l * 130, 0.07, { g: 0.1 }); tone(780 + l * 160, 0.12, { g: 0.1, at: 0.08 }); if (l === 4 && navigator.vibrate) try { navigator.vibrate([40, 30, 80]); } catch (e) { /* */ } }
        if (l === 1) hintOnce('cbo', T('Натиск: бери клетки с паузами не дольше 10 секунд и получай до 5 раз больше опыта и жетонов.'), 8000);
        bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = '';
      } else if (l < was && !calmMotion) b.animate([{ transform: 'translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-in' });
    } else if (a.n > cboN && !calmMotion) b.animate([{ transform: 'scale(1.22)' }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
    if (l === 4 && !calmMotion) cboSpark(el, 1, 0);
    cboL = l; cboN = a.n; bar.style.width = w.toFixed(1) + '%'; el.classList.toggle('low', a.left < 3500); stage.classList.toggle('onfire', l === 4);
  }
  // квадратные искры: при новой ступени разлетаются, на ×5 поднимаются от числа
  function cboSpark(el, n, burst) {
    if (el.querySelectorAll('u').length > 40) return;
    for (let k = 0; k < n; k++) {
      const u = document.createElement('u'), a = burst ? Math.PI * 2 * (k + Math.random()) / n : -Math.PI / 2 + (Math.random() - 0.5) * 0.9, d = burst ? 26 + Math.random() * 30 : 24 + Math.random() * 14; el.prepend(u);
      const x = burst ? 0 : (Math.random() - 0.5) * 30; u.animate([{ transform: 'translate(' + x + 'px,0)', opacity: 1 }, { transform: 'translate(' + (x + Math.cos(a) * d) + 'px,' + (Math.sin(a) * d) + 'px) rotate(90deg) scale(.2)', opacity: 0 }], { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.1,.7,.4,1)' }).onfinish = () => u.remove();
    }
  }
  setInterval(() => { if (!document.hidden) renderCbo(); }, 200);
  function drawTrail(g, kk) {
    if (!TRAIL.length) return; const now = performance.now(); let any = false;
    for (let q = TRAIL.length - 1; q >= 0; q--) if (now - TRAIL[q].t > 4200) TRAIL.splice(q, 1);
    g.save(); for (const e of TRAIL) { if (!inView(e.i)) continue; const a = 1 - (now - e.t) / 4200, [x, y] = xyOf(e.i), f = calmMotion ? 0.8 : 0.75 + 0.25 * Math.sin(now / 70 + e.i * 1.7), l = Math.max(0, e.l); any = true;
      g.fillStyle = 'rgba(' + ['255,214,120', '255,170,60', '255,130,30', '255,90,20', '255,60,10'][l] + ',' + (a * f * (0.32 + 0.1 * l)).toFixed(3) + ')'; g.fillRect(x, y, S, S);
      if (l >= 2 && a > 0.45) { const m = S * 0.26; g.fillStyle = 'rgba(255,244,190,' + ((a - 0.45) * f).toFixed(3) + ')'; g.fillRect(x + m, y + m, S - 2 * m, S - 2 * m); } }
    g.restore(); if (any && !calmMotion) req(); else if (any) setTimeout(req, 300);
  }
  // рекорды сезона: сколько клеток подряд; создатель и скрытые игроки не в счёт
  function cbTop() {
    if (!dir2() || !evOn(timeNow())) return ''; const L = [...players.values()].filter(p => p.cb && p.cb.best >= 10 && !isBoss(p.u) && !isHiddenU(p.u)).sort((a, b) => b.cb.best - a.cb.best || (a.u < b.u ? -1 : 1)).slice(0, 5);
    return '<div class="box"><h3>' + esc(T('Рекорды натиска')) + '</h3>' + (L.length ? L.map((p, k) => '<div class="rw"><span>' + (k + 1) + '. ' + flagImg(p.ci, 10) + nameHtml(p.u) + '</span><b>' + esc(cellsN(p.cb.best)) + '</b></div>').join('') : '<p class="mute" style="margin:0">' + esc(T('Пока никто не взял 10 клеток подряд с паузами не дольше 10 секунд.')) + '</p>') + '</div>';
  }
  // ---- силы дня ----
  const ORDN = n => LANG === 'en' ? n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th') : String(n);
  const PKT = {
    bom: [T('Тяжёлый снаряд'), l => T('Каждый ') + ORDN([10, 8, 6][l - 1]) + T('-й удар бьёт сразу по участку 3×3, бомба не тратится'), '<circle cx="10" cy="14" r="7"/><path d="M15 9l3-3M17 3v3h3"/>'],
    siege: [T('Осадные орудия'), l => T('По городам и столицам удар считается за ') + (l + 1), '<path d="M3 20h18M5 20v-8h4v8M15 20v-8h4v8M9 14h6M4 12l3-4 3 4M14 12l3-4 3 4"/>'],
    dbl: [T('Двойной удар'), l => T('Шанс ') + [20, 35, 50][l - 1] + T('%, что удар считается за два'), '<path d="M4 6l7 6-7 6M12 6l7 6-7 6"/>'],
    pan: [T('Паника'), l => T('Взял клетку — соседние клетки врага вдвое слабее на ') + [15, 25, 40][l - 1] + T(' секунд'), '<path d="M12 3v11M12 18.500v.5M4 21l8-18 8 18z"/>'],
    ret: [T('Трофейный паёк'), l => T('Каждая ') + ORDN([8, 6, 4][l - 1]) + T('-я взятая клетка возвращает 1 энергию'), '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>'],
    shd: [T('Сапёры'), l => T('Каждая ') + ORDN([14, 10, 7][l - 1]) + T('-я взятая клетка ставит щит 3×3 на 10 минут'), '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/>'],
    cool: [T('Хладнокровие'), l => T('Натиск держится без ударов ') + (10 + 5 * l) + T(' секунд'), '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>'],
    rat: [T('Сухпаёк'), () => T('+25 энергии сразу'), '<path d="M4 8h16v12H4zM8 8V5h8v3M8 13h8"/>'],
    bmb: [T('Склад бомб'), () => T('+2 бомбы сразу'), '<circle cx="8" cy="15" r="5"/><circle cx="16.500" cy="16" r="4"/><path d="M11 11l2-3"/>'],
    fst: [T('Второе дыхание'), () => T('5 минут энергия копится в 2 раза быстрее'), '<path d="M3 12h4l3-7 4 14 3-7h4"/>'],
    tok: [T('Казна полка'), () => T('+12 жетонов сразу'), '<circle cx="12" cy="12" r="8"/><path d="M12 7.500l1.400 3 3.200.4-2.400 2.200.7 3.200-2.900-1.600-2.900 1.600.7-3.200-2.400-2.200 3.200-.4z"/>']
  };
  const PKR = ['', 'I', 'II', 'III'], pkSvg = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + PKT[k][2] + '</svg>';
  const pkCard = p => { const k = p && p.pk; return k && k.c && pkOn(nowAbs()) && k.d === dayUTC(nowAbs()) ? k.c : null; };
  function pkHtml(p, c) {
    const k = p.pk; return evHead('p', T('Сила на сегодня'), T('Выбери одно из трёх'), 0) +
      '<div class="evo evp3">' + c.o.map((x, o) => { const l = (k.l[x] || 0) + 1; return '<button type="button" data-ev="p" data-o="' + (PK_I + c.id * 8 + o) + '"><b><span class="pki">' + pkSvg(x) + '</span>' + esc(PKT[x][0]) + (PK[x] > 1 && l > 1 ? ' ' + PKR[l] : '') + '</b><span><i class="p">' + esc(PKT[x][1](l)) + '</i></span></button>'; }).join('') + '</div>' +
      '<p class="evl">' + esc(T('Один выбор в день. Сила действует до 00:00 UTC')) + '</p>';
  }
  let pkSeen = 0;
  function pkTick() {
    const p = funOn(), r = p && p.pk && p.pk.r; if (!r || r.id === pkSeen) return; const was = pkSeen; pkSeen = r.id; if (!was && timeNow() - r.t > 8000) return;
    stamp(PKT[r.k][0] + (r.l > 1 ? ' ' + PKR[r.l] : ''), PKT[r.k][1](r.l)); jingle('city-won'); renderEnergy();
  }
  function pkBox() {
    const p = funOn(); if (!p || nowAbs() < PK_T1) return ''; const k = p.pk && p.pk.d === dayUTC(nowAbs()) ? p.pk : { n: 0, w: 0, l: {} }, nx = PK_AT[0], lf = Math.max(0, nx - k.w), L = Object.keys(k.l);
    return '<div class="box"><h3>' + esc(T('Сила на сегодня')) + '</h3><p class="mute" style="margin:0 0 6px;font-size:13px">' + esc(T('Возьми 40 клеток — игра предложит три силы, выбираешь одну. Один выбор в день, новый — после 00:00 UTC.')) + '</p>' +
      (L.length ? '<ul class="pkl">' + L.map(x => '<li><span class="pki">' + pkSvg(x) + '</span><span><b>' + esc(PKT[x][0]) + (k.l[x] > 1 ? ' ' + PKR[k.l[x]] : '') + '</b><small>' + esc(PKT[x][1](k.l[x])) + '</small></span></li>').join('') + '</ul>' : '') +
      (k.c ? '<button type="button" class="btn gold" data-fun="pk">' + esc(T('Выбрать силу')) + '</button>' : k.n ? '' : '<div class="xpbar" role="img" aria-label="' + esc(T('До выбора силы: ') + lf) + '"><i style="width:' + Math.round(Math.min(1, k.w / nx) * 100) + '%"></i></div><div class="qs"><span class="mute">' + esc(T('До выбора силы: ') + cellsN(lf)) + '</span></div>') + '</div>';
  }
  // ---- окно в стиле подарка: заголовок, текст, кнопки ----
  function funBox(cls, html, act) {
    const old = document.getElementById('giftbox'); if (old) return null; const el = document.createElement('div'), back = document.activeElement; el.id = 'giftbox'; el.className = 'fun ' + cls; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="pinc"><button type="button" class="fnx" data-fb="x" aria-label="' + esc(T('Закрыть')) + '">×</button>' + html + '</div>';
    const close = () => { el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    el.addEventListener('click', e => { const b = e.target.closest('[data-fb]'); if (e.target === el || b && b.dataset.fb === 'x') { close(); return; } if (b && !b.disabled && act(b) !== false) close(); });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    document.body.appendChild(el); const f = el.querySelector('.pinc [data-fb]:not(.fnx)') || el.querySelector('.fnx'); f.focus({ preventScroll: true }); return el;
  }
  // ---------- «Поход»: маршрут к далёкому городу; на каждой четверти — забрать награду или идти дальше за двойной ----------
  // Живёт в обозе игрока и карту не меняет: клетки маршрута берутся обычными ударами. До трёх походов в день.
  const MR_B = [[8, 14, 8, [2, 4, 8, 14], ''], [15, 27, 15, [3, 6, 12, 22], 'c'], [28, 48, 25, [4, 8, 16, 32], 'r']], MR_DAY = 3;
  const mrB = () => { if (!B) return null; if (!B.mr || typeof B.mr !== 'object') B.mr = { d: '', n: 0, a: null, w: 0 }; if (B.mr.d !== today()) { B.mr.d = today(); B.mr.n = 0; } return B.mr; };
  const mrNow = () => { const m = mrB(); return m && m.a && m.a.s === season.start && m.a.me === me ? m.a : null; };
  const mrCity = q => cities.find(x => x.ru === q.g) || { n: q.g };
  function mrGoals() {
    const D = new Int16Array(own.length).fill(-1), P = new Int32Array(own.length).fill(-1), Q = []; for (const i of cellsOf[me]) { D[i] = 0; Q.push(i); }
    for (let k = 0; k < Q.length; k++) { const i = Q[k], d = D[i]; if (d >= 48) break; const go = n => { if (D[n] < 0 && land(own[n]) && own[n] !== GRAY && C[own[n]]) { D[n] = d + 1; P[n] = i; Q.push(n); } }; for (const n of nbs(i)) go(n); const l = portOf.get(i); if (l) for (const x of l) for (const n of x.to.cells) go(n); }
    const out = [];
    MR_B.forEach(([a, b], z) => {
      const L = []; for (const c of cities) { const i = Math.floor(c.y / S) * COLS + Math.floor(c.x / S); if (D[i] >= a && D[i] <= b && own[i] !== me) L.push([c.cap ? 1 : 0, c.pop || 0, c, i]); }
      if (!L.length) return; L.sort((x, y) => y[0] - x[0] || y[1] - x[1]); const x = L[(Math.random() * Math.min(5, L.length)) | 0], path = []; for (let i = x[3]; i >= 0 && D[i] > 0; i = P[i]) path.push(i); out.push({ z, g: x[2].ru, c: x[3], n: x[2].n, v: own[x[3]], path: path.reverse() });
    });
    return out;
  }
  const mrTok = n => n + ' ' + plural(n, T('жетон'), T('жетона'), T('жетонов')), mrBox = z => MR_B[z][4] === 'r' ? T(' и редкий ящик') : MR_B[z][4] === 'c' ? T(' и обычный ящик') : '';
  function mrOpen() {
    const p = funOn(), m = mrB(); if (!p || !m || !bagReady) { toast(T('Поход откроется, когда ты в игре за страну')); return; }
    const a = mrNow(); if (a) { gotoCell(a.path[Math.min(a.v, a.path.length - 1)], false); return; }
    if (m.n >= MR_DAY) { toast(T('Сегодня три похода уже было. Новые — после 00:00 UTC')); return; }
    const G = mrGoals(); if (!G.length) { toast(T('Рядом нет подходящих городов')); return; }
    funBox('march', '<h2>' + esc(T('Поход')) + '</h2><p>' + esc(T('Выбери город. На каждой четверти пути можно забрать награду или идти дальше за двойной. Не успел — накопленное сгорает.')) + '</p><div class="mrl">' + G.map((q, k) => '<button type="button" data-fb="go" data-k="' + k + '"><span class="mrn">' + flagImg(q.v, 14) + '<b>' + esc(q.n) + '</b> <small>' + esc(C[q.v].n) + '</small></span><span>' + esc(cellsN(q.path.length) + ' · ' + MR_B[q.z][2] + ' ' + T('мин')) + '</span><em>' + esc(T('награда до ') + mrTok(MR_B[q.z][3][3]) + mrBox(q.z)) + '</em></button>').join('') + '</div><p class="mute">' + esc(T('Осталось походов сегодня: ') + (MR_DAY - m.n)) + '</p>',
      b => { const q = G[+b.dataset.k]; m.n++; m.a = { s: season.start, me, g: q.g, z: q.z, path: q.path, v: 0, q: 0, pot: 0, till: Date.now() + MR_B[q.z][2] * 60000 }; bagTouch(); stamp(T('Поход на ') + q.n, cellsN(q.path.length) + ' · ' + MR_B[q.z][2] + ' ' + T('мин')); jingle('storm'); gotoCell(q.path[Math.min(2, q.path.length - 1)], false); mrTick(); renderRaid(); req(); });
  }
  let mrAsk = 0;
  function mrTake() { const m = mrB(), a = mrNow(); if (!a || !a.pot) return; const n = a.pot; m.a = null; mrAsk = 0; earn(n); bagTouch(); stamp(T('Награда за поход'), '+' + mrTok(n)); jingle('city-won'); renderEv(); renderRaid(); req(); }
  function mrTick() {
    if (!B || !bagReady || !season || liveLoading) return; const m = mrB(); if (!m.a) return; const a = m.a;
    if (a.s !== season.start || me && a.me !== me || sealed) { m.a = null; mrAsk = 0; bagTouch(); return; }
    if (!funOn()) return;
    if (Date.now() >= a.till) { m.a = null; mrAsk = 0; bagTouch(); stamp(T('Поход сорвался'), a.pot ? T('сгорело ') + mrTok(a.pot) : T('время вышло'), true); jingle('city-lost'); renderEv(); renderRaid(); req(); return; }
    const v0 = a.v; while (a.v < a.path.length && own[a.path[a.v]] === me) a.v++; if (a.v === v0) return;
    const q = Math.min(4, Math.floor(a.v / a.path.length * 4 + 1e-9)); bagTouch(); req();
    if (q <= a.q) return; a.q = q; a.pot = MR_B[a.z][3][q - 1];
    if (q >= 4) { const bx = MR_B[a.z][4], n = a.pot; m.a = null; m.w = (m.w || 0) + 1; mrAsk = 0; earn(n); if (bx) { B.ch[bx]++; setTimeout(() => crateFall(bx), 1500); } bagTouch(); stamp(T('Поход завершён!'), mrCity(a).n + ' · +' + mrTok(n) + mrBox(a.z)); jingle('city-won'); if (!calm() && FX.cv == null) partyShort(); }
    else { mrAsk = q; if (!document.hidden) { tone(660, 0.08, { g: 0.1 }); tone(880, 0.12, { g: 0.1, at: 0.1 }); } }
    renderEv(); renderRaid();
  }
  setInterval(mrTick, 700);
  const mrCard = () => { const a = mrAsk ? mrNow() : null; return a && a.pot ? a : null; };
  function mrHtml(a) {
    const n = MR_B[a.z][3][a.q]; return evHead('m', T('Поход: ') + mrCity(a).n, [T('Четверть пути!'), T('Половина пути!'), T('Почти у цели!')][a.q - 1], 0) + '<div class="evo evw"><button type="button" data-ev="mt"><b>' + esc(T('Забрать ') + mrTok(a.pot)) + '</b><span><i>' + esc(T('поход закончится')) + '</i></span></button><button type="button" data-ev="mg"><b>' + esc(T('Дальше за ') + mrTok(n) + (a.q === 3 ? mrBox(a.z) : '')) + '</b><span><i class="p">' + esc(T('осталось ') + cellsN(Math.max(1, Math.ceil((a.q + 1) / 4 * a.path.length) - a.v)) + T(' до следующей награды')) + '</i></span></button></div><p class="evl">' + esc(T('Не дойдёшь за время — накопленное сгорит')) + '</p>';
  }
  function drawMarch(g, kk, cp) {
    if (!season || !B || !B.mr || !B.mr.a || !funOn()) return; const a = mrNow(); if (!a) return; const L = a.path, now = performance.now(), px = i => { const [x, y] = xyOf(i); return [x + S / 2, y + S / 2]; };
    g.save(); g.lineJoin = g.lineCap = 'round';
    const line = (from, to) => { g.beginPath(); let last = null; for (let k = Math.max(0, from); k <= to && k < L.length; k++) { const q = px(L[k]); if (!last || Math.abs(q[0] - last[0]) > COLS * S / 2) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]); last = q; } };
    if (a.v > 0) { line(0, a.v); g.lineWidth = 7 / kk; g.strokeStyle = 'rgba(251,248,238,.9)'; g.stroke(); g.lineWidth = 4 / kk; g.strokeStyle = '#2F7D4F'; g.stroke(); }
    line(a.v - 1, L.length - 1); g.lineWidth = 7 / kk; g.strokeStyle = 'rgba(251,248,238,.92)'; g.stroke(); g.setLineDash([9 / kk, 7 / kk]); g.lineDashOffset = calmMotion ? 0 : -now / 45 / kk; g.lineWidth = 4 / kk; g.strokeStyle = '#B06A00'; g.stroke(); g.setLineDash([]);
    for (let q = 1; q < 4; q++) { const i = L[Math.ceil(q / 4 * L.length) - 1]; if (i == null) continue; const [x, y] = px(i); g.beginPath(); g.arc(x, y, 5.5 / kk, 0, 6.29); g.fillStyle = a.q >= q ? '#2F7D4F' : '#F2B632'; g.fill(); g.lineWidth = 2 / kk; g.strokeStyle = '#1D2224'; g.stroke(); }
    // флаг у цели
    const [x, y] = px(L[L.length - 1]); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(sx(x), sy(y)); g.lineWidth = 5; g.strokeStyle = 'rgba(251,248,238,.95)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -30); g.stroke(); g.lineWidth = 2.4; g.strokeStyle = '#1D2224'; g.stroke(); const w = calmMotion ? 0 : Math.sin(now / 240) * 2; g.beginPath(); g.moveTo(1, -30); g.quadraticCurveTo(10, -33 + w, 20, -28 + w); g.lineTo(20, -16 + w); g.quadraticCurveTo(10, -21 + w, 1, -17); g.closePath(); g.fillStyle = '#B8322A'; g.fill(); g.lineWidth = 1.6; g.stroke(); g.restore();
    if (!calmMotion) req();
  }
  // ---------- альбом трофеев: взял город чужой страны — получил карточку с её достопримечательностью ----------
  const AL_SETS = [
    ['med', T('Средиземноморье'), T('Хозяин Средиземноморья'), 'ITA GRC EGY TUR ESP FRA'], ['silk', T('Шёлковый путь'), T('Купец Шёлкового пути'), 'ARM GEO AZE IRN KAZ UZB'], ['east', T('Восточная Европа'), T('Гроза Восточной Европы'), 'RUS UKR BLR POL ROU SRB'],
    ['west', T('Западная и Центральная Европа'), T('Покоритель Запада'), 'GBR NLD DEU CHE PRT CZE HUN'], ['north', T('Север'), T('Конунг Севера'), 'FIN SWE NOR EST'], ['sand', T('Аравия и Левант'), T('Повелитель пустыни'), 'SAU ARE IRQ ISR JOR'],
    ['asia', T('Восток'), T('Дракон Востока'), 'IND CHN JPN KOR THA KHM'], ['amer', T('Америка'), T('Покоритель Америки'), 'USA CAN MEX PER CUB BRA'], ['south', T('Южный Крест'), T('Капитан Южного Креста'), 'ZAF AUS ARG CHL']].map(q => ({ k: q[0], n: q[1], t: q[2], c: q[3].split(' ') }));
  const AL_ALL = AL_SETS.flatMap(q => q.c), alBg = new Map(); for (let k = LK.SIGHT; k < LK.BG.length; k++) alBg.set(LK.BG[k][3], k);
  const alHas = (u, id) => u === uid && B && B.al && B.al[id] || (players.get(safeId(u)) && players.get(safeId(u)).al || []).some(c => C[c] && C[c].id === id);
  const alDone = u => AL_SETS.filter(q => q.c.every(id => alHas(u, id))), alN = u => AL_ALL.filter(id => alHas(u, id)).length;
  const alName = id => { const k = alBg.get(id); return k == null ? id : LK.BG[k][LI]; };
  // титул: весь альбом, иначе последний собранный набор; считается по журналу сезона, поэтому виден всем
  const alTitle = u => { const L = alDone(u); return L.length === AL_SETS.length ? T('Император мира') : L.length ? L[L.length - 1].t : ''; };
  let alFirst = true;
  function alTick() {
    const p = LIVE && season && !liveLoading && bagReady && B ? players.get(myPid) : null; if (!p || !p.al || !dir2() || !evOn(timeNow())) return; if (!B.al || typeof B.al !== 'object') B.al = {}; if (!Array.isArray(B.als)) B.als = [];
    const neu = p.al.map(c => C[c] && C[c].id).filter(id => id && alBg.has(id) && !B.al[id]); if (!neu.length && !alFirst) return; const was = alFirst; alFirst = false;
    for (const id of neu) B.al[id] = today(); if (neu.length) bagTouch();
    if (neu.length === 1 && !was) alPop(neu[0]); else if (neu.length) stamp(T('Альбом трофеев'), T('уже собрано ') + alN(uid) + T(' из ') + AL_ALL.length);
    const got = AL_SETS.filter(q => !B.als.includes(q.k) && q.c.every(id => B.al[id])); if (!got.length) return;
    for (const q of got) { B.als.push(q.k); earn(15); B.ch.r++; } bagTouch();
    setTimeout(() => { stamp(got.length > 1 ? T('Наборов собрано: ') + got.length : T('Набор собран: ') + got[0].n, (got.length > 1 ? '' : got[0].t + ' · ') + '+' + mrTok(15 * got.length) + ' · ' + T('редкий ящик') + (got.length > 1 ? ' × ' + got.length : '')); jingle('city-won'); crateFall('r'); }, 3200);
  }
  setInterval(alTick, 1500);
  let alPopT = 0;
  function alPop(id) {
    const el = $('#trof'), k = alBg.get(id), st1 = AL_SETS.find(q => q.c.includes(id)); if (!el || k == null || document.hidden) return;
    el.innerHTML = '<img src="' + LK.bgUrl(k) + '" alt=""><span><small>' + esc(T('Новый трофей · ') + st1.n + ' ' + st1.c.filter(x => B.al[x]).length + '/' + st1.c.length) + '</small><b>' + esc(alName(id)) + '</b></span>';
    el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); clearTimeout(alPopT); alPopT = setTimeout(() => { el.hidden = true; }, 5200); jingle('city-won');
  }
  function alOpen() {
    const n = alN(uid); funBox('album', '<h2>' + esc(T('Альбом трофеев')) + '</h2><p>' + esc(T('Возьми любой город на родной земле страны — получишь её карточку. Собранный набор даёт титул и рамку в профиле, 15 жетонов и редкий ящик.')) + '</p><p class="aln"><b>' + n + '</b> ' + esc(T('из ') + AL_ALL.length) + '</p><div class="als">' +
      AL_SETS.map(q => { const h = q.c.filter(id => alHas(uid, id)).length, ok = h === q.c.length; return '<section class="' + (ok ? 'ok' : '') + '"><h3>' + esc(q.n) + ' <i>' + h + '/' + q.c.length + '</i></h3><small>' + esc((ok ? T('Титул получен: ') : T('Титул: ')) + q.t) + '</small><div class="alg">' + q.c.map(id => { const c = C.findIndex(x => x && x.id === id), y = alHas(uid, id); return '<figure class="' + (y ? '' : 'no') + '"><img src="' + LK.bgUrl(alBg.get(id)) + '" alt=""><figcaption>' + (c > 0 ? flagImg(c, 11) : '') + esc(y ? alName(id) : c > 0 ? C[c].n : id) + '</figcaption></figure>'; }).join('') + '</div></section>'; }).join('') + '</div>', () => false);
  }
  const alBox = () => funOn() ? '<div class="box"><h3>' + esc(T('Альбом трофеев')) + '</h3><p class="mute" style="margin:0 0 6px;font-size:13px">' + esc(T('Карточки достопримечательностей за взятые города: ') + alN(uid) + T(' из ') + AL_ALL.length + T('. Наборов собрано: ') + alDone(uid).length + T(' из ') + AL_SETS.length + '.') + '</p><button type="button" class="btn gold" data-fun="al">' + esc(T('Открыть альбом')) + '</button></div>' : '';
  const mrQuest = () => { const p = funOn(), m = p && mrB(); if (!m) return ''; const a = mrNow(); return '<div class="box"><h3>' + esc(T('Поход')) + '</h3><p class="mute" style="margin:0 0 6px;font-size:13px">' + esc(a ? mrCity(a).n + ': ' + a.v + T(' из ') + a.path.length + (a.pot ? T(' · в запасе ') + mrTok(a.pot) : '') : T('Дойди до далёкого города за отведённое время. Чем дальше, тем больше награда, но её можно и потерять.')) + '</p><button type="button" class="btn gold" data-fun="mr"' + (!a && m.n >= MR_DAY ? ' disabled' : '') + '>' + esc(a ? T('Показать маршрут') : m.n >= MR_DAY ? T('На сегодня всё') : T('Выбрать цель · осталось ') + (MR_DAY - m.n)) + '</button></div>'; };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-fun]'); if (!b || b.disabled) return; e.preventDefault(); const k = b.dataset.fun;
    if (k === 'al') { alOpen(); return; } if (innerWidth <= 760 && panel) openPanel(panel); closeMenus(); if (k === 'mr') mrOpen(); if (k === 'pk') { EV.off = '-'; renderEv(); }
  });
  // строки над панелью: поход и невыбранная сила
  function funRows() {
    const p = funOn(); if (!p) return []; const L = [], m = mrB(), a = mrNow(), c = pkCard(p);
    if (a) L.push({ k: 'ev', id: 'mar', ph: 'q' + a.q, ic: 'mar', fl: '', b: T('Поход: ') + mrCity(a).n, p: T('пройдено ') + a.v + T(' из ') + a.path.length + (a.pot ? T(' · в запасе ') + mrTok(a.pot) : ''), at: a.till - season.start, i: a.path[Math.min(a.v, a.path.length - 1)], act: a.pot ? 'take' : '', al: a.pot ? T('Забрать ') + mrTok(a.pot) : '' });
    if (c && EV.off === 'p' + c.id) L.push({ k: 'ev', id: 'pk', ph: 'on', ic: 'pk', fl: '', b: T('Выбери силу'), p: '', at: 0, tx: LANG === 'en' ? 'Power' : 'Сила', i: -1, now: 'pk' });
    if (!a && m && m.n < MR_DAY && p.stats.painted >= 20 && $('#onb').hidden) L.push({ k: 'ev', id: 'mr0', ph: 'on', ic: 'mar', fl: '', b: T('Поход'), p: '', at: 0, tx: LANG === 'en' ? 'March' : 'Поход', i: -1, now: 'mr' });
    return L;
  }
  // ---------- Новый год: ёлки у столиц, подарки, салют в полночь ----------
  const NY_ART = ['......y......', '.....yyy.....', '......g......', '.....gGg.....', '....gGrGg....', '...ggGGGgg...', '.....gGg.....', '....gGGyg....', '...gGrGGGg...', '..ggGGGGGgg..', '....gGGGg....', '...gGGrGGg...', '..gyGGGGGrg..', '.ggGGGyGGGgg.', '.....bbb.....', '.....bbb.....']; let nySp = null;
  const nyShown = () => !!season && nyOn(Date.now());
  function nySprite() { if (nySp) return nySp; const q = 3, c = document.createElement('canvas'); c.width = 15 * q; c.height = 18 * q; const g = c.getContext('2d'); g.fillStyle = '#FBF8EE'; NY_ART.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') g.fillRect(x * q, y * q, 3 * q, 3 * q); })); NY_ART.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = { y: '#F2B632', g: '#1E5B35', G: '#2F7D4F', r: '#D23A2E', b: '#5B3A22' }[ch]; g.fillRect((x + 1) * q, (y + 1) * q, q, q); } })); return nySp = c; }
  function drawTrees(g, cp) {
    if (!nyShown() || cp < 2.2) return; const c = nySprite(), z = cp > 9 ? 0.85 : 0.62, w = c.width * z, h = c.height * z; g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false;
    for (const q of caps) { if (!inView(q.core)) continue; const [x, y] = xyOf(q.core), X = Math.round(sx(x + S / 2) - w - 4), Y = Math.round(sy(y + S / 2) - h + 6); g.drawImage(c, X, Y, w, h); if (!calmMotion && ((performance.now() / 600 | 0) + q.ci) % 3 === 0) { g.fillStyle = '#FFF4CE'; g.fillRect(X + w * 0.5 - 1.5, Y + 1, 3, 3); } }
    g.restore();
  }
  setInterval(() => { if (nyShown() && !document.hidden) req(); }, 600);
  // короткий салют поверх карты: конец похода и полночь Нового года. Нажатия проходят сквозь него
  function partyShort(ms = 2600, title) {
    if (OPN || CER || FX.cv) return; const el = document.createElement('div'); el.id = 'nyx'; el.setAttribute('aria-live', 'polite'); el.innerHTML = '<canvas class="cfx" aria-hidden="true"></canvas>' + (title ? '<p><b>' + esc(title[0]) + '</b><span>' + esc(title[1]) + '</span></p>' : ''); stage.appendChild(el); fxInit(el.querySelector('canvas'));
    const col = [['#F2B632', '#B8322A', '#2457A6'], ['#2E7D4F', '#F2B632', '#FBF8EE'], ['#5A3E9E', '#D23A2E', '#F2B632']], go = () => { if (!el.isConnected || FX.cv !== el.querySelector('canvas')) return; fxBurst(FX.w * (0.15 + 0.7 * Math.random()), FX.h * (0.12 + 0.34 * Math.random()), col[(Math.random() * 3) | 0]); };
    if (title) fxConfetti(innerWidth < 700 ? 70 : 140); go(); const iv = setInterval(go, title ? 420 : 520); setTimeout(() => { clearInterval(iv); el.classList.add('out'); }, ms); setTimeout(() => { if (FX.cv === el.querySelector('canvas')) fxStop(); el.remove(); }, ms + 1400);
  }
  let nyDone = false;
  function nyTick() {
    const force = /[?&]newyear=1/.test(location.search), at = new Date(2027, 0, 1).getTime(), now = Date.now(); if (nyDone || !force && !(now >= at && now < at + 12 * 36e5) || !LIVE || !season || liveLoading || !$('#load').hidden || document.hidden || crBusy() || OPN || opnWait || CER || lapse || panel || !$('#away').hidden || document.getElementById('giftbox') || document.getElementById('namebox')) return;
    nyDone = true; try { if (!force && localStorage.getItem('pixwar-ny27')) return; localStorage.setItem('pixwar-ny27', '1'); } catch (e) { /* */ }
    partyShort(9000, [T('С Новым 2027 годом!'), T('Счастья, побед и новых границ')]); SFX.fanfare();
  }
  setInterval(nyTick, 1000);
  let nyGot = 0;
  function nyPay() { const p = players.get(myPid), q = p && p.ny; if (!q || !q.t || q.t === nyGot) return; const was = nyGot; nyGot = q.t; if (!was && timeNow() - q.t > 8000) return; if (q.k === 'e' || q.k === 'b') { toast(T('Подарок: ') + (q.k === 'e' ? evMove(12) : T('+1 бомба')) + ' · ' + q.n + T(' из ') + NY_DAY + T(' за сегодня'), false, 3500); renderEnergy(); } }
  // ---------- «Режим бога»: вкладка владельца ----------
  const GF = { k: '', c: 0, i: -1, a: 2, m: 3, gt: 0, n: 20, x: '', y: '', arm: false, sure: 0 };
  const GOD_PT = { mut: 1, car: 1, merc: 1, met: 1, raid: 2 }; // 1 — только место на карте, 2 — место или страна из списка
  const GOD_DESC = { inf: T('Энергия не тратится, экран в золотой рамке.'), gift: T('Приходит сразу всем, кто играет в этом сезоне.'), raid: T('Соседи нападают на страну. Если её игроки в бою, удар придётся по их фронту.'), mut: T('Клетки падают с одного удара 3 минуты. Участникам опыт и жетоны.'), car: T('Ящики в земле страны. Кто взял клетку, тому и ящик, до трёх на игрока.'), merc: T('2 минуты отряд сам берёт клетки для страны, на земле которой стоит.'), met: T('Клетки в круге возвращаются тем, чьими были на старте. Погибшие страны оживают.'), hunt: T('Клетки выбранной страны дают тройной опыт.'), gold: T('Ящики у границ по всему миру. До трёх на игрока.'), say: T('Окно на экране у всех: и кто в игре, и кто зайдёт в ближайшие 10 минут.') };
  const godSize = { raid: [T('слабый'), T('средний'), T('сильный')], met: [T('малый'), T('средний'), T('огромный')], mut: ['15', '30', '60'], car: ['5', '10', '20'], merc: [T('слабые'), T('средние'), T('сильные')] };
  const godLate = () => season && timeNow() >= closedAt - GOD_LATE;
  // что заденет: считаем так же, как посчитает журнал
  function godPlan() {
    const i = GF.i, k = GF.k, cnt = L => { const m = new Map(); for (const c of L) m.set(c, (m.get(c) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }, names = L => L.slice(0, 4).map(([c, n]) => C[c].n + ' ' + n).join(', ') + (L.length > 4 ? '…' : '');
    if (GOD_PT[k] === 1 && !(i >= 0 && land(own[i]))) return null;
    if (k === 'met') { const L = metCells(i, GF.a), a = cnt(L.map(x => own[x])), b = cnt(L.map(x => orig[x])); return { cells: L, n: L.length, t: L.length ? T('Потеряют: ') + names(a) + '. ' + T('Получат: ') + names(b) : T('В круге все клетки и так у своих хозяев') }; }
    const c = GOD_PT[k] === 1 ? own[i] : GF.c, on = c ? [...players.values()].filter(p => p.ci === c && !p.obs).length : 0, now = c ? [...players.values()].filter(p => p.ci === c && onlineU.has(p.u)).length : 0, pl = c ? ' · ' + T('игроков: ') + on + (now ? T(', в игре: ') + now : '') : '';
    if (k === 'mut') { const L = dCity(i) ? [] : dBlob(i, c, [15, 30, 60][GF.a - 1]); return { cells: L, n: L.length, t: C[c].n + ' · ' + cellsN(L.length) + pl }; }
    if (k === 'car') { const L = godCrates(i, [5, 10, 20][GF.a - 1]); return { cells: L, n: L.length, t: C[c].n + ' · ' + T('ящиков: ') + L.length + pl }; }
    if (k === 'merc') return { cells: [i], n: 1, t: C[c].n + ' · ' + T('возьмёт до ') + cellsN([48, 96, 180][GF.a - 1]) + pl };
    if (k === 'raid') { if (!c) return null; const n = Math.max(3, Math.min([60, 150, 400][GF.a - 1], Math.round(cellsOf[c].length * [.02, .05, .1][GF.a - 1]))); return { cells: i >= 0 ? [i] : [], n: cellsOf[c].length, t: C[c].n + ' · ' + T('потеряет до ') + cellsN(n) + pl }; }
    const T1 = [...players.values()].filter(p => !GF.c || p.ci === GF.c), o1 = T1.filter(p => onlineU.has(p.u)).length;
    if (k === 'inf' || k === 'gift') return { n: T1.length, t: T('Получат игроков: ') + T1.length + T(', в игре: ') + o1 };
    if (k === 'hunt') { const L = GF.c || godLead(); return { n: 1, t: C[L].n + ' · ' + cellsN(cellsOf[L].length) }; }
    if (k === 'gold') return { n: 1, t: T('Около 30 ящиков по миру и по три у каждой страны с игроками') };
    return { n: GF.x.trim() || GF.y.trim() ? 1 : 0, t: '' };
  }
  function drawGodPlan(g, kk, cp, now) {
    const i = GF.i; if (!(i >= 0)) return false; const P = godPlan(); if (!P) return false; g.save(); if (P.cells && P.cells.length && GF.k !== 'merc' && GF.k !== 'raid') { rdFill(g, kk, P.cells, GF.k === 'met' ? '194,59,18' : '214,150,20', 0.34, cp >= 7); rdEdge(g, P.cells); g.lineWidth = 2 / kk; g.strokeStyle = GF.k === 'met' ? '#C23B12' : '#8A5A00'; g.stroke(); } g.restore();
    godRing(g, i, GF.k === 'met' ? MET_R[GF.a - 1] : 2.5, GF.k === 'met' ? '#C23B12' : '#2457A6', now, ''); return true;
  }
  const godSeg = (key, list, cur) => '<div class="gsg" role="group">' + list.map(([v, n]) => '<button type="button" data-god="' + key + '" data-v="' + v + '" aria-pressed="' + (String(v) === String(cur)) + '">' + esc(n) + '</button>').join('') + '</div>';
  function godForm() {
    const k = GF.k; if (!k) return ''; const lab = t => '<p class="gl">' + esc(t) + '</p>', live = c => { const n = [...players.values()].filter(p => p.ci === c && !p.obs).length; return n ? ' · ' + T('игроков: ') + n : ''; };
    const sel = (zero, all) => '<select id="godc" aria-label="' + esc(T('Страна')) + '"><option value="0">' + esc(zero) + '</option>' + C.slice(1).filter(c => c && cellsOf[c.i].length && (!all || true)).sort((a, b) => (live(b.i) ? 1 : 0) - (live(a.i) ? 1 : 0) || a.n.localeCompare(b.n, LANG)).map(c => '<option value="' + c.i + '"' + (c.i === GF.c ? ' selected' : '') + '>' + esc(c.n + live(c.i)) + '</option>').join('') + '</select>';
    let h = '<p class="mute gd">' + esc(GOD_DESC[k]) + '</p>';
    if (k === 'inf') h += lab(T('Кому')) + sel(T('Всем игрокам')) + lab(T('Минут')) + godSeg('m', [1, 2, 3, 5].map(v => [v, v]), GF.m);
    if (k === 'gift') h += lab(T('Кому')) + sel(T('Всем игрокам')) + lab(T('Что')) + godSeg('gt', [[0, T('Ходы')], [1, T('Жетоны')], [2, T('Обычный ящик')], [3, T('Редкий ящик')], [4, T('Генеральский')]], GF.gt) + lab(T('Сколько каждому')) + godSeg('n', (GF.gt > 1 ? [1, 2, 3] : GF.gt ? [50, 100, 250, 500] : [20, 50, 100, 200]).map(v => [v, v]), GF.n);
    if (k === 'hunt') h += lab(T('На кого')) + sel(T('Первая страна: ') + C[godLead()].n) + lab(T('Минут')) + godSeg('m', [5, 10, 15].map(v => [v, v]), GF.m);
    if (k === 'gold') h += lab(T('Минут')) + godSeg('m', [5, 10, 15].map(v => [v, v]), GF.m);
    if (k === 'say') h += '<label class="gl" for="godx">' + esc(T('Текст по-русски')) + '</label><textarea id="godx" maxlength="160" rows="2">' + esc(GF.x) + '</textarea><label class="gl" for="gody">' + esc(T('Текст по-английски')) + '</label><textarea id="gody" maxlength="160" rows="2">' + esc(GF.y) + '</textarea><p class="mute gd">' + esc(T('Если заполнить один, его увидят все.')) + '</p>';
    if (godSize[k]) h += lab(k === 'mut' ? T('Сколько клеток') : k === 'car' ? T('Сколько ящиков') : k === 'met' ? T('Размер') : T('Сила')) + godSeg('a', godSize[k].map((n, q) => [q + 1, n]), GF.a);
    if (k === 'raid') h += lab(T('На кого')) + sel(T('Выбери страну…'));
    const late = (k === 'met' || k === 'raid') && godLate(), P = GOD_PT[k] === 1 ? null : godPlan();
    if (late) return h + '<p class="warn">' + esc(T('В последние 6 часов сезона метеорит и набег выключены')) + '</p>';
    h += '<p class="gp" id="godp">' + esc(P ? P.t : '') + '</p><div class="gb">' + (GOD_PT[k] ? '<button type="button" class="btn' + (GOD_PT[k] === 1 ? ' gold' : '') + '" data-god="map">' + esc(T('Указать на карте')) + '</button>' : '') +
      (GOD_PT[k] === 1 ? '' : '<button type="button" class="btn gold" data-god="go"' + (P && P.n ? '' : ' disabled') + '>' + esc(GF.sure ? T('Точно? Нажми ещё раз') : k === 'gift' ? T('Подарить') : k === 'say' ? T('Отправить') : T('Запустить')) + '</button>') + '</div>';
    return h;
  }
  const godLine = g => (g.au ? T('само') + ' · ' : g.by ? T('купил ') + publicName(g.by) + ' · ' : '') + GODN[g.k] + ' · ' + (g.k === 'say' ? '«' + (g.x || g.y).slice(0, 40) + '»' : g.k === 'gift' ? g.m + ' ' + [T('ходов'), T('жетонов'), T('обычный ящик'), T('редкий ящик'), T('генеральский ящик')][g.a] + ' · ' + (g.c ? C[g.c].n : T('всем')) + ' · ' + T('игроков: ') + g.n : godWho(g) + (g.k === 'met' || g.k === 'raid' && !(g.fr && g.fr.length) || g.k === 'merc' || g.k === 'hunt' ? g.st === 'end' || g.st === 'on' ? ' · ' + cellsN(g.n) : '' : g.k === 'inf' ? ' · ' + g.m + ' ' + T('мин') : ''));
  function godActive() { const L = godLive(), t = timeNow(); return L.length ? L.map(g => '<div class="ga"><span class="ric">' + GOD_IC[g.k] + '</span><span><b>' + esc(godLine(g)) + '</b><i>' + esc((g.st === 'wait' ? T('начнётся через ') : T('ещё ')) + rdTime((g.st === 'wait' ? g.from : g.until) - t)) + '</i></span><button type="button" class="btn" data-god="stop" data-v="' + g.id + '">' + esc(g.st === 'wait' ? T('Отменить') : T('Остановить')) + '</button></div>').join('') : '<p class="mute" style="margin:0">' + esc(T('Сейчас ничего не идёт.')) + '</p>'; }
  // большие события, которые идут сами, пока кто-то играет
  function autoBox() {
    if (!dir2()) return ''; const t = timeNow(), m = Math.ceil((big.at - t) / 6e4), act = [...dir.values()].some(s => s.ph !== 'off' && s.hit >= 0 && t - s.hit <= D_IDLE);
    return '<div class="box god" id="autob"><h3>' + esc(T('События без тебя')) + '</h3><p class="mute" style="margin:0 0 8px;font-size:13px">' + esc(T('Раз в 10–15 минут, если кто-то играет: десант, метеорит, золотая лихорадка, охота или война ботов. Твои события идут первыми, эти подождут.')) + '</p><p style="margin:0 0 8px"><b>' +
      esc(big.off ? T('Выключены') : !act ? T('Ждут игроков: первое придёт через 4 минуты после их удара') : m > 0 ? T('Следующее примерно через ') + m + T(' мин') : T('Следующее вот-вот начнётся')) + '</b></p><button type="button" class="btn' + (big.off ? ' gold' : '') + '" data-god="auto" data-v="' + (big.off ? 0 : 1) + '">' + esc(big.off ? T('Включить') : T('Выключить')) + '</button></div>';
  }
  function godView() {
    if (!amOwner || !LIVE) return '<p class="mute">' + esc(T('Только для владельца карты.')) + '</p>';
    if (!season || !seasonActive() || liveLoading) return '<p class="mute">' + esc(T('События можно запускать, когда идёт сезон.')) + '</p>';
    const hm = t => new Date(season.start + t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }), S1 = { end: T('прошло'), stop: T('остановлено'), wait: T('ждёт'), on: T('идёт') };
    const log = gods.slice().reverse().slice(0, 25);
    return bossBox() + '<div class="box god"><h3>' + esc(T('Запустить событие')) + '</h3><div class="gk">' + GOD_T.map(k => '<button type="button" data-god="k" data-v="' + k + '" aria-pressed="' + (GF.k === k) + '"><span class="ric">' + GOD_IC[k] + '</span>' + esc(GODN[k]) + '</button>').join('') + '</div><div id="godf">' + godForm() + '</div></div>' +
      '<div class="box god"><h3>' + esc(T('Сейчас идёт')) + '</h3><div id="goda">' + godActive() + '</div></div>' + secBox() + landAdm() + autoBox() + atkBox() + revBox() + warBox() +
      '<div class="box god"><h3>' + esc(T('Журнал')) + '</h3>' + (log.length ? '<ul class="glog">' + log.map(g => '<li><time>' + hm(g.t) + '</time><span>' + esc(godLine(g)) + '</span><i>' + esc(S1[g.st]) + '</i></li>').join('') + '</ul>' : '<p class="mute" style="margin:0">' + esc(T('Пока ничего не запускал.')) + '</p>') + '</div>';
  }
  const godRedraw = () => { const f = $('#godf'); if (f) f.innerHTML = godForm(); };
  let godSureT = 0;
  function godFire(after) {
    if (!GF.sure) { GF.sure = 1; clearTimeout(godSureT); godSureT = setTimeout(() => { GF.sure = 0; godRedraw(); godBar(); }, 5000); return false; }
    GF.sure = 0; clearTimeout(godSureT); const k = GF.k, e = { k, c: GOD_PT[k] === 1 ? 0 : GF.c, i: GOD_PT[k] ? GF.i : -1, a: k === 'gift' ? GF.gt : GF.a, m: k === 'gift' ? GF.n : GF.m };
    if (k === 'say') Object.assign(e, { x: GF.x.trim(), y: GF.y.trim() });
    submit('god', e).then(ok => { if (ok !== true) return; flushTurns(); toast(k === 'gift' ? T('Подарок отправлен') : k === 'say' ? T('Сообщение отправлено') : T('Запущено: начнётся через минуту'), false, 4000); if (k === 'say') GF.x = GF.y = ''; GF.arm = false; GF.i = -1; godBar(); if (panel === 'god') renderPanel(); req(); });
    return true;
  }
  // полоса внизу карты, пока владелец выбирает место
  let godBarK = '';
  function godBar() {
    const el = $('#godbar'), P = GF.arm ? godPlan() : null, k = GF.k, h = !GF.arm ? '' : '<div class="gbh"><span class="ric">' + GOD_IC[k] + '</span><span><b>' + esc(GODN[k]) + '</b><i>' + esc(GF.i >= 0 && P ? P.t : T('Нажми на место на карте')) + '</i></span><button type="button" class="sdx" data-god="x" aria-label="' + esc(T('Закрыть')) + '">×</button></div>' + (godSize[k] ? godSeg('a', godSize[k].map((n, q) => [q + 1, n]), GF.a) : '') + '<div class="gb"><button type="button" class="btn" data-god="back">' + esc(T('Назад')) + '</button><button type="button" class="btn gold" data-god="go"' + (P && P.n && GF.i >= 0 ? '' : ' disabled') + '>' + esc(GF.sure ? T('Точно? Нажми ещё раз') : T('Запустить')) + '</button></div>';
    if (h === godBarK) return; godBarK = h; el.hidden = !h; el.innerHTML = h; stage.classList.toggle('godarm', GF.arm); document.body.classList.toggle('godarm', GF.arm);
  }
  function godPick(j) { if (!land(own[j])) { toast(T('Выбери клетку суши'), true); return; } GF.i = j; if (GF.k === 'raid') GF.c = own[j]; GF.sure = 0; godBar(); req(); }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-god]'); if (!b || !amOwner) return; const k = b.dataset.god, v = b.dataset.v; e.stopPropagation();
    if (k === 'k') { const w = GF.k; Object.assign(GF, { k: w === v ? '' : v, c: 0, i: -1, a: 2, m: v === 'inf' ? 1 : 10, gt: 0, n: 20, sure: 0 }); renderPanel(); }
    else if (k === 'a' || k === 'm' || k === 'gt' || k === 'n') { GF[k] = +v; if (k === 'gt') GF.n = +v > 1 ? 1 : +v ? 100 : 20; GF.sure = 0; godRedraw(); godBar(); req(); }
    else if (k === 'map') { GF.arm = true; GF.sure = 0; $('#toast').hidden = true; if (GF.k !== 'raid') GF.i = -1; panel = null; renderPanel(); clearTarget(); godBar(); req(); }
    else if (k === 'x' || k === 'back') { GF.arm = false; GF.i = -1; GF.sure = 0; godBar(); req(); if (k === 'back') openPanel('god'); }
    else if (k === 'go') { godFire(); godRedraw(); godBar(); }
    else if (k === 'auto') submit('god', { k: 'auto', c: 0, i: -1, a: +v, m: 0 }).then(ok => { if (ok === true) { flushTurns(); toast(+v ? T('События без тебя выключены') : T('События без тебя включены'), false, 4000); renderPanel(); } });
    else if (k === 'stop') submit('god', { k: 'stop', c: 0, i: +v, a: 0, m: 0 }).then(ok => { if (ok === true) { flushTurns(); renderPanel(); } });
  });
  document.addEventListener('input', e => { if (e.target.id === 'godx') GF.x = e.target.value; else if (e.target.id === 'gody') GF.y = e.target.value; else return; GF.sure = 0; const b = document.querySelector('#godf [data-god=go]'); if (b) { b.disabled = !(GF.x.trim() || GF.y.trim()); b.textContent = T('Отправить'); } });
  document.addEventListener('change', e => { if (e.target.id === 'godc') { GF.c = +e.target.value || 0; GF.i = -1; GF.sure = 0; godRedraw(); } });
  setInterval(() => { const a = $('#goda'); if (a && panel === 'god') { const h = godActive(); if (h !== a.dataset.h) { a.dataset.h = h; a.innerHTML = h; } const q = $('#autob'), n = q && autoBox(); if (q && n !== q._h) { const first = !q._h; q._h = n; if (!first && !q.contains(document.activeElement)) { q.outerHTML = n; const z = $('#autob'); if (z) z._h = n; } } } }, 1000);
  const MARK_TTL = 3600000, MARK_MIN = 200;
  const marks = new Map(); let markArmed = '';
  function allTimeOf(u) { let s2 = 0; for (const h of hall.values()) for (const r of h.boss ? h.pl.concat([h.boss]) : h.pl) if (Array.isArray(r) && r[0] === u) s2 += Number(r[2]) || 0; return s2; }
  function myAllTime() { const pl = players.get(myPid); return allTimeOf(uid || devId) + (pl ? statOf(myPid, pl).p : st ? st.stats.painted : 0); }
  function leadersOf(cid) { return [...players.entries()].filter(([, pl]) => pl.c === cid).map(([pid, pl]) => [pid, statOf(pid, pl).p]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); }
  function canMark(){return !!(LIVE&&me&&canWrite&&seasonActive()&&!liveLoading&&!lapse&&tierOfU(uid||devId)>=3)}
  const markValid=(pid,m)=>players.get(pid)?.c===m.c&&players.get(pid)?.u===m.u&&Date.now()>=m.t&&Date.now()-m.t<MARK_TTL&&tierOfU(m.u)>=3;
  function onMarksSnap(qs) {
    for (const ch of qs.docChanges()) {
      const id = ch.doc.id;
      if (ch.type === 'removed') { marks.delete(id); continue; }
      const d = ch.doc.data() || {};
      if (d.start!==season.start||safeId(d.u)!==id||(d.k !== 'a' && d.k !== 'd') || !Number.isInteger(d.i) || d.i < 0 || d.i >= own.length || typeof d.c !== 'string') { marks.delete(id); continue; }
      const m = { u: typeof d.u === 'string' ? d.u : '', c: d.c, k: d.k, i: d.i, t: Number(d.t) || 0 }, prev = marks.get(id);
      marks.set(id, m);
      if (markValid(id,m)&&!liveLoading && id !== myPid && me && m.c === C[me].id && (!prev || prev.t !== m.t) && Date.now() - m.t < 60000) {
        const v = own[m.i]; toast((m.k === 'a' ? T('Союзник зовёт в атаку') : T('Союзник просит защиты')) + (land(v) && v !== me ? ': ' + C[v].n : ''), m.k === 'd', 3500);
      }
    }
    req();
  }
  function placeMark(i) {
    const kind = markArmed; markArmed = ''; cv.fx.style.cursor = '';
    if (!canMark()) { toast(T('Метки ставят со звания Лейтенант'), true); return; }
    if (!land(own[i])) { toast(T('Выбери клетку суши'), true); return; }
    const body = { start:season.start,u: uid || devId, c: C[me].id, k: kind, i, t: Date.now() };
    marks.set(myPid, body); req();
    toast(T('Ставлю метку…'), false, 2000);
    sendMark(body, 0);
  }
  // метка должна дойти до базы, иначе союзники её не увидят: при сбое (например, когда база просит писать реже) пробуем ещё
  function sendMark(body, n) {
    const same = () => { const cur = marks.get(myPid); return !!cur && cur.t === body.t; };
    if(!canMark()||!same()||body.start!==season.start||body.c!==C[me].id)return;
    db.collection(sPath() + '/marks').doc(myPid).set(body).then(() => {
      wroteOk = true;
      if (same()) toast(T('Метка «') + (body.k === 'a' ? T('Атака') : T('Защита')) + T('» передана союзникам'));
    }, e => {
      onWriteErr(null, e);
      if (!same() || !canWrite) return;
      if (n < 5) { setTimeout(() => sendMark(body, n + 1), 1500 * (n + 1) + Math.random() * 1000); return; }
      marks.delete(myPid); req(); toast(T('Метку не удалось отправить союзникам — поставь её ещё раз'), true, 5000);
    });
  }
  function removeMark() { marks.delete(myPid); req(); if (LIVE && season) db.collection(sPath() + '/marks').doc(myPid).delete().catch(() => {}); toast(T('Метка убрана')); }
  function markWeight(u) { return 1 + Math.min(2, (allTimeOf(u) + ((statU.get(u) || {}).p || 0)) / 1000); }
  // метки рядом сливаются: чем больше союзников и чем они опытнее, тем крупнее и ярче
  function markClusters() {
    if (!me) return [];
    const now = Date.now(), cid = C[me].id, R = 10 * S, list = [], out = [];
    for (const [pid, m] of marks) if (m.c === cid && markValid(pid,m)) list.push({ pid, m, w: markWeight(m.u) });
    list.sort((a, b) => b.w - a.w);
    for (const it of list) {
      const [x, y] = xyOf(it.m.i);
      let cl = out.find(o => o.k === it.m.k && Math.hypot(gapX(o.x,x), o.y - y) <= R);
      if (!cl) { cl = { k: it.m.k, x, y, W: 0, n: 0, mine: false, sx: 0, sy: 0 }; out.push(cl); }
      cl.sx += (cl.x+gapX(x,cl.x))*it.w; cl.sy += y * it.w; cl.W += it.w; cl.n++; cl.x = cl.sx / cl.W; cl.y = cl.sy / cl.W; if (it.pid === myPid) cl.mine = true;
    }
    for(const cl of out)cl.x=(cl.x+COLS*S)%(COLS*S);return out;
  }
  function drawMarks(g) {
    if (!LIVE || !me || !marks.size) return;
    const cls = markClusters(); if (!cls.length) return;
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const c of cls) {
      const px = sx(view.x+view.w/2+gapX(c.x+S/2,view.x+view.w/2)), py = sy(c.y + S / 2); if (px < -40 || py < -40 || px > CW + 40 || py > CH + 40) continue;
      const r = 9 + 4 * Math.log2(1 + c.W), col = c.k === 'a' ? '184,50,42' : '36,87,166';
      g.beginPath(); g.arc(px, py, r + 7, 0, 6.29); g.fillStyle = 'rgba(' + col + ',' + (0.12 + 0.06 * Math.min(3, c.W)).toFixed(2) + ')'; g.fill();
      g.beginPath(); g.arc(px, py, r, 0, 6.29); g.fillStyle = 'rgba(' + col + ',' + Math.min(0.95, 0.5 + 0.12 * c.W).toFixed(2) + ')'; g.fill();
      g.lineWidth = c.mine ? 2.5 : 1.5; g.strokeStyle = c.mine ? '#1D2224' : 'rgba(246,247,243,.95)'; g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
      if (c.k === 'a') { g.moveTo(px - r * 0.5, py); g.lineTo(px + r * 0.5, py); g.moveTo(px, py - r * 0.5); g.lineTo(px, py + r * 0.5); g.moveTo(px + r * 0.22, py - r * 0.22); g.arc(px, py, r * 0.32, -0.8, 5.5); }
      else { g.moveTo(px, py - r * 0.55); g.lineTo(px + r * 0.45, py - r * 0.3); g.lineTo(px + r * 0.35, py + r * 0.2); g.lineTo(px, py + r * 0.55); g.lineTo(px - r * 0.35, py + r * 0.2); g.lineTo(px - r * 0.45, py - r * 0.3); g.closePath(); }
      g.stroke();
      if (c.n > 1) { const bx = px + r * 0.75, by = py - r * 0.75; g.beginPath(); g.arc(bx, by, 8, 0, 6.29); g.fillStyle = '#1D2224'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#F6F7F3'; g.stroke(); g.fillStyle = '#F6F7F3'; g.font = '700 11px "Golos Text", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(c.n), bx, by + 0.5); }
    }
    g.restore();
  }
  function renderMarkBtn() { const b = $('#zmark'); if (!b) return; b.hidden = !(LIVE&&me&&canWrite&&seasonActive()); b.setAttribute('aria-pressed', String(!!markArmed)); }
  function openMarkMenu() {
    const m = $('#marks'), open = m.hidden;
    closeMenus(); if (!open) return;
    if (!canMark()) {
      m.innerHTML = T('<p class="mute" style="margin:4px 8px;max-width:240px">Метки «Атака сюда» и «Защита сюда» ставят игроки со званием Лейтенант и выше (2 200 опыта за 30 дней). Метка видна союзникам час.</p>');
    } else {
      const has = marks.has(myPid) && markValid(myPid,marks.get(myPid));
      m.innerHTML = T('<button type="button" role="menuitem" data-mk="a"><i class="dot" style="background:#B8322A"></i> Атака сюда</button><button type="button" role="menuitem" data-mk="d"><i class="dot" style="background:#2457A6"></i> Защита сюда</button>') + (has ? T('<button type="button" role="menuitem" data-mk="x">Убрать мою метку</button>') : '') + T('<p class="mute" style="margin:4px 10px 6px;font-size:12px;max-width:220px">Метка одна и живёт час, её видят только союзники.</p>');
    }
    m.hidden = false; $('#zmark').setAttribute('aria-expanded', 'true');
  }
  // ---------- запуск ----------
  async function start() {
    const capP = VIEW ? null : connectCaps().catch(()=>null); // подключение к общей карте идёт, пока грузится сетка
    try { W = await load(); } catch (e) { onDbErr(T('Не удалось загрузить карту. Проверь файлы игры.')); return; }
    COLS = W.COLS; ROWS = W.ROWS; S = W.S;
    if (LANG === 'en' && W.en) { Object.assign(EN.city, W.en); Object.assign(EN.strait, W.sea); }
    W.countries.forEach((c, n) => C.push(Object.assign({}, c, { i: n + 1, ru: c.n }, LANG === 'en' && EN.c[c.id] ? { n: EN.c[c.id] } : {}))); N = C.length - 1;
    const src0 = C.map(c => (c ? hexRgb(c.col) : [0, 0, 0]));
    full = src0.map((c, v) => (v ? landFull(c) : c));
    rgb = src0.map((c, v) => (v ? tint(c) : c));
    if (EUM) { full = src0.map((c, v) => v ? c.map(x => Math.min(255, Math.round(x * 0.94 + 26))) : c); rgb = src0.map((c, v) => v ? c.map(x => Math.round(x * 0.8 + 40)) : c); }
    C.forEach((c, v) => { if (c) { c.colFull = rgbHex(full[v]); c.col = rgbHex(rgb[v]); } });
    orig = origAll = unrle(W.rle, COLS * ROWS); own = orig.slice(); resetCore();
    for (const v of orig) if (land(v)) LAND++;
    realOn = new Int32Array(N + 1);
    buildRoutes();
    cities = W.cities.concat(W.cities2 || []).map(([n, x, y, pop, cap, ci, z], i) => ({ n: LANG === 'en' && EN.city[n] || n, ru: n, x, y, pop, cap, ci, z: z || 0, zm: z || (W.cz && W.cz[i]) || 22 }));
    buildCaps(); buildNbr();
    paths = { coast: new Path2D(W.coast), border: new Path2D(W.border), lakes: new Path2D(W.lakes), rivers: new Path2D(W.rivers), grat: new Path2D(W.grat || '') };
    grid = document.createElement('canvas'); grid.width = COLS; grid.height = ROWS; gctx = grid.getContext('2d'); gimg = gctx.createImageData(COLS, ROWS);
    indexCells();
    for (let i = 0; i < own.length; i++) pix(gimg, i, own[i]);
    CW = stage.clientWidth || 1; CH = stage.clientHeight || 1;
    view.w = W.W; resize(); fitWorld(0); computeLabels();
    if (VIEW) { euViewPage(); return; }
    quiz.fromUrl();
    $('#load').textContent = T('Подключаюсь к общей карте…');
    const live = await capP;
    new ResizeObserver(() => resize()).observe(stage);
    setInterval(simTick, 250);
    setInterval(() => { renderEnergy(); warUI(); renderStorm(); onbTick(); renderRush(); renderRaid(); renderEv(); godTick(); atkTick(); renderObs(); }, 250);
    setInterval(() => { if(!LIVE&&st&&!st.season.over)streakTick();dmgTick(); outTick(); markSeen(); capTick(false); capitTick(); focusTick(false); renderMarkBtn(); computeLabels(); renderMe(); renderSeason(); funnelTick(); if(panel==='rank'&&!$('#sbody').contains(document.activeElement))renderPanel(); if (!$('#start').hidden && !pv && !$('#picks').contains(document.activeElement)) renderPicks(); }, 2000);
    setInterval(() => { snap(); feedTick(); integrateTick(); }, 10000);
    setInterval(feedTick, 3000);
    setInterval(save, 15000);
    try { document.fonts.ready.then(() => { vecDirty = true; req(); }); } catch (e) { /* */ }
    const loop = () => { lapseFrame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    if(live===null){onDbErr();return}
    setInterval(bagTick, 2000);
    if (live) { initLive(); bagInit(); return; }
    bagInit();
    // демо на одном устройстве: другие страны — боты
    $('#load').hidden = true; setTimeout(newsAuto, 1300);
    const r = restore();
    if (r && r.s) { st = r.s; me = C.findIndex(c => c && c.id === st.me); if (me < 1) { me = 0; st = null; } }
    if(r&&st) { indexCells(); loadOut(); integrateTick(true); for (let i = 0; i < own.length; i++) pix(gimg, i, own[i]); gridDirty = cellsDirty = myDirty = true; }
    if(st){for(const [i,d,t,v] of st.injury||[])if(Date.now()-t<HP_REST){dmgSet.add(i);dmg[i]=d;dmgT[i]=t;dmgBy[i]=v}
      for(const [c,t] of st.capTimers||[])capitSince.set(c,t);
      for(const [i,u] of st.captures||[])capTaker.set(i,u);
      capTick(true);
    }
    // пока тебя не было, мир не стоял на месте: догоняем до 20 минут жизни ботов
    let away = null;
    if (r&&st&&!st.season.over&&seasonT()<SEASON) {
      const full = Date.now() - r.saved, gap = Math.min(20 * 6e4, full);
      if (gap > 5000) {
        const before = me && full >= AWAY_MIN ? own.slice() : null;
        quietRun=true;
        for(let t=0;t<gap;t+=1000){simClock=Math.max(0,r.saved+t-st.season.start);settle(simClock);simStep(1000,r.saved+t);reconcile(simClock);if(t%5000===0)capTick(true)}
        simClock=null;quietRun=false;settle(seasonT());
        if (before) away = { b: before, ms: full };
      }
    }
    computeLabels(); snap();
    if (st) { if(!st.season.over&&seasonT()<SEASON)streakTick(); showHUD(); capTick(true); focusTick(true); renderFocusBtn(); renderAll(); centerOn(me, 900); if (st.seen < boostLevel()) $('#bd-boost').hidden = false; if(st.season.over)endSeason();else if (away) setTimeout(() => { capTick(true); showAway(away.b, away.ms); }, 1000); }
    else { renderSeason(); openStart(); }
  }
  // Общие правила. Родина привязана к стартовой сетке, укрепление зависит только от непрерывного владения.
  const goal = c => Math.min(BACK_MIN, start0[c] || BACK_MIN);
  const survived = c => cellsOf[c].length >= goal(c) && (homeN[c] > 0 || cellsOf[c].length > CAPIT_MAX);
  const wrapX = x => (x % COLS + COLS) % COLS;
  const cellIndex = (x,y) => y < 0 || y >= ROWS || EUM && (x < 0 || x >= COLS) ? -1 : y * COLS + wrapX(x);
  const worldNow = () => simClock!==null?(LIVE?season.start:st.season.start)+simClock:Date.now();
  const fortified = i => own[i] !== orig[i] && land(own[i]) && seasonT() - since[i] >= HOLD && !bigLand(own[i]);
  let changed = new Set(), historyItems=[], quietRun=false, simClock=null;
  // со 2-го сезона арктические острова (Россия, Канада, Шпицберген) вне игры: на карте они серые, как Гренландия (W.off2 — отрезки: пропуск, длина).
  // Первый сезон сыгран с ними, поэтому его карта и пересчёт прежние
  let origAll=null, off2On=false, citiesAll=null;
  function mapFor(on){
    if(!W||!W.off2||on===off2On)return;
    off2On=on;orig=on?origAll.slice():origAll;
    if(on)for(let q=0,i=0;q<W.off2.length;q+=2){i+=W.off2[q];orig.fill(GRAY,i,i+=W.off2[q+1])}
    LAND=0;start0.fill(0);for(const v of orig)if(land(v)){LAND++;start0[v]++}
    buildRoutes();buildNbr();comp0=null;landIdx=portIdx=null;origFor=-1;
    // города на этих островах с карты уходят
    citiesAll=citiesAll||cities;cities=on?citiesAll.filter(c=>orig[Math.floor(c.y/S)*COLS+Math.floor(c.x/S)]!==GRAY):citiesAll;cityAt=cityWas=null;cityFor=0;cityT.clear();buildCityHP();
  }
  function buildRoutes(){
    routes=[]; portOf.clear();
    const endpoint=cells=>{const [x,y]=xyOf(cells[0]);return {cells,x:x+S/2,y:y+S/2}};
    for(const [n,left,right,small] of seaRule&&!EUM?W.pathsV2.concat(SEA_NEW):W.pathsV2){
      if(orig[left[0]]===GRAY||orig[right[0]]===GRAY)continue;
      const a=endpoint(left), b=endpoint(right), r={n:LANG==='en'&&EN.strait&&EN.strait[n]||n,a,b,small}; routes.push(r);
      for(const [from,to] of [[a,b],[b,a]])for(const i of from.cells){
        if(!portOf.has(i))portOf.set(i,[]);
        portOf.get(i).push({r,to});
      }
    }
  }
  function integrateTick(quiet){
    if(!own||!me||LIVE||!st)return;
    const t=seasonT(); let n=0;
    for(const i of cellsOf[me])if(fortified(i)&&since[i]+HOLD>lastNotice)n++;
    if(n&&!quiet)eventNote(T('Укреплено клеток: ')+n);
    lastNotice=t;
  }
  let lastNotice=0;
  // ---------- лента событий мира: считается из журнала, поэтому у всех игроков одинаковая ----------
  // fall/back — страна исчезла/вернулась, cap/capback — столица пала/отбита, brk — прорыв фронта, pocket — котёл
  let wfeed = [], brk = new Map(), brkLast = new Map();
  const BRK_WIN = 10 * 6e4, BRK_N = 30, BRK_GAP = 60 * 6e4, POCKET_MIN = 10;
  function wEvent(k, a, b, i, n) {
    const e = { t: seasonT(), k, a, b: b || 0, i: i >= 0 ? i : -1, n: n || 0 };
    wfeed.push(e); if (wfeed.length > 300) wfeed.splice(0, wfeed.length - 300);
    if (!quietRun && !lapse) wfeedLive(e);
  }
  // прорыв: одна страна за 10 минут взяла у другой 30 клеток (не чаще раза в час на пару)
  function brkNote(v, old, i, t) {
    const key = v * 1024 + old; let a = brk.get(key); if (!a) brk.set(key, a = []);
    a.push(t); let q = 0; while (q < a.length && a[q] <= t - BRK_WIN) q++; if (q) a.splice(0, q);
    if (a.length >= BRK_N && !(brkLast.get(key) > t - BRK_GAP)) { brkLast.set(key, t); brk.delete(key); wEvent('brk', v, old, i, BRK_N); }
    if (brk.size > 2000) for (const [kk, arr] of brk) if (!arr.length || arr[arr.length - 1] <= t - BRK_WIN) brk.delete(kk);
  }
  const WICON = { vl: '✖', vw: '⚔', cap: '🏛', capback: '🛡', fall: '✖', back: '↩', brk: '⚔', pocket: '◎' };
  function wText(e) {
    const n = c => c && C[c] ? C[c].n : '—', cap = capOf[e.a] ? capOf[e.a].n : '';
    if (e.k === 'cap') return T('Пала столица ') + cap + ' (' + n(e.a) + ') → ' + n(e.b);
    if (e.k === 'capback') return T('Столица отбита: ') + cap + ' (' + n(e.a) + ')';
    if (e.k === 'fall') return T('Страна исчезла с карты: ') + n(e.a) + (e.b ? ' → ' + n(e.b) : '');
    if (e.k === 'back') return T('Страна вернулась на карту: ') + n(e.a);
    if (e.k === 'brk') return T('Прорыв фронта: ') + n(e.a) + ' → ' + n(e.b) + ' · ' + e.n + T(' клеток за 10 мин');
    if (e.k === 'vl') return T('Страна потеряла провинцию: ') + n(e.a) + ' → ' + n(e.b) + ' · ' + cellsN(e.n);
    if (e.k === 'vw') return T('Страна забрала провинцию: ') + n(e.a) + ' ← ' + n(e.b) + ' · ' + cellsN(e.n);
    if (e.k === 'pocket') return T('Котёл закрыт: ') + n(e.a) + (e.b ? ' → ' + n(e.b) : '') + ' · ' + e.n + ' ' + plural(e.n, T('клетка'), T('клетки'), T('клеток'));
    return '';
  }
  // ---------- оповещения в Discord: ветка страны получает «атакуют» ----------
  // шлют только игроки стран-участниц (атакующей или пострадавшей), сервер сам убирает повторы и не пишет чаще раза в 30 минут
  const alertSent = new Map();
  function sendAlert(k, a, b, n, i) {
    const DW = window.PIXWAR_DISCORD, A = window.PIXWAR_AUTH;
    if (!LIVE || !season || !DW || !DW.worker || !A || !A.member || !A.member() || !A.idToken || !me || !(me === a || me === b) || !C[a]) return;
    const key = k + ':' + C[a].id + ':' + (C[b] ? C[b].id : ''), now = Date.now();
    if (now - (alertSent.get(key) || 0) < 1800000) return; alertSent.set(key, now);
    setTimeout(async () => {
      try { const t = await A.idToken(); if (!t) return; await fetch(DW.worker + '/alert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t, k, a: C[a].id, b: C[b] ? C[b].id : '', n: n || 0, i: i >= 0 ? i : -1, s: season.n }) }); } catch (e) { /* */ }
    }, 300 + Math.random() * 4000);
  }
  // «Сбор!» Полковника и Генерала: раз в день зовёт свою страну в ветку Discord
  const rallyUsed = () => { try { return localStorage.getItem('pixwar-rally') === today(); } catch (e) { return false; } };
  async function sendRally() {
    const DW = window.PIXWAR_DISCORD, A = window.PIXWAR_AUTH;
    if (!LIVE || !me || myTier() < 4 || !DW || !A || !A.idToken) return;
    if (rallyUsed()) { toast(T('«Сбор!» можно раз в день')); return; }
    try {
      const t = await A.idToken(); if (!t) { toast(T('Нужен вход через Google или Discord'), true); return; }
      const r = await fetch(DW.worker + '/alert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t, k: 'rally', a: C[me].id, b: '', n: myTier(), i: myFront.length ? myFront[0] : -1, nick: A.name ? A.name() : '' }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok) { try { localStorage.setItem('pixwar-rally', today()); } catch (e) { /* */ } toast(T('Сбор объявлен в ветке твоей страны в Discord')); }
      else if (j.skip) toast(T('Сбор для этой страны уже был недавно — попробуй позже'));
      else toast(T('Не получилось объявить сбор'), true);
      if (panel === 'tools') renderPanel();
    } catch (e) { toast(T('Не получилось объявить сбор'), true); }
  }
  let wLast = null, wLastT = 0;
  // кто взял страну: держит больше всех её родной земли (при капитуляции последнюю клетку может получить посторонний)
  function conqueror(c) {
    const n = new Map(); let best = 0, bn = 0;
    for (let i = 0; i < orig.length; i++) if (orig[i] === c && land(own[i]) && own[i] !== c) { const k = (n.get(own[i]) || 0) + 1; n.set(own[i], k); if (k > bn) { bn = k; best = own[i]; } }
    return best;
  }
  function wfeedLive(e) {
    wLast = { e, at: Date.now() };
    clearTimeout(wLastT); wLastT = setTimeout(feedTick, 10100); // строка новости уходит ровно через 10 секунд
    if (e.k === 'fall' && me) { if (e.a === me) jingle('country-lost'); else if (conqueror(e.a) === me || (e.b === me && orig[e.i] === e.a)) jingle('country-won'); }
    if (e.k === 'brk') sendAlert('brk', e.b, e.a, e.n, e.i); else if (e.k === 'cap' || e.k === 'fall') sendAlert(e.k, e.a, e.b, 0, e.i);
    if (me && (e.a === me || e.b === me) && (e.k === 'brk' || e.k === 'pocket')) toast(WICON[e.k] + ' ' + wText(e), e.b === me, 5000);
    if (panel === 'rank' && rankTab === 'e') renderPanel();
  }
  function wfeedView() {
    const base = LIVE ? (season ? season.start : 0) : st ? st.season.start : 0;
    const when = t => new Date(base + t).toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    let h = T('<p class="mute" style="margin:0 0 8px;font-size:13px">Главное на карте: падения столиц, прорывы фронта, котлы, исчезнувшие и вернувшиеся страны. Нажми «показать» — карта перенесёт к месту.</p>');
    if (!wfeed.length) return h + T('<p class="mute">Пока тихо — первые события появятся, когда начнутся бои.</p>');
    return h + '<ul class="wfeed">' + wfeed.slice(-120).reverse().map(e => '<li' + (me && (e.a === me || e.b === me) ? ' class="mine"' : '') + '><span class="wi" aria-hidden="true">' + WICON[e.k] + '</span><span class="wx"><span class="wt">' + esc(when(e.t)) + '</span>' + esc(wText(e)) + '</span>' + (e.i >= 0 ? '<button type="button" class="textlink" data-wgo="' + e.i + '">' + T('показать') + '</button>' : '') + '</li>').join('') + '</ul>';
  }
  function eventNote(text,i=-1,alert=false){
    if(quietRun)return;
    historyItems.unshift({text,i,at:worldNow()});historyItems.length=Math.min(60,historyItems.length);
    if(alert&&!lapse)toast(text,false,4200);
  }
  function outOf(c,Tv=seasonT()) {
    if(!c||!cellsOf[c]||cellsOf[c].length||fallAt[c]==null)return null;
    const phase=Math.max(0,Tv-fallAt[c])%CYCLE, base=Tv-phase;
    return phase<OUT_MS ? {out:true,until:base+OUT_MS} : {out:false,until:base+CYCLE};
  }
  // Передача одной клетки всегда обновляет обе страны, даже когда последний пиксель
  // проигравшего является одновременно первым пикселем вернувшейся команды.
  function setCell(i,v,who) {
    const old=own[i]; if(old===v||!land(old)||!C[v])return false;
    const t=seasonT(), a=cellsOf[old], at=posOf[i], last=a.pop();
    if(last!==i){ a[at]=last; posOf[last]=at; }
    posOf[i]=cellsOf[v].length;cellsOf[v].push(i);
    if(orig[i]===old)homeN[old]--; if(orig[i]===v)homeN[v]++;
    if(ocean(i)){coastN[old]--;coastN[v]++}
    own[i]=v;since[i]=t;clearDmg(i);
    for(const m of nbs(i))if(own[m]===old&&(ringRule||orig[m]!==old))cutChk.add(m);
    // порт: участок на другом конце морского пути мог держаться только за эту клетку
    if(portOf.has(i))for(const l of portOf.get(i))for(const j of l.to.cells)if(own[j]===old&&(ringRule||orig[j]!==old))cutChk.add(j);
    // новая клетка могла снова соединить уже отрезанный участок (~i — только перепроверить отсчёты, новых не заводить)
    if(cuts.size)cutChk.add(~i);
    if(!cellsOf[old].length){
      if(!(backBy[old]>t)){fallAt[old]=t;backBy[old]=0}
      capitSince.delete(old);wEvent('fall',old,v,i);
    }
    if(cellsOf[v].length===1 && fallAt[v]!=null && !backBy[v])wEvent('back',v,old,i);
    if(who!=='rev')brkNote(v,old,i,t);
    if(cellsOf[v].length===1 && fallAt[v]!=null && !backBy[v]){
      const phase=Math.max(0,t-fallAt[v])%CYCLE;
      if(phase>=OUT_MS)backBy[v]=t-phase+CYCLE;
      else fallAt[v]=null;
    }
    changed.add(old);changed.add(v);
    if(LIVE){
      const o=orig[i];activeDefense.add(o);if(lost[v].size)activeDefense.add(v);
      if(capZone.has(i))controlDirty.add(capZone.get(i)); if(v===o)lost[o].delete(i);else lost[o].add(i);
      pushRec(t,(i<<8|v)>>>0);
    }else logPaint(i,v);
    pix(gimg,i,v);markCell(i);cellsDirty=true;
    paintsBy[v]=(paintsBy[v]||0)+1;
    if(old===me||v===me)myDirty=true;
    if(!quietRun){
      if(!cellsOf[old].length&&!backBy[old])fallen(old,v);
      if(cellsOf[v].length===1&&who!=='rev')risen(v);
      if(who==='rev'){}
      else if(old===me){
        lostRecent.push([Date.now(),v]);lossLog.push([Date.now(),i]);
        if(who!=='cut')eventNote(T('Потеря · ')+C[v].n,i);
      }else if(v===me&&who!=='cut')eventNote(T('Занята клетка · ')+C[old].n,i);
      if(!lapse&&flashes.length<75){const fx=strikeU&&who!=='cut'&&who!=='bot'?fxOf(strikeU):null;flashes.push({i,t:performance.now(),m:v===me,c:fx&&fx.c,s:fx&&fx.s})}
    }
    return true;
  }
  function reconcile(t){
    if(cutChk.size)cutScan(t);
    for(const c of changed){
      const n=cellsOf[c].length;
      if(n>=pctLim(c))spared.delete(c);
      if(backBy[c]||!n||!pctLow(c)&&(homeN[c]||n>CAPIT_MAX))capitSince.delete(c);
      else if(!capitSince.has(c)){
        capitSince.set(c,t);
        if(c===me)eventNote(T('До капитуляции ')+CAPIT_WAIT/1000+(pctLow(c)?T(' с. Нужно клеток: ')+pctLim(c):T(' с. Верни домашнюю клетку или набери 21.')),capOf[c]?.core,true);
      }
    }
    changed.clear();
  }
  function surrender(c,t,windowFailed){
    capitSince.delete(c);capitDone.set(c,Date.now());
    const plan=new Map(giveBack(c));
    const valid=v=>v!==c && v>0 && v<=N && cellsOf[v].length>0;
    if(!windowFailed)for(const i of cellsOf[c])if(valid(orig[i]))plan.set(i,orig[i]);
    let fallback=0;
    for(let n=1;n<=N;n++)if(valid(n)&&(!fallback||cellsOf[n].length>cellsOf[fallback].length))fallback=n;
    if(!fallback)return;
    backBy[c]=0;
    for(const i of cellsOf[c].slice().sort((a,b)=>a-b)){
      const v=plan.get(i); setCell(i,valid(v)?v:fallback,'return');
    }
    fallAt[c]=t;backBy[c]=0;capitSince.delete(c);
  }
  // ---------- владелец возвращает страну на карту ----------
  // Родные клетки страны по порядку от столицы: ими и возвращаем, поэтому «половина» — это сплошной кусок вокруг столицы.
  const revCache = new Map();
  function revHome(c) {
    if (revCache.has(c)) return revCache.get(c);
    const all = []; for (let i = 0; i < orig.length; i++) if (orig[i] === c) all.push(i);
    const s = capOf[c] ? capOf[c].core : all[0], sx = s % COLS, sy = Math.floor(s / COLS), seen = new Set(), q = [];
    const far = i => { let dx = Math.abs(i % COLS - sx); dx = Math.min(dx, COLS - dx); const dy = Math.floor(i / COLS) - sy; return dx * dx + dy * dy; };
    for (const b of [s, ...all.slice().sort((a, d) => far(a) - far(d) || a - d)]) {
      if (b == null || seen.has(b)) continue;
      seen.add(b); let k = q.length; q.push(b);
      for (; k < q.length; k++) for (const n of nbs(q[k])) if (orig[n] === c && !seen.has(n)) { seen.add(n); q.push(n); }
    }
    revCache.set(c, q); return q;
  }
  // что забрать и у кого. Чужую страну этим не добиваем: у неё остаётся не меньше порога капитуляции
  function revPlan(c, m) {
    const all = revHome(c), n = m >= 100 ? all.length : Math.min(all.length, Math.max(20, Math.ceil(all.length * m / 100))), left = new Map(), cells = [], from = new Map();
    for (let k = 0; k < n; k++) {
      const i = all[k], o = own[i]; if (o === c || !land(o)) continue;
      const l = left.has(o) ? left.get(o) : cellsOf[o].length; if (l <= Math.max(pctLim(o), CAPIT_MAX + 1)) continue;
      left.set(o, l - 1); cells.push(i); from.set(o, (from.get(o) || 0) + 1);
    }
    return { cells, from, all: all.length };
  }
  function revive(c, m, one) {
    if (!C[c] || !cellsOf[c]) return 0;
    const { cells } = revPlan(c, m), was = !cellsOf[c].length; if (!cells.length) return 0;
    fallAt[c] = null; backBy[c] = 0; capitSince.delete(c);
    for (const i of cells) setCell(i, c, 'rev');
    spared.add(c); controlUpdate();
    if (was) wEvent('back', c, 0, cells[0]);
    if (was && one && !quietRun && !lapse) countryStamp(c, 'rise', T('Вернул владелец карты'));
    return cells.length;
  }
  const fallenList = () => { const a = []; for (let c = 1; c <= N; c++) if (start0[c] && !cellsOf[c].length) a.push(c); return a; };
  // ---------- восстания (Артур, 29.12): каждые 2 часа несколько павших стран возвращаются с третью своей земли ----------
  // Время — по общей сетке от REB_T0, выбор стран одинаков у всех. За 10 минут список уже известен. Первые 30 минут родные клетки
  // повстанцев держат на удар больше. Одна страна теряет за раз не больше 5% земли. Пока павших меньше REB_MIN, восстаний нет.
  const REB_LH = /^localhost$/.test(location.hostname), REB_T0 = REB_LH && window.__rebT0 || Date.UTC(2026, 11, 29, 16, 30), REB_STEP = REB_LH && window.__rebStep || 72e5, REB_WARN = REB_LH && window.__rebWarn || 6e5;
  // 30.12 Артур отключил восстания: последнее прошло в 06:30 UTC, следующих нет и в новых сезонах
  const REB_END = REB_LH && window.__rebEnd || Date.UTC(2026, 11, 30, 7, 20), rebOver = () => Date.now() >= REB_END;
  const REB_HOLD = 18e5, REB_M = 33, REB_LOSS = 0.05, REB_FIRST = 8, REB_NEXT = 5, REB_MIN = 40, REB_LATE = 72e5, REB_NO = 1e15;
  const rebNew = () => ({ n: 0, at: -1, st: '', list: [], hold: [], last: null });
  let reb = rebNew();
  const rebHard = c => { const t = seasonT(); return reb.hold.some(h => h[0] === c && h[1] > t); };
  const rebCan = () => LIVE && !EUM && !!season && dir2();
  function rebDue() {
    if (!rebCan()) return Infinity;
    if (reb.at < 0) { const d = REB_T0 - season.start; reb.at = d >= 0 ? d : d + Math.ceil(-d / REB_STEP) * REB_STEP; }
    return reb.st ? reb.at : Math.max(0, reb.at - REB_WARN);
  }
  // кто поднимется: две большие страны в первый раз, потом по одной, остальные — какие выпадут
  function rebPick() {
    const F = fallenList().filter(c => start0[c] >= 40); if (fallenList().length < REB_MIN) return [];
    const key = new Map(F.map(c => [c, dRnd(reb.n, c, 71)])), by = (a, b) => key.get(a) - key.get(b) || a - b, big = F.filter(c => start0[c] >= 600).sort(by), out = [], lost = new Map();
    const want = reb.n ? REB_NEXT : REB_FIRST, L = big.slice(0, reb.n ? 1 : 2).concat(F.slice().sort(by));
    for (const c of L) {
      if (out.length >= want) break; if (out.some(q => q[0] === c)) continue;
      for (const m of [REB_M, 16]) {
        const { cells, from } = revPlan(c, m); if (cells.length < 12) break;
        if ([...from].some(([o, k]) => k + (lost.get(o) || 0) > Math.max(12, cellsOf[o].length * REB_LOSS))) continue;
        for (const [o, k] of from) lost.set(o, k + (lost.get(o) || 0)); out.push([c, m]); break;
      }
    }
    return out;
  }
  function rebStep(t) {
    if (!reb.st) {
      if (reb.at > closedAt - REB_LATE || season.start + reb.at >= REB_END) { reb.at = REB_NO; return; }
      const L = rebPick(); if (!L.length) { reb.at += REB_STEP; return; }
      reb.st = 'wait'; reb.list = L; return;
    }
    const done = [], from = new Map();
    for (const [c, m] of reb.list) {
      if (cellsOf[c].length) continue; for (const [o, k] of revPlan(c, m).from) from.set(o, k + (from.get(o) || 0));
      const n = revive(c, m, false); if (n) done.push([c, n]);
    }
    reb.hold = reb.hold.filter(h => h[1] > t).concat(done.map(q => [q[0], t + REB_HOLD]));
    reb.last = done.length ? { n: reb.n, t, list: done, from: [...from] } : reb.last;
    reb.n++; reb.st = ''; reb.list = []; reb.at += REB_STEP;
  }
  // ---------- новый игрок возвращает павшую страну (Артур, 30.12) ----------
  // Кто впервые в сезоне выбирает павшую страну, возвращает её с третью родной земли, даже если она выбыла на 12 часов.
  // Одну страну так можно вернуть раз в 12 часов. Полчаса её родные клетки держат на удар больше, как было у восстаний.
  // В последние 2 часа сезона не работает: возвращение отнимает землю у лидеров. Сыгранное до NRV_T0 не меняется.
  const NRV_T0 = REB_LH && window.__nrvT0 || Date.UTC(2026, 11, 30, 16, 45), NRV_GAP = REB_LH && window.__nrvGap || 432e5; let nrvAt = new Map();
  const nrvLeft = (c, t) => nrvAt.has(c) ? Math.max(0, nrvAt.get(c) + NRV_GAP - t) : 0;
  const nrvOk = (c, t) => rebCan() && season.start + t >= NRV_T0 && t < SEASON - REB_LATE && !!C[c] && start0[c] > 0 && !cellsOf[c].length;
  const nrvCan = (c, t = seasonT()) => nrvOk(c, t) && !nrvLeft(c, t) && revPlan(c, REB_M).cells.length > 0;
  function nrvDo(c, t) {
    const { from } = revPlan(c, REB_M), n = revive(c, REB_M, false); if (!n) return;
    nrvAt.set(c, t); reb.hold = reb.hold.filter(h => h[1] > t && h[0] !== c).concat([[c, t + REB_HOLD]]); vecDirty = true;
    if (!quietRun && !lapse) countryStamp(c, 'rise', T('Вернул новый игрок') + (from.get(me) ? T(' · у нас −') + from.get(me) : ''));
  }
  // для того, кто ещё не выбрал страну: сколько клеток вернёт, 0 — нельзя
  const nrvNew = c => !me && !swapMode && !players.has(myPid) && nrvCan(c) ? revPlan(c, REB_M).cells.length : 0;
  const rebNames = (L, k) => L.slice(0, k || 99).map(q => C[q[0]].n).join(', ') + (k && L.length > k ? LANG === 'en' ? ' and ' + (L.length - k) + ' more' : ' и ещё ' + (L.length - k) : '');
  function rebRows(t) {
    if (!rebCan() || !seasonActive()) return []; const out = [], cap = c => capOf[c] ? capOf[c].core : revHome(c)[0] ?? -1, fl = L => L.slice(0, 4).map(q => flagImg(q[0], 18)).join('');
    if (reb.st) out.push({ k: 'god', gd: 1, id: 'rb' + reb.n, ph: 'wait', ic: 'g:reb', fl: fl(reb.list), b: T('Назревает восстание'), p: rebNames(reb.list, 5), at: reb.at, i: cap(reb.list[0][0]) });
    const q = reb.last; if (q && t < q.t + REB_HOLD) { const L = q.list.filter(x => cellsOf[x[0]].length); if (L.length) out.push({ k: 'god', gd: 1, id: 'ro' + q.n, ph: 'on', ic: 'g:reb', fl: fl(L), b: T('Восстание'), p: rebNames(L, 4) + T(' · их клетки пока крепче на удар'), at: q.t + REB_HOLD, i: cap(L[0][0]) }); }
    return out;
  }
  let rebSeen = '';
  function rebTick() {
    if (!rebCan() || liveLoading || lapse) return; const t = timeNow(), k = reb.st ? 'w' + reb.n : reb.last ? 'o' + reb.last.n : '-';
    if (k !== rebSeen) {
      const was = rebSeen; rebSeen = k; if (was && !document.hidden) {
        if (reb.st) { stamp(T('Назревает восстание'), T('через 10 минут · ') + rebNames(reb.list, 3)); jingle('war-0'); }
        else if (reb.last && t - reb.last.t < 60000) { const mine = reb.last.from.find(x => x[0] === me); stamp(T('Восстание!'), rebNames(reb.last.list, 3) + (mine ? T(' · у нас −') + mine[1] : '')); jingle('storm'); vecDirty = true; req(); }
      }
    }
    loreTick(); euTick();
  }
  // ---------- отрезанные участки ----------
  // Захваченная (не родная) земля, которая потеряла связь с родной землёй страны и со своим портом на другом
  // конце морского пути, мигает 60 с. Не восстановили связь — участок до 50 клеток достаётся тому, кто его окружил;
  // хозяевам земли он возвращается, только если их клетки стоят рядом. До CUTR_T0 хозяева получали его всегда.
  // Родная земля: осколок до 15 клеток (у больших стран до 30, см. homeCut), окружённый чужими и потерявший связь со своими, через те же 60 с забирает
  // тот, кто его окружил сильнее всех. У каждого исконного куска земли (материк, остров, Аляска, Калининград) самый большой
  // осколок — «сердце», он держится; держатся и участок со своей столицей, и связанный портом. Всё считается по времени ходов.
  const CUT_MAX = 50, CUT_MS = 60000, HOME_CUT = 15, homeCut = c => wideLand(c) ? WIDE_MAX : HOME_CUT;
  // в первом сезоне правило окружения родной земли действует с этого момента: сыгранные раньше ходы считаются по-старому
  const RING_T0 = (/^localhost$/.test(location.hostname) && window.__ringT0) || Date.UTC(2026, 11, 23, 14, 45);
  const CUTR_T0 = (/^localhost$/.test(location.hostname) && window.__cutrT0) || SHOP2_T0;
  let ringRule = false, comp0 = null, comp0Cells = null;
  const ringRuleAt = () => LIVE && season && season.shopRules !== 1 ? Math.max(0, RING_T0 - season.start) : 0;
  // исконные куски земли: номер куска для каждой клетки стартовой карты
  function buildComp0() {
    comp0 = new Int32Array(orig.length).fill(-1); comp0Cells = [];
    for (let s = 0; s < orig.length; s++) {
      if (comp0[s] >= 0 || !land(orig[s])) continue;
      const q = [s], id = comp0Cells.length, c = orig[s]; comp0[s] = id;
      for (let k = 0; k < q.length; k++) for (const m of nbs(q[k])) if (comp0[m] < 0 && orig[m] === c) { comp0[m] = id; q.push(m); }
      comp0Cells.push(q);
    }
  }
  // есть ли у страны c другой осколок того же исконного куска, больше этого (при равенстве — с меньшим номером клетки)
  function isHeart(c, cells) {
    if (!comp0) buildComp0();
    const set = new Set(cells), low = Math.min(...cells), ids = new Set(); for (const i of cells) if (orig[i] === c) ids.add(comp0[i]);
    for (const id of ids) {
      const seen = new Set(set); let bigger = false;
      for (const s of comp0Cells[id]) {
        if (own[s] !== c || seen.has(s)) continue;
        const q = [s]; seen.add(s); let min = s;
        for (let k = 0; k < q.length && q.length <= cells.length; k++) for (const m of nbs(q[k])) if (own[m] === c && !seen.has(m)) { seen.add(m); q.push(m); if (m < min) min = m; }
        if (q.length > cells.length || (q.length === cells.length && min < low)) { bigger = true; break; }
      }
      if (!bigger) return true;
    }
    return false;
  }
  // правило включилось: проверяем все мелкие осколки, что уже есть на карте
  function ringSweep(only) {
    const seen = new Uint8Array(own.length);
    for (let s = 0; s < own.length; s++) {
      if (seen[s] || !land(own[s]) || only && !only(own[s])) continue;
      const q = [s], c = own[s]; seen[s] = 1; for (let k = 0; k < q.length; k++) for (const m of nbs(q[k])) if (!seen[m] && own[m] === c) { seen[m] = 1; q.push(m); }
      if (q.length <= CUT_MAX) cutChk.add(s);
    }
  }
  // кому достанется окружённая родная земля: у кого вокруг участка больше всего клеток
  function ringOwner(c, cells) {
    const cnt = new Map(); for (const j of cells) for (const m of nbs(j)) { const w = own[m]; if (land(w) && w !== c && C[w]) cnt.set(w, (cnt.get(w) || 0) + 1); }
    return [...cnt].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] || 0;
  }
  let cutChk = new Set(), cuts = new Map(), cutErasedN = 0, desHold = null; // desHold — клетки идущего десанта: их отсчёт 60 с не трогает
  // участок страны c вокруг клеток seeds: {cells, safe} — safe, если есть родная клетка, свой порт за морем или участок больше 50
  function cutPiece(c, seeds) {
    const seen = new Set(), q = [], lim = homeCut(c); let home = false;
    for (const i of seeds) if (own[i] === c && !seen.has(i)) { seen.add(i); q.push(i); }
    if (ringRule && backBy[c]) return { cells: q, safe: true }; // страна возвращается: её высадки не трогаем
    for (let k = 0; k < q.length; k++) {
      const i = q[k];
      if (desHold && desHold.has(i)) return { cells: q, safe: true };
      if (orig[i] === c) {
        if (!ringRule || (capOf[c] && capOf[c].core === i)) return { cells: q, safe: true };
        home = true;
      }
      if (home && q.length > lim) return { cells: q, safe: true };
      for (const l of portOf.get(i) || []) if (l.to.cells.some(j => own[j] === c && !seen.has(j))) return { cells: q, safe: true };
      if (q.length > CUT_MAX) return { cells: q, safe: true };
      for (const m of nbs(i)) if (own[m] === c && !seen.has(m)) { seen.add(m); q.push(m); }
    }
    if (home && q.length) return { cells: q, safe: q.length > lim || !ringOwner(c, q) || isHeart(c, q) };
    return { cells: q, safe: !q.length };
  }
  // быстрый отсев: клетка держится за участок с родной землёй больше предела — считать дальше нечего
  let stampA = null, stampN = 0; const stampQ = new Int32Array(WIDE_MAX + 8);
  function solid(c, m) {
    if (!stampA || stampA.length !== own.length) { stampA = new Uint32Array(own.length); stampN = 0; }
    const g = ++stampN, lim = homeCut(c); let n = 1, home = false; stampQ[0] = m; stampA[m] = g;
    for (let k = 0; k < n; k++) {
      const i = stampQ[k], x = i % COLS; if (orig[i] === c) home = true;
      if (home && n > lim) return true;
      let j = x > 0 ? i - 1 : i + COLS - 1; if (own[j] === c && stampA[j] !== g && n <= lim) { stampA[j] = g; stampQ[n++] = j; }
      j = x < COLS - 1 ? i + 1 : i - COLS + 1; if (own[j] === c && stampA[j] !== g && n <= lim) { stampA[j] = g; stampQ[n++] = j; }
      j = i - COLS; if (j >= 0 && own[j] === c && stampA[j] !== g && n <= lim) { stampA[j] = g; stampQ[n++] = j; }
      j = i + COLS; if (j < own.length && own[j] === c && stampA[j] !== g && n <= lim) { stampA[j] = g; stampQ[n++] = j; }
    }
    return home && n > lim;
  }
  function cutScan(t) {
    const all = [...cutChk].sort((a, b) => a - b); cutChk.clear();
    const list = all.filter(m => m >= 0);
    // участки под отсчётом у затронутых стран: если связь вернулась — снимаем отсчёт
    const hit = new Set(); for (const m of all) { const v = own[m < 0 ? ~m : m]; if (land(v)) hit.add(v); }
    if (cuts.size) for (const [k, z] of cuts) if (hit.has(z.c) && cutPiece(z.c, z.cells).safe) cuts.delete(k);
    let prev = null; const done = new Set(), drop = new Set(), add = [];
    for (const m of list) {
      const c = own[m];
      if (done.has(m) || !land(c) || (!ringRule && orig[m] === c)) continue;
      if (ringRule && solid(c, m)) continue;
      const p = cutPiece(c, [m]); for (const i of p.cells) done.add(i);
      if (p.safe) continue;
      // участок уже был под отсчётом (целиком или частью) — срок не сбрасываем
      const set = new Set(p.cells); let dl = t + CUT_MS, fresh = true;
      if (!prev) prev = [...cuts];
      for (const [k, z] of prev) if (z.c === c && z.cells.some(i => set.has(i))) { dl = Math.min(dl, z.dl); fresh = false; drop.add(k); }
      add.push([Math.min(...p.cells), { c, dl, cells: p.cells.slice().sort((a, b) => a - b) }]);
      if (fresh && !quietRun && c === me) eventNote(T('Участок отрезан: ') + p.cells.length + ' ' + plural(p.cells.length, T('клетка'), T('клетки'), T('клеток')) + T(' пропадут через 60 с — пробейся к ним'), p.cells[0], true);
    }
    for (const k of drop) cuts.delete(k);
    for (const [k, z] of add) cuts.set(k, z);
  }
  function cutSettle(t) {
    if (!cuts.size) return;
    let any = false; for (const z of cuts.values()) if (z.dl <= t) { any = true; break; } if (!any) return;
    const due = [...cuts].filter(([, z]) => z.dl <= t).sort((a, b) => a[1].dl - b[1].dl || a[0] - b[0]);
    for (const [k, z] of due) {
      cuts.delete(k);
      const p = cutPiece(z.c, z.cells);
      if (p.safe) continue;
      const nw = LIVE && season && season.start + z.dl >= CUTR_T0, ring = ringRule || nw ? ringOwner(z.c, p.cells) : 0;
      const near = new Set(); if (nw) for (const j of p.cells) for (const m of nbs(j)) near.add(own[m]);
      for (const i of p.cells.slice().sort((a, b) => a - b)) {
        let to = orig[i] === z.c || nw && ring && !near.has(orig[i]) ? ring : orig[i];
        // хозяин земли выбыл — участок забирает сосед, у которого вокруг больше всего клеток
        if (!land(to) || !C[to] || !cellsOf[to].length) {
          const cnt = new Map(); for (const j of p.cells) for (const m of nbs(j)) { const w = own[m]; if (land(w) && w !== z.c) cnt.set(w, (cnt.get(w) || 0) + 1); }
          to = [...cnt].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
        }
        if (to) setCell(i, to, 'cut');
      }
      cutErasedN++;
      if (!quietRun && z.c === me) eventNote(T('Отрезанный участок потерян: −') + p.cells.length + ' ' + plural(p.cells.length, T('клетка'), T('клетки'), T('клеток')), p.cells[0], true);
      changed.add(z.c); reconcile(z.dl);
    }
  }
  function dueTime(){
    let next=pctRule?Infinity:pctRuleAt();
    if(!ringRule)next=Math.min(next,ringRuleAt());
    if(!wideRule)next=Math.min(next,wideRuleAt());
    if(!seaRule)next=Math.min(next,seaRuleAt());
    next=Math.min(next,rebDue());
    if(!welAll)next=Math.min(next,welAllAt());
    for(const t of capitSince.values())next=Math.min(next,t+CAPIT_WAIT);
    for(let c=1;c<=N;c++)if(backBy[c])next=Math.min(next,backBy[c]);
    for(const z of cuts.values())next=Math.min(next,z.dl);
    return next;
  }
  function settle(t){
    if(!welAll&&t>=welAllAt()){welAll=true;for(const p of players.values())if(!p.wel)p.wel={n:WEL_N,until:0}}
    if(!ringRule&&t>=ringRuleAt()){ringRule=true;ringSweep()}
    if(!seaRule&&t>=seaRuleAt())seaSet(true);
    if(!wideRule&&t>=wideRuleAt()){wideRule=true;ringSweep(wideLand)}
    if(!pctRule&&t>=pctRuleAt()){pctRule=true;for(let c=1;c<=N;c++)changed.add(c)}
    while(t>=rebDue())rebStep(t);
    reconcile(t);
    cutSettle(t);
    for(let c=1;c<=N;c++){
      if(backBy[c]&&t>=backBy[c]){
        const end=backBy[c];
        if(survived(c)){
          fallAt[c]=null;backBy[c]=0;spared.add(c);
          if(c===me||c===homeIdx())eventNote(C[c].n+T(' удержалась'),capOf[c].core,true);
        }else surrender(c,end,true);
        changed.add(c);reconcile(t);
      }
      if(capitSince.has(c)&&t>=capitSince.get(c)+CAPIT_WAIT){
        const end=capitSince.get(c)+CAPIT_WAIT;
        surrender(c,end,false);reconcile(t);
      }
    }
  }
  function outTick(){
    if(!st||!cellsOf.length||liveLoading)return;
    if(LIVE)syncClock();else if(!st.season.over)settle(seasonT());
    if(!me||lapse||sealed||st.season.over)return;
    const h=homeIdx()||me,o=outOf(h),mo=outOf(me);
    const mk=mo?(mo.out?1:2):0;
    if(mk!==outK){outK=mk;myDirty=true;req()}
    if(o&&!o.out&&st.openSeen!==o.until){st.openSeen=o.until;showBackPopup(h,o)}
    if(o?.out&&o.until-seasonT()<=900000&&st.warnAt!==o.until){
      st.warnAt=o.until;eventNote(C[h].n+T(' · высадка ')+hhmm(o.until),capOf[h].core,true)
    }
    if(me!==h&&cellsOf[h].length&&st.openSeen!=='home'){st.openSeen='home';eventNote(T('Родная страна снова на карте. Нажми «Вернуться».'),capOf[h].core,true)}
    tacticalStatus();
  }
  function capitTick(){if(!LIVE&&st&&!st.season.over)settle(seasonT())}
  function switchTo(c){
    if(!me||!c||c===me||!st||lapse||sealed||st.season.over||LIVE&&!seasonActive())return;
    const h=homeIdx(),o=outOf(c);
    if(o?.out||!(c===h||outOf(me)?.out||LIVE&&freeSwap()))return toast(T('Сейчас перейти нельзя'),true);
    if(LIVE)return submit('switch',{c});
    if(c===h)st.home=null;else if(!h)st.home=C[me].id;
    st.openSeen=0;setMe(c,true);clearTarget();$('#away').hidden=true;save();
  }
  function splash(j,c){
    if(!land(own[j])||own[j]===c||!nbs(j).some(i=>own[i]===c))return [];
    const x=j%COLS,y=Math.floor(j/COLS),pool=new Set();
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      const i=cellIndex(x+dx,y+dy);
      if(i>=0&&land(own[i]))pool.add(i);
    }
    const group=new Set([j]);
    for(const i of group)for(const m of nbs(i))if(pool.has(m))group.add(m);
    return [...group].filter(i=>own[i]!==c).sort((a,b)=>a-b);
  }
  const areaSignature=list=>list.map(i=>i+'-'+own[i]+'-'+(hpOf(i)-dmgOf(i))).join('.');
  let strikeU=null;
  // честные счётчики для плашек: клетки, захваченные по часам сезона, и когда боты страны били в последний раз
  let capHr=[],botT=new Float64Array(1);
  function strike(c,j,area,actor,source){
    const list=area?splash(j,c):[j],taken=[],hits=[],from={};strikeU=source==='bot'?null:actor;
    for(const i of list)(hitCell(i,c)?taken:hits).push(i);
    for(const i of taken){
      if(capCoreSet.has(i))capTaker.set(i,{u:actor,t:seasonT(),v:c});
      const o=own[i];if(land(o)&&o!==c)from[o]=(from[o]||0)+1;
      setCell(i,c,source);
    }
    const pocket=source==='bot'?[]:pockets(c,taken);
    for(const i of pocket){const o=own[i];if(land(o)&&o!==c)from[o]=(from[o]||0)+1;setCell(i,c,source)}
    if(pocket.length>=POCKET_MIN){let vb=0,vn=0;for(const o in from)if(from[o]>vn){vn=from[o];vb=+o}wEvent('pocket',c,vb,pocket[0],pocket.length)}
    if(!quietRun&&me===c&&pocket.length)stamp(T('Котёл закрыт'),'+'+pocket.length+T(' клеток'));
    const hr=Math.floor(seasonT()/36e5);capHr[hr]=(capHr[hr]||0)+taken.length+pocket.length;if(source==='bot')botT[c]=seasonT()+1;
    reconcile(seasonT());
    return {list,hits,taken:taken.concat(pocket),pocket,from};
  }
  function trackStats(s,res,c){
    s.hits=(s.hits||0)+res.list.length;
    for(const i of res.taken){
      s.painted++;
      if(orig[i]===c)s.retaken++;else s.captured++;
    }
  }
  function battleResult(res,j,area){
    rushHit(res,j);
    penSound(!res.taken.length);
    if(res.drop){toast(T('Плацдарм дома: ')+cellsN(res.taken.length)+T(' · 2 минуты врагу нужно на один удар больше'),false,4500);jingle('city-won')}
    else if(area)toast(T('Взято: ')+res.taken.length+T(' · повреждено: ')+res.hits.length);
    else if(res.hits.length)toast(T('Осталось ударов: ')+(hpOf(j)-dmgOf(j))+T(' · если минуту не бить, клетка восстановится'));
    else if(!res.pocket.length)toast(T('Клетка перешла к тебе'));
  }
  function commitMove(j,area,signature){
    if(!LIVE&&st&&!st.season.over)settle(seasonT());
    if(!me||!st||lapse||st.season.over||seasonT()>=SEASON||LIVE&&(!canWrite||!seasonActive()||liveLoading))return toast(T('Ход сейчас недоступен'),true);
    const why=area?canPaint(me,j):mayPaint(me,j);
    if(why)return toast(dropWhy(me,why)||T('Цель изменилась. Выбери клетку заново.'),true);
    const list=area?splash(j,me):[j];
    if(!list.length||areaSignature(list)!==signature){inspectCell(j);return toast(T('Карта успела измениться. Посмотри на цель ещё раз.'),true)}
    tickEnergy();
    if(area&&!unl()&&myBlast()==='limit')return toast(store.limitText,true);
    if(area?(!availableBombs()&&!unl()):(!st.energy.n&&!extraLeft(LIVE&&players.get(myPid))&&!storeRemaining().energy&&!unl()&&!rushLeft()))return toast(area?T('Бомбы закончились'):T('Энергия кончилась. Подожди, пока накопится'),true);
    if(LIVE){submit(area?'area':'hit',{c:me,i:j,owner:own[j],sig:area?signature:''});clearTarget();return}
    if(area){
      if(!unl()){if(myBlast()==='own'){st.bombs--;countBomb(st,Date.now())}else st.usedPaidBombs=(st.usedPaidBombs||0)+1}
      st.stats.bombs++;
    }else if(!unl()){
      if(st.energy.n===maxE())st.energy.t=Date.now();
      if(st.energy.n)st.energy.n--;else st.usedPaidEnergy=(st.usedPaidEnergy||0)+1;
    }
    const ob=own[j],res=strike(me,j,area,'me','me');
    trackStats(st.stats,res,me);onMyMove(area?'area':'hit',me,res,ob);st.stats.byCountry[me]=(st.stats.byCountry[me]||0)+res.taken.length;battleResult(res,j,area);
    clearTarget();capTick(false);renderEnergy();renderMe();saveSoon();req();
  }
  function tap(px,py,pt){
    if(VIEW){evTap(px,py);return}
    if(lapse){if(stage.classList.contains('clean'))cleanMode(false);return}
    const j=cellAt(px,py);if(j<0||!W||liveLoading)return;
    if(GF.arm&&amOwner){godPick(j);return}
    if(isObs()&&$('#start').hidden){
      const v=own[j];if(k()*S<4){gotoCell(j);return}
      toast(land(v)?C[v].n+' · '+cellsN(cellsOf[v].length)+' · '+ord(ranking().indexOf(v)+1)+T(' место')+(teamOf(v)?' · '+T('игроков: ')+teamOf(v):''):T('Море'),false,3000);return;
    }
    if(!me||swapMode){
      // до старта сезона (идёт запись) нажатие на страну тоже открывает её карточку
      if(LIVE&&(!(seasonActive()||signOpen())||!canWrite))return;
      if($('#start').hidden)openStart();
      if(land(own[j]))previewCountry(own[j]);return
    }
    if(!$('#start').hidden||st?.season.over||sealed)return; // открытая вкладка красить не мешает
    if(markArmed){placeMark(j);return}
    if(shieldArmed){placeShield(j);return}
    if(k()*S<(pt==='mouse'?5:8)){gotoCell(j);return}
    if((lookMode&&!bombArmed)||(LIVE&&!canWrite)){inspectCell(j);return}
    if(targetCell)clearTarget(false);
    const why=bombArmed?canPaint(me,j):mayPaint(me,j);
    if(why==='out'){showOutPopup(me);return}
    if(why){nope(j,px,py,dropWhy(me,why)||NEAR[why]||WHY[why]||T('Своя клетка'));return}
    const list=bombArmed?splash(j,me):[j];
    if(!list.length){nope(j,px,py,T('Выбери чужую клетку у своей сухопутной границы'));return}
    commitMove(j,bombArmed,areaSignature(list));
  }

  // Журнал V2. Каждый ход имеет неизменный ключ. Устройства воспроизводят одни и те же намерения,
  // а не присланные клиентом результаты захвата. Записываем только подтверждённые операции.
  const dayUTC = t => new Date(t).toISOString().slice(0,10);
  const KDAY=86400000, JOURNAL='pw2', stepMs=10000;
  let ledger=new Map(),seq=[],cursor=0,modelEdge=-1, nextDef=stepMs,defCredit,closedAt=SEASON,seasonSeed={},sessionKey=0;
  let dirtyHistory=false,playingBack=false,netState=T('Соединение'),pending=null,pendingDay=false,dirtyFrom=Infinity,ckpts=[];
  const results=new Map(),activeDefense=new Set(),controlDirty=new Set();
  const turnOrder=(a,b)=>a.t-b.t||(a.id<b.id?-1:a.id>b.id?1:0);
  const playerCountry=p=>p?.ci||0;
  const timeNow=()=>Math.min(closedAt-1,Math.max(0,Date.now()-season.start));
  const recentXp=(p,t)=>Object.entries(p.xpDays||{}).reduce((sum,[key,value])=>sum+(key>=dayUTC(t-29*KDAY)&&key<=dayUTC(t)?value:0),0);
  const earned=(p,t)=>rankOf(recentXp(p,t));
  // звание за игру (p.rank) и донатное звание в момент t: бонусы не складываются, берётся больший
  const rankE=(p,t)=>t>=SHOP2_T0?RANKS[p.rank]?.e||0:Math.max(RANKS[p.rank]?.e||0,DONS[donAt(p.u,t)]?.e||0);
  const rankR=(p,t)=>t>=SHOP2_T0?RANKS[p.rank]?.r||1:Math.max(RANKS[p.rank]?.r||1,DONS[donAt(p.u,t)]?.r||1);
  // прибавка донатного звания: не входит в общие пределы запаса и скорости
  const donX=(p,t)=>!EUM&&t>=SHOP2_T0&&DONS[donAt(p.u,t)]||null;
  const capacity=(p,t=worldNow())=>EUM?EU_CAP:Math.min(30,BASE_MAX+(p.streak.days>=2?5:0)+(p.streak.days>=7?5:0)+Math.min(10,p.invites*2)+rankE(p,t))+(donX(p,t)?.e2||0);
  // Приветственный бонус новичка: +100 энергии сверх базового запаса — тратятся первыми и не восстанавливаются.
  // Когда они кончились, 4 часа базовый запас копится на 300% быстрее (вчетверо). Новичок — тот, кого нет в итогах прошлых
  // сезонов. В первом сезоне бонус получают вступившие после WEL_T0: сыгранные раньше ходы считаются по-старому.
  const WEL_N=100, WEL_MS=4*36e5, WEL_X=4, WEL_T0=(/^localhost$/.test(location.hostname)&&window.__welT0)||Date.UTC(2026,11,23,16,35);
  const welNew=(s,t)=>!s&&LIVE&&season&&(season.shopRules===1||t>=WEL_T0);
  const welLeft=p=>p&&p.wel?p.wel.n:0;
  const GIFT_MAX=1000, giftLeft=p=>p&&p.gift?p.gift.n:0, qxLeft=p=>p&&p.qx||0, extraLeft=p=>giftLeft(p)+welLeft(p)+frLeft(p)+qxLeft(p);
  // Подарки ходов между игроками: сначала уходят обычные заряды дарителя, потом купленные. Обычных — до 50 в день на дарителя
  // и столько же на получателя, и только после 30 закрашенных клеток, чтобы запасные аккаунты не кормили основной. Купленные без лимита.
  const SEND_MAX=500, SEND_DAY=50, SEND_MIN=30, frLeft=p=>p&&p.fr2?p.fr2.n:0;
  const daily=(a,key)=>a&&a[0]===key?a[1]:0;
  // сколько ходов p может подарить игроку q прямо сейчас: [обычных, купленных]
  function sendRoom(p,q,t){
    const key=dayUTC(t),free=grantMap.get(safeId(p.u))===true;
    const own1=p.stats.painted<SEND_MIN&&!free?0:Math.max(0,Math.min(free?SEND_DAY:p.energy.n,SEND_DAY-daily(p.snd,key),q?SEND_DAY-daily(q.rcv,key):SEND_DAY));
    // ходы, подаренные участнику Discord, передарить нельзя: иначе запасные аккаунты Discord кормили бы основной
    const bk=store.book(p.u);let dcn=0;for(const d of bk?.drops||[])if((d.src==='dc'||d.src==='sec')&&d.kind==='energy'&&d.at<=t&&d.n===season.n&&d.start===season.start)dcn+=d.qty;
    return [own1,Math.max(0,reserve(p,t,bk,season).energy-dcn)];
  }
  const msgIn=s=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f\u2028-\u202e\u2066-\u2069]/g,' ').slice(0,60).trim():'';
  function acceptSend(p,e,t){
    const q=players.get(e.g),n=e.n|0,key=dayUTC(t);
    if(!q)return T('Этот игрок ещё не выбрал страну');if(q===p)return T('Себе дарить нельзя');if(n<1||n>SEND_MAX)return T('Неверное количество');
    const [a,b]=sendRoom(p,q,t);if(n>a+b)return T('Столько ходов подарить нельзя');
    const k=Math.min(n,a);
    if(k){if(grantMap.get(safeId(p.u))!==true)p.energy.n-=k;p.snd=[key,daily(p.snd,key)+k];q.rcv=[key,daily(q.rcv,key)+k]}
    if(n>k)p.usedPaidEnergy=(p.usedPaidEnergy||0)+n-k;
    const f=q.fr2||{n:0,tot:0,l:[]};q.fr2={n:f.n+n,tot:f.tot+n,l:[...f.l,[p.u,n,msgIn(e.m)]].slice(-8)};p.snt=(p.snt||0)+n;return true;
  }
  // Подарок владельца: в первом сезоне в WEL_ALL тот же бонус получают все, кто уже вступил и его не имеет
  const WEL_ALL=(/^localhost$/.test(location.hostname)&&window.__welAll)||Date.UTC(2026,11,23,16,45);
  let welAll=false;
  const welAllAt=()=>LIVE&&season&&season.shopRules!==1?Math.max(0,WEL_ALL-season.start):Infinity;
  const welFast=(p,t)=>!!(p&&p.wel&&p.wel.until>t);
  const interval=(p,t=Date.now())=>LIVE_REGEN/(welFast(p,t)?WEL_X:1)/qMul(p,t)/(donX(p,t)?.r2||1)/Math.min(2,(EUM||p.streak.days>=3?1.5:1)*(EUM?1:rankR(p,t))*(1+Math.min(3,p.caps)*0.1)*((p.march||0)>t?1.5:1));
  function charge(p,t){
    // ускорение новичка кончилось между двумя расчётами: считаем до этого момента быстро, после — обычно
    const w=p.wel?p.wel.until:0;
    if(p.qz&&p.qz.length)for(const b of [w,...p.qz.flatMap(z=>[z[0],z[1]])].sort((a,b)=>a-b)){if(b>p.energy.t&&b<t)chargeTo(p,b-1)}
    else if(w>p.energy.t&&w<t)chargeTo(p,w-1);
    chargeTo(p,t);
  }
  function chargeTo(p,t){
    const e=p.energy,dt=Math.max(0,t-e.t),top=capacity(p,t);
    if(e.n>=top){e.n=top;e.f=0;e.t=t;return}
    const q=e.f+dt/interval(p,t);e.n=Math.min(top,e.n+Math.floor(q));e.f=e.n>=top?0:q-Math.floor(q);e.t=t;
  }
  function credit(p,n,kind,t){
    const key=dayUTC(t);
    if(p.xpDay!==key){p.xpDay=key;p.xpG=0}
    if(kind==='play'){n=Math.min(n,Math.max(0,XP_CAP-p.xpG));p.xpG+=n}
    if(n){p.xpDays[key]=(p.xpDays[key]||0)+n}
    p.rank=earned(p,t);
    if(p.energy.n>capacity(p,t)){p.energy.n=capacity(p,t);p.energy.f=0}
    // бомба от звания: Генерал или донат от Мецената — каждый день, Полковник — раз в 2 дня
    const dn=donAt(p.u,t),bk=p.rank>=5||dn>=4?key:p.rank>=4?'d2-'+Math.floor(t/1728e5):'';
    if(EUM){/* бомбы за звания в турнире не выдаются */}else if(t>=SHOP2_T0){
      // бомбы за звание в игре и за донатное — раздельно, их теперь можно сложить
      const own=p.rank>=5?key:p.rank>=4?'d2-'+Math.floor(t/1728e5):'',n=donX(p,t)?.b||0;
      if(own&&p.supBombDay!==own){p.bombs=Math.min(10,p.bombs+1);p.supBombDay=own}
      if(n&&p.donBombDay!==key){p.bombs=Math.min(10,p.bombs+n);p.donBombDay=key}
    }else if(bk&&p.supBombDay!==bk){p.bombs=Math.min(10,p.bombs+1);p.supBombDay=bk}
    xps.set(p.u,p.xpDays);
  }
  function login(p,t){
    charge(p,t);
    const key=dayUTC(t);
    if(p.lastLogin!==key){
      p.streak.days=p.streak.last===dayUTC(t-KDAY)?p.streak.days+1:p.streak.last===key?p.streak.days:1;
      p.streak.last=key;p.lastLogin=key;
      if(!EUM&&p.streak.days>=5&&p.bombDay!==key){p.bombs=Math.min(10,p.bombs+1);p.bombDay=key}
      credit(p,XP_LOGIN,'bonus',t);
    }
    p.rank=earned(p,t);
  }
  function createParticipant(e,c,t){
    const s=Object.prototype.hasOwnProperty.call(seasonSeed,e.pid)?seasonSeed[e.pid]:null;
    const p={ci:c,c:C[c].id,u:e.u,anon:e.anon===true,first:c,home:null,t,by:(e.by!==e.pid&&players.has(e.by))?e.by:null,
      stats:{painted:0,captured:0,retaken:0,bombs:0,hits:0,points:0},energy:{n:BASE_MAX,t,f:0},
      streak:{days:s?.days||0,last:s?.day||''},xpDays:{...s?.xp},rank:0,lastLogin:s?.login||'',xpG:s?.g||0,xpDay:s?.gd||'',
      bombs:1,bombDay:s?.bombDay||'',supBombDay:s?.supDay||'',invites:0,caps:0,scored:new Map(),useful:new Set(),
      activity:{},byCountry:{},vs:{},invited:false};
    if(EUM){p.energy.n=EU_CAP;p.bombs=EU_BOMB;p.wel={n:EU_KIT,until:0}}else if(welNew(s,t))p.wel={n:WEL_N,until:0};
    if(dirOn()){p.vet=!!s;p.lj=-1;p.fr=0;if(dir2())teamT[c]=Math.max(teamT[c],t-season.start+1);dHello(p,t-season.start);for(const g of gods)if(g.st==='on'&&g.k==='inf'&&godFor(g,p))godInf(p,season.start+g.until)}
    p.caps=capFall.reduce((n,v)=>n+(v===c),0);players.set(e.pid,p);login(p,t);credit(p,0,'bonus',t);return p;
  }
  function controlUpdate(){
    if(!controlDirty.size)return;
    for(const z of controlDirty){
      const owner=own[z.core],prev=capFall[z.ci];
      const by=owner!==z.ci && 2*z.zone.reduce((a,j)=>a+Number(own[j]===owner),0)>z.zone.length?owner:0;
      if(prev!==by){
        for(const p of players.values())if(p.ci===prev||p.ci===by){charge(p,worldNow());p.caps+=p.ci===by?1:-1}
        capFall[z.ci]=by;if(!by&&lost[z.ci].size)activeDefense.add(z.ci);
        if(by)wEvent('cap',z.ci,by,z.core);else wEvent('capback',z.ci,prev,z.core);
      }
    }
    controlDirty.clear();
  }
  // Номер такта и страна полностью определяют выбор бота. Боты не требуют открытой вкладки владельца.
  // Безлимит игрокам и тестовая атака ботов — события владельца в журнале, у всех считаются одинаково.
  const ATK_MAX=60;
  // приказ «нападают на» сам кончается через 30 минут: пока он идёт, молчат большие события и решения стран, а забытый приказ шёл всю ночь.
  // Сыгранное до ATK_T0 не меняется: приказу, который уже шёл, полчаса считаются с этой минуты.
  const LHA=/^localhost$/.test(location.hostname),ATK_MS=LHA&&window.__atkMs||30*60000,ATK_T0=LHA&&window.__atkT0||Date.UTC(2026,11,27,19,0);
  // страну стёрли, пока у неё открыто окно возвращения: с ATK_T0 можно не ждать его конца и уйти в другую, но один раз за окно,
  // иначе игрок прыгал бы через пустую родину из страны в страну. Когда страна закрыта на 12 часов, всё как раньше.
  const canLeave=(p,c,now)=>{const o=outOf(c);return !!o&&(o.out||now>=ATK_T0&&!!p&&p.sw!==o.until)};
  const freeSwap=()=>!!me&&canLeave(players.get(myPid),me,worldNow());
  const grantMap=new Map();let atkOrder=null,atkCredit=new Float64Array(1);
  // ---------- всемирная война: владелец включает, боты всех стран нападают на соседей ----------
  // Каждый такт берём случайные клетки суши (случай зависит только от номера такта) и, если рядом чужая страна, она бьёт.
  // Страны с живыми игроками по умолчанию в стороне. У каждой страны раз в час меняется напор — кто-то наступает, кто-то держится.
  let warOrder=null,landIdx=null,portIdx=null;
  const WAR_LV=[[30,3000],[80,8000],[160,16000]];
  const warOn=()=>!!warOrder&&timeNow()<warOrder.until;
  const warSkip=()=>{const x=new Set();if(warOrder&&!warOrder.p)for(const p of players.values())if(!p.obs)x.add(p.ci);return x};
  // узкая вода (канал или пролив шириной в одну клетку) для ботов — как суша: Панамский канал, Ла-Манш, Гибралтар…
  // В первом сезоне — с NARROW_T0, чтобы сыгранное раньше считалось по-старому
  const NARROW_T0=(/^localhost$/.test(location.hostname)&&window.__narT0)||Date.UTC(2026,11,24,19,45);
  let narrowMap=null;
  const narrowOn=t=>season.shopRules===1||season.start+t>=NARROW_T0;
  function narrow(i){
    if(!narrowMap){narrowMap=new Map();for(const [a,L] of portOf){const s=new Set();for(const l of L)for(const b of l.to.cells){let x=Math.abs(a%COLS-b%COLS);x=Math.min(x,COLS-x);if(Math.max(x,Math.abs(((a/COLS)|0)-((b/COLS)|0)))<=2)s.add(b)}if(s.size)narrowMap.set(a,[...s].sort((p,q)=>p-q))}}
    return narrowMap.get(i)||[];
  }
  function warIdx(){landIdx=[];for(let i=0;i<orig.length;i++)if(land(orig[i]))landIdx.push(i);portIdx=[...portOf.keys()].sort((a,b)=>a-b)}
  function warStep(t){
    const o=warOrder;if(!o)return;
    if(t>=o.until){warOrder=null;return}
    if(!landIdx)warIdx();
    let x=(Math.imul(Math.floor(t/stepMs)+1,0x9E3779B1)^0x5bd1e995)>>>0||1;
    const rnd32=()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x};
    const hour=Math.floor(t/36e5),push=a=>{let h=(Math.imul(a,0x85EBCA6B)^Math.imul(hour+7,0xC2B2AE35))>>>0;h=Math.imul(h^(h>>>15),0x2C1B3C6D)>>>0;h=(h^(h>>>13))>>>0;return 26+Math.floor((h&1023)*(h&1023)*230/1046529)};
    const skip=warSkip(),[limit,tries]=WAR_LV[o.lv],nar=narrowOn(t);let budget=limit;
    const fight=(a,i)=>{
      const v=own[i];if(!land(a)||!land(v)||a===v||skip.has(a)||skip.has(v)||capFall[a]||(rnd32()&255)>=push(a)||canPaint(a,i)||dirHP.size&&dir2()&&dirHP.has(i))return;
      const pl=o.p&&dirOn()&&teamT[v]>0,pa=o.p&&dirOn()&&teamT[a]>0;if(pl&&(capCoreSet.has(i)||!warRoom(v,t,2))||pa&&!warRoom(a,t,3))return;
      for(let k=Math.min(8,Math.max(1,hpOf(i)-dmgOf(i)));k>0&&budget>0&&own[i]!==a;k--){budget--;strike(a,i,false,'','bot')}
      if(own[i]!==v){if(pl)warCap.get(v)[2]++;if(pa)warCap.get(a)[3]++}
      controlUpdate();
    };
    for(let k=0;k<4&&portIdx.length;k++){
      const i=portIdx[rnd32()%portIdx.length],l=portOf.get(i),to=l[rnd32()%l.length].to.cells;fight(own[to[rnd32()%to.length]],i);
    }
    for(let k=0;k<tries&&budget>0;k++){
      const i=landIdx[rnd32()%landIdx.length],v=own[i],x=i%COLS;let a=0,w=own[x>0?i-1:i+COLS-1];
      if(w!==v&&w!==WATER&&w!==GRAY)a=w;
      else if((w=own[x<COLS-1?i+1:i-COLS+1])!==v&&w!==WATER&&w!==GRAY)a=w;
      else if(i>=COLS&&(w=own[i-COLS])!==v&&w!==WATER&&w!==GRAY)a=w;
      else if(i+COLS<own.length&&(w=own[i+COLS])!==v&&w!==WATER&&w!==GRAY)a=w;
      if(!a&&nar)for(const n of narrow(i))if(own[n]!==v&&land(own[n])){a=own[n];break}
      if(a)fight(a,i);
    }
  }
  // Турнир: пять походов одновременно. Нападает и защищается только страна без живого игрока; столицы не трогают,
  // половина родной земли остаётся всегда, поэтому карта живёт, но сами боты никого не стирают.
  const EUW_N=5; let euW=[];
  function euBotStep(t){
    if(!EUM||!LIVE||!season)return;
    // у страны с игроком боты сами не нападают, даже если он давно не ходил: чужая земля должна быть взята его руками
    const held=new Set();for(const p of players.values())if(!p.obs)held.add(p.ci);
    const free=c=>land(c)&&!!C[c]&&!held.has(c)&&cellsOf[c].length>0,q0=Math.floor(t/stepMs);
    for(let k=0;k<EUW_N;k++){
      let w=euW[k];
      if(w&&w.q&&(t>=w.e||w.n<=0||!free(w.a)||!free(w.b)||capFall[w.a]))w=euW[k]={r:t+90000+dRnd(q0,k,3)%240000};
      if(w&&!w.q&&t<w.r)continue;
      if(!w||!w.q){
        if(!landIdx)warIdx();
        let x=dRnd(q0,k,77)||1;const rnd=()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x};
        for(let z=0;z<60;z++){
          const i=landIdx[rnd()%landIdx.length],b=own[i];if(!free(b)||cellsOf[b].length<=start0[b]*.55||capCoreSet.has(i))continue;
          let a=0;for(const m of nbs(i)){const v=own[m];if(v!==b&&free(v)&&!capFall[v]&&cellsOf[v].length<start0[v]*1.6+200){a=v;break}}
          if(!a||canPaint(a,i))continue;
          euW[k]={a,b,n:Math.max(8,Math.min(80,Math.round(start0[b]*.04))),e:t+1200000,q:[i]};break;
        }
        continue;
      }
      let hits=2;
      while(hits>0&&w.n>0){
        while(w.q.length&&(own[w.q[0]]!==w.b||capCoreSet.has(w.q[0])||canPaint(w.a,w.q[0])))w.q.shift();
        if(!w.q.length){w.n=0;break}
        const i=w.q[0];hits--;strike(w.a,i,false,'','bot');
        if(own[i]===w.a){w.n--;w.q.shift();for(const m of nbs(i))if(own[m]===w.b&&!w.q.includes(m))w.q.push(m)}
        controlUpdate();
      }
    }
  }
  function attackStep(t){
    const o=atkOrder;if(!o)return;
    if(t>=o.until){atkOrder=null;atkCredit.fill(0);return}
    // несколько целей: на каждую нападают в полную силу, а друг на друга цели не нападают
    if(o.cs){const set=new Set(o.cs);for(const to of o.cs)attackOne(t,to,o.f,set)}else attackOne(t,o.c,o.f,null);
  }
  function attackOne(t,to,from,targets){
    if(!cellsOf[to]||!cellsOf[to].length)return;
    const cand=[],nar=narrowOn(t),foe=n=>{const v=own[n];return land(v)&&v!==to&&(!from||v===from)&&!(targets&&targets.has(v))?v:0};
    for(const j of cellsOf[to]){const x=j%COLS;let v=foe(x>0?j-1:j+COLS-1)||foe(x<COLS-1?j+1:j-COLS+1)||(j>=COLS?foe(j-COLS):0)||(j+COLS<own.length?foe(j+COLS):0);if(!v&&nar)for(const n of narrow(j))if(v=foe(n))break;if(v)cand.push(j*256+v)}
    // нападающий назван, но рядом его нет — бьёт морским путём
    if(!cand.length&&from&&nar)for(const j of cellsOf[to]){const L=portOf.get(j);if(L&&L.some(l=>l.to.cells.some(n=>foe(n))))cand.push(j*256+from)}
    if(!cand.length)return;
    cand.sort((a,b)=>a-b);
    const att=[...new Set(cand.map(x=>x&255))].sort((a,b)=>a-b);
    let budget=60;
    for(const a of att){
      const inc=(online(a,season.start+t)+1)*stepMs/(LIVE_REGEN*0.1);
      atkCredit[a]=Math.min(20,atkCredit[a]+Math.round(inc*1e6)/1e6);
      const mine=cand.filter(x=>(x&255)===a);if(!mine.length)continue;
      const seed=((Math.imul(a,48271)^Math.imul(Math.floor(t/stepMs),1664525))>>>0)%mine.length;let q=0;
      while(atkCredit[a]>=1&&budget>0){
        atkCredit[a]--;budget--;
        let j=-1;
        for(const x of mine){const i=Math.floor(x/256);if(own[i]===to&&dmgOf(i)&&dmgBy[i]===a){j=i;break}}
        for(let l=0;l<mine.length&&j<0;l++){const i=Math.floor(mine[(seed+q+l)%mine.length]/256);if(own[i]===to&&!canPaint(a,i))j=i}
        q++;if(j<0)break;
        strike(a,j,false,'','bot');controlUpdate();
      }
    }
  }
  // ---------- живой фронт: набеги ботов, стычки рядом и случайные события ----------
  // Всё считается из журнала ходов: у каждого устройства выходит одно и то же. Состояние держится на страну с игроками.
  // Страну делят её игроки: до восьми фронтов, на каждом свои набеги и события. Игрок попадает на фронт, рядом с которым бьёт.
  // Никто не решает за других: сила набега растёт с числом игроков на фронте, укрепляет и срывает его каждый своими клетками.
  // Сеанс: первый удар → 75 с тишины → 30 с предупреждение → набег 45 с → 2 минуты слабой границы у соседа → событие → новый набег.
  // Боты бьют медленнее самого игрока (50, 70, 90% его темпа), не трогают города и столицу и останавливаются, когда игрок ушёл.
  const D_FIRST=75000,D_WARN=30000,D_RAID=45000,D_BIG=75000,D_OPEN=120000,D_IDLE=90000,D_GONE=300000,D_LAND=48*36e5,D_LAND2=12*36e5; // страна «без игроков»: в сезоне 1 — 48 ч без ударов, со второго — 12 ч
  const D_FRONTS=8,D_NEAR=25,D_FAR=45,D_CROWD=20,D_FORT=8;
  const RUSH_EVERY=9e5,RUSH_MS=6e4;
  let dir=new Map(),dirC=new Map(),dirHP=new Map(),teamT=new Float64Array(1),warCap=new Map();
  // В первом сезоне — с DIR_T0 по часам модели: всё сыгранное раньше считается по-старому
  const LH=/^localhost$/.test(location.hostname),DIR_T0=LH&&window.__dirT0||Date.UTC(2026,11,24,20,30);
  const dirOn=()=>LIVE&&!!season&&(season.shopRules===1||worldNow()>=DIR_T0||LH&&window.__dirOn===true);
  // со второго сезона: умные боты стран без игроков (операция «столица», месть, удары по тонкой границе) и большие события без создателя
  const dir2=()=>LIVE&&!!season&&(season.shopRules===1||LH&&window.__dir2===true);
  const REV_GAP=3*36e5,REV_MS=6e5,REV_DAY=150; // вернулся после 3 часов — 10 минут двойного опыта, не больше 150 сверху в день
  const VEN_N=25,CAP_MS=3e5,CAP_GAP=15e5;
  const bigNew=()=>({at:-1,seen:-1e12,n:0,last:'',off:false});let big=bigNew();
  // с EV_T0: большие события каждые 10–15 минут и рядом с игроками, десант в тылу; 31 декабря и 1 января — подарки под ёлками
  const EV_T0=LH&&window.__evT0||Date.UTC(2026,11,28,4,40),NY_A=LH&&window.__nyA||Date.UTC(2026,11,31),NY_B=LH&&window.__nyB||Date.UTC(2027,0,2);
  const evOn=t=>dir2()&&season.start+t>=EV_T0,nyOn=w=>w>=NY_A&&w<NY_B;
  const dRnd=(...a)=>{let h=2166136261;for(const x of a){h=Math.imul(h^(x|0),16777619);h^=h>>>13}h=Math.imul(h^(h>>>16),0x45d9f3b);return (h^(h>>>16))>>>0};
  const playerLand=(v,t)=>teamT[v]>0&&t+1-teamT[v]<(dir2()?D_LAND2:D_LAND);
  const dDist=(i,j)=>{let x=Math.abs(i%COLS-j%COLS);x=Math.min(x,COLS-x);const y=((i/COLS)|0)-((j/COLS)|0);return x*x+y*y};
  const dClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const dNew=(c,k)=>({c,key:c*16+k,ph:'off',at:0,a0:0,hit:-1,last:0,j:-1,w:0,pace:[],who:{},lvl:1,win:0,lose:0,help:0,id:0,z:[],st:[],need:0,fort:{},lim:0,len:0,cr:0,tk:[],re:0,from:0,part:{},hum:-1,hc:0,ht:0,vet:-1,nb:false,ev:null,evAt:0,evL:'',sk:[],skAt:0});
  // общее для страны: счётчики, потери за день, договоры и последние итоги (из них клиент выдаёт жетоны)
  const dCo=c=>{let d=dirC.get(c);if(!d)dirC.set(c,d={seq:0,rs:0,day:-1,dl:0,db:0,truce:{},out:[]});return d};
  const dOut=(s,o)=>{const d=dCo(s.c);d.out.push(Object.assign(o,{id:++d.rs,key:s.key,help:s.help}));if(d.out.length>16)d.out.shift()};
  const dFronts=c=>{const L=[];for(let k=0;k<D_FRONTS;k++){const s=dir.get(c*16+k);if(s&&s.ph!=='off')L.push(s)}return L};
  const dHot=s=>s.ph==='warn'||s.ph==='raid'||s.ph==='open';
  // сколько игроков бьётся на этом фронте последние две минуты
  const dN=(s,t)=>{let n=0;for(const u in s.who)if(s.who[u]>t-120000)n++;return dClamp(n,1,D_CROWD)};
  const dirBusy=()=>{for(const s of dir.values())if(s.ph!=='off')return true;return false};
  // клетки вокруг точки (окно с заворотом по долготе)
  function dWin(j,R,fn){
    const x0=j%COLS,y0=(j/COLS)|0;
    for(let y=Math.max(0,y0-R);y<=Math.min(ROWS-1,y0+R);y++)for(let d=-R;d<=R;d++)fn(y*COLS+(x0+d+COLS)%COLS);
  }
  const dCity=i=>cityHP.has(i)||capCoreSet.has(i);
  const dBot=(v,c,t)=>land(v)&&v!==c&&!playerLand(v,t);
  const dBy=(a,b)=>a[0]-b[0]||a[1]-b[1];
  // клетки страны c, до которых дотягиваются соседи-боты: [расстояние, клетка, сосед]
  function dFront(c,s,t){
    const out=[],tr=dCo(c).truce,ok=v=>dBot(v,c,t)&&!capFall[v]&&!(tr[v]>t)&&cellsOf[v].length>=3;
    const see=i=>{if(own[i]!==c||dCity(i))return;for(const n of nbs(i))if(ok(own[n])){out.push([dDist(i,s.j),i,own[n]]);return}};
    dWin(s.j,40,see);
    if(!out.length)for(const i of cellsOf[c])see(i);
    if(!out.length)for(const i of cellsOf[c]){const l=portOf.get(i);if(!l||dCity(i))continue;let v=0;for(const x of l)for(const n of x.to.cells)if(!v&&ok(own[n]))v=own[n];if(v)out.push([dDist(i,s.j),i,v])}
    return out.sort(dBy);
  }
  // чужие клетки ботов, которые страна c может красить прямо сейчас
  function dEdge(c,s,t){
    const out=[],see=i=>{const v=own[i];if(!dBot(v,c,t)||dCity(i))return;for(const n of nbs(i))if(own[n]===c){out.push([dDist(i,s.j),i,v]);return}};
    dWin(s.j,40,see);
    if(!out.length)for(const i of cellsOf[c])for(const n of nbs(i))see(n);
    if(!out.length)for(const i of cellsOf[c]){const l=portOf.get(i);if(l)for(const x of l)for(const n of x.to.cells)if(dBot(own[n],c,t)&&!dCity(n))out.push([dDist(n,s.j),n,own[n]])}
    const seen=new Set();return out.sort(dBy).filter(x=>!seen.has(x[1])&&seen.add(x[1]));
  }
  // связный кусок страны v от клетки i0 вглубь, без городов
  function dBlob(i0,v,n){
    const q=[i0],seen=new Set(q);
    for(let k=0;k<q.length&&q.length<n;k++)for(const x of nbs(q[k]))if(own[x]===v&&!seen.has(x)&&!dCity(x)){seen.add(x);q.push(x);if(q.length>=n)break}
    return q;
  }
  function dTake(a,i){for(let k=0;k<12&&own[i]!==a;k++)strike(a,i,false,'','bot');controlUpdate();return own[i]===a}
  // куда бить дальше: клетка списка, у которой больше всего соседей нападающего — фронт идёт ровно и не режет страну на куски
  function dNext(list,v,a){
    let best=-1,bs=-1;
    for(const i of list){if(own[i]!==v||dCity(i)||canPaint(a,i))continue;let n=0;for(const x of nbs(i))if(own[x]===a)n++;if(n>bs){bs=n;best=i}}
    return best;
  }
  // клеток в минуту у всех игроков фронта вместе
  const dPace=(s,t)=>{let n=0;const b=Math.floor(t/1e4);for(const [a,x] of s.pace)if(a>b-18)n+=x;return dClamp(n/dClamp((t-s.a0)/6e4,1,3),6,28*dN(s,t))};
  // сколько ещё земли страна может потерять от набегов сегодня: 15% минус уже потерянное и минус набеги, что идут на других фронтах
  function dRoom(s,t){
    const c=s.c,o=dCo(c),d=Math.floor((season.start+t)/864e5);if(o.day!==d){o.day=d;o.dl=0;o.db=cellsOf[c].length}
    let busy=0;for(const f of dFronts(c))if(f!==s&&dHot(f))busy+=f.lim;
    return Math.max(3,Math.round(Math.max(o.db,cellsOf[c].length)*.15))-o.dl-busy;
  }
  function dSession(s,t,j){Object.assign(s,{a0:t,w:0,ph:'calm',at:t+D_FIRST,evAt:0,pace:[],who:{},ev:null,help:0,z:[],tk:[],st:[],hum:-1,j});if(!s.sk.length)s.skAt=t;if(dir2()){s.evAt=t+45000;s.fst=1}}
  function dSlot(c,p){
    let k=0;while(k<D_FRONTS){const q=dir.get(c*16+k);if(!q||q.ph==='off')break;k++}
    if(k===D_FRONTS)return null;
    const old=dir.get(p.fr),s=dNew(c,k);if(old&&old.c===c)Object.assign(s,{lvl:old.lvl,win:old.win,lose:old.lose,evL:old.evL});
    dir.set(s.key,s);return s;
  }
  // фронт, к которому относится удар: участок идущего набега → ближний фронт → новый
  function dFind(p,c,j){
    const L=dFronts(c);let best=null,bd=Infinity;
    for(const s of L)if(dHot(s))for(const z of s.z){const d=Math.min(dDist(j,z.cells[0]),s.st.length?dDist(j,s.st[0]):Infinity);if(d<=196&&d<bd){bd=d;best=s}}
    if(best)return best;
    for(const s of L)if(s.ev&&s.ev.k==='cap'&&s.ev.cells.includes(j))return s; // бьёт по дороге к столице — значит, он в операции
    for(const s of L)if(s.hit<0||dDist(j,s.j)<=D_NEAR*D_NEAR)return s;
    for(const s of L){const d=dDist(j,s.j);if(d<bd){bd=d;best=s}}
    return best&&bd<=D_FAR*D_FAR?best:dSlot(c,p)||best;
  }
  // игрок вошёл в игру: вокруг просыпаются соседи; набег начнётся только после первых ударов
  function dHello(p,t){
    const c=p.ci,L=dFronts(c);if(L.length)return;
    const s=dSlot(c,p),j=p.lj>=0?p.lj:capOf[c]?capOf[c].core:cellsOf[c].reduce((m,i)=>m<0||i<m?i:m,-1);
    Object.assign(s,{ph:'calm',at:Infinity,hit:-1,a0:t,last:t,skAt:t,j});
  }
  function dTouch(p,c,t,j,res){
    const s=dFind(p,c,j);p.fr=s.key;
    if(s.hit<0||t-s.hit>D_GONE)dSession(s,t,j);
    s.hit=s.last=t;s.j=j;s.who[p.u]=t;teamT[c]=t+1;
    if(p.vet||season.start+t-p.t>600000)s.vet=t;
    // обида соседа-бота: отнял 25 клеток — через 10–20 минут он готов мстить
    if(dir2())for(const k in res.from){const v=+k;if(!dBot(v,c,t))continue;const o=dCo(c),q=o.rev||(o.rev={}),x=q[v]||(q[v]={n:0,due:0,i:j});x.n+=res.from[k];x.i=j;if(!x.due&&x.n>=VEN_N)x.due=t+600000+(dRnd(c,v,x.n,Math.floor(t/1000))%61)*10000}
    const n=res.taken.length;if(n){const b=Math.floor(t/1e4),q=s.pace[s.pace.length-1];if(q&&q[0]===b)q[1]+=Math.min(n,8);else s.pace.push([b,Math.min(n,8)]);while(s.pace[0][0]<=b-18)s.pace.shift()}
    if(dHot(s)&&(s.z.some(q=>res.from[q.foe])||res.list.some(i=>s.z.some(q=>q.cells.includes(i)))))s.part[p.u]=(s.part[p.u]||0)+1;
    // место сбора взято раньше удара — набега не будет
    if(s.ph==='warn'&&s.need&&dGot(s)>=s.need)dJudge(s,t,true);
    const e=s.ev;if(e&&e.foe&&res.from[e.foe]){e.who[p.u]=1;if(e.k==='ally')e.got+=res.from[e.foe]}
    // живые противники: пока люди отбирают клетки у этой страны, боты на этот её фронт не лезут
    for(const k in res.from)for(const f of dFronts(+k)){if(dDist(j,f.j)>3600)continue;if(t-f.ht>180000){f.ht=t;f.hc=0}f.hc+=res.from[k];if(f.hc>=5)f.hum=t}
  }
  const dGot=s=>s.st.reduce((n,i)=>n+(own[i]===s.c?1:0),0);
  // «Укрепить»: каждый игрок один раз за набег ставит щиты на несколько клеток участка — чем больше людей, тем крепче граница
  function dFort(p,c,t,i){
    const s=dFronts(c).find(f=>(f.ph==='warn'||f.ph==='raid')&&f.z.some(z=>z.cells[0]===i));if(!s)return T('Набег уже закончился');
    if(s.fort[p.u])return T('Ты уже укрепил этот участок');
    const L=[];for(const z of s.z)for(const x of z.cells)if(L.length<D_FORT&&own[x]===c&&!((shields.get(x)||[0,0])[1]>t))L.push(x);
    if(!L.length)return T('Участок уже укреплён');
    for(const x of L)shields.set(x,[c,t+180000]);s.fort[p.u]=1;s.part[p.u]=(s.part[p.u]||0)+1;s.last=t;return true;
  }
  // граница нападавшего слабеет: 40 его клеток рядом с местом набега вдвое менее прочные
  function dWeak(s,till){for(const z of s.z){let i0=-1;for(const i of z.cells){for(const n of nbs(i))if(own[n]===z.foe&&!z.cells.includes(n)&&!dCity(n)){i0=n;break}if(i0>=0)break}if(i0>=0)for(const i of dBlob(i0,z.foe,40))dirHP.set(i,[till,1,z.foe])}}
  function dBlocked(s,t){
    const c=s.c;if(capFall[c]||cellsOf[c].length<4||s.hum>=0&&t-s.hum<180000)return true;
    if(warOrder&&t<warOrder.until&&warOrder.p)return true;
    if(atkOrder&&(atkOrder.c===c||atkOrder.cs&&atkOrder.cs.includes(c)))return true;
    // страна и так потеряла половину земли — вместо набега подмога
    if(start0[c]>=50&&cellsOf[c].length<start0[c]*.5){if(!s.ev&&!s.evAt){s.help=1;s.evAt=t}return true}
    return false;
  }
  // останется ли страна цельной, если забрать этот кусок: набег не должен отрезать людям полстраны
  function dWhole(c,cells){
    const cut=new Set(cells),want=new Set();for(const i of cells)for(const n of nbs(i))if(own[n]===c&&!cut.has(n))want.add(n);
    if(want.size<2)return want.size>0;
    const q=[[...want][0]],seen=new Set(q);let left=want.size-1;
    for(let k=0;k<q.length&&left;k++)for(const n of nbs(q[k]))if(own[n]===c&&!cut.has(n)&&!seen.has(n)){seen.add(n);q.push(n);if(want.has(n))left--}
    return !left;
  }
  // самое тонкое место границы рядом с боем: меньше всего своих клеток вокруг
  function dThin(c,L,bn,id){
    const K=[],G=[];for(const x of L.slice(0,60)){let n=0;dWin(x[1],3,i=>{if(own[i]===c)n++});if(n>=6)K.push([n,x[0],x[1],x])}
    K.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
    for(const q of K.slice(0,14)){if(G.length>=4)break;if(dWhole(c,dBlob(q[2],c,bn)))G.push(q[3])}
    return G.length?G[dRnd(c,id,12)%G.length]:L[dRnd(c,id,11)%Math.min(L.length,14)];
  }
  function dWarn(s,t){
    const c=s.c,o=dCo(c),L=dFront(c,s,t),size=cellsOf[c].length,gs=s.gs||1,room=s.gs?1e9:dRoom(s,t),n=dN(s,t);if(!L.length||room<1){s.at=t+180000;if(!s.ev&&!s.evAt)s.evAt=t+30000;return}
    const id=++o.seq,nb=!(s.vet>=0&&t-s.vet<180000),two=!nb&&s.w%3===2,D2=dir2();
    // месть: сосед, у которого отняли землю, бьёт туда, где её взяли, и в полтора раза сильнее
    let ven=0;if(D2&&!nb&&o.rev){const q=Object.keys(o.rev).map(Number).filter(v=>o.rev[v].due&&o.rev[v].due<=t&&L.some(x=>x[2]===v)).sort((x,y)=>o.rev[x].due-o.rev[y].due||x-y);if(q.length)ven=q[0]}
    const vk=ven?1.5:1;s.lim=Math.max(1,Math.round(Math.min(room,(nb?5:25)*n*gs*vk,Math.max(1,Math.round(size*.05*gs*vk)))));s.nb=nb;
    const bn=Math.ceil(s.lim*(two?.9:1.6))+3;let a;
    if(ven){const j=o.rev[ven].i;a=L.filter(x=>x[2]===ven).sort((x,y)=>dDist(x[1],j)-dDist(y[1],j)||x[1]-y[1])[0];delete o.rev[ven]}
    else a=D2?dThin(c,L,bn,id):L[dRnd(c,id,11)%Math.min(L.length,14)];
    if(D2)s.rv=ven;
    s.z=[{foe:a[2],cells:dBlob(a[1],c,bn)}];
    if(two){const b=L.find(x=>x[2]!==a[2]&&dDist(x[1],a[1])>16)||L.find(x=>dDist(x[1],a[1])>100);if(b)s.z.push({foe:b[2],cells:dBlob(b[1],c,Math.ceil(s.lim*.9)+3)})}
    // место сбора: клетки врага у границы, по восемь на каждого игрока фронта; их броня вдвое слабее
    s.st=[];for(const z of s.z){let i0=-1;for(const i of nbs(z.cells[0]))if(own[i]===z.foe&&!dCity(i)){i0=i;break}if(i0>=0)for(const i of dBlob(i0,z.foe,Math.ceil(8*n/s.z.length)))if(!s.st.includes(i)){s.st.push(i);dirHP.set(i,[t+D_WARN,1,z.foe])}}
    s.need=s.st.length>=4?Math.ceil(s.st.length*.65):0;
    Object.assign(s,{id,ph:'warn',at:t+D_WARN,from:t,len:s.z.length>1?D_BIG:D_RAID,part:{},fort:{},tk:[],cr:0});
  }
  function dRaid(s,t){
    const c=s.c,f=s.nb?1:Math.min(1,[.5,.7,.9][Math.min(s.w,2)]*s.lvl),rate=(s.nb?6.7*dN(s,t):Math.max(4,dPace(s,t)*f))*(s.gs||1);
    s.cr+=rate/6;
    // обстрел: трещины на границе, сам по себе клеток не забирает
    for(const z of s.z){const e=z.cells.filter(i=>own[i]===c&&!canPaint(z.foe,i)&&hpOf(i)-dmgOf(i)>=2);for(let k=0;k<2&&e.length;k++){const i=e[dRnd(c,s.id,t/stepMs,k)%e.length];if(hpOf(i)-dmgOf(i)>=2)strike(z.foe,i,false,'','bot')}}
    for(let g=0,m=0;s.tk.length<s.lim&&g<250&&m<s.z.length;g++){
      const z=s.z[(s.tk.length+m)%s.z.length],i=dNext(z.cells,c,z.foe);if(i<0){m++;continue}
      const cost=Math.max(1,(hpOf(i)-dmgOf(i))/2);if(s.cr<cost)break;s.cr-=cost;
      if(dTake(z.foe,i)){s.tk.push(i);m=0}else m++;
    }
  }
  // итог набега; foil — место сбора взяли до удара
  function dJudge(s,t,foil){
    const c=s.c,foes=s.z.map(z=>z.foe),rem=s.tk.filter(i=>foes.includes(own[i])).length,ok=foil||rem<=Math.floor(s.tk.length*.34),who=Object.keys(s.part).filter(u=>s.part[u]>=2).sort();
    if(foil){s.re=t;dWeak(s,t+D_OPEN)}
    if(ok){s.win++;s.lose=0;s.lvl=Math.min(1.3,Math.round((s.lvl+.12)*100)/100);for(const u of who){const p=players.get(safeId(u));if(p)credit(p,15,'bonus',season.start+t)}}
    else{s.lose++;s.win=0;s.lvl=Math.max(.6,Math.round((s.lvl-.2)*100)/100);if(s.lose>=2){s.lose=0;s.help=1}}
    dCo(c).dl+=rem;dOut(s,{k:foil?'foil':ok?'held':'lost',t,foe:foes[0],n:s.tk.length,rem,win:s.win,who});
    s.gs=0;s.w++;s.ph='calm';s.at=s.re+240000+(s.help?120000:0);if(!s.ev)s.evAt=s.help?t+10000:s.re+(foil?60000:150000);
  }
  // ---- операция «столица»: столица соседа без игроков и дорога к ней слабеют на 5 минут ----
  // путь от нашей границы до города по земле соседа
  function dPath(c,v,core){
    const from=new Map([[core,-1]]),q=[core];
    for(let k=0;k<q.length&&q.length<1200;k++){
      const i=q[k];if(nbs(i).some(n=>own[n]===c)){const L=[];for(let x=i;x>=0;x=from.get(x))L.push(x);return L}
      for(const n of nbs(i))if(own[n]===v&&!from.has(n)){from.set(n,i);q.push(n)}
    }
    return null;
  }
  function dCapEv(s,t,id){
    if(LH&&window.__noCap)return null;
    const c=s.c,o=dCo(c),n=Math.min(4,dN(s,t)),max=dClamp(Math.round(dPace(s,t)*4),36,60+30*n),L=[],seen=new Set();
    for(const x of dEdge(c,s,t)){
      const v=x[2];if(seen.has(v))continue;seen.add(v);const z=capOf[v];
      if(!z||capFall[v]||own[z.core]!==v||o.truce[v]>t||o.capV&&o.capV[v]>t||dFronts(c).some(f=>f.ev&&f.ev.k==='cap'&&f.ev.foe===v))continue;
      const path=dPath(c,v,z.core);if(!path||path.length>20)continue;
      const Z=new Set(z.zone),need=Math.floor(z.zone.length/2)+1,have=z.zone.filter(i=>own[i]===c).length,inZ=path.filter(i=>Z.has(i)).length,cost=path.length-inZ+Math.max(need-have,inZ)+Math.ceil(hpRaw(z.core)/2)-1;
      if(cost<=max)L.push([cost,v,path,need]);
    }
    if(!L.length)return null;
    const [cost,v,path,need]=L.sort(dBy)[dRnd(c,id,21)%Math.min(2,L.length)],z=capOf[v],W=new Set(path);
    for(const i of path)for(const m of nbs(i))if(own[m]===v&&!dCity(m))W.add(m);
    for(const i of z.zone)if(dBot(own[i],c,t))W.add(i);
    const cells=[...W].sort((a,b)=>a-b);for(const i of cells)dirHP.set(i,[t+CAP_MS,i===z.core?1:2,own[i]]);
    (o.capV||(o.capV={}))[v]=t+36e5;s.capAt=t+CAP_GAP;
    return {k:'cap',foe:v,cells,path,need,cost,until:t+CAP_MS};
  }
  // ---- случайные события ----
  // размер задания растёт с числом игроков на фронте, награду получает каждый, кто бил по этому соседу
  function dEvent(s,t){
    const c=s.c,o=dCo(c),n=dN(s,t),n4=Math.min(n,4),id=++o.seq,E=dEdge(c,s,t),near=E.slice(0,14),pick=n=>near[dRnd(c,id,n)%near.length];if(!near.length)return null;
    if(dir2()&&!s.help){
      const e=t>=(s.capAt||0)?dCapEv(s,t,id):null,one=s.fst;s.fst=0;
      if(e){s.evL='cap';return Object.assign(e,{id,from:t,got:0,who:{}})}
      if(one)return null; // первым заданием сеанса бывает только столица
    }
    const mk={
      mut(){const a=pick(1),cells=dBlob(a[1],a[2],Math.min(100,20*n));if(cells.length<10)return null;for(const i of cells)dirHP.set(i,[t+180000,2,a[2]]);return {k:'mut',foe:a[2],cells,need:Math.ceil(cells.length*.6),until:t+180000}},
      car(){const a=pick(2),m=Math.min(25,3+2*n),q=dBlob(a[1],a[2],6*m+6),cells=[];for(let k=0;k<m;k++)if(q[5+6*k]!=null)cells.push(q[5+6*k]);if(cells.length<5)return null;return {k:'car',foe:a[2],cells,need:Math.ceil(cells.length*.8),until:t+240000}},
      ally(){
        // два соседа игрока, которые граничат между собой: одного бьют, он просит помощи
        const mine=new Set(E.map(x=>x[2])),P=new Map();
        dWin(s.j,40,i=>{const v=own[i];if(!mine.has(v)||dCity(i))return;for(const n of nbs(i)){const w=own[n];if(w!==v&&mine.has(w)){const k=v*256+w,d=dDist(i,s.j);if(!P.has(k)||P.get(k)[0]>d||P.get(k)[0]===d&&P.get(k)[1]>i)P.set(k,[d,i,v,w])}}});
        const L=[...P.values()].filter(x=>cellsOf[x[2]].length>=20&&cellsOf[x[3]].length>=20&&!(o.truce[x[2]]>t)).sort(dBy);if(!L.length)return null;
        const a=L[dRnd(c,id,3)%Math.min(4,L.length)];return {k:'ally',a:a[2],foe:a[3],cells:dBlob(a[1],a[2],16*n4),need:Math.min(100,10*n),max:12*n4,v:5*n4/6,until:t+240000,cr:0,tk:0};
      },
      merc(){return {k:'merc',until:t+120000,cr:0,need:0}}
    };
    let ord=['mut','car','ally','merc'];const r=dRnd(c,id,7)%4;ord=ord.slice(r).concat(ord.slice(0,r));if(s.evL)ord=ord.filter(k=>k!==s.evL).concat(s.evL);
    if(s.help){s.help=0;ord=['merc']}
    for(const k of ord){const e=mk[k]();if(e){s.evL=k;return Object.assign(e,{id,from:t,got:0,who:{}})}}
    return null;
  }
  function dEvStep(s,t,act){
    const e=s.ev,c=s.c;
    if(!e){if(act&&s.evAt&&t>=s.evAt){s.evAt=0;s.ev=dEvent(s,t)}return}
    if(e.k==='cap')e.got=capOf[e.foe].zone.filter(i=>own[i]===c).length;
    if(e.k==='mut'||e.k==='car')e.got=e.cells.filter(i=>own[i]===c).length;
    if(e.k==='merc'&&act&&t<e.until){
      e.cr+=dClamp(dPace(s,t),8,25*Math.min(4,dN(s,t)))*.6/6;
      for(let g=0;e.cr>=1&&g<16;g++){const L=dEdge(c,s,t),x=L[0];if(!x)break;e.cr--;if(dTake(c,x[1]))e.got++}
    }
    if(e.k==='ally'&&t<e.until&&e.tk<e.max){e.cr+=e.v;while(e.cr>=1&&e.tk<e.max){e.cr--;const i=dNext(e.cells,e.a,e.foe);if(i<0)break;if(dTake(e.foe,i))e.tk++}}
    const cap=e.k==='cap',done=cap?capFall[e.foe]>0:e.need&&e.got>=e.need&&(e.k==='ally'||e.got>=e.cells.length);
    if(!done&&t<e.until&&act)return;
    const ok=cap?capFall[e.foe]===c:e.k==='merc'||e.got>=e.need,who=Object.keys(e.who).sort();
    if(ok&&e.k!=='merc')for(const u of who){const p=players.get(safeId(u));if(p)credit(p,cap?40:15,'bonus',season.start+t)}
    if(ok&&e.k==='ally')dCo(c).truce[e.a]=t+36e5;
    if(e.k==='mut')for(const i of e.cells){const w=dirHP.get(i);if(w&&w[1]===2)dirHP.delete(i)}
    if(cap){for(const i of e.cells){const w=dirHP.get(i);if(w&&w[0]===e.until)dirHP.delete(i)}s.at=Math.max(s.at,t+45000)}
    dOut(s,{k:e.k,ok,t,foe:e.foe||0,a:e.a||0,got:e.got,who});s.ev=null;
  }
  // ---- стычки ботов между собой рядом с игроком ----
  const dOp=()=>{const S=new Set();if(dir2())for(const f of dir.values())if(f.ev&&f.ev.k==='cap')S.add(f.ev.foe);return S};
  function dSkirmish(c,s,t){
    const op=dOp();
    for(const q of s.sk){
      if(op.has(q.a)||op.has(q.b)){q.end=1;continue}
      const [a,b]=q.back?[q.b,q.a]:[q.a,q.b],list=q.back?q.tk:q.cells;
      if(t<q.until){q.cr+=1.5;while(q.cr>=1){q.cr--;const i=dNext(list,b,a);if(i<0)break;if(dTake(a,i)&&!q.back)q.tk.push(i)}}
      else if(!q.back){q.back=1;q.until=t+120000;q.cr=0}
      else q.end=1;
    }
    if(s.sk.some(q=>q.end)){s.sk=s.sk.filter(q=>!q.end);s.skAt=t+40000}
    if(s.sk.length>=2||t<s.skAt||s.j<0)return;
    const P=new Map(),busy=new Set(op);for(const q of s.sk){busy.add(q.a);busy.add(q.b)}
    dWin(s.j,32,i=>{const v=own[i];if(!dBot(v,c,t)||dCity(i)||capFall[v]||busy.has(v))return;for(const n of nbs(i)){const w=own[n];if(w!==v&&dBot(w,c,t)&&!capFall[w]&&!busy.has(w)){const k=v*256+w,d=dDist(i,s.j),o=P.get(k);if(!o||o[0]>d||o[0]===d&&o[1]>i)P.set(k,[d,i,v,w])}}});
    const L=[...P.values()].filter(x=>cellsOf[x[2]].length>=12&&cellsOf[x[2]].length>=start0[x[2]]*.6&&cellsOf[x[3]].length>=6).sort(dBy);
    if(!L.length){s.skAt=t+60000;return}
    const x=L[dRnd(c,t/stepMs,5)%Math.min(4,L.length)];
    s.sk.push({a:x[3],b:x[2],cells:dBlob(x[1],x[2],Math.min(26,Math.floor(cellsOf[x[2]].length*.25))),until:t+120000+(dRnd(c,t/stepMs,6)%6)*10000,cr:0,tk:[],back:0});s.skAt=t+30000;
  }
  // ---------- события создателя («режим бога») ----------
  // Запускает только владелец, запись идёт в общий журнал ходов, поэтому у всех игроков выходит одно и то же.
  // За минуту до начала — предупреждение; подарок и сообщение приходят сразу. wait → on → end, или stop, если владелец отменил.
  const GOD_WAIT=60000,GOD_BUSY=6,GOD_LATE=6*36e5;
  const GOD_T=['inf','gift','raid','mut','car','merc','met','hunt','gold','say'],GOD_GIFT=['move','coin','c','r','g'],GOD_MAX={move:200,coin:500,c:3,r:3,g:3};
  let gods=[],godSeq=0;
  const godBusy=()=>gods.some(g=>g.st==='wait'||g.st==='on');
  const godFor=(g,p)=>!g.c||p.ci===g.c&&!p.obs;
  // клетки вокруг точки: круг радиуса r (окно с заворотом по долготе)
  function godDisc(i,r){const L=[],y0=(i/COLS)|0;dWin(i,r,x=>{if(dDist(x,i)<=(r+.35)*(r+.35)&&Math.abs(((x/COLS)|0)-y0)<=r&&land(own[x]))L.push(x)});return L.sort((a,b)=>a-b)}
  const MET_R=[4,8,14],metCells=(i,a)=>godDisc(i,MET_R[a-1]||4).filter(x=>land(orig[x])&&own[x]!==orig[x]);
  const godLead=()=>{let b=0;for(let c=1;c<=N;c++)if(cellsOf[c].length&&(!b||cellsOf[c].length>cellsOf[b].length))b=c;return b};
  // граница страны c с соседом v: ближняя к точке (или случайная, но у всех одинаковая)
  // pref — кому земля достанется, если эта страна граничит (купленный набег)
  function godEdge(c,i,id,pref){
    const L=[],see=x=>{if(dCity(x))return;let f=0;for(const n of nbs(x).concat(narrow(x))){const v=own[n];if(land(v)&&v!==c){if(!pref||v===pref){f=v;break}f=f||v}}if(f)L.push([i>=0?dDist(x,i):0,x,f])};
    for(const x of cellsOf[c])see(x);if(!L.length)for(const x of cellsOf[c]){const l=portOf.get(x);if(l&&!dCity(x))for(const q of l)for(const n of q.to.cells)if(land(own[n])&&own[n]!==c){L.push([0,x,own[n]]);break}}
    L.sort(dBy);if(pref){const P=L.filter(x=>x[2]===pref);if(P.length)return P[dRnd(c,id,71)%P.length]}
    return L.length?L[i>=0?0:dRnd(c,id,71)%L.length]:null;
  }
  const godCrates=(i,n)=>{const v=own[i],q=dBlob(i,v,6*n+2),L=[];for(let k=0;k<q.length&&L.length<n;k+=6)L.push(q[k]);return L};
  function godStart(g,t){
    g.st='on';const T=season.start+t;
    if(g.k==='des'){desStart(g,t);return}
    if(g.k==='ny'){nyStart(g,t);return}
    if(g.k==='inf'){g.until=t+g.m*60000;g.n=0;for(const p of players.values())if(godFor(g,p)){godInf(p,season.start+g.until);g.n++}}
    else if(g.k==='raid'){
      let F=dFronts(g.c).filter(s=>s.hit>=0&&t-s.hit<=D_IDLE);if(F.length&&g.i>=0)F=[F.slice().sort((x,y)=>dDist(x.j,g.i)-dDist(y.j,g.i)||x.key-y.key)[0]];
      g.fr=[];for(const s of F.slice(0,4)){
        // прошлый набег ещё не разобран — подводим итог; уже идущий становится сильнее
        const gs=[.6,1,2][g.a-1];if(s.ph==='open')dJudge(s,t);
        if(s.ph==='warn'||s.ph==='raid'){s.gs=gs;s.lim=Math.ceil(s.lim*Math.max(1,gs));g.fr.push(s.key);continue}
        s.gs=gs;dWarn(s,t);if(s.ph==='warn')g.fr.push(s.key);else s.gs=0;
      }
      if(g.fr.length){g.until=t+D_WARN+D_BIG;return}
      // на фронте никого: соседи просто отрывают кусок границы, города и столицу не трогают
      const e=cellsOf[g.c].length?godEdge(g.c,g.i,g.id,g.bc):null;if(!e){g.st='end';g.n=0;return}
      g.foe=e[2];g.lim=g.by?prLim(g.c):Math.max(3,Math.min([60,150,400][g.a-1],Math.round(cellsOf[g.c].length*[.02,.05,.1][g.a-1])));g.cells=dBlob(e[1],g.c,Math.ceil(g.lim*1.4)+3);g.n=0;g.until=t+60000;
    }
    else if(g.k==='mut'){const v=own[g.i];g.c=v;g.cells=dCity(g.i)?[]:dBlob(g.i,v,[15,30,60][g.a-1]);for(const i of g.cells)dirHP.set(i,[t+180000,2,v]);g.who={};g.until=t+180000;if(!g.cells.length)g.st='end'}
    else if(g.k==='car'){g.c=own[g.i];g.box=godCrates(g.i,[5,10,20][g.a-1]);g.n=g.box.length;g.who={};g.until=t+240000}
    else if(g.k==='merc'){g.c=own[g.i];g.n=0;g.until=t+120000}
    else if(g.k==='met'){
      const L=metCells(g.i,g.a).filter(x=>!g.au||!playerLand(own[x],t));g.c=own[g.i];g.n=L.length;
      // страна, которой уже нет на карте, возвращается из воронки и не сдаётся сразу из-за малого размера
      for(const c of new Set(L.map(i=>orig[i])))if(!cellsOf[c].length){fallAt[c]=null;backBy[c]=0;capitSince.delete(c);spared.add(c);wEvent('back',c,0,g.i)}
      for(const i of L){dirHP.delete(i);setCell(i,orig[i],'rev')}controlUpdate();g.until=t+5000;
      // воронка: 3 минуты её клетки берутся с одного удара, в шести лежат осколки
      if(g.au){
        g.cells=godDisc(g.i,MET_R[g.a-1]).filter(x=>!playerLand(own[x],t)&&!dCity(x));for(const x of g.cells)dirHP.set(x,[t+g.m*60000,2,own[x]]);
        g.box=[];const k=Math.max(1,Math.floor(g.cells.length/6));for(let q=dRnd(g.id,51)%k;q<g.cells.length&&g.box.length<6;q+=k)g.box.push(g.cells[q]);
        g.who={};g.until=t+g.m*60000;if(!g.box.length)g.until=t+5000;
      }
    }
    else if(g.k==='war'){if(warOrder){g.st='end';return}g.until=t+g.m*60000;warOrder={lv:1,p:false,until:g.until,au:g.id}}
    else if(g.k==='hunt'){if(!g.c||!cellsOf[g.c].length)g.c=godLead();g.n=0;g.until=t+g.m*60000}
    else if(g.k==='gold'){
      if(g.au&&evOn(t)){goldNear(g,t);return}
      const B=new Set(),near=[...new Set(g.au?[...dir.values()].filter(s=>s.ph!=='off'&&s.hit>=0&&t-s.hit<=D_IDLE).map(s=>s.c):[...players.values()].filter(p=>!p.obs).map(p=>p.ci))].filter(c=>cellsOf[c]&&cellsOf[c].length).sort((a,b)=>a-b);
      // по три ящика у границы каждой страны с игроками и ещё тридцать по всему миру
      for(const c of near){const j=capOf[c]?capOf[c].core:-1,e=dEdge(c,{j:j>=0?j:0},t).slice(0,80);for(let k=0,m=0;k<20&&m<3&&e.length;k++){const x=e[dRnd(c,g.id,k)%e.length][1];if(!B.has(x)){B.add(x);m++}}}
      if(!landIdx)warIdx();for(let k=0,m=0;k<4000&&m<30;k++){const i=landIdx[dRnd(g.id,k,99)%landIdx.length];if(!B.has(i)&&!dCity(i)&&nbs(i).some(n=>land(own[n])&&own[n]!==own[i])){B.add(i);m++}}
      g.box=[...B].sort((a,b)=>a-b);g.n=g.box.length;g.who={};g.until=t+g.m*60000;
    }
  }
  // ---- десант в тылу: враг высаживается внутри страны игрока рядом с боем. Не выбить за 5 минут — пробьёт коридор к своим ----
  function desSync(){let S=null;for(const g of gods)if(g.k==='des'&&g.st==='on'&&g.cells){S=S||new Set();for(const i of g.cells)S.add(i)}desHold=S}
  // глубина клеток страны c от границы с ботами вокруг точки j: [клетка → [глубина, сосед]]
  function desDepth(c,j,t,R){
    const m=new Map(),q=[];dWin(j,R,i=>{if(own[i]!==c)return;let v=0,e=0;for(const n of nbs(i))if(own[n]!==c&&land(own[n])){e=1;if(!v&&dBot(own[n],c,t)&&!capFall[own[n]]&&cellsOf[own[n]].length>=20)v=own[n]}if(e){m.set(i,[1,v]);q.push(i)}});
    for(let k=0;k<q.length;k++){const [d,v]=m.get(q[k]);if(d>=10)break;for(const n of nbs(q[k]))if(own[n]===c&&!m.has(n)){m.set(n,[d+1,v]);q.push(n)}}
    return m;
  }
  function desMake(s,t,id){
    const c=s.c,n=Math.min(30,8+6*dN(s,t));if(capFall[c]||cellsOf[c].length<60||dHot(s)||s.j<0||t>=closedAt-GOD_LATE||dRoom(s,t)<Math.ceil(n*1.6))return null;
    const m=desDepth(c,s.j,t,24),L=[];for(const [i,[d,v]] of m)if(v&&d>=4&&d<=9&&!dCity(i))L.push([dDist(i,s.j),i,v]);
    L.sort(dBy);const K=L.slice(0,60);
    for(let q=0;q<12&&K.length;q++){
      const x=K[dRnd(c,id,q,61)%K.length],B=dBlob(x[1],c,n);
      if(B.length<n||B.some(i=>{const z=m.get(i);return !z||z[0]<2||shields.has(i)&&shields.get(i)[1]>t}))continue;
      return {c,foe:x[2],i:x[1],cells:B,m:LH&&window.__desM||5};
    }
    return null;
  }
  function desStart(g,t){
    const c=g.c,L=g.cells.filter(i=>own[i]===c&&!dCity(i));g.who={};g.n=0;
    if(L.length<6||!cellsOf[g.foe].length||playerLand(g.foe,t)){g.st='stop';g.cells=null;return}
    g.cells=L;g.n0=L.length;g.until=t+g.m*60000;desSync();for(const i of L){setCell(i,g.foe,'des');dirHP.set(i,[g.until,2,g.foe])}controlUpdate();
  }
  const desLeft=g=>(g.cells||[]).filter(i=>own[i]===g.foe).length;
  function desRun(g,t){
    if(!desLeft(g)){g.until=t;return}
    // держится — понемногу расползается: клетка раз в 20 секунд, не больше чем на 60%
    if((t/stepMs)%2||g.cells.length>=Math.ceil(g.n0*1.6))return;
    const T_=new Map();for(const i of g.cells)if(own[i]===g.foe)for(const n of nbs(i))if(own[n]===g.c&&!dCity(n)&&!((shields.get(n)||[0,0])[1]>t))T_.set(n,(T_.get(n)||0)+1);
    const x=[...T_].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0];if(!x)return;
    if(!g.cells.includes(x[0]))g.cells.push(x[0]);desHold.add(x[0]);setCell(x[0],g.foe,'des');dirHP.set(x[0],[g.until,2,g.foe]);controlUpdate();
  }
  function desEnd(g,t,stop){
    const L=(g.cells||[]).filter(i=>own[i]===g.foe),c=g.c;g.rem=L.length;g.ok=!L.length;let add=0;
    for(const i of g.cells||[]){const w=dirHP.get(i);if(w&&w[0]===g.until&&w[1]===2)dirHP.delete(i)}
    if(g.ok)for(const u of Object.keys(g.who).sort())if(g.who[u]>=3){const p=players.get(safeId(u));if(p){credit(p,20,'bonus',season.start+t);desBox(p,t)}}
    if(!g.ok&&!stop){
      // коридор: кратчайший путь по земле страны до своих, не длиннее 12 клеток, города стороной
      const S=new Set(L),from=new Map(L.map(i=>[i,-1])),q=[...L].sort((a,b)=>a-b),D=new Map(q.map(i=>[i,0]));let hit=-1;
      for(let k=0;k<q.length&&hit<0;k++){const i=q[k];if(D.get(i)>12)break;for(const n of nbs(i)){if(from.has(n))continue;if(own[n]===g.foe&&!S.has(n)){hit=i;break}if(own[n]===c&&!dCity(n)){from.set(n,i);D.set(n,D.get(i)+1);q.push(n)}}}
      for(let x=hit;x>=0;x=from.get(x))if(own[x]===c){setCell(x,g.foe,'des');add++}
      g.link=hit>=0;dCo(c).dl+=L.length+add;
    }
    g.add=add;const old=g.cells;g.cells=null;desSync();for(const i of old||[])if(land(own[i])){cutChk.add(i);for(const n of nbs(i))if(land(own[n]))cutChk.add(n)}controlUpdate();
  }
  // награда за выбитый десант: первый за день — ящик, дальше жетоны
  function desBox(p,t){const d=dayUTC(season.start+t),q=p.db&&p.db.d===d?p.db:{d,n:0};p.db={d,n:q.n+1};if(q.n<2)godGive(p,'c',1);else godGive(p,'coin',5)}
  // подарок под ёлкой: что внутри, решает номер клетки; до шести в день на игрока
  const NY_DAY=6;
  function nyBox(g,p,t,i){
    const d=dayUTC(season.start+t),q=p.ny&&p.ny.d===d?p.ny:{d,n:0,l:[]};g.who[p.u]=(g.who[p.u]||0)+1;if(q.n>=NY_DAY)return;
    const x=dRnd(g.id,i,83)%10,k=x<3?'c':x<6?'e':x<8?'b':'m';p.ny={d,n:q.n+1,t,k};
    if(k==='c')godGive(p,'c',1);else if(k==='m')godGive(p,'coin',8);else{const y=qApply(p,k==='e'?{e:12}:{b:1},t);if(k==='b'&&!y.b){p.ny.k='m';godGive(p,'coin',8)}}
  }
  // золотая лихорадка рядом с боем: по восемь ящиков у фронта, два из них поглубже, и двенадцать по миру
  function goldNear(g,t){
    const B=new Set(),F=[...dir.values()].filter(s=>s.ph!=='off'&&s.hit>=0&&t-s.hit<=D_IDLE).sort((a,b)=>a.key-b.key);
    for(const s of F.slice(0,12)){
      const e=dEdge(s.c,s,t).slice(0,36);for(let k=0,m=0;k<40&&m<6&&e.length;k++){const x=e[dRnd(s.key,g.id,k,86)%e.length][1];if(!B.has(x)){B.add(x);m++}}
      for(let k=0,m=0;k<8&&m<2&&e.length;k++){const x=e[dRnd(s.key,g.id,k,87)%e.length],q=dBlob(x[1],x[2],40),i=q[q.length-1];if(q.length>=20&&!dCity(i)&&!B.has(i)){B.add(i);m++}}
    }
    if(!landIdx)warIdx();for(let k=0,m=0;k<4000&&m<12;k++){const i=landIdx[dRnd(g.id,k,99)%landIdx.length];if(!B.has(i)&&!dCity(i)&&nbs(i).some(n=>land(own[n])&&own[n]!==own[i])){B.add(i);m++}}
    g.box=[...B].sort((a,b)=>a-b);g.n=g.box.length;g.who={};g.until=t+g.m*60000;
  }
  function godInf(p,till){if(!(p.rush>=till)){p.rushP=p.stats.painted;p.rush=till;p.rushG=true}}
  // подарки: по восемь у каждого фронта, где сейчас играют, и по три вокруг ближайших чужих столиц с ёлками
  function nyStart(g,t){
    const B=new Set(),F=[...dir.values()].filter(s=>s.ph!=='off'&&s.hit>=0&&t-s.hit<=D_IDLE).sort((a,b)=>a.key-b.key);
    for(const s of F.slice(0,12)){
      const e=dEdge(s.c,s,t).slice(0,36);for(let k=0,m=0;k<40&&m<8&&e.length;k++){const x=e[dRnd(s.key,g.id,k,84)%e.length][1];if(!B.has(x)){B.add(x);m++}}
      const V=[...new Set(e.map(x=>x[2]))].slice(0,3);for(const v of V)if(capOf[v]&&!capFall[v]&&dDist(capOf[v].core,s.j)<=900){let m=0;for(const i of capOf[v].zone)if(m<3&&own[i]===v&&!dCity(i)&&!B.has(i)&&dRnd(i,g.id,85)%4===0){B.add(i);m++}}
    }
    g.box=[...B].sort((a,b)=>a-b);g.n=g.box.length;g.who={};g.until=t+g.m*60000;if(!g.n)g.until=t+stepMs;
  }
  function godRun(g,t){
    if(g.k==='des'){desRun(g,t);return}
    if(g.k==='raid'){
      if(g.fr.length){if(!g.fr.some(k=>{const s=dir.get(k);return s&&(s.ph==='warn'||s.ph==='raid')}))g.until=t;return}
      const step=Math.ceil(g.lim/6);for(let k=0;k<step&&g.n<g.lim;k++){const i=dNext(g.cells,g.c,g.foe);if(i<0)break;if(dTake(g.foe,i))g.n++;else break}
    }
    // войну остановил создатель
    if(g.k==='war'&&!(warOrder&&warOrder.au===g.id)){g.until=t;return}
    // всё взято — событие кончается сразу, награды не ждут отсчёта
    if(g.k==='mut'&&!g.cells.some(i=>own[i]===g.c)||g.box&&!g.box.length){g.until=t;return}
    if(g.k==='merc'&&land(own[g.i])&&cellsOf[g.c].length){for(let k=0;k<[4,8,15][g.a-1];k++){const x=dEdge(g.c,{j:g.i},t)[0];if(!x||!dTake(g.c,x[1]))break;g.n++}}
  }
  function godEnd(g,t,stop){
    g.st=stop?'stop':'end';g.at=t;
    if(g.k==='des'){desEnd(g,t,stop);return}
    if(g.k==='war'&&warOrder&&warOrder.au===g.id)warOrder=null;
    if(g.k==='inf'&&stop)for(const p of players.values())if(godFor(g,p)&&p.rushG&&p.rush>season.start+t)p.rush=season.start+t;
    if(g.k==='raid')for(const k of g.fr||[]){const s=dir.get(k);if(!s)continue;if(stop&&(s.ph==='warn'||s.ph==='raid'))Object.assign(s,{ph:'calm',at:t+240000,re:t});if(s.ph!=='warn'&&s.ph!=='raid')s.gs=0}
    if(g.k==='mut'){for(const i of g.cells){const w=dirHP.get(i);if(w&&w[1]===2)dirHP.delete(i)}if(!stop)for(const u of Object.keys(g.who).sort())if(g.who[u]>=3){const p=players.get(safeId(u));if(p){credit(p,15,'bonus',season.start+t);godGive(p,'coin',10)}}}
    if(g.box)g.left=g.box.length;g.box=null;g.cells=null;
  }
  // жетоны и ящики копятся в счётчике игрока, а в обоз их кладёт его устройство
  function godGive(p,k,n){const x=p.gg||{coin:0,c:0,r:0,g:0};p.gg={...x,[k]:(x[k]||0)+n}}
  function godStep(t){
    for(const g of gods){
      if(g.st==='wait'&&t>=g.from)godStart(g,t);
      if(g.st==='on'){if(t>=g.until)godEnd(g,t);else godRun(g,t)}
    }
  }
  // удар игрока во время событий: ящики, бунт, охота
  function godTouch(p,t,res){
    for(const g of gods){
      if(g.st!=='on')continue;
      if(g.box&&g.box.length)for(const i of res.taken){const k=g.box.indexOf(i);if(k<0)continue;g.box.splice(k,1);if(g.k==='ny')nyBox(g,p,t,i);else if(g.au)bigBox(g,p,t);else if((g.who[p.u]||0)<3){g.who[p.u]=(g.who[p.u]||0)+1;godGive(p,'c',1)}}
      if(g.k==='mut'){const n=res.taken.filter(i=>g.cells.includes(i)).length;if(n)g.who[p.u]=(g.who[p.u]||0)+n}
      if(g.k==='des'){if(p.ci===g.c&&res.from[g.foe]){const n=res.taken.filter(i=>g.cells.includes(i)).length;if(n){g.who[p.u]=(g.who[p.u]||0)+n;g.n+=n;bigXp(g,p,n,t)}if(!desLeft(g))godEnd(g,t)}continue}
      if(g.au){
        if(g.k==='hunt'&&p.ci!==g.c&&res.from[g.c]){g.n+=res.from[g.c];bigXp(g,p,res.from[g.c],t)}
        if(g.k==='war'){let n=0;for(const v in res.from)if(!playerLand(+v,t))n+=res.from[v];if(n){g.n+=n;bigXp(g,p,n,t)}}
        continue;
      }
      if(g.k==='hunt'&&p.ci!==g.c&&res.from[g.c]){g.n+=res.from[g.c];credit(p,4*res.from[g.c],'bonus',season.start+t)}
    }
  }
  const godText=(s,n)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f\u2028-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n):'';
  // ---------- купленный набег: самый слабый, на любую страну, кроме своей; на одну и ту же — раз в час ----------
  // Соседи отрывают край границы: 4% земли, от 20 до 60 клеток, города и столицу не трогают. Граничит страна покупателя — земля достаётся ей.
  // Если игроки страны в бою, набег приходит на их фронт, и его можно отбить за обычную награду.
  const PR_GAP=36e5,PR_MIN=150;
  const prLim=c=>Math.max(20,Math.min(60,Math.round(cellsOf[c].length*.04)));
  function prWhy(p,c,t){
    if(season.start+t<SHOP2_T0||!dirOn())return T('Набеги откроются чуть позже');
    if(!p||p.obs)return T('Сначала выбери страну');
    if(!C[c]||!cellsOf[c].length)return T('Этой страны сейчас нет на карте');
    if(c===p.ci)return T('Это твоя страна');
    if(t>=closedAt-GOD_LATE)return T('В последние 6 часов сезона набегов нет');
    if(cellsOf[c].length<PR_MIN)return T('Маленькая страна, она под защитой');
    if(gods.some(g=>g.k==='raid'&&g.c===c&&(g.st==='wait'||g.st==='on')))return T('Набег на неё уже идёт');
    const w=dirC.get(c)?.pr;if(w>=0&&t-w<PR_GAP)return T('На неё недавно был набег, подожди ')+Math.max(1,Math.ceil((PR_GAP-t+w)/6e4))+T(' мин');
    return '';
  }
  function acceptRaid(p,e,t){
    const c=e.c,why=prWhy(p,c,e.t);if(why)return why;
    if(grantMap.get(e.pid)!==true){if(reserve(p,t,store.book(p.u),season).raids<1)return T('Набегов в запасе нет');p.usedRaids=(p.usedRaids||0)+1}
    dCo(c).pr=e.t;
    gods.push({id:++godSeq,k:'raid',c,i:-1,a:1,m:1,t:e.t,from:Math.ceil((e.t+(LH&&window.__godW||GOD_WAIT))/stepMs)*stepMs,until:0,st:'wait',n:0,by:p.u,bc:p.ci});
    while(gods.length>60){const k=gods.findIndex(x=>x.st==='end'||x.st==='stop');gods.splice(k<0?0:k,1)}
    return true;
  }
  // окно «Набег ботов»: страна, сколько потеряет, кому достанется земля
  function raidBox(c0) {
    const p = players.get(myPid), why = !LIVE || !uid || !season || !seasonActive() || liveLoading ? T('Напасть можно, когда идёт сезон') : !canWrite || !p || p.obs ? T('Сначала выбери страну') : ''; if (why) { toast(why, true); return; }
    $('#sendbox')?.remove(); closeMenus(); const near = new Set(), cnt = new Map(); for (const q of players.values()) if (!q.obs) cnt.set(q.ci, (cnt.get(q.ci) || 0) + 1);
    for (const x of cellsOf[me]) { for (const n of nbs(x).concat(narrow(x))) if (land(own[n]) && own[n] !== me) near.add(own[n]); }
    const list = []; for (let c = 1; c <= N; c++) if (C[c] && c !== me && cellsOf[c].length) list.push(c); const byName = (a, b) => C[a].n.localeCompare(C[b].n, LANG);
    const G = [[T('Соседи: земля достанется тебе'), list.filter(c => near.has(c)).sort(byName)], [T('Остальные страны'), list.filter(c => !near.has(c)).sort(byName)]]; if (!list.length) return;
    const el = document.createElement('div'), back = document.activeElement, free = c => !prWhy(p, c, timeNow()); let c = c0 && C[c0] && c0 !== me ? c0 : G[0][1].find(free) || G[1][1].find(free) || list[0], busy = false, done = false;
    const have = () => storeRemaining().raids + store.have('raids');
    el.id = 'sendbox'; el.className = 'land'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'sdh');
    el.innerHTML = '<div class="pinc"><button type="button" class="sdx" data-s="x" aria-label="' + esc(T('Закрыть')) + '">×</button><h2 id="sdh">' + esc(T('Набег ботов')) + '</h2><div class="sdb"></div></div>'; const box = el.querySelector('.sdb');
    const draw = () => {
      if (done) { box.innerHTML = '<div class="sdok"><span class="gfi" aria-hidden="true">' + RD_IC.raid + '</span><p class="gfs">' + flagImg(c, 14) + ' ' + esc(T('Боты нападут через минуту: ') + C[c].n) + '</p><p class="sdm">' + esc(T('Страна уже получила предупреждение. Осталось набегов: ') + have()) + '</p></div><div class="pnb"><button type="button" class="btn gold" data-s="x">' + esc(T('Готово')) + '</button></div>'; return; }
      const w = prWhy(p, c, timeNow()), n = have(), pl = cnt.get(c) || 0;
      box.innerHTML = '<label class="sdl" for="rdc">' + esc(T('На кого напасть')) + '</label><select id="rdc">' + G.filter(g => g[1].length).map(g => '<optgroup label="' + esc(g[0]) + '">' + g[1].map(v => '<option value="' + v + '"' + (v === c ? ' selected' : '') + '>' + esc(C[v].n + ' · ' + fmt(cellsOf[v].length) + (cnt.get(v) ? ' · ' + T('игроков: ') + cnt.get(v) : '')) + '</option>').join('') + '</optgroup>').join('') + '</select>' +
        '<p class="sdm rdw">' + (w ? '<b>' + esc(w) + '</b>' : flagImg(c, 14) + ' ' + esc(T('Потеряет до ') + cellsN(prLim(c)) + '. ' + (near.has(c) ? T('Земля достанется твоей стране.') : T('Земля достанется её соседу.')) + (pl ? ' ' + T('Если её игроки в бою, они смогут отбить набег.') : ''))) + '</p><p class="sdm">' + esc(T('Самый слабый набег. Города и столицу боты не трогают. На одну страну — раз в час.')) + '</p><p class="sde" role="alert" hidden></p>' +
        '<div class="pnb">' + (n ? '<button type="button" class="btn gold" data-s="go"' + (w || busy ? ' disabled' : '') + '>' + esc(T('Напасть · осталось ') + n) + '</button>' : '<button type="button" class="btn gold" data-s="buy"' + (store.payOpen() && store.opened() ? '' : ' disabled') + '>' + esc(T('Купить 3 набега · ') + store.price('raid3')) + '</button>') + '</div>';
    };
    const close = () => { el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); }, err = x => { const z = el.querySelector('.sde'); if (z) { z.textContent = x; z.hidden = !x; } };
    el.addEventListener('change', e => { if (e.target.id === 'rdc') { c = +e.target.value; draw(); el.querySelector('#rdc').focus({ preventScroll: true }); } });
    el.addEventListener('click', async e => {
      if (e.target === el && !busy) return close(); const b = e.target.closest('[data-s]'); if (!b || b.disabled || busy) return; if (b.dataset.s === 'x') return close(); if (b.dataset.s === 'buy') { close(); store.buyNow('raid3'); return; }
      busy = true; b.disabled = true; err('');
      try {
        // набег из резерва сначала передаётся в сезон: ждём, пока запись дойдёт
        if (storeRemaining().raids < 1) { await store.deploy('raids'); for (let k = 0; k < 60 && storeRemaining().raids < 1; k++) await new Promise(ok => setTimeout(ok, 200)); }
        const r = storeRemaining().raids < 1 ? '' : await submit('pr', { c }); if (r === true) { done = true; flushTurns(); jingle('war-0'); } else err(typeof r === 'string' ? r : T('Не получилось. Набег остался у тебя, попробуй ещё раз'));
      } catch (z) { err(z && z.message === 'season' ? T('Сейчас сезон не идёт') : T('Не получилось. Набег остался у тебя, попробуй ещё раз')); }
      busy = false; if (done) draw(); else if (b.isConnected) b.disabled = false;
    });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' && !busy) { e.preventDefault(); close(); } });
    document.body.appendChild(el); draw(); el.querySelector('.sdx').focus({ preventScroll: true });
  }
  function godAccept(e){
    const t=e.t;if(!dirOn())return T('Ход сейчас недоступен');
    if(e.k==='stop'){const g=gods.find(x=>x.id===e.i);if(!g||g.st!=='wait'&&g.st!=='on')return T('Это событие уже закончилось');if(g.st==='wait'){g.st='stop';g.at=t}else godEnd(g,t,true);return true}
    if(e.k==='auto'){big.off=e.a===1;if(!big.off)big.at=Math.max(big.at,t+60000);return true} // события без создателя: выключить и включить
    if(!GOD_T.includes(e.k))return T('Неизвестное событие');
    if(gods.filter(g=>g.st==='wait'||g.st==='on').length>=GOD_BUSY)return T('Сразу идёт слишком много событий. Останови одно из них.');
    if((e.k==='met'||e.k==='raid')&&t>=closedAt-GOD_LATE)return T('В последние 6 часов сезона метеорит и набег выключены');
    const c=Number.isInteger(e.c)&&e.c>0&&e.c<=N&&C[e.c]?e.c:0,i=Number.isInteger(e.i)&&e.i>=0&&e.i<own.length&&land(own[e.i])?e.i:-1;
    const g={id:++godSeq,k:e.k,c,i,a:Math.max(1,Math.min(3,e.a|0)),m:Math.max(1,Math.min(15,e.m|0)),t,from:Math.ceil((t+(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&window.__godW||GOD_WAIT))/stepMs)*stepMs,until:0,st:'wait',n:0};
    if(['mut','car','merc','met'].includes(g.k)){if(i<0)return T('Выбери место на суше');g.c=own[i]}
    if(g.k==='raid'&&!(g.c=c||(i>=0?own[i]:0)))return T('Выбери страну');
    if(g.k==='hunt'&&!g.c)g.c=godLead();
    if(g.k==='say'){g.x=godText(e.x,160);g.y=godText(e.y,160);if(!g.x&&!g.y)return T('Напиши текст сообщения');Object.assign(g,{st:'end',from:t,until:t,at:t})}
    if(g.k==='gift'){
      const k=GOD_GIFT[e.a|0],n=Math.max(1,Math.min(GOD_MAX[k]||1,e.m|0));if(!k)return T('Неизвестный подарок');
      for(const p of players.values())if(godFor(g,p)){if(k==='move')p.gift={n:giftLeft(p)+n,tot:(p.gift?p.gift.tot:0)+n};else godGive(p,k,n);g.n++}
      Object.assign(g,{a:e.a|0,m:n,st:'end',from:t,until:t,at:t});
    }
    gods.push(g);while(gods.length>60){const k=gods.findIndex(x=>x.st==='end'||x.st==='stop');gods.splice(k<0?0:k,1)}
    return true;
  }
  // ---------- большие события без создателя: раз в 20–30 минут (с EV_T0 — раз в 10–15), пока кто-то играет ----------
  // Пришёл игрок после тишины — первое через 4 минуты. Не вместе со штурмом, войной и событиями создателя. Два одинаковых подряд не бывает.
  const BIG_K=['war','met','gold','hunt'],BIG_XP=60;
  function bigMake(k,A,t,id){
    const g={k,c:0,i:-1,a:1,m:10},E2=evOn(t);
    if(k==='war')return g;
    if(k==='ny')return Object.assign(g,{m:6});
    if(k==='des'){for(let q=0;q<A.length;q++){const d=desMake(A[(dRnd(id,31)+q)%A.length],t,id);if(d)return Object.assign(g,d)}return null}
    if(k==='gold')return Object.assign(g,{m:8});
    if(k==='hunt'){
      // самый большой сосед без игроков, до которого можно дотянуться; если это первая страна мира — тем лучше
      const S=new Set();
      // с EV_T0 — ближайший к бою сосед, а не самый большой
      if(E2){for(let q=0;q<A.length;q++){const s=A[(dRnd(id,33)+q)%A.length],x=dEdge(s.c,s,t).find(x=>!capFall[x[2]]&&cellsOf[x[2]].length>=30);if(x)return Object.assign(g,{c:x[2],m:6})}return null}
      for(const s of A)for(const x of dEdge(s.c,s,t))if(!capFall[x[2]])S.add(x[2]);
      const L=[...S].filter(v=>cellsOf[v].length>=30).sort((a,b)=>cellsOf[b].length-cellsOf[a].length||a-b);return L.length?Object.assign(g,{c:L[0],m:6}):null;
    }
    // метеорит падает в глубину земли ботов рядом с боем и не задевает землю стран с игроками
    if(t>=closedAt-GOD_LATE)return null;
    for(let q=0;q<24;q++){
      const near=E2&&q<14,s=A[dRnd(id,q,31)%A.length],E=dEdge(s.c,s,t).slice(0,near?16:60);if(!E.length)continue;
      const x=E[dRnd(id,q,32)%E.length],B=dBlob(x[1],x[2],near?60:90),i=B[B.length-1];if(B.length<(near?40:60)||dCity(i))continue;
      const D=godDisc(i,MET_R[0]);if(D.length>=24&&D.every(y=>!playerLand(own[y],t)))return Object.assign(g,{i,c:own[i],m:3});
    }
    return null;
  }
  function bigStep(t){
    if(!dir2()||big.off)return;
    const A=[...dir.values()].filter(s=>s.ph!=='off'&&s.hit>=0&&t-s.hit<=D_IDLE).sort((a,b)=>a.key-b.key);if(!A.length)return;
    if(t-big.seen>600000)big.at=Math.max(big.at,t+(LH&&window.__bigFirst||240000));
    big.seen=t;if(t<big.at)return;
    if(warOrder||atkOrder||godBusy()||vBusy()||stormOn(season.start+t)||stormOn(season.start+t+600000)){big.at=t+120000;return}
    const E2=evOn(t),KK=!E2?BIG_K:nyOn(season.start+t)?['ny','des','ny','gold','met','hunt','war']:['des','gold','war','des','met','hunt'];
    const id=++big.n,r=dRnd(id,Math.floor(season.start/1000),41),K=KK.filter(k=>k!==big.last&&!(LH&&window.__bigK&&k!==window.__bigK)),n=r%Math.max(1,K.length);
    for(const k of K.slice(n).concat(K.slice(0,n))){
      const g=bigMake(k,A,t,id);if(!g)continue;
      // номера своих событий отдельно от событий создателя: их порядок не зависит друг от друга
      gods.push(Object.assign(g,{id:1e6+id,au:1,t,from:t+(LH&&window.__godW||GOD_WAIT),until:0,st:'wait',n:0}));
      while(gods.length>60){const q=gods.findIndex(x=>x.st==='end'||x.st==='stop');gods.splice(q<0?0:q,1)}
      big.last=k;big.at=t+(E2?6e5+(dRnd(id,42)%31)*10000:12e5+(dRnd(id,42)%61)*10000);return;
    }
    big.at=t+300000;
  }
  // добавка опыта в больших событиях: +2 за клетку, до 60 за событие
  function bigXp(g,p,n,t){const x=g.xp||(g.xp={}),k=Math.min(2*n,BIG_XP-(x[p.u]||0));if(k>0){x[p.u]=(x[p.u]||0)+k;credit(p,k,'bonus',season.start+t)}}
  // находка в большом событии: первая — обычный ящик (до трёх в день), дальше по 5 жетонов (до 60 в день), со второго сезона по 2 (до 20)
  function bigBox(g,p,t){
    const d=dayUTC(season.start+t),q=p.bb&&p.bb.d===d?p.bb:{d,b:0,m:0};g.who[p.u]=(g.who[p.u]||0)+1;
    if(g.who[p.u]===1&&q.b<3){p.bb={...q,b:q.b+1};godGive(p,'c',1)}else{const m=dir2()?2:5;if(q.m<(dir2()?20:60)){p.bb={...q,m:q.m+m};godGive(p,'coin',m)}}
  }
  // ---------- «Натиск»: клетки подряд множат опыт и жетоны (с EV_T0) ----------
  // Серия держится, пока между ударами меньше 10 секунд; пауза дольше снимает по одной ступени за каждые 10 секунд. Опыта сверху — до CB_DAY в день.
  const CB=[[0,1],[10,1.5],[20,2],[35,3],[60,5]],CB_GAP=10000,CB_DAY=150;
  const cbLvl=n=>{let l=0;while(l<CB.length-1&&n>=CB[l+1][0])l++;return l};
  const pkOf=(p,t)=>pkOn(t)&&p.pk&&p.pk.d===dayUTC(t)?p.pk.l:{};
  const cbHold=(p,t)=>CB_GAP+5000*(pkOf(p,t).cool||0);
  // серия на момент t (обычные часы): n — счёт для ступени, r — клеток подряд без единой паузы, l — ступень, left — сколько ещё держится
  function cbAt(p,t){
    const c=p.cb,h=cbHold(p,t);if(!c)return {n:0,r:0,l:0,left:0,h};const g=Math.max(0,t-c.t);
    if(g<=h)return {n:c.n,r:c.r,l:cbLvl(c.n),left:h-g,h};const l=cbLvl(c.n)-Math.floor(g/h);
    return l>0?{n:CB[l][0],r:0,l,left:h-g%h,h}:{n:0,r:0,l:0,left:0,h};
  }
  function cbHit(p,n,t){const a=cbAt(p,t),b=p.cb&&p.cb.best||0;if(!n&&!a.n)return;p.cb={n:Math.min(999,a.n+n),r:a.r+n,t,best:Math.max(b,a.r+n)}}
  function cbXp(p,xp,t){const m=p.cb?CB[cbLvl(p.cb.n)][1]:1;if(m<=1||!xp)return;const d=dayUTC(t);if(p.cbd!==d){p.cbd=d;p.cbx=0}const n=Math.min(Math.round(xp*(m-1)),CB_DAY-p.cbx);if(n>0){p.cbx+=n;credit(p,n,'bonus',t)}}
  // До PK_END силы давались до восьми в день. С PK_T1 (Артур, 28.12) — один выбор в день за первые 40 клеток. Между ними сил нет.
  const PK_END=LH&&window.__pkEnd||Date.UTC(2026,11,28,17,20),PK_T1=LH&&window.__pkT1||Date.UTC(2026,11,29);
  const pkOn=t=>t<PK_END||t>=PK_T1,pkMax=t=>t<PK_END?PK_AT.length:1;
  // ---------- «Одно из трёх»: за взятые клетки игрок выбирает силу, она действует до конца дня (UTC) ----------
  // Выбор идёт в журнал тем же ходом, что и ответ на карточку, только с номера PK_I. Силы складываются до трёх ступеней.
  const PK_AT=[40,100,180,280,400,540,700,900],PK_I=1000000;
  const PK={bom:3,siege:3,dbl:3,pan:3,ret:3,shd:3,cool:2,rat:2,bmb:2,fst:2,tok:2};
  function pkDay(p,t){const d=dayUTC(t);if(!p.pk||p.pk.d!==d)p.pk={d,n:0,w:0,l:{},c:null,id:p.pk?p.pk.id:0,r:null};return p.pk}
  function pkOffer(p,pid,t){
    const k=p.pk;if(k.c||k.n>=pkMax(t)||k.w<PK_AT[k.n])return;const id=++k.id,h=qh(pid),L=Object.keys(PK).filter(x=>(k.l[x]||0)<PK[x]),o=[];
    while(o.length<3&&L.length)o.push(L.splice(dRnd(h,id,o.length,93,qSeed())%L.length,1)[0]);
    k.c={id,o,t:t-season.start};
  }
  function pkPick(p,e){
    const t=season.start+e.t,k=p.pk,x=e.i-PK_I,c=k&&k.c,a=c&&c.id===x>>3&&c.o[x&7];if(!a||!pkOn(t)||k.d!==dayUTC(t))return T('Время вышло');
    k.l={...k.l,[a]:(k.l[a]||0)+1};k.n++;k.c=null;k.r={k:a,l:k.l[a],id:c.id,t:e.t};
    if(a==='rat')qApply(p,{e:25},e.t);else if(a==='fst')qApply(p,{f:5},e.t);else if(a==='tok')godGive(p,'coin',12);
    else if(a==='bmb'){charge(p,t);p.bombs=Math.min(10,p.bombs+2)}
    pkOffer(p,e.pid,t);return true;
  }
  // до удара: тяжёлый снаряд, осадные орудия, двойной удар. Возвращает true, если удар бьёт по площади
  function pkBefore(p,e,c,j,PL){
    p.hn=(p.hn||0)+1;const R=()=>hpOf(j)-dmgOf(j);
    if(PL.bom&&p.hn%[10,8,6][PL.bom-1]===0&&splash(j,c).length>1){p.fxb={i:j,t:e.t,n:p.hn};return true}
    if(PL.siege&&cityHP.has(j))for(let k=0;k<PL.siege&&R()>=2;k++)hitCell(j,c);
    if(PL.dbl&&R()>=2&&dRnd(qh(e.pid),p.hn,92)%100<[20,35,50][PL.dbl-1]){hitCell(j,c);p.fxd={i:j,t:e.t,n:p.hn}}
    return false;
  }
  function pkAfter(p,e,c,j,res,PL){
    const t=season.start+e.t,n=Math.min(8,res.taken.length);cbHit(p,n,t);
    if(n&&PL.ret){const k=[8,6,4][PL.ret-1];p.rq=(p.rq||0)+n;while(p.rq>=k){p.rq-=k;if(p.energy.n<capacity(p,t))p.energy.n++;else p.qx=(p.qx||0)+1}}
    if(n&&PL.shd){const k=[14,10,7][PL.shd-1];p.sq=(p.sq||0)+n;if(p.sq>=k&&own[j]===c){p.sq%=k;putShield(j,c,e.t)}}
    if(n&&PL.pan)for(const i of res.taken.slice(0,12))for(const m of nbs(i)){const v=own[m],w=dirHP.get(m);if(land(v)&&v!==c&&!dCity(m)&&!(w&&w[0]>e.t+5000))dirHP.set(m,[e.t+[15000,25000,40000][PL.pan-1],1,v])}
    if(n&&pkOn(t)){pkDay(p,t).w+=n;pkOffer(p,e.pid,t)}
  }
  // ---------- события с выбором: личные карточки и решения всей страны (со второго сезона) ----------
  // Карточка приходит каждому в свой момент: первая на 3–7-й минуте захода, дальше раз в 15–30 минут игры, не больше восьми в день.
  // Исход зависит только от игрока, номера карточки и ответа, поэтому у всех одинаков и обновлением страницы его не переиграть.
  // e — заряды, b — бомба, s — щит у места боя, w — граница слабеет на 2 минуты, f и l — энергия вдвое быстрее или медленнее, минут.
  // Бомбы из обоза и купленные не отнимаются: на кону только бесплатные.
  const Q_DAY=8,Q_MS=30000,Q_LATE=6000,Q_YES=8,Q_NO=-4,Q_WEAK=120000;
  const V_MS=60000,V_DAY=2,V_BACK=600000,V_MIN=20,V_SIZE=60;
  const QS={
    def:{t:T('Перебежчик'),x:T('Солдат соседа готов показать склад с припасами.'),o:[[T('Поверить'),[[60,{b:1},T('Склад настоящий!')],[40,{e:-6},T('Это была засада.')]]],[T('Допросить'),[[100,{e:3},T('Рассказал, где припрятан паёк.')]]]]},
    sto:{t:T('Буря на фронте'),x:T('Связь пропала, в двух шагах ничего не видно.'),o:[[T('Идти вперёд'),[[50,{e:10},T('Враг бросил обоз!')],[50,{e:-6},T('Заблудились и растратили припасы.')]]],[T('Переждать'),[[100,{l:2,f:3},T('Отдохнули и двинулись быстрее.')]]]]},
    box:{t:T('Ничейный ящик'),x:T('Лежит у самой границы. Может быть заминирован.'),o:[[T('Вскрыть'),[[55,{b:1},T('Внутри бомба, и она целая!')],[45,{e:-6},T('Рвануло. Часть припасов сгорела.')]]],[T('Отдать сапёрам'),[[100,{e:3},T('Сапёры поделились пайком.')]]]]},
    sap:{n:'b',t:T('Сапёры просят бомбу'),x:T('Хотят взорвать вражеский склад.'),o:[[T('Дать бомбу'),[[60,{b:-1,e:15,s:1},T('Склад взлетел на воздух!')],[40,{b:-1},T('Не сработала. Бомбы больше нет.')]]],[T('Отказать'),[[100,{e:2},T('Обошлись без взрывов.')]]]]},
    rad:{t:T('Чужая волна'),x:T('По радио слышно, как сосед готовит удар.'),o:[[T('Подслушать'),[[60,{s:1},T('Узнали место удара и укрепились.')],[40,{w:1},T('Это была ловушка: граница открыта.')]]],[T('Заглушить'),[[100,{e:3},T('Сосед запутался, у тебя передышка.')]]]]},
    gen:{t:T('Проверка из штаба'),x:T('Генерал спрашивает, как дела на фронте.'),o:[[T('Сказать правду'),[[50,{e:8},T('Честность оценили, прислали припасы.')],[50,{l:2},T('Пришлось писать отчёты.')]]],[T('Приукрасить'),[[45,{b:1},T('Поверил и наградил бомбой.')],[55,{e:-6},T('Проверил и забрал припасы.')]]]]},
    sea:{n:'c',t:T('Контрабандисты'),x:T('Ночью к берегу подошла лодка без огней.'),o:[[T('Забрать груз'),[[55,{e:12},T('Полный трюм припасов!')],[45,{b:-1},T('Отстреливались, пришлось отступить.')]]],[T('Пропустить за долю'),[[100,{e:4},T('Поделились и уплыли.')]]]]},
    vil:{t:T('Деревня у границы'),x:T('Жители просят защитить их ночью.'),o:[[T('Остаться на ночь'),[[100,{s:1,l:2},T('Деревня укреплена, но ты не выспался.')]]],[T('Взять проводника'),[[60,{f:3},T('Он знает короткую дорогу.')],[40,{e:-5},T('Завёл в болото.')]]]]},
    bet:{n:'b',t:T('Спор с соседней ротой'),x:T('Кто быстрее возьмёт высоту? На кону бомба.'),o:[[T('Спорим!'),[[50,{b:1},T('Ты всех обогнал!')],[50,{b:-1},T('Обогнали. Бомбу пришлось отдать.')]]],[T('Не сегодня'),[[100,{e:2},T('Спокойный вечер у костра.')]]]]},
    spy:{t:T('Шпион в штабе'),x:T('Он уверен, что его не заметили.'),o:[[T('Подсунуть ложные карты'),[[55,{s:1,e:5},T('Враг ушёл не туда.')],[45,{w:1},T('Он всё понял и открыл границу.')]]],[T('Арестовать'),[[100,{e:3},T('При нём нашли припасы.')]]]]},
    old:{t:T('Старая карта'),x:T('На ней отмечен тайник прошлой войны.'),o:[[T('Копать'),[[50,{e:12},T('Тайник на месте!')],[50,{l:2},T('Всю ночь копали зря.')]]],[T('Обменять'),[[100,{e:4},T('Дали хорошую цену.')]]]]},
    dog:{t:T('Связной пёс'),x:T('Прибежал с чужой сумкой на спине.'),o:[[T('Открыть сумку'),[[60,{b:1},T('Внутри бомба!')],[40,{w:1},T('Там был маячок: позицию раскрыли.')]]],[T('Отпустить с запиской'),[[50,{f:3},T('Привёл подмогу.')],[50,{e:2},T('Принёс немного еды.')]]]]},
    won:{n:'w',t:T('Трофейный склад'),x:T('В захваченном городе нашли запертый склад.'),o:[[T('Вывезти всё'),[[60,{b:1,e:4},T('Успели до взрыва!')],[40,{e:-8},T('Склад был заминирован.')]]],[T('Взять самое нужное'),[[100,{e:5},T('Быстро и без риска.')]]]]},
    col:{n:'l',t:T('Отставшая колонна'),x:T('Свои попали в окружение и просят помощи.'),o:[[T('Вернуться за ними'),[[55,{e:12},T('Вывели всех вместе с обозом!')],[45,{e:-6},T('Прорваться не удалось.')]]],[T('Держать границу'),[[100,{s:1},T('Участок укреплён.')]]]]},
    kit:{n:'e',t:T('Полевая кухня'),x:T('Энергия на исходе, а обоз задерживается.'),o:[[T('Ждать обоз'),[[60,{e:12},T('Обоз дошёл!')],[40,{l:2},T('Обоз заблудился.')]]],[T('Разделить паёк'),[[100,{e:4},T('Мало, но хватит.')]]]]}
  };
  // g — забрать землю соседа, x — потерять свою (в процентах от своей страны), tr — сосед час не нападает, e — заряды каждому, кто голосовал.
  // Варианты идут от рискованного к спокойному: при равенстве голосов побеждает более спокойный.
  const VS={
    ult:{t:T('Ультиматум'),x:T('Сосед требует отдать приграничную землю.'),o:[[T('Отказать'),[[50,{g:6},T('Сосед отступил и потерял землю.')],[50,{x:15},T('Сосед ударил первым.')]]],[T('Отдать часть'),[[100,{x:3,tr:1},T('Мир куплен.')]]]]},
    plo:{t:T('Заговор у соседа'),x:T('Его генералы готовы перейти на нашу сторону.'),o:[[T('Поддержать заговор'),[[45,{g:10},T('Переворот удался!')],[55,{x:12},T('Заговор раскрыт, сосед мстит.')]]],[T('Не вмешиваться'),[[100,{e:5},T('Тихая ночь, все отдохнули.')]]]]},
    reb:{t:T('Восстание в провинции'),x:T('Земли у границы хотят уйти к соседу.'),o:[[T('Ввести войска'),[[55,{e:12},T('Порядок восстановлен.')],[45,{x:15},T('Провинция ушла к соседу.')]]],[T('Провести референдум'),[[60,{e:5},T('Люди решили остаться.')],[40,{x:8},T('Большинство за выход.')]]],[T('Дать автономию'),[[100,{x:3},T('Часть земель отошла мирно.')]]]]},
    off:{t:T('Большое наступление'),x:T('Штаб предлагает ударить по соседу всеми силами.'),o:[[T('Все вперёд!'),[[45,{g:12},T('Фронт прорван!')],[30,{x:6},T('Наступление захлебнулось.')],[25,{x:15},T('Нас окружили.')]]],[T('Ударить осторожно'),[[60,{g:4},T('Заняли выгодные высоты.')],[40,{x:3},T('Пришлось отойти.')]]],[T('Отложить'),[[100,{e:4},T('Войска отдохнули.')]]]]},
    mtg:{t:T('Мятежный генерал'),x:T('Он уводит свою армию к соседу.'),o:[[T('Догнать'),[[50,{g:6,e:5},T('Армия вернулась и привела чужую!')],[50,{x:15},T('Генерал увёл целую провинцию.')]]],[T('Договориться'),[[65,{e:6},T('Генерал передумал.')],[35,{x:6},T('Он ушёл и забрал часть земель.')]]]]}
  };
  const qh=pid=>fnv(2166136261,pid)|0,qSeed=()=>Math.floor(season.start/1000),qFree=p=>Math.max(0,p.bombs-(p.ib||0));
  const qMul=(p,t)=>{let m=1;if(p.qz)for(const z of p.qz)if(z[0]<=t&&t<z[1])m*=z[2];return m};
  // столицы, про которые можно спрашивать: без спорных земель, стран с несколькими столицами и совсем крошечных
  const Q_SKIP=new Set('ESH SOL CYN UNK TWN PSE ISR BOL ZAF NLD CIV TZA LKA BEN SWZ MYS IDN GNQ BDI MMR'.split(' ')),Q_EASY=new Set('GTM MEX SGP KWT LUX DJI DZA TUN PAN SLV BRA GNB'.split(' '));
  let qPool=null;
  const qWorld=()=>{if(!qPool||qPool.s!==season.start){qPool={s:season.start,l:[]};for(let c=1;c<=N;c++)if(C[c]&&capOf[c]&&capOf[c].core>=0&&start0[c]>=45&&!Q_SKIP.has(C[c].id))qPool.l.push(c)}return qPool.l};
  // последствия карточки с учётом запасов: нечего терять из бомб — теряешь заряды, некуда класть бомбу — получаешь заряды
  const qEf=(ef,c)=>ef.b<0&&!c.h?{...ef,b:0,e:(ef.e||0)-6}:ef.b>0&&c.m?{...ef,b:0,e:(ef.e||0)+6}:ef;
  function qMake(p,pid,q,t){
    const h=qh(pid),id=++q.n,c={id,k:'',f:0,from:t,till:t+Q_MS,h:qFree(p)>0?1:0,m:p.bombs>=10?1:0},s=dir.get(p.fr),W=qWorld();
    if(s&&s.ph!=='off'){const e=dEdge(p.ci,s,t)[0];if(e)c.f=e[2]}
    charge(p,season.start+t);
    if(W.length>=12&&!(LH&&window.__qK)&&dRnd(h,id,3,qSeed())%100<(LH&&window.__qQ||40)){
      // вопрос: страну берём из всего мира, а неверные ответы — из её соседей по карте
      const y=W[dRnd(h,id,4,qSeed())%W.length],z=capOf[y].core,L=W.filter(v=>v!==y).sort((a,b)=>dDist(capOf[a].core,z)-dDist(capOf[b].core,z)||a-b).slice(0,9),a=L.splice(dRnd(h,id,5)%L.length,1)[0],b=L[dRnd(h,id,6)%L.length];
      c.k=['?c','?o','?f'][dRnd(h,id,7,qSeed())%3];if(c.k==='?o'&&Q_EASY.has(C[y].id))c.k='?f';
      c.y=dRnd(h,id,8)%3;c.a=[a,b];c.a.splice(c.y,0,y);return c;
    }
    const near=coastN[p.ci]>0&&p.lj>=0&&(()=>{let ok=false;dWin(p.lj,5,i=>{if(!ok&&own[i]===p.ci&&ocean(i))ok=true});return ok})();
    const tag={b:c.h,c:near,w:q.w>0&&t-q.w<600000,l:dCo(p.ci).out.some(x=>x.k==='lost'&&x.key===p.fr&&t-x.t<600000),e:p.energy.n<=2&&!extraLeft(p)};
    const all=Object.keys(QS).filter(k=>!QS[k].n||tag[QS[k].n]),fresh=all.filter(k=>!q.l.includes(k)),L=fresh.length?fresh:all,sit=L.filter(k=>'wle'.includes(QS[k].n||'-'));
    c.k=sit.length?sit[dRnd(h,id,9)%sit.length]:L[dRnd(h,id,10,qSeed())%L.length];if(LH&&window.__qK)c.k=window.__qK;q.l=[...q.l,c.k].slice(-6);return c;
  }
  // своя клетка у места боя: к ней привязаны щит и открытая граница
  function qSpot(p){let b=-1,bd=Infinity;if(p.lj>=0)dWin(p.lj,6,i=>{if(own[i]!==p.ci||dCity(i))return;const d=dDist(i,p.lj);if(d<bd||d===bd&&i<b){bd=d;b=i}});return b>=0?b:capOf[p.ci]?capOf[p.ci].core:-1}
  function qApply(p,ef,t){
    const T0=season.start+t,r={};charge(p,T0);
    if(ef.b>0&&p.bombs<10){p.bombs++;r.b=1}
    if(ef.b<0&&qFree(p)>0){p.bombs--;r.b=-1}
    let e=(ef.e||0)+(ef.b<0&&!r.b?-6:0);
    if(e>0){const room=Math.max(0,capacity(p,T0)-p.energy.n),k=Math.min(room,e);p.energy.n+=k;if(e>k)p.qx=(p.qx||0)+e-k;r.e=e}
    if(e<0){const k=Math.min(p.energy.n,-e);p.energy.n-=k;r.e=-k}
    if(ef.l||ef.f){const L=(p.qz||[]).filter(z=>z[1]>T0);let a=T0;if(ef.l){L.push([a,a+ef.l*60000,.5]);a+=ef.l*60000}if(ef.f)L.push([a,a+ef.f*60000,2]);p.qz=L;r.l=ef.l||0;r.f=ef.f||0}
    if(ef.s){const j=qSpot(p);if(j>=0&&own[j]===p.ci){putShield(j,p.ci,t);r.s=j}}
    if(ef.w&&p.lj>=0){
      const L=[];dWin(p.lj,4,i=>{if(own[i]===p.ci&&!dCity(i)&&!((shields.get(i)||[0,0])[1]>t)&&nbs(i).some(n=>land(own[n])&&own[n]!==p.ci))L.push([dDist(i,p.lj),i])});
      r.w=L.sort(dBy).slice(0,9).map(x=>x[1]);for(const i of r.w)dirHP.set(i,[t+Q_WEAK,2,p.ci]);
    }
    return r;
  }
  function qAnswer(p,e){
    const q=p.q,c=q&&q.c,o=e.i&7,id=e.i>>3;if(!c||c.id!==id||e.t>c.till+Q_LATE)return T('Время вышло');
    let ef,x;
    if(c.y!=null){if(o>2)return T('Время вышло');x=o===c.y?0:1;ef={e:x?Q_NO:Q_YES}}
    else{const O=QS[c.k].o[o];if(!O)return T('Время вышло');let z=dRnd(qh(e.pid),id,o,77,qSeed())%100;x=0;while(x<O[1].length-1&&z>=O[1][x][0]){z-=O[1][x][0];x++}ef=qEf(O[1][x][1],c)}
    q.c=null;q.r={id,k:c.k,o,x,t:e.t,a:c.a||null,y:c.y??null,got:qApply(p,ef,e.t)};return true;
  }
  const vBusy=()=>{for(const o of dirC.values())if(o.v&&o.v.c)return true;return false};
  function qStep(t){
    const now=season.start+t;
    for(const [pid,p] of players){
      if(p.obs||!p.lh||now-p.lh>D_IDLE)continue;
      const q=p.q||(p.q={n:0,pt:0,at:0,s:0,d:'',k:0,c:null,l:[],r:null,w:0});
      if(now-q.s>1200000)q.at=q.pt+(LH&&window.__qFirst||180000+(dRnd(qh(pid),q.n,1,Math.floor(t/6e5))%25)*10000);
      q.s=now;q.pt+=stepMs;if(q.c&&t>q.c.till+Q_LATE)q.c=null;
      if(q.c||q.pt<q.at)continue;
      const d=dayUTC(now);if(q.d!==d){q.d=d;q.k=0}if(q.k>=Q_DAY)continue;
      // не в разгар набега, операции, бесконечного заряда и голосования страны
      const s=dir.get(p.fr),v=dCo(p.ci).v;if(p.rush>now||paidInf(p,now)||s&&(s.ph==='warn'||s.ph==='raid'||s.ev&&s.ev.k==='cap')||v&&(v.c||v.r&&t-v.r.t<30000))continue;
      q.k++;q.c=qMake(p,pid,q,t);q.at=q.pt+900000+(dRnd(qh(pid),q.n,2)%91)*10000;
    }
  }
  // ---- решение всей страны ----
  // проценты честные для всех размеров; забрать можно не больше трети соседа
  const vN=(c,p)=>Math.floor(cellsOf[c].length*p/100),vG=(c,f,p)=>Math.min(Math.max(6,Math.floor(cellsOf[c].length*p/100)),Math.floor(cellsOf[f].length*.35));
  // кусок страны a у границы с b: связный, без столицы; остаток страны остаётся целым
  function vPiece(a,b,n,j,id){
    if(n<1)return [];const E=[],Z=i=>{const z=capZone.get(i);return !!z&&z.ci===a};
    for(const i of cellsOf[a])if(!dCity(i)&&!Z(i)&&nbs(i).some(x=>own[x]===b))E.push([dDist(i,j),i]);
    E.sort(dBy);if(!E.length)return [];
    // кусок растёт от границы и держится ближе к ней, чем к столице: так столица не остаётся островом.
    // Не набралось — пробуем и без этого условия; из подошедших берём самый большой
    let best=[];
    const K=capOf[a]&&own[capOf[a].core]===a?capOf[a].core:-1,M=[.99,.99,.97,.93,.85,.75,.6,.45,.3,.2,.1,.05];
    for(let h=0;h<M.length*(K<0?1:2)&&best.length<n*.9;h++){
      const g=h%M.length,near=K<0||h>=M.length,i0=E[Math.min(E.length-1,Math.floor(E.length*(g%6)/6))][1],P=new Set([i0]),q=[i0],m=Math.max(1,Math.floor(n*M[g]));
      for(let k=0;k<q.length&&P.size<m;k++)for(const x of nbs(q[k]))if(own[x]===a&&!P.has(x)&&!dCity(x)&&!Z(x)&&(near||dDist(x,i0)<=dDist(x,K))){P.add(x);q.push(x);if(P.size>=m)break}
      // что отвалится от страны без этого куска: маленькие обрезки уходят вместе с ним, а если отвалится больше — ищем другое место
      const mark=new Uint8Array(own.length),R=[];let big=null,ok=true;for(const x of P)mark[x]=1;
      for(const x of P)for(const y of nbs(x)){
        if(own[y]!==a||mark[y])continue;const Q=[y];mark[y]=1;let cap=false;
        for(let k=0;k<Q.length;k++){if(capCoreSet.has(Q[k])||Z(Q[k]))cap=true;for(const w of nbs(Q[k]))if(own[w]===a&&!mark[w]){mark[w]=1;Q.push(w)}}
        R.push({Q,cap});
      }
      for(const r of R)if(!big||r.cap&&!big.cap||r.cap===big.cap&&r.Q.length>big.Q.length)big=r;
      const L=[...P];for(const r of R)if(r!==big){if(r.cap)ok=false;else L.push(...r.Q)}
      if(ok&&L.length<=n&&L.length>best.length)best=L;
    }
    return best.sort((x,y)=>x-y);
  }
  function vMake(c,v,t){
    const F=dFronts(c).filter(s=>s.hit>=0&&t-s.hit<=D_IDLE).sort((a,b)=>a.key-b.key),id=++v.n;let f=0,j=-1;
    for(const s of F){const L=dEdge(c,s,t).filter(x=>!capFall[x[2]]&&cellsOf[x[2]].length>=40&&!(dCo(c).truce[x[2]]>t));if(L.length){f=L[0][2];j=L[0][1];break}}
    if(!f)return null;
    const K=Object.keys(VS).filter(k=>k!==v.last&&!(LH&&window.__vK&&k!==window.__vK)),k=K[dRnd(c,id,62,qSeed())%K.length];v.last=k;
    return {id,k,f,j,from:t,till:t+V_MS,vo:{}};
  }
  function vVote(p,e){
    const v=dCo(p.ci).v,c=v&&v.c,o=e.i&7;if(!c||c.id!==e.i>>3||e.t>=c.till||!VS[c.k].o[o])return T('Голосование закончилось');
    if(p.stats.painted<V_MIN)return T('Голосуют те, кто взял хотя бы 20 клеток за сезон');
    c.vo[p.u]=o;return true;
  }
  function vDone(c,v,t){
    const q=v.c,O=VS[q.k].o,n=O.map(()=>0);v.c=null;for(const u in q.vo)n[q.vo[u]]++;
    const who=Object.keys(q.vo).sort();if(!who.length){v.r={id:q.id,k:q.k,f:q.f,t,o:-1,x:0,n,who,d:0,cells:[]};return}
    let o=0;for(let k=1;k<n.length;k++)if(n[k]>=n[o])o=k;
    let z=dRnd(c,q.id,o,63,qSeed())%100,x=0;while(x<O[o][1].length-1&&z>=O[o][1][x][0]){z-=O[o][1][x][0];x++}if(LH&&window.__vBad)x=O[o][1].length-1;
    const ef=O[o][1][x][1],r=v.r={id:q.id,k:q.k,f:q.f,t,o,x,n,who,d:0,cells:[]},alive=dBot(q.f,c,t)&&cellsOf[q.f].length>0;
    if(ef.x&&alive&&!capFall[c]){
      const L=vPiece(c,q.f,vN(c,ef.x),q.j,q.id);for(const i of L){dirHP.delete(i);shields.delete(i);setCell(i,q.f,'rev')}
      // десять минут эти клетки берутся с одного удара, а набеги сегодня забирают на столько же меньше
      for(const i of L)dirHP.set(i,[t+V_BACK,2,q.f]);r.d=-L.length;r.cells=L;const D=dCo(c),d=Math.floor((season.start+t)/864e5);if(D.day!==d){D.day=d;D.dl=0;D.db=cellsOf[c].length+L.length}D.dl+=L.length;
      if(L.length)wEvent('vl',c,q.f,L[0],L.length);
    }
    if(ef.g&&alive&&!capFall[c]){
      const L=vPiece(q.f,c,vG(c,q.f,ef.g),q.j,q.id);for(const i of L){dirHP.delete(i);setCell(i,c,'rev')}r.d=L.length;if(L.length)wEvent('vw',c,q.f,L[0],L.length);
    }
    controlUpdate();if(ef.tr)dCo(c).truce[q.f]=t+36e5;
    if(ef.e)for(const u of who){const p=players.get(safeId(u));if(p&&p.ci===c&&!p.obs)qApply(p,{e:ef.e},t)}
  }
  function vStep(t){
    const now=season.start+t,A=new Map();
    for(const p of players.values())if(!p.obs&&p.lh&&now-p.lh<=D_IDLE&&p.stats.painted>=V_MIN){const L=A.get(p.ci)||[];L.push(p.u);A.set(p.ci,L)}
    for(const c of [...dirC.keys()].sort((a,b)=>a-b)){
      const v=dirC.get(c).v;if(!v)continue;
      // все, кто сейчас в бою, уже проголосовали — ждать незачем
      if(v.c&&(t>=v.c.till||t-v.c.from>=10000&&A.has(c)&&A.get(c).every(u=>v.c.vo[u]!=null)))vDone(c,v,t);
      if(v.r&&v.r.cells.length&&t-v.r.t>V_BACK)v.r.cells=[];
    }
    for(const c of [...A.keys()].sort((a,b)=>a-b)){
      const o=dCo(c),v=o.v||(o.v={n:0,pt:0,at:LH&&window.__vFirst||480000+(dRnd(c,61,qSeed())%43)*10000,d:-1,k:0,c:null,r:null,last:''});
      v.pt+=stepMs;if(v.c||v.pt<v.at)continue;
      // охота и золотая лихорадка идут по 6–10 минут и голосованию не мешают, остальные события — мешают
      if(t>=closedAt-GOD_LATE||warOrder||atkOrder||gods.some(g=>(g.st==='wait'||g.st==='on')&&g.k!=='hunt'&&g.k!=='gold'&&g.k!=='ny')||stormOn(now)||dFronts(c).some(s=>dHot(s)||s.ev&&s.ev.k==='cap'))continue;
      const d=Math.floor(now/864e5);if(v.d!==d){v.d=d;v.k=0}if(v.k>=V_DAY)continue;
      // маленькую, разбитую или почти потерянную страну не добиваем
      if(capFall[c]||cellsOf[c].length<V_SIZE||cellsOf[c].length<start0[c]*.4){v.at=v.pt+300000;continue}
      const m=vMake(c,v,t);if(!m){v.at=v.pt+300000;continue}
      v.c=m;v.k++;v.at=v.pt+2700000+(dRnd(c,v.n,64)%91)*10000;
    }
  }
  function dirStep(t){
    if(!dir.size)return;
    for(const key of [...dir.keys()].sort((a,b)=>a-b)){
      const s=dir.get(key),c=s.c;if(s.ph==='off')continue;
      if(t-s.last>D_GONE||!cellsOf[c].length){Object.assign(s,{ph:'off',ev:null,sk:[],evAt:0,z:[],st:[],tk:[],who:{},pace:[]});continue}
      for(const u in s.who)if(s.who[u]<=t-120000)delete s.who[u];
      const act=s.hit>=0&&t-s.hit<=D_IDLE;
      if(s.j>=0)dSkirmish(c,s,t);
      dEvStep(s,t,act);
      if(s.ph==='calm'){if(act&&t>=s.at){if(s.ev&&s.ev.k==='cap')s.at=t+30000;else if(dBlocked(s,t))s.at=t+60000;else dWarn(s,t)}}
      else if(s.ph==='warn'){
        if(!act){s.ph='calm';s.at=t+60000}
        else if(t>=s.at){
          // взяли только часть места сбора — набег выходит слабее
          if(s.need)s.lim=Math.max(1,Math.ceil(s.lim*(1-.6*Math.min(1,dGot(s)/s.need))));
          s.ph='raid';s.at=t+s.len;dRaid(s,t);
        }
      }
      else if(s.ph==='raid'){
        if(!act||t>=s.at||s.tk.length>=s.lim){
          s.ph='open';s.re=t;s.at=t+D_OPEN;dWeak(s,t+D_OPEN);
          if(!act){const foes=s.z.map(z=>z.foe);dCo(c).dl+=s.tk.filter(i=>foes.includes(own[i])).length;s.ph='calm';s.at=t+60000;s.w++}
        }else dRaid(s,t);
      }else if(s.ph==='open'){
        const foes=s.z.map(z=>z.foe),rem=s.tk.some(i=>foes.includes(own[i]));
        if(t>=s.at||!rem&&t>=s.re+10000)dJudge(s,t);
      }
    }
    for(const [i,w] of dirHP)if(w[0]<=t||own[i]!==w[2])dirHP.delete(i);
    bigStep(t);if(dir2()){vStep(t);qStep(t)}
  }
  // мировая война владельца: страна игрока за день теряет от ботов и получает от своих ботов не больше 10% земли без него
  // и 15% при нём; столицу не трогают. n: 2 — потери, 3 — приобретения
  function warRoom(v,t,n){
    const d=Math.floor((season.start+t)/864e5);let w=warCap.get(v);if(!w||w[0]!==d)warCap.set(v,w=[d,cellsOf[v].length,0,0]);
    return w[n]<Math.ceil(w[1]*(t+1-teamT[v]>D_GONE?.10:.15));
  }
  const dirSave=()=>({d:structuredClone(dir),c:structuredClone(dirC),g:structuredClone(gods),gq:godSeq,h:[...dirHP].map(([a,b])=>[a,b.slice()]),t:teamT.slice(),w:[...warCap].map(([a,b])=>[a,b.slice()]),b:{...big}});
  function dirLoad(k){dir=structuredClone(k.d);dirC=structuredClone(k.c);gods=structuredClone(k.g);godSeq=k.gq;dirHP=new Map(k.h.map(([a,b])=>[a,b.slice()]));teamT=k.t.slice();warCap=new Map(k.w.map(([a,b])=>[a,b.slice()]));big={...k.b};desSync()}
  function dirReset(){dir=new Map();dirC=new Map();gods=[];godSeq=0;dirHP=new Map();teamT=new Float64Array(N+1);warCap=new Map();big=bigNew();desHold=null}
  function defenseStep(t){
    const war=warOrder&&t<warOrder.until?warSkip():null;
    // пока игроков страны нет, боты у неё ничего не отбирают: завоёванное ждёт возвращения (исключение — мировая война)
    const dOn=dirOn();let held=false;const away=i=>{if(!dOn||!(teamT[own[i]]>0)||t+1-teamT[own[i]]<=D_GONE)return false;held=true;return true};
    for(const c of [...activeDefense].sort((a,b)=>a-b)){
      if(war&&!war.has(c))continue; // во время войны страна-участник отбивается общим боем
      const L=lost[c];if(!L.size){activeDefense.delete(c);defCredit[c]=0;continue}
      if(!cellsOf[c].length||capFall[c]){defCredit[c]=0;activeDefense.delete(c);continue}
      // со второго сезона боты возвращают своё вдвое медленнее: напор теперь дают набеги, а не тихий откат
      const inc=botPower(c,season.start+t)*stepMs/(LIVE_REGEN*BOT_DEF*(dirOn()?2:1));
      defCredit[c]=Math.min(6,defCredit[c]+Math.round(inc*1e6)/1e6);
      if(defCredit[c]<1)continue;
      const pool=[...L],seed=((Math.imul(c,48271)^Math.imul(Math.floor(t/stepMs),1664525))>>>0)%pool.length;
      while(defCredit[c]>=1){
        let best=-1,score=-1;
        for(let l=0;l<pool.length;l++){
          const i=pool[(l+seed)%pool.length];if(!L.has(i)||canPaint(c,i)||away(i))continue;
          const val=(capZone.has(i)?4:0)+(dmgOf(i)?2:0)+(capCoreSet.has(i)?8:0);
          if(val>score){best=i;score=val}
          if(l>128&&best>=0)break;
        }
        if(best<0){defCredit[c]=0;if(!held)activeDefense.delete(c);break}
        defCredit[c]--;strike(c,best,false,'','bot');controlUpdate();
      }
    }
  }
  function advanceTo(t){
    for(;;){
      let due=dueTime();
      if(!EUM&&!activeDefense.size&&!atkOrder&&!warOrder&&!dirBusy()&&!godBusy()){
        const n=Math.floor(Math.min(t,due)/stepMs)*stepMs;
        if(n>=nextDef){nextDef=n+stepMs;modelEdge=Math.max(modelEdge,n)}
      }
      const time=Math.min(due,nextDef);
      if(time>t)break;
      simClock=time;
      if(due===time){settle(time);controlUpdate()}
      if(nextDef===time){nextDef+=stepMs;defenseStep(time);attackStep(time);warStep(time);godStep(time);dirStep(time);if(EUM)euBotStep(time)}
      modelEdge=time;
    }
    simClock=t;
  }
  // создатель ушёл, и своих игроков у страны больше нет — она живёт как обычная страна ботов
  // раньше этого времени старые ходы пересчитываются по прежним правилам
  const BOSS_T0=/^localhost$/.test(location.hostname)&&window.__bossT0||Date.UTC(2026,11,24,21,45),bossT=t=>season.shopRules===1||t>=BOSS_T0;
  function bossLeft(p,c){p.lj=-1;p.fr=0;if(![...players.values()].some(q=>q!==p&&!q.obs&&q.ci===c))teamT[c]=0}
  // в турнире за страну играет один человек; кто 15 часов не ходил, освобождает место, когда страну просит другой
  const EU_IDLE=(EU_LH&&window.__euIdle)||15*36e5, euLast=p=>Math.max(p.lh||0,p.eut||0,p.t);
  const euHolder=(c,t,but)=>{for(const q of players.values())if(q.ci===c&&!q.obs&&q.u!==but&&t-euLast(q)<EU_IDLE)return q;return null};
  // в счёт идёт чужая земля сверх той, что страна уже держала, когда игрок за неё сел
  const euForeign=c=>Math.max(0,cellsOf[c].length-homeN[c]), euScore=p=>Math.max(0,euForeign(p.ci)-(p.eub||0)), euDq=u=>grantMap.get('dq:'+u)===true;
  function euSeat(c,u,t){
    if(euDq(u))return T('Создатель снял тебя с турнира');
    if(euHolder(c,t,u))return T('За эту страну уже играет другой игрок');
    for(const q of players.values())if(q.ci===c&&!q.obs&&q.u!==u){q.obs=true;bossLeft(q,c)}
    return '';
  }
  function euSwitch(p,e,t){
    const c=e.c,was=p.ci,boss=!!season.owner&&e.u===season.owner;
    if(boss&&c===0){if(p.obs)return T('Ты уже наблюдатель');p.obs=true;bossLeft(p,was);return true}
    if(!C[c]||outOf(c)?.out)return T('Страна выбыла, выбери другую');
    if(!p.obs&&c===was)return T('Ты уже играешь за эту страну');
    if(!boss&&!p.obs&&cellsOf[was].length)return T('Сменить страну можно, только если твою стёрли с карты');
    const no=euSeat(c,p.u,t);if(no)return no;
    if(!p.obs)bossLeft(p,was);p.obs=false;p.ci=c;p.c=C[c].id;p.home=null;p.first=c;p.eut=t;p.eub=euForeign(c);p.sw=0;
    p.lj=-1;p.fr=0;teamT[c]=Math.max(teamT[c],e.t+1);dHello(p,e.t);p.caps=capFall.reduce((n,v)=>n+(v===c),0);return true;
  }
  // кто сколько захватил: чужая земля, которую страна держит сейчас; только страны с живым игроком, создатель вне зачёта
  function euTop(){const t=season?season.start+Math.min(seasonT(),SEASON):0;return [...players.values()].filter(p=>!p.obs&&!isBoss(p.u)&&!euDq(p.u)&&cellsOf[p.ci].length&&(p.stats.hits||0)>0&&!(euHolder(p.ci,t,p.u))).map(p=>[p.u,C[p.ci].id,euScore(p),cellsOf[p.ci].length,p.stats.painted||0]).sort((a,b)=>b[2]-a[2]||b[3]-a[3]||(a[0]<b[0]?-1:1))}
  function accept(e){
    const t=season.start+e.t,p=players.get(e.pid),c=e.c;
    if(e.op==='grant'||e.op==='gift'||e.op==='atk'||e.op==='war'||e.op==='rev'||e.op==='god'){
      if(!season.owner||e.u!==season.owner)return T('Это может только владелец карты');
      if(e.op==='god')return godAccept(e);
      if(EUM&&e.op==='grant'&&e.g.startsWith('dq:')&&e.on){const q=[...players.values()].find(x=>x.u===e.g.slice(3));if(q&&!q.obs){q.obs=true;bossLeft(q,q.ci)}}
      if(e.op==='grant'){if(e.on)grantMap.set(e.g,true);else grantMap.delete(e.g);return true}
      if(e.op==='gift'){
        // подарок создателя: тратится, когда кончились бонус новичка и обычный запас, поэтому не сгорает, пока игрок о нём не знает; tot — сколько подарено за сезон
        const q=players.get(e.g);if(!q)return T('Игрок ещё не выбрал страну');
        const n=Math.max(1,Math.min(GIFT_MAX,e.n|0));q.gift={n:giftLeft(q)+n,tot:(q.gift?q.gift.tot:0)+n};return true;
      }
      if(e.op==='rev'){
        const m=Math.max(1,Math.min(100,e.m|0)),list=c?[c]:fallenList();let n=0,k=0;
        for(const x of list){const got=revive(x,m,!!c);if(got){n+=got;k++}}
        if(k&&!c&&!quietRun)stamp(T('Страны вернулись'),k+' '+plural(k,T('страна'),T('страны'),T('стран'))+T(' снова на карте'));
        return n?{rev:n,k}:T('Возвращать нечего');
      }
      if(e.op==='war'){warOrder=e.on?{lv:Math.max(0,Math.min(2,e.lv|0)),p:e.p===true,until:e.t+Math.max(1,Math.min((e.lv|0)>=2?180:1440,e.m|0))*60000}:null;return true}
      const cs=e.on&&Array.isArray(e.cs)?[...new Set(e.cs)].filter(x=>Number.isInteger(x)&&x>0&&x<=N&&C[x]&&x!==e.f).sort((a,b)=>a-b).slice(0,ATK_MAX):null;
      if(cs&&!cs.length)return T('Выбери хотя бы одну страну');
      atkOrder=e.on?{until:Math.max(e.t,ATK_T0-season.start)+ATK_MS,c:cs?cs[0]:c,f:Number.isInteger(e.f)&&e.f>0&&e.f<=N&&e.f!==c?e.f:0,...(cs?{cs}:{})}:null;atkCredit.fill(0);return true;
    }
    if(e.op==='join'){
      if(p||!C[c])return T('Страну уже выбрали или она выбыла');
      const nv=nrvCan(c,e.t);if(!nv&&outOf(c)?.out)return T('Страну уже выбрали или она выбыла');
      if(EUM){const no=euSeat(c,e.u,t);if(no)return no}
      if(nv)nrvDo(c,e.t);createParticipant(e,c,t);if(EUM){const q=players.get(e.pid);if(q)q.eub=euForeign(c)}return true;
    }
    if(!p||p.u!==e.u)return T('Не выбрана страна');
    login(p,t);
    if(e.op==='day')return true;
    if(EUM&&e.op==='switch')return euSwitch(p,e,t);
    if(p.obs&&e.op!=='switch'&&e.op!=='send')return T('Ты наблюдатель. Чтобы красить, выбери страну');
    if(e.op==='item')return acceptItem(p,e,t);
    if(e.op==='send')return acceptSend(p,e,t);
    if(e.op==='pr')return acceptRaid(p,e,t);
    if(e.op==='dir'){
      if(!dirOn())return T('Ход сейчас недоступен');
      if(e.k===1)return e.c===p.ci?dFort(p,p.ci,e.t,e.i):T('Не выбрана страна');
      if(dir2()&&e.k===2)return e.i>=PK_I?evOn(e.t)?pkPick(p,e):T('Время вышло'):qAnswer(p,e);
      if(dir2()&&e.k===3)return e.c===p.ci?vVote(p,e):T('Не выбрана страна');
      if(!e.k)dHello(p,e.t);return true;
    }
    if(e.op==='switch'){
      // создатель игры не привязан к стране: с 24 декабря 21:45 UTC меняет её когда угодно, c: 0 — наблюдатель
      const boss=bossT(t)&&!!season.owner&&e.u===season.owner,was=p.ci;
      if(boss&&c===0){if(p.obs)return T('Ты уже наблюдатель');p.obs=true;bossLeft(p,was);return true}
      if(boss&&p.obs&&c===was&&!outOf(c)?.out){p.obs=false;if(dirOn())dHello(p,e.t);return true}
      if(!C[c]||c===p.ci||outOf(c)?.out||!boss&&!(c===p.first||canLeave(p,p.ci,t)))return T('Смена команды сейчас недоступна');
      {const o=outOf(p.ci);if(!boss&&o&&!o.out&&c!==p.first)p.sw=o.until}
      if(boss){if(!p.obs)bossLeft(p,was);p.obs=false}
      p.ci=c;p.c=C[c].id;p.home=boss||c===p.first?null:C[p.first].id;if(dirOn()){p.lj=-1;p.fr=0;if(dir2())teamT[c]=Math.max(teamT[c],e.t+1);dHello(p,e.t)}
      p.caps=capFall.reduce((n,v)=>n+(v===c),0);return true;
    }
    const j=e.i,area=e.op==='area';
    const near=Number.isInteger(j)&&j>=0&&j<own.length?canPaint(c,j):'sea',dropW=near==='far'&&!area?mayPaint(c,j):near,isDrop=near==='far'&&!dropW;
    if(c===p.ci&&dropW==='wait'&&own[j]===e.owner)return dropWhy(c,dropW);
    if(c!==p.ci||dropW||own[j]!==e.owner)return T('Цель уже изменилась');
    if(area&&(!splash(j,c).length||areaSignature(splash(j,c))!==e.sig))return T('Область изменилась. Выбери её снова');
    const free=grantMap.get(e.pid)===true;
    if(area){
      if(!free){
        const src=blastFrom(p,t,()=>reserve(p,t,store.book(p.u),season).bombs);
        if(src==='limit')return store.limitText;
        if(src==='none')return T('Бомбы закончились');
        if(src==='own'){p.bombs--;if(p.ib>p.bombs)p.ib=p.bombs}else p.usedPaidBombs=(p.usedPaidBombs||0)+1;
        if(src==='own'||t<PAID_T0)countBomb(p,t);
      }
      p.stats.bombs++;
    }else if(!free&&!(p.rush>t)&&!paidInf(p,t)){
      if(welLeft(p)){if(!--p.wel.n&&!EUM)p.wel.until=t+WEL_MS}
      else if(p.energy.n>0)p.energy.n--;
      else if(p.qx>0)p.qx--;
      else if(giftLeft(p))p.gift.n--;
      else if(frLeft(p))p.fr2={...p.fr2,n:p.fr2.n-1};
      else if(reserve(p,t,store.book(p.u),season).energy>0)p.usedPaidEnergy=(p.usedPaidEnergy||0)+1;
      else return T('Нет энергии');
    }
    // вернулся после долгого отсутствия — десять минут реванша с первого удара
    if(dir2()){if(p.lh&&t-p.lh>=REV_GAP)p.rev=t+REV_MS;p.lh=t}
    const E2=evOn(e.t),PL=E2&&!isDrop?pkOf(p,t):null,res=isDrop?dropHome(c,j,p.u):strike(c,j,E2&&!area&&pkBefore(p,e,c,j,PL)||area,p.u,'live');
    teamT[c]=e.t+1;if(dirOn()){p.lj=j;dTouch(p,c,e.t,j,res);godTouch(p,e.t,res)}
    if(E2&&!isDrop)pkAfter(p,e,c,j,res,PL);
    trackStats(p.stats,res,c);
    p.byCountry[c]=(p.byCountry[c]||0)+res.taken.length;
    if(!p.vs)p.vs={};for(const k in res.from)p.vs[k]=(p.vs[k]||0)+res.from[k];
    for(const i of res.taken)if(cityHP.has(i)){p.stats.city=(p.stats.city||0)+1;if(p.q)p.q.w=e.t;const o=orig[i];if(land(o)&&o!==c&&o!==p.first&&!(p.al||(p.al=[])).includes(o))p.al.push(o)}
    // сеанс: ходы без перерыва дольше SES_GAP; храним [начало, последний ход, лучший сеанс]
    if(!p.ses||t-p.ses[1]>SES_GAP){p.ses=[t,t,p.ses?p.ses[2]:0];p.rushN=0}
    p.ses[1]=t;
    // 15 минут игры подряд — минута бесконечного заряда, потом снова каждые 15 минут
    if(dirOn()){const m=Math.floor((t-p.ses[0])/RUSH_EVERY);if(m>(p.rushN||0)){p.rushN=m;if(!(p.rush>t+RUSH_MS)){p.rush=t+RUSH_MS;p.rushP=p.stats.painted;p.rushG=false}}}
    if(t-p.ses[0]>p.ses[2])p.ses[2]=t-p.ses[0];
    let xp=0;
    for(const i of new Set([...res.list,...res.pocket])){
      if(!p.scored.has(i)||t-p.scored.get(i)>=60000){
        xp+=orig[i]===c?3:2;p.scored.set(i,t);
      }
    }
    for(const i of res.taken){
      const key='p'+i,prior=p.scored.get(key);
      if(prior==null||t-prior>=300000){
        p.stats.points++;p.useful.add(i);p.activity[c]=(p.activity[c]||0)+1;p.scored.set(key,t);
      }
    }
    credit(p,xp,'play',t);
    // штурм: столько же опыта сверху, мимо дневного лимита
    if(xp&&stormOn(t))credit(p,xp,'bonus',t);
    if(E2)cbXp(p,xp,t);
    if(xp&&!stormOn(t)&&p.rev>t){const d=dayUTC(t);if(p.rvd!==d){p.rvd=d;p.rvx=0}const n=Math.min(xp,REV_DAY-p.rvx);if(n>0){p.rvx+=n;credit(p,n,'bonus',t)}}
    if(p.by&&!p.invited&&p.useful.size>=5){
      p.invited=true;const inviter=players.get(p.by);
      if(inviter&&inviter.invites<5){
        charge(inviter,t);inviter.invites++;if(!EUM)inviter.bombs=Math.min(10,inviter.bombs+1);credit(inviter,XP_INV,'bonus',t);
      }
    }
    controlUpdate();return res;
  }
  // предмет из обоза: у всех считается одинаково, лимит в день на игрока
  function acceptItem(p,e,t){
    const k=e.k,key=dayUTC(t);if(!ITEMS[k])return T('Неизвестный предмет');
    if(p.itemDay!==key){p.itemDay=key;p.itemN={}}
    const n=p.itemN[k]||0;if(n>=ITEMS[k].day&&!eqOn(t))return T('На сегодня лимит: ')+ITEMS[k].day;
    if(!passOk(p,e,t))return T('Сервер не подтвердил предмет');
    charge(p,t);
    if(k==='bomb'){if(p.bombs>=10)return T('Бомб уже 10');p.bombs++;if(dir2())p.ib=(p.ib||0)+1}
    else if(k==='ration'){const top=capacity(p,t);if(p.energy.n>=top)return T('Запас энергии и так полный');p.energy.n=Math.min(top,p.energy.n+10)}
    else if(k==='march')p.march=Math.max(p.march||0,t)+MARCH_MS;
    else{const j=e.i;if(!Number.isInteger(j)||j<0||j>=own.length||own[j]!==p.ci)return T('Щит ставится на клетку своей страны');putShield(j,p.ci,e.t)}
    if(e.a&&passOn(t))p.itU={...(p.itU||{}),[k]:e.a|0};
    p.itemN[k]=n+1;return true;
  }
  function rewind(){
    quietRun=true;playingBack=true;ckpts=[];dirReset();euW=[];shields.clear();grantMap.clear();atkOrder=null;warOrder=null;atkCredit=new Float64Array(N+1);capHr=[];botT=new Float64Array(N+1);
    mapFor(dir2());own=orig.slice();resetCore();indexCells();changed.clear();capitSince.clear();capitDone.clear();capTaker.clear();cuts.clear();cutChk.clear();pctRule=false;ringRule=false;wideRule=false;seaSet(false);reb=rebNew();dropAt=new Map();nrvAt=new Map();welAll=false;spared.clear();
    activeDefense.clear();controlDirty.clear();lost=Array.from({length:N+1},()=>new Set());
    capFall.fill(0);cursor=recN=0;nextDef=stepMs;modelEdge=-1;defCredit=new Float64Array(N+1);
    players.clear();results.clear();statU.clear();xps.clear();paintsBy=[];wfeed=[];brk.clear();brkLast.clear();dmgSet.clear();
    for(let i=0;i<own.length;i++)pix(gimg,i,own[i]);
    for(const z of caps){z.by=0;z.hit=false;z.hold=0;z.atkT=0}
    myDirty=cellsDirty=gridDirty=vecDirty=true;
  }
  function reflect(){
    const p=players.get(myPid);
    if(p){
      const ci=p.obs?0:p.ci,old=me;
      Object.assign(st,{stats:{...p.stats},energy:{...p.energy},streak:{...p.streak},xpDays:{...p.xpDays},xpG:p.xpG,xpDay:p.xpDay,home:p.home,invites:p.invites,bombs:p.bombs});
      if(old!==ci&&!ci)obsOn();
      else if(old!==ci){
        st.openSeen=0;clearTarget();$('#away').hidden=true;markArmed='';setMe(ci,true);
        if(!old&&!liveLoading){if(onbDone())eventNote(T('Выбери точку на границе и посмотри, сколько нужно ударов.'),capOf[ci].core,true);else onbStart()}
      }
    }else if(me){me=0;hideHUD()}
  }
  // ---------- готовый снимок сезона: вход без пересчёта с первого хода ----------
  // Снимок лежит файлом на сайте (journal/sN-state.bin) или в браузере игрока (IndexedDB, раз в несколько минут).
  // Берём его, только если сошлись версия игры, список сыгранных до него ходов и донатные звания с покупками. Иначе честно считаем с начала.
  // История закрасок (для таймлапса) большая: из файла она догружается потом, когда карта уже на экране.
  const SNAP_V=window.PIXWAR_BUILD||'dev';
  let boot=null,bootWait=null,booting=false,preFin=null,recMiss=0,recWait=[],recBusy=false,bootSaved=0,bootHow='';
  const fnv=(x,s)=>{for(let q=0;q<s.length;q++){x^=s.charCodeAt(q);x=Math.imul(x,16777619)}return x};
  function seqSig(n){let x=2166136261;for(let q=0;q<n;q++){const e=seq[q];x=fnv(x,e.id+JSON.stringify(packEv(e)))}return (x>>>0).toString(36)+'.'+n}
  function extSig(t){
    const L=[];for(const [u,p] of supsByU)for(const q of p)if(q.s<t)L.push(u+'|'+q.t+'|'+q.s+'|'+Math.min(q.e,t));
    return (fnv(fnv(2166136261,L.concat(store.sig(t)).sort().join(';')),JSON.stringify(seasonSeed))>>>0).toString(36);
  }
  const bootFits=(b,target)=>!!b&&b.v===SNAP_V&&b.start===season.start&&b.t<=target&&b.cursor<=seq.length&&(b.cursor===seq.length||seq[b.cursor].t>b.t)&&(!b.cursor||seq[b.cursor-1].t<=b.t)&&b.sig===seqSig(b.cursor)&&b.ext===extSig(season.start+b.t);
  function bootOf(k,rec){return {v:SNAP_V,start:season.start,n:season.n,t:k.t,cursor:k.cursor,sig:seqSig(k.cursor),ext:extSig(season.start+k.t),k,rec:rec?[recT.slice(0,k.recN),recE.slice(0,k.recN)]:null}}
  function bootUse(b){
    rewind();restoreCkpt(b.k);if(recT.length<recN+8192){recT=new Uint32Array(recN+65536);recE=new Uint32Array(recN+65536)}
    if(b.rec){recT.set(b.rec[0]);recE.set(b.rec[1]);recMiss=0}else recMiss=recN;
    bootHow=b.src||'память';
  }
  // упаковка: JSON, а массивы чисел — отдельным куском; Map, Set и бесконечности помечены
  function snapPack(o){
    const B=[];let n=0;
    const enc=x=>{
      if(typeof x==='number')return Number.isFinite(x)?x:{$n:String(x)};
      if(!x||typeof x!=='object')return x;
      if(x instanceof Float64Array&&x.every(q=>q>=0&&q<4294967296&&q===Math.floor(q)))return {$f:enc(Uint32Array.from(x))};
      if(ArrayBuffer.isView(x)){const u=new Uint8Array(x.buffer,x.byteOffset,x.byteLength),w=x.BYTES_PER_ELEMENT,m=x.length,p=new Uint8Array(u.length);for(let b=0;b<w;b++)for(let i=0;i<m;i++)p[b*m+i]=u[i*w+b];B.push(p);const at=n;n+=p.length;return {$t:x.constructor.name,o:at,n:m}}
      if(x instanceof Map)return {$m:[...x].map(([a,b])=>[enc(a),enc(b)])};
      if(x instanceof Set)return {$s:[...x].map(enc)};
      if(Array.isArray(x))return Array.from(x,q=>q===undefined?null:enc(q));
      const y={};for(const k in x)if(x[k]!==undefined)y[k]=enc(x[k]);return y;
    };
    const j=new TextEncoder().encode(JSON.stringify(enc(o))),out=new Uint8Array(4+j.length+n);new DataView(out.buffer).setUint32(0,j.length);out.set(j,4);let at=4+j.length;for(const p of B){out.set(p,at);at+=p.length}return out;
  }
  function snapOpen(u){
    const jl=new DataView(u.buffer,u.byteOffset).getUint32(0),base=4+jl,TY={Uint8Array,Uint16Array,Int32Array,Uint32Array,Float64Array};
    const dec=x=>{
      if(!x||typeof x!=='object')return x;
      if(Array.isArray(x))return x.map(dec);
      if(x.$f)return Float64Array.from(dec(x.$f));
      if(x.$n)return Number(x.$n);if(x.$m)return new Map(x.$m.map(([a,b])=>[dec(a),dec(b)]));if(x.$s)return new Set(x.$s.map(dec));
      if(x.$t){const T=TY[x.$t],m=x.n,w=T.BYTES_PER_ELEMENT,r=new Uint8Array(m*w);for(let b=0;b<w;b++)for(let i=0;i<m;i++)r[i*w+b]=u[base+x.o+b*m+i];return new T(r.buffer)}
      const y={};for(const k in x)y[k]=dec(x[k]);return y;
    };
    return dec(JSON.parse(new TextDecoder().decode(u.subarray(4,base))));
  }
  const gz=async(u,back)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(back?new DecompressionStream('gzip'):new CompressionStream('gzip'))).arrayBuffer());
  async function snapFile(url){const r=await fetch(url);if(!r.ok)throw 0;return snapOpen(await gz(new Uint8Array(await r.arrayBuffer()),true))}
  // хранилище браузера: один снимок на сезон
  const snapDb=()=>new Promise((ok,no)=>{const q=indexedDB.open('pixwar-snap',1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);q.onblocked=()=>no(0)});
  async function snapGet(id){const d=await snapDb();try{return await new Promise((ok,no)=>{const q=d.transaction('s').objectStore('s').get(id);q.onsuccess=()=>ok(q.result||null);q.onerror=()=>no(q.error)})}finally{d.close()}}
  async function snapPut(id,o){const d=await snapDb();try{await new Promise((ok,no)=>{const x=d.transaction('s','readwrite'),s=x.objectStore('s');s.clear();s.put(o,id);x.oncomplete=ok;x.onerror=x.onabort=()=>no(x.error)})}finally{d.close()}}
  const later=(p,ms)=>Promise.race([p,new Promise(ok=>setTimeout(()=>ok(null),ms))]);
  // что есть готового: своё в браузере и файл на сайте; берём более позднее
  async function bootLoad(d){
    if(boot&&boot.start===d.start)return;boot=null;const f=(window.PIXWAR_STATE||{})['s'+d.n];
    const [a,b]=await Promise.all([later(snapGet('s'+d.n).catch(()=>null),2500),f?later(snapFile(f.s).catch(()=>null),9000):null]);
    const L=[a&&Object.assign(a,{src:'браузер'}),b&&Object.assign(b,{src:'файл'})].filter(x=>x&&x.v===SNAP_V&&x.start===d.start).sort((x,y)=>y.t-x.t);
    if(season&&season.start===d.start)boot=L[0]||null;
  }
  // история закрасок для таймлапса: догружаем, а если не вышло — пересчитываем сезон
  async function recNeed(){
    if(!recMiss||recBusy)return;recBusy=true;const n=recMiss,ep=sessionKey,f=(window.PIXWAR_STATE||{})['s'+season.n];let x=null;
    try{if(f&&f.r)x=await snapFile(f.r)}catch(e){x=null}
    recBusy=false;if(ep!==sessionKey||recMiss!==n)return;
    if(x&&x.start===season.start&&x.T.length>=n){let t=0;for(let q=0;q<n;q++){t+=x.T[q];recT[q]=t;recE[q]=x.E[q]}recMiss=0}
    else{boot=null;recMiss=0;ckpts=[];dirtyHistory=true;applyStream(sealed?closedAt-1:timeNow())}
    while(recWait.length)try{recWait.shift()()}catch(e){/* */}
  }
  function withRec(fn){if(!recMiss){fn();return}toast(T('Готовлю таймлапс…'),false,6000);recWait.push(()=>{$('#toast').hidden=true;fn()});recNeed()}
  // раз в несколько минут кладём снимок полутораминутной давности в браузер: следующий вход досчитает только новое
  async function bootKeep(min){
    if(!LIVE||!season||liveLoading||lapse||!sealed&&(!seasonActive()||!ckpts.length)||performance.now()-bootSaved<min||typeof indexedDB==='undefined')return;
    if(sealed&&boot&&boot.t===closedAt-1)return;
    if(recMiss){recNeed();return}
    bootSaved=performance.now();try{const b=bootOf(sealed?takeCkpt(closedAt-1):ckpts[0],true);boot=b;await snapPut('s'+season.n,b)}catch(e){/* места нет или хранилище закрыто */}
  }
  setInterval(()=>bootKeep(240000),20000);document.addEventListener('visibilitychange',()=>{if(document.hidden)bootKeep(60000)});
  // первый расчёт — кусочками по четверти секунды, чтобы страница не замирала; на экране проценты
  const breathe=()=>new Promise(ok=>{const c=new MessageChannel();c.port1.onmessage=ok;c.port2.postMessage(0)});
  async function bootRun(end,ep){
    booting=true;dirtyHistory=true;let cur=boot&&bootFits(boot,end())?boot.t:0,step=36e5,first=true;const from=cur;
    try{
      while(end()-cur>step*1.3){
        cur+=step;const a=performance.now();applyStream(cur,true);const ms=performance.now()-a;if(!first)step=Math.max(6e5,Math.min(2592e5,step*Math.max(.3,Math.min(3,220/Math.max(1,ms)))));first=false;
        showLoad(T('Собираю карту сезона… ')+Math.min(99,Math.round((cur-from)/Math.max(1,end()-from)*100))+'%');await breathe();if(ep!==sessionKey)return false;
      }
      applyStream(end());return true;
    }finally{if(ep===sessionKey)booting=false}
  }
  function applyStream(target=timeNow(),mid=false){
    if(!season||liveLoading&&!booting)return;
    let from=dirtyHistory?-Infinity:dirtyFrom;
    if(cursor<seq.length&&seq[cursor].t<=modelEdge)from=Math.min(from,seq[cursor].t);
    const restart=from<Infinity;
    const mine=restart&&!sealed&&me?[...seq].reverse().find(e=>e.pid===myPid&&e.t>=target-60000&&results.get(e.id)?.list):null;
    if(restart){
      // поздний ход: откатываемся к последнему снимку раньше него, а не пересчитываем весь сезон
      ckpts=from>-Infinity?ckpts.filter(c=>c.t<from):[];
      const k=ckpts.length?ckpts[ckpts.length-1]:null;
      if(k){restoreCkpt(k);rollbacks++}else if(boot&&bootFits(boot,target)&&!(from>-Infinity&&from<=boot.t)){bootUse(boot);bootHits++}else{rewind();recMiss=0;rewinds++}
      dirtyHistory=false;dirtyFrom=Infinity;
    }
    try{
      // снимки на сетке каждые 20 с за последние полторы минуты: состояние ровно после всех ходов до этого момента
      const ckUpTo=lim=>{
        if(mid)return;
        let Tv=Math.max(target-CK_SPAN,ckpts.length?ckpts[ckpts.length-1].t+1:0);Tv=Math.ceil(Tv/CK_GAP)*CK_GAP;
        for(;Tv<=lim;Tv+=CK_GAP){advanceTo(Tv);pushCkpt(Tv)}
      };
      while(cursor<seq.length&&seq[cursor].t<=target){
        ckUpTo(seq[cursor].t-1);
        const e=seq[cursor++];advanceTo(e.t);
        results.set(e.id,accept(e));modelEdge=e.t;
      }
      ckUpTo(target);
      advanceTo(target);
      for(const i of dmgSet)if(!dmgOf(i)){clearDmg(i);modelEdge=Math.max(modelEdge,target)}
    }finally{simClock=null;quietRun=false;playingBack=false}
    if(mid){cellsDirty=true;req();return}
    reflect();capTick(restart);myDirty=true;vecDirty=true;req();
    if(mine&&typeof results.get(mine.id)==='string'){
      historyItems=historyItems.filter(item=>item.at!==season.start+mine.t);
      eventNote(T('Кто-то успел раньше. Потраченное вернулось тебе.'),mine.i,true);renderEnergy();
    }
  }
  // Снимки состояния модели раз в 20 с (последние три). Ход, пришедший с опозданием, откатывает модель
  // к снимку до него — это доли секунды вместо пересчёта всего сезона с первого хода.
  const CK_GAP=20000,CK_SPAN=90000,CK_KEEP=3;let rollbacks=0,rewinds=0,bootHits=0;
  function pushCkpt(t){ckpts.push(takeCkpt(t));if(ckpts.length>CK_KEEP)ckpts.shift()}
  function takeCkpt(t){
    const sp=[];for(let i=0;i<since.length;i++)if(since[i])sp.push(i);
    const si=Int32Array.from(sp),sv=new Float64Array(sp.length);for(let q=0;q<sp.length;q++)sv[q]=since[sp[q]];
    return {t,cursor,recN,nextDef,modelEdge,own:own.slice(),core:core.slice(),si,sv,
      dm:[...dmgSet].map(i=>[i,dmg[i],dmgT[i],dmgBy[i]]),lost:lost.map(x=>[...x]),capFall:capFall.slice(),defCredit:defCredit.slice(),
      fallAt:fallAt.slice(),backBy:backBy.slice(),pctRule,ringRule,wideRule,seaRule,welAll,spared:[...spared],changed:[...changed],capitSince:[...capitSince],capitDone:[...capitDone],
      capTaker:[...capTaker].map(([a,b])=>[a,{...b}]),activeDefense:[...activeDefense],controlDirty:[...controlDirty],
      players:structuredClone(players),paintsBy:paintsBy.slice(),caps:caps.map(z=>[z.by,z.hit,z.hold,z.atkT]),
      grants:[...grantMap],atk:atkOrder&&{...atkOrder},war:warOrder&&{...warOrder},atkCredit:atkCredit.slice(),shields:[...shields].map(([a,b])=>[a,b.slice()]),
      cuts:[...cuts].map(([a,b])=>[a,{c:b.c,dl:b.dl,cells:b.cells.slice()}]),cutChk:[...cutChk],
      wf:wfeed.map(e=>({...e})),brk:[...brk].map(([a,b])=>[a,b.slice()]),brkLast:[...brkLast],capHr:capHr.slice(),botT:botT.slice(),dir:dirSave(),reb:structuredClone(reb),drop:[...dropAt],nrv:[...nrvAt],euw:EUM?structuredClone(euW):0};
  }
  function restoreCkpt(k){
    quietRun=true;playingBack=true;
    for(let i=0;i<own.length;i++)if(own[i]!==k.own[i]){own[i]=k.own[i];pix(gimg,i,own[i]);markCell(i)}
    core.set(k.core);since.fill(0);for(let q=0;q<k.si.length;q++)since[k.si[q]]=k.sv[q];
    for(const i of dmgSet)dmg[i]=0;dmgSet.clear();for(const [i,a,b,c] of k.dm){dmg[i]=a;dmgT[i]=b;dmgBy[i]=c;dmgSet.add(i)}
    lost=k.lost.map(a=>new Set(a));capFall.set(k.capFall);defCredit=k.defCredit.slice();fallAt=k.fallAt.slice();backBy=k.backBy.slice();
    changed=new Set(k.changed);pctRule=k.pctRule;ringRule=k.ringRule;wideRule=!!k.wideRule;seaSet(!!k.seaRule);reb=k.reb?structuredClone(k.reb):rebNew();dropAt=new Map(k.drop||[]);nrvAt=new Map(k.nrv||[]);euW=k.euw?structuredClone(k.euw):[];welAll=k.welAll;spared=new Set(k.spared);
    capitSince.clear();for(const [a,b] of k.capitSince)capitSince.set(a,b);
    capitDone.clear();for(const [a,b] of k.capitDone)capitDone.set(a,b);
    capTaker.clear();for(const [a,b] of k.capTaker)capTaker.set(a,{...b});
    activeDefense.clear();for(const c of k.activeDefense)activeDefense.add(c);
    controlDirty.clear();for(const z of k.controlDirty)controlDirty.add(z);
    players.clear();for(const [a,b] of structuredClone(k.players))players.set(a,b);
    xps.clear();for(const q of players.values())xps.set(q.u,q.xpDays);
    paintsBy=k.paintsBy.slice();caps.forEach((z,q)=>{[z.by,z.hit,z.hold,z.atkT]=k.caps[q]});
    grantMap.clear();for(const [a,b] of k.grants)grantMap.set(a,b);shields.clear();for(const [a,b] of k.shields)shields.set(a,b.slice());atkOrder=k.atk&&{...k.atk};warOrder=k.war?{...k.war}:null;atkCredit=k.atkCredit.slice();
    cursor=k.cursor;recN=k.recN;nextDef=k.nextDef;modelEdge=k.modelEdge;
    cuts=new Map(k.cuts.map(([a,b])=>[a,{c:b.c,dl:b.dl,cells:b.cells.slice()}]));cutChk=new Set(k.cutChk);
    wfeed=k.wf.map(e=>({...e}));brk=new Map(k.brk.map(([a,b])=>[a,b.slice()]));brkLast=new Map(k.brkLast);capHr=k.capHr.slice();botT=k.botT.slice();dirLoad(k.dir);
    reindex();
    myDirty=cellsDirty=vecDirty=true;
  }
  // списки клеток стран по текущей карте — без сброса повреждений и выбывания
  function reindex(){
    cellsOf=[];for(let c=0;c<=N;c++)cellsOf.push([]);
    posOf.fill(-1);homeN=new Int32Array(N+1);coastN=new Int32Array(N+1);
    for(let i=0;i<own.length;i++){const v=own[i];if(land(v)){posOf[i]=cellsOf[v].length;cellsOf[v].push(i);if(core[i]===v)homeN[v]++;if(ocean(i))coastN[v]++}}
  }
  function syncClock(){
    if(!season||liveLoading)return;
    const t=timeNow();
    if(nextDef<=t||dueTime()<=t||seq[cursor]?.t<=t)applyStream(t);
    const p=players.get(myPid);
    if(p&&canWrite&&seasonActive()&&!pendingDay&&p.lastLogin!==dayUTC(Date.now())&&!document.hidden){
      pendingDay=true;submit('day',{}).finally(()=>{pendingDay=false})
    }
  }
  // При первой загрузке журнала ходы складываются подряд и сортируются один раз: вставка по одному при 200 тысячах ходов занимала до 8 секунд.
  let seqBulk=false;
  function addTurns(docs){
    seqBulk=!cursor;try{for(const doc of docs)loadTurn(doc)}finally{if(seqBulk){seqBulk=false;seq.sort(turnOrder)}}
  }
  function addEvent(e){
    if(ledger.has(e.id)||!Number.isSafeInteger(e.t)||e.t<0||e.t>=closedAt||
      !['hit','area','join','switch','day','grant','gift','atk','item','war','rev','dir','send','god','pr'].includes(e.op)||typeof e.u!=='string'||!e.u||e.pid!==safeId(e.u)||
      (e.op==='grant'||e.op==='gift'||e.op==='send'?typeof e.g!=='string'||!e.g||e.op!=='grant'&&!Number.isInteger(e.n):e.op!=='day'&&e.op!=='war'&&e.op!=='god'&&!((e.op==='rev'||e.op==='switch')&&e.c===0)&&(!Number.isInteger(e.c)||e.c<1||e.c>N)))return;
    ledger.set(e.id,e);
    if(seqBulk){seq.push(e);return}
    if(!seq.length||turnOrder(seq[seq.length-1],e)<0)seq.push(e);
    else{
      let lo=0,hi=seq.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(turnOrder(seq[mid],e)<0)lo=mid+1;else hi=mid}
      seq.splice(lo,0,e);if(lo<cursor)dirtyFrom=Math.min(dirtyFrom,e.t);
    }
  }
  // Журнал в базе: страница игрока — {start, v:3, u, ev: "[[t,op,...],...]"}. Ход занимает ~25 байт вместо ~110,
  // а автор и его id хранятся один раз на страницу. Старый формат (events) тоже читается.
  function packEv(e){
    switch(e.op){
      case 'hit':return [e.t,0,e.c,e.i,e.owner];
      case 'area':return [e.t,1,e.c,e.i,e.owner,e.sig||''];
      case 'join':return [e.t,2,e.c,e.anon?1:0,e.by||''];
      case 'switch':return [e.t,3,e.c];
      case 'day':return [e.t,4];
      case 'grant':return [e.t,5,e.g,e.on?1:0];
      case 'gift':return [e.t,11,e.g,e.n|0];
      case 'send':return e.m?[e.t,13,e.g,e.n|0,e.m]:[e.t,13,e.g,e.n|0];
      case 'atk':if(e.on&&e.cs)return [e.t,10,e.cs,e.f||0];return [e.t,6,e.c,e.f||0,e.on?1:0];
      case 'rev':return [e.t,9,e.c,e.m|0];
      case 'god':return [e.t,14,e.k,e.c|0,Number.isInteger(e.i)?e.i:-1,e.a|0,e.m|0].concat(e.x||e.y?[e.x||'',e.y||'']:[]);
      case 'war':return [e.t,8,e.on?1:0,e.lv|0,e.p?1:0,e.m|0];
      case 'item':return e.a?[e.t,7,e.c,ITEM_KEYS.indexOf(e.k),e.i|0,e.a|0]:[e.t,7,e.c,ITEM_KEYS.indexOf(e.k),e.i|0];
      case 'dir':return e.k?[e.t,12,e.c,e.k|0,e.i|0]:[e.t,12,e.c,0];
      case 'pr':return [e.t,15,e.c];
    }
    const o={...e};delete o.pid;delete o.u;delete o.id;return o;
  }
  function unpackEv(a,u){
    const pid=safeId(u);
    if(!Array.isArray(a))return a&&typeof a==='object'&&typeof a.op==='string'?{...a,u,pid}:null;
    const t=a[0];
    switch(a[1]){
      case 0:return {op:'hit',t,c:a[2],i:a[3],owner:a[4],sig:'',u,pid};
      case 1:return {op:'area',t,c:a[2],i:a[3],owner:a[4],sig:String(a[5]||''),u,pid};
      case 2:return {op:'join',t,c:a[2],anon:a[3]===1,by:typeof a[4]==='string'&&a[4]?a[4]:null,u,pid};
      case 3:return {op:'switch',t,c:a[2],u,pid};
      case 4:return {op:'day',t,u,pid};
      case 5:return {op:'grant',t,g:String(a[2]||''),on:a[3]===1,u,pid};
      case 11:return {op:'gift',t,g:String(a[2]||''),n:a[3]|0,u,pid};
      case 13:return {op:'send',t,g:String(a[2]||''),n:a[3]|0,m:msgIn(a[4]),u,pid};
      case 6:return {op:'atk',t,c:a[2],f:a[3]|0,on:a[4]===1,u,pid};
      case 10:return Array.isArray(a[2])&&a[2].length?{op:'atk',t,c:a[2][0]|0,cs:a[2].slice(0,200),f:a[3]|0,on:true,u,pid}:null;
      case 14:return {op:'god',t,k:String(a[2]||''),c:a[3]|0,i:Number.isInteger(a[4])?a[4]:-1,a:a[5]|0,m:a[6]|0,x:typeof a[7]==='string'?a[7]:'',y:typeof a[8]==='string'?a[8]:'',u,pid};
      case 9:return {op:'rev',t,c:a[2]|0,m:a[3]|0,u,pid};
      case 8:return {op:'war',t,on:a[2]===1,lv:a[3]|0,p:a[4]===1,m:a[5]|0,u,pid};
      case 12:return {op:'dir',t,c:a[2]|0,k:Math.max(0,Math.min(3,a[3]|0)),i:a[4]|0,u,pid};
      case 15:return {op:'pr',t,c:a[2]|0,u,pid};
      case 7:return {op:'item',t,c:a[2],k:ITEM_KEYS[a[3]]||'',i:a[4]|0,...(a[5]?{a:a[5]|0}:{}),u,pid};
    }
    return null;
  }
  // сколько ходов в странице журнала (для архива сезона)
  function turnCount(d){
    try{if(d&&d.v===3&&typeof d.ev==='string')return JSON.parse(d.ev).length;if(d&&typeof d.events==='string')return JSON.parse(d.events).length}catch{}
    return 0;
  }
  function loadTurn(doc){
    const d=doc.data();
    if(!d||d.start!==season.start)return;
    const id=k=>doc.id+'_'+String(k).padStart(3,'0');
    if(d.v===3&&typeof d.ev==='string'&&typeof d.u==='string'&&d.u){
      let list;try{list=JSON.parse(d.ev)}catch{return}
      if(!Array.isArray(list))return;
      list.forEach((v,k)=>{const e=unpackEv(v,d.u);if(e)addEvent({...e,id:id(k)})});
      return;
    }
    if(typeof d.events!=='string')return;
    let entries;try{entries=JSON.parse(d.events)}catch{return}
    if(!Array.isArray(entries))return;
    entries.forEach((v,k)=>{if(v&&typeof v==='object')addEvent({...v,id:id(k)})});
  }
  // Ход применяется сразу и рассылается через комнату, а в базу страницы журнала уходят пачками раз в секунду.
  // Неотправленных ходов не больше 120: без связи игра просит подождать.
  const PAGE_EV=300,UNSAVED_MAX=120;
  let writer=null,writers=[],localLast=-1;
  function resetWriter(){writer={name:'a'+rnd(18),list:[],saved:0,busy:false,wait:0,fails:0};writers.push(writer)}
  const unsaved=()=>writers.reduce((n,w)=>n+w.list.length-w.saved,0);
  function submit(op,fields){
    if(!LIVE||!canWrite||!seasonActive()||finalizing||liveLoading||sealed){toast(T('Общая карта пока недоступна'),true);return Promise.resolve(null)}
    if(unsaved()>=UNSAVED_MAX){toast(T('Нет связи с базой — подожди, ходы ещё отправляются'),true);return Promise.resolve(null)}
    if(!writer||writer.list.length>=PAGE_EV)resetWriter();
    const t=Math.max(localLast+1,Date.now()-season.start);
    if(t<0||t>=closedAt){toast(T('Приём ходов закрыт'),true);return Promise.resolve(null)}
    const w=writer,e={...fields,op,t,pid:myPid,u:uid||devId},k=w.list.length,id=w.name+'_'+String(k).padStart(3,'0');
    w.list.push(e);localLast=t;
    addEvent({...e,id});applyStream(Math.max(t,timeNow()));
    emitTurn(w.name,k,e);
    const ok=results.get(id);
    if(typeof ok==='string'){if(op!=='item'&&op!=='join'&&op!=='switch')toast(ok+T(' · ресурс сохранён'),true);else toast(ok,true)}
    else if(ok&&ok!==true&&op!=='rev'){battleResult(ok,e.i,op==='area');onMyMove(op,e.c,ok,e.owner)}
    if(ok===true&&(op==='join'||op==='switch')){refreshNames();closeStart();showHUD();flushTurns()}
    saveLive();renderAll();tacticalStatus();
    if(w.list.length-w.saved>=25)flushTurns();
    return Promise.resolve(ok);
  }
  // ---------- «Вышло обновление» ----------
  // Номер сборки лежит в странице и отдельным файлом рядом с ней: сверяем раз в 3 минуты, база в этом не участвует.
  // Плашку показываем, только когда и сама страница уже отдаётся новой, иначе кнопка вернула бы старую.
  const BUILD=(document.querySelector('meta[name="pw-build"]')||{}).content||'';
  const UPD_MS=(/^localhost$/.test(location.hostname)&&window.__updMs)||180000;
  let updT=0,updV='',updOff=0,updBusy=false;
  function updStart(){
    if(!BUILD)return;
    updT=Date.now();setInterval(updCheck,Math.min(15000,UPD_MS));
    document.addEventListener('visibilitychange',updCheck);
  }
  async function updCheck(){
    if(document.hidden||updBusy)return;
    if(updV){updShow();return}
    if(Date.now()-updT<UPD_MS)return;
    updT=Date.now();
    try{
      const r=await fetch('build.txt?t='+updT,{cache:'no-store'});if(!r.ok)return;
      const v=(await r.text()).trim();if(!/^[0-9a-f]{8}$/.test(v)||v===BUILD)return;
      const pg=await fetch(location.href.split('#')[0],{cache:'reload'});if(!pg.ok||!(await pg.text()).includes('content="'+v+'"'))return;
      updV=v;updShow();
    }catch{/* нет связи — проверим в следующий раз */}
  }
  function updPlace(){
    const el=$('#upd'),wide=innerWidth>760,ref=$(wide?'#tactics':'#me');let y=0;
    for(const q of wide?['#me','#tactics']:['#me','#tactics','#euw','#storm']){const n=$(q);if(n&&!n.hidden){const r=n.getBoundingClientRect();if(r.height&&r.top<innerHeight/2)y=Math.max(y,r.bottom)}}
    if(ref)el.style.setProperty('--ut',Math.round(y+10-$('#stage').getBoundingClientRect().top)+'px');
  }
  function updShow(){
    const el=$('#upd');if(!el||Date.now()<updOff)return;
    if(el.hidden){
      el.innerHTML='<i aria-hidden="true"></i><span>'+esc(T('Вышло обновление'))+'</span><button type="button" class="btn gold" data-upd="go">'+esc(T('Обновить'))+'</button><button type="button" class="ux" data-upd="x" aria-label="'+esc(T('Позже'))+'">×</button>';
      el.hidden=false;
      el.onclick=e=>{const b=e.target.closest('[data-upd]');if(!b)return;if(b.dataset.upd==='x'){el.hidden=true;updOff=Date.now()+1800000}else updGo(b)};
    }
    updPlace();
  }
  // сначала дописываем в базу несохранённые ходы, потом перезагружаем
  async function updGo(b){
    if(updBusy)return;updBusy=true;b.disabled=true;b.textContent=T('Сохраняем…');
    try{bagSaveLocal();save()}catch{/* */}
    for(let k=0;k<40&&unsaved();k++){flushTurns();await new Promise(r=>setTimeout(r,200))}
    if(unsaved()){updBusy=false;b.disabled=false;b.textContent=T('Обновить');toast(T('Последние ходы ещё не сохранились. Проверь связь и нажми ещё раз.'),true,5000,true);return}
    location.reload();
  }
  function flushTurns(){
    if(!LIVE||!season||!db||!writers.length)return;
    const now=Date.now(),u=uid||devId;
    for(const w of writers){
      if(w.busy||w.saved>=w.list.length||now<w.wait)continue;
      const n=w.list.length,epoch=sessionKey;w.busy=true;
      let ref;try{ref=db.collection(sPath()+'/turns').doc(w.name)}catch{w.busy=false;continue}
      ref.set({start:season.start,v:3,u,ev:JSON.stringify(w.list.slice(0,n).map(packEv))})
        .then(()=>{if(epoch!==sessionKey)return;wroteOk=true;w.saved=Math.max(w.saved,n);w.fails=0},err=>{if(epoch===sessionKey)onTurnErr(w,err)})
        .then(()=>{w.busy=false;if(epoch===sessionKey)tacticalStatus()});
    }
    writers=writers.filter(w=>w===writer||w.busy||w.saved<w.list.length);
  }
  function onTurnErr(w,err){
    const c=err&&err.code;
    if(c==='revoked'||c==='not_granted'||((c==='invalid_argument'||c==='transform_error')&&!wroteOk)){
      canWrite=false;dropUnsaved();toast(T('Режим просмотра: ходы не сохраняются'),true,5000,true);showHUD();return;
    }
    if(c==='quota_exceeded')toast(T('База общей карты заполнена — новые ходы не сохраняются'),true,6000,true);
    w.fails++;w.wait=Date.now()+Math.min(15000,1500*w.fails)+Math.random()*1500;
    if(w.fails===3)toast(T('Связь с базой плохая — ходы отправятся, когда она вернётся'),true,5000,true);
  }
  // запись не удалась окончательно — неотправленные ходы убираем из модели у себя
  function dropUnsaved(){
    const gone=new Set();
    for(const w of writers)for(let k=w.saved;k<w.list.length;k++)gone.add(w.name+'_'+String(k).padStart(3,'0'));
    for(const w of writers)w.list.length=w.saved;
    if(!gone.size)return;
    for(const id of gone)ledger.delete(id);
    seq=seq.filter(e=>!gone.has(e.id));dirtyHistory=true;applyStream();
  }
  // мгновенная доставка хода другим игрокам; страница в базе всё равно придёт следом
  function emitTurn(name,k,e){
    if(!room||!canEmit||!season)return;
    try{Promise.resolve(room.emit('paint',{v:3,s:season.n,st:season.start,d:name,k,e:packEv(e)})).catch(err=>{const c=err&&err.code;if(c==='not_permitted'||c==='not_granted'||c==='revoked')canEmit=false})}catch{canEmit=false}
  }
  function onRoomTurn(msg){
    const d=msg&&msg.data,u=msg&&msg.by;
    if(!d||d.v!==3||!season||liveLoading||sealed||d.s!==season.n||d.st!==season.start)return;
    if(typeof u!=='string'||!u||typeof d.d!=='string'||!/^a[a-z0-9]{18}$/.test(d.d)||!Number.isInteger(d.k)||d.k<0||d.k>=PAGE_EV)return;
    if(writers.some(w=>w.name===d.d))return;
    const e=unpackEv(d.e,u);if(!e)return;
    addEvent({...e,id:d.d+'_'+String(d.k).padStart(3,'0')});applyStream();
  }
  let goDone = false;
  function funnelTick() {
    if (!LIVE) return;
    // до сезона: запись за страну считается как «выбрал страну»
    if (!season) { track('open'); try { const f = (new URLSearchParams(location.search).get('from') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12); if (f) track('src_' + f); } catch (e) { /* */ } const A = window.PIXWAR_AUTH; if (A && A.member && A.member()) track('login'); try { if (signOpen() && mySign()) track('pick'); } catch (e) { /* */ } return; }
    if (!goDone && !liveLoading) { goDone = true; try { const gs = new URLSearchParams(location.search).get('go'), g = gs === null || gs === '' ? -1 : Number(gs); if (Number.isInteger(g) && g >= 0 && g < own.length) setTimeout(() => gotoCell(g), 600); } catch (e) { /* */ } }
    track('open');
    try { const f = (new URLSearchParams(location.search).get('from') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12); if (f) track('src_' + f); } catch (e) { /* */ }
    const A = window.PIXWAR_AUTH; if (A && A.member && A.member()) track('login');
    if (me) { track('pick'); if (B && bagReady && Object.keys(B.h).some(d => d < today())) track('ret'); }
    if (me && st && st.stats && (st.stats.hits || 0) >= 10) track('paint10');
  }
  function joinLive(c){const sel=$('#inv');submit('join',{c,anon:!!$('#anon')?.checked,by:sel?sel.value||null:(URL_BY&&URL_BY!==myPid&&players.has(URL_BY)?URL_BY:null)})}
  function saveLive(){
    if(!season||!st)return;
    try{localStorage.setItem(LKEY+':'+myPid,JSON.stringify({away:st.away,seen:st.seen,openSeen:st.openSeen}))}catch{}
  }
  function loadLocal(){
    let pref={};try{pref=JSON.parse(localStorage.getItem(LKEY+':'+myPid))||{}}catch{}
    st=newState(null);Object.assign(st,pref);st.season={...season};
  }
  function pushRec(t,e){
    if(recN>=recT.length){const a=new Uint32Array(recN*2),b=new Uint32Array(recN*2);a.set(recT);b.set(recE);recT=a;recE=b}
    recT[recN]=t;recE[recN++]=e;
  }
  function initLive(){
    if(EUM)stage.classList.add('eum');
    LIVE=true;liveLoading=true;showLoad(T('Синхронизация общей карты…'));
    if(EUM){const go=()=>hallReady?onSeasonSnap({exists:true,data:()=>({n:EU_N,start:EU_T0,shopRules:1,profiles:euSeed,own:window.PIXWAR_OWNER_UID||''})}):setTimeout(go,60);go()}else
    seasonUnsub=db.doc('game/pixelV2').onSnapshot(onSeasonSnap,onDbErr);
    setTimeout(async()=>{if(!seasonSeen&&!EUM)try{
      const snap=await db.doc('game/pixelV2').get();if(!seasonSeen)onSeasonSnap(snap)
    }catch{}},3500);
    watchExtra();
    if(room)try{room.onPeers(ch=>countPeers(ch.peers),()=>{})}catch{}
    if(room)try{room.on('paint',onRoomTurn,()=>{canEmit=false})}catch{canEmit=false}
    // каждую запись страницы читают все открытые вкладки, поэтому пишем раз в 5 с: сами ходы другие видят сразу через комнату
    let lastFl=0;setInterval(()=>{const now=Date.now();if(now-lastFl<(room&&canEmit?4800:1500))return;lastFl=now;flushTurns()},1000);
    addEventListener('pagehide',flushTurns);document.addEventListener('visibilitychange',()=>{if(document.hidden)flushTurns()});
    updStart();
    setTimeout(()=>{if(!seasonSeen)onDbErr()},14000);
  }
  function onDbErr(msg){
    netState=T('Нет связи');liveLoading=true;
    const el=$('#load');el.hidden=false;el.innerHTML=T('<div class="retry">Не удалось синхронизировать карту.<br><button class="btn" type="button" id="again">Подключиться снова</button></div>');
    if(typeof msg==='string')el.querySelector('.retry').firstChild.textContent=msg;
    $('#again').onclick=()=>location.reload();
  }
  let seasonSeen=false,sealed=false,finalizing=false,rosterSeen=false,enterAt=0;
  function onSeasonSnap(s){
    if(s.metadata?.fromCache||s.metadata?.hasPendingWrites)return;
    seasonSeen=true;const d=s.exists?s.data():null;
    if(!d){liveLoading=false;noSeason();return}
    if(!Number.isInteger(d.n)||!Number.isSafeInteger(d.start))return onDbErr();
    if(season?.n===d.n&&season.start===d.start)return;
    if(season&&d.n<season.n)return;
    enterSeason(d);
  }
  function enterSeason(d){
    for(const off of subs)try{off()}catch{}
    subs=[];if(lapse)closeLapse();
    const epoch=++sessionKey;
    season={n:d.n,start:d.start,shopRules:d.shopRules===1?1:0,owner:typeof d.own==='string'?d.own:''};closedAt=SEASON;sealed=finalizing=false;mapFor(dir2());buildCityHP();
    try{seasonSeed=JSON.parse(d.profiles||'{}')}catch{seasonSeed={}}
    liveLoading=true;netState=T('Синхронизация');pending=null;localLast=-1;writer=null;writers=[];ckpts=[];dirtyFrom=Infinity;seq=[];ledger.clear();dirtyHistory=true;
    resetUI();me=0;historyItems=[];marks.clear();flashes=[];snaps.length=0;lostRecent=[];lossLog=[];awayChecked=false;
    clearTarget();closeStart();hideHUD();panel=null;renderPanel();$('#over').hidden=true;loadLocal();showLoad(T('Загружаю журнал сезона…'));
    clearTimeout(loadTimer);loadTimer=setTimeout(()=>{if(epoch===sessionKey&&liveLoading)onDbErr()},20000);
    passWatch();preFin=null;booting=false;recWait=[];bootWait=bootLoad(d).catch(()=>{}).then(()=>{bootWait=null});
    const turns=db.collection(sPath()+'/turns');
    const receive=async qs=>{
      if(epoch!==sessionKey||sealed||qs.metadata?.fromCache||qs.metadata?.hasPendingWrites)return;
      // первый пересчёт ждёт донатные звания: от них зависят запас и заряд
      if(liveLoading&&!supReady){supWait.push(()=>receive(qs));return}
      if(liveLoading&&!store.ready()){store.whenReady(()=>receive(qs));return}
      if(liveLoading&&!passReady&&Date.now()>=PASS_T0&&Date.now()-enterAt<8000){setTimeout(()=>receive(qs),100);return}
      // состав, выбранный до старта, должен быть на месте раньше первого пересчёта: без него чужие ходы сыплются
      if(liveLoading&&!rosterSeen&&Date.now()-enterAt<8000){setTimeout(()=>receive(qs),120);return}
      // готовый снимок и итоги закончившегося сезона нужны раньше расчёта, иначе карта посчитается дважды
      if(liveLoading&&!booting&&(bootWait||Date.now()>=season.start+SEASON&&!hall.has('s'+season.n))&&Date.now()-enterAt<9000){setTimeout(()=>receive(qs),100);return}
      if(booting){for(const doc of qs.docs||[])loadTurn(doc);return} // ход пришёл во время первого расчёта: он сам до него дойдёт
      if(liveLoading&&Array.isArray(qs.docs))addTurns(qs.docs);
      else for(const ch of qs.docChanges())if(ch.type!=='removed'&&!ch.doc.metadata?.hasPendingWrites)loadTurn(ch.doc);
      const first=liveLoading;clearTimeout(loadTimer);const n=players.size;
      if(first){
        const f=hall.get('s'+season.n);
        if(f&&finFits(f)){closedAt=f.end-season.start;const en=JSON.parse(f.entries||'{}');seq=seq.filter(e=>e.t<closedAt&&inPages(e.id,en));preFin=f}
        if(!await bootRun(()=>preFin?closedAt-1:timeNow(),epoch)||epoch!==sessionKey)return;
      }
      liveLoading=false;netState=T('В сети');if(!first)applyStream();
      if(first){
        $('#load').hidden=true;computeLabels();snaps.length=0;snap();capTick(true);focusTick(true);renderAll();opnStart();
        setTimeout(()=>afterOpen(()=>{cerCheck();chainCheck()}),2600);setTimeout(()=>{if(epoch===sessionKey&&(!boot||timeNow()-boot.t>6e5))bootKeep(-1)},6000);
        if(!me&&seedPending()){showLoad(T('Ставлю тебя в команду…'));setTimeout(()=>{if(!me&&season){$('#load').hidden=true;hideHUD();openStart()}},6000)}
        else if(!me&&isObs()){obsOn();setTimeout(()=>afterOpen(newsAuto),1300)}
        else if(!me){hideHUD();openStart();setTimeout(()=>afterOpen(newsAuto),1300)}else{
          showHUD();centerOn(me,500);setTimeout(()=>afterOpen(awayLive),700);setTimeout(()=>afterOpen(newsAuto),1300);
          if(outOf(me)?.out||freeSwap())showOutPopup(me);
        }
      }
      if(hall.has('s'+season.n))useFinish(hall.get('s'+season.n));if(first||players.size!==n){refreshNames();if(!$('#start').hidden&&!pv)renderPicks()}
      if(panel==='rank')renderPanel();
    };
    const file=(window.PIXWAR_JOURNAL||{})['s'+d.n];
    if(file)fetch(file).then(r=>r.json()).then(j=>{
      if(epoch!==sessionKey)return;const docs=j.docs.map(([id,u,ev])=>({id,data:()=>({start:d.start,v:3,u,ev})}));
      receive({docs,docChanges:()=>[],metadata:{}});
    }).catch(()=>{if(epoch===sessionKey)onDbErr()});
    else subs.push(turns.onSnapshot(receive,()=>{if(epoch===sessionKey)onDbErr()}));
    if(!file)setTimeout(async()=>{if(epoch===sessionKey&&liveLoading)try{
      const snapshot=await turns.get();if(liveLoading&&epoch===sessionKey)receive(snapshot)
    }catch{}},4500);
    subs.push(db.collection(sPath()+'/marks').onSnapshot(q=>{if(epoch===sessionKey)onMarksSnap(q)},()=>{}));
    rosterDoc=null;rosterBusy=false;rosterSeen=false;enterAt=Date.now();
    if(EUM)subs.push(db.doc('game/euV1').onSnapshot(r=>{
      if(epoch!==sessionKey||r.metadata?.fromCache||r.metadata?.hasPendingWrites)return;const l=r.exists&&r.data().l||{};
      rosterSeen=true;applyRoster({n:EU_N,pl:Object.keys(l).filter(c=>Array.isArray(l[c])&&typeof l[c][0]==='string').map(c=>[safeId(l[c][0]),l[c][0],c,0]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)});
    },()=>{}));else
    subs.push(db.doc('rosterV2/s'+d.n).onSnapshot(r=>{
      if(epoch!==sessionKey||r.metadata?.fromCache||r.metadata?.hasPendingWrites)return;
      rosterSeen=true;if(r.exists)applyRoster(r.data());else setTimeout(ensureRoster,300+Math.random()*1500);
    },()=>{}));
  }
  function profiles(end,early){
    const object=JSON.parse(JSON.stringify(seasonSeed));
    for(const [pid,p] of players){
      const activity=Object.keys(p.activity).map(Number).sort((a,b)=>p.activity[b]-p.activity[a]||a-b);
      const t=activity[0]||p.first,ct=finalTop.indexOf(t),i=finalOrder.indexOf(pid);
      const bonus=isBoss(p.u)||EUM?0:(p.stats.points>0?([150,100,50][ct]||0):0)+(i>=0&&i<3&&p.stats.points>0?100:0);
      const xp={...p.xpDays},k=dayUTC(end);
      if(bonus&&!early)xp[k]=(xp[k]||0)+bonus;
      object[pid]={xp,days:p.streak.days,day:p.streak.last,login:p.lastLogin,gd:p.xpDay,g:p.xpG,bombDay:p.bombDay,supDay:p.supBombDay};
    }
    for(const [pid,p] of Object.entries(object)){
      for(const d in p.xp)if(d<dayUTC(end-29*KDAY))delete p.xp[d];
      if(!Object.keys(p.xp).length)delete object[pid];
    }
    return JSON.stringify(object);
  }
  let finalTop=[],finalOrder=[];
  const SES_GAP=600000;
  // лучшие игроки страны за сезон: по очкам, набранным за неё, затем по взятым за неё клеткам
  function topFor(c,n=3){
    return [...players.values()].filter(p=>!isBoss(p.u)&&((p.activity[c]||0)>0||(p.byCountry[c]||0)>0))
      .sort((x,y)=>(y.activity[c]||0)-(x.activity[c]||0)||(y.byCountry[c]||0)-(x.byCountry[c]||0)||(x.u<y.u?-1:1))
      .slice(0,n).map(p=>[p.u,p.activity[c]||0,p.byCountry[c]||0]);
  }
  // «Достойны упоминания»: донат, самый долгий сеанс, больше всех закрашенных клеток, решающие удары по городам
  function mentions(end){
    const best=f=>{let b=null,bv=0;for(const p of players.values()){if(isBoss(p.u))continue;const v=f(p);if(v>bv){bv=v;b=p}}return b?[b.u,b.c,bv]:null};
    let don=null;
    for(const s of sups.values()){
      if(isBoss(s.u)||!(s.tier>=1&&s.tier<=3)||s.since>end||s.until<season.start)continue;
      if(!don||s.tier>don[2]||(s.tier===don[2]&&s.since<don[3]))don=[s.u,([...players.values()].find(p=>p.u===s.u)||{}).c||'',s.tier,s.since];
    }
    return {don:don?don.slice(0,3):null,ses:best(p=>p.ses?p.ses[2]:0),cells:best(p=>p.stats.painted||0),city:best(p=>p.stats.city||0)};
  }
  // запись попадает в итог, если она есть на странице журнала; состав, выбранный до старта, хранится отдельно и входит всегда
  const inPages=(id,entries)=>id[0]==='!'||Number(id.slice(-3))<(entries[id.slice(0,-4)]||0);
  async function writeHall(early){
    if(!canWrite||!season||liveLoading||unsaved()||!rosterSeen)return null;
    const id='s'+season.n,ref=db.doc('hallV2/'+id),epoch=sessionKey;
    const lease=await ref.acquire({holder:hostKey,ttlMs:12000});
    if(!lease?.acquired)return null;
    const saved=await ref.get();if(saved.exists&&saved.data()?.n===season.n)return saved.data();
    const cutoff=early?Math.max(1,Math.min(SEASON,Date.now()-season.start)):SEASON;
    const docs=await db.collection(sPath()+'/turns').get();
    if(epoch!==sessionKey||docs.metadata?.fromCache)return null;
    const entries={};
    for(const doc of docs.docs){
      loadTurn(doc);entries[doc.id]=turnCount(doc.data());
    }
    const allow=ev=>ev.t<cutoff&&inPages(ev.id,entries);
    const prior=closedAt;
    try{
    seq=seq.filter(allow);closedAt=cutoff;dirtyHistory=true;applyStream(cutoff-1);
    const data=hallData(cutoff,early,entries);
    await ref.set(data);return data;
    }catch(error){
      if(epoch===sessionKey&&!sealed){closedAt=prior;seq=[...ledger.values()].sort(turnOrder);dirtyHistory=true;applyStream()}
      throw error;
    }
  }
  // итоги по текущему состоянию модели (она уже стоит на конце сезона)
  function hallData(cutoff,early,entries){
    const rk=ranking(),a=awardData(),end=season.start+cutoff;
    finalTop=rk.slice(0,3);finalOrder=[...players.keys()].sort((x,y)=>isBoss(players.get(x).u)-isBoss(players.get(y).u)||players.get(y).stats.points-players.get(x).stats.points||(x<y?-1:1));
    const pl=finalOrder.filter(pid=>(players.get(pid).stats.hits||0)>0).map(pid=>{const p=players.get(pid);return [p.u,p.c,p.stats.points,p.stats.captured,p.stats.retaken,p.invites,p.stats.painted||0,p.stats.city||0]});
    const cr={};for(const r of pl){const c=C.findIndex(x=>x&&x.id===r[1]);if(c>0)cr[r[1]]=rk.indexOf(c)+1}
    const aw={imp:[C[a.imp[0]].id,a.imp[1],topFor(a.imp[0])],exp:[a.exp[1]>0?C[a.exp[0]].id:'',a.exp[1],a.exp[1]>0?topFor(a.exp[0]):[]],pro:[a.pro[1]>0?C[a.pro[0]].id:'',a.pro[1],a.pro[1]>0?topFor(a.pro[0]):[]]};
    const data={n:season.n,start:season.start,end,early:!!early,win:C[rk[0]].id,cells:cellsOf[rk[0]].length,top:rk.slice(0,5).map(c=>[C[c].id,cellsOf[c].length]),pl,aw,hm:mentions(end),cr,profiles:profiles(end,early),entries:JSON.stringify(entries)};
    data.hidden=[...players.values()].filter(p=>p.anon).map(p=>p.u);
    if(EUM)data.eu=euTop().slice(0,45);
    return data;
  }
  // итоги подходят к загруженному журналу: ни одной страницы не потерялось
  function finFits(d){if(!d||d.n!==season.n||d.start!==season.start)return false;const E=JSON.parse(d.entries||'{}');return !Object.entries(E).some(([k,n])=>!ledger.has(k+'_'+String(n-1).padStart(3,'0')))}
  function useFinish(d){
    if(!season||liveLoading||sealed||!finFits(d))return;
    const entries=JSON.parse(d.entries||'{}');
    sealed=true;closedAt=d.end-season.start;
    // первый расчёт уже дошёл до конца сезона — второй раз не считаем
    if(preFin!==d||dirtyHistory||dirtyFrom<Infinity){seq=seq.filter(e=>e.t<closedAt&&inPages(e.id,entries));dirtyHistory=true;applyStream(closedAt-1)}
    if(lapse)closeLapse();overFor=season.n;
    if(Date.now()>=nextAt(d.n,d.end)){setTimeout(()=>{if(!cerCheck(d))chainCheck()},300);return}
    // игроку сначала приглашение на церемонию; обоз с отметкой «уже смотрел» может загрузиться чуть позже
    // пока открыто окно входа, итоги ждут: иначе одно и то же написано в двух окнах сразу
    const ep=sessionKey,show=n=>{
      if(ep!==sessionKey||!sealed)return;
      if(document.querySelector('#namebox'))return setTimeout(()=>show(0),400);
      if(uid&&playedIn(d)&&!(B&&bagReady)&&n<40)return setTimeout(()=>show(n+1),200);
      if(!cerCheck(d))overAuto();
    };
    setTimeout(()=>show(0),uid&&playedIn(d)?300:1500);
  }
  async function tryFinish(){
    if(!season||sealed||finalizing||liveLoading)return;
    const cached=hall.get('s'+season.n);
    if(cached){useFinish(cached);return}
    if(!canWrite||unsaved()||Date.now()<season.start+SEASON+3000)return;
    finalizing=true;
    try{const data=await writeHall(false);if(data)useFinish(data)}catch{toast(T('Итоги ещё не сохранены. Повторим автоматически.'),true)}
    finally{finalizing=false}
  }
  // Переход со старой версии: первый сезон V2 продолжает нумерацию, зал славы и статусы копируются,
  // опыт за 30 дней становится стартовым профилем игроков. Итог последнего старого сезона посчитан по его журналу (MIG_LAST).
  // итог последнего сезона старой версии (сезон 3), посчитан tools/mig_last.py по журналу 17.12.2026
  const MIG_LAST = {"n":3,"start":1797018573278,"end":1797472686678,"early":false,"win":"RUS","cells":53344,"top":[["RUS",53344],["CAN",31435],["USA",16952],["CHN",10897],["AUS",8958]],"pl":[["u_5VxnPmeHHOxdUIodkLXsyA","RUS",5169,1387,1682,0],["u_ivgX0YpkZMu0iOb6LXsKNQ","UKR",4430,2936,1178,0],["u_raa38rt88yPypcF1hgJMlA","UKR",4018,1962,929,0],["u_tSTC8xNbC9KQvhzzfcSf0g","POL",12,12,0,0]],"aw":{"imp":["RUS",53344,[["u_5VxnPmeHHOxdUIodkLXsyA",5169,3066]]],"exp":["UKR",1387,[["u_ivgX0YpkZMu0iOb6LXsKNQ",4430,6660],["u_raa38rt88yPypcF1hgJMlA",4018,2875]]],"pro":["KOR",401.0,[]]},"hm":{"don":null,"ses":["u_5VxnPmeHHOxdUIodkLXsyA","RUS",3688260],"cells":["u_ivgX0YpkZMu0iOb6LXsKNQ","UKR",4114],"city":["u_ivgX0YpkZMu0iOb6LXsKNQ","UKR",48]}};
  async function migrateV1(){
    const out={n:1,prof:{}};
    let old=null;try{const s0=await db.doc('game/season').get();old=s0.exists?s0.data():null}catch(e){old=null}
    if(!old||!(Number(old.n)>=1))return out;
    const oldN=Math.floor(Number(old.n));out.n=oldN+1;
    const copy=async(path,body)=>{const ref=db.doc(path);const ex=await ref.get();if(!ex.exists)await ref.set(body)};
    try{const qs=await db.collection('hall').get();for(const d of qs.docs){const h=d.data();if(h&&Number(h.n)>=1)await copy('hallV2/'+d.id,{...h,aw:h.aw||null,hidden:[],entries:'{}',profiles:'{}',v1:true})}}catch(e){toast(T('Зал славы перенёсся не весь'),true)}
    if(MIG_LAST&&MIG_LAST.n===oldN)try{await copy('hallV2/s'+oldN,{...MIG_LAST,hidden:[],entries:'{}',profiles:'{}',v1:true})}catch(e){toast(T('Итоги сезона ')+oldN+T(' не записались'),true)}
    try{const qs=await db.collection('supporters').get();for(const d of qs.docs){const x=d.data();if(x&&typeof x.u==='string'&&x.tier>=1&&x.tier<=3)await copy('supportersV2/'+d.id,{u:x.u,tier:x.tier,since:Number(x.since)||0,until:Number(x.until)||0})}}catch(e){toast(T('Статусы перенеслись не все'),true)}
    const from=dayUTC(Date.now()-29*KDAY),add=(u,n)=>{if(!n)return;const pid=safeId(u),p=out.prof[pid]||(out.prof[pid]={xp:{},days:0,day:'',login:'',gd:'',g:0,bombDay:'',supDay:''});const k=dayUTC(Date.now());p.xp[k]=(p.xp[k]||0)+n};
    try{const qs=await db.collection('xp').get();for(const d of qs.docs){const x=d.data();if(!x||typeof x.u!=='string'||!x.d||typeof x.d!=='object')continue;
      const xp={};for(const k in x.d)if(/^\d{4}-\d\d-\d\d$/.test(k)&&k>=from)xp[k]=Math.max(0,Math.min(5000,Number(x.d[k])||0));
      if(Object.keys(xp).length)out.prof[safeId(x.u)]={xp,days:0,day:'',login:'',gd:'',g:0,bombDay:'',supDay:''}}}catch(e){toast(T('Опыт перенёсся не весь'),true)}
    // призовой опыт за последний старый сезон: страна в тройке — 150/100/50, личная тройка — ещё 100
    if(MIG_LAST&&MIG_LAST.n===oldN&&Array.isArray(MIG_LAST.pl)){
      const top=(MIG_LAST.top||[]).map(r=>r[0]);
      MIG_LAST.pl.forEach((r,k)=>{if(!Array.isArray(r)||!(r[2]>0))return;add(r[0],([150,100,50][top.indexOf(r[1])]||0)+(k<3?100:0))});
    }
    return out;
  }
  async function startNextSeason(force){
    if(EUM){toast(T('Идёт турнир. Третий сезон начнётся сам 8 января'),true,5000);return} // иначе в базу записался бы сезон 102
    if(!canWrite||!amOwner||unsaved()||liveLoading||finalizing)return;
    const ref=db.doc('game/pixelV2'),n=season?.n||0;
    finalizing=true;
    try{
      const lock=await ref.acquire({holder:hostKey,ttlMs:15000});
      if(!lock?.acquired)return toast(T('Сезон уже запускается'),true);
      const q=await ref.get();
      if((q.exists?q.data().n:0)!==n)return;
      let saved=null,mig=null;
      if(!n){toast(T('Переношу зал славы, статусы и опыт…'),false,6000);mig=await migrateV1()}
      if(n){
        if(!force&&seasonActive())return;
        saved=await writeHall(!!force&&seasonActive());
        { const fixed=hall.get('s'+n); if(saved&&saved.n===n&&fixed&&fixed.fx&&fixed.profiles)saved=Object.assign({},saved,{profiles:fixed.profiles}); } // опыт и звания — из пересчитанных итогов
        if(!saved||saved.n!==n)return toast(T('Ждём подтверждения архива. Повтори через несколько секунд.'),true);
        useFinish(saved);
      }
      await ref.set({n:mig?mig.n:n+1,start:Date.now(),shopRules:1,profiles:mig?JSON.stringify(mig.prof):saved?.profiles||'{}',own:uid||''});
    }catch{toast(T('Не удалось подтвердить переход. Сезон не перезапущен.'),true)}
    finally{finalizing=false}
  }
  function statOf(pid,p){
    const s=p.stats||{};return {p:s.points||0,cap:s.captured||0,ret:s.retaken||0};
  }
  function onWriteErr(w,e){if(['revoked','not_granted'].includes(e?.code))canWrite=false}


  let lookMode=false,targetCell=null,camStack=[],compareId=0,saveFailed=false,frontPos=0;
  let maskPref=false;
  const gapX=(x,y)=>x-y-Math.round((x-y)/(COLS*S))*COLS*S;
  function publicName(u,fallback){
    if(players.get(safeId(u))?.anon||[...hall.values()].some(h=>h.hidden?.includes(u)))return T('Скрытый игрок');
    return names.get(u)||fallback||T('Игрок');
  }
  function buildChapters(){
    const L=lapse,sel=$('#chapters'),a=L.base.slice(),counts=new Int32Array(N+1);
    for(const c of a)if(land(c))counts[c]++;
    sel.replaceChildren(new Option(T('К событию…'),''));
    let day=0;
    for(let n=0;n<L.end;n++){
      const e=L.snap[n],i=e>>>8,c=e&255,old=a[i];
      if(old===c)continue;
      counts[old]--;counts[c]++;a[i]=c;
      let label='';
      if(!counts[old])label=T('Выбыла · ')+C[old].n;
      else if(counts[c]===1)label=T('Возвращение · ')+C[c].n;
      else if(capCoreSet.has(i))label=capZone.get(i).n+' → '+C[c].n;
      const d=L.times?1+Math.floor(L.times[n]/KDAY):0;
      if(d!==day){day=d;sel.add(new Option(T('День ')+day,''+(n+1)))}
      if(label&&sel.length<160){const opt=new Option('#'+(n+1)+' · '+label,''+(n+1));opt.dataset.cell=i;sel.add(opt)}
    }
    sel.hidden=sel.length<2;
  }
  $('#chapters').onchange=e=>{
    if(!lapse||!e.target.value)return;
    const opt=e.target.selectedOptions[0];lapse.play=false;lapse.hold=lapse.part=0;
    $('#ltitle').hidden=true;lapseTo(+opt.value);lapseUI();req();
    if(opt.dataset.cell!==undefined){const [x,y]=xyOf(+opt.dataset.cell),w=CW*S/14;flyTo(x+S/2-w/2,y+S/2-w*CH/CW*.42,w,340)}
    e.target.selectedIndex=0;
  };
  let layers={names:true,caps:true,dots:true,ports:true,borders:true,damage:true,threat:false};
  const layerText={names:T('Названия и города'),caps:T('Зоны столиц'),dots:T('Доступные ходы'),ports:T('Морские пути'),borders:T('Стартовая граница'),damage:T('Повреждения клеток'),threat:T('Участки крупных потерь')};
  const holderAt=(p,a)=>a[p.core]!==p.ci&&p.zone.filter(i=>a[i]===a[p.core]).length*2>p.zone.length?a[p.core]:0;
  try{const x=JSON.parse(localStorage.getItem('pw-options'));if(x){lookMode=x.inputMode==='inspect'&&!PHN();for(const k in layers)layers[k]=x.layers?.[k]??layers[k]}}catch{}
  function options(){try{localStorage.setItem('pw-options',JSON.stringify({inputMode:lookMode?'inspect':'quick',layers}))}catch{}}
  function resetUI(){
    clearTarget();historyItems=[];camStack=[];frontPos=compareId=0;changed.clear();capitSince.clear();capitDone.clear();capTaker.clear();
    capFall.fill(0);for(const p of caps){p.by=p.foe=p.mine=p.hitT=p.atkT=0;p.hit=p.near=p.disputed=false}
    hover=-1;hot=[];lossLog=[];lostRecent=[];flashes=[];lastNotice=0;myCaps=0;outK=0;seaFor=-1;origFor=-1;
    markArmed='';$('#away').hidden=true;$('#over').hidden=true;$('#feed').textContent='';$('#q').value='';$('#legend').open=false;
    $('#tip').hidden=$('#toast').hidden=$('#stamp').hidden=true;$('#bd-boost').hidden=true;rankTab='c';swapMode=false;invSel='';
  }
  function armButton(b,msg){
    if(+b.dataset.until>Date.now())return true;
    const old=b.innerHTML;b.dataset.until=Date.now()+6000;b.textContent=msg;b.classList.add('armed');
    setTimeout(()=>{if(b.isConnected&&+b.dataset.until<=Date.now()){b.innerHTML=old;b.classList.remove('armed')}},6050);
    return false;
  }
  // ---------- координаты клеток: X:Y от левого верхнего угла карты, как в NotPixel ----------
  // На компьютере в строке — клетка под курсором, на телефоне — клетка в перекрестье по центру экрана.
  const xyOfCell = i => (i % COLS) + ':' + Math.floor(i / COLS);
  function parseXY(s) { const m = String(s).trim().match(/^(\d{1,4})\s*[:;,.\s]\s*(\d{1,4})$/); if (!m) return -1; const x = +m[1], y = +m[2]; return x < COLS && y < ROWS ? y * COLS + x : -1; }
  const SVG_COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
  let ping = null, xyHold = null, xyCell = -1, xyMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  function xyTick() {
    const box = $('#coord'); if (!box || !W) return; if (PHN()) { box.hidden = true; stage.classList.remove('xyon'); return; }
    const on = !lapse && $('#start').hidden && !!me && S * k() >= 2.5;
    box.hidden = !on; stage.classList.toggle('xyon', on && !xyMouse);
    if (!on || box.classList.contains('edit')) return;
    if (xyHold && performance.now() > xyHold.t) xyHold = null;
    const i = xyHold ? xyHold.i : xyMouse && hover >= 0 ? hover : cellAt(CW / 2, CH / 2);
    if (i === xyCell) return;
    xyCell = i; $('#xyv').textContent = i >= 0 ? xyOfCell(i) : '—';
  }
  function copyXY(xy) {
    const done = () => toast(T('Скопировано: ') + xy);
    try { navigator.clipboard.writeText(xy).then(done, () => toast(T('Координаты: ') + xy, false, 5000)); } catch (e) { toast(T('Координаты: ') + xy, false, 5000); }
  }
  function goXY(s) {
    const j = parseXY(s);
    if (j < 0) { toast(T('Не понял координаты. Пример: ') + Math.floor(COLS / 2) + ':' + Math.floor(ROWS / 3) + T(' — до ') + (COLS - 1) + ':' + (ROWS - 1), true, 4000); return false; }
    clearTarget(); gotoCell(j); ping = { i: j, t: performance.now() }; xyHold = { i: j, t: performance.now() + 4000 }; hover = -1; req(); setTimeout(req, 4100); return true;
  }
  function xyEdit(on) {
    const box = $('#coord'); box.classList.toggle('edit', on);
    $('#xyform').hidden = !on; $('#xyshow').hidden = on;
    if (on) { const inp = $('#xyin'); inp.value = ''; setTimeout(() => inp.focus(), 30); } else xyCell = -1;
    req();
  }
  $('#xyv').addEventListener('click', () => { if (xyCell >= 0) copyXY(xyOfCell(xyCell)); });
  $('#xycopy').addEventListener('click', () => { if (xyCell >= 0) copyXY(xyOfCell(xyCell)); });
  $('#xygo').addEventListener('click', () => xyEdit(true));
  $('#xyx').addEventListener('click', () => xyEdit(false));
  $('#xyform').addEventListener('submit', e => { e.preventDefault(); if (goXY($('#xyin').value)) xyEdit(false); });
  $('#xyin').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); xyEdit(false); } });
  document.addEventListener('click', e => { const b = e.target.closest('.xycp'); if (b) copyXY(b.dataset.xy); });
  // ---------- «Что нового»: записи появляются в news.js только при выкладке на основную страницу ----------
  // Новичку окно не показываем (ему всё новое), тем, кто уже играл, — один раз на каждую новую запись.
  const NEWS = (Array.isArray(window.PIXWAR_NEWS) ? window.PIXWAR_NEWS : []).filter(n => n && n.id && (n.ru || n.en));
  const NEWS_KEY = 'pixwar-news';
  const newsSeen = () => { try { return localStorage.getItem(NEWS_KEY) || ''; } catch (e) { return ''; } };
  const newsMark = () => { try { if (NEWS.length) localStorage.setItem(NEWS_KEY, NEWS[0].id); } catch (e) { /* */ } };
  // ---------- «Бунт белых пятен»: объявление каждому игроку, один раз ----------
  const LORE_KEY = 'pixwar-lore-1', loreSeen = () => { try { return localStorage.getItem(LORE_KEY) === '1'; } catch (e) { return true; } };
  let loreOpen = false, loreT0 = 0;
  const LORE_PIC = () => '<svg class="lrp" viewBox="0 0 400 190" role="img" aria-label="' + esc(T('Карта с белыми пятнами, которые кто-то обводит красным карандашом')) + '"><defs><pattern id="lrg" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#34687C" stroke-opacity=".16"/></pattern></defs><rect width="400" height="190" fill="#CFE0E4"/>' +
    '<path d="M0 34h32v-16h48V2h96v16h32v16h48V18h64V2h80v60h-32v32h-32v16h-48v32h-32v16h-32v-16h-32v-16h-48v32h-32v16H96v-16H64v-32H32v-16H0z" fill="#E3CFA4"/><path d="M176 18h32v16h48V18h64V2h80v60h-32v32h-32v16h-48v32h-32v16h-32v-16h-16V94h-32z" fill="#C9A7B4"/><path d="M0 34h32v-16h48V2h32v64H80v32H32v-4H0z" fill="#B9CFA0"/>' +
    '<g fill="#fff" stroke="#1D2224" stroke-width="1.5" stroke-dasharray="4 4"><path d="M96 66h48v16h16v32h-32v16H96z"/><path d="M224 34h48v16h16v32h-48V66h-16z"/><path d="M304 34h32v32h-16v16h-16z"/><path d="M32 50h32v32H32z"/></g><rect width="400" height="190" fill="url(#lrg)"/>' +
    '<path class="lrl" d="M95 64l50 1 1 17 15 1-1 32-32 0-1 17-32-1z" pathLength="100" fill="none" stroke="#C2331C" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path class="lrl b" d="M223 33l50 0 0 17 16 1 0 32-50 0-1-17-15 0z" pathLength="100" fill="none" stroke="#C2331C" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<g transform="translate(150 118) rotate(38)"><path d="M0 0l16-6h92v12H16z" fill="#C2331C"/><path d="M0 0l16-6v12z" fill="#F0DDB8"/><path d="M0 0l6-2.200v4.400z" fill="#C2331C"/><path d="M16 0h92" stroke="#fff" stroke-opacity=".4" stroke-width="3"/><path d="M96-6h12v12H96z" fill="#1D2224"/></g>' +
    '<g transform="translate(292 146) rotate(-7)" fill="none" stroke="#5B3FA0" stroke-width="2.500"><rect x="-88" y="-24" width="176" height="48" fill="#F8F4E6" fill-opacity=".85"/><rect x="-83" y="-19" width="166" height="38" stroke-width="1.200"/><text x="0" y="-1" text-anchor="middle" font-size="17" letter-spacing="1.500" fill="#5B3FA0" stroke="none" font-family="var(--disp)">' + esc(T('УКАЗ № 149')) + '</text><text x="0" y="14" text-anchor="middle" font-size="11" fill="#5B3FA0" stroke="none" font-family="var(--ui)">' + esc(T('стереть с карты')) + '</text></g></svg>';
  // чем кончилось: имена вернули, флаги едут в Европу. Показываем каждому один раз
  const LORE2_KEY = 'pixwar-lore-2', lore2Seen = () => { try { return localStorage.getItem(LORE2_KEY) === '1'; } catch (e) { return true; } }, lore2Due = () => rebOver() && Date.now() < EU_T0 && !lore2Seen();
  const LORE2_PIC = () => { const nm = id => esc((C.find(x => x && x.id === id) || { n: '' }).n.toUpperCase()), tx = (id, x, y, f, w) => '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-size="' + f + '" textLength="' + w + '" lengthAdjust="spacingAndGlyphs" fill="#1D2224" font-family="var(--disp)">' + nm(id) + '</text>';
    return '<svg class="lrp" viewBox="0 0 400 190" role="img" aria-label="' + esc(T('Та же карта: белых пятен больше нет, на их месте имена стран')) + '"><defs><pattern id="lrg2" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#34687C" stroke-opacity=".16"/></pattern></defs><rect width="400" height="190" fill="#CFE0E4"/>' +
      '<path d="M0 34h32v-16h48V2h96v16h32v16h48V18h64V2h80v60h-32v32h-32v16h-48v32h-32v16h-32v-16h-32v-16h-48v32h-32v16H96v-16H64v-32H32v-16H0z" fill="#E3CFA4"/><path d="M176 18h32v16h48V18h64V2h80v60h-32v32h-32v16h-48v32h-32v16h-32v-16h-16V94h-32z" fill="#C9A7B4"/><path d="M0 34h32v-16h48V2h32v64H80v32H32v-4H0z" fill="#B9CFA0"/>' +
      '<g stroke="#1D2224" stroke-width="2"><path d="M96 66h48v16h16v32h-32v16H96z" fill="#F0B95A"/><path d="M224 34h48v16h16v32h-48V66h-16z" fill="#8FC3A0"/><path d="M304 34h32v32h-16v16h-16z" fill="#E79A8B"/><path d="M32 50h32v32H32z" fill="#A8A3D6"/></g><rect width="400" height="190" fill="url(#lrg2)"/>' +
      tx('NPL', 127, 100, 15, 48) + tx('MLI', 254, 62, 14, 40) + tx('TCD', 319, 54, 11, 24) + tx('LAO', 48, 70, 10, 26) +
      '<path class="lrl" d="M103 106l48-1" pathLength="100" fill="none" stroke="#C2331C" stroke-width="3" stroke-linecap="round"/><path class="lrl b" d="M234 68l41-1" pathLength="100" fill="none" stroke="#C2331C" stroke-width="3" stroke-linecap="round"/>' +
      '<g transform="rotate(-3 110 162)"><rect x="18" y="145" width="164" height="32" fill="#F8F4E6" stroke="#1D2224" stroke-width="1.200"/><text x="100" y="166" text-anchor="middle" font-size="15" fill="#C2331C" font-family="var(--disp)">' + esc(T('Мы ещё здесь')) + '</text></g>' +
      '<g transform="translate(292 146) rotate(-7)" fill="none" stroke="#1F6B4A" stroke-width="2.500"><rect x="-88" y="-24" width="176" height="48" fill="#F8F4E6" fill-opacity=".9"/><rect x="-83" y="-19" width="166" height="38" stroke-width="1.200"/><text x="0" y="-1" text-anchor="middle" font-size="17" letter-spacing="1.500" fill="#1F6B4A" stroke="none" font-family="var(--disp)">' + esc(T('УКАЗ № 150')) + '</text><text x="0" y="14" text-anchor="middle" font-size="11" fill="#1F6B4A" stroke="none" font-family="var(--ui)">' + esc(T('вернуть имена')) + '</text></g></svg>'; };
  function lore2Show(auto) {
    const ov = $('#news'); if (!ov) return;
    ov.innerHTML = '<div class="nwcard lore" role="dialog" aria-modal="true" aria-labelledby="nwh"><p class="nwk">' + esc(T('Срочное сообщение')) + '</p><h2 id="nwh">' + esc(T('Имена вернули')) + '</h2>' + LORE2_PIC() +
      '<p>' + esc(T('Указ № 149 стёр имена павших стран, и они восстали. За 14 часов на карту вернулась 41 страна.')) + '</p>' +
      '<p>' + esc(T('Победители искали картографа, который вписал имена обратно. Нашли пустую типографию, карту со всеми 171 странами и записку: «Сотрёте снова, я снова напечатаю».')) + '</p>' +
      '<p>' + esc(T('Карту не сожгли. Утром 30 декабря подписали Указ № 150: имён больше не стирать. Повстанцы добились своего и сложили оружие.')) + '</p>' +
      '<p>' + esc(T('Но флаги с крыш не сняли. Сорок пять из них уже везут в Европу.')) + '</p>' +
      '<div class="lrb"><b>' + esc(T('Восстания окончены')) + '</b><ul><li>' + esc(T('Павшие страны больше не возвращаются сами каждые 2 часа.')) + '</li><li>' + esc(T('Если твоя страна пала, можно высадиться дома: раз в 10 минут на всю страну.')) + '</li><li>' + esc(T('3 января начнётся «Битва за Европу».')) + '</li><li>' + esc(T('8 января, в третьем сезоне, на карту вернутся все страны.')) + '</li></ul></div>' +
      '<button type="button" class="btn gold" data-x="newsok">' + esc(T('К карте')) + '</button></div>';
    ov.hidden = false; loreOpen = !!auto; try { localStorage.setItem(LORE2_KEY, '1'); } catch (e) { /* */ } if (auto) jingle('city-won');
    setTimeout(() => { const b = ov.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, 50);
  }
  function loreShow(auto) {
    const ov = $('#news'); if (!ov) return; const nx = REB_T0 > Date.now() ? REB_T0 : 0, hm = nx ? new Date(nx).toLocaleTimeString(LANG === 'en' ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
    ov.innerHTML = '<div class="nwcard lore" role="dialog" aria-modal="true" aria-labelledby="nwh"><p class="nwk">' + esc(T('Срочное сообщение')) + '</p><h2 id="nwh">' + esc(T('Бунт белых пятен')) + '</h2>' + LORE_PIC() +
      '<p>' + esc(T('К утру 29 декабря на карте осталось 22 страны из 171. Победители подписали Указ № 149: имена павших стран стереть, а их землю печатать белым, чтобы о них забыли.')) + '</p>' +
      '<p>' + esc(T('Но ночью в типографии один картограф вписал все 149 имён обратно и добавил внизу строку: «Мы ещё здесь».')) + '</p>' +
      '<p>' + esc(T('К рассвету эти карты разошлись по миру. Люди нашли на них свои дома. В городах, которых «больше нет», ударили колокола, и над крышами поднялись старые флаги.')) + '</p>' +
      '<div class="lrb"><b>' + esc(T('Начинаются восстания и мятежи')) + '</b><ul><li>' + esc(T('Каждые 2 часа несколько павших стран возвращаются с третью своей земли.')) + (hm ? ' ' + esc(T('Первое восстание в ')) + hm + '.' : '') + '</li><li>' + esc(T('За 10 минут игра покажет, кто готовится подняться.')) + '</li><li>' + esc(T('Первые 30 минут родные клетки повстанцев держат на удар больше.')) + '</li><li>' + esc(T('За вернувшуюся страну можно сразу играть.')) + '</li></ul></div>' +
      '<button type="button" class="btn gold" data-x="newsok">' + esc(T('К карте')) + '</button></div>';
    ov.hidden = false; loreOpen = !!auto; try { localStorage.setItem(LORE_KEY, '1'); } catch (e) { /* */ } if (auto) jingle('war-1');
    setTimeout(() => { const b = ov.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, 50);
  }
  // тем, кто уже выбрал страну; ждём, пока на экране не будет других окон
  function loreTick() {
    if (!lore2Due() || !me || !WAS_HERE || !rebCan() || !seasonActive() || document.hidden) { loreT0 = 0; return; }
    const free = $('#news').hidden && $('#start').hidden && $('#away').hidden && $('#onb').hidden && !crBusy() && !CR && !panel && !document.querySelector('#giftbox,#sendbox') && !(typeof OPN !== 'undefined' && OPN);
    if (!free) { loreT0 = 0; return; } if (!loreT0) loreT0 = Date.now(); if (Date.now() - loreT0 > 1500) lore2Show(true);
  }
  function newsAuto() {
    if (!NEWS.length || lapse || CR) return;
    // сначала история о восстаниях, потом остальные новости
    if (me && WAS_HERE && lore2Due() && rebCan() && seasonActive()) { lore2Show(true); return; }
    const seen = newsSeen(), at = NEWS.findIndex(n => n.id === seen), fresh = (at < 0 ? NEWS.slice(0, 3) : NEWS.slice(0, at)).filter(n => !n.lore || !me);
    if (!fresh.length) { if (at !== 0) newsMark(); return; }
    if (!seen && !WAS_HERE) { newsMark(); return; }
    showNews(fresh);
  }
  // ---------- «Битва за Европу»: объявление каждому игроку один раз, бронь страны до начала; потом открывается из «Ещё» ----------
  const EU_KEY = 'pixwar-eu-1';
  const EU_IDS = 'ALB AUT BEL BGR BIH BLR CHE CYN CYP CZE DEU DNK ESP EST FIN FRA GBR GRC HRV HUN IRL ISL ITA LTU LUX LVA MDA MKD MNE NLD NOR POL PRT ROU SRB SVK SVN SWE UKR UNK RUS TUR GEO ARM AZE'.split(' ');
  const euSeen = () => { try { return localStorage.getItem(EU_KEY) === '1'; } catch (e) { return true; } }, euOn = () => LIVE && Date.now() < EU_T1 && !EUM, euOpen = () => LIVE && Date.now() < EU_T0;
  let euT = 0, euLd = false, euL = {}, euUnsub = null, euV = '', euSel = '', euBusy = false, euErr = '';
  // места: {ISO3: [игрок, время]}; пишет только сервер, поэтому двое одну страну занять не могут
  function euWatch() { if (euUnsub || !db || !euOn()) return; try { euUnsub = db.doc('game/euV1').onSnapshot(d => { const x = d.exists && d.data(); euLd = true; euL = x && x.l && typeof x.l === 'object' ? x.l : {}; if (euV) euDraw(); if (euWS) refreshNames(); euWinTick(); }, () => {}); } catch (e) { /* */ } }
  const euMine = () => uid ? EU_IDS.find(c => euL[c] && euL[c][0] === uid) || '' : '', euName = c => { const k = cidOf(c); return k > 0 ? C[k].n : c; }, euFlag = (c, h) => { const k = cidOf(c); return k > 0 ? flagImg(k, h, 1) : ''; };
  const euLeft = ms => { const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5); return d ? d + T(' д ') + h + T(' ч') : leftTxt(ms); };
  function euShow(auto) {
    if (auto && euOpen()) return; // во время турнира и после него заставки нет: сразу итоги
    if (!EUM && Date.now() >= EU_T0 && Date.now() < EU_T2) { if (!auto) location.search = ''; return; }
    const ov = $('#news'); if (!ov || Date.now() > EU_T1 && !euHall) return; closeMenus(); euV = EUM || Date.now() > EU_T1 ? 'end' : 'info'; euSel = euErr = ''; ov.innerHTML = '<div class="nwcard lore eu" role="dialog" aria-modal="true" aria-labelledby="nwh"></div>'; euDraw();
    ov.hidden = false; loreOpen = !!auto; try { localStorage.setItem(EU_KEY, '1'); } catch (e) { /* */ }
    setTimeout(() => { const b = ov.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, 50);
  }
  const euBox = () => {
    const m = euMine(), free = EU_IDS.filter(c => !euL[c]).length; if (!euOpen()) return '';
    return '<div class="eubk">' + (m ? '<p>' + euFlag(m, 22) + '<b>' + esc(T('Твоя страна: ') + euName(m)) + '</b></p><button type="button" class="textlink" data-eu="pick">' + esc(T('Сменить')) + '</button>' : '<p><b>' + esc(T('Свободно: ') + free + T(' из ') + EU_IDS.length) + '</b></p><button type="button" class="btn" data-eu="pick"' + (free ? '' : ' disabled') + '>' + esc(T('Занять страну')) + '</button>') + '</div>';
  };
  function euDraw() {
    const el = document.querySelector('#news .nwcard.eu'); if (!el) { euV = ''; return; }
    const at = (t, o) => new Date(t).toLocaleString(LOC, o), ok = '<button type="button" class="btn gold" data-x="newsok">' + esc(T('Понятно')) + '</button>';
    if (euV === 'end') {
      // во время турнира — правила и таблица, после — победитель
      const fin = !!(euHall && Array.isArray(euHall.eu)), L = fin ? euHall.eu : EUM ? euTop() : [], w = fin && window.PIXWAR_EUWIN;
      el.innerHTML = '<p class="nwk">' + esc(fin ? T('Турнир окончен') : T('Приказ по штабу')) + '</p><h2 id="nwh">' + esc(T('Битва за Европу')) + '</h2>' + (w ? euCard(w.u) : fin ? '' : '<ul>' +
        [T('Три дня на карте Европы. Побеждает тот, кто к концу держит больше всех чужой земли.'), T('Один игрок на страну. Кто 15 часов не ходит, теряет место.'), T('Равный старт: у всех 50 ходов и 3 бомбы, одинаковый запас и скорость. Звания и серия дней не усиливают.'), T('Обоз, покупки и подарки ходов работают с первого дня.'), T('Твоя страна на карте мира никуда не делась: мир вернётся после турнира.')].map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>') +
        (L.length ? euRows(L, 5) : '') + (EUM ? '<p class="eun"><a href="?world=1">' + esc(T('Карта мира и итоги второго сезона')) + '</a></p>' : '') + ok; return;
    }
    if (euV === 'pick') {
      if (Object.values(euL).some(v => !names.get(v[0]))) setTimeout(refreshNames, 0); const m = euMine(), ac = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.c : '', y = el.scrollTop, L = EU_IDS.slice().sort((a, b) => euName(a).localeCompare(euName(b), LANG)); if (euSel && euL[euSel] && euSel !== m) { euErr = T('Эту страну только что заняли. Выбери другую'); euSel = ''; }
      el.innerHTML = '<p class="nwk">' + esc(T('Битва за Европу')) + '</p><h2 id="nwh">' + esc(T('Займи страну')) + '</h2><p class="eun">' + esc(T('Один игрок на страну: кто первый, того и страна. Сменить или отказаться можно до начала. Кто в турнире 15 часов не ходит, теряет место.')) + '</p><div class="eug">' +
        L.map(c => { const o = euL[c], my = c === m; return '<button type="button" data-eu="sel" data-c="' + c + '"' + (o && !my ? ' disabled' : '') + ' aria-pressed="' + (euSel ? euSel === c : my) + '">' + euFlag(c, 24) + '<span>' + esc(euName(c)) + '</span>' + (o ? '<small>' + esc(my ? T('твоя') : publicName(o[0])) + '</small>' : '') + '</button>'; }).join('') + '</div>' +
        (m ? '<button type="button" class="textlink" data-eu="leave">' + esc(T('Отказаться от места')) + '</button>' : '') + (euErr ? '<p class="euerr" role="alert">' + esc(euErr) + '</p>' : '') +
        '<div class="eugo"><button type="button" class="btn" data-eu="back">' + esc(T('Назад')) + '</button><button type="button" class="btn gold" data-eu="take"' + (euSel && euSel !== m && !euBusy ? '' : ' disabled') + '>' + esc(euBusy ? T('Занимаю…') : euSel && euSel !== m ? T('Занять: ') + euName(euSel) : m && !euSel ? T('Твоя: ') + euName(m) : T('Выбери страну')) + '</button></div>';
      el.scrollTop = y; if (ac) { const b = el.querySelector('[data-c="' + ac + '"]'); if (b) b.focus({ preventScroll: true }); } return;
    }
    const bk = el.querySelector('.eubw'); if (bk) { bk.innerHTML = euBox(); return; } // мест стало меньше: ролик не перезапускаем
    const d0 = at(EU_T0, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), d1 = at(EU_T1, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), f = 'eu-' + (LANG === 'en' ? 'en' : 'ru');
    el.innerHTML = '<p class="nwk">' + esc(T('Приказ по штабу')) + '</p><h2 id="nwh">' + esc(T('Битва за Европу')) + '</h2>' +
      '<video class="lrp" src="' + f + '.mp4" poster="' + f + '.jpg" width="720" height="600" autoplay muted loop playsinline aria-label="' + esc(T('Как пройдёт турнир: новая карта, выбор страны, три дня войны и победитель')) + '"></video>' +
      '<p>' + esc(T('Когда закончится второй сезон, война переедет в Европу. Три дня, новая карта, один победитель.')) + '</p>' +
      '<div class="lrb"><b>' + esc(d0.charAt(0).toUpperCase() + d0.slice(1)) + '</b><small>' + (Date.now() < EU_T0 ? esc(T('Начало через ')) + euLeft(EU_T0 - Date.now()) : esc(T('Турнир уже идёт'))) + esc(T('. Конец ')) + esc(d1) + '</small></div><div class="eubw">' + euBox() + '</div><ul>' +
      [T('Один игрок на страну, всего 45 мест. Страна может быть любой, а твоя в мире останется за тобой.'), T('Победит тот, кто больше всех захватит. Стартовая земля не считается, шанс есть и у маленьких.'), T('Равный старт: у всех 50 ходов и 3 бомбы, одинаковый запас и скорость. Звания и серия дней не усиливают.'), T('Победителю: золотой кубок, особая рамка и карточка в профиль и место в зале славы. За второе и третье место серебряный и бронзовый кубок.'), T('Зрители угадывают победителя в первые сутки и получают 150 жетонов.'), T('Карта в 8 раз подробнее: 45 стран и 175 000 клеток.')].map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><button type="button" class="textlink" data-eu="intro">' + esc(T('Смотреть трейлер')) + '</button>' + ok;
    const v = el.querySelector('video'); if (matchMedia('(prefers-reduced-motion: reduce)').matches) { v.autoplay = false; v.controls = true; v.pause(); } else { const q = v.play(); if (q) q.catch(() => { v.controls = true; }); }
  }
  async function euSend(act, c) {
    if (euBusy) return; const A = window.PIXWAR_SITE && window.PIXWAR_AUTH; if (A && A.member && !A.member()) { closeNews(); A.gate({ reason: 'sign' }); return; }
    euBusy = true; euErr = ''; euDraw();
    try { await store.post('eu', { act, c }); if (act === 'take') { euL = Object.fromEntries(Object.entries(euL).filter(([, v]) => v[0] !== uid)); euL[c] = [uid, Date.now()]; euBusy = false; euSel = ''; const more = loreOpen; loreOpen = false; closeNews(); euDone(c, more); return; } else { delete euL[euMine()]; } euSel = ''; }
    catch (z) { euErr = ({ taken: T('Эту страну только что заняли. Выбери другую'), closed: T('Турнир уже начался, запись закрыта'), login: T('Сначала войди в игру'), name: T('Сначала выбери себе ник') })[z && z.message] || T('Не получилось. Попробуй ещё раз'); if (z && z.message === 'taken') euSel = ''; }
    euBusy = false; const el = document.querySelector('#news .nwcard.eu'); if (el && euV === 'info') el.innerHTML = ''; euDraw();
  }
  $('#news').addEventListener('click', e => {
    const b = e.target.closest('[data-eu]'); if (!b || b.disabled) return; const a = b.dataset.eu;
    if (a === 'intro') { closeNews(); euFilm(false); return; }
    if (a === 'pick') { euV = 'pick'; euErr = ''; euDraw(); const el = document.querySelector('#news .nwcard.eu'); if (el) el.scrollTop = 0; } else if (a === 'back') { euV = 'info'; euSel = euErr = ''; const el = document.querySelector('#news .nwcard.eu'); if (el) { el.innerHTML = ''; el.scrollTop = 0; } euDraw(); }
    else if (a === 'sel') { euSel = b.dataset.c; euErr = ''; euDraw(); } else if (a === 'take' && euSel) euSend('take', euSel); else if (a === 'leave') euSend('leave', '');
  });
  // ---------- заставка: карта мира, прыжок в Европу, 45 флагов, три дня войны, кубок. Закрыть можно не сразу ----------
  // eu-intro.bin (eu/intro_data.py): размер, карта, кадры придуманной войны. Не загрузился — остаётся последний кадр с кубком.
  const EU_POS = 'ALBd78a4649.4,84.7 AUT1d66a741.9,67.7 BEL8a458529,58.2 BGR768b1756.6,79.6 BIH9a490f46.1,76.3 BLR3661a958.8,52.6 CHE10b7a131.8,68.4 CYN4ab68372.6,94.8 CYP8070ca71.8,95.7 CZEab8ce041.5,62.2 DEU95aa4936.7,56.5 DNK485daa36.6,45.7 ESPb1a03512.1,82 EST12b0d453.9,39.9 FIN1d66a752.9,18.7 FRA709eec24.6,66 GBR32b79221.9,51.9 GRC3684cd51.9,86.9 HRVa363b243.9,72.3 HUNbd9a3249.1,68.9 IRL9e404515.4,47.9 ISL794c9815.9,16 ITAe07c8d35.4,73.2 LTU32b79253.5,48.6 LUXdf826130.4,61.2 LVAc7953455.2,44.7 MDAe17f6f60.5,66.7 MKD9a406051.3,82.6 MNE73b16548,79.4 NLD32acdd29.7,55.5 NOR4b701337.2,33.8 POLb9691248.3,56.7 PRT9043796.6,76.6 ROU6f509f56.2,71.8 SRB12b0d450.1,76.3 SVK96416d47.4,65.1 SVN1b763a41.6,71.6 SWEc45a5e48.4,21 UKR1b763a57.5,61.2 UNK9e90e650.6,80.1 RUSd27eb775.5,25.8 TURe17d7e76.5,84.4 GEO12b0d483,73.4 ARM768b1786.6,76.3 AZE5758a890.8,74.9', EU_IN = { zoom: 1700, map: 2300, war: 4500, gold: 8000, end: 8700, close: 14500 };
  let euInP = null, euInDone = false;
  const euInLoad = () => euInP || (euInP = Promise.race([fetch('eu-intro.bin').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(b => {
    const u = new Uint8Array(b), w = u[0] | u[1] << 8, h = u[2] | u[3] << 8, a = new Uint8Array(w * h), F = []; let p = 4, i = 0; const vi = () => { let k = 0, q = 0, x; do { x = u[p++]; k |= (x & 127) << q; q += 7; } while (x & 128); return k; };
    while (i < a.length) { const v = u[p++], n = vi(); a.fill(v, i, i += n); }
    while (p < u.length) { const L = []; let c = 0, g; while ((g = vi())) { c += g - 1; const n = vi(); L.push(c, n, u[p++]); c += n; } F.push(L); }
    return { w, h, a, F };
  }), new Promise(ok => setTimeout(() => ok(null), 8000))]).catch(() => null));
  let euInBusy = false;
  async function euIntro(lock) {
    if (euInBusy || OPN) return; euInBusy = true; const M = calm() ? null : await euInLoad(); euInBusy = false;
    if (OPN || lock && (!$('#news').hidden || crBusy() || panel)) return; if (!M) { euCount(lock); return; }
    const from = document.activeElement, el = document.createElement('div'), mine = euMine(), P = EU_POS.split(' ').map(q => { const m = q.slice(9).split(','); return { id: q.slice(0, 3), col: [0, 2, 4].map(k => parseInt(q.slice(3 + k, 5 + k), 16)), x: +m[0], y: +m[1] }; });
    const day = new Date(EU_T0).toLocaleString(LOC, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    el.id = 'euin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'euih');
    el.innerHTML = '<canvas class="iw" aria-hidden="true"></canvas><div class="ie" aria-hidden="true"><canvas></canvas>' + P.map((q, k) => '<i data-k="' + k + '" style="left:' + q.x + '%;top:' + q.y + '%">' + euFlag(q.id, 13) + '</i>').join('') + '</div><b class="ifl"></b><div class="ivg"></div>' +
      '<p class="icap"></p><div class="iln" hidden></div><div class="irays"></div>' +
      '<div class="ifin">' + cupSvg('icup') + '<h2 id="euih">' + esc(T('Битва за Европу').replace(/ (за|for) /, ' $1\u00a0')) + '</h2><p class="idt">' + esc(day.charAt(0).toUpperCase() + day.slice(1)) + '</p><p class="isub">' + esc(T('Один игрок на страну. Один победитель.')) + '</p></div>' +
      trTop() + '<canvas class="cfx" aria-hidden="true"></canvas>';
    stage.appendChild(el); const q = c => el.querySelector(c), iw = q('.iw'), ie = q('.ie'), cap = q('.icap'), ln = q('.iln'), cl = q('[data-tr=skip]'), W0 = el.clientWidth, H0 = el.clientHeight, tall = H0 > W0 * 1.1;
    // Европа на экране: ширина карты и место Праги
    const EW = tall ? Math.max(W0 * 1.42, H0 * 0.84) : Math.max(W0, H0 * 1.3), EH = EW * 582 / 694, ex = Math.min(0, Math.max(W0 - EW, W0 * (tall ? 0.44 : 0.5) - EW * 0.41)), ey = tall ? H0 * 0.44 - EH * 0.6 : Math.min(0, Math.max(H0 - EH, H0 * 0.47 - EH * 0.6)), PX = ex + EW * 0.4, PY = ey + EH * 0.605;
    ie.style.cssText = 'left:' + ex + 'px;top:' + ey + 'px;width:' + EW + 'px;height:' + EH + 'px';
    const o = OPN = { el, eu: 1 }, t0 = performance.now(), T1 = M ? EU_IN : { zoom: 0, map: 0, war: 0, gold: 0, end: 0, close: 6000 }, ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2, c01 = x => Math.max(0, Math.min(1, x));
    let g = null, im = null, px = null, a0 = null, a = null, CO = 0, RO = 0, col = null, pale = null, hot = 0, dim = 0, litQ = [], litN = 0, warN = 0, coolQ = [], goldQ = [], goldN = 0; const got = new Int32Array(256), rgba = (r, g1, b) => (255 << 24 | b << 16 | g1 << 8 | r) >>> 0, NL = 80, NG = 34;
    if (M) {
      // карта мира как сейчас в игре, только ночью
      iw.width = COLS; iw.height = ROWS; iw.style.width = COLS + 'px'; iw.style.height = ROWS + 'px'; const wg = iw.getContext('2d'), wi = wg.createImageData(COLS, ROWS), wp = new Uint32Array(wi.data.buffer), one = wg.createImageData(1, 1), tab = new Uint32Array(256);
      for (let v = 1; v < 256; v++) { if (v !== GRAY && !C[v]) continue; pix(one, 0, v, rgb); tab[v] = rgba(one.data[0] * 0.78 | 0, one.data[1] * 0.78 | 0, one.data[2] * 0.82 | 0); }
      for (let i = 0; i < wp.length; i++) wp[i] = tab[own[i]]; wg.putImageData(wi, 0, 0);
      const cz = capOf[cidOf('CZE')], c0 = cz ? cz.core : 0, wx = c0 % COLS, wy = Math.floor(c0 / COLS), s0 = Math.max(W0 / COLS * (tall ? 1.9 : 1), H0 * (tall ? 0.42 : 1) / ROWS), s1 = EW / 694 * 2.83;
      iw.style.transformOrigin = wx + 'px ' + wy + 'px'; const mx = Math.min(-wx + wx * s0, Math.max(W0 - (COLS - wx) * s0 - wx, W0 / 2 - wx)), my = H0 * 0.46 - wy - (ROWS / 2 - wy) * s0;
      iw.animate([{ transform: 'translate(' + mx + 'px,' + my + 'px) scale(' + s0 + ')' }, { transform: 'translate(' + (PX - wx) + 'px,' + (PY - wy) + 'px) scale(' + s1 + ')' }], { duration: T1.zoom, easing: 'cubic-bezier(.65,0,.8,.5)', fill: 'both' });
      // карта Европы: страны загораются от середины, граница темнее, берег светлее
      CO = M.w; RO = M.h; a0 = M.a; a = M.a.slice(); const cv = q('.ie canvas'); cv.width = CO; cv.height = RO; g = cv.getContext('2d'); im = g.createImageData(CO, RO); px = new Uint32Array(im.data.buffer);
      col = new Uint32Array(256); pale = new Uint32Array(256); hot = rgba(255, 244, 205); dim = rgba(27, 42, 78); const edge = rgba(62, 82, 128), dark = rgba(20, 30, 54), coast = rgba(120, 146, 196);
      P.forEach((z, k) => { const m = z.col.map(v => v * 0.8 + 40 | 0); col[k + 1] = rgba(m[0], m[1], m[2]); pale[k + 1] = rgba(m[0] * 0.55 | 0, m[1] * 0.55 | 0, m[2] * 0.58 | 0); });
      const far = new Float64Array(256).fill(1), dst = new Float32Array(a.length), cen = P.map(z => Math.hypot((z.x - 40) * 1.19, z.y - 60)), cm = Math.max(...cen);
      for (let i = 0; i < a.length; i++) { const v = a[i]; if (!v) continue; if (v === 255) { px[i] = dark; continue; } const x = i % CO, y = (i - x) / CO, z = P[v - 1], d = dst[i] = Math.hypot(x - z.x / 100 * CO, y - z.y / 100 * RO); if (d > far[v]) far[v] = d; px[i] = a[i + 1] === 0 || a[i - 1] === 0 || a[i + CO] === 0 || a[i - CO] === 0 ? coast : a[i + 1] !== v || a[i + CO] !== v ? edge : dim; }
      litQ = Array.from({ length: NL + 5 }, () => []); goldQ = Array.from({ length: NG + 1 }, () => []);
      for (let i = 0; i < a.length; i++) { const v = a[i]; if (!v || v === 255) continue; litQ[Math.min(NL - 1, (cen[v - 1] / cm * 0.68 + dst[i] / far[v] * 0.32) * NL | 0)].push(i); const x = i % CO; goldQ[Math.min(NG - 1, Math.hypot(x - 0.4 * CO, (i - x) / CO - 0.605 * RO) / 420 * NG | 0)].push(i); }
      g.putImageData(im, 0, 0);
    }
    if (M) { const n = new Int32Array(256); for (const v of a) n[v]++; el.querySelectorAll('.ie i').forEach((f, z) => { f.style.zoom = (n[z + 1] < 900 ? 0.72 : 1) * (W0 > 700 ? 1.45 : 1); }); }
    const flags = [...el.querySelectorAll('.ie i')], shade = i => { const v = a[i]; px[i] = a[i + 1] !== v || a[i + CO] !== v ? pale[v] : col[v]; }, CZ = P.findIndex(z => z.id === 'CZE') + 1;
    const say = t => { cap.textContent = t; cap.classList.remove('on'); void cap.offsetWidth; cap.classList.add('on'); };
    const ev = M ? [[120, () => say(T('Второй сезон подходит к концу'))], [700, () => SFX.roll()], [T1.zoom - 60, () => { el.classList.add('fl'); SFX.burst(); }], [T1.zoom + 40, () => { el.classList.add('eu'); say(T('Война переезжает в Европу')); }],
      [T1.map + 700, () => say(T('45 стран'))], [T1.map + 760, () => { ln.hidden = false; }], [T1.war - 150, () => { say(T('Три дня войны')); SFX.stamp(); ln.classList.add('w'); }], [T1.gold - 200, () => SFX.roll()], [T1.gold, () => { cap.classList.remove('on'); ln.hidden = true; el.classList.add('gd'); }]] : [];
    const last = () => { el.classList.add('eu', 'gd', 'fin'); if (!M) el.classList.add('st'); SFX.stamp(); try { if (lock) localStorage.setItem(EU_KEY, '1'); } catch (e) { /* */ } euInDone = true; fxInit(q('.cfx')); fxBurst(W0 * 0.22, H0 * 0.26, ['#F2B632', '#FFE9A6', '#2457A6']); fxBurst(W0 * 0.78, H0 * 0.26, ['#F2B632', '#FFFFFF', '#2457A6']); fxConfetti(W0 < 700 ? 90 : 170, '#F2B632'); setTimeout(() => SFX.fanfare(), 260); };
    ev.push([T1.end, last]); let k = 0;
    const wait = T1.end + 2600, stop = () => { if (OPN !== o) return; OPN = null; fxStop(); document.removeEventListener('keydown', key, true); el.classList.add('out'); setTimeout(() => el.remove(), 320); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); opnFlush(); euCount(lock); }; ev.push([wait, stop]);
    const key = e => { e.stopImmediatePropagation(); if (e.key === 'Tab') { e.preventDefault(); cl.focus(); } };
    document.addEventListener('keydown', key, true); el.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('[data-tr=skip]')) stop(); }); const ti = setInterval(() => OPN === o ? trTick(el) : clearInterval(ti), 250); trTick(el);
    const top3 = () => { const L = []; for (let v = 1; v < 255; v++) if (got[v] > 0) L.push(v); L.sort((x, y) => got[y] - got[x]); return L.slice(0, 3); };
    const step = now => {
      if (OPN !== o) return; const ms = Math.max(0, now - t0); while (k < ev.length && ms >= ev[k][0]) ev[k++][1]();
      if (M && ms < T1.end + 900) {
        let dirty = false;
        const l1 = Math.floor(c01((ms - T1.map) / 1700) * (NL + 5)); for (; litN < l1; litN++) { for (const i of litQ[litN] || []) px[i] = hot; if (litN >= 4) for (const i of litQ[litN - 4]) shade(i); dirty = true; if (litN % 8 === 0) SFX.tick(litN); }
        if (ms > T1.map) { const p = c01((ms - T1.map) / 1700); for (const f of flags) if (!f.on && Math.hypot((P[f.dataset.k].x - 40) * 1.19, P[f.dataset.k].y - 60) < p * 1.08 * 76) { f.on = 1; f.className = 'on'; } }
        if (ms > T1.map + 760 && ms < T1.war - 150) { const n = Math.round(175077 * ease(c01((ms - T1.map - 760) / 1100)) / 1000) * 1000; ln.innerHTML = '<b>' + fmt(n) + '</b> ' + (LANG === 'en' ? 'tiles' : 'клеток'); }
        const w1 = Math.floor(c01((ms - T1.war) / 3300) * (M.F.length + 2)); for (; warN < w1; warN++) {
          for (const i of coolQ) shade(i); coolQ = []; const L = M.F[warN]; dirty = true; if (!L) continue;
          for (let z = 0; z < L.length; z += 3) for (let i = L[z]; i < L[z] + L[z + 1]; i++) { const v = L[z + 2]; if (a[i] !== a0[i]) got[a[i]]--; a[i] = v; if (v !== a0[i]) got[v]++; px[i] = hot; coolQ.push(i, i - 1, i - CO); }
          coolQ = coolQ.filter(i => i >= 0 && a[i] > 0 && a[i] < 255);
          for (const f of flags) { const z = P[f.dataset.k], i = Math.round(z.y / 100 * RO) * CO + Math.round(z.x / 100 * CO); f.classList.toggle('off', a[i] > 0 && a[i] !== +f.dataset.k + 1); }
          if (warN % 5 === 0) SFX.hit(warN / 5 % 3); if (warN % 3 === 0) ln.innerHTML = '<small>' + esc(T('День ') + Math.min(3, 1 + Math.floor(warN / M.F.length * 3)) + ' · ' + T('пример боя')) + '</small>' + top3().map(v => '<span>' + euFlag(P[v - 1].id, 14) + esc(euName(P[v - 1].id)) + '<b>+' + fmt(got[v]) + '</b></span>').join('');
        }
        const g1 = Math.floor(c01((ms - T1.gold) / 620) * NG); for (; goldN < g1; goldN++) { for (const i of goldQ[goldN]) { const e = a[i + 1] !== a[i] || a[i + CO] !== a[i]; px[i] = a[i] === CZ ? (e ? rgba(166, 116, 20) : rgba(226, 164, 40)) : e ? rgba(52, 70, 112) : dim; } dirty = true; }
        if (dirty) g.putImageData(im, 0, 0);
      }
      if (k < ev.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(() => { el.classList.add('in'); }); requestAnimationFrame(step);
  }
  // ---------- трейлер турнира при входе (Артур, 30.12): первый раз за день ролик, дальше заставка-карта, не чаще раза в час.
  // Закрывает его только кнопка «Пропустить»; потом большой отсчёт, занятые места и напоминание о старте ----------
  const TR_KEY = 'pixwar-eu-tr', TR_GAP = EU_LH && window.__trGap || 36e5, trRead = () => { try { return JSON.parse(localStorage.getItem(TR_KEY)) || {}; } catch (e) { return { t: Date.now() }; } }, trDay = () => new Date().toLocaleDateString('sv');
  const trMark = d => { const q = trRead(); try { localStorage.setItem(TR_KEY, JSON.stringify({ t: Date.now(), d: d ? trDay() : q.d || '' })); localStorage.setItem(EU_KEY, '1'); } catch (e) { /* */ } };
  const trTop = () => '<div class="trt"><span class="trc" role="timer" aria-label="' + esc(T('До начала турнира')) + '"></span><button type="button" data-tr="skip">' + esc(T('Пропустить')) + '</button></div>';
  const trTxt = () => { const p = euwParts(); return (p[0] ? p[0] + T(' д ') : '') + two(p[1]) + ':' + two(p[2]) + ':' + two(p[3]); }, trHot = () => EU_T0 - Date.now() < 36e5;
  const trTick = el => { const q = el.querySelector('.trc'), t = T('Старт через ') + trTxt(); if (q && q.textContent !== t) { q.textContent = t; q.classList.toggle('hot', trHot()); } };
  // подписи к ролику по-русски: в самом ролике надписи английские
  const TR_SUB = LANG === 'en' ? [] : [[0.4, 1.9, 'Старт 3 января'], [2, 3.9, 'Начинается битва за Европу'], [4, 5.9, '45 стран'], [6, 7.9, 'В каждой стране один игрок'], [8.5, 11.9, 'Страны заключают союзы'], [12.3, 13.9, 'Империи падают'], [17, 17.7, 'Три дня войны'], [17.7, 18.5, 'Один победитель'], [23.9, 25.5, '«Один из твоих союзников предатель»'], [25.6, 27, 'Не верь никому']];
  const trSlow = () => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '')); };
  function euFilm(auto) {
    if (OPN) return; closeMenus(); const from = document.activeElement, el = document.createElement('div'), v = document.createElement('video'); el.id = 'eufm'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('Трейлер турнира'));
    v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.poster = 'eu-trailer.jpg'; v.src = 'eu-trailer.mp4'; v.volume = Math.max(0.2, volK('m')); v.disablePictureInPicture = true;
    el.innerHTML = '<p class="trs" aria-hidden="true"></p>' + trTop() + '<button type="button" class="trv" data-tr="snd"></button>'; el.prepend(v); stage.appendChild(el); const o = OPN = { el, eu: 1 }, q = c => el.querySelector(c); let went = false, sub = '';
    const snd = () => { const b = q('.trv'), h = (v.muted ? SND_OFF : SND_ON) + '<span>' + esc(v.muted ? T('Включить звук') : T('Выключить звук')) + '</span>'; b.innerHTML = h; b.classList.toggle('on', !v.muted); FILM = !v.muted; if (FILM) { if (mus) mus.pause(); } else musStart(); };
    const stop = next => { if (OPN !== o) return; OPN = null; clearInterval(iv); clearTimeout(slow); document.removeEventListener('keydown', key, true); document.removeEventListener('visibilitychange', vis); v.pause(); v.removeAttribute('src'); v.load(); FILM = false; if (musOn && touched) { musStart(); if (mus) musVol(musLvl(), 1.5); } el.classList.add('out'); setTimeout(() => el.remove(), 320); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); opnFlush(); if (next === 'map') euIntro(auto); else euCount(auto); };
    const key = e => { e.stopImmediatePropagation(); if (e.key === 'Tab') { e.preventDefault(); const L = [...el.querySelectorAll('button')], i = L.indexOf(document.activeElement); L[(i + 1) % L.length].focus(); } }, vis = () => { if (document.hidden) v.pause(); else v.play().catch(() => {}); };
    // нажатие на экран ничего не закрывает: только кнопки
    el.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-tr]'); if (!b) return; if (b.dataset.tr === 'skip') stop(); else { v.muted = !v.muted; snd(); if (v.paused) v.play().catch(() => {}); } });
    document.addEventListener('keydown', key, true); document.addEventListener('visibilitychange', vis);
    v.addEventListener('playing', () => { went = true; el.classList.add('ok'); }); v.addEventListener('ended', () => stop()); v.addEventListener('error', () => { if (v.getAttribute('src')) stop('map'); });
    // ролик не пошёл за 7 секунд (слабая связь) — показываем лёгкую заставку
    const slow = setTimeout(() => { if (!went) stop('map'); }, 7000), iv = setInterval(() => { trTick(el); const t = v.currentTime, z = TR_SUB.find(x => t >= x[0] && t < x[1]), n = z ? z[2] : ''; if (n !== sub) { sub = n; q('.trs').textContent = n; } }, 200);
    v.muted = !(sndOn && touched); snd(); trTick(el); v.play().catch(() => { v.muted = true; snd(); v.play().catch(() => {}); }); requestAnimationFrame(() => el.classList.add('in')); q('[data-tr=skip]').focus({ preventScroll: true });
  }
  // большой отсчёт: сколько до старта, сколько мест занято, твоя страна, напоминание
  function euCount(auto) {
    if (!euOpen()) { if (!auto) euShow(false); return; } if ($('#eucd')) return; closeMenus(); euWatch(); const back = document.activeElement, el = document.createElement('div'), d0 = new Date(EU_T0).toLocaleString(LOC, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); let view = '', key0 = '', note = '', busy = false;
    el.id = 'eucd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'cdh');
    el.innerHTML = '<div class="cdc"><p class="cdk">' + esc(T('До начала турнира')) + '</p><h2 id="cdh">' + esc(T('Битва за Европу').replace(/ (за|for) /, ' $1\u00a0')) + '</h2><div class="ewc" role="timer" aria-label="' + esc(T('До начала турнира')) + '">' + '<div><b></b><span></span></div>'.repeat(4) + '</div><p class="cdd">' + esc(T('Старт: ') + d0) + '</p><div class="cds" hidden><i></i><b></b></div><div class="cdb"></div></div>';
    const btn = (k, t, c) => '<button type="button" class="' + (c || '') + '" data-ect="' + k + '"' + (busy ? ' disabled' : '') + '>' + esc(t) + '</button>', lk = (h, t, x = '') => '<a class="btn2" href="' + h + '"' + x + '>' + esc(t) + '</a>';
    const draw = () => {
      if (!euOpen()) return close(); euwCount(el); const n = EU_IDS.filter(c => euL[c]).length, m = euMine(), sg = [n, m, view, note, busy, pushOn(), euLd].join('|'); if (sg === key0) return; key0 = sg;
      const s_ = el.querySelector('.cds'); s_.hidden = !euLd; s_.firstChild.style.setProperty('--n', n / EU_IDS.length); s_.lastChild.textContent = T('Занято ') + n + T(' из ') + EU_IDS.length;
      const f = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.ect : '', b = el.querySelector('.cdb');
      if (view === 'rem') b.innerHTML = '<p class="cdr">' + esc(T('Как напомнить о старте?')) + '</p>' + (pushCan() ? btn('push', pushOn() ? T('Уведомление включено') : busy ? T('Включаю…') : T('Уведомление на это устройство'), pushOn() ? 'btn2 ok' : 'btn2') : '') +
        lk('eu-start-' + (LANG === 'en' ? 'en' : 'ru') + '.ics', T('В календарь телефона')) + lk('https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(T('Битва за Европу начинается')) + '&dates=20270103T170000Z/20270103T180000Z&details=' + encodeURIComponent('https://pixelwargame.com/'), T('В Google Календарь'), ' target="_blank" rel="noopener"') + lk(DISC, T('Наш Discord: там объявим старт'), ' target="_blank" rel="noopener"') +
        '<p class="cdn">' + esc(note || (pushCan() ? T('Уведомление придёт за час до старта и в момент старта.') : T('Календарь напомнит за сутки, за час и в момент старта.'))) + '</p>' + btn('back', T('Назад'), 'lnk');
      else b.innerHTML = (m ? '<p class="cdm">' + euFlag(m, 26) + '<span>' + esc(T('Твоя страна: ')) + '<b>' + esc(euName(m)) + '</b></span></p>' + btn('rem', T('Напомнить о старте'), 'gold') : btn('pick', T('Занять страну'), 'gold') + btn('rem', T('Напомнить о старте'), 'btn2')) + btn('x', T('К карте'), m ? 'btn2' : 'lnk') + (m ? btn('film', T('Смотреть трейлер'), 'lnk') : '');
      if (f) { const z = b.querySelector('[data-ect="' + f + '"]') || b.querySelector('button'); if (z) z.focus({ preventScroll: true }); }
    };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (view) { view = note = ''; draw(); } else close(); } }, iv = setInterval(draw, 250); window.addEventListener('keydown', key, true);
    const close = () => { clearInterval(iv); window.removeEventListener('keydown', key, true); el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); if (auto) { auto = false; setTimeout(newsAuto, 500); } };
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Tab') { const L = [...el.querySelectorAll('button:not([disabled]),a')], i = L.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === L.length - 1) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } } });
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-ect]'); if (!b || b.disabled) return; const k = b.dataset.ect;
      if (k === 'x') close(); else if (k === 'pick') { close(); euWin(); } else if (k === 'film') { close(); euFilm(false); } else if (k === 'rem') { view = 'rem'; draw(); } else if (k === 'back') { view = note = ''; draw(); }
      else if (k === 'push') { busy = true; note = ''; draw(); note = await pushSet(!pushOn()); busy = false; draw(); }
    });
    document.body.appendChild(el); draw(); el.querySelector('.cdb button').focus({ preventScroll: true });
  }
  // напоминание на устройство: браузер даёт адрес, сервер зовёт за час и в момент старта
  const DISC = 'https://discord.gg/kFRZ4fTa5q', PUSH_PUB = 'BHlOhBZ0zkjDqBGwBAyuo38QJECWGeUp4rUZ8VD2vIR3AvpOLcCIj_3x2WBwsGhURk-M1NnvsnlYRbadx486T5M', PUSH_KEY = 'pixwar-eu-push';
  const pushCan = () => !!window.PIXWAR_SITE && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!uid && !!store && !!store.post;
  const pushOn = () => { try { return localStorage.getItem(PUSH_KEY) === uid && Notification.permission === 'granted'; } catch (e) { return false; } };
  async function pushSet(on) {
    const A = window.PIXWAR_AUTH; if (A && A.member && !A.member()) return T('Сначала войди в игру');
    try {
      if (on && await Notification.requestPermission() !== 'granted') return T('Браузер запретил уведомления. Разреши их в настройках сайта или возьми календарь.');
      const r = await navigator.serviceWorker.register('/sw.js?l=' + LANG); await navigator.serviceWorker.ready; let b = await r.pushManager.getSubscription();
      if (!on) { if (b) { await store.post('push', { act: 'off', e: b.endpoint }); await b.unsubscribe(); } localStorage.removeItem(PUSH_KEY); return T('Уведомление выключено.'); }
      if (!b) b = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(PUSH_PUB.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) });
      await store.post('push', { act: 'on', e: b.endpoint, g: LANG === 'en' ? 'en' : 'ru' }); localStorage.setItem(PUSH_KEY, uid); store.post('push', { act: 'test', e: b.endpoint }).catch(() => {}); return T('Готово! Сейчас придёт пробное уведомление.');
    } catch (e) { return T('Не получилось включить. Возьми календарь, он сработает точно.'); }
  }
  // при входе: пока игрок ещё не начал ходить; вкладку вернули через час — это тоже вход
  let trHid = 0, trDone = false, trT = 0, trH = -1;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { trHid = Date.now(); return; } if (trHid && Date.now() - trHid >= TR_GAP) { trDone = false; trT = 0; trH = -1; } });
  function euEnter(free) {
    if (trDone || EUM || !euOpen() || !LIVE || !season || liveLoading || lapse || document.hidden || !(WAS_HERE || euSeen() || onbCount() >= 5)) return; const q = trRead(), now = Date.now(), old = euSeen();
    if (q.t && now - q.t < TR_GAP) { trDone = true; return; }
    // уже воюет: кто видел трейлер раньше, того не прерываем до следующего входа
    if (trH < 0) trH = onbCount(); if (old && onbCount() > trH) { trDone = true; return; }
    if (!free || !old && localLast > 0 && now - season.start - localLast < 6000) { trT = 0; return; } if (!trT) { trT = now; return; } if (now - trT < 700) return;
    trDone = true; const film = q.d !== trDay() && !trSlow() && !calm(); trMark(film); if (film) euFilm(true); else euIntro(true);
  }
  // ---------- виджет турнира: отсчёт на экране, по нажатию карта Европы с занятыми странами и смена страны ----------
  const euwOn = () => LIVE && euOpen() && !EUM && !!season && !lapse && $('#start').hidden && $('#over').hidden;
  const euwParts = () => { const s = Math.max(0, Math.ceil((EU_T0 - Date.now()) / 1000)); return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]; }, two = n => String(n).padStart(2, '0');
  function euWidget() {
    let el = $('#euw'); const on = euwOn(); if (stage.classList.contains('haseuw') !== on) stage.classList.toggle('haseuw', on);
    if (!on) { if (el) el.hidden = true; if (!euOpen() && $('#euwin')) $('#euwin').close2(); return; }
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.id = 'euw'; el.innerHTML = '<span class="ewt">' + esc(T('Битва за Европу')) + '</span><b class="ewd"></b><span class="ews"></span>'; el.onclick = () => euWin(); stage.appendChild(el); }
    el.hidden = false; const p = euwParts(), m = euMine(), t = (p[0] ? p[0] + T(' д ') : '') + two(p[1]) + ':' + two(p[2]) + ':' + two(p[3]), d = el.querySelector('.ewd'), q = el.querySelector('.ews'); if (d.textContent !== t) d.textContent = t; el.classList.toggle('hot', trHot());
    if (q.dataset.m !== (m || '-')) { q.dataset.m = m || '-'; q.className = 'ews' + (m ? '' : ' no'); q.innerHTML = m ? euFlag(m, 12) + '<i>' + esc(euName(m)) + '</i>' : '<i>' + esc(T('Выбери страну')) + '</i>'; el.setAttribute('aria-label', T('Битва за Европу') + '. ' + (m ? T('Твоя страна: ') + euName(m) : T('Выбери страну')) + '. ' + T('Открыть карту турнира')); }
    euWinTick();
  }
  let euWS = null; // открытое окно: выбранная страна, список, ошибка
  function euWinTick() {
    const el = $('#euwin'); if (!el) return; euwCount(el); { const q = el.querySelector('.ewk'), y = innerWidth > 760 ? el.querySelector('.ewh').getBoundingClientRect().bottom + 'px' : ''; if (q.style.top !== y) q.style.top = y; }
    const key = JSON.stringify([Object.entries(euL).map(([c, v]) => c + v[0]).sort(), euWS.sel, euWS.list, euWS.err, euBusy, names.size]); if (key !== euWS.key) { euWS.key = key; euWinDraw(); }
  }
  function euwCount(el) {
    const p = euwParts(), w = [T('день'), T('дня'), T('дней'), T('час'), T('часа'), T('часов'), T('минута'), T('минуты'), T('минут'), T('секунда'), T('секунды'), T('секунд')];
    el.querySelector('.ewc').classList.toggle('hot', trHot()); el.querySelectorAll('.ewc div').forEach((z, k) => { const n = k ? two(p[k]) : String(p[k]); if (z.firstChild.textContent !== n) { z.firstChild.textContent = n; z.lastChild.textContent = plural(p[k], w[k * 3], w[k * 3 + 1], w[k * 3 + 2]); } });
  }
  // карта в рамке — настоящая карта турнира (europe-map.html). Ей говорим, кто где записан, она отвечает нажатиями
  const euwPost = m => { const f = $('#euwin iframe'); if (f && euWS && euWS.ready) f.contentWindow.postMessage({ pw: 1, ...m }, location.origin); };
  function euWinPush() {
    const el = $('#euwin'); if (!el || !euWS.ready) return; const m = euMine(), L = {}; for (const c of EU_IDS) if (euL[c]) L[c] = c === m ? T('Ты') : publicName(euL[c][0]);
    const top = Math.round(el.querySelector('.ewh').getBoundingClientRect().bottom), low = Math.round(innerHeight - el.querySelector('.ewk').getBoundingClientRect().top), wide = innerWidth > 760, d = { l: L, me: m, sel: euWS.sel, top: wide ? 70 : top, bottom: wide ? 24 : euWS.list ? 24 : low }, key = JSON.stringify(d); if (key !== euWS.sent) { euWS.sent = key; euwPost({ t: 'set', ...d }); }
  }
  addEventListener('message', e => {
    const el = $('#euwin'), d = e.data; if (!el || e.origin !== location.origin || !d || d.pw !== 1 || e.source !== el.querySelector('iframe').contentWindow) return;
    if (d.t === 'ready') { euWS.ready = true; el.classList.add('ok'); euWinPush(); }
    else if (d.t === 'tap' && !euBusy) { const c = EU_IDS.includes(d.c) ? d.c : ''; if (c) SFX.tick(1); euWS.sel = c; euWS.err = ''; euWS.list = false; euWinTick(); }
    else if (d.t === 'esc') el.close2();
  });
  function euWinDraw() {
    const el = $('#euwin'), box = el.querySelector('.ewb'), m = euMine(), c = euWS.sel, o = c && euL[c], n = EU_IDS.filter(q => euL[q]).length, btn = (k, t, cls = '') => '<button type="button" class="' + cls + '" data-ew="' + k + '"' + (euBusy ? ' disabled' : '') + '>' + esc(t) + '</button>';
    el.classList.toggle('list', euWS.list); el.querySelector('.ewg').textContent = T('Занято ') + n + T(' из ') + EU_IDS.length;
    const row = (f, a, b, x) => '<div class="ewm">' + f + '<span><small>' + esc(a) + '</small><b>' + esc(b) + '</b></span>' + x + '</div>';
    let h = '';
    if (euWS.list) h = '<div class="ewl">' + EU_IDS.slice().sort((a, b) => !!euL[a] - !!euL[b] || euName(a).localeCompare(euName(b), LANG)).map(q => '<button type="button" data-ew="sel" data-c="' + q + '"' + (euL[q] && q !== m ? ' disabled' : '') + '>' + euFlag(q, 15) + '<b>' + esc(euName(q)) + '</b>' + (euL[q] ? '<small>' + esc(q === m ? T('твоя') : publicName(euL[q][0])) + '</small>' : '') + '</button>').join('') + '</div>' + btn('map', T('Показать карту'), 'ink');
    else if (c && c === m) h = row(euFlag(c, 24), T('Твоя страна'), euName(c), btn('no', T('Понятно'))) + btn('leave', T('Отказаться от места'), 'lnk');
    else if (o) h = row(euFlag(c, 24), T('Занята, играет ') + publicName(o[0]), euName(c), btn('no', T('Понятно')));
    else if (c) h = row(euFlag(c, 24), m ? T('Сменить страну на') : T('Занять страну'), euName(c), '') + '<div class="ew2">' + btn('no', T('Отмена')) + btn('take', euBusy ? T('Занимаю…') : m ? T('Сменить') : T('Занять'), 'gold') + '</div>';
    else h = m ? row(euFlag(m, 24), T('Твоя страна'), euName(m), btn('list', T('Сменить'))) : row('', T('Страна ещё не выбрана'), T('Выбери на карте'), btn('list', T('Списком')));
    if (euWS.err) h += '<p class="ewe" role="alert">' + esc(euWS.err) + '</p>';
    if (!c && !euWS.list) h += '<p class="ewn">' + esc(m ? T('Чтобы сменить страну, нажми на свободную. Под занятой написан ник игрока.') : T('Нажми на свободную страну, чтобы занять её. Под занятой написан ник игрока.')) + '</p><div class="ew2">' + btn('info', T('Правила турнира'), 'lnk') + btn('rem', T('Напомнить'), 'lnk') + btn('intro', T('Смотреть трейлер'), 'lnk') + '</div>';
    const f = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.ew : '', y = (box.querySelector('.ewl') || {}).scrollTop || 0; box.innerHTML = h; const l = box.querySelector('.ewl'); if (l) l.scrollTop = y; if (f) { const b = box.querySelector('[data-ew="' + f + '"]') || box.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
    euWinPush();
  }
  async function euWinSend(act, c) {
    if (euBusy) return; const A = window.PIXWAR_SITE && window.PIXWAR_AUTH; if (A && A.member && !A.member()) { $('#euwin').close2(); A.gate({ reason: 'sign' }); return; }
    euBusy = true; euWS.err = ''; euWinTick();
    try { await store.post('eu', { act, c }); const L = Object.fromEntries(Object.entries(euL).filter(([, v]) => v[0] !== uid)); if (act === 'take') L[c] = [uid, Date.now()]; euL = L; if (euWS) euWS.sel = ''; if (act === 'take') { euBusy = false; if ($('#euwin')) $('#euwin').close2(); euWidget(); euDone(c); return; } }
    catch (z) { if (euWS) { euWS.err = ({ taken: T('Эту страну только что заняли. Выбери другую'), closed: T('Турнир уже начался, запись закрыта'), login: T('Сначала войди в игру'), name: T('Сначала выбери себе ник') })[z && z.message] || T('Не получилось. Попробуй ещё раз'); if (z && z.message === 'taken') euWS.sel = ''; } }
    euBusy = false; euWidget();
  }
  function euWin() {
    if ($('#euwin') || !euOpen()) return; closeMenus(); euWatch(); refreshNames(); const back = document.activeElement, el = document.createElement('div'); el.id = 'euwin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ewh');
    const d0 = new Date(EU_T0).toLocaleString(LOC, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    el.innerHTML = '<div class="ewmap"><iframe title="' + esc(T('Карта турнира')) + '" src="' + (window.PIXWAR_SITE ? '/' : '') + 'europe-map.html?l=' + LANG + '&v=' + encodeURIComponent(window.PIXWAR_BUILD || '') + '"></iframe><p class="ewld" role="status">' + spinHtml + esc(T('Загружаю карту…')) + '</p></div>' +
      '<div class="ewh"><div class="ewt1"><h2 id="ewh">' + esc(T('Битва за Европу')) + '</h2><p class="ewday">' + esc(d0.charAt(0).toUpperCase() + d0.slice(1)) + '</p></div><div class="ewc" role="timer" aria-label="' + esc(T('До начала турнира')) + '">' + '<div><b></b><span></span></div>'.repeat(4) + '</div><button type="button" class="ewx" data-ew="x" aria-label="' + esc(T('Закрыть')) + '">×</button></div>' +
      '<div class="ewz"><button type="button" data-ew="in" aria-label="' + esc(T('Приблизить')) + '">+</button><button type="button" data-ew="out" aria-label="' + esc(T('Отдалить')) + '">−</button><button type="button" class="s" data-ew="fit">' + esc(T('Вся карта')) + '</button></div><div class="ewk"><p class="ewg"></p><div class="ewb"></div></div>';
    // клавиатура работает и тогда, когда нажали на карту и фокус ушёл с кнопок
    const esc2 = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }; window.addEventListener('keydown', esc2, true);
    const close = el.close2 = () => { window.removeEventListener('keydown', esc2, true); el.remove(); euWS = null; if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
    euWS = { sel: '', list: false, err: '', key: '', ready: false, sent: '' };
    document.body.appendChild(el); euWinTick(); el.querySelector('.ewx').focus({ preventScroll: true }); setTimeout(() => { if (euWS && $('#euwin') === el && !euWS.ready) { el.querySelector('.ewld').textContent = T('Карта не загрузилась. Выбрать страну можно списком.'); euWS.list = true; euWinTick(); } }, 25000);
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Tab') { const L = [...el.querySelectorAll('button:not([disabled])')], i = L.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === L.length - 1) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } } });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ew]'); if (!b || b.disabled) return;
      const k = b.dataset.ew; if (k === 'x') close(); else if (k === 'in' || k === 'out') euwPost({ t: 'zoom', f: k === 'in' ? 1.6 : 0.625 }); else if (k === 'fit') euwPost({ t: 'fit' }); else if (k === 'no') { euWS.sel = ''; euWS.err = ''; } else if (k === 'list') { euWS.list = true; euWS.err = ''; } else if (k === 'map') euWS.list = false; else if (k === 'sel') { euWS.sel = b.dataset.c; euWS.list = false; euWinTick(); euwPost({ t: 'go', c: b.dataset.c }); }
      else if (k === 'take' && euWS.sel) euWinSend('take', euWS.sel); else if (k === 'leave') euWinSend('leave', ''); else if (k === 'info') { close(); euShow(false); } else if (k === 'intro') { close(); euFilm(false); } else if (k === 'rem') { close(); euCount(false); }
      euWinTick();
    });
  }
  // ---------- сама страница просмотра: движок карты турнира без сезона, базы и ходов ----------
  let evS = { l: {}, me: '', sel: '', top: 0, bottom: 0 }, evR = [];
  const evSend = m => { try { parent.postMessage({ pw: 1, ...m }, location.origin); } catch (e) { /* открыли саму страницу, а не в игре */ } };
  function evFly(x0, y0, x1, y1, pad, ms) { // прямоугольник карты — в середину места между шапкой и нижней карточкой
    const h = Math.max(120, CH - evS.top - evS.bottom), w = Math.max((x1 - x0) * pad, (y1 - y0) * pad * CW / h), u = w / CW; flyTo((x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - (evS.top + h / 2) * u, w, ms);
  }
  const evFit = ms => evFly(0, 0, W.W, W.H, 1.02, ms);
  function evGo(c) { const L = mainCells(c); if (!L.length) return; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const i of L) { const [x, y] = xyOf(i); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + S); y1 = Math.max(y1, y + S); } const m = Math.max(0, W.W / 9 - (x1 - x0)) / 2; evFly(x0 - m, y0, x1 + m, y1, 1.9, 700); }
  function evTap(px, py) {
    const j = cellAt(px, py), r = cv.fx.getBoundingClientRect(); let c = j >= 0 && land(own[j]) ? own[j] : 0, bd = 20;
    // маленькую страну ищем рядом с пальцем
    if (!c || cellsOf[c].length > 700) for (const L of labels) if (L.main && cellsOf[L.c].length < 700) { const d = Math.hypot(sx(L.x) + r.left - px, sy(L.y) + r.top - py) - Math.sqrt(cellsOf[L.c].length) * S * k() / 2; if (d < bd) { bd = d; c = L.c; } }
    evSend({ t: 'tap', c: c ? C[c].id : '' });
  }
  // ник под названием занятой страны; названия не видно — золотая точка на её месте
  function evMarks(g, kp, boxes) {
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [id, nm] of Object.entries(evS.l)) {
      const c = C.findIndex(x => x && x.id === id); if (c < 1) continue; const mine = id === evS.me; let q = null; for (const l of labLog || []) if (l[0] === c && (!q || l[2] > q[2])) q = l;
      if (q) {
        const fs = Math.max(11, Math.min(14, q[2] * 0.7)), txt = nm.length > 16 ? nm.slice(0, 15) + '…' : nm; g.font = '600 ' + fs.toFixed(1) + 'px "Golos Text", system-ui, sans-serif';
        const w = g.measureText(txt).width + fs + 13, h = fs + 8, x = q[3] - w / 2, y = q[1][3] + 1; boxes.push([x, y, x + w, y + h]);
        g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fillStyle = mine ? '#F2B632' : 'rgba(246,247,243,.95)'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#1D2224'; g.stroke(); evMan(g, x + 7 + fs * 0.35, y + h / 2, fs * 0.42, mine ? '#1D2224' : '#B47A10'); g.fillStyle = '#1D2224'; g.textAlign = 'left'; g.fillText(txt, x + 9 + fs * 0.85, y + h / 2 + 0.5); g.textAlign = 'center';
      } else { const L = labels.find(z => z.c === c && z.main); if (!L) continue; const x = sx(L.x), y = sy(L.y); if (x < 0 || y < 0 || x > CW || y > CH) continue; g.beginPath(); g.arc(x, y, 7.5, 0, 6.29); g.fillStyle = mine ? '#F2B632' : '#F6F7F3'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#1D2224'; g.stroke(); evMan(g, x, y, 4, mine ? '#1D2224' : '#B47A10'); boxes.push([x - 8, y - 8, x + 8, y + 8]); }
    }
    g.restore();
  }
  // края карты уходят в темноту, а не обрываются
  function evFade(g) {
    const x0 = sx(0), y0 = sy(0), x1 = sx(W.W), y1 = sy(W.H), d = (x1 - x0) * 0.025, c = a => 'rgba(10,20,40,' + a + ')';
    for (const [ax, ay, bx, by, x, y, w, h] of [[x0, 0, x0 + d, 0, x0 - 1, y0, d + 1, y1 - y0], [x1, 0, x1 - d, 0, x1 - d, y0, d + 1, y1 - y0], [0, y0, 0, y0 + d, x0, y0 - 1, x1 - x0, d + 1], [0, y1, 0, y1 - d, x0, y1 - d, x1 - x0, d + 1]]) { const q = g.createLinearGradient(ax, ay, bx, by); q.addColorStop(0, c(1)); q.addColorStop(1, c(0)); g.fillStyle = q; g.fillRect(x, y, w, h); }
  }
  function evMan(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y - r * 0.45, r * 0.5, 0, 6.29); g.fill(); g.beginPath(); g.arc(x, y + r * 0.95, r * 0.9, Math.PI, 0); g.fill(); }
  function euViewPage() {
    stage.classList.add('eum', 'euview'); $('#load').hidden = true; focus = false; focusTick(true); evFit(0);
    let first = true; new ResizeObserver(() => { resize(); evFit(0); }).observe(stage);
    addEventListener('message', e => {
      const d = e.data; if (e.origin !== location.origin || e.source !== parent || !d || d.pw !== 1) return;
      if (d.t === 'set') {
        const n = evS.top !== d.top || evS.bottom !== d.bottom, c = C.findIndex(x => x && x.id === (d.sel || d.me)); evS = { l: d.l || {}, me: d.me || '', sel: d.sel || '', top: d.top | 0, bottom: d.bottom | 0 };
        evR = [[0, 0, CW, evS.top], [0, CH - evS.bottom, CW, CH]]; me = Math.max(0, c); myDirty = true; focusTick(true); if (first) { first = false; evFit(0); } else if (n) vecDirty = true; req();
      } else if (d.t === 'zoom') { const w = view.w / d.f, u = w / CW, y = evS.top + (CH - evS.top - evS.bottom) / 2; flyTo(view.x + view.w / 2 - w / 2, view.y + y * view.w / CW - y * u, w, 260); }
      else if (d.t === 'fit') evFit(500); else if (d.t === 'go') { const c = C.findIndex(x => x && x.id === d.c); if (c > 0) evGo(c); }
    });
    // клавиши самой игры здесь не нужны: Escape закрывает карту, остальное гасим
    addEventListener('keydown', e => { e.stopImmediatePropagation(); if (e.key === 'Escape') evSend({ t: 'esc' }); }, true);
    try { document.fonts.ready.then(() => { vecDirty = true; req(); }); } catch (e) { /* */ }
    requestAnimationFrame(() => requestAnimationFrame(() => evSend({ t: 'ready' })));
  }
  // «Вы записались как …»: окно сразу после выбора страны, с отсчётом до старта
  function euDone(c, more) {
    if (!euOpen()) return; $('#eudone')?.close2(); closeMenus(); jingle('city-won');
    const back = document.activeElement, el = document.createElement('div'), nm = euName(c); el.id = 'eudone'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'edh');
    const d0 = new Date(EU_T0).toLocaleString(LOC, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    el.innerHTML = '<div class="ewk"><button type="button" class="ewx" data-ed="x" aria-label="' + esc(T('Закрыть')) + '">×</button><p class="edk">' + esc(T('Битва за Европу')) + '</p><div class="edm"><canvas aria-hidden="true"></canvas><span class="edf">' + euFlag(c, 40) + '</span></div>' +
      '<h2 id="edh"><small>' + esc(T('Вы записались как')) + '</small> <b' + (nm.length > 14 ? ' class="s"' : '') + '>' + esc(nm) + '</b></h2><p class="edt">' + esc(T('До начала турнира осталось')) + '</p><div class="ewc" role="timer" aria-label="' + esc(T('До начала турнира осталось')) + '">' + '<div><b></b><span></span></div>'.repeat(4) + '</div>' +
      '<p class="ewday">' + esc(T('Старт: ') + d0) + '</p><div class="edb"><button type="button" class="gold" data-ed="x">' + esc(T('К карте')) + '</button><button type="button" class="lnk" data-ed="map">' + esc(T('Сменить страну')) + '</button></div></div>';
    const tick = () => { if (!euOpen()) return close(); euwCount(el); }, iv = setInterval(tick, 500);
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }; window.addEventListener('keydown', key, true);
    const close = el.close2 = () => { clearInterval(iv); window.removeEventListener('keydown', key, true); el.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); if (more) { more = false; setTimeout(newsAuto, 500); } };
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Tab') { const L = [...el.querySelectorAll('button')], i = L.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === L.length - 1) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } } });
    el.addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (e.target === el || b && b.dataset.ed === 'x') close(); else if (b) { close(); euWin(); } });
    document.body.appendChild(el); euwCount(el); el.querySelector('.gold').focus({ preventScroll: true });
    // страна крупно на ночной карте: золотая с белым краем, соседи тёмные
    euInLoad().then(M => {
      const cv = el.querySelector('canvas'); if (!M || !cv) { el.querySelector('.edm').classList.add('no'); return; } const n = EU_POS.split(' ').findIndex(q => q.slice(0, 3) === c) + 1, a = M.a, w = M.w, h = M.h, B = new Map(), seen = new Uint8Array(a.length); let big = null;
      // самый большой кусок страны, чтобы острова не отодвигали её от середины
      for (let i = 0; i < a.length; i++) if (a[i] === n && !seen[i]) { const q = [i]; seen[i] = 1; let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let k = 0; k < q.length; k++) { const j = q[k], x = j % w, y = j / w | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const z of [j - 1, j + 1, j - w, j + w]) if (z >= 0 && z < a.length && a[z] === n && !seen[z]) { seen[z] = 1; q.push(z); } } if (!big || q.length > big[0]) big = [q.length, x0, x1, y0, y1]; }
      if (!big) { el.querySelector('.edm').classList.add('no'); return; }
      const W = 480, H = 200, sw = Math.min(w, Math.max(48, (big[2] - big[1] + 1) * 1.7, (big[4] - big[3] + 1) * 1.35 * W / H)), k = sw / W, cx = (big[1] + big[2] + 1) / 2, cy = (big[3] + big[4] + 1) / 2, fit = (v, m) => Math.max(0, Math.min(m, v)), ox = fit(cx - sw / 2, w - sw), oy = fit(cy - sw * H / W / 2, h - sw * H / W), bh = (big[4] - big[3] + 1) / k, fl = el.querySelector('.edf'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'), im = g.createImageData(W, H), px = new Uint32Array(im.data.buffer), at = (x, y) => { x = Math.floor(ox + x * k); y = Math.floor(oy + y * k); return x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]; }, hex = (r, q, b) => (255 << 24 | b << 16 | q << 8 | r) >>> 0, SEA = hex(10, 20, 40), GOLD = hex(242, 182, 50), LAND = hex(52, 70, 112), FAR = hex(20, 32, 58), EDGE = hex(14, 22, 44), COAST = hex(130, 160, 214), WHITE = hex(255, 255, 255);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = at(x, y), N = [at(x + 2, y), at(x - 2, y), at(x, y + 2), at(x, y - 2)], out = N.some(q => q !== v); px[y * W + x] = v === n ? out ? WHITE : GOLD : !v ? SEA : v === 255 ? FAR : out ? N.includes(0) ? COAST : EDGE : LAND; }
      g.putImageData(im, 0, 0);
      // флаг в середине страны, а у маленькой над ней, чтобы не закрывал
      fl.style.left = (cx - ox) / k / W * 100 + '%'; fl.style.top = Math.max(18, ((cy - oy) / k - (bh < 95 || (big[2] - big[1] + 1) / k < 120 ? bh / 2 + 34 : 0)) / H * 100) + '%';
    });
  }
  setInterval(() => { try { euWidget(); } catch (e) { /* виджет не должен мешать игре */ } }, 1000);
  let euRl = 0; const once = k => v => { try { if (v) localStorage.setItem(k, '1'); return localStorage.getItem(k) === '1'; } catch (e) { return true; } }, seenB = once('pixwar-eu-go'), seenE = once('pixwar-eu-end');
  function euTick() {
    // пришло время турнира или он закончился: вкладка сама переходит на нужную карту (вразброс, чтобы не все сразу)
    if (LIVE && euNow() !== EUM && !euRl && !/[?&]world=1/.test(location.search)) { euRl = 1; try { flushTurns(); } catch (e) { /* */ } setTimeout(() => location.reload(), EU_LH ? 500 : 1500 + Math.random() * 12000); }
    euWatch(); const mb = $('#eumenu'); if (mb) mb.hidden = !(euOn() || EUM || euHall);
    if (EUM && me && !seenB() && !sealed && $('#news').hidden && $('#start').hidden && $('#away').hidden && $('#onb').hidden && !crBusy() && !panel) { seenB(1); euShow(false); return; }
    if (!EUM && euHall && Date.now() > EU_T1 && !seenE() && $('#news').hidden && $('#start').hidden && $('#away').hidden && !crBusy() && !CER && !panel) { seenE(1); euShow(false); return; }
    const free = $('#news').hidden && $('#start').hidden && $('#away').hidden && $('#onb').hidden && !crBusy() && !CR && !CER && !panel && !rushLeft() && !document.querySelector('#pwbuy,#euwin,#eudone,#eucd,#giftbox,#sendbox,#quiz:not([hidden]),#eurem') && !(typeof OPN !== 'undefined' && OPN) && (!!me || !seasonActive());
    if (free && euOpen() && !trDone) euInLoad(); euEnter(free);
  }
  function showNews(list) {
    const ov = $('#news'); if (!ov || !list.length) return;
    const tx = n => n[LANG] || n.ru || n.en;
    ov.innerHTML = '<div class="nwcard" role="dialog" aria-modal="true" aria-labelledby="nwh"><p class="nwk">' + esc(T('Приказ по штабу')) + '</p><h2 id="nwh">' + esc(T('Что нового')) + '</h2>' +
      list.map(n => { const t = tx(n); return '<section><p class="nwv">' + (n.v ? esc(T('Версия ')) + esc(n.v) + ' · ' : '') + (n.date ? dmy(Date.parse(n.date)) : '') + '</p>' + (t.title ? '<h3>' + esc(t.title) + '</h3>' : '') + '<ul>' + (t.items || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></section>'; }).join('') +
      '<button type="button" class="btn gold" data-x="newsok">' + esc(T('Понятно')) + '</button></div>';
    ov.hidden = false; newsMark();
    setTimeout(() => { const b = ov.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, 50);
  }
  function closeNews() { const ov = $('#news'), more = loreOpen; loreOpen = false; euV = ''; if (ov) { ov.hidden = true; ov.innerHTML = ''; } if (more) setTimeout(newsAuto, 500); }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-x="lore"]')) loreShow(false); if (e.target.closest && e.target.closest('[data-x="lore2"]')) lore2Show(false); if (e.target.closest && e.target.closest('[data-x="eu"]')) euShow(false); });
  $('#news').addEventListener('click', e => { if (e.target.id === 'news' || e.target.closest('[data-x="newsok"]')) closeNews(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#news').hidden) { e.stopImmediatePropagation(); closeNews(); } }, true);
  function clearTarget(disarm=true){
    targetCell=null;vecDirty=true;$('#target').hidden=true;stage.classList.remove('aiming');
    if(disarm){
      bombArmed=false;markArmed='';cv.fx.style.cursor='';$('#bomb').setAttribute('aria-pressed','false');
      $('#zmark').setAttribute('aria-pressed','false');
    }
    if(W)req();
  }
  function gotoCell(i,remember=true){
    if(!W||!(i>=0&&i<own.length))return;
    if(remember){camStack.push({...view});if(camStack.length>12)camStack.shift()}
    panel=null;renderPanel();closeMenus();$('#legend').open=false;$('#away').hidden=true;
    const [x,y]=xyOf(i),w=Math.max(W.W/160,Math.min(W.W,CW*S/30));
    flyTo(x+S/2-w/2,y+S/2-w*CH/CW*(CW<=760?.39:.44),w,310);
    tacticalStatus();
  }
  // ---------- первые 30 секунд: камера к границе, мигают клетки, которые можно взять ----------
  const ONB_KEY = 'pixwar-onb';
  let onb = null;
  const onbDone = () => { try { return localStorage.getItem(ONB_KEY) === '1'; } catch (e) { return false; } };
  const onbCount = () => st && st.stats ? st.stats.hits || 0 : 0;
  function onbHint(txt, ms) {
    const el = $('#onb'); if (!el) return;
    el.textContent = txt; el.hidden = !txt;
    clearTimeout(onbHint.t); if (ms) onbHint.t = setTimeout(() => { el.hidden = true; }, ms);
  }
  function onbStart() {
    if (onb || onbDone() || !me || !st || lapse || (LIVE && (!canWrite || !seasonActive()))) return;
    if (myDirty) buildMine();
    const list = myFront.filter(i => !mayPaint(me, i));
    if (!list.length) return;
    // первая цель — самая лёгкая клетка у границы: один удар — и она твоя
    list.sort((a, b) => (hpOf(a) - dmgOf(a)) - (hpOf(b) - dmgOf(b)) || a - b);
    onb = { base: onbCount(), n: 0 };
    setTimeout(() => { if (onb) { gotoCell(list[0], false); req(); } }, 950);
    onbHint(T('Нажми на светящуюся клетку — она станет твоей'));
  }
  function onbTick() {
    if (!onb) return;
    if (!me || !st) { onb = null; onbHint(''); return; }
    const n = onbCount() - onb.base;
    if (n === onb.n) return;
    onb.n = n;
    if (n >= 3) {
      onb = null; try { localStorage.setItem(ONB_KEY, '1'); } catch (e) { /* */ }
      onbHint(T('Отлично, ты в игре! Правила и советы — в Штабе.'), 6000); req();
    } else onbHint(T('Есть! Ещё ') + (3 - n) + ' ' + plural(3 - n, T('клетка'), T('клетки'), T('клеток')) + T(' — бери соседние светящиеся'));
  }
  function drawOnb(g, kk, t) {
    if (!onb || !me) return;
    const a = calmMotion ? 0.8 : 0.55 + 0.45 * Math.sin(t / 220);
    g.save();
    for (const i of myFront) {
      if (!inView(i) || mayPaint(me, i)) continue;
      const [x, y] = xyOf(i);
      g.fillStyle = 'rgba(255,214,90,' + (0.25 + 0.35 * a).toFixed(3) + ')'; g.fillRect(x, y, S, S);
      g.lineWidth = (1.5 + 2 * a) / kk; g.strokeStyle = 'rgba(214,150,20,' + (0.6 + 0.4 * a).toFixed(3) + ')'; g.strokeRect(x, y, S, S);
    }
    g.restore();
    if (!calmMotion) req();
  }
  function goFront(){
    if(!me||lapse)return;
    if(myDirty)buildMine();
    const around=myFront.filter(i=>!(bombArmed?canPaint(me,i):mayPaint(me,i))&&(!bombArmed||splash(i,me).length));
    if(!around.length){if(outOf(me)?.out||freeSwap())showOutPopup(me);else toast(bombArmed?T('Рядом с твоей границей бомбить некого'):T('Нет доступных клеток'),true);return}
    const priority=j=>(orig[j]===me?100:0)+(capZone.has(j)?10:0)+(dmgOf(j)?5:0)-(hpOf(j)-dmgOf(j))+(nbs(j).some(i=>own[i]===me)?2:0);
    around.sort((a,b)=>priority(b)-priority(a)||a-b);
    const j=around[frontPos%around.length];frontPos+=Math.max(1,Math.floor(around.length/13));
    gotoCell(j);inspectCell(j);
  }
  function drawSelection(g,kk){
    if(!targetCell)return;
    const a=targetCell;
    g.save();
    for(const i of a.list.length?a.list:[a.i]){
      const [x,y]=xyOf(i);g.fillStyle='rgba(255,230,127,.32)';g.fillRect(x,y,S,S);
      g.lineWidth=4/kk;g.strokeStyle='white';g.strokeRect(x,y,S,S);
      g.strokeStyle=i===a.i?'#152b44':'#b7351c';g.lineWidth=2/kk;g.strokeRect(x,y,S,S);
    }
    g.restore();
  }
  function inspectCell(i){
    if(!me||i<0||i>=own.length||lapse)return;
    if(!$('#toast').classList.contains('bad'))$('#toast').hidden=true;
    const v=own[i],area=bombArmed,why=area?canPaint(me,i):mayPaint(me,i),list=why?[]:area?splash(i,me):[i],z=capZone.get(i);
    if(area||(!lookMode&&(!LIVE||canWrite))){
      clearTarget(false);$('#tip').hidden=true;
      targetCell={i,list,sig:areaSignature(list),area,quick:true};
      return;
    }
    const info=land(v)?[C[v].n,capCoreSet.has(i)?T('столица'):cityHP.has(i)?T('город'):fortified(i)?T('укреплено'):orig[i]===v?T('родина'):T('занята'), (hpOf(i)-dmgOf(i))+' / '+hpOf(i)]:[v===WATER?T('Море'):T('Вне игры')];
    const valid=list.length&&(!LIVE||canWrite&&seasonActive())&&!st.season.over;
    const desc=[];
    if(why)desc.push(why==='own'?T('Твоя клетка'):dropWhy(me,why)||WHY[why]);
    if(land(v)){
      if(orig[i]!==v)desc.push(T('На старте — ')+C[orig[i]].n);
      if(z)desc.push(z.n+T(' · твоих ')+z.zone.filter(j=>own[j]===me).length+T(' из ')+z.zone.length+T(' · нужно ')+(Math.floor(z.zone.length/2)+1)+T(' и город'));
      if(dmgOf(i))desc.push(T('Ремонт в ')+new Date(dmgT[i]+HP_REST).toLocaleTimeString(LOC));
      if(!why&&!z&&!dmgOf(i))desc.push(hpOf(i)>1?T('Один удар убавит прочность на 1'):T('Хватит одного удара'));
    }
    const route=portOf.get(i);
    targetCell={i,list,sig:areaSignature(list),area};$('#tip').hidden=true;
    const txt=hpOf(i)-dmgOf(i)>1?T('Ударить · 1 энергия'):T('Занять · 1 энергия');
    const el=$('#target');el.innerHTML='<div class="trow"><strong>'+esc(info.join(' · '))+'</strong><button type="button" class="xycp" data-xy="'+xyOfCell(i)+'" aria-label="'+T('Скопировать координаты')+' '+xyOfCell(i)+'">'+xyOfCell(i)+SVG_COPY+T('</strong><button class="xbtn" data-act="clear" aria-label="Отменить">×</button></div><div class="desc">').replace('</strong>','</button>')+esc(desc.filter(Boolean).join(' · '))+'</div>'+
    (route?'<div class="route">'+route.map(l=>'<button data-jump="'+l.to.cells[0]+'">↗ '+esc(l.r.n||T('Переправа'))+'</button>').join('')+'</div>':'')+
    (valid?'<button class="btn gold" data-act="confirm">'+txt+'</button>':'');
    el.hidden=false;vecDirty=true;stage.classList.add('aiming');req();
  }
  function tacticalStatus(){
    const node=$('#tactics');
    node.hidden=!me||!!lapse||!st||!$('#start').hidden;
    if(node.hidden){stage.classList.remove('hasord');return}
    $('#inspect').setAttribute('aria-pressed',String(lookMode));
    $('#inspect').textContent=lookMode?T('Осмотр'):T('Быстрый ход');
    $('#goPrev').disabled=!camStack.length;
    const h=homeIdx()||me,o=outOf(h),m=outOf(me),t=seasonT();
    const lines=[LIVE?(!navigator.onLine?T('Нет связи'):unsaved()?T('Сохраняем…'):!canWrite?T('Наблюдение'):netState):(st.practice?T('Тренировка · ∞'):T('Локально · боты'))];
    if((sealed||st.season.over)&&!pauseInfo())lines.push(T('Сезон окончен')); // в перерыве об этом уже говорит плашка с отсчётом
    else if(capitSince.has(me))lines.push(T('Капитуляция через ')+Math.max(0,Math.ceil((capitSince.get(me)+CAPIT_WAIT-t)/1000))+T(' с'));
    else if(backBy[me])lines.push(T('Удержи ')+cellsOf[me].length+'/'+goal(me)+' '+untilTxt(backBy[me]));
    else if(m)lines.push((m.out?T('Пауза '):T('Высадка '))+untilTxt(m.until));
    else if(capFall[me])lines.push(T('Столица пала'));
    else if(capOf[me]?.foe)lines.push(T('У столицы враг'));
    else if(!homeN[me])lines.push(dropOn()&&dropLeft(me)?T('Высадка домой через ')+dropMs(me):T('Доступна высадка домой'));
    $('#linkState').textContent=lines.join(' · ');
    $('#linkState').classList.toggle('danger',lines.length>1||LIVE&&!navigator.onLine);
    const fs=!!m&&(m.out||LIVE&&freeSwap());$('#orders').hidden=!(fs||h!==me);
    const ord=h!==me&&!o?.out?T('<button data-x="goback">Вернуться · ')+esc(C[h].n)+'</button>':fs?T('<button data-x="swap">Сменить команду</button>'):o?T('Родина откроется ')+hhmm(o.until):'';
    if(!$('#orders').hidden&&$('#orders').innerHTML!==ord)$('#orders').innerHTML=ord;
    stage.classList.toggle('hasord',!$('#orders').hidden);
  }
  function compareView(c){
    const p=compareId;
    return (p&&p!==c?T('<div class="rw"><span>Для сравнения · ')+esc(C[p].n)+'</span><b>'+fmt(cellsOf[p].length)+' · '+(LIVE?teamOf(p)+T(' игр.'):nbr[p].size+T(' сосед.'))+'</b></div>':'')+
      '<button class="textlink" data-act="compare">'+(p===c?T('Снять выбор'):T('Сравнить с другой страной'))+'</button>';
  }
  function toolsView(){
    let h='';
    const A=window.PIXWAR_SITE&&window.PIXWAR_AUTH;
    if(A&&LIVE&&uid){
      h+='<div class="box acct"><h3>'+esc(T('Аккаунт'))+'</h3><div class="rw"><span>'+esc(T('Ник'))+'</span><b>'+esc(A.name()||T('не выбран'))+'</b></div>'+
        '<div class="rw"><span>'+esc(T('Вход'))+'</span><span>'+esc(A.isAnon()?T('без регистрации — прогресс в этом браузере'):[A.hasGoogle&&A.hasGoogle()?'Google · '+A.email():'',A.hasDiscord&&A.hasDiscord()?'Discord · '+A.discordName():''].filter(Boolean).join(' · '))+'</span></div>'+
        '<div class="row"><button type="button" class="btn" data-x="acname">'+esc(T('Сменить ник'))+'</button>'+
        (A.hasGoogle&&!A.hasGoogle()?'<button type="button" class="btn'+(A.isAnon()?' gold':'')+'" data-x="acgoogle">'+esc(T('Войти через Google'))+'</button>':'')+
        (A.discordOn&&A.discordOn()&&!A.hasDiscord()?'<button type="button" class="btn'+(A.isAnon()?' gold':'')+'" data-x="acdiscord">'+esc(T('Войти через Discord'))+'</button>':'')+
        (!A.isAnon()?'<button type="button" class="btn" data-x="acout">'+esc(T('Выйти'))+'</button>':'')+'</div>'+
        (A.isAnon()?'<p class="mute" style="margin:6px 0 0;font-size:12.5px">'+esc(T('Без входа можно только смотреть. Войди через Google или Discord, чтобы красить клетки и записываться за страну.'))+'</p>':'')+'</div>';
    }
    if(me){
      const c=capOf[me],idx=ranking().indexOf(me),ahead=ranking()[idx-1];
      h+='<div class="box"><h3>'+esc(C[me].n)+T('</h3><div>Дома ')+fmt(homeN[me])+T(' из ')+fmt(start0[me])+(ahead?T(' · для обгона «')+esc(C[ahead].n)+T('» ещё ')+fmt(cellsOf[ahead].length-cellsOf[me].length+1):T(' · первое место'))+'</div>'+(pctLim(me)>1?'<div class="warn">'+T('Капитуляция — если останется меньше ')+fmt(pctLim(me))+' '+plural(pctLim(me),T('клетки'),T('клеток'),T('клеток'))+'</div>':'')+
      (c?'<button class="btn" data-jump="'+c.core+T('">Столица · ')+esc(c.n)+' · '+(c.zone.length-c.foe)+'/'+c.zone.length+'</button>':'')+
      T('<button class="btn" data-act="front">К следующей цели</button>')+
      (LIVE&&myTier()>=4&&window.PIXWAR_DISCORD?'<button type="button" class="btn" data-x="rally">'+esc(rallyUsed()?T('«Сбор!» уже был сегодня'):T('📣 Сбор! Позвать страну в Discord'))+'</button>':'')+
      (window.PIXWAR_DISCORD&&window.PIXWAR_DISCORD.invite?'<a class="btn" href="'+esc(window.PIXWAR_DISCORD.invite)+'" target="_blank" rel="noopener">'+esc(T('Discord игры: ветка твоей страны и тревоги'))+'</a>':'')+
      (LIVE?'<button type="button" class="btn gold" data-x="invite">'+esc(T('Пригласить друга'))+'</button>':'')+'</div>';
      const choices=[...marks].filter(([pid,m])=>markValid(pid,m)&&m.c===C[me].id);
      if(choices.length)h+=T('<div class="box"><h3>Метки команды</h3>')+choices.map(([,m])=>'<button class="btn" data-jump="'+m.i+'">'+(m.k==='a'?T('Атака'):T('Защита'))+' · '+esc(publicName(m.u))+' ↗</button>').join('')+'</div>';
      const until=(LIVE?season.start:st.season.start)+(LIVE?closedAt:SEASON);
      h+=(EUM?'<div class="box"><h3>'+esc(T('Битва за Европу')):T('<div class="box"><h3>Сезон ')+st.season.n)+T('</h3><div>Конец · ')+new Date(until).toLocaleString(LOC)+'</div><div>'+(LIVE?T('В команде ')+teamOf(me)+(playersNow(me)>1?T(' · сейчас на карте ')+playersNow(me):'')+' · ':'')+T('Боты · ')+botsNow(me,Date.now())+'</div>'+(LIVE?'<div>'+crowdTxt()+'</div><div>'+totalsTxt()+'</div>':'')+'</div>';
    }
    h+='<div class="box"><h3>'+(LANG==='en'?'Language · Язык':'Язык · Language')+'</h3><div class="langseg" role="group" aria-label="Language"><button type="button" class="btn" data-lang="ru" lang="ru" aria-pressed="'+(LANG==='ru')+'">Русский</button><button type="button" class="btn" data-lang="en" lang="en" aria-pressed="'+(LANG==='en')+'">English</button></div></div>';
    h+=T('<div class="box"><h3>Таймлапс</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Вся война сезона за минуту — удобно записать для TikTok и Reels.</p><button class="btn gold" data-open="lapse">Открыть таймлапс</button></div>');
    h+=T('<div class="box"><h3>Слои карты</h3>')+Object.keys(layers).map(k=>'<label class="layer"><input type="checkbox" data-layer="'+k+'" '+(layers[k]?'checked':'')+'>'+layerText[k]+'</label>').join('')+'</div>';
    if(NEWS.length)h+='<button class="btn" data-x="news">'+esc(T('Что нового'))+'</button>';
    h+=T('<button class="btn" data-open="rules">Как играть</button><button class="btn" data-open="legend">Условные знаки</button>');
    if(!LIVE&&me)h+='<button class="btn" data-act="practice">'+(unl()?T('Выключить тренировку'):T('Тренировка · безлимит'))+T('</button><button class="btn" data-x="reset">Начать заново</button>');
    if(LIVE)h+=(amOwner?T('<button class="btn" data-open="admin">Управление сезоном</button>'):'');
    if(sealed||st?.season.over)h+=T('<button class="btn" data-act="results">Итоги сезона</button>');
    return h;
  }
  function rulesView(){
    const sections=[
      [T('Первые три действия'),[T('Выбери страну и подтверди решение. Она останется твоей до конца семидневного сезона.'),PHN()?T('Нажми «Ко мне», и карта покажет твою страну. Точками отмечены клетки, которые можно закрасить: они рядом с твоей землёй или на другом конце морского пути.'):T('Нажми «К фронту». Точками отмечены клетки, которые можно закрасить: они рядом с твоей землёй или на другом конце морского пути. Если карта далеко, первое нажатие её приблизит.'),PHN()?T('Нажатие на клетку сразу бьёт по ней и стоит 1 энергию. Бомба взрывается сразу, как нажмёшь на цель. Чтобы её отменить, нажми на кнопку бомбы ещё раз.'):T('В режиме «Быстрый ход» нажатие на клетку сразу бьёт по ней и стоит 1 энергию. Чтобы сначала посмотреть на клетку, включи «Осмотр» (клавиша I). Бомба в обоих режимах взрывается сразу, как нажмёшь на цель. Чтобы её отменить, нажми на кнопку бомбы ещё раз или Esc.')]],
      [T('Земля, города и порты'),[T('Сколько ударов нужно, чтобы взять клетку: обычную захваченную — один, родную или ту, которую держат больше суток, — два, город — три, столицу — пять. Удары союзников складываются. Если минуту никто не бьёт, клетка восстанавливается.'),T('Маленькую страну труднее взять. Если на старте у неё меньше 20 клеток, на её родную землю, города и столицу нужно в 3 раза больше ударов, а если от 20 до 49 клеток, то в 2 раза. На земле, которую она захватила, всё как обычно.'),T('Большие страны, наоборот, слабее. У России, Канады, США, Китая и Казахстана обычная клетка земли берётся с одного удара. Города и столицы держатся как у всех: три и пять ударов.'),T('Чтобы переправиться через море, держи хотя бы одну клетку порта. Нажми на порт в режиме осмотра, и карта покажет другой берег.'),T('Бомба бьёт по чужим клеткам в квадрате 3×3, но не через воду. Клетка в центре должна стоять вплотную к твоей земле. Твои клетки не пострадают.'),T('Серая земля вне игры: её нельзя закрасить. Со второго сезона это и арктические острова России, Канады и Норвегии.'),T('Котёл: если окружить чужой участок до 15 клеток, он станет твоим. На земле больших стран — до 30 клеток: это Россия, Канада, США, Китай, Австралия, Бразилия и Казахстан. Участок не сдастся, если в нём есть столица или порт, через который он связан со своими. Море и серая земля тоже замыкают кольцо.'),T('Если захваченный участок отрезали от твоей страны, он мигает красным и над ним идёт отсчёт. У тебя 60 секунд, чтобы к нему пробиться. Не получилось — участок до 50 клеток достанется тому, кто его окружил, а если рядом стоят хозяева этой земли, вернётся им. Кусок твоей родной земли до 15 клеток (у больших стран до 30), который окружили враги, через 60 секунд заберёт тот, у кого вокруг больше всего клеток. Не пропадут самый большой кусок на каждом острове или материке, участок со столицей и участок, связанный со своими через порт.')]],
      [T('Безлимит и набеги'),[T('Купленный безлимит включаешь сам. За одно включение идёт до 3 минут подряд. Если включить ещё раз, пока он идёт, время сложится. Бесплатную минуту безлимита по-прежнему дают за каждые 15 минут игры.'),T('Купленный набег: выбери страну, и через минуту боты её соседей отрежут край границы, от 20 до 60 клеток. Если она граничит с тобой, земля достанется твоей стране. Города и столицу боты не трогают.'),T('На одну страну набег можно купить раз в час. Страны меньше 150 клеток под защитой, в последние 6 часов сезона набегов нет. Если игроки страны в бою, набег приходит на их фронт, и его можно отбить за опыт.')]],
      [T('Звания'),[T('Звания за игру: Ефрейтор, Сержант, Лейтенант, Полковник и Генерал. Их дают за опыт, набранный за последние 30 дней: 300, 1 000, 2 200, 3 800 и 5 500. Чем выше звание, тем больше запас энергии и тем быстрее она копится. Ещё звания дают бомбы, метки для союзников и кнопку «Сбор!». Подробнее в «Бустах».'),T('Донатные звания: Сторонник, Знаменосец, Покровитель, Меценат и Основатель. Они действуют 30 дней. Их бонусы к энергии и бомбам прибавляются ко всему, что ты заработал игрой, даже если там уже максимум.'),T('Генералы сезона попадают в титры таймлапса отдельной строкой.')]],
      [T('Штурм'),[T('Каждый день с 20:00 до 20:30 по Москве (17:00–17:30 UTC) идёт штурм: опыта за клетки вдвое больше, прибавка в дневной лимит не входит, а ударов на любую клетку нужно вдвое меньше. За час до начала появляется отсчёт.')]],
      [T('Столицы и защита'),[T('Чтобы взять столицу, захвати сам город и больше половины родных клеток вокруг него, в квадрате 7×7. Держать их должна одна страна. Пока столица твоя, её боты стоят. За каждую из первых трёх столиц твоя энергия копится на 10% быстрее.'),T('Если столицу отобьют, её боты снова вступят в бой. У страны с выходом к океану боты на 10% сильнее, Каспийское море не считается.'),LIVE?T('Боты отбивают землю своей страны и мстят тем, кто её отнял. Вечером по времени своей страны они активнее.'):T('В локальной игре боты могут расширяться. После долгого отсутствия моделируется до 20 минут пропущенных ходов.')]],
      [T('Набеги и события'),[T('Столица соседа рядом с тобой иногда слабеет на 5 минут: это «Операция». Дорога к ней и клетки вокруг отмечены синим и берутся с одного удара, а на сам город нужно вдвое меньше ударов. Возьми город и больше половины зоны, и получишь ящик, жетоны и +40 опыта.'),T('Соседи помнят обиды. Отнял у бота 25 клеток — через 10–20 минут он придёт мстить, в полтора раза сильнее обычного. А набеги целятся туда, где твоя граница тоньше всего. Всё это делают только страны, за которые последние 12 часов никто не играл.'),T('Раз в 10–15 минут, пока кто-то играет, рядом с игроками случается большое событие: десант, метеорит, золотая лихорадка, охота или война ботов. О начале предупреждаем за минуту.'),T('Десант: враг высаживается в тылу твоей страны. Выбей его за 5 минут — получишь +20 опыта и ящик. Не успеешь — он пробьёт коридор к своим и останется.'),T('Иногда только тебе приходит событие с выбором: история с риском или вопрос по географии. Первое на 3–7-й минуте игры, дальше раз в 15–30 минут, до восьми в день. Шансы видны заранее. Можно выиграть энергию, бомбу, щит или ускорение, а можно что-то потерять. Не ответишь за 30 секунд — ничего не изменится.'),T('До двух раз в день решает вся страна: 60 секунд на голосование, победит вариант с большинством голосов. При удаче страна забирает землю соседа, при провале теряет до 15% своей. Столицу так не потерять, а потерянные клетки 10 минут берутся с одного удара. Голосуют те, кто взял 20 клеток за сезон.'),T('Купленные бомбы и бомбы из обоза в событиях не отнимаются.'),T('Не заходил три часа — первые 10 минут после первого удара идёт «Реванш»: опыт вдвойне, до 150 сверху в день.'),T('Когда ты играешь, соседи-боты иногда нападают. За 30 секунд до удара появляется предупреждение, участок отмечен на карте. Каждый игрок может укрепить несколько клеток. А если вместе взять место сбора врага до удара, набега не будет.'),T('Набег идёт около минуты и берёт не больше 5% земли страны, а городов и столицу не трогает. Потом боты выдыхаются, и две минуты их граница вдвое слабее: верни своё и бей в ответ. Отбитый набег даёт опыт и жетоны каждому участнику, а каждый третий подряд — ещё и ящик.'),T('Чем больше игроков бьётся рядом, тем сильнее набег. У большой страны может быть до восьми фронтов сразу. Если у союзников набег, а у тебя тихо, плашка внизу покажет, где нужна помощь.'),T('Между набегами случаются события: бунт у соседа, караван с грузом, просьба о помощи, наёмники. Без тебя соседи-боты на твою страну не нападают.'),T('Иногда события запускает создатель игры: метеорит, охота на лидера, золотая лихорадка, безлимит энергии для всех. За минуту до начала появится предупреждение с отсчётом.'),T('За каждые 15 минут игры подряд ты получаешь минуту безлимита: энергия не тратится, а экран в золотой рамке.')].concat(dirOn()?[]:T('Это включится 24 декабря в 23:30 по Москве (20:30 UTC).'))],
      [T('Высадка домой'),[T('Если родной земли не осталось, но есть чужая, можно высадиться домой: нажми на любую родную клетку, кроме города, и возьмёшь сразу участок 3×3. Две минуты врагу нужно на один удар больше, чтобы взять там клетку. Высадка одна на всю страну раз в 10 минут. Боты высаживаться не умеют.')]],
      ...(euOn()||EUM?[[T('Битва за Европу'),[T('Турнир на отдельной карте Европы: три дня после второго сезона. За каждую из 45 стран играет один человек, свободными странами управляют боты. Страну можно занять заранее: «Ещё», «Битва за Европу». Кто 15 часов не ходит, теряет место, и страну может занять другой. Старт у всех одинаковый: 50 ходов и 3 бомбы, запас 20, новый ход каждые 10 секунд. Звания, серия дней, приглашения и донат в турнире на бой не влияют. Обоз, покупки и подарки ходов работают с первого дня.'),T('Побеждает тот, кто больше всех захватил. Стартовая земля не считается. Победитель получает кубок, рамку и карточку в профиль и место в зале славы, за второе и третье место серебряный и бронзовый кубок. Если займёшь страну, которая уже успела захватить землю, эта земля в счёт не идёт.')]]]:[]),
      [T('Восстания окончены'),[T('30 декабря восстания закончились: павшие страны больше не возвращаются на карту сами. Все страны вернутся с началом третьего сезона.'),T('Павшую страну может вернуть новый игрок: выбирает её, и она появляется на карте с третью своей земли. Первые 30 минут врагу нужно на один удар больше, чтобы взять её родную клетку. Одну страну так можно вернуть раз в 12 часов, а в последние 2 часа сезона нельзя.'),'<button type="button" class="btn" data-x="lore">'+esc(T('Начало: «Бунт белых пятен»'))+'</button> <button type="button" class="btn" data-x="lore2">'+esc(T('Конец: «Имена вернули»'))+'</button>']],
      [T('Натиск, сила дня и походы'),[T('Натиск: бери клетки одну за другой, с паузами не дольше 10 секунд, и получай больше опыта и жетонов: в 1,5 раза с 10-й клетки, в 2 с 20-й, в 3 с 35-й и в 5 с 60-й. После долгой паузы натиск падает на одну ступень. За день он даёт до 150 дополнительного опыта, а жетонов за захваты можно получить 30 вместо 20.'),T('Одно из трёх: за первые 40 клеток за день игра предлагает три силы, ты выбираешь одну. Она действует до 00:00 UTC. Один выбор в день.'),T('Поход: выбери далёкий город и дойди до него за отведённое время. На каждой четверти можно забрать награду или идти дальше за двойной. Не успел — накопленное сгорает. До трёх походов в день.'),T('Альбом трофеев: возьми любой город на родной земле страны и получишь её карточку, всего их 50. Собранный набор даёт титул и рамку в профиле, 15 жетонов и редкий ящик.')]],
      [T('Падение и возвращение'),[T('Если на родине не осталось ни клетки, раз в 10 минут там можно высадиться. Страна капитулирует, когда у неё остаётся меньше 7% земли от стартовой: например, у Ирака меньше 40 клеток из 569. Есть 32 секунды, чтобы отбить землю и снова набрать 7%. Отсчёт идёт и тогда, когда на родине нет ни клетки, а в других местах от 1 до 20: верни родную клетку или набери 21.'),T('Если страна потеряла всю землю или капитулировала, она выбывает на 12 часов. Потом у неё есть 2 часа, чтобы вернуться: нужно набрать 20 клеток, а самым маленьким странам столько, сколько было на старте. Если клеток не больше 20, хотя бы одна должна быть на родине. После возвращения правило 7% не действует, пока страна не вырастет выше этого порога.'),T('Если за эти 2 часа снова потерять все клетки, время не начнётся заново. Не получится вернуться — придётся ждать ещё 12 часов. Пока ждёшь, можно играть за другую страну, а потом вернуться кнопкой под названием страны.')]],
      [T('Итоги и ресурсы'),[T('Побеждает страна, у которой больше всех земли. Есть ещё две награды: «Экспансия» — за самое большое количество чужой земли, «Прорыв» — за самый большой рост с начала сезона. Для «Прорыва» маленькие страны считаются так, будто начинали с 200 клеток.'),T('Без бонусов 1 энергия копится за ')+(LIVE?15:8)+T(' с. Играя, можно дойти до запаса в 30 энергии, двойной скорости и 10 бомб. Новый день начинается в 00:00 UTC.')+(LIVE?T(' Новичок получает 100 энергии сверху, она тратится первой. Потом 4 часа энергия копится в 4 раза быстрее.'):''),LIVE?T('За каждую взятую клетку ты получаешь очко, за ту же самую снова через 5 минут. Бонус за место страны получат только те, у кого есть хотя бы одно очко. Метки «Атака» и «Защита» ставят игроки со званием Лейтенант и выше, метка видна союзникам час.'):T('Локальная тренировка включает бесконечные ресурсы до отключения. Её результаты не попадают в общий рейтинг.')]],
      [T('Обоз: жетоны, ящики, задания'),[T('Жетоны дают за вход раз в день (+3), задания дня (+7…13), каждые 15 взятых клеток (+1, до 20 в день), последний удар по столице (+17), ордена и места в тройке сезона.'),T('Ящики: обычный — каждый день за вход, редкий — за все три задания дня, генеральский — за каждые 7 дней подряд и место в тройке игроков сезона. В ящиках жетоны и предметы.'),T('Предметы. Бомба бьёт по участку 3×3. Сухпаёк даёт 10 энергии, но не больше полного запаса. С марш-броском энергия целый час копится в 1,5 раза быстрее, а с другими бонусами максимум в 2 раза. Щит на 10 минут прикрывает участок 3×3 твоей страны: на каждую клетку врагу нужно на один удар больше. Применять их можно сколько угодно раз в день.'),T('В лавке предметы продаются за жетоны, сколько угодно раз в день. Ордена дают за достижения в три степени: бронза, серебро, золото.'),T('Каждый день при входе приходит «Донесение»: итоги вчерашнего дня, звание, серия и новые задания. «Послужной список» в обозе показывает, сколько ты брал клеток по дням.')]],
      [T('Клавиши и повтор'),[T('J — к фронту, I — осмотр, H — домой, B — бомба, M — метка, F — фокус. Стрелки перемещают выбор. Enter подтверждает ход, Esc отменяет.'),T('В повторе стрелки влево и вправо идут по одной закраске, пробел включает паузу. Для выхода из режима без кнопок нажми на карту.'),T('Координаты клетки X:Y видны в строке у края экрана: на компьютере — клетка под курсором, на телефоне — в перекрестье по центру. Кнопка рядом копирует их для союзников, лупа переносит карту к присланным координатам.')]]
    ];
    return sections.map(([title,items],j)=>'<details class="rl" '+(!j?'open':'')+'><summary>'+title+'</summary><ul class="rules">'+items.map(t=>'<li>'+t+'</li>').join('')+'</ul></details>').join('');
  }
  // воронка за 7 дней: сколько раз доходили до каждого шага (счётчики по дням, один раз за загрузку страницы)
  async function loadFunnel(){
    const el=$('#funnel'),A=window.PIXWAR_AUTH;if(!el||!A||!A.stats)return;
    const rows=await A.stats(7),K=[['open',T('Открыли')],['login',T('Вошли')],['pick',T('Выбрали страну')],['paint10',T('10 ходов')],['ret',T('Вернулись')],['share',T('Поделились')]];
    const src=new Map();for(const [,d] of rows)if(d)for(const k in d)if(k.startsWith('src_'))src.set(k.slice(4),(src.get(k.slice(4))||0)+d[k]);
    if(!$('#funnel'))return;
    $('#funnel').innerHTML='<h3>'+esc(T('Воронка · 7 дней'))+'</h3><div style="overflow-x:auto"><table><thead><tr><th>'+esc(T('День'))+'</th>'+K.map(([,t])=>'<th class="n">'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+
      rows.map(([d,v])=>'<tr><td>'+esc(d.slice(5))+'</td>'+K.map(([k])=>'<td class="n">'+(v?fmt(v[k]||0):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
      (src.size?'<p class="mute" style="font-size:12.5px;margin:6px 0 0">'+esc(T('Откуда пришли (?from=…): '))+[...src].sort((a,b)=>b[1]-a[1]).map(([k,n])=>esc(k)+' '+n).join(' · ')+'</p>':'')+
      '<p class="mute" style="font-size:12.5px;margin:6px 0 0">'+esc(T('С 27 декабря это загрузки страницы, а не люди: отметок в браузере больше нет. Посещения, страны и устройства — в Cloudflare Web Analytics.'))+'</p>';
  }
  // «Атака ботов»: целей может быть несколько. Пока атака идёт, цели можно добавлять и убирать — изменения вступают в силу по кнопке
  let atkSel=null,atkFrom=0;
  const atkNow=()=>atkOrder?atkOrder.cs||[atkOrder.c]:[];
  const atkSame=()=>{const a=atkNow();return !!atkOrder&&atkFrom===(atkOrder.f||0)&&a.length===atkSel.size&&a.every(c=>atkSel.has(c))};
  function atkBox(){
    if(!atkSel){atkSel=new Set(atkNow());atkFrom=atkOrder?atkOrder.f||0:0}
    const o=atkOrder,list=C.slice(1).filter(Boolean).sort((a,b)=>a.n.localeCompare(b.n,LANG)),op=(v,n,on)=>'<option value="'+v+'"'+(on?' selected':'')+'>'+esc(n)+'</option>',same=atkSame();
    const chips=[...atkSel].sort((a,b)=>C[a].n.localeCompare(C[b].n,LANG)).map(c=>'<button type="button" class="tgt" data-act="atkdel" data-c="'+c+'" aria-label="'+esc(T('Убрать из целей: ')+C[c].n)+'">'+(hasFlag(c)?flagImg(c,11):'')+esc(C[c].n)+(cellsOf[c].length?'':' · '+T('выбыла'))+'<i aria-hidden="true">×</i></button>').join('');
    return '<div class="box" id="atkbox"><h3>'+T('Атака ботов')+'</h3><p class="mute" style="margin:0 0 6px;font-size:13px">'+T('Боты выбранной страны (или всех соседей) нападают на цели, а цели отбиваются. Целей может быть несколько: друг на друга они не нападают. Атака идёт и без открытой вкладки, через 30 минут выключится сама. Пока она идёт, больших событий и решений стран нет.')+'</p>'+
      (o?'<p style="margin:0 0 8px"><b>'+T('Сейчас:')+'</b> '+esc(o.f?C[o.f].n:T('все соседи'))+' → '+atkNow().map(c=>esc(C[c].n)).join(', ')+' · <span id="atkleft">'+atkLeft()+'</span></p>'+(same?'<button type="button" class="btn gold" data-act="atkmore" style="margin-bottom:10px">'+T('Продлить: снова 30 минут')+'</button>':''):'')+
      '<label class="mute" style="font-size:13px" for="atkfrom">'+T('Кто нападает')+'</label><select id="atkfrom" style="width:100%;margin:2px 0 8px">'+op(0,T('Все соседи'),!atkFrom)+list.map(c=>op(c.i,c.n,c.i===atkFrom)).join('')+'</select>'+
      '<label class="mute" style="font-size:13px" for="atkto">'+T('На кого')+(atkSel.size?' · '+atkSel.size:'')+'</label>'+(chips?'<div class="tgts">'+chips+'</div>':'')+
      '<select id="atkto" style="width:100%;margin:2px 0 8px">'+op('',atkSel.size?T('Добавить ещё страну…'):T('Выбери страну…'),true)+list.filter(c=>!atkSel.has(c.i)&&c.i!==atkFrom).map(c=>op(c.i,c.n+(cellsOf[c.i].length?'':' · '+T('выбыла')))).join('')+'</select>'+
      (o&&!same&&atkSel.size?'<button type="button" class="btn gold" data-act="atk" data-on="1">'+T('Применить новые цели')+'</button>':'')+
      (o?'<button type="button" class="btn" data-act="atk" data-on="0">'+T('Выключить атаку ботов')+'</button>':'<button type="button" class="btn gold" data-act="atk" data-on="1"'+(atkSel.size?'':' disabled')+'>'+T('Включить на 30 минут')+'</button>')+'</div>';
  }
  const atkDraw=()=>{const b=$('#atkbox');if(b)b.outerHTML=atkBox()};
  // отсчёт в карточке; когда приказ кончился сам, создатель видит сообщение
  const atkLeft=()=>{const x=Math.max(0,Math.ceil((atkOrder.until-timeNow())/1000));return T('ещё ')+Math.floor(x/60)+':'+String(x%60).padStart(2,'0')};
  let atkWas=0;
  function atkTick(){
    if(!amOwner)return;
    if(atkOrder){atkWas=atkOrder.until;const b=$('#atkleft');if(b)b.textContent=atkLeft();return}
    if(!atkWas)return;const own0=timeNow()>=atkWas;atkWas=0;if(!own0)return;
    toast(T('Атака ботов закончилась: прошло 30 минут'),false,5000);if($('#atkbox')){atkSel=null;atkDraw()}
  }
  document.addEventListener('change',e=>{
    if(e.target.id==='atkfrom'){atkFrom=+e.target.value||0;atkSel.delete(atkFrom);atkDraw()}
    else if(e.target.id==='atkto'){const v=+e.target.value;if(!v)return;if(atkSel.size>=ATK_MAX)toast(T('Больше целей добавить нельзя'),true);else atkSel.add(v);atkDraw();$('#atkto')?.focus({preventScroll:true})}
  });
  // «Вернуть страну»: только в админке владельца
  let revC=0,revM=100;
  function revBox(){
    const out=fallenList(),byN=(a,b)=>C[a].n.localeCompare(C[b].n,LANG);out.sort(byN);
    const weak=[];for(let c=1;c<=N;c++)if(start0[c]&&cellsOf[c].length&&homeN[c]<start0[c])weak.push(c);weak.sort(byN);
    if(!(revC===-1&&out.length>1||out.includes(revC)||weak.includes(revC)))revC=out[0]||weak[0]||0;
    const op=(v,n)=>'<option value="'+v+'"'+(v===revC?' selected':'')+'>'+esc(n)+'</option>';
    let h='<div class="box" id="revbox"><h3>'+T('Вернуть страну')+'</h3><p class="mute" style="margin:0 0 6px;font-size:13px">'+T('Родная земля сразу возвращается стране, где бы она сейчас ни была. Ждать 12 часов не нужно, её игроки могут воевать сразу. Отменить нельзя.')+'</p>';
    if(!revC)return h+'<p class="mute" style="margin:0">'+T('Все страны держат свою землю целиком.')+'</p></div>';
    h+='<label class="mute" style="font-size:13px" for="revc">'+T('Страна')+'</label><select id="revc" style="width:100%;margin:2px 0 8px">'+
      (out.length?'<optgroup label="'+esc(T('Выбыли: ')+out.length)+'">'+(out.length>1?op(-1,T('Все выбывшие сразу')):'')+out.map(c=>op(c,C[c].n)).join('')+'</optgroup>':'')+
      '<optgroup label="'+esc(T('На карте, но потеряли землю'))+'">'+weak.map(c=>op(c,C[c].n+' · '+Math.floor(homeN[c]/start0[c]*100)+'%')).join('')+'</optgroup></select>'+
      '<label class="mute" style="font-size:13px" for="revm">'+T('Сколько земли')+'</label><select id="revm" style="width:100%;margin:2px 0 8px">'+[[100,T('Всю родную землю')],[50,T('Половину, вокруг столицы')],[25,T('Четверть, вокруг столицы')]].map(([v,n])=>'<option value="'+v+'"'+(v===revM?' selected':'')+'>'+n+'</option>').join('')+'</select>';
    return h+'<p id="revinfo" style="margin:0 0 8px;font-size:13px">'+revInfo()+'</p><button type="button" class="btn gold" data-act="rev">'+(revC===-1?T('Вернуть все страны'):T('Вернуть страну'))+'</button></div>';
  }
  function revInfo(){
    const list=revC===-1?fallenList():[revC],from=new Map();let n=0;
    for(const c of list){const p=revPlan(c,revM);n+=p.cells.length;for(const [o,k] of p.from)from.set(o,(from.get(o)||0)+k)}
    if(!n)return T('Эта часть земли уже у страны. Выбери больше.');
    const top=[...from].sort((a,b)=>b[1]-a[1]),live=new Set([...players.values()].filter(p=>!p.obs).map(p=>p.ci));
    return T('Вернётся ')+'<b>'+fmt(n)+'</b> '+plural(n,T('клетка'),T('клетки'),T('клеток'))+'. '+T('Отдадут: ')+top.slice(0,5).map(([o,k])=>esc(C[o].n)+' '+fmt(k)+(live.has(o)?' ('+T('есть игроки')+')':'')).join(', ')+(top.length>5?T('; остальных стран: ')+(top.length-5):'')+'.';
  }
  document.addEventListener('change',e=>{
    if(e.target.id!=='revc'&&e.target.id!=='revm')return;
    revC=+$('#revc').value;revM=+$('#revm').value;const b=$('#revbox');if(b)b.outerHTML=revBox();
  });
  // «Война ботов» живёт во вкладке «Режим бога»
  function warBox(){
      let h='';
      const w=warOn()?warOrder:null,left=w?Math.ceil((w.until-timeNow())/60000):0;
      h+='<div class="box"><h3>'+T('Война ботов')+'</h3><p class="mute" style="margin:0 0 6px;font-size:13px">'+T('Боты всех стран нападают на соседей. Идёт у всех игроков, даже если твоя вкладка закрыта. Закончится сама. После войны боты понемногу отбивают свою землю обратно.')+'</p>'+
        (w?'<p style="margin:0 0 8px"><b>'+T('Идёт: ')+warUi().n+T(', осталось ')+left+T(' мин')+'</b></p>':
        '<label class="mute" style="font-size:13px" for="warlv">'+T('Режим')+'</label><select id="warlv" style="width:100%;margin:2px 0 8px"><option value="0">'+T('Пограничные конфликты')+'</option><option value="1" selected>'+T('Большая война')+'</option><option value="2">'+T('Мясорубка (до 3 часов)')+'</option></select>'+
        '<label class="mute" style="font-size:13px" for="warm">'+T('Сколько идёт')+'</label><select id="warm" style="width:100%;margin:2px 0 8px">'+[[15,T('15 минут')],[60,T('1 час')],[180,T('3 часа')],[720,T('12 часов')]].map(([v,n])=>'<option value="'+v+'"'+(v===60?' selected':'')+'>'+n+'</option>').join('')+'</select>'+
        '<label style="display:flex;gap:8px;align-items:center;font-size:14px;margin:0 0 10px"><input type="checkbox" id="warp"> '+T('Страны с живыми игроками тоже воюют')+'</label>'+(dirOn()?'<p class="mute" style="margin:-4px 0 10px;font-size:13px">'+T('Страна игрока теряет от ботов не больше 10% земли в день без него и 15% при нём. Столицу боты не берут.')+'</p>':''))+
        '<button type="button" class="btn'+(w?'':' gold')+'" data-act="war">'+(w?T('Остановить войну'):T('Начать войну'))+'</button></div>';
      return h;
  }
  // Адрес владельца для страниц «Условия» и «Политика»: лежит в базе, а не в файлах сайта, поэтому стирается без следа в их истории
  function ownAddr(){
    const f=$('#ownad');if(!f||f.dataset.on)return;f.dataset.on='1';const t=f.querySelector('textarea'),b=f.querySelector('button'),ref=db.doc('game/ownerV1');
    ref.get().then(s=>{const d=s.exists&&s.data();if(d&&d.a&&!t.value)t.value=d.a},()=>{});
    f.addEventListener('submit',e=>{e.preventDefault();const a=t.value.replace(/\s*\n\s*/g,', ').replace(/\s+/g,' ').trim();b.disabled=true;
      ref.set({a,t:Date.now()}).then(()=>toast(a?T('Адрес сохранён и виден всем'):T('Адрес убран')),()=>toast(T('Не получилось'),true)).then(()=>{b.disabled=false})});
  }
  function adminView(){
    if(!amOwner||!canWrite)return T('<p>Требуется доступ владельца.</p>');
    let h='<button type="button" class="btn gold godopen" data-open="god">'+esc(T('Режим бога'))+'<small>'+esc(T('События, война и атака ботов, возвращение стран'))+'</small></button>';
    h+=window.PIXWAR_AUTH&&window.PIXWAR_AUTH.stats?'<div class="box" id="funnel"><h3>'+esc(T('Воронка · 7 дней'))+'</h3><p class="mute">'+esc(T('Загрузка…'))+'</p></div>':'';
    setTimeout(loadFunnel,0);
    if(LIVE&&season&&seasonActive()&&!liveLoading){
      const rows=[[myPid,T('Ты')+(me?' — '+C[me].n:isObs()?' — '+T('Наблюдатель'):'')]];
      for(const [pid,p] of players)if(pid!==myPid)rows.push([pid,adminRow(p)]);
      refreshNames();
      h+=T('<div class="box"><h3>Безлимит</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Удары и бомбы не тратятся. Это запись в журнале сезона: работает на всех устройствах игрока, пока не снимешь.</p>')+
        '<p class="mute" style="margin:0 0 6px;font-size:13px"><b>+100</b> — '+T('подарить 100 бонусных ходов. Игрок увидит окно «Подарок от создателя игры».')+'</p>'+
        rows.map(([pid,nm])=>{const on=grantMap.get(pid)===true;return '<div class="rw" style="align-items:center;gap:8px"><span'+(pid===myPid?'':' data-apid="'+esc(pid)+'"')+'>'+esc(nm)+'</span>'+(players.has(pid)?'<button type="button" class="btn" data-act="gift" data-g="'+esc(pid)+'" style="width:auto;margin:0 0 0 auto;padding:6px 10px;flex:none">+100</button>':'')+'<button type="button" class="btn'+(on?' gold':'')+'" data-act="grant" data-g="'+esc(pid)+'" data-on="'+(on?0:1)+'" style="width:auto;margin:0;padding:6px 10px">'+(on?T('Снять'):T('Выдать'))+'</button></div>'}).join('')+'</div>';
    }
    h+='<form class="box" id="ownad"><h3>'+esc(T('Адрес владельца'))+'</h3><p class="mute" style="margin:0 0 8px;font-size:13px">'+esc(T('Появится в «Условиях» и «Политике» вместо «Хельсинки, Финляндия». Его увидят все. Чтобы убрать, сотри текст и сохрани.'))+'</p><textarea rows="2" maxlength="200" autocomplete="off" aria-label="'+esc(T('Адрес владельца'))+'" style="width:100%;padding:8px 10px;font:600 16px var(--ui);color:var(--ink);background:#fff;border:2px solid var(--ink)"></textarea><button type="submit" class="btn">'+esc(T('Сохранить адрес'))+'</button></form>';
    setTimeout(ownAddr,0);
    h+=T('<div class="box"><h3>Проверка обоза</h3><p class="mute" style="margin:0 0 6px;font-size:13px">Только тебе: +500 жетонов и по одному ящику каждого вида.</p><button type="button" class="btn" data-bag="test">Выдать себе</button></div>');
    return h+T('<button class="btn" data-open="sup">Оформление профилей</button><button class="btn" data-x="nextseason">Завершить сезон и открыть следующий</button><p>Досрочное завершение сохраняет результаты без призового опыта и начинает новую карту для всех.</p>');
  }
  function stepLapse(dir){
    if(!lapse)return;
    lapse.play=false;lapse.hold=0;$('#ltitle').hidden=true;lapseTo(lapse.pos+dir);lapseUI();req();
  }
  function keyAction(e){
    if(lapse){
      if(e.code==='Space'&&!e.target.closest('button')){$('#lplay').click();e.preventDefault();return true}
      if(['ArrowRight','ArrowLeft'].includes(e.code)){stepLapse(e.code==='ArrowRight'?1:-1);e.preventDefault();return true}
      return false;
    }
    if(!me||!$('#start').hidden||panel&&e.target.closest?.('#sheet'))return false; // внутри вкладки стрелки листают её
    if(e.code==='KeyJ')goFront();
    else if(e.code==='KeyI')$('#inspect').click();
    else if(e.code==='Enter'&&targetCell&&!e.target.closest('button')){
      if(targetCell.quick){if(targetCell.list.length)commitMove(targetCell.i,targetCell.area,targetCell.sig)}
      else $('#target [data-act="confirm"]')?.click();
    }
    else if(e.code.startsWith('Arrow')){
      let i=targetCell?.i??cellAt(CW/2,CH/2);if(i<0)return false;
      const j=cellIndex(i%COLS+(e.code==='ArrowRight')-(e.code==='ArrowLeft'),Math.floor(i/COLS)+(e.code==='ArrowDown')-(e.code==='ArrowUp'));
      if(j>=0){gotoCell(j,false);inspectCell(j)}
    }else return false;
    e.preventDefault();return true;
  }
  document.addEventListener('change',e=>{
    const key=e.target.dataset.layer;if(!Object.hasOwn(layers,key))return;
    layers[key]=e.target.checked;vecDirty=cellsDirty=myDirty=true;hotTick();options();req();
  });
  // ящик: нажатие по экрану ведёт анимацию дальше; клавиши игры, пока он открыт, не работают
  document.getElementById('chestov').addEventListener('click', e => { if (e.target.closest('button')) return; if (ARR) { if (e.target.closest('.crchest')) arrOpen(); } else crTap(); });
  document.addEventListener('keydown', e => {
    if (ARR) { if (e.key === 'Tab') return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); arrLater(); } else if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('#chestov button')) { e.preventDefault(); arrOpen(); } return; }
    if (!CR) return;
    if (e.key === 'Tab') return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); CR.phase === 'sum' ? closeChest() : crSummary(); }
    else if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); crTap(); }
  }, true);
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.bagtab){bagTab=b.dataset.bagtab;renderPanel();return}
    if(b.dataset.bag){bagAct(b);return}
    if(b.dataset.jump!==undefined){const j=+b.dataset.jump;clearTarget();gotoCell(j);if(me)inspectCell(j);return}
    switch(b.dataset.act){
      case 'compare':compareId=compareId===pv?0:pv;pv=0;$('#q').value='';renderPreview();renderPicks();break;
      case 'results':panel=null;renderPanel();if(LIVE&&sealed)seasonOverLive();else $('#over').hidden=false;break;
      case 'front':goFront();break;
      case 'prev':{const v=camStack.pop();if(v){clearTarget();flyTo(v.x,v.y,v.w,320);tacticalStatus()}break}
      case 'look':clearTarget();lookMode=!lookMode;options();tacticalStatus();toast(lookMode?T('Осмотр · сначала покажет клетку, потом спросит про удар'):T('Быстрый ход · нажатие сразу бьёт и стоит 1 энергию'));break;
      case 'confirm':if(targetCell)commitMove(targetCell.i,targetCell.area,targetCell.sig);break;
      case 'clear':clearTarget();break;
      case 'practice':if(st&&!LIVE){st.practice=!st.practice;save();renderEnergy();tacticalStatus();renderPanel()}break;
      case 'grant':if(LIVE&&amOwner){const on=b.dataset.on==='1';submit('grant',{g:b.dataset.g,on}).then(()=>{toast(on?T('Безлимит выдан'):T('Безлимит снят'));renderEnergy();renderPanel()})}break;
      case 'gift':if(LIVE&&amOwner){
        const g=b.dataset.g,who=b.parentNode.querySelector('span').textContent;
        if(!b.dataset.sure){b.dataset.sure='1';b.textContent=T('Подарить?');setTimeout(()=>{if(b.isConnected){b.textContent='+100';delete b.dataset.sure}},4000);break}
        submit('gift',{g,n:100}).then(x=>{if(x===true)toast(T('Подарено +100 ходов: ')+who,false,5000);renderPanel()});
      }break;
      case 'rev':if(LIVE&&amOwner&&revC){
        const all=revC===-1,c=revC,was=!!cellsOf[c]?.length;
        if(all&&!b.dataset.sure){b.dataset.sure='1';b.textContent=T('Точно вернуть все? Нажми ещё раз');break}
        submit('rev',{c:all?0:c,m:revM}).then(x=>{if(x&&x.rev){toast((all?T('Вернулось стран: ')+x.k:C[c].n+(was?T(': земля вернулась'):T(' снова на карте')))+' · '+fmt(x.rev)+' '+plural(x.rev,T('клетка'),T('клетки'),T('клеток')),false,5000);if(!all)centerOn(c,900)}revC=0;renderPanel()});
      }break;
      case 'war':if(LIVE&&amOwner){
        const on=!warOn(),q={on,lv:+($('#warlv')?.value??1),m:+($('#warm')?.value||60),p:!!$('#warp')?.checked};
        submit('war',on?q:{on:false,lv:0,m:0,p:false}).then(()=>{if(!on)toast(T('Война остановлена'));warUI();renderPanel()});
      }break;
      case 'atk':if(LIVE&&amOwner){
        const on=b.dataset.on==='1',cs=[...(atkSel||[])].sort((x,y)=>x-y),f=atkFrom;
        if(on&&!cs.length)break;
        // одна цель — прежняя короткая запись: её понимают и вкладки со старой версией
        submit('atk',on?(cs.length>1?{c:cs[0],cs,f,on}:{c:cs[0],f,on}):{c:atkOrder?atkOrder.c:1,f:0,on}).then(()=>{toast(on?(f?C[f].n:T('Все соседи'))+' → '+(cs.length>3?cs.length+' '+plural(cs.length,T('страну'),T('страны'),T('стран')):cs.map(x=>C[x].n).join(', '))+T(' · 30 минут'):T('Атака ботов выключена'),false,4000);atkSel=null;renderPanel()});
      }break;
      case 'atkmore':if(LIVE&&amOwner&&atkOrder){
        const a=atkNow(),f=atkOrder.f||0;
        submit('atk',a.length>1?{c:a[0],cs:a,f,on:true}:{c:a[0],f,on:true}).then(()=>{toast(T('Атака продлена на 30 минут'),false,3000);atkSel=null;atkDraw()});
      }break;
      case 'atkdel':if(atkSel){atkSel.delete(+b.dataset.c);atkDraw()}break;
      case 'lprev':stepLapse(-1);break;
      case 'lnext':stepLapse(1);break;
    }
  });

  if (/^(localhost|127\.0\.0\.1)(:|$)/.test(location.host)) window.__v2 = {
    // большие страны для котлов до 30 клеток: включено ли правило и кто в списке
    goto: i => gotoCell(i, false), hitAt: (n = 4) => { const g = gods.filter(g => g.au && g.st === 'on').slice(-1)[0]; if (!g) return 0; const L = (g.box || (g.cells || []).filter(i => own[i] === g.foe)).filter(i => !canPaint(me, i)).slice(0, n); for (const i of L) submit('hit', { c: me, i, owner: own[i], sig: '' }); return L.length; },
    mr: () => { const a = mrNow(); return a && { g: a.g, z: a.z, v: a.v, n: a.path.length, q: a.q, pot: a.pot, coins: B.coins }; }, mrStep: () => { const a = mrNow(); if (!a) return 0; const to = Math.ceil((a.q + 1) / 4 * a.path.length); for (let k = 0; k < to; k++) own[a.path[k]] = me; mrTick(); return to; }, party: t => partyShort(9000, t), alOpen: () => alOpen(), alAdd: L => { B.al = B.al || {}; for (const id of L) B.al[id] = today(); }, alPop: id => alPop(id),
    cid: x => C.findIndex(c => c && c.id === x), plr: u => players.get(u ? safeId(u) : myPid), plrK: k => players.get(k), pick: x => submit('dir', { c: me, k: 2, i: PK_I + x }), cbAt: () => cbAt(players.get(myPid), worldNow()),
    wide: () => ({ on: wideRule, big: C.map((x, i) => x && wideLand(i) ? x.id : 0).filter(Boolean) }),
    state: () => ({ me: me && C[me] && C[me].id, cells: me ? cellsOf[me].length : 0, season, loading: liveLoading, pending, players: players.size, energy: st && st.energy && st.energy.n, bombs: st && st.bombs, net: netState }),
    cutOff: () => { cuts.clear(); cutChk.clear(); }, layers: o => { Object.assign(layers, o); vecDirty = cellsDirty = myDirty = true; return { ...layers }; },
    ownAll: () => Array.from(own),
    ownAt: q => Array.from(ownAtLive(timeNow() * q)), idAt: () => C.map(c => c && c.id),
    welList: () => [...players.values()].map(p => [names.get(p.u) || p.u.slice(0, 5), C[p.ci].n, p.wel ? p.wel.n : null]),
    welP: () => { const p = players.get(myPid); return p && { gift: p.gift || null, fr2: p.fr2 || null, painted: p.stats.painted, wel: p.wel || null, e: { ...p.energy }, cap: capacity(p), ms: interval(p), pid: myPid }; },
    bombN: async n => { const o = []; for (let k = 0; k < n; k++) { const j = myFront.find(i => !canPaint(me, i) && splash(i, me).length); if (j === undefined) { o.push('нет цели'); break; } const r = await submit('area', { c: me, i: j, owner: own[j], sig: areaSignature(splash(j, me)) }); o.push(r === true || typeof r === 'string' ? r : r && r.list ? 'взрыв' : String(r)); await new Promise(z => setTimeout(z, 250)); } const p = players.get(myPid); return { o, счёт: p.storeCount, день: p.storeDay, бомбы: p.bombs, куплено: storeRemaining().bombs }; },
    secW: w => store._wallet(w), awayShow: () => { const o = dirC.get(me); if (o) o.rev = { 1: { n: 30, due: 5, i: 0 }, 2: { n: 30, due: 9, i: 0 } }; showAway(orig, 4 * 36e5); return true; },
    hitIx: L => L.filter(i => own[i] !== me && !canPaint(me, i)).slice(0, 12).map(i => { submit('hit', { c: me, i, owner: own[i], sig: '' }); return i; }).length, bigS: () => ({ ...big }), revSet: h => { const p = players.get(myPid); p.lh -= h * 36e5; return p.lh; },
    hitN: (n, lim = 1e9) => { let k = 0; for (let g = 0; g < 40 && k < n; g++) { buildMine(); for (const i of myFront.slice(0, lim)) { if (k >= n) break; if (canPaint(me, i)) continue; const o = own[i]; submit('hit', { c: me, i, owner: o, sig: '' }); k++; } } return k; },
    front: n => { if (myDirty) buildMine(); const r = cv.fx.getBoundingClientRect(), out = []; for (const i of myFront) { if (!inView(i)) continue; const [x, y] = xyOf(i); out.push([r.left + sx(x + S / 2), r.top + sy(y + S / 2), i]); if (out.length >= n) break; } return out; },
    owner: i => C[own[i]] ? C[own[i]].id : own[i],
    replayMs: () => { const t0 = performance.now(); dirtyHistory = true; applyStream(); return Math.round(performance.now() - t0); },
    synth: (plist, days) => {
      const DAY = 86400000; let k = 0; const t0 = performance.now(); let ok = 0;
      const ev = (e) => { e.id = 'syn' + (k++); addEvent(e); applyStream(e.t); const r = results.get(e.id); if (r && r.list) ok++; };
      plist.forEach(([u, cid], pi) => ev({ op: 'join', c: C.findIndex(x => x && x.id === cid), anon: false, by: null, t: 1000 + pi * 10, pid: safeId(u), u }));
      const sched = [];
      plist.forEach(([u, cid], pi) => { for (let d = 0; d <= days; d++) for (let s2 = 0; s2 < 4; s2++) { const st0 = d * DAY + ((pi * 2 + s2 * 6) % 24) * 3600000 + 60000; for (let t = st0; t < st0 + 2 * 3600000 && t < days * DAY; t += 15000) sched.push([t, u, cid]); } });
      sched.sort((a, b) => a[0] - b[0]);
      let tgt = new Map();
      for (const [t, u, cid] of sched) {
        const c = C.findIndex(x => x && x.id === cid); if (!cellsOf[c].length) continue;
        let j = tgt.get(u);
        if (!(j >= 0) || own[j] === c || canPaint(c, j)) {
          j = -1; const a = cellsOf[c];
          for (let q = 0; q < 400 && j < 0; q++) { const i = a[(Math.random() * a.length) | 0]; for (const m of nbs(i)) if (land(own[m]) && own[m] !== c && !cityHP.has(m) && !canPaint(c, m)) { j = m; break; } }
          tgt.set(u, j);
        }
        if (j < 0) continue;
        ev({ op: 'hit', c, i: j, owner: own[j], sig: '', t, pid: safeId(u), u });
      }
      return { n: k, ok, ms: Math.round(performance.now() - t0) };
    },
    takenN: () => { let a = 0, h = 0; for (const v of results.values()) if (v && v.list) { a += (v.taken || []).length; h += (v.hits || v.damaged || []).length; } return { taken: a, hit: h, keys: Object.keys([...results.values()].find(v => v && v.list) || {}) }; },
    defN: () => ({ active: activeDefense.size, lostUKR: lost[C.findIndex(x => x && x.id === 'UKR')].size, lostRUS: lost[C.findIndex(x => x && x.id === 'RUS')].size }),
    audit: () => {
      const n = own.length, par = new Int32Array(n).map((_, i) => i), f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, un = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; };
      const L = i => land(orig[i]) || orig[i] === GRAY;
      for (let i = 0; i < n; i++) { if (!land(orig[i])) continue; const c = i % COLS, r = (i - c) / COLS; const rt = r * COLS + (c + 1) % COLS, dn = i + COLS; if (land(orig[rt])) un(i, rt); if (r + 1 < ROWS && land(orig[dn])) un(i, dn); }
      let shared = 0;
      for (const r of routes) { const a = r.a.cells, b = r.b.cells; if (a.some(x => b.includes(x))) shared++; for (const x of a) for (const y of b) un(x, y); }
      const cnt = new Map(); let tot = 0; for (let i = 0; i < n; i++) if (land(orig[i])) { tot++; const k = f(i); cnt.set(k, (cnt.get(k) || 0) + 1); }
      const comps = [...cnt.values()].sort((a, b) => b - a);
      const cityCells = new Set(cities.map(ct => Math.floor(ct.y / S) * COLS + Math.floor(ct.x / S)));
      let capOff = 0; for (const p of caps) { const ct = cities.find(x => x.cap && x.ci === p.ci); if (!ct) continue; const ci = Math.floor(ct.y / S) * COLS + Math.floor(ct.x / S); if (ci !== p.core) capOff++; }
      let small = 0; for (let c = 1; c <= N; c++) if (start0[c] && start0[c] < 20) small++;
      return { routes: routes.length, cells: tot, main: comps[0], outComps: comps.length - 1, outCells: tot - comps[0], shared, cities: cities.length, cityCells: cityCells.size, caps: caps.length, capOff, small20: small };
    },
    moved: () => { let n = 0; for (let i = 0; i < orig.length; i++) if (land(orig[i]) && own[i] !== orig[i]) n++; return n; }, war: () => warOrder, swTo: id => submit('switch', { c: C.findIndex(x => x && x.id === id) }), god: q => submit('god', q), gods: () => gods, GF, setWar: q => submit('war', q), send: (g, n, m) => submit('send', { g, n, m }), msgFault, sparksN: () => golds.length, sendBox: u => sendBox(u), dcBox: () => dcBox(), dcTick, look: u => lookOf(u || uid), pids: () => [...players.entries()].map(([k, p]) => [k, names.get(p.u), p.energy.n, p.fr2 || null]), dirS: () => { const p = players.get(myPid); return p && dir.get(p.fr) || dFronts(me)[0]; }, dirSet: o => Object.assign(dir.get(players.get(myPid).fr) || dFronts(me)[0], o), fronts: () => dFronts(me), hitAt: (i, n = 1) => { let k = 0; for (let q = 0; q < n; q++) { buildMine(); const L = [...myFront].filter(x => !canPaint(me, x)).sort((a, b) => dDist(a, i) - dDist(b, i)); if (!L.length) break; commitMove(L[0], false, areaSignature([L[0]])); k++; } return k; }, dirC: () => dirC.get(me), rushSet: ms => { const p = players.get(myPid); p.rush = Date.now() + ms; p.rushN = 1; p.rushP = p.stats.painted; }, raidUI: () => { renderRaid(); renderRush(); }, goto: i => gotoCell(i, false), dirT: () => timeNow(), dirHP: () => dirHP.size, adm: () => ({ grants: [...grantMap], atk: atkOrder, unl: unl(), owner: season && season.owner, canMark: canMark() }),
    bag: () => B && JSON.parse(JSON.stringify(B)),
    bagSet: f => { f(B); bagTouch(); return true; },
    shields: () => [...shields].length,
    ownXY: n => { const r = cv.fx.getBoundingClientRect(), out = []; if (myDirty) buildMine(); for (const f of myFront) { for (const m of nbs(f)) if (own[m] === me && inView(m)) { const [x, y] = xyOf(m); out.push([r.left + sx(x + S / 2), r.top + sy(y + S / 2), m]); break; } if (out.length >= n) break; } return out; },
    hpOf: i => hpOf(i),
    report: () => { if (B) B.rd = ''; return showReport(''); },
    labStart: () => { labLog = []; flagN = []; for (const q in flagWhy) flagWhy[q] = 0; vecDirty = true; req(); return true; },
    flagsDrawn: () => flagN.slice(),
    flagWhy: () => Object.assign({}, flagWhy),
    viewC: (id, w) => { const c = C.findIndex(o => o && o.id === id); let sx2 = 0, sy2 = 0; const a = cellsOf[c]; for (const i of a) { sx2 += i % COLS; sy2 += Math.floor(i / COLS); } setView((sx2 / a.length + 0.5) * S - w / 2, (sy2 / a.length + 0.5) * S - w * CH / CW / 2, w); vecDirty = true; req(); return +(k() * S).toFixed(2); },
    labOf: id => (labLog || []).filter(r => C[r[0]].id === id).map(r => ({ f: +r[2].toFixed(1), b: r[1].map(v => Math.round(v)) })),
    viewMe: w => { let sx2 = 0, sy2 = 0; const a = cellsOf[me]; for (const i of a) { sx2 += i % COLS; sy2 += Math.floor(i / COLS); } setView((sx2 / a.length + 0.5) * S - w / 2, (sy2 / a.length + 0.5) * S - w * CH / CW / 2, w); vecDirty = true; req(); return +(k() * S).toFixed(2); },
    view: (x, y, w) => { setView(x, y, w); vecDirty = true; req(); return +(k() * S).toFixed(2); },
    flagStudy: (ids, place) => {
      const L0 = labLog || [], out = [], cp = k() * S;
      const border = i => { const v = own[i]; if (!land(v)) return false; const c = i % COLS; for (const n of [i - COLS, i + COLS, c > 0 ? i - 1 : i + COLS - 1, c < COLS - 1 ? i + 1 : i - COLS + 1]) if (n >= 0 && n < own.length && land(own[n]) && own[n] !== v) return true; return false; };
      const cellsIn = R => { const set = new Set(), st2 = Math.max(0.5, Math.min(2, cp / 2)); for (let yy = R[1]; yy <= R[3]; yy += st2) for (let xx = R[0]; xx <= R[2]; xx += st2) { const j = cellAt(xx, yy); if (j >= 0 && land(own[j])) set.add(j); } return set; };
      for (const [c, b, f, x, y] of L0) {
        if (!ids.includes(C[c].id)) continue;
        const fh = f * 0.78, fw = fh * 1.5, gap = f * 0.25;
        const R = place === 'top' ? [x - fw / 2, b[1] - gap - fh, x + fw / 2, b[1] - gap] : [b[0] - gap - fw, y - fh / 2, b[0] - gap, y + fh / 2];
        const fc = cellsIn(R), tc = cellsIn(b);
        let fb = 0, foreign = 0; for (const j of fc) { if (border(j)) fb++; if (own[j] !== c) foreign++; }
        let tb = 0; for (const j of tc) if (border(j)) tb++;
        out.push({ id: C[c].id, f: +f.toFixed(1), flagCells: fc.size, flagBorder: fb, flagForeign: foreign, textCells: tc.size, textBorder: tb });
      }
      return { cp: +cp.toFixed(2), n: L0.length, rows: out };
    },
    flagSheet: (hh, cols) => { const ids = Object.keys(FLAGS), W2 = hh * 1.5, pad = 10, lab = 14, cw2 = W2 + pad * 2 + 40, ch2 = hh + lab + pad * 2, rows = Math.ceil(ids.length / cols); const cv3 = document.createElement('canvas'); cv3.width = cols * cw2; cv3.height = rows * ch2; const g = cv3.getContext('2d'); g.fillStyle = '#EEF1EC'; g.fillRect(0, 0, cv3.width, cv3.height); g.font = '11px "Golos Text", sans-serif'; g.fillStyle = '#1D2224'; ids.forEach((id, q) => { const x = (q % cols) * cw2 + pad, y = Math.floor(q / cols) * ch2 + pad; const bm = flagBitmap(id, hh); g.drawImage(bm, x, y, W2, hh); const c = C.findIndex(o => o && o.id === id); g.fillText((C[c] ? C[c].n : id) + ' · ' + id, x, y + hh + 12); }); return cv3.toDataURL('image/png'); },
    cam: (cx, cy, w) => { setView(cx - w / 2, cy - w * CH / CW / 2, w); zoomT = 0; clearTimeout(zoomSettle); vecDirty = cellsDirty = true; req(); return +(k() * S).toFixed(2); },
    centroid: id => { const c = C.findIndex(o => o && o.id === id); let a = 0, b = 0; for (const i of cellsOf[c]) { a += i % COLS; b += Math.floor(i / COLS); } return [(a / cellsOf[c].length + 0.5) * S, (b / cellsOf[c].length + 0.5) * S]; },
    cellMap: i => [(i % COLS + 0.5) * S, (Math.floor(i / COLS) + 0.5) * S],
    cellXY: i => { const [x, y] = xyOf(i); const r = cv.fx.getBoundingClientRect(); return [r.left + sx(x + S / 2), r.top + sy(y + S / 2)]; },
    practice: on => { st.practice = !!on; renderEnergy(); return true; },
    cellsList: id => { const c = C.findIndex(o => o && o.id === id); return c > 0 ? cellsOf[c].slice() : []; }, cols: () => COLS, cellS: () => S,
    capZone: id => { const c = C.findIndex(o => o && o.id === id), p = capOf[c]; return p ? { core: p.core, zone: p.zone.slice(), n: p.n } : null; },
    strikeAs: (id, j) => { const c = C.findIndex(o => o && o.id === id); const r = strike(c, j, false, c === me ? 'me' : 'bot', c === me ? 'me' : 'bot'); capTick(); myDirty = vecDirty = true; req(); return r.taken.length; },
    flagURL: (id, h) => flagBitmap(id, h).toDataURL('image/png'),
    hideUI: on => { document.body.classList.toggle('tclean', !!on); return true; },
    toScreen: (x, y) => { const r = cv.fx.getBoundingClientRect(); return [r.left + sx(x), r.top + sy(y)]; },
    frame: () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
    cellPx: () => +(k() * S).toFixed(1),
    pcOpen: u => { openProfile(u); return !$('#pcard').hidden; }, vsOf: u => { const p = players.get(safeId(u)); return p && p.vs; },
    cerOpen: n => { startCeremony(hall.get('s' + n), { replay: true }); return !!CER; },
    cerStep: () => CER ? CER.steps[CER.i] : null, cerSteps: () => CER ? CER.steps.join(',') : null, cerGo: () => cerNext(),
    crate: (k, f) => f ? crateFall(k) : (B.ch[k]++, bagTouch(), crateArrive(k, null)), bagSet: o => { Object.assign(B, o); bagTouch(); },
    folkDbg: () => ({ cur: musCur, t: mus && mus.currentTime, src: mus && mus.src, paused: !mus || mus.paused, folk: FOLK }), musNext,
    bagGet: () => B,
    submitRaw: e => { const { op, ...f } = e; submit(op, f); const r = seq[seq.length - 1]; for (let k = seq.length - 1; k >= 0 && k > seq.length - 6; k--) if (seq[k].op === op && seq[k].pid === myPid) return results.get(seq[k].id); return r && r.op; },
    asMe: id => { setMe(C.findIndex(x => x && x.id === id), true); $('#start').hidden = true; stage.classList.remove('picking'); showHUD(); },
    reb: () => ({ ...structuredClone(reb), names: reb.list.map(q => C[q[0]].n), was: reb.last ? reb.last.list.map(q => C[q[0]].n + ' ' + q[1]) : [], from: reb.last ? reb.last.from.map(q => C[q[0]].n + ' −' + q[1]) : [] }), fallenN: () => fallenList().length,
    bagInfo: () => B && { cer: B.cer, sord: B.sord, rw: B.rw, ch: B.ch, coins: B.coins, szn: B.szn },
    hallKeys: () => [...hall.keys()], nextAt: () => nextSeasonAt(), seasonN: () => season && season.n, sealedNow: () => sealed,
    fakePeers: m => { const l = []; let k = 0; for (const [id, n] of Object.entries(m)) { const c = C.findIndex(x => x && x.id === id); for (let j = 0; j < n; j++) l.push({ kind: 'viewer', by: 'fake' + (k++), presence: { c } }); } countPeers(l); return viewers; },
    cellsOrig: id => { const c = C.findIndex(x => x && x.id === id), r = []; for (let i = 0; i < orig.length; i++) if (orig[i] === c) r.push(i); return r; },
    cutInfo: () => ({ n: cuts.size, erased: cutErasedN, list: [...cuts].map(([k, z]) => ({ k, c: C[z.c].id, dl: z.dl, n: z.cells.length, held: z.cells.filter(i => own[i] === z.c).length })) }),
    ev: e => { e.id = e.id || ('t' + Math.random().toString(36).slice(2)); addEvent(e); applyStream(Math.max(e.t, modelEdge)); const r = results.get(e.id); return typeof r === 'string' ? r : r && r.list ? 'ok' : String(r); },
    at: t => { applyStream(t); return seasonT(); },
    cidx: id => C.findIndex(x => x && x.id === id),
    ownId: i => C[own[i]] ? C[own[i]].id : own[i], origId: i => C[orig[i]] ? C[orig[i]].id : orig[i],
    nb: i => nbs(i), cols: () => COLS, portPair: i => portOf.has(i) ? portOf.get(i).flatMap(l => l.to.cells) : null, city: i => cityHP.has(i), portCells: () => [...portOf.keys()],
    ringDbg: () => { const rows = {}, seen = new Uint8Array(own.length); for (let x = 0; x < own.length; x++) { if (seen[x] || !land(own[x])) continue; const q = [x], c = own[x]; seen[x] = 1; for (let k = 0; k < q.length; k++) for (const m of nbs(q[k])) if (!seen[m] && own[m] === c) { seen[m] = 1; q.push(m); } if (q.length <= HOME_CUT && q.some(j => orig[j] === c)) { const r = rows[C[c].id] = rows[C[c].id] || { bad: 0, heart: 0, sea: 0, cap: 0, port: 0, ex: [] }; const w = ringOwner(c, q); if (!w) r.sea++; else if (isHeart(c, q)) r.heart++; else if (q.some(j => capOf[c] && capOf[c].core === j)) r.cap++; else if (q.some(j => (portOf.get(j) || []).some(l => l.to.cells.some(z => own[z] === c && !q.includes(z))))) r.port++; else { r.bad++; r.ex.push(q.length + '@' + q[0]); } } } return { ring: ringRule, cuts: cuts.size, erased: cutErasedN, rows }; },
    cutDbg: (cid, i) => { const r = cutPiece(C.findIndex(x => x && x.id === cid), [i]); return { safe: r.safe, n: r.cells.length, chk: cutChk.size, ports: r.cells.filter(j => portOf.has(j)).length, home: r.cells.filter(j => orig[j] === own[j]).length }; },
    rawSet: (i, cid) => { setCell(i, C.findIndex(x => x && x.id === cid), 'test'); reconcile(seasonT()); return cuts.size; },
    stateHash: () => {
      const h = a => { let x = 2166136261; for (let q = 0; q < a.length; q++) { x ^= a[q]; x = Math.imul(x, 16777619); } return (x >>> 0).toString(16); };
      const sp = []; for (let i = 0; i < since.length; i++) if (since[i]) sp.push(i + ':' + since[i]);
      const dm = [...dmgSet].filter(i => dmgOf(i)).sort((a, b) => a - b).map(i => i + ':' + dmg[i] + ':' + dmgT[i] + ':' + dmgBy[i]);
      const pl = JSON.stringify([...players].sort().map(([k, v]) => [k, JSON.stringify(v, (kk, vv) => vv instanceof Map ? [...vv].sort() : vv instanceof Set ? [...vv].sort() : vv)]));
      return { wf: wfeed.length + ':' + h(new TextEncoder().encode(JSON.stringify(wfeed))), cuts: JSON.stringify([...cuts].sort((a, b) => a[0] - b[0])), own: h(own), core: h(core), since: h(new TextEncoder().encode(sp.join(','))), dmg: dm.length + ':' + h(new TextEncoder().encode(dm.join(','))), capFall: [...capFall].join(','), fall: JSON.stringify([fallAt, backBy]), pl: h(new TextEncoder().encode(pl)), lost: lost.map(x => x.size).join(','), cursor, nextDef, def: [...defCredit].map(x => x.toFixed(4)).join(','), act: [...activeDefense].sort().join(','), capit: JSON.stringify([...capitSince].sort()), sh: JSON.stringify([...shields].filter(([i, v]) => v[1] > seasonT()).sort((a, b) => a[0] - b[0])), adm: JSON.stringify([[...grantMap].sort(), atkOrder, [...atkCredit].map(x => x.toFixed(4)).join(',')]) };
    },
    rb: () => ({ rollbacks, rewinds, ckpts: ckpts.map(c => c.t), unsaved: unsaved(), writers: writers.length }),
    late: (u, cid, dt) => { const c = C.findIndex(x => x && x.id === cid), p = players.get(safeId(u)); if (!p) return 'no player'; let j = -1; for (const i of cellsOf[c]) { for (const m of nbs(i)) if (land(own[m]) && own[m] !== c && !canPaint(c, m)) { j = m; break; } if (j >= 0) break; } const t = timeNow() - dt; const e = { op: 'hit', c, i: j, owner: own[j], sig: '', t, pid: safeId(u), u, id: 'late' + rnd(8) }; addEvent(e); const t0 = performance.now(); applyStream(); return { ms: Math.round(performance.now() - t0), res: typeof results.get(e.id) === 'string' ? results.get(e.id) : 'ok' }; },
    snapOut: async () => { const k = sealed ? takeCkpt(closedAt - 1) : ckpts[0], b = bootOf(k, false), T0 = new Uint32Array(k.recN); let p = 0; for (let q = 0; q < k.recN; q++) { T0[q] = recT[q] - p; p = recT[q]; } delete b.rec; const s = await gz(snapPack(b)), r = await gz(snapPack({ start: season.start, T: T0, E: recE.slice(0, k.recN) })); return { t: k.t, n: season.n, recMiss, s: b64(s), r: b64(r) }; },
    opening: () => !!OPN, bootI: () => ({ how: bootHow, hits: bootHits, rewinds, recMiss, has: !!boot, t: boot && boot.t, v: SNAP_V }), bootKeep: () => bootKeep(-1), withRec, recSum: () => { let x = 0; for (let i = 0; i < recN; i++) x = (x * 31 + recT[i] * 7 + recE[i]) >>> 0; return [recN, x, recMiss]; },
    fullReplay: () => { const t0 = performance.now(), b = boot; boot = null; ckpts = []; dirtyHistory = true; applyStream(sealed ? closedAt - 1 : timeNow()); boot = b; return Math.round(performance.now() - t0); },
    seqN: () => seq.length,
    cellsOfC: c => cellsOf[c].slice(), jingLog, mus: () => mus && { n: musCur, paused: mus.paused, t: mus.currentTime, g: musG.gain.value }, musNext, cityCells: () => cityAt.map((i, k) => [i, cities[k].n, cities[k].ci, cities[k].cap]), setEn: n => { const p = players.get(myPid); if (LIVE && p) { p.energy.n = n; p.energy.f = 0; } st.energy.n = n; renderEnergy(); }, setBombs: n => { const p = players.get(myPid); if (LIVE && p) p.bombs = n; st.bombs = n; renderEnergy(); }, pen: penSound, quiz: quiz._t, bagRaw: () => B,
    shopWallet: w => store._wallet(w), shopInject: (u, b) => store.inject(u, b), shopReady: () => store.ready(), season0: () => season && season.start,
    evS: () => { let x = 2166136261; for (let i = 0; i < own.length; i++) { x ^= own[i]; x = Math.imul(x, 16777619); } return { t: timeNow(), s: JSON.stringify([x >>> 0, [...dirC].map(([c, o]) => [c, o.v && { ...o.v, pt: 0 }]), [...players].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([u, p]) => [u, p.q && [p.q.n, p.q.r, p.q.c], p.qx || 0, p.bombs, p.stats.painted])]) }; },
    bombsOf: u => { const p = players.get(safeId(u)); const t = season.start + timeNow(); return p ? [p.bombs, capacity(p, t), interval(p, t)] : null; },
    supWrite: (id, d) => db.collection('supportersV2').doc(id).set(d), donAt: (u, t) => donAt(u, t || Date.now()), capOf: u => { const p = players.get(safeId(u)); return p ? [capacity(p, Date.now()), Math.round(interval(p, Date.now())), p.rank, p.bombs] : null; }, openPanel: k => openPanel(k),
    wfeed: () => wfeed.map(e => [e.k, e.a, e.b, e.n]), wtext: () => wfeed.slice(-8).map(wText), panel: (k, t) => { if (t) rankTab = t; openPanel(k); },
    why: () => { const m = {}; for (const v of results.values()) { const k = typeof v === 'string' ? v : v === true ? 'true' : v && v.list ? 'ok' : String(v); m[k] = (m[k] || 0) + 1; } return m; },
    cellsOf: id => { const c = C.findIndex(x => x && x.id === id); return c > 0 ? cellsOf[c].length : -1; },
  };
  start();
}
