/* Дуэль: вызов, минута боя на круглой карте, итог. Правила — duel-core.js, судья — сервер (/duel), ходы летят через канал «онлайн» (room.duel).
   Игра передаёт сюда всё своё через ctx: имена, флаги, звуки, жетоны. Без этого файла (старая страница в памяти браузера) игра просто идёт без дуэлей. */
window.PWDuel = function (ctx) {
  'use strict';
  const K = window.PWDuelCore, en = ctx.lang === 'en', L = (r, e) => (en ? e : r), esc = ctx.esc, $ = s => document.querySelector(s), now = () => Date.now();
  const INV_MS = 30000, SEEK_MS = 180000, CARD_GAP = 300000, DND = 'pixwar-duel-off', CELL = K.GAP + 6;
  let mode = 'idle', out = null, card = null, cur = null, off = null, hub = false, seekT = 0, board = null, boardT = 0, boardP = null, week = null, err = '', tm = 0;
  const peers = new Map(), carded = new Map(), refused = new Map();
  const ch = () => ctx.room(), dnd = () => { try { return localStorage.getItem(DND) === '1'; } catch (e) { return false; } };
  const nid = () => { let s = ''; const a = crypto.getRandomValues(new Uint8Array(16)); for (const x of a) s += (x % 36).toString(36); return s; };
  const beat = on => { const c = ch(); if (c && c.beat) c.beat(on); };
  const post = b => Promise.race([ctx.post(b), new Promise((_, no) => setTimeout(() => no(Error('slow')), 8000))]);
  const say = a => { const c = ch(); if (c) c.say(a ? JSON.stringify(a) : ''); };
  const parse = s => { try { const a = JSON.parse(s); return Array.isArray(a) && typeof a[0] === 'string' ? a : null; } catch (e) { return null; } };
  const inBattle = () => ['join', 'count', 'play', 'calc'].includes(mode), nm = u => esc(ctx.name(u));
  const N_ = (n, a, b, c) => { if (en) return n === 1 ? a : b; const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; };
  const coins = n => n + ' ' + (en ? (n === 1 ? 'token' : 'tokens') : N_(n, 'жетон', 'жетона', 'жетонов')), pts = n => n + ' ' + (en ? 'points' : N_(n, 'очко', 'очка', 'очков'));
  const fault = e => ({ login: L('Нужен вход через Google или Discord', 'Sign in with Google or Discord first'), closed: L('Пока идёт турнир, дуэлей нет', 'No duels while the tournament is on'), name: L('Сначала выбери ник', 'Pick a nickname first'), old: L('Вызов уже не действует', 'This challenge has expired') })[e && e.message] || L('Сервер не ответил. Попробуй ещё раз', 'The server didn’t answer. Try again');

  // ---------- счёт побед ----------
  function loadBoard(force) {
    if (boardP) return boardP; if (board && !force && now() - boardT < 60000) return Promise.resolve(board);
    boardP = Promise.all([ctx.read('game/duelV1'), ctx.read('game/duelW1')]).then(([a, w]) => { board = a && a.p || {}; week = w && w.p ? w : null; boardT = now(); }, () => { board = board || {}; }).then(() => { boardP = null; return board; }); return boardP;
  }
  const rec = u => { const e = board && Object.prototype.hasOwnProperty.call(board, u) ? board[u] : null; return e ? [e[0] | 0, e[1] | 0] : [0, 0]; };
  const wl = r => r[0] + '–' + r[1];
  const monday = () => { const d = Math.floor(now() / 864e5); return new Date((d - (d + 3) % 7) * 864e5).toISOString().slice(0, 10); };
  function top() { return week && week.k === monday() ? Object.entries(week.p).filter(([u, r]) => r[0] > 0 && !ctx.boss(u) && !ctx.hidden(u)).sort((a, b) => b[1][0] - a[1][0] || a[1][1] - b[1][1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10) : []; }

  // ---------- окно «Дуэли» ----------
  function openHub() {
    if (inBattle() || mode === 'done') return; const no = ctx.allowed(); if (no) { ctx.toast(no, true); return; }
    hub = true; err = ''; loadBoard().then(drawHub); drawHub(); clearInterval(tm); tm = setInterval(() => { if (hub) drawHub(); }, 1000);
  }
  function closeHub() { if (!hub) return; hub = false; if (mode === 'seek') stopSeek(); if (mode === 'out') cancelOut(); const el = $('#dlbox'); if (el) el.remove(); clearInterval(tm); ctx.focus(); }
  let hubKey = '';
  function drawHub() {
    if (!hub) return; const u = ctx.uid(), list = [...ctx.online()].filter(x => x !== u && !ctx.hidden(x) && ctx.known(x)), T = top(), my = rec(u), key = JSON.stringify([mode, out && out.to, list, T, my, err, list.map(x => (peers.get(x) || {}).m === 'g'), dnd(), board ? 1 : 0]), sec = mode === 'seek' ? Math.floor((now() - seekT) / 1000) : mode === 'out' ? Math.max(0, Math.ceil((out.t + INV_MS - now()) / 1000)) : 0;
    let el = $('#dlbox'); if (el && key === hubKey) { const s = el.querySelector('[data-sec]'); if (s) s.textContent = mode === 'seek' ? Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : sec; return; } hubKey = key;
    if (!el) { el = document.createElement('div'); el.id = 'dlbox'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', L('Дуэли', 'Duels')); el.addEventListener('click', hubClick); document.body.appendChild(el); }
    const sc = el.firstElementChild ? el.firstElementChild.scrollTop : 0;
    el.innerHTML = '<div class="dlw"><button type="button" class="dlx" data-dl="close" aria-label="' + L('Закрыть', 'Close') + '">×</button><h2>' + L('Дуэли', 'Duels') + '</h2>' +
      '<p>' + L('Круглая карта на 150 клеток, ходы без ограничений, одна минута. Победит тот, у кого в конце больше клеток.', 'A round map of 150 cells, unlimited moves, one minute. Whoever holds more cells at the end wins.') + '</p>' +
      (mode === 'seek' ? '<div class="dlst"><b>' + L('Ищем соперника', 'Looking for an opponent') + ' <span data-sec>0:00</span></b><small>' + L('Все, кто сейчас в игре, видят твой вызов', 'Everyone online can see your challenge') + '</small><button type="button" class="btn" data-dl="stop">' + L('Отменить', 'Cancel') + '</button></div>'
        : mode === 'out' ? '<div class="dlst"><b>' + L('Ждём ответа: ', 'Waiting for ') + nm(out.to) + ' <span data-sec>' + sec + '</span></b><button type="button" class="btn" data-dl="stop">' + L('Отменить', 'Cancel') + '</button></div>'
        : '<button type="button" class="btn gold dlgo" data-dl="seek">' + L('Найти соперника', 'Find an opponent') + '</button>') +
      (err ? '<p class="dler" role="status">' + esc(err) + '</p>' : '') +
      '<div class="dlme"><span>' + L('Твой счёт: победы и поражения', 'Your record: wins and losses') + '</span><b>' + (board ? wl(my) : '…') + '</b></div>' +
      '<h3>' + L('Сейчас в игре', 'Online now') + '</h3>' + (list.length ? '<ul class="dll">' + list.slice(0, 30).map(x => { const b = (peers.get(x) || {}).m === 'g'; return '<li>' + ctx.flag(x, 13) + '<span>' + nm(x) + '</span><em>' + (board ? wl(rec(x)) : '') + '</em>' + '<button type="button" class="btn" data-dl="call" data-u="' + esc(x) + '"' + (b || mode !== 'idle' ? ' disabled' : '') + '>' + (b ? L('В бою', 'Fighting') : L('Вызвать', 'Challenge')) + '</button></li>'; }).join('') + '</ul>' : '<p class="mute">' + L('Кроме тебя, сейчас никого. Позови друга или загляни позже.', 'Nobody else is online right now. Invite a friend or check back later.') + '</p>') +
      '<h3>' + L('Лучшие дуэлянты недели', 'Top duelists this week') + '</h3>' + (T.length ? '<ol class="dlt">' + T.map(([x, r], i) => '<li' + (x === u ? ' class="my"' : '') + '><i>' + (i + 1) + '</i>' + ctx.flag(x, 13) + '<span data-pu="' + esc(x) + '">' + nm(x) + '</span><b>' + wl(r) + '</b></li>').join('') + '</ol>' : '<p class="mute">' + L('На этой неделе ещё никто не победил. Стань первым.', 'No wins yet this week. Be the first.') + '</p>') +
      '<p class="mute dln">' + L('Пустая клетка берётся одним касанием, чужая двумя, а у кого меньше 60 клеток, тот берёт и чужие с одного. Замкни кольцо до 30 клеток, и всё внутри твоё. Награда за первые 2 победы в день: по 10 жетонов и 50 очков. За первые 2 поражения по 10 очков. Дальше просто для удовольствия. Кто вышел из боя, тот проиграл.', 'An empty cell takes one hit, an enemy cell takes two, but whoever has fewer than 60 cells takes enemy cells with one. Close a ring of up to 30 cells and everything inside is yours. The first 2 wins a day pay 10 tokens and 50 points each, the first 2 losses pay 10 points each. After that you play for fun. Leaving a duel counts as a loss.') + '</p>' +
      '<label class="dld"><input type="checkbox" data-dl="dnd"' + (dnd() ? ' checked' : '') + '> ' + L('Не присылать мне вызовы', 'Don’t send me challenges') + '</label></div>';
    el.firstElementChild.scrollTop = sc; if (!el.contains(document.activeElement)) { const f = el.querySelector('.dlgo,.dlx'); f && f.focus({ preventScroll: true }); }
  }
  function hubClick(e) {
    if (e.target.id === 'dlbox') return closeHub(); const b = e.target.closest('[data-dl]'); if (!b) return; const k = b.dataset.dl;
    if (k === 'close') closeHub(); else if (k === 'seek') startSeek(); else if (k === 'stop') { mode === 'seek' ? stopSeek() : cancelOut(); drawHub(); }
    else if (k === 'call') call(b.dataset.u, 0); else if (k === 'dnd') { try { localStorage.setItem(DND, b.checked ? '1' : '0'); } catch (x) { /* */ } }
  }
  const ready = f => { if (ctx.member()) return true; ctx.login(f); return false; };

  // ---------- вызовы ----------
  function startSeek() { if (!ready(startSeek)) return; if (mode !== 'idle' || !ch()) { if (!ch()) { err = fault(); drawHub(); } return; } err = ''; mode = 'seek'; seekT = now(); say(['s', seekT]); for (const [u, p] of peers) if (p.m === 's') meet(u); drawHub(); }
  function stopSeek(msg) { if (mode !== 'seek') return; mode = 'idle'; err = msg || ''; say(null); drawHub(); }
  // оба ищут: вызывает тот, чей номер меньше, второй соглашается сам
  function meet(u) { if (mode === 'seek' && ctx.uid() < u) { mode = 'idle'; call(u, 1); } }
  function call(to, kind) {
    if (!ready(() => call(to, kind))) return; const no = ctx.allowed(); if (no) { ctx.toast(no, true); return; } if (!ch() || mode !== 'idle' && !(mode === 'done' && kind === 2)) return;
    if (!kind && refused.get(to) > now()) { err = L('Этот игрок только что отказался. Подожди минуту', 'This player has just declined. Wait a minute'); if (hub) drawHub(); else ctx.toast(err, true); return; }
    out = { id: nid(), to, t: now(), kind }; err = ''; if (kind !== 2) mode = 'out'; say(['i', out.id, to, out.t, kind]); if (kind === 2) drawEnd(); else if (!hub) openWait(); else drawHub();
  }
  // вызов из карточки игрока: ждём ответа в том же окне «Дуэли»
  function openWait() { const m = mode; hub = true; loadBoard().then(drawHub); mode = m; clearInterval(tm); tm = setInterval(() => { if (hub) drawHub(); }, 1000); drawHub(); }
  function cancelOut(msg) { if (!out) return; const k = out.kind; out = null; if (mode === 'out') mode = 'idle'; err = msg || ''; if (k === 1 && hub && now() - seekT < SEEK_MS && msg) { err = ''; mode = 'seek'; say(['s', seekT]); return drawHub(); } say(null); if (k === 2) drawEnd(); else drawHub(); }
  function tick() {
    const t = now(); if (cur && !cur.over && !cur.quit && !cur.asking && ['count', 'play', 'calc'].includes(mode) && !(cur.left && cur.fin) && t - (cur.askAt || 0) > (cur.till && t >= cur.till ? 150 : 1200) && away(cur)) askLeft(cur);
    if (out && t - out.t > INV_MS) cancelOut(L('Соперник не ответил', 'No answer')); else if (out && t - out.t > 2500 && (peers.get(out.to) || {}).m === 'g') cancelOut(L('Игрок уже в другом бою', 'This player is already in another duel'));
    if (mode === 'seek' && t - seekT > SEEK_MS) stopSeek(L('Пока никто не откликнулся. Попробуй позже', 'Nobody has answered yet. Try again later'));
    if (card && t > card.till) hideCard(); else if (card) { const b = $('#dlask i'); if (b) b.style.transform = 'scaleX(' + Math.max(0, (card.till - t) / INV_MS).toFixed(3) + ')'; }
  }
  const tell = (id, to, why) => { say(['n', id, to, why]); setTimeout(() => { if (mode === 'idle' && !out) say(null); }, 5000); };
  function onPeer(e) {
    const a = e.u ? parse(e.u) : null, me = ctx.uid(), t = now(), by = e.by; if (by === me) { // эта же учётка в другой вкладке: вызов уже приняли там
      if (a && (a[0] === 'y' || a[0] === 'g') && card && card.id === a[1]) hideCard(); return; }
    peers.set(by, { peer: e.peer, m: a ? a[0] : '' });
    if (cur && by === cur.opp && a && a[1] === cur.id) { cur.peer = e.peer; cur.lost = 0; cur.till = 0; cur.sign = t; if (e.h) cur.hb = true; if (e.g.length && (a[0] === 'g' || a[0] === 'q')) theirs(e.g); if (a[0] === 'q' && inBattle()) { cur.left = true; finish(); } }
    if (card && card.by === by && !(a && (a[0] === 'i' && a[1] === card.id || a[0] === 's' && card.kind === 9))) hideCard();
    if (!a) { if (mode === 'done') drawEnd(); return; }
    if (a[0] === 's' && typeof a[1] === 'number' && t - a[1] < SEEK_MS) { if (mode === 'seek') meet(by); else if (mode === 'idle' && !ctx.busy(1) && !dnd() && ctx.member() && !ctx.allowed() && !ctx.hidden(by) && t - (carded.get('s') || 0) > CARD_GAP) { carded.set('s', t); showCard({ by, id: '', kind: 9, till: t + INV_MS }); } return; }
    if (a[0] === 'i' && a[2] === me && typeof a[1] === 'string' && typeof a[3] === 'number') {
      if (t - a[3] > INV_MS + 4000 || cur && a[1] === cur.id || carded.get(by) === a[1]) return;
      if (inBattle()) return; if (ctx.allowed() || !ctx.member()) return tell(a[1], by, 'no');
      // вызвали друг друга одновременно: остаётся вызов того, чей номер меньше
      if (out && out.to === by) { if (by < me) accept(by, a[1]); return; }
      if (a[4] === 1 && mode === 'seek') return accept(by, a[1]);
      if (mode === 'done') { if (cur && cur.opp === by && a[4] === 2) { cur.again = a[1]; cur.againT = a[3]; drawEnd(); } else tell(a[1], by, 'busy'); return; }
      if (dnd()) return tell(a[1], by, 'dnd'); if (ctx.busy(0) || card && card.kind !== 9 || mode !== 'idle') return tell(a[1], by, 'busy');
      carded.set(by, a[1]); showCard({ by, id: a[1], kind: a[4] | 0, till: a[3] + INV_MS }); return;
    }
    if (out && a[1] === out.id) {
      if ((a[0] === 'y' || a[0] === 'g') && a[2] === me) return join(out.id, by, e.peer);
      if (a[0] === 'n' && a[2] === me) { if (a[3] === 'no') refused.set(by, t + 60000); return cancelOut(a[3] === 'dnd' ? L('Игрок не принимает вызовы', 'This player doesn’t take challenges') : a[3] === 'busy' ? L('Игрок сейчас занят', 'This player is busy right now') : L('Соперник отказался', 'The challenge was declined')); }
    }
  }
  function onGone(by, peer) { const p = peers.get(by); if (p && p.peer === peer) peers.delete(by); if (card && card.by === by) hideCard(); if (cur && cur.opp === by && (!cur.peer || cur.peer === peer)) { if (!cur.lost) cur.lost = now(); if (mode === 'done') drawEnd(); } if (out && out.to === by) cancelOut(L('Игрок вышел из игры', 'The player left the game')); }
  // карточка вызова: её видит тот, кого вызвали; ищущего соперника видят все, но не чаще раза в пять минут
  function showCard(c) {
    hideCard(); card = c; const el = document.createElement('div'); el.id = 'dlask'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', L('Вызов на дуэль', 'Duel challenge'));
    el.innerHTML = '<p>' + ctx.flag(c.by, 14) + ' <b>' + nm(c.by) + '</b> ' + (c.kind === 9 ? L('ищет соперника на дуэль', 'is looking for a duel') : L('вызывает тебя на дуэль', 'challenges you to a duel')) + '</p><small>' + L('Одна минута, 150 клеток', 'One minute, 150 cells') + '</small><div><button type="button" class="btn gold" data-y>' + L('Принять', 'Accept') + '</button><button type="button" class="btn" data-n>' + (c.kind === 9 ? L('Не сейчас', 'Not now') : L('Отказаться', 'Decline')) + '</button></div><i></i>';
    el.querySelector('[data-y]').onclick = ev => { ev.stopPropagation(); const k = card; if (!k) return; hideCard(); k.kind === 9 ? call(k.by, 1) : accept(k.by, k.id); }; el.querySelector('[data-n]').onclick = ev => { ev.stopPropagation(); const k = card; hideCard(); if (k && k.kind !== 9) tell(k.id, k.by, 'no'); };
    document.body.appendChild(el); if (c.kind !== 9) ctx.sfx.call(); loadBoard();
  }
  function hideCard() { card = null; const el = $('#dlask'); if (el) el.remove(); }
  function accept(by, id) { const no = ctx.allowed(); if (no) { ctx.toast(no, true); return; } out = null; mode = 'idle'; say(['y', id, by]); join(id, by, (peers.get(by) || {}).peer || ''); }

  // ---------- бой ----------
  async function join(id, opp, peer) {
    if (inBattle()) return; out = null; hideCard(); const c = ch(); if (!c) return; c.wipe(); mode = 'join'; cur = { id, opp, peer, side: 0, t0: 0, mine: [], got: [], gotN: 0, sent: 0, q: [], fx: [], seen: new Set(), S: K.fresh(), dirty: true, pops: [], lost: 0, sign: now(), till: 0 };
    hub = false; clearInterval(tm); const hb = $('#dlbox'); if (hb) hb.remove(); ctx.enter(true); draw(); say(['g', id, opp]); beat(true); const me = cur, stop = now() + 14000;
    for (;;) {
      let j; try { j = await ctx.post({ act: 'in', id, opp }); } catch (e) { if (cur !== me) return; if (e && e.message && ['old', 'closed', 'login', 'name', 'request'].includes(e.message)) return fail(fault(e)); }
      if (cur !== me || mode !== 'join') return; if (j && j.t0) { cur.t0 = j.t0; cur.side = j.side; break; }
      if (now() > stop) return fail(L('Соперник не вышел на бой', 'The opponent didn’t show up')); await new Promise(r => setTimeout(r, 600)); if (cur !== me) return;
    }
    mode = 'count'; cur.dirty = true; ctx.sfx.ready(); loop();
  }
  function fail(msg) { leave(); ctx.toast(msg, true); }
  function leave() { const c = ch(); if (c) c.wipe(); say(null); beat(false); mode = 'idle'; cur = null; out = null; cancelAnimationFrame(raf); raf = 0; const el = $('#duel'); if (el) el.remove(); ctx.enter(false); }
  const T = () => now() - cur.t0, dir = i => cur.side === 2 ? K.flip(i) : i;
  function theirs(g) { if (g.length < cur.gotN) return; cur.gotN = g.length; const s = g.join(''); if (s.length / 6 > cur.got.length) { cur.got = K.unpack(s); cur.dirty = true; } }
  function flush(force) { const c = cur, t = now(); if (c.mine.length > c.sent && (force || t - (c.at || 0) >= 130)) { c.at = t; const x = c.mine.slice(c.sent, c.sent + 140); c.sent += x.length; const h = ch(); h && h.put(K.pack(x)); } }
  function put(i) { const c = cur, t = Math.max(Math.round(T()), c.mine.length ? c.mine[c.mine.length - 1][0] + K.GAP : 0); if (t < 0 || t >= K.LEN) return false; c.mine.push([t, i]); c.dirty = true; return true; }
  function recalc() {
    const c = cur, one = c.side === 1, ev = []; c.S = K.play(one ? c.mine : c.got, one ? c.got : c.mine, K.LEN, (r, s, t) => ev.push([r, s, t])); c.dirty = false; const n = K.count(c.S); c.n = [n[c.side], n[3 - c.side]];
    let hit = 0, cap = 0, ring = 0, bad = 0;
    for (const [r, s, t] of ev) { const k = s + ':' + t + ':' + r.i; if (c.seen.has(k)) continue; c.seen.add(k); const me = s === c.side, at = performance.now(); if (r.k === 'cap') { c.fx.push({ i: r.i, t: at, me }); me && cap++; } else if (me) hit++;
      if (r.r.length) { const [x0, y0] = [K.X[r.i], K.Y[r.i]]; let sx = 0, sy = 0; for (const q of r.r) { const d = Math.hypot(K.X[q] - x0, K.Y[q] - y0); c.fx.push({ i: q, t: at + d * 38, me, big: 1 }); const v = dir(q); sx += K.X[v]; sy += K.Y[v]; } if (r.r.length > 1) c.pops.push({ x: sx / r.r.length, y: sy / r.r.length, n: r.r.length, t: at, me }); me ? ring++ : bad++; } }
    if (ring) ctx.sfx.ring(); else if (cap) ctx.sfx.cap(); else if (hit) ctx.sfx.hit(); if (bad) ctx.sfx.bad();
  }
  // очередь касаний: кисть идёт за пальцем не быстрее, чем разрешают правила
  function work() {
    const c = cur; if (mode !== 'play') return; if (c.dirty) recalc(); const last = c.mine.length ? c.mine[c.mine.length - 1][0] : -K.GAP; if (T() - last < CELL) return;
    while (c.q.length) {
      const m = c.q[0], i = m.i, S = c.S; if (S.own[i] === c.side) { if (S.dmg[i] && !m.d) { c.q.shift(); put(i); return; } c.q.shift(); continue; }
      if (!K.can(S, c.side, i)) { c.q.shift(); continue; } const two = S.own[i] && !S.dmg[i] && !K.weak(S, c.side); if (!(m.d && two && !m.h)) c.q.shift(); else m.h = 1; put(i); return;
    }
  }
  const beep = {}; let raf = 0;
  function loop() {
    cancelAnimationFrame(raf); if (!cur || !['count', 'play', 'calc'].includes(mode)) return; const t = T();
    if (mode === 'count') { const k = Math.ceil(-t / 1000); if (k !== beep.c) { beep.c = k; if (k > 0 && k <= 3) ctx.sfx.tick(0); } if (t >= 0) { mode = 'play'; ctx.sfx.go(); } }
    if (mode === 'play') { work(); flush(); const k = Math.ceil((K.LEN - t) / 1000); if (k <= 10 && k > 0 && k !== beep.s) { beep.s = k; ctx.sfx.tick(1); } if (t >= K.LEN) { cur.q = []; flush(true); mode = 'calc'; const c = cur; setTimeout(() => { if (cur === c && mode === 'calc') finish(); }, 700); } }
    if (cur.dirty) recalc(); paint(); raf = requestAnimationFrame(loop);
  }
  // соперник пропал: закрыл вкладку, потерял связь или молчит дольше пяти секунд. Решает сервер, он сам смотрит, в игре ли тот
  const away = c => !!(c.left || c.lost && now() - c.lost > 700 || c.hb && now() - c.sign > 5000);
  async function askLeft(c) {
    c.asking = true; let j = null; try { j = await post({ act: 'left', id: c.id, opp: c.opp }); } catch (e) { /* спросим ещё раз */ } c.asking = false; c.askAt = now(); if (c.over || cur !== c) return;
    if (j && j.r) over(c, j); else if (j && j.away) c.till = now() + j.away; else if (j && j.here) { c.till = 0; if (!c.left) { c.lost = 0; c.sign = now(); } }
  }
  // конец боя: шлём свои ходы и ждём итог. Соперник сдался раньше срока — итог даёт проверка «ушёл»
  async function finish() {
    const c = cur; if (!c || c.fin) return; c.fin = now(); mode = 'calc'; c.q = []; if (c.dirty) recalc(); paint(); const stop = c.quit ? now() + 6000 : Math.max(now(), c.t0 + K.LEN) + 24000; let j = null;
    while (!c.over) {
      const act = c.quit ? 'quit' : now() < c.t0 + K.LEN ? 'left' : 'end';
      try { j = await post(act === 'end' ? { act, id: c.id, log: K.pack(c.mine) } : act === 'left' ? { act, id: c.id, opp: c.opp } : { act, id: c.id }); if (j && j.r) break; } catch (e) { j = null; if (e && ['gone', 'request', 'login'].includes(e.message)) break; }
      if (c.over || now() > stop) break; if (!c.quit) c.wait = true; await new Promise(r => setTimeout(r, act === 'end' ? 1200 : 700)); if (c.dirty && cur === c) recalc();
    }
    over(c, j);
  }
  // итог приходит один раз, откуда бы ни пришёл; окно к этому времени могли и закрыть
  function over(c, j) {
    if (c.over) return; c.over = true; const r = j && j.r ? j : null; if (r) { ctx.reward(r.rw, c.id); board = board || {}; const put2 = (u, q) => { board[u] = [...q, ...(board[u] || []).slice(3)]; }; put2(ctx.uid(), r.me); put2(c.opp, r.opp); boardT = 0; }
    if (cur !== c) { if (r) ctx.toast(r.r === 'w' ? L('Дуэль: победа!', 'Duel: victory!') : r.r === 'l' ? L('Дуэль: поражение', 'Duel: defeat') : L('Дуэль: ничья', 'Duel: draw'), true); return; }
    mode = 'done'; cancelAnimationFrame(raf); c.res = r; if (r && r.f && r.r === 'w' && !c.lost) c.lost = now(); say(null); beat(false); if (r) (r.r === 'w' ? ctx.sfx.win : r.r === 'l' ? ctx.sfx.lose : ctx.sfx.draw)();
    if (c.quit) { leave(); if (r) ctx.toast(L('Ты вышел из дуэли. Засчитано поражение', 'You left the duel. It counts as a loss'), true); return; } paint(); drawEnd();
  }
  function quit() { const c = cur; if (!c || c.fin) return; if (mode === 'join') { leave(); return; } c.quit = true; say(['q', c.id, c.opp]); finish(); }

  // ---------- экран боя ----------
  function draw() {
    let el = $('#duel'); if (el) el.remove(); el = document.createElement('div'); el.id = 'duel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', L('Дуэль', 'Duel')); const u = ctx.uid();
    const side = (x, k) => '<div class="dp ' + k + '"><span class="dn">' + ctx.flag(x, 14) + '<span>' + nm(x) + '</span></span><b class="dc">0</b></div>';
    el.innerHTML = side(u, 'me') + '<div class="dtm" role="timer" aria-live="off">1:00</div>' + side(cur.opp, 'op') + '<div class="dbar" aria-hidden="true"><i></i></div><div class="dar"><canvas aria-label="' + L('Поле боя', 'Battlefield') + '"></canvas><div class="dcd"></div></div><div class="dh"></div><button type="button" class="dq">' + L('Сдаться', 'Give up') + '</button>';
    document.body.appendChild(el); const cv = el.querySelector('canvas'); cur.cv = cv; cur.g = cv.getContext('2d'); fit();
    let ask = 0; el.querySelector('.dq').onclick = ev => { const b = ev.currentTarget; if (mode === 'calc') { leave(); ctx.toast(L('Итог придёт сюда, как только сервер посчитает', 'The result will pop up here once the server has counted'), true); return; } if (mode === 'join' || now() - ask < 4000) return quit(); ask = now(); b.textContent = L('Точно? Это поражение', 'Sure? It’s a loss'); b.classList.add('sure'); setTimeout(() => { if (b.isConnected) { b.textContent = L('Сдаться', 'Give up'); b.classList.remove('sure'); } }, 4000); };
    cv.addEventListener('pointerdown', ev => { if (!cur || !['play', 'count'].includes(mode)) return; ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch (x) { /* */ } cur.pt = ev.pointerId; cur.q = []; const i = cellAt(ev); cur.lc = i; cur.fp = xy(ev); if (i >= 0 && mode === 'play') { cur.q.push({ i }); work(); } });
    cv.addEventListener('pointermove', ev => { if (!cur || cur.pt !== ev.pointerId) return; const L2 = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; for (const x of L2.length ? L2 : [ev]) drag(x); cur.fp = xy(ev); });
    const up = ev => { if (cur && cur.pt === ev.pointerId) { cur.pt = null; cur.fp = null; if (cur.q.length > 10) cur.q.length = 10; } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', ev => ev.preventDefault());
    paint();
  }
  const xy = ev => { const r = cur.cv.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * K.D, (ev.clientY - r.top) / r.height * K.D]; };
  const cellAt = ev => { const [x, y] = xy(ev), i = K.at(Math.floor(x), Math.floor(y)); return i < 0 ? -1 : dir(i); };
  // палец мог перескочить через клетку: проходим весь отрезок от прошлой точки
  function drag(ev) {
    const c = cur, b = xy(ev), a = c.fp || b, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 3)); if (mode !== 'play') { c.fp = b; return; }
    for (let k = 1; k <= n; k++) { const v = K.at(Math.floor(a[0] + (b[0] - a[0]) * k / n), Math.floor(a[1] + (b[1] - a[1]) * k / n)); if (v < 0) continue; const i = dir(v); if (i === c.lc) continue; c.lc = i; if (c.q.length < 40) c.q.push({ i, d: 1 }); } c.fp = b;
  }
  function fit() { if (!cur || !cur.cv) return; const r = cur.cv.parentElement.getBoundingClientRect(), s = Math.max(120, Math.floor(Math.min(r.width, r.height))), d = Math.min(3, window.devicePixelRatio || 1); cur.cv.style.width = cur.cv.style.height = s + 'px'; cur.cv.width = cur.cv.height = Math.round(s * d); }
  window.addEventListener('resize', () => { if (cur) { fit(); paint(); } });
  const COL = { me: '#3D7BEA', op: '#E4483C', land: '#E3DCC6', grid: 'rgba(16,28,44,.16)', sea: '#0E1A33' };
  function paint() {
    const c = cur, el = $('#duel'); if (!c || !el || !c.g) return; const g = c.g, W = c.cv.width, s = W / K.D, t = performance.now(), S = c.S, me = c.side || 1, n = c.n || [5, 5], sum = Math.max(1, n[0] + n[1]);
    g.clearRect(0, 0, W, W); const calm = ctx.calm();
    for (let i = 0; i < K.N; i++) {
      const v = dir(i), x = K.X[v] * s, y = K.Y[v] * s, o = S.own[i]; g.fillStyle = o ? (o === me ? COL.me : COL.op) : COL.land; g.fillRect(x, y, s + .6, s + .6);
      if (S.dmg[i]) { g.fillStyle = o === me ? COL.op : COL.me; g.beginPath(); if (o === me) { g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x, y + s); } else { g.moveTo(x + s, y + s); g.lineTo(x, y + s); g.lineTo(x + s, y); } g.fill(); }
    }
    g.strokeStyle = COL.grid; g.lineWidth = Math.max(1, s * .035); g.beginPath(); for (let i = 0; i < K.N; i++) { const x = K.X[i] * s, y = K.Y[i] * s; g.rect(x, y, s, s); } g.stroke();
    // граница между цветами
    g.lineWidth = Math.max(1.5, s * .09); g.strokeStyle = '#0E1A33'; g.beginPath(); for (let i = 0; i < K.N; i++) { const o = S.own[i], v = dir(i), x = K.X[v], y = K.Y[v]; for (const [dx, dy] of [[1, 0], [0, 1]]) { const w = K.at(x + dx, y + dy); if (w < 0) continue; if (S.own[dir(w)] !== o) { if (dx) { g.moveTo((x + 1) * s, y * s); g.lineTo((x + 1) * s, (y + 1) * s); } else { g.moveTo(x * s, (y + 1) * s); g.lineTo((x + 1) * s, (y + 1) * s); } } } } g.stroke();
    c.fx = c.fx.filter(f => t - f.t < 460); for (const f of c.fx) { const a = (t - f.t) / 460; if (a < 0) continue; const v = dir(f.i), k = calm ? 0 : (1 - a) * (f.big ? .24 : .1) * s; g.globalAlpha = (1 - a) * (f.big ? .95 : .7); g.fillStyle = f.me ? '#fff' : f.big ? '#FFD2CC' : '#fff'; g.fillRect(K.X[v] * s - k / 2, K.Y[v] * s - k / 2, s + k, s + k); } g.globalAlpha = 1;
    // базы: их взять нельзя
    for (const b of [1, 2]) { const v = dir(K.BASE[b]), x = (K.X[v] + .5) * s, y = (K.Y[v] + .5) * s; g.fillStyle = '#fff'; g.beginPath(); for (let q = 0; q < 10; q++) { const r = s * (q % 2 ? .17 : .4), a = -Math.PI / 2 + q * Math.PI / 5; g[q ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }
    if (mode === 'play') { g.fillStyle = 'rgba(255,255,255,.55)'; for (const m of c.q) { const v = dir(m.i); g.beginPath(); g.arc((K.X[v] + .5) * s, (K.Y[v] + .5) * s, s * .14, 0, 7); g.fill(); } }
    c.pops = c.pops.filter(p => t - p.t < 1100); for (const p of c.pops) { const a = (t - p.t) / 1100, y = (p.y + .5 - (calm ? 0 : a * .9)) * s; g.globalAlpha = Math.min(1, (1 - a) * 2.2); g.font = '700 ' + Math.round(s * 1.35) + 'px "Golos Text",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = s * .26; g.lineJoin = 'round'; g.strokeStyle = '#0E1A33'; g.fillStyle = p.me ? '#fff' : '#FFB3AA'; const x = Math.max(s * 1.4, Math.min(W - s * 1.4, (p.x + .5) * s)); g.strokeText((p.me ? '+' : '−') + p.n, x, y); g.fillText((p.me ? '+' : '−') + p.n, x, y); } g.globalAlpha = 1;
    // надписи меняем, только когда они и правда изменились
    const set = (q, v) => { const e = el.querySelector(q); if (e && e.textContent !== String(v)) e.textContent = v; }, left = c.t0 ? Math.max(0, Math.min(60, Math.ceil((K.LEN - T()) / 1000))) : 60; set('.me .dc', n[0]); set('.op .dc', n[1]); set('.dtm', Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')); el.querySelector('.dtm').classList.toggle('hot', mode === 'play' && left <= 10); el.querySelector('.dbar i').style.transform = 'scaleX(' + (n[0] / sum).toFixed(4) + ')';
    const cd = mode === 'join' ? L('Ждём соперника', 'Waiting for the opponent') : mode === 'count' ? (Math.ceil(-T() / 1000) > 3 ? L('Приготовься', 'Get ready') : Math.max(1, Math.ceil(-T() / 1000))) : mode === 'play' && T() < 700 ? L('Бой!', 'Fight!') : mode === 'calc' ? (c.left || c.till ? L('Соперник вышел', 'The opponent left') : L('Считаем клетки', 'Counting cells')) : ''; set('.dcd', cd); el.querySelector('.dcd').classList.toggle('num', typeof cd === 'number');
    const sec = x => Math.max(1, Math.ceil((x - now()) / 1000)), end = c.t0 + K.LEN + 9000, till = mode === 'calc' ? Math.min(c.till, end) : c.till, gone = c.left ? L('Победа твоя', 'You win') : c.till ? L('Соперник вышел. Если не вернётся за ' + sec(till) + ' с, победа твоя', 'The opponent left. If they don’t return in ' + sec(till) + ' s, you win') : '';
    set('.dh', gone && ['count', 'play', 'calc'].includes(mode) ? gone : mode === 'play' ? (c.lost && now() - c.lost > 1500 ? L('Соперник потерял связь', 'The opponent lost connection') : n[0] < K.WEAK && n[1] > n[0] + 15 && T() > 8000 ? L('Тебя теснят: чужие клетки берутся с одного касания', 'You’re under pressure: enemy cells now take one hit') : T() < 12000 ? L('Веди пальцем по клеткам. Замкни кольцо, и всё внутри твоё', 'Drag across the cells. Close a ring and everything inside is yours') : '') : mode === 'calc' && c.wait ? (now() < end ? L('Ждём ходы соперника, не дольше ' + sec(end) + ' с', 'Waiting for the opponent’s moves, ' + sec(end) + ' s at most') : L('Ждём ответ сервера', 'Waiting for the server')) : mode === 'count' || mode === 'join' ? L('Твой цвет синий, твоя база внизу. Чужая клетка берётся в два касания', 'You are blue and your base is at the bottom. An enemy cell takes two hits') : '');
    const qb = el.querySelector('.dq'), late = mode === 'calc' && c.fin && now() - c.fin > 3000; if (qb) { qb.hidden = !['join', 'count', 'play'].includes(mode) && !late; if (late) { qb.classList.remove('sure'); set('.dq', L('Закрыть', 'Close')); } }
  }
  // ---------- итог ----------
  function drawEnd() {
    const c = cur, el = $('#duel'); if (!c || !el || mode !== 'done') return; const r = c.res, was = el.querySelector('.dr'), oppOn = !c.lost && ctx.online().has(c.opp), again = c.again && now() - c.againT < INV_MS, sent = out && out.kind === 2, my = r ? (r.f ? null : r.c) : c.n;
    const h = '<h2 class="' + (r ? r.r : 'd') + '">' + (r ? r.r === 'w' ? L('Победа!', 'Victory!') : r.r === 'l' ? L('Поражение', 'Defeat') : L('Ничья', 'Draw') : L('Бой окончен', 'The duel is over')) + '</h2>' +
      (my ? '<p class="dscore"><b>' + my[0] + '</b><span>:</span><b>' + my[1] + '</b></p>' : '') + (r && r.f && r.r === 'w' ? '<p>' + L('Соперник вышел из боя', 'The opponent left the duel') + '</p>' : '') + (r && r.f && r.r === 'l' ? '<p>' + L('Ты пропал из боя дольше чем на 7 секунд, и победу отдали сопернику', 'You were gone for more than 7 seconds, so the win went to your opponent') + '</p>' : '') + (r ? '' : '<p>' + L('Сервер не ответил, поэтому бой не засчитан', 'The server didn’t answer, so this duel doesn’t count') + '</p>') +
      (r && r.rw && (r.rw.c || r.rw.p) ? '<p class="drw">' + (r.rw.c ? '<span>+' + coins(r.rw.c) + '</span>' : '') + (r.rw.p ? '<span>+' + pts(r.rw.p) + '</span>' : '') + '</p>' : r && r.r === 'w' && !r.rw ? '<p class="mute">' + L('Награды на сегодня уже твои, дальше просто для удовольствия', 'You already have today’s rewards. From here on it’s for fun') + '</p>' : '') +
      (r ? '<p class="dwl">' + L('Счёт дуэлей: победы и поражения', 'Duel record: wins and losses') + ' <b>' + wl(r.me) + '</b></p>' : '') + (err && !sent ? '<p class="dler" role="status">' + esc(err) + '</p>' : '') +
      '<div class="dbt"><button type="button" class="btn gold" data-de="again"' + (oppOn && !sent ? '' : ' disabled') + '>' + (!oppOn ? L('Соперник вышел', 'Opponent left') : again ? L('Принять реванш', 'Accept a rematch') : sent ? L('Ждём ответа', 'Waiting') : L('Реванш', 'Rematch')) + '</button><button type="button" class="btn" data-de="out">' + L('Закрыть', 'Close') + '</button></div>';
    if (was) { if (was.dataset.h !== h) { was.innerHTML = h; was.dataset.h = h; } return; }
    const d = document.createElement('div'); d.className = 'dr'; d.dataset.h = h; d.innerHTML = h; el.appendChild(d); d.addEventListener('click', ev => { const b = ev.target.closest('[data-de]'); if (!b || !cur) return; err = ''; if (b.dataset.de === 'out') { const o = cur.opp, i = cur.again; leave(); if (i) tell(i, o, 'no'); return; } if (cur.again && now() - cur.againT < INV_MS) { const o = cur.opp, i = cur.again; leave(); accept(o, i); } else call(cur.opp, 2); });
    const f = d.querySelector('button:not([disabled])'); f && f.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (hub && !$('#pcard:not([hidden])')) { e.preventDefault(); e.stopImmediatePropagation(); closeHub(); } else if (mode === 'done') { e.preventDefault(); e.stopImmediatePropagation(); leave(); } } else if ((inBattle() || mode === 'done' || hub) && !(e.target && e.target.closest && e.target.closest('#dlbox,#duel,#pcard'))) e.stopImmediatePropagation(); }, true);
  setInterval(tick, 500);
  function start() { const c = ch(); if (off || !c) return; off = c.on(onPeer, onGone); }
  return {
    start, open: openHub, busy: () => inBattle() || mode === 'done' || hub, fighting: inBattle, call: u => call(u, 0), online: u => ctx.online().has(u), record: u => loadBoard().then(() => rec(u)), wl,
    _t: () => ({ mode, out, card, cur, peers, put, q: i => cur && cur.q.push({ i, d: 1 }), work, board })
  };
};
