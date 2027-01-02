/* Пакт о союзе: лист с текстом, подпись мышкой или пальцем, сургуч со свечи и печать, разрыв и огонь.
   Правила союзов и хранение подписей живут в game.js (acceptAlly), здесь только вид. */
window.PWPact = host => {
  const ru = host.lang !== 'en', t = (a, b) => ru ? a : b, esc = host.esc, G = 511, BW = 142, BH = 68, SMAX = 1000, INK = 15 * G;
  const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', IX = {}; for (let i = 0; i < 64; i++) IX[AB[i]] = i;
  // ---------- названия стран: родительный и винительный падеж, английский артикль ----------
  const CASE = { BIH: ['Босния и Герцеговина', 'Боснии и Герцеговины', 'Боснию и Герцеговину'], BLR: ['Беларусь', 'Беларуси', 'Беларусь'], CYN: ['Северный Кипр', 'Северного Кипра', 'Северный Кипр'], CYP: ['Кипр', 'Кипра', 'Кипр'], LTU: ['Литва', 'Литвы', 'Литву'], LUX: ['Люксембург', 'Люксембурга', 'Люксембург'], MKD: ['Северная Македония', 'Северной Македонии', 'Северную Македонию'], NLD: ['Нидерланды', 'Нидерландов', 'Нидерланды'], POL: ['Польша', 'Польши', 'Польшу'], UKR: ['Украина', 'Украины', 'Украину'], UNK: ['Косово', 'Косово', 'Косово'], AZE: ['Азербайджан', 'Азербайджана', 'Азербайджан'] };
  const cs = (c, k) => { const id = host.id(c), n = host.country(c); if (!ru) return (id === 'NLD' || id === 'GBR' ? (k ? 'the ' : 'The ') : '') + n; const q = CASE[id]; return q ? q[k] : /ия$/.test(n) ? n.slice(0, -1) + ['я', 'и', 'ю'][k] : n; };
  const B = (c, k) => '<b>' + esc(cs(c, k)).replace(/ /g, '\u00a0') + '</b>', many = c => host.id(c) === 'NLD';
  const TX = [
    { h: t('Карандашом на последней карте', 'In pencil on the last map'), s: t('Карандаш', 'Pencil'), p: (a, b) => ru ? [`Мы, правители ${B(a, 1)} и ${B(b, 1)}, пишем свои имена рядом.`, 'Мои границы открыты для твоих армий, твои открыты для моих. Ни одна наша пуля не полетит в союзника.', 'Мы знаем: чернил у Картографа хватит на одно имя. Но сегодня мы пишем карандашом, и пока он не стёрт, мы стоим вместе.'] : [`We, the rulers of ${B(a, 1)} and ${B(b, 1)}, write our names side by side.`, 'My borders are open to your armies, and yours are open to mine. Not one of our bullets will fly at an ally.', 'We know the Cartographer has ink for only one name. But today we write in pencil, and until it is rubbed out, we stand together.'] },
    { h: t('Клятва двух корон', 'Oath of two crowns'), s: t('Клятва', 'Oath'), p: (a, b) => ru ? [`${B(a, 0)} и ${B(b, 0)} клянутся перед всей Европой.`, 'Твой враг — мой враг.<br>Твоя дорога — моя дорога.<br>Твоя столица не услышит моих пушек.', 'Кто нарушит слово, того не спасёт ни стена, ни море. Картограф вычеркнет его имя первым.'] : [`${B(a, 0)} and ${B(b, 1)} swear before all of Europe.`, 'Your enemy is my enemy.<br>Your road is my road.<br>Your capital will never hear my guns.', 'Whoever breaks this word, no wall and no sea will save them. The Cartographer will cross out their name first.'] },
    { h: t('Договор волков', 'Treaty of wolves'), s: t('Волки', 'Wolves'), p: (a, b) => ru ? ['Мы не друзья. Мы пока не враги.', `${B(a, 0)} ${many(a) ? 'пропускают' : 'пропускает'} ${B(b, 2)}. ${B(b, 0)} ${many(b) ? 'пропускают' : 'пропускает'} ${B(a, 2)}. Всех остальных мы делим по дороге.`, 'За три часа до конца бумага сгорит, и каждый вспомнит, что корона одна. До тех пор спим спокойно. Почти.'] : ['We are not friends. We are not enemies yet.', `${B(a, 0)} lets ${B(b, 1)} through. ${B(b, 0)} lets ${B(a, 1)} through. Everyone else we split along the way.`, 'Three hours before the end this paper will burn, and each of us will remember there is only one crown. Until then we sleep soundly. Almost.'] }
  ];
  const NOTE = t('Союз действует, пока его не разорвут, и не дольше чем до последних трёх часов войны.', 'The alliance holds until someone breaks it, and no longer than the last three hours of the war.');
  // ---------- подпись: штрихи ↔ строка ----------
  const put = (x, y) => { const v = Math.max(0, Math.min(G, Math.round(x))) << 9 | Math.max(0, Math.min(G, Math.round(y))); return AB[v >> 12] + AB[v >> 6 & 63] + AB[v & 63]; };
  // лишние точки убираем, пока подпись не уместится: простая остаётся как нарисована, сложный рисунок становится чуть грубее
  function thin(P, e) {
    if (P.length < 3) return P; const keep = new Uint8Array(P.length), st = [[0, P.length - 1]]; keep[0] = keep[P.length - 1] = 1;
    while (st.length) { const [a, b] = st.pop(), [ax, ay] = P[a], dx = P[b][0] - ax, dy = P[b][1] - ay, d = dx * dx + dy * dy; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const px = P[i][0] - ax, py = P[i][1] - ay, u = d ? Math.max(0, Math.min(1, (px * dx + py * dy) / d)) : 0, q = Math.hypot(px - u * dx, py - u * dy); if (q > m) { m = q; k = i; } } if (m > e && k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } }
    return P.filter((_, i) => keep[i]);
  }
  function pack(L) { for (let e = 1.3; ; e *= 1.3) { const s = L.map(P => thin(P, e).map(q => put(q[0], q[1])).join('')).join('.'); if (s.length <= SMAX || e > 400) return s.slice(0, SMAX); } }
  const unpack = s => String(s || '').split('.').slice(0, 40).map(q => { const P = []; for (let i = 0; i + 2 < q.length; i += 3) { const v = (IX[q[i]] | 0) << 12 | (IX[q[i + 1]] | 0) << 6 | (IX[q[i + 2]] | 0); P.push([v >> 9, v & G]); } return P; });
  const n1 = x => x.toFixed(1), len = P => { let d = 0; for (let i = 1; i < P.length; i++) d += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return d; };
  // плавные линии остаются плавными, а острые углы короны или молнии — острыми
  function line(P0) {
    const P = P0.map(([x, y]) => [x * BW / G, y * BH / G]); if (!P.length) return ''; if (P.length === 1) return `M${n1(P[0][0])} ${n1(P[0][1])}l.1 0`; let d = `M${n1(P[0][0])} ${n1(P[0][1])}`;
    for (let i = 1; i < P.length - 1; i++) { const [x, y] = P[i], ax = P[i - 1][0] - x, ay = P[i - 1][1] - y, bx = P[i + 1][0] - x, by = P[i + 1][1] - y, la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1, R = (ax * bx + ay * by) / la / lb < -0.35 ? 9 : 1.6, ra = Math.min(la / 2, R) / la, rb = Math.min(lb / 2, R) / lb; d += `L${n1(x + ax * ra)} ${n1(y + ay * ra)}Q${n1(x)} ${n1(y)} ${n1(x + bx * rb)} ${n1(y + by * rb)}`; }
    const z = P[P.length - 1]; return d + `L${n1(z[0])} ${n1(z[1])}`;
  }
  const inkSvg = L => { const d = L.map(line).join(''); return d ? `<path d="${d}"/><path class="nb" d="${d}"/>` : ''; };
  const nick = u => { const n = host.name(u), z = Math.min(30, 250 / Math.max(6, [...n].length)); return `<text class="nk" x="71" y="${(40 + z / 5).toFixed(1)}" text-anchor="middle" font-size="${z.toFixed(1)}">${esc(n)}</text>`; };
  // ---------- сургуч ----------
  function blob(cx, cy, r, n, j, seed) {
    let q = seed * 7919 % 233280; const rnd = () => (q = (q * 9301 + 49297) % 233280) / 233280, P = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = r * (1 + (rnd() * 2 - 1) * j); P.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]); }
    let d = `M${n1((P[n - 1][0] + P[0][0]) / 2)} ${n1((P[n - 1][1] + P[0][1]) / 2)}`; for (let i = 0; i < n; i++) { const [x, y] = P[i], [X, Y] = P[(i + 1) % n]; d += `Q${n1(x)} ${n1(y)} ${n1((x + X) / 2)} ${n1((y + Y) / 2)}`; } return d + 'Z';
  }
  const WX = 170, WY = 74, drop = (x, y, r, i) => `<g class="wd" style="transform-origin:${x}px ${y}px"><path d="${blob(x, y, r, 14, 0.09, 3 + i)}" fill="#7E1013"/><ellipse cx="${n1(x - r * 0.3)}" cy="${n1(y - r * 0.36)}" rx="${n1(r * 0.28)}" ry="${n1(r * 0.17)}" fill="#D06A62" opacity=".8"/></g>`;
  const D1 = [[WX - 3, WY + 2, 13], [WX + 24, WY - 17, 5], [WX - 24, WY - 11, 3.4], [WX + 13, WY + 27, 3]], D2 = [[WX + 5, WY, 21], [WX - 33, WY + 19, 4.4], [WX + 38, WY + 6, 3.2], [WX - 13, WY - 34, 2.6]];
  const RING = '<g fill="none" stroke="#5A0A0C" stroke-width="3.4"><circle cx="-8" r="12"/><circle cx="8" r="12"/></g><g fill="none" stroke="#D0625C" stroke-width="1.2" opacity=".8"><circle cx="-8.6" cy="-.9" r="12"/><circle cx="7.4" cy="-.9" r="12"/></g>';
  const SEAL = `<g transform="translate(${WX} ${WY})"><g class="ws"><path d="${blob(0, 0, 40, 18, 0.1, 9)}" fill="#8E1519"/><circle r="29" fill="#A31D20" stroke="#6E0D10" stroke-width="3"/><path d="M-22 -16A29 29 0 0 1 10 -26" stroke="#D98A80" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>${RING}</g></g>`;
  const wax = n => n < 1 ? '' : D1.slice(n > 2 ? 1 : 0).map((q, i) => drop(q[0], q[1], q[2], i)).join('') + (n > 1 ? D2.slice(n > 2 ? 1 : 0).map((q, i) => drop(q[0], q[1], q[2], i + 5)).join('') : '') + (n > 2 ? SEAL : '');
  // ---------- лист ----------
  // P: {v, a, b, u:[кто, кто], s:[подпись|'' , …], n, t}; на листе слева тот, кто предложил
  const hid = new Set((() => { try { return JSON.parse(localStorage.getItem('pixwar-pact-hid') || '[]'); } catch (e) { return []; } })());
  const sign = (P, i, own) => own ? '' : P.s[i] ? host.wiped(P.u[i]) || hid.has(P.u[i]) || !host.known(P.u[i]) ? nick(P.u[i]) : inkSvg(unpack(P.s[i])) : `<text class="ph" x="71" y="42" text-anchor="middle">${esc(t('место для подписи', 'sign here'))}</text>`;
  const sheet = (P, st, mine) => { const x = TX[P.v] || TX[0]; return `<div class="pcp"><div class="pcn">${esc(P.n ? t('Пакт № ', 'Pact No. ') + P.n + ' · ' + host.when(P.t) : t('Пакт о союзе', 'Pact of alliance'))}</div><div class="pcfl">${host.flag(P.a, 31)}<i></i>${host.flag(P.b, 31)}</div><div class="pcb"><h2 id="pch">${esc(x.h)}</h2>${x.p(P.a, P.b).map(q => `<p>${q}</p>`).join('')}<p class="pcu">${esc(NOTE)}</p></div><div class="pcs">${[0, 1].map(i => `<div class="sg"><div class="bx"${mine === i ? ' data-me="1"' : ''}><svg viewBox="0 0 142 68" aria-hidden="true">${sign(P, i)}</svg></div><b>${esc(P.u[i] ? host.name(P.u[i]) : '')}</b><small>${esc(cs(i ? P.b : P.a, 0))}</small></div>`).join('')}<svg class="wx" viewBox="0 0 340 170" aria-hidden="true">${wax(st)}</svg></div></div>`; };
  const draft = P => { const x = TX[P.v] || TX[0], ar = (k, a, c) => `<button type="button" class="pca ${k}" data-pc="${k}" aria-label="${esc(a)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${c}"/></svg></button>`; return `<div class="pcp pcd"><div class="pcn">${esc(t('Текст ', 'Text ') + (P.v + 1) + t(' из ', ' of ') + TX.length)}</div><div class="pcfl">${host.flag(P.a, 31)}<i></i>${host.flag(P.b, 31)}</div>${ar('pv', t('Предыдущий текст', 'Previous text'), 'M15 4 7 12l8 8')}${ar('nx', t('Следующий текст', 'Next text'), 'M9 4l8 8-8 8')}<div class="pcb"><h2 id="pch">${esc(x.h)}</h2>${x.p(P.a, P.b).map(q => `<p>${q}</p>`).join('')}<p class="pcu">${esc(NOTE)}</p></div><div class="pcs"><div class="bx on" data-me="1"><svg viewBox="0 0 142 68" aria-hidden="true"></svg></div><div class="pcm"><b>${esc(host.name(P.u[0]))}</b><small>${esc(cs(P.a, 0))}</small><button type="button" data-pc="wash">${esc(t('Стереть', 'Erase'))}</button></div></div></div>`; };
  const STICK = '<g class="stk"><g transform="rotate(38)"><rect x="-7" y="-128" width="14" height="124" rx="3" fill="#8E1519"/><rect x="-7" y="-128" width="4.500" height="124" rx="2" fill="#B8393A" opacity=".8"/><path d="M-7-8h14l-3 9q-4 5-8 0z" fill="#6E0D10"/></g><g class="flm"><path d="M0-1c-9 0-11-9-6-17 2 4 4 4 4 0 0-7 3-11 6-15 0 8 8 12 7 21-1 7-5 11-11 11z" fill="#F08A24"/><path d="M0-2c-5 0-6-5-3-10 3 1 3-3 4-6 3 5 5 7 4 11-1 3-2 5-5 5z" fill="#FFE58A"/></g></g>';
  const STAMP = '<g class="stp"><path d="M-15-92c0-14 30-14 30 0 0 9-8 12-8 24h-14c0-12-8-15-8-24z" fill="#5B3218"/><path d="M-11-92c1-7 8-8 12-7-6 2-8 6-7 14z" fill="#A5714A"/><rect x="-10" y="-70" width="20" height="8" rx="2" fill="#E3B04B"/><path d="M-9-62h18l12 40h-42z" fill="#C98F2B"/><path d="M-5-62h4l-6 40h-9z" fill="#F3D27C"/><ellipse cy="-20" rx="31" ry="10" fill="#E3B04B"/><path d="M-31-20v13c0 6 14 10 31 10s31-4 31-10v-13c0 6-14 10-31 10s-31-4-31-10z" fill="#A87420"/></g>';
  // ---------- окно ----------
  let W = null;
  const $ = (q, r) => (r || W.el).querySelector(q), an = (el, f, o) => { if (!el || host.calm()) return Promise.resolve(); const a = el.animate(f, { fill: 'both', easing: 'ease', ...o }); return a.finished.catch(() => {}); }, wait = ms => new Promise(r => setTimeout(r, host.calm() ? 0 : ms));
  const wide = () => innerHeight <= 520 && innerWidth > innerHeight, SZ = () => wide() ? [760, 366] : [400, 640];
  function fit(ms) {
    if (!W) return; const w = $('.pcw'), pg = $('.pcp', w), v = $('.pcv').getBoundingClientRect(), wd = wide(); w.classList.toggle('w', wd); const [pw, ph] = SZ(), base = Math.min((v.width - 16) / pw, (v.height - 22) / ph, 1.25);
    // длинные названия стран: текст чуть мельче, чтобы не наехать на подписи
    if (W.fitK !== W.sk + wd + W.fonts) { W.fitK = W.sk + wd + W.fonts; const b = $('.pcb', pg), lim = solo() ? wd ? 320 : 360 : wd ? 326 : 372; let z = wd ? 20 : 23; for (; z > 14; z -= 0.5) { pg.style.setProperty('--pf', z + 'px'); if (b.scrollHeight <= lim) break; } }
    let k = base, cx = pw / 2, cy = ph / 2; const s = $('.pcs', pg), sx = s.offsetLeft, sy = s.offsetTop;
    if (W.cam === 'sign') { const q = $('[data-me]', pg), x = sx + q.parentNode.offsetLeft + q.offsetLeft, y = sy + q.parentNode.offsetTop + q.offsetTop; k = Math.min(v.width * 0.95 / BW, v.height * 0.9 / BH, 4.4); cx = x + BW / 2; cy = y + BH / 2; }
    else if (W.cam === 'wax') { k = Math.min(v.width * 0.96 / 340, v.height * 0.8 / 200, base * 1.9, 2.2); cx = sx + 170; cy = sy + (wd ? 50 : 34); }
    w.style.transitionDuration = host.calm() || !ms ? '0ms' : ms + 'ms'; w.style.width = pw + 'px'; w.style.height = ph + 'px'; w.style.transform = `translate(${n1(v.width / 2 - cx * k)}px,${n1(v.height / 2 - cy * k)}px) scale(${k.toFixed(4)})`;
    const fx = $('.pcfx', w); fx.style.left = sx + 'px'; fx.style.top = sy + 'px';
  }
  const cur = () => W.mode === 'see' ? W.P : { v: W.v, a: W.mode === 'in' ? W.c : host.me(), b: W.mode === 'in' ? host.me() : W.c, u: W.mode === 'in' ? [W.D.u, host.uid()] : [host.uid(), host.who(W.c)], s: W.mode === 'in' ? [W.D.s, ''] : [W.sig || '', ''], n: 0, t: 0 };
  const mineAt = () => W.mode === 'in' ? 1 : W.mode === 'new' ? 0 : -1;
  const solo = () => W.mode === 'new' && W.step === 'sign'; // новый пакт: всё на одном листе
  function paper(st) { const P = cur(), h = solo() ? draft(P) : sheet(P, st === undefined ? W.mode === 'see' ? 3 : W.mode === 'in' ? 1 : 0 : st, mineAt()); $('.pch').innerHTML = h; W.sk = P.v + ':' + P.a + ':' + P.b; W.fitK = ''; fit(0); if (solo()) { show(); ink(); } }
  const btn = (k, x, cl, o) => `<button type="button" class="${cl || ''}" data-pc="${k}"${o || ''}>${esc(x)}</button>`;
  function foot() {
    const f = $('.pcf'), P = cur(), say = W.err ? `<p class="pce" role="alert">${esc(W.err)}</p>` : W.note ? `<p role="status">${esc(W.note)}</p>` : ''; W.el.dataset.step = solo() ? 'solo' : W.step;
    let h = '';
    if (W.step === 'rep') { const L = [0, 1].filter(i => P.s[i] && P.u[i] !== host.uid() && !host.wiped(P.u[i])); h = `<p>${esc(t('Чей рисунок грубый или обидный?', 'Whose drawing is rude or offensive?'))}</p><div class="pcr">${L.map(i => btn('rep' + i, host.name(P.u[i]))).join('')}${btn('back', t('Назад', 'Back'))}</div>`; }
    else if (solo()) h = `<div class="ink" aria-hidden="true"><i></i></div>` + (say || `<p>${esc(W.touch ? t('Нарисуй пальцем свою подпись. Её увидят все, поэтому не ставь настоящую.', 'Draw your signature with your finger. Everyone will see it, so don’t use your real one.') : t('Нарисуй мышкой свою подпись. Её увидят все, поэтому не ставь настоящую.', 'Draw your signature with your mouse. Everyone will see it, so don’t use your real one.'))}</p>`) + `<div class="pcr">${btn('done', t('Запечатать и отправить', 'Seal and send'), 'gold big')}</div>`;
    else if (W.step === 'read' && W.mode === 'in') h = (say || `<p>${esc(t('Подпись ' + cs(W.c, 1) + ' уже стоит. Твоя очередь.', cs(W.c, 0) + ' has already signed. Your turn.'))}</p>`) + `<div class="pcr">${btn('no', t('Отказать', 'Refuse'))}${btn('sign', t('Подписать', 'Sign it'), 'gold')}</div>` + (P.s[0] && !host.wiped(P.u[0]) && !hid.has(P.u[0]) ? btn('rep', t('Пожаловаться на рисунок', 'Report the drawing'), 'lnk') : '');
    else if (W.step === 'read') { const me = host.me(), my = host.live(P) && (P.a === me || P.b === me), ow = host.owner() ? [0, 1].map(i => btn('wipe' + i, (host.wiped(P.u[i]) ? t('Вернуть рисунок: ', 'Restore drawing: ') : t('Стереть рисунок: ', 'Erase drawing: ')) + host.name(P.u[i]), 'lnk')).join('') : '', rp = [0, 1].some(i => P.u[i] !== host.uid() && !host.wiped(P.u[i]) && !hid.has(P.u[i]));
      h = say + (W.ask ? `<p>${esc(t('Разорвать союз сразу? Мелкие участки, до которых ты шёл через его землю, могут пропасть. Снова сойтись можно только через час.', 'Break the alliance right now? Small patches you reached through its land may be lost. You can only make up again in an hour.'))}</p><div class="pcr">${btn('keep', t('Оставить', 'Keep it'))}${btn('brk', t('Разорвать', 'Break it'), 'red')}</div>` : `<div class="pcr">${my ? btn('ask', t('Разорвать союз', 'Break alliance')) : ''}${btn('go', t('На карте', 'Show on map'))}${btn('x', t('Закрыть', 'Close'), 'gold')}</div>` + (ow || (rp ? btn('rep', t('Пожаловаться на рисунок', 'Report a drawing'), 'lnk') : ''))); }
    else if (W.step === 'sign') h = `<div class="ink" aria-hidden="true"><i></i></div><p>${esc(W.err || W.note || (W.touch ? t('Распишись пальцем: нарисуй что угодно. Это увидят все, поэтому не ставь настоящую подпись.', 'Sign with your finger: draw anything. Everyone will see it, so don’t use your real signature.') : t('Распишись мышкой: нарисуй что угодно. Это увидят все, поэтому не ставь настоящую подпись.', 'Sign with your mouse: draw anything. Everyone will see it, so don’t use your real signature.')))}</p><div class="pcr">${btn('back', t('Назад', 'Back'))}${btn('wash', t('Стереть', 'Erase'))}${btn('done', t('Готово', 'Done'), 'gold')}</div>`;
    else if (W.step === 'seal') h = (say || `<p>${esc(t('Сургуч горячий. Приложи печать.', 'The wax is hot. Press the seal.'))}</p>`) + `<div class="pcr">${btn('seal', t('Приложить печать', 'Press the seal'), 'gold')}</div>`;
    else if (W.step === 'end') h = `<p class="pcok" role="status">${esc(W.note)}</p>${W.mode === 'new' ? '' : `<div class="pcr">${btn('x', t('К войне', 'Back to war'), 'gold')}</div>`}`;
    f.innerHTML = h; if (W.step === 'sign') ink(); if (f.offsetHeight !== W.fh) { W.fh = f.offsetHeight; if (!W.cam && W.step !== 'end') fit(0); }
    const a = f.querySelector('.gold') || f.querySelector('button'); if (a && !a.disabled) a.focus({ preventScroll: true });
  }
  // ---------- рисование ----------
  const size = L => { let a = G, b = G, c = 0, d = 0; for (const P of L) for (const [x, y] of P) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return Math.max(c - a, d - b); };
  const okInk = () => W.L.reduce((n, P) => n + len(P), 0) >= 150 && size(W.L) >= 70 && W.L.reduce((n, P) => n + P.length, 0) >= 4;
  function ink() { const u = W.L.reduce((n, P) => n + len(P), 0), i = $('.ink i'); if (i) i.style.transform = `scaleX(${Math.max(0, 1 - u / INK).toFixed(3)})`; const d = $('[data-pc=done]'), w = $('[data-pc=wash]'); if (d) d.disabled = W.busy || !okInk(); if (w) w.disabled = W.busy || !W.L.length; }
  const show = () => { const s = $('[data-me] svg'); if (s) s.innerHTML = W.L.length || !solo() ? inkSvg(W.L) : `<text class="ph" x="71" y="37" text-anchor="middle" style="font-size:7.5px">${esc(t('распишись здесь', 'sign here'))}</text>`; };
  function pen(e) {
    const bx = e.target.closest('[data-me]'); if (!W || W.step !== 'sign' || W.busy || !bx || e.isPrimary === false || e.button > 0) return; e.preventDefault(); const used = W.L.reduce((n, P) => n + len(P), 0); if (used >= INK || W.L.length >= 40) { W.err = t('Чернила кончились. Сотри и нарисуй заново или отправляй так.', 'You’re out of ink. Erase and start over, or send it as it is.'); foot(); return; }
    const r = bx.getBoundingClientRect(), at = q => [Math.max(0, Math.min(G, (q.clientX - r.left) / r.width * G)), Math.max(0, Math.min(G, (q.clientY - r.top) / r.height * G))], P = [at(e)]; let left = INK - used, sm = P[0], snd = 0; W.L.push(P); W.pen = true; const S = $('svg', bx), done = inkSvg(W.L.slice(0, -1)); let raf = 0, tip = P[0], first = true; const draw = () => { raf = 0; const l = P[P.length - 1]; S.innerHTML = done + inkSvg([tip && (P.length < 2 || Math.hypot(tip[0] - l[0], tip[1] - l[1]) > 1) ? [...P, tip[0] === l[0] && tip[1] === l[1] ? [l[0] + 0.5, l[1]] : tip] : P]); if (first) first = false; else ink(); };
    const mv = q => { if (q.pointerId !== e.pointerId) return; for (const z of q.getCoalescedEvents && q.getCoalescedEvents().length ? q.getCoalescedEvents() : [q]) { const p = at(z); tip = left > 4 ? p : null; sm = [sm[0] + (p[0] - sm[0]) * 0.62, sm[1] + (p[1] - sm[1]) * 0.62]; const l = P[P.length - 1], d = Math.hypot(sm[0] - l[0], sm[1] - l[1]); if (d < 3.2 || d > left) continue; left -= d; P.push(sm); } const now = performance.now(); if (now - snd > 170) { snd = now; host.sfx.pen(); } if (!raf) raf = requestAnimationFrame(draw); };
    const up = q => { if (q.pointerId !== e.pointerId) return; window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); if (!W) return; W.pen = false; tip = null; const p = at(q), l = P[P.length - 1]; if (q.type === 'pointerup' && Math.hypot(p[0] - l[0], p[1] - l[1]) > 3) P.push(p); cancelAnimationFrame(raf); draw(); };
    window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true); draw(); setTimeout(() => { host.sfx.pen(); ink(); }, 0);
  }
  // ---------- сцены ----------
  // палочка сургуча наклоняется над листом, капли срываются и расплываются
  async function drip(L, big) {
    const w = W; w.cam = 'wax'; fit(650); await wait(560); if (W !== w) return; const fx = $('.pcfx'); fx.innerHTML = `<g transform="translate(${WX + 4} ${WY - 96})">${STICK}</g><g class="fal"></g>`; const st = $('.stk', fx), fal = $('.fal', fx), wx = $('.wx');
    await an(st, [{ transform: 'translate(150px,-170px)', opacity: 0 }, { transform: 'translate(0,0)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' }); if (W !== w) return;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); wx.appendChild(g);
    for (let i = 0; i < (big ? 4 : 3); i++) {
      fal.innerHTML = `<path d="M${WX + 2} ${WY - 92}c5 7 6 10 6 14a6 6 0 0 1-12 0c0-4 1-7 6-14z" fill="#A31D20"/>`; await an(fal.firstChild, [{ transform: 'translateY(0) scale(.6)' }, { transform: 'translateY(86px) scale(1)' }], { duration: 300 - i * 25, easing: 'cubic-bezier(.6,0,1,.6)' }); if (W !== w) return; fal.innerHTML = ''; host.sfx.drip();
      const add = i === 0 ? L.slice(0, 1) : L.slice(i, i + 1); if (i > 0 || !host.calm()) an(g.firstChild, [{ transform: 'scale(1)' }, { transform: `scale(${1.13 + i * 0.03})` }, { transform: 'scale(1)' }], { duration: 260 });
      for (const q of add) { g.insertAdjacentHTML('beforeend', drop(q[0], q[1], q[2], big ? 5 + i : i)); an(g.lastChild, [{ transform: 'scale(.2)' }, { transform: 'scale(1.18)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 260 }); } await wait(130);
    }
    an(st, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(150px,-170px)', opacity: 0 }], { duration: 380, easing: 'ease-in' }).then(() => { if (W === w && $('.pcfx .stk')) $('.pcfx .stk').parentNode.remove(); }); await wait(200);
  }
  async function send() {
    const w = W, i = mineAt(), s = pack(w.L); w.busy = true; ink();
    if (w.mode === 'in') { $('.pcf').innerHTML = ''; await drip(D2, true); if (W !== w) return; w.sig = s; w.busy = false; w.step = 'seal'; $('.pcfx').innerHTML = `<g transform="translate(${WX} ${WY - 34})">${STAMP}</g>`; an($('.stp'), [{ transform: 'translateY(-150px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,.8,.3,1)' }).then(() => { if (W === w && w.step === 'seal') $('.stp').classList.add('hov'); }); foot(); return; }
    const was = host.offer(w.c), r = await host.send(1, w.c, { v: w.v, s }); if (W !== w) return;
    if (r !== true) { w.busy = false; w.err = typeof r === 'string' ? r : t('Не получилось. Попробуй ещё раз', 'Something went wrong. Try again'); foot(); return; }
    // пока ты рисовал, он прислал свой пакт: игра уже соединила обе подписи
    if (was) { w.busy = false; const P = host.pact(w.c); if (P) { w.mode = 'see'; w.P = P; w.step = 'end'; w.note = t('Союз заключён', 'Alliance made'); w.cam = ''; foot(); paper(3); w.mode = 'done'; return; } }
    const r0 = $('[data-me]').getBoundingClientRect(); w.sig = s; w.step = 'send'; w.el.dataset.step = 'send'; $('.pcf').innerHTML = ''; paper(0); const q = $('.sg svg'), r1 = q.getBoundingClientRect(), kk = $('.pcw').getBoundingClientRect().width / SZ()[0] || 1;
    an($('.pcb'), [{ opacity: 0.35 }, { opacity: 1 }], { duration: 300 }); await an(q, [{ transformOrigin: '0 0', transform: `translate(${n1((r0.left - r1.left) / kk)}px,${n1((r0.top - r1.top) / kk)}px) scale(${(r0.width / r1.width).toFixed(3)})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)' }); if (W !== w) return;
    await drip(D1, false); if (W !== w) return; w.cam = ''; w.step = 'end'; w.note = t('Пакт отправлен. ', 'The pact is on its way. ') + t(cs(w.c, 0) + (many(w.c) ? ' увидят' : ' увидит') + ' твою подпись и решит, ставить ли свою.', cs(w.c, 0) + ' will see your signature and decide whether to add theirs.'); if (ru && many(w.c)) w.note = w.note.replace('решит', 'решат'); foot(); fit(450); await wait(560); if (W !== w) return;
    // лист складывается и улетает союзнику
    host.sfx.paper(); const h = $('.pch'); await an(h, [{ transform: 'none' }, { transform: 'perspective(900px) rotateX(58deg) scale(.7)', offset: 0.35 }, { transform: `translate(${wide() ? 300 : 120}px,-${wide() ? 420 : 760}px) rotate(16deg) scale(.12)`, opacity: 0.3 }], { duration: 900, easing: 'cubic-bezier(.5,0,.8,.5)' }); if (W !== w) return; h.style.visibility = 'hidden'; await new Promise(q => setTimeout(q, 550)); if (W === w) close();
  }
  async function seal() {
    const w = W; if (w.busy) return; w.busy = true; $('[data-pc=seal]').disabled = true; const r = await host.send(2, w.c, { s: w.sig }); if (W !== w) return;
    if (r !== true) { w.step = 'end'; w.busy = false; $('.pcfx').innerHTML = ''; w.cam = ''; w.note = typeof r === 'string' ? r : t('Не получилось. Попробуй ещё раз', 'Something went wrong. Try again'); w.mode = 'done'; foot(); fit(400); return; }
    w.P = host.pact(w.c); const st = $('.stp'), wx = $('.wx'); st.classList.remove('hov'); $('.pcf').innerHTML = '';
    await an(st, [{ transform: 'translateY(0)' }, { transform: 'translateY(-34px)', offset: 0.45 }, { transform: 'translateY(40px) scale(1,.96)' }], { duration: 420, easing: 'cubic-bezier(.5,0,.9,.5)' }); if (W !== w) return; host.sfx.seal(); wx.innerHTML = wax(3);
    an($('.ws', wx), [{ transform: 'scale(.72)' }, { transform: 'scale(1.06)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 320 }); an($('.pch'), [{ transform: 'none' }, { transform: 'translate(3px,4px) rotate(.3deg)' }, { transform: 'translate(-3px,-2px)' }, { transform: 'none' }], { duration: 240 }); await wait(420); if (W !== w) return;
    await an(st, [{ transform: 'translateY(40px)', opacity: 1 }, { transform: 'translateY(-160px)', opacity: 0 }], { duration: 460, easing: 'ease-in' }); if (W !== w) return; $('.pcfx').innerHTML = ''; w.step = 'end'; w.busy = false; w.note = t('Союз заключён', 'Alliance made'); w.mode = 'done'; foot(); if (w.P) { const h = sheet(w.P, 3, -1); $('.pch').innerHTML = h; w.fitK = ''; } w.cam = ''; fit(600);
  }
  // ---------- открыть, закрыть, обновить ----------
  function close() { if (!W) return; const w = W; W = null; clearInterval(w.iv); window.removeEventListener('keydown', w.key, true); window.removeEventListener('resize', w.rs); w.el.remove(); if (w.back && w.back.isConnected && w.back.focus) w.back.focus({ preventScroll: true }); if (w.after && w.step !== 'end') w.after(); if (host.shut) host.shut(); }
  function open(o) {
    if (W) return false; const el = document.createElement('div'); el.id = 'pact'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pch');
    el.innerHTML = `<div class="pcg" aria-hidden="true"></div><button type="button" class="pcx" data-pc="x" aria-label="${esc(t('Закрыть', 'Close'))}">×</button><div class="pcv"><div class="pcw"><div class="pch"></div><svg class="pcfx" viewBox="0 0 340 170" aria-hidden="true"></svg></div></div><div class="pcf"></div>`;
    W = { el, mode: o.mode, c: o.c || 0, P: o.P || null, D: o.D || null, v: o.mode === 'in' ? o.D.v : o.mode === 'new' ? last() : 0, step: o.mode === 'new' ? 'sign' : 'read', cam: '', L: [], err: '', note: '', busy: false, ask: !!o.ask, sk: '', fitK: '', fonts: 0, after: o.after, back: document.activeElement, touch: matchMedia('(pointer:coarse)').matches };
    const w = W; w.key = e => { if (W !== w) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); act(!solo() && (w.step === 'sign' || w.step === 'rep') ? 'back' : 'x'); } else if (w.step === 'sign' && (e.key === 'x' || e.key === 'X' || e.key === 'х' || e.key === 'Х') && !w.busy) { w.L = [[[170, 120], [340, 390]], [[340, 120], [170, 390]]]; w.L = w.L.map(([a, b]) => [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]); show(); ink(); } else if (solo() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !w.busy) act(e.key === 'ArrowLeft' ? 'pv' : 'nx'); else if (e.key === 'Tab') { const L = [...el.querySelectorAll('button:not([disabled])')].filter(b => b.offsetParent), i = L.indexOf(document.activeElement); if (L.length && (e.shiftKey ? i <= 0 : i === L.length - 1 || i < 0)) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } } e.stopPropagation(); };
    w.rs = () => fit(0); window.addEventListener('keydown', w.key, true); window.addEventListener('resize', w.rs); el.addEventListener('pointerdown', pen); el.addEventListener('touchstart', e => { if (W === w && w.step === 'sign' && !w.busy && e.target.closest('[data-me]') && e.cancelable) e.preventDefault(); }, { passive: false }); if (host.warm) setTimeout(host.warm, 120); el.addEventListener('click', e => { const b = e.target.closest('[data-pc]'); if (b && !b.disabled) act(b.dataset.pc); });
    document.body.appendChild(el); paper(); foot(); fit(0); w.iv = setInterval(tick, 1000);
    Promise.all([document.fonts.load('20px Hand', t('Пакт', 'Pact')), document.fonts.ready]).then(() => { if (W === w) { w.fonts = 1; fit(0); } }, () => {});
    host.sfx.paper(); an($('.pch'), w.mode === 'see' ? [{ transform: 'translateY(26px)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translateY(-70%) rotate(-7deg)', opacity: 0 }, { transform: 'translateY(6px) rotate(.8deg)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], { duration: w.mode === 'see' ? 260 : 520, easing: 'cubic-bezier(.2,.8,.3,1)' }); return true;
  }
  const last = () => { try { return Math.max(0, Math.min(2, +localStorage.getItem('pixwar-pact-v') || 0)); } catch (e) { return 0; } };
  function act(k) {
    const w = W; if (!w) return;
    if (k === 'x') return close(); if (w.busy) return;
    if (k === 'pv' || k === 'nx') { if (!solo()) return; w.v = (w.v + (k === 'nx' ? 1 : 2)) % 3; try { localStorage.setItem('pixwar-pact-v', w.v); } catch (e) { /* */ } paper(); host.sfx.paper(); an($('.pcb'), [{ opacity: 0, transform: `translateX(${k === 'nx' ? 26 : -26}px)` }, { opacity: 1, transform: 'none' }], { duration: 220 }); const b = $(`[data-pc=${k}]`); if (b) b.focus({ preventScroll: true }); }
    else if (k === 'sign') { w.err = w.note = ''; w.step = 'sign'; w.cam = 'sign'; foot(); show(); fit(560); const q = $('[data-me]'); q.classList.add('on'); }
    else if (k === 'back') { w.err = ''; w.step = 'read'; w.cam = ''; $('.pch [data-me]') && $('.pch [data-me]').classList.remove('on'); foot(); fit(420); }
    else if (k === 'wash') { w.L = []; w.err = w.note = ''; show(); foot(); }
    else if (k === 'done') { if (okInk()) { w.err = w.note = ''; const q = $('[data-me]'); const no = w.mode === 'new' ? host.why(w.c) : ''; if (no) { w.err = no; return foot(); } if (w.mode !== 'new') q.classList.remove('on'); send(); } }
    else if (k === 'seal') seal();
    else if (k === 'no') { w.busy = true; host.send(3, w.c).then(() => { if (W === w) close(); }); }
    else if (k === 'ask') { w.ask = true; foot(); } else if (k === 'keep') { w.ask = false; foot(); }
    else if (k === 'brk') { w.busy = true; const me = host.me(), c = w.P.a === me ? w.P.b : w.P.a; host.send(4, c).then(r => { if (W !== w) return; if (r === true) close(); else { w.busy = false; w.ask = false; w.err = typeof r === 'string' ? r : t('Не получилось. Попробуй ещё раз', 'Something went wrong. Try again'); foot(); } }); }
    else if (k === 'go') { const P = w.P; w.after = null; close(); host.go(P); }
    else if (k === 'rep') { w.step = 'rep'; foot(); }
    else if (/^rep\d$/.test(k)) { const u = cur().u[+k[3]]; hid.add(u); try { localStorage.setItem('pixwar-pact-hid', JSON.stringify([...hid].slice(-60))); } catch (e) { /* */ } host.report(u); w.step = 'read'; w.note = t('Спасибо. Рисунок скрыт у тебя, создатель игры его проверит.', 'Thank you. The drawing is hidden for you, and the game’s creator will check it.'); paper(); foot(); }
    else if (/^wipe\d$/.test(k)) { const u = w.P.u[+k[4]], on = !host.wiped(u); w.busy = true; host.wipe(u, on).then(r => { if (W !== w) return; w.busy = false; if (r === true) paper(); else w.err = typeof r === 'string' ? r : t('Не получилось. Попробуй ещё раз', 'Something went wrong. Try again'); foot(); }); }
  }
  // раз в секунду: предложение отозвали, союз распался или тот игрок сам прислал пакт
  function tick() {
    const w = W; if (!w || w.busy || w.step === 'end') return; const nk = cur().u.map(u => host.known(u) + host.name(u)).join(); if (nk !== w.nk) { const f = w.nk; w.nk = nk; if (f !== undefined && (w.step === 'read' || solo() && !w.pen)) paper(); }
    if (w.mode === 'in' && !host.offer(w.c)) { w.step = 'end'; w.cam = ''; $('.pcfx').innerHTML = ''; w.note = t('Это предложение уже не действует.', 'This offer is no longer valid.'); w.gone = true; foot(); w.mode = 'done'; return fit(300); }
    if (w.mode === 'new') { const D = host.offer(w.c); if (D && D.s) { w.mode = 'in'; w.D = D; w.v = D.v; w.step = 'read'; w.cam = ''; paper(); w.note = t('С той стороны уже пришёл подписанный пакт. Осталась твоя подпись.', 'A signed pact has just arrived from them. Only your signature is missing.'); foot(); fit(0); } }
  }
  // ---------- разрыв и огонь: поверх карты, игре не мешают ----------
  const ghost = (P, st) => { const el = document.createElement('div'); el.className = 'pcgh'; el.setAttribute('aria-hidden', 'true'); const k = Math.min(0.62, innerWidth * 0.62 / 400, innerHeight * 0.62 / 640); el.style.setProperty('--k', k.toFixed(3)); document.body.appendChild(el); return el; };
  const kill = (el, ms) => setTimeout(() => el.remove(), ms);
  function tear(P) {
    if (!P || document.hidden) return; if (W && W.mode === 'see' && W.P && W.P.a === P.a && W.P.b === P.b) close(); if (host.calm()) return;
    const el = ghost(), h = sheet(P, 3, -1), Z = []; let y = -2; for (let i = 0; y < 102; i++) { Z.push([50 + (i % 2 ? 3.4 : -3) + Math.sin(i * 2.7) * 2.2, y]); y += 5 + (i * 7 % 4); } const zz = Z.map(q => n1(q[0]) + '% ' + n1(q[1]) + '%').join(','), rev = Z.slice().reverse().map(q => n1(q[0]) + '% ' + n1(q[1]) + '%').join(',');
    el.innerHTML = `<div class="hf" style="clip-path:polygon(-5% -5%,${zz},-5% 105%)">${h}</div><div class="hf" style="clip-path:polygon(105% -5%,105% 105%,${rev})">${h}</div>`; const [a, b] = el.children;
    an(el, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(calc(var(--k)*1.3))' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(var(--k))' }], { duration: 260 }); setTimeout(() => host.sfx.tear(), 520);
    const o = { duration: 1500, delay: 520, easing: 'cubic-bezier(.35,0,.7,.6)' }; an(a, [{ transform: 'none' }, { transform: 'translateX(-22px) rotate(-3deg)', offset: 0.3 }, { transform: 'translate(-133px,430px) rotate(-27deg)', opacity: 1, offset: 0.78 }, { transform: 'translate(-190px,640px) rotate(-38deg)', opacity: 0 }], o); an(b, [{ transform: 'none' }, { transform: 'translateX(22px) rotate(3deg)', offset: 0.3 }, { transform: 'translate(140px,455px) rotate(24deg)', opacity: 1, offset: 0.78 }, { transform: 'translate(200px,680px) rotate(34deg)', opacity: 0 }], o); kill(el, 2150);
  }
  // бумага сгорает снизу: край выедает маска, по краю бежит жар
  function burn(P) {
    if (!P || document.hidden) return; if (W && W.mode === 'see') close(); if (host.calm()) return;
    const el = ghost(); el.innerHTML = `<div class="hf">${sheet(P, 3, -1)}</div><canvas width="100" height="160"></canvas>`; const hf = el.firstChild, cv = el.lastChild, g = cv.getContext('2d'), m = document.createElement('canvas'); m.width = 100; m.height = 160; const mg = m.getContext('2d'), N = new Float32Array(16000);
    for (let y = 0; y < 160; y++) for (let x = 0; x < 100; x++) { const w = Math.sin(x * 0.11 + 1) * 6 + Math.sin(x * 0.27 + y * 0.05) * 4 + Math.sin(x * 0.61 + y * 0.31) * 2 + Math.random() * 2.4; N[y * 100 + x] = (160 - y) + w + Math.abs(x - 50) * 0.35; }
    an(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 }); host.sfx.burn(); const t0 = performance.now(), im = mg.createImageData(100, 160), fi = g.createImageData(100, 160); let was = 0;
    const step = () => { if (!el.isConnected) return; const now = performance.now(); if (now - was > 40) { was = now; const e = (now - t0 - 350) / 2100 * 205 - 8; for (let i = 0; i < 16000; i++) { const d = N[i] - e; im.data[i * 4 + 3] = d > 0 ? 255 : 0; const q = i * 4, on = d > -1 && d < 9; fi.data[q] = d < 3 ? 255 : 60; fi.data[q + 1] = d < 1.6 ? 226 : d < 3 ? 120 : 26; fi.data[q + 2] = d < 1.6 ? 120 : 14; fi.data[q + 3] = on ? d < 3 ? 255 : 230 - (d - 3) * 36 : 0; } mg.putImageData(im, 0, 0); g.putImageData(fi, 0, 0); const u = `url(${m.toDataURL()})`; hf.style.webkitMaskImage = u; hf.style.maskImage = u; if (e > 215) { el.remove(); return; } } requestAnimationFrame(step); };
    requestAnimationFrame(step); kill(el, 4200);
  }
  return { open, close, tear, burn, busy: () => !!W, unpack, pack, mini: (s, u) => `<svg class="pcmini" viewBox="0 0 142 68" aria-hidden="true">${host.wiped(u) ? nick(u) : inkSvg(unpack(s))}</svg>`, state: () => W && { mode: W.mode, step: W.step, v: W.v, err: W.err, note: W.note, n: W.L.length, busy: W.busy } };
};
/* Гонец на карте: везёт пакт о союзе от столицы к столице. Нажал на него у своей столицы — открылось письмо.
   Правила союзов в game.js (acceptAlly), лист пакта в pact.js, здесь только всадник. */
window.PWRider = host => {
  const ru = host.lang !== 'en', t = (a, b) => ru ? a : b, W = 34, H = 28, R = new Map(); let layer = null, raf = 0, clop = 0;
  const dark = (c, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  // один кадр: g — холст W×H, f — 0..3 галоп, 4 — стоит
  function frame(g, f, col) {
    const dy = [0, -1, 0, 1, 0][f], r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y + dy, w, h); }, leg = (P, c) => { g.fillStyle = c; for (const [x, y, w, h] of P) g.fillRect(x, y, w || 2, h || 1); };
    const HB = '#8A5630', HD = '#5F3719', HL = '#A56D40', MN = '#2A160B', HF = '#1B120C', cd = dark(col, 0.68), SK = '#EFC49C';
    // дальние ноги темнее, ближние светлее
    const F = [
      [[[7, 18, 3, 2], [5, 20, 3, 1], [3, 21, 3, 1], [1, 22, 3, 1]], [[22, 18, 3, 1], [25, 19, 3, 1], [28, 20, 3, 1]]],
      [[[8, 18, 3, 2], [8, 20, 2, 2], [7, 22, 2, 2]], [[21, 18, 3, 2], [22, 20, 2, 2], [23, 22, 2, 2]]],
      [[[9, 18, 3, 1], [11, 19, 3, 1], [13, 20, 2, 2], [12, 22, 2, 1]], [[20, 18, 3, 1], [18, 19, 3, 1], [17, 20, 2, 2], [18, 22, 2, 1]]],
      [[[8, 18, 3, 2], [6, 20, 2, 2], [4, 22, 2, 2]], [[22, 18, 3, 1], [25, 19, 2, 2], [24, 21, 2, 1]]],
      [[[8, 18, 3, 2], [8, 20, 2, 4]], [[21, 18, 2, 2], [21, 20, 2, 4]]]
    ][f], far = ([x, y, w, h], i) => [x + (f === 4 ? 3 : 3) * (i ? -1 : 1), y, w, h];
    leg(F[0].map(q => far(q, 0)), HD); leg(F[1].map(q => far(q, 1)), HD);
    // хвост
    const tl = [[3, 12], [3, 11], [3, 12], [2, 13], [4, 14]][f]; r(5, 13, 3, 2, MN); r(tl[0], tl[1], 3, 2, MN); r(tl[0] - (f === 4 ? 0 : 2), tl[1] + (f === 4 ? 2 : 1), f === 4 ? 2 : 3, f === 4 ? 5 : 2, MN);
    // корпус, шея, голова
    r(7, 13, 16, 5, HB); r(6, 14, 1, 3, HB); r(8, 18, 13, 1, HD); r(9, 12, 12, 1, HL); r(22, 12, 2, 5, HB); r(21, 9, 4, 4, HB); r(22, 7, 4, 3, HB); r(23, 5, 5, 3, HB); r(27, 6, 3, 3, HB); r(29, 7, 1, 2, HL); r(23, 4, 1, 1, HB); r(26, 6, 1, 1, HF); r(28, 8, 2, 1, HF);
    r(20, 9, 1, 4, MN); r(21, 7, 1, 2, MN); r(22, 5, 1, 2, MN); r(22, 4, 1, 1, MN);
    leg(F[0], HB); leg(F[1], HB); g.fillStyle = HF; for (const L of F) { const q = L[L.length - 1]; g.fillRect(q[0], q[1] + (q[3] || 1) - 1, q[2], 1); }
    // попона цвета страны, седло, сумка с письмом
    r(9, 12, 9, 4, col); r(9, 15, 9, 1, cd); r(10, 16, 1, 1, '#F2B632'); r(13, 16, 1, 1, '#F2B632'); r(16, 16, 1, 1, '#F2B632'); r(12, 11, 6, 1, '#3A2012');
    // всадник: плащ развевается, шляпа с пером
    const cp = [[8, 6, 5, 4], [7, 5, 6, 4], [8, 6, 5, 4], [8, 7, 5, 4], [11, 5, 2, 7]][f]; if (f < 4) { r(cp[0], cp[1], cp[2], cp[3], cd); r(cp[0] - 2, cp[1] + 1, 3, 2, cd); } else r(cp[0], cp[1], cp[2], cp[3], cd);
    r(12, 5, 5, 6, col); r(15, 10, 3, 5, '#26324A'); r(16, 15, 3, 1, HF); r(16, 6, 4, 1, col); r(20, 7, 2, 1, SK); r(21, 8, 3, 1, '#3A2012');
    r(13, 2, 4, 3, SK); r(16, 3, 1, 1, HF); r(11, 1, 8, 1, '#1D2433'); r(13, -1 + 1, 4, 1, '#1D2433'); r(11, 0, 2, 1, '#F2B632'); r(10, 1, 1, 1, '#F2B632');
  }
  function sheet(col) { // пять кадров в ряд с тёмной обводкой
    const c = document.createElement('canvas'); c.width = (W + 2) * 5; c.height = H + 2; const g = c.getContext('2d'); for (let f = 0; f < 5; f++) { const q = document.createElement('canvas'); q.width = W; q.height = H; const z = q.getContext('2d'); z.translate(0, 2); frame(z, f, col); const s = document.createElement('canvas'); s.width = W; s.height = H; const y = s.getContext('2d'); y.drawImage(q, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#10151C'; y.fillRect(0, 0, W, H); for (const [a, b] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(s, f * (W + 2) + a, b); g.drawImage(q, f * (W + 2) + 1, 1); }
    return c;
  }
  const SH = new Map(), skin = col => { let u = SH.get(col); if (!u) SH.set(col, u = sheet(col).toDataURL()); return u; }, PX = 2, FW = (W + 2) * PX, FH = (H + 2) * PX;
  const LET = '<svg viewBox="0 0 40 28" aria-hidden="true"><path d="M1.500 1.500h37v25h-37z"/><path d="M1.500 2 20 16 38.500 2"/><circle cx="20" cy="15" r="6.500"/></svg>';
  // несколько гонцов у одной столицы встают рядом, а не друг на друга
  const SPOT = [[-46, 12], [46, 12], [0, 46], [-92, 30], [92, 30], [-46, 62], [46, 62]];
  function make(o, n) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'rdr' + (o.out ? ' out' : ''); el.setAttribute('aria-label', o.label); el.innerHTML = '<span class="rb">' + LET + '<span class="rf">' + o.flag + '</span></span><i class="rs" style="background-image:url(' + skin(o.col) + ')"></i><svg class="ra" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 11h-5v9H9v-9H4z"/></svg>';
    layer.appendChild(el); const q = { el, o, n, ride: null, far: null, f: -1 }; el.addEventListener('click', e => { e.stopPropagation(); host.tap(o, !!q.far); }); for (const k of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(k, e => e.stopPropagation(), { passive: true }); return q;
  }
  const bend = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, s = dx >= 0 ? 1 : -1, m = d * 0.16; return [(a[0] + b[0]) / 2 + dy / d * m * s, (a[1] + b[1]) / 2 - dx / d * m * s]; }, on = (a, c, b, u) => { const v = 1 - u; return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]]; };
  // L: [{k, c, out, a:[x,y], b:[x,y], col, flag, label, fresh}]
  function set(L) {
    if (!layer) { if (!L.length) return; layer = document.createElement('div'); layer.id = 'riders'; host.stage.appendChild(layer); }
    const now = new Set(L.map(o => o.k)); for (const [k, q] of R) if (!now.has(k)) { R.delete(k); q.el.classList.add('bye'); q.el.disabled = true; setTimeout(() => q.el.remove(), 420); }
    let m = 0; for (const o of L) {
      let q = R.get(o.k); const n = o.out ? 0 : m++; if (!q) { R.set(o.k, q = make(o, n)); if (o.fresh && !host.calm() && !document.hidden) start(q); if (o.fresh && !o.out) host.sfx.call(); } q.n = n; q.o = { ...o, fresh: false };
    }
    place();
  }
  function start(q) {
    const a = host.at(q.o.a), b = host.at(q.o.b), d = Math.hypot(b[0] - a[0], b[1] - a[1]), way = Math.min(d, 560); if (off(b) || d < 30) return; q.ride = { u0: 1 - way / d, t0: performance.now(), ms: Math.max(1500, Math.min(4200, way / 165 * 1000)) }; if (!raf) raf = requestAnimationFrame(run);
  }
  const off = p => { const s = host.safe(); return p[0] < s.l || p[0] > s.r || p[1] < s.t || p[1] > s.b || s.busy && p[0] < s.busy.r && p[1] < s.busy.b; };
  function run(t) { raf = 0; let any = false, seen = false; for (const q of R.values()) if (q.ride) { if (t - q.ride.t0 >= q.ride.ms) { q.ride = null; if (!q.o.out) host.sfx.stop(); } else { any = true; if (!q.far) seen = true; } } place(t); if (seen && t - clop > 165) { clop = t; host.sfx.clop(); } if (any) raf = requestAnimationFrame(run); }
  function place(t) {
    if (!R.size) return; t = t || performance.now(); const used = [];
    for (const q of R.values()) {
      const { el, o } = q, b = host.at(o.b); let f = 4, x, y, left = host.at(o.a)[0] > b[0];
      if (off(b)) {
        if (o.out) { el.hidden = true; continue; } const s = host.safe(), cx = (s.l + s.r) / 2, cy = (s.t + s.b) / 2, dx = b[0] - cx, dy = b[1] - cy, z = Math.min(Math.abs((s.r - s.l) / 2 / (dx || 1e-6)), Math.abs((s.b - s.t) / 2 / (dy || 1e-6))), x0 = cx + dx * Math.min(1, z), y0 = cy + dy * Math.min(1, z), side = Math.abs(dx * z) > (s.r - s.l) / 2 - 2;
        // первое свободное место: в видимой части, не под таблицей лидеров и не поверх другого письма
        const ok = (a, c) => a >= s.l - 1 && a <= s.r + 1 && c >= s.t - 1 && c <= s.b + 1 && !(s.busy && a < s.busy.r + 34 && c < s.busy.b + 40) && !used.some(h => Math.hypot(h[0] - a, h[1] - c) < 64); x = x0; y = y0; out: for (let m = 0; m < 14; m++) for (const g of m ? [1, -1] : [1]) for (const v of [side, !side]) { const a = x0 + (v ? 0 : g * m * 33), c = y0 + (v ? g * m * 33 : 0); if (ok(a, c)) { x = a; y = c; break out; } }
        used.push([x, y]);
        if (!q.far) { q.far = true; el.classList.add('far'); } el.hidden = false; el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; el.querySelector('.ra').style.transform = `rotate(${Math.round(Math.atan2(dx, -dy) * 57.3)}deg) translateY(-37px)`; continue;
      }
      if (q.far) { q.far = null; el.classList.remove('far'); } el.hidden = false;
      const sp = SPOT[q.n % SPOT.length], k = o.out ? [46, 12] : sp; [x, y] = [b[0] + k[0], b[1] + k[1]];
      if (q.ride) { const u = Math.min(1, (t - q.ride.t0) / q.ride.ms), e = 1 - Math.pow(1 - u, 1.5), uu = q.ride.u0 + (1 - q.ride.u0) * e, a = host.at(o.a), c = bend(a, b), p = on(a, c, b, uu), p2 = on(a, c, b, Math.min(1, uu + 0.02)); x = p[0] + k[0] * e; y = p[1] + k[1] * e; if (uu < 0.98) left = p2[0] < p[0]; f = Math.floor(t / 82) % 4; }
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (q.left !== left) { q.left = left; el.classList.toggle('lf', left); } if (q.f !== f) { q.f = f; el.lastChild.previousSibling.style.backgroundPositionX = -f * FW + 'px'; el.classList.toggle('go', f !== 4); }
    }
  }
  return { set, place, safe: () => host.safe(), clear: () => set([]), get n() { return R.size; }, state: () => [...R].map(([k, q]) => [k, !!q.ride, !!q.far, q.el.style.transform]) };
};
