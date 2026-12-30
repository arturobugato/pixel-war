/* Письма: лист, подпись, сургуч, почтовый голубь. Пишет и хранит их сервер (payments/mail-worker.js), здесь только вид.
   Стране — видят все её игроки сутки; игроку — лежит в его кошельке. host даёт доступ к игре. */
window.PWMail = host => {
  const en = host.lang === 'en', t = (ru, eng) => en ? eng : ru, esc = host.esc, INK = '#1D2224', X_MAX = 300, G_MAX = 24, GAP = 30000;
  const calm = () => host.calm(), $ = (q, r = document) => r.querySelector(q);
  // ---------- рисунки ----------
  const WAX = [['#A9342B', '#5E1913', '#E8B5A8'], ['#2457A6', '#12305F', '#B9D0F2'], ['#2E7D4F', '#154428', '#BFE3CC'], ['#7A3E9D', '#432058', '#DCC3EA'], ['#B07A12', '#5E3F05', '#F6E3B4']];
  const pt = (x, y, r, a) => (x + Math.cos(a) * r).toFixed(1) + ' ' + (y + Math.sin(a) * r).toFixed(1);
  const star = (x, y, r) => Array.from({ length: 10 }, (_, i) => (i ? 'L' : 'M') + pt(x, y, i % 2 ? r * .42 : r, -Math.PI / 2 + i * Math.PI / 5)).join('') + 'z';
  const blob = (x, y, r) => Array.from({ length: 25 }, (_, i) => (i ? 'L' : 'M') + pt(x, y, r * (1 + [.05, -.03, .07, 0, .04, -.05][i % 6]), i * Math.PI / 12)).join('') + 'z';
  const seal = (x, y, r, w = 0, k = 1.4) => { const c = WAX[w] || WAX[0]; return `<path d="${blob(x, y, r)}" fill="${c[0]}" stroke="${c[1]}" stroke-width="${k}" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="${(r * .7).toFixed(1)}" fill="none" stroke="${c[1]}" stroke-opacity=".5" stroke-width="${(k * .8).toFixed(2)}"/><path d="${star(x, y, r * .5)}" fill="${c[2]}"/>`; };
  const env = (w = 0, k = 2.6) => `<path d="M8 20h84v54H8z" fill="#E9DDBF" stroke="${INK}" stroke-width="${k}" stroke-linejoin="round"/><path d="M8 74l33-29M92 74L59 45" fill="none" stroke="${INK}" stroke-width="${k * .65}"/><g class="mflap"><path d="M8 20l42 34 42-34z" fill="#F6EFDC" stroke="${INK}" stroke-width="${k}" stroke-linejoin="round"/></g><g class="mseal">${seal(50, 51, 12, w, k * .5)}</g>`;
  const svg = (s, c = '', vb = '0 12 100 70') => `<svg class="${c}" viewBox="${vb}" aria-hidden="true">${s}</svg>`;
  const ICON = svg(env(0, 4), 'mic');
  const BIRD = `<svg class="mbird" viewBox="-6 -26 200 170" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><g class="mw2"><path d="M108 66C96 24 66 10 40 6c6 14 4 22 12 34-10-4-16-3-22-6 6 16 22 34 48 42z" fill="#A9B9C8"/><path d="M42 12c14 18 32 36 56 52" fill="none" stroke-width="1.8" opacity=".6"/></g><path d="M22 104L2 92l6 18-8 10 28 2z" fill="#7C90A4"/><path d="M20 106c20-26 52-44 88-42 14 1 22-14 38-14 14 0 22 9 22 19 0 26-36 58-88 56-24-1-44-6-60-19z" fill="#C9D3DC"/><path d="M116 64c10-3 14-22 32-22 15 0 25 11 25 24 0 11-6 23-17 32-9-14-22-27-40-34z" fill="#5F8F86"/><path d="M126 70c9 5 17 13 22 22" fill="none" stroke="#7A3E9D" stroke-width="2.4" opacity=".6"/><path d="M172 60l18 8-19 7z" fill="#E8A33A"/><circle cx="155" cy="61" r="5" fill="#E8772E"/><circle cx="155" cy="61" r="1.8" fill="${INK}" stroke="none"/><g class="mw1"><path d="M92 72C98 34 126 10 160 0c0 16-6 24-10 34 8-1 12-3 18-3-10 24-36 46-66 50z" fill="#DCE4EA"/><path d="M152 10C130 24 114 44 104 68" fill="none" stroke-width="1.8" opacity=".6"/></g><path d="M78 124l-3 12M92 124l2 12" fill="none" stroke="#C4553A" stroke-width="3.4"/></g></svg>`;
  const QUILL = `<svg class="mquill" viewBox="0 0 100 100" aria-hidden="true"><path d="M92 96C62 84 38 54 24 12l6-3C48 28 86 46 92 96z" fill="#C9D3DC" stroke="${INK}" stroke-width="2.6"/><path d="M86 86C62 64 44 40 20 2" fill="none" stroke="${INK}" stroke-width="2.4"/></svg>`;
  const stampSvg = at => { const d = new Date(at), p = n => String(n).padStart(2, '0'); return `<svg class="mst" viewBox="0 0 100 100" aria-hidden="true"><defs><path id="marc" d="M14 50a36 36 0 0 1 72 0"/></defs><g fill="none" stroke="#5A3E9E" stroke-width="2.6"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="31"/><path d="M10 50h80"/></g><text class="ms1"><textPath href="#marc" startOffset="50%">${t('ПОЛЕВАЯ ПОЧТА', 'FIELD POST')}</textPath></text><text class="ms2" x="50" y="46">${p(d.getDate())}.${p(d.getMonth() + 1)}</text><text class="ms2" x="50" y="66">${p(d.getHours())}:${p(d.getMinutes())}</text></svg>`; };
  // ---------- что пришло ----------
  // одно устройство для писем стране, личных и посланий создателя с ходами
  const text = m => host.msgText(m.x);
  function inbox() {
    const B = host.bag(); if (!B) return []; const me = host.me(), uid = host.uid(), now = Date.now();
    const c = !me ? [] : host.land().filter(m => m.c === host.idOf(me) && now - m.t < 864e5 && m.u !== uid && !host.mine().includes(m.i) && (m.s ? !(m.h && B.mh.includes(m.h)) && (m.s !== 2 || !host.fault(m.g)) : !B.mu.includes(m.u) && !host.hidden(m.u)) && !host.fault(m.x.replace(/\n/g, ' ')) && !(m.t < host.joined())).map(m => ({ ...m, k: 'c' }));
    const p = host.store().ml().filter(m => m && m.x && !(m.u && B.mu.includes(m.u))).map(m => ({ ...m, k: 'p' }));
    const s = host.store().sec().map(m => ({ ...m, k: 's', s: 3 }));
    return [...c, ...p, ...s].sort((a, b) => a.t - b.t);
  }
  const base = (B, k) => k === 'c' ? B.lm : k === 'p' ? B.lp : B.sx;
  const unread = () => { const B = host.bag(); return B ? inbox().filter(m => m.t > base(B, m.k) && !B.lr.includes(m.i)) : []; };
  function markRead(m) {
    const B = host.bag(); if (!B) return; if (!B.lr.includes(m.i)) B.lr = [...B.lr, m.i].slice(-120);
    // всё этого вида прочитано — двигаем общую отметку, чтобы список номеров не рос
    const L = inbox().filter(x => x.k === m.k), left = L.filter(x => x.t > base(B, x.k) && !B.lr.includes(x.i));
    if (!left.length && L.length) { const top = Math.max(base(B, m.k), ...L.map(x => x.t)); if (m.k === 'c') B.lm = top; else if (m.k === 'p') B.lp = top; else B.sx = top; B.lr = B.lr.filter(i => !L.some(x => x.i === i)); }
    host.touch(); draw();
  }
  const who = m => m.s === 1 ? t('Без подписи', 'Unsigned') : m.s === 2 ? m.g : m.s === 3 ? t('Тайный источник', 'Secret source') : host.name(m.u);
  // ---------- голубь и дрожащий конверт в углу ----------
  let flown = new Set(), flying = false, corner = null;
  try { flown = new Set(JSON.parse(localStorage.getItem('pixwar-flown') || '[]')); } catch (e) { /* */ }
  const keep = () => { try { localStorage.setItem('pixwar-flown', JSON.stringify([...flown].slice(-80))); } catch (e) { /* */ } };
  function draw() {
    // конверт появляется только после голубя
    const L = unread().filter(m => flown.has(m.i)), n = L.length, b = $('#zmail'); if (b) { b.hidden = !host.live(); const i = $('i', b); i.hidden = !n; i.textContent = n > 9 ? '9+' : n; b.setAttribute('aria-label', n ? t('Письма: непрочитанных ', 'Letters: unread ') + n : t('Написать письмо', 'Write a letter')); }
    if (!n || flying) { if (corner && !n) { corner.remove(); corner = null; } return; }
    if (!corner) { corner = document.createElement('button'); corner.type = 'button'; corner.id = 'mailin'; corner.className = 'hud'; corner.onclick = () => { const q = unread()[0]; if (q) read(q, true); }; host.stage().append(corner); }
    const key = L[0].i + n; if (corner.dataset.k !== key) { corner.dataset.k = key; corner.innerHTML = svg(env(L[0].w || 0, 3), 'menv') + (n > 1 ? '<i>' + n + '</i>' : '') + '<b>' + t('Тебе письмо', 'A letter') + '</b>'; corner.setAttribute('aria-label', t('Тебе письмо. Открыть', 'You have a letter. Open it')); }
  }
  // раз в секунду: новое письмо прилетает, когда экран свободен
  function tick() {
    if (!host.live() || !host.bag()) return; const L = unread(), fresh = L.filter(m => !flown.has(m.i));
    if (!fresh.length) { draw(); return; } if (flying || document.hidden || host.busy() || $('#mail')) return;
    if (fresh.some(m => m.u && !host.known(m.u)) && Date.now() - fresh[fresh.length - 1].t < 6000) return; // имя ещё не загрузилось
    for (const m of fresh) flown.add(m.i); keep(); fly(fresh[0]);
  }
  function fly(m) {
    if (calm()) { draw(); host.sfx.card(0); return; }
    flying = true; if (corner) corner.style.visibility = 'hidden';
    const r = host.stage().getBoundingClientRect(), phone = r.width < 761, W = phone ? 128 : 170, el = document.createElement('div'); el.id = 'mailfly'; el.innerHTML = '<div class="mfb">' + BIRD + '</div>' + svg(env(m.w || 0, 3), 'menv'); host.stage().append(el);
    const bird = $('.mfb', el), e = $('.menv', el), [tx, ty] = spot(r), hx = W * .42, hy = W * .74; bird.style.width = W + 'px';
    // точки пути: прилёт из-за края по дуге, зависание над углом, уход вверх
    const over = [Math.max(-W * .1, tx - hx + 36), ty - hy - (phone ? 64 : 84)], P = [[-W * 1.2, r.height * .16, -8], [r.width * .16, r.height * .1, 6], [r.width * .3, r.height * .3, 12], [over[0], over[1], -4]], out = [[over[0], over[1], -4], [over[0] + r.width * .3, over[1] - r.height * .2, -18], [r.width + W, -W, -26]];
    if (phone) { P[1] = [r.width * .45, r.height * .08, 8]; P[2] = [r.width * .5, r.height * .28, 14]; }
    const kf = (A, dx = 0, dy = 0) => curve(A).map(([x, y, a]) => ({ transform: `translate(${(x + dx).toFixed(1)}px,${(y + dy).toFixed(1)}px) rotate(${a.toFixed(1)}deg)` }));
    const T1 = 1900, T2 = 1500; host.sfx.wings(T1); bird.animate(kf(P), { duration: T1, easing: 'cubic-bezier(.3,.1,.4,1)', fill: 'both' });
    const go = e.animate(kf(P, hx - 34, hy), { duration: T1, easing: 'cubic-bezier(.3,.1,.4,1)', fill: 'both' });
    const done = () => { if (!flying) return; flying = false; if (corner) corner.style.visibility = ''; draw(); };
    go.onfinish = () => {
      host.sfx.wings(T2 * .7); bird.animate(kf(out), { duration: T2, easing: 'ease-in', fill: 'both' }).onfinish = () => el.remove();
      const s = [over[0] + hx - 34, over[1] + hy]; e.animate([{ transform: `translate(${s[0]}px,${s[1]}px) rotate(-4deg)` }, { transform: `translate(${tx}px,${ty + 6}px) rotate(7deg)`, offset: .72 }, { transform: `translate(${tx}px,${ty}px)` }], { duration: 460, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' }).onfinish = () => { e.remove(); host.sfx.card(0); done(); };
    };
    setTimeout(() => { el.remove(); done(); }, T1 + T2 + 1600); // вкладку свернули — всё равно закончим
  }
  // сглаженная кривая через точки (Катмулл — Ром)
  function curve(A) { const o = []; for (let i = 0; i + 1 < A.length; i++) { const p = [A[Math.max(0, i - 1)], A[i], A[i + 1], A[Math.min(A.length - 1, i + 2)]]; for (let k = 0; k < 10; k++) { const u = k / 10; o.push([0, 1, 2].map(z => .5 * (2 * p[1][z] + (p[2][z] - p[0][z]) * u + (2 * p[0][z] - 5 * p[1][z] + 4 * p[2][z] - p[3][z]) * u * u + (3 * p[1][z] - p[0][z] - 3 * p[2][z] + p[3][z]) * u * u * u))); } } o.push(A[A.length - 1]); return o; }
  function spot(r) { if (corner) { const q = corner.getBoundingClientRect(); if (q.width) return [q.left - r.left + 6, q.top - r.top + 4]; } const d = document.createElement('div'); d.id = 'mailin'; d.style.visibility = 'hidden'; d.innerHTML = '<svg class="menv" viewBox="0 12 100 70"></svg><b>.</b>'; host.stage().append(d); const q = d.getBoundingClientRect(); d.remove(); return [q.left - r.left + 6, q.top - r.top + 4]; }
  // ---------- окно ----------
  let back = null, closeFn = null;
  function shell(cls, label) {
    $('#mail')?.remove(); host.closeMenus(); if (!back) back = document.activeElement; const el = document.createElement('div'); el.id = 'mail'; el.className = cls; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label); el.innerHTML = '<div class="mcol"></div>';
    const close = () => { if (closeFn !== close) return; closeFn = null; clearInterval(el.tmr); el.remove(); const b = back; back = null; if (b && b.isConnected && b.focus) b.focus({ preventScroll: true }); draw(); };
    closeFn = close; el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Tab') { const L = [...el.querySelectorAll('button:not([disabled]),input,textarea')].filter(x => x.offsetParent), i = L.indexOf(document.activeElement); if (L.length && (e.shiftKey ? i <= 0 : i === L.length - 1)) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } } });
    document.body.append(el); return [el, $('.mcol', el), close];
  }
  const toHead = (a, b) => `<div class="mhd"><span>${a}</span><b>${b}</b></div>`;
  // ---------- чтение ----------
  function read(m, anim) {
    const [el, col, close] = shell('r', t('Письмо', 'Letter')), x = text(m), own = m.s === 2, creator = m.s === 3, uf = m.u ? host.flagOf(m.u) : '';
    const sheet = `<article class="msh fold">${toHead(t('Кому:', 'To:'), m.k === 'c' ? host.flag(host.me(), 14) + ' ' + esc(host.country(host.me())) : t('лично тебе', 'you personally'))}${stampSvg(m.t)}${m.re ? `<p class="mre">${t('Ответ на твоё письмо: ', 'Reply to your letter: ')}«${esc(m.re)}»</p>` : ''}<p class="mtx" lang="">${esc(x)}</p>
      <div class="msg${m.s === 1 ? ' no' : ''}"><span>${uf} ${esc(who(m))}</span>${own ? `<small>${t('подпись придумал автор', 'the author made up this signature')}</small>` : m.u ? `<small>${esc(host.whereOf(m.u))}</small>` : ''}</div>${creator && m.n ? `<p class="mgift">+${m.n} ${host.movesTxt(m.n)}</p>` : ''}</article>`;
    const canRe = !(creator && m.r);
    const ctl = `<div class="mbt">${canRe ? `<button type="button" class="mb ink" data-m="re">${t('Ответить', 'Reply')}</button>` : ''}<button type="button" class="mb" data-m="x">${canRe ? t('Оставить без ответа', 'Leave unanswered') : t('Закрыть', 'Close')}</button></div>${creator ? '' : `<div class="mln"><button type="button" data-m="rep">${t('Пожаловаться', 'Report')}</button><button type="button" data-m="blk">${t('Больше не получать от этого автора', 'No more letters from this author')}</button></div>`}`;
    const show = () => { col.innerHTML = sheet + ctl; if (anim && !calm()) col.classList.add('open'); $('[data-m=re],[data-m=x]', col).focus({ preventScroll: true }); };
    markRead(m);
    if (anim && !calm()) {
      col.innerHTML = `<div class="mbig">${svg(env(m.w || 0, 1.3), 'menv')}</div>`; host.sfx.stamp(); const big = $('.mbig', col);
      setTimeout(() => { big.classList.add('crack'); host.sfx.burst(); }, 260); setTimeout(() => { big.classList.add('lift'); host.sfx.card(0); }, 620); setTimeout(() => { if (closeFn === close) show(); }, 1000);
    } else show();
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; const k = b.dataset.m;
      if (k === 'x') close(); else if (k === 're') write({ re: m });
      else if (k === 'rep') { b.disabled = true; try { await host.post({ act: 'report', i: m.i }); b.textContent = t('Жалоба отправлена', 'Report sent'); } catch (z) { b.disabled = false; host.toast(oops(z), true); } }
      else if (k === 'blk') { b.disabled = true; const B = host.bag(); if (m.u && !B.mu.includes(m.u)) B.mu = [...B.mu, m.u].slice(-200); if (m.h && !B.mh.includes(m.h)) B.mh = [...B.mh, m.h].slice(-200); host.touch(); try { await host.post({ act: 'block', i: m.i }); } catch (z) { /* письма стране уже скрыты на устройстве */ } close(); host.toast(t('Письма этого автора больше не придут', 'No more letters from this author'), false, 3500); }
    });
  }
  // ---------- письмо ----------
  const errs = { slow: '', text: t('Такое письмо не отправить: без ругани, ссылок и контактов', 'This letter can’t be sent: no insults, links or contacts'), sign: t('Напиши подпись', 'Write a signature'), who: t('Так подписаться нельзя: это имя создателя или игры', 'You can’t sign like that: it’s the name of the creator or the game'), nick: t('Это ник другого игрока. Выбери другую подпись', 'That’s another player’s nickname. Pick another signature'), ban: t('Создатель игры закрыл тебе письма', 'The game’s creator has turned letters off for you'), gone: t('Это письмо уже убрано, ответить на него нельзя', 'That letter is gone, you can’t reply to it'), self: t('Себе писать нельзя', 'You can’t write to yourself'), unknown: t('Такого игрока нет', 'No such player'), season: t('Сейчас сезон не идёт', 'No season is running now'), login: t('Сначала войди в игру', 'Sign in first'), name: t('Сначала выбери себе ник', 'Pick a nickname first') };
  const secs = ms => { const s = Math.max(1, Math.ceil(ms / 1000)); return s > 90 ? Math.ceil(s / 60) + t(' мин', ' min') : s + t(' с', ' s'); };
  const oops = z => z && z.message === 'slow' ? t('Следующее письмо можно отправить чуть позже', 'You can send the next letter a bit later') : errs[z && z.message] || t('Не получилось. Проверь связь и попробуй ещё раз', 'That didn’t work. Check your connection and try again');
  let D = { x: '', m: 'nick', g: '', w: 0 }, sentAt = 0; try { D = { ...D, ...JSON.parse(localStorage.getItem('pixwar-mail') || '{}') }; sentAt = Number(localStorage.getItem('pixwar-mailt')) || 0; } catch (e) { /* */ }
  const saveD = () => { try { localStorage.setItem('pixwar-mail', JSON.stringify(D)); } catch (e) { /* */ } };
  const wait = () => host.owner() ? 0 : Math.max(0, sentAt + GAP - Date.now());
  function write(o = {}) {
    const why = host.canWrite(); if (why) { host.toast(why, true); return; }
    const re = o.re || null; let to = re ? null : o.u ? { u: o.u } : o.c ? { c: o.c } : null, q = '', pick = false, busy = false, sid = '', tx = re ? '' : D.x; // черновик ответа не мешаем с обычным письмом
    const setX = v => { tx = v; if (!re) { D.x = v; saveD(); } };
    if (!to && !re) { const L = host.countries(); to = L.length ? { c: L[0] } : null; } if (to && to.u === host.uid()) to = null;
    const secret = re && re.s === 3; // создателю отвечаем через его ящик: он видит ник
    const [el, col, close] = shell('w', t('Написать письмо', 'Write a letter'));
    const toTxt = () => re ? secret ? t('автору письма', 'the letter’s author') : re.u ? host.flagOf(re.u) + ' ' + esc(host.name(re.u)) : t('автору письма', 'the letter’s author') : !to ? t('выбери, кому', 'choose who') : to.c ? host.flag(to.c, 14) + ' ' + esc(host.country(to.c)) : host.flagOf(to.u) + ' ' + esc(host.name(to.u));
    const note = () => secret ? t('Ответ увидит только отправитель. Он увидит и твой ник.', 'Only the sender will see your reply, along with your nickname.') : D.m === 'nick' ? (to && to.c ? t('Письмо увидят все игроки страны, внизу будет твой ник.', 'All players of the country will see the letter with your nickname.') : t('Внизу будет твой ник.', 'Your nickname will be at the bottom.')) : D.m === 'anon' ? t('Получатель не узнает, кто ты. Создатель игры видит автора и может закрыть письма за оскорбления.', 'The recipient won’t know who you are. The game’s creator can see the author and may turn letters off for abuse.') : t('Под письмом будет пометка, что подпись придумал автор. Создатель игры видит, кто написал.', 'The letter will say the author made up this signature. The game’s creator can see who wrote it.');
    const signHtml = () => secret || D.m === 'nick' ? `<span>${host.flag(host.me(), 13)} ${esc(host.name(host.uid()))}</span>` : D.m === 'own' ? `<input id="mlg" maxlength="${G_MAX}" autocomplete="off" spellcheck="false" aria-label="${t('Твоя подпись', 'Your signature')}" placeholder="${t('твоя подпись', 'your signature')}" value="${esc(D.g)}">` : `<span>${t('без подписи', 'unsigned')}</span>`;
    const draw = () => {
      const old = host.received(inbox).length;
      col.innerHTML = `<button type="button" class="mx" data-m="x" aria-label="${t('Закрыть', 'Close')}">×</button><article class="msh"><div class="mhd"><span>${t('Кому:', 'To:')}</span>${re ? `<b>${toTxt()}</b>` : `<button type="button" class="mto" data-m="pick" aria-expanded="${pick}"><span>${toTxt()}</span><i aria-hidden="true">▾</i></button>`}</div>
        ${re ? `<p class="mre">${t('Ответ на: ', 'Reply to: ')}«${esc(text(re).replace(/\s+/g, ' ').slice(0, 80))}»</p>` : ''}
        ${pick ? `<div class="mpk"><input id="mlq" type="search" autocomplete="off" spellcheck="false" placeholder="${t('Страна или ник игрока', 'Country or player nickname')}" aria-label="${t('Найти страну или игрока', 'Find a country or player')}" value="${esc(q)}"><div class="mlist">${list()}</div></div>` : `<div class="mta"><textarea id="mlx" maxlength="${X_MAX}" rows="6" spellcheck="true" aria-label="${t('Текст письма', 'Letter text')}" placeholder="${t('Пиши здесь…', 'Write here…')}">${esc(tx)}</textarea><div class="mgh" aria-hidden="true"></div>${QUILL}</div><div class="msg w${D.m === 'anon' && !secret ? ' no' : ''}">${signHtml()}</div>`}</article>
        ${pick ? '' : `${secret ? '' : `<div class="mrow" role="group" aria-label="${t('Чем подписать', 'How to sign')}">${[['anon', t('Без подписи', 'Unsigned')], ['nick', t('Мой ник', 'My nickname')], ['own', t('Своя подпись', 'My own')]].map(([k, l]) => `<button type="button" data-m="m" data-k="${k}" aria-pressed="${D.m === k}">${l}</button>`).join('')}</div>`}
        <p class="mnt">${note()}</p><div class="mwx" role="group" aria-label="${t('Цвет печати', 'Seal colour')}">${WAX.map((_, i) => `<button type="button" data-m="w" data-k="${i}" aria-pressed="${D.w === i}" aria-label="${[t('красная', 'red'), t('синяя', 'blue'), t('зелёная', 'green'), t('фиолетовая', 'purple'), t('золотая', 'gold')][i]}">${svg(seal(20, 20, 16, i), '', '0 0 40 40')}</button>`).join('')}<span class="mcn"></span></div>
        <p class="mer" role="alert" hidden></p><div class="mbt"><button type="button" class="mb ink" data-m="go">${t('Запечатать и отправить', 'Seal and send')}</button></div>${old && !re ? `<div class="mln"><button type="button" data-m="old">${t('Полученные письма: ', 'Received letters: ')}${old}</button></div>` : ''}`}`;
      if (!pick) { const a = $('#mlx', col); a.setSelectionRange(a.value.length, a.value.length); ghost(); upd(); }
    };
    const list = () => {
      const s = q.trim().toLowerCase().replace(/ё/g, 'е'), hit = n => !s || String(n).toLowerCase().replace(/ё/g, 'е').includes(s), cs = host.countries(!!s).filter(c => hit(host.country(c))).slice(0, s ? 12 : 8), ps = host.people().filter(p => hit(p.n)).slice(0, s ? 30 : 12);
      const row = (a, b, c, k, v) => `<button type="button" data-m="to" data-${k}="${esc(String(v))}">${a}<b>${esc(b)}</b><small>${esc(c)}</small></button>`;
      return (cs.length ? `<h4>${t('Странам', 'Countries')}</h4>` + cs.map(c => row(host.flag(c, 15), host.country(c), t('игроков: ', 'players: ') + host.count(c), 'c', c)).join('') : '') + (ps.length ? `<h4>${t('Игрокам', 'Players')}</h4>` + ps.map(p => row(host.flag(p.c, 15), p.n, host.country(p.c), 'u', p.u)).join('') : '') || `<p>${t('Никого не нашлось', 'Nobody found')}</p>`;
    };
    // перо стоит у последней буквы: положение берём с невидимой копии текста
    const ghost = () => { const a = $('#mlx', col), g = $('.mgh', col), p = $('.mquill', col); if (!a) return; a.style.height = 'auto'; a.style.height = Math.max(6 * lh(a), a.scrollHeight) + 'px'; g.innerHTML = esc(a.value.slice(0, a.selectionEnd)) + '<i></i>'; const i = $('i', g); p.style.transform = `translate(${i.offsetLeft}px,${i.offsetTop}px)`; };
    const lh = a => parseFloat(getComputedStyle(a).lineHeight) || 34;
    const upd = () => { const g = $('[data-m=go]', col); if (!g) return; const w = secret ? 0 : wait(), n = X_MAX - tx.length, c = $('.mcn', col); g.disabled = busy || w > 0; g.textContent = t('Запечатать и отправить', 'Seal and send') + (w > 0 ? ' · ' + secs(w) : ''); c.textContent = n < 80 ? t('осталось ', 'left: ') + n : ''; };
    const err = z => { const p = $('.mer', col); if (p) { p.textContent = z; p.hidden = !z; } };
    el.tmr = setInterval(upd, 500); draw(); if (matchMedia('(pointer:fine)').matches) $('#mlx', col)?.focus({ preventScroll: true });
    el.addEventListener('input', e => { const i = e.target.id; if (i === 'mlx') { setX(e.target.value); sid = ''; ghost(); upd(); err(''); const p = $('.mquill', col); p.classList.remove('go'); void p.getBoundingClientRect(); p.classList.add('go'); } else if (i === 'mlg') { D.g = e.target.value; sid = ''; saveD(); err(''); } else if (i === 'mlq') { q = e.target.value; const l = $('.mlist', col); l.innerHTML = list(); l.scrollTop = 0; } });
    for (const n of ['keyup', 'click']) el.addEventListener(n, e => { if (e.target.id === 'mlx') ghost(); });
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-m]'); if (!b || b.disabled || busy) return; const k = b.dataset.m;
      if (k === 'x') return close(); if (k === 'old') return desk();
      if (k === 'pick') { pick = !pick; q = ''; draw(); if (pick && matchMedia('(pointer:fine)').matches) $('#mlq', col).focus(); return; }
      if (k === 'to') { to = b.dataset.c ? { c: Number(b.dataset.c) } : { u: b.dataset.u }; sid = ''; pick = false; draw(); $('#mlx', col).focus({ preventScroll: true }); return; }
      if (k === 'm') { D.m = b.dataset.k; sid = ''; saveD(); draw(); if (D.m === 'own') $('#mlg', col).focus({ preventScroll: true }); return; }
      if (k === 'w') { D.w = Number(b.dataset.k); sid = ''; saveD(); for (const z of col.querySelectorAll('[data-m=w]')) z.setAttribute('aria-pressed', String(z === b)); host.sfx.tick(1); return; }
      if (k !== 'go') return; const x = tx.trim(), g = D.g.trim(); if (!x) { $('#mlx', col).focus(); return err(t('Письмо пустое', 'The letter is empty')); } if (!re && !to) return err(t('Выбери, кому письмо', 'Choose who it is for'));
      if (!host.owner()) { const f = host.fault(x.replace(/\n/g, ' ')); if (f) return err(f); if (D.m === 'own' && !secret) { if (!g) { $('#mlg', col).focus(); return err(errs.sign); } const f2 = host.fault(g); if (f2) return err(errs.text); } }
      busy = true; upd(); sid = sid || crypto.randomUUID(); err('');
      try {
        if (secret) await host.postSecret({ act: 'reply', i: re.i, x: x.replace(/\s+/g, ' ').slice(0, 160) });
        else await host.post({ act: 'send', i: sid, to: re ? { re: re.i } : to.c ? { c: host.idOf(to.c) } : { u: to.u }, x, m: D.m, ...(D.m === 'own' ? { g } : {}), w: D.w });
        host.sentMine(sid); sentAt = Date.now(); try { localStorage.setItem('pixwar-mailt', String(sentAt)); } catch (z) { /* */ } setX(''); away(el, col, close);
      } catch (z) { busy = false; upd(); if (z && z.message === 'slow') { sentAt = Math.max(sentAt, Date.now() - GAP + 5000); } err(oops(z)); }
    });
  }
  // лист складывается в конверт, ложится печать, голубь забирает письмо
  function away(el, col, close) {
    const done = () => { close(); host.toast(t('Письмо в пути', 'Your letter is on its way'), false, 2500); }; if (calm()) { host.sfx.stamp(); done(); return; }
    clearInterval(el.tmr); const sh = $('.msh', col); el.classList.add('away'); sh.classList.add('shut'); host.sfx.card(0);
    setTimeout(() => { if (closeFn !== close) return; col.innerHTML = `<div class="mbig send">${svg(env(D.w, 1.3), 'menv')}</div><div class="mfb out">${BIRD}</div>`; }, 420);
    setTimeout(() => host.sfx.stamp(), 900); setTimeout(() => host.sfx.wings(1400), 1150); setTimeout(() => { if (closeFn === close) done(); }, 2500);
  }
  // ---------- полученные за сутки ----------
  function desk() {
    const L = host.received(inbox).slice().reverse(), [el, col, close] = shell('d', t('Полученные письма', 'Received letters')), B = host.bag();
    col.innerHTML = `<button type="button" class="mx" data-m="x" aria-label="${t('Закрыть', 'Close')}">×</button><article class="msh"><div class="mhd"><b>${t('Полученные письма', 'Received letters')}</b></div><div class="mlist big">${L.map((m, k) => `<button type="button" data-m="o" data-k="${k}">${svg(env(m.w || 0, 4), 'mic')}<b>${m.u ? host.flagOf(m.u) + ' ' : ''}${esc(who(m))}</b><small>${host.time(m.t)}</small><span>${esc(text(m).replace(/\s+/g, ' '))}</span></button>`).join('') || `<p>${t('Пока пусто', 'Nothing yet')}</p>`}</div></article><div class="mbt"><button type="button" class="mb ink" data-m="new">${t('Написать письмо', 'Write a letter')}</button></div>`;
    $('.mx', col).focus({ preventScroll: true });
    el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; if (b.dataset.m === 'x') close(); else if (b.dataset.m === 'new') write(); else read(L[Number(b.dataset.k)], false); });
  }
  return { write, tick, draw, icon: ICON, unread: () => unread().length, open: () => { const q = unread()[0]; if (q) read(q, true); else write(); }, desk, isOpen: () => !!$('#mail'), read, inbox };
};
