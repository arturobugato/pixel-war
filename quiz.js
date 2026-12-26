/* «Разведка дня»: угадай страну по проступающим клеткам. Три раунда, награда раз в день (жетоны, без опыта и энергии).
   Отдельный модуль: с игрой общается только через host, на карту и журнал ходов не влияет. */
(() => {
  'use strict';
  // узнаваемые, средние; остальные (от 60 клеток) — трудные. Спорные территории в вопросы и варианты не берём
  const EASY = 'ITA BRA AUS USA IND JPN CHN MEX ARG CHL GBR EGY ZAF SAU TUR NOR SWE CAN RUS FRA ESP IDN MDG NZL VNM GRC FIN'.split(' ');
  const MID = 'DEU POL UKR KAZ IRN PAK THA PHL MYS COL PER VEN CUB DZA LBY NGA ETH KEN COD AGO MOZ NAM ISL IRL PRT ROU MMR MNG AFG IRQ SDN BOL HRV KOR TZA'.split(' ');
  const SKIP = new Set('ESH SOL CYN UNK TWN PSE'.split(' '));
  const MS = 6000, LEAD = 1500, COIN = 1, KEY = 'pixwar-quiz', COLS3 = ['#6F4397', '#1D7F52', '#B8322A'];
  const LET = '1234';

  window.createPWQuiz = host => {
    const t = (ru, en) => (host.lang === 'en' ? en : ru), esc = host.esc;
    let sh = null, G = null, el = null;

    const seeded = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
    const mix = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

    // контуры стран по исконным клеткам (не по текущему фронту, чтобы вопрос у всех был одинаковым)
    function shapes() {
      if (sh) return sh;
      const { C, orig, cols } = host.world(), xs = C.map(() => []), out = C.map(() => null);
      for (let i = 0; i < orig.length; i++) { const v = orig[i]; if (v > 0 && v < C.length) xs[v].push(i); }
      for (let c = 1; c < C.length; c++) {
        const a = xs[c]; if (!a.length || SKIP.has(C[c].id)) continue;
        // страна может пересекать край карты (Россия, США): сдвигаем начало отсчёта в самый широкий пустой промежуток
        const has = new Uint8Array(cols); for (const i of a) has[i % cols] = 1;
        let best = 0, cut = 0, run = 0;
        for (let k = 0; k < cols * 2; k++) { if (has[k % cols]) run = 0; else if (++run > best && run <= cols) { best = run; cut = (k + 1) % cols; } }
        let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, sx = 0, sy = 0;
        const p = a.map(i => { const x = (i % cols - cut + cols) % cols, y = (i / cols) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; sx += x; sy += y; return [x, y]; });
        out[c] = { p: p.map(q => [q[0] - x0, q[1] - y0]), w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (sx / p.length + cut) % cols, cy: sy / p.length, n: p.length };
      }
      return sh = out;
    }
    function tiers() {
      const { C } = host.world(), S = shapes(), at = new Map(); C.forEach((c, i) => { if (c && S[i]) at.set(c.id, i); });
      const known = new Set([...EASY, ...MID]), hard = [];
      for (const [id, i] of at) if (!known.has(id) && S[i].n >= 60) hard.push(i);
      hard.sort((a, b) => (C[a].id < C[b].id ? -1 : 1));
      return [EASY.map(x => at.get(x)).filter(Boolean), MID.map(x => at.get(x)).filter(Boolean), hard];
    }
    function options(c, r) {
      const S = shapes(), { cols } = host.world(), me = S[c];
      const near = S.map((s, i) => { if (!s || i === c || s.n < 25) return null; let dx = Math.abs(s.cx - me.cx); dx = Math.min(dx, cols - dx); return [i, dx * dx + (s.cy - me.cy) ** 2]; })
        .filter(Boolean).sort((a, b) => a[1] - b[1]).slice(0, 7).map(q => q[0]);
      return mix([c, ...mix(near, r).slice(0, 3)], r);
    }
    // набор дня: у каждой группы свой перемешанный список, идём по нему день за днём — без повторов, пока список не кончится
    function daily(day) {
      const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 864e5);
      return tiers().map((l, k) => { const c = mix(l, seeded('tier' + k))[n % l.length]; return { c, o: options(c, seeded(day + ':' + k)) }; });
    }
    function practice() { return tiers().map(l => { const c = l[(Math.random() * l.length) | 0]; return { c, o: options(c, Math.random) }; }); }

    // ---- результат дня: на устройстве и в «Обозе» игрока ----
    function local() { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.d === host.today() && Array.isArray(o.a)) return o; } catch (e) { /* */ } return { d: host.today(), a: [] }; }
    function state() { const b = host.bag(), l = local(); if (b && b.qz && b.qz.d === l.d && Array.isArray(b.qz.a) && (b.qz.paid || b.qz.a.length >= l.a.length)) return { d: l.d, a: b.qz.a.slice(0, 3), paid: !!b.qz.paid }; return l; }
    function store(a) { try { localStorage.setItem(KEY, JSON.stringify({ d: G.day, a })); } catch (e) { /* */ } const b = host.bag(); if (b && G.day === host.today() && !(b.qz && b.qz.d === G.day && b.qz.paid)) { b.qz = { d: G.day, a: a.slice(), paid: 0 }; host.save(); } }
    const sum = a => a.reduce((x, y) => x + y, 0);
    // награда выдаётся один раз в день и только вошедшему; сыграл без входа — получит, когда войдёт в тот же день
    function claim() {
      const b = host.bag(); if (!b || !host.member()) return false;
      const s = state(); if (s.a.length < 3) return false;
      if (s.paid) return true;
      const pts = sum(s.a); b.qz = { d: s.d, a: s.a, paid: 1 };
      if (pts) host.earn(pts * COIN); if (pts === 9) b.ch.c++;
      host.save(); return true;
    }
    const reward = pts => (pts ? '+' + pts * COIN + ' ' + t(pts === 1 ? 'жетон' : pts < 5 ? 'жетона' : 'жетонов', pts === 1 ? 'token' : 'tokens') : t('без жетонов', 'no tokens')) + (pts === 9 ? t(' и обычный ящик', ' and a common crate') : '');

    // ---- окно ----
    const head = (r, col) => '<div class="qzh" style="--qc:' + col + '"><div class="qzt"><b>' + t('Пиксельная война', 'Pixel War') + '</b><span>' + r + '</span><button type="button" class="qzx" data-qz="close" aria-label="' + t('Закрыть', 'Close') + '">×</button></div><h2>' + t('Угадай страну', 'Guess the country') + '</h2></div>';
    function open(mode, byUrl) {
      stop(); if (el) el.remove();
      G = { mode, byUrl: !!byUrl, day: host.today(), a: [], q: null, n: 0, raf: 0, tm: 0 };
      G.q = mode === 'daily' ? daily(G.day) : practice();
      if (mode === 'daily') G.a = state().a.slice();
      el = document.createElement('div'); el.id = 'quiz'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('Угадай страну', 'Guess the country'));
      document.body.appendChild(el);
      if (G.a.length >= 3) finish(); else if (G.a.length) round(G.a.length); else intro();
    }
    function intro() {
      el.innerHTML = '<div class="qzc">' + head(t('3 раунда', '3 rounds'), COLS3[0]) + '<div class="qzend"><p>' +
        t('Страна проступает по клеткам за 6 секунд. Угадай её раньше: 3 очка сразу, потом 2, потом 1.', 'A country appears tile by tile in 6 seconds. Name it early: 3 points at first sight, then 2, then 1.') + '</p>' +
        (G.mode === 'daily' ? '<p class="mute">' + t('За каждое очко 1 жетон. Одна попытка в день, страны у всех одинаковые.', '1 token per point. One try a day, same countries for everyone.') + '</p>' : '<p class="mute">' + t('Тренировка — без награды.', 'Practice — no reward.') + '</p>') +
        '<button type="button" class="btn gold" data-qz="go">' + t('Начать', 'Start') + '</button></div></div>';
      focus('[data-qz=go]');
    }
    const focus = s => setTimeout(() => { const b = el && el.querySelector(s); if (b) b.focus({ preventScroll: true }); }, 30);
    function stop() { if (G) { cancelAnimationFrame(G.raf); clearTimeout(G.tm); G.live = false; } }
    function round(n) {
      stop(); G.n = n; G.done = false; const q = G.q[n], { C } = host.world(), col = COLS3[n], s = shapes()[q.c];
      // раунд засчитан с момента показа: перезагрузка страницы не даёт второй попытки
      G.a[n] = 0; if (G.mode === 'daily') store(G.a);
      el.innerHTML = '<div class="qzc">' + head(t('Раунд ', 'Round ') + (n + 1) + ' / 3', col) +
        '<div class="qzm"><canvas width="720" height="720" role="img" aria-label="' + t('Контур страны', 'Country outline') + '"></canvas></div>' +
        '<div class="qzp" style="--qc:' + col + '"><div class="qzb"><i></i></div><b class="qzs" aria-live="polite">' + t('Приготовься…', 'Get ready…') + '</b></div>' +
        '<div class="qzo">' + q.o.map((c, i) => '<button type="button" class="btn" data-qz="a" data-c="' + c + '" disabled><small>' + LET[i] + '</small>' + esc(C[c].n) + '</button>').join('') + '</div>' +
        '<button type="button" class="btn gold qznext" data-qz="next" disabled style="visibility:hidden">' + (n < 2 ? t('Дальше', 'Next') : t('Результат', 'Result')) + '</button></div>';
      const g = el.querySelector('canvas').getContext('2d'), px = Math.max(1, Math.min(26, Math.floor(Math.min(700 / s.w, 700 / s.h)))), gap = px >= 5 ? 1 : 0;
      const ox = Math.round((720 - s.w * px) / 2), oy = Math.round((720 - s.h * px) / 2), cells = mix(s.p, G.mode === 'daily' ? seeded(G.day + 'x' + n) : Math.random);
      let k = 0; G.paint = (to, color, from) => { g.fillStyle = color; for (let i = from === undefined ? k : from; i < to; i++) g.fillRect(ox + cells[i][0] * px, oy + cells[i][1] * px, px - gap, px - gap); k = Math.max(k, to); };
      G.total = cells.length; const bar = el.querySelector('.qzb i'), lab = el.querySelector('.qzs');
      G.tm = setTimeout(() => {
        G.live = true; G.t0 = performance.now(); el.querySelectorAll('.qzo .btn').forEach(b => { b.disabled = false; });
        let shown = 0;
        const step = now => {
          if (!G || !G.live) return;
          const f = Math.max(0, Math.min(1, (now - G.t0) / MS)); G.paint(Math.min(G.total, Math.ceil(G.total * (0.03 + 0.97 * f * f * 0.75 + 0.97 * f * 0.25))), col);
          bar.style.width = (100 - f * 100) + '%'; const p = pts();
          if (p !== shown) { shown = p; lab.textContent = p === 1 ? t('1 очко', '1 point') : p + t(' очка', ' points'); }
          if (f >= 1) { answer(0); return; }
          G.raf = requestAnimationFrame(step);
        };
        G.raf = requestAnimationFrame(step);
      }, LEAD);
    }
    const pts = () => { const f = (performance.now() - G.t0) / MS; return f < 1 / 3 ? 3 : f < 2 / 3 ? 2 : 1; };
    function answer(c) {
      if (!G || !G.live) return; const q = G.q[G.n], { C } = host.world(), ok = c === q.c, p = ok ? pts() : 0; stop();
      G.a[G.n] = p; if (G.mode === 'daily') store(G.a);
      G.paint(G.total, ok ? '#1D7F52' : '#3A4449', 0);
      el.querySelectorAll('.qzo .btn').forEach(b => { const v = +b.dataset.c; b.disabled = true; if (v === q.c) b.classList.add('ok'); else if (v === c) b.classList.add('no'); });
      const bar = el.querySelector('.qzb i'); bar.style.width = '100%'; bar.style.background = ok ? '#1D7F52' : '#B8322A';
      el.querySelector('.qzs').innerHTML = host.flag(q.c, 20) + ' ' + esc(C[q.c].n) + ' · ' + (ok ? '+' + p : c ? t('мимо', 'missed') : t('время вышло', 'time’s up'));
      const nx = el.querySelector('.qznext'); nx.disabled = false; nx.style.visibility = ''; focus('.qznext');
    }
    function finish() {
      stop(); const s = sum(G.a), day = G.mode === 'daily', paid = day && claim(), guest = !host.member();
      if (day) host.track('src_quizdone');
      el.innerHTML = '<div class="qzc">' + head(day ? t('Итог дня', 'Today’s result') : t('Тренировка', 'Practice'), '#172531') + '<div class="qzend"><div class="qzn">' + s + '<small> / 9</small></div>' +
        '<div class="qzr">' + G.a.map((p, i) => '<span class="p' + p + '">' + (host.flag(G.q[i].c, 16) || esc(host.world().C[G.q[i].c].id)) + '<b>' + p + '</b></span>').join('') + '</div>' +
        (day ? '<p><b>' + (paid ? reward(s) : s ? t('Твоя награда: ', 'Your reward: ') + reward(s) : t('Завтра получится лучше', 'Better luck tomorrow')) + '</b></p>' +
          '<p class="mute">' + (!paid && s ? t('Войди в игру сегодня, чтобы забрать.', 'Sign in today to collect it.') + ' ' : '') + t('Новые страны в 00:00 по UTC.', 'New countries at 00:00 UTC.') + '</p>' : '') +
        '<button type="button" class="btn gold" data-qz="play">' + (G.byUrl || guest ? t('Теперь захвати их на карте', 'Now conquer them on the map') : t('К карте', 'Back to the map')) + '</button>' +
        (day ? '<button type="button" class="btn" data-qz="share">' + t('Поделиться счётом', 'Share your score') + '</button>' : '') +
        '<button type="button" class="btn" data-qz="practice">' + (day ? t('Ещё раз, без награды', 'Play again, no reward') : t('Ещё партию', 'Another round')) + '</button></div></div>';
      focus('[data-qz=play]');
    }
    function close(play) {
      stop(); const byUrl = G && G.byUrl; if (el) el.remove(); el = null; G = null; host.closed();
      // пришёл по ссылке из ролика: открываем игру с обычного начала — вход и выбор страны
      if (byUrl) { if (play) try { sessionStorage.removeItem('pixwar-watch'); } catch (e) { /* */ } location.replace(location.origin + location.pathname); }
    }

    // Всё, что уходит друзьям (картинка и текст), — всегда на английском
    // ---- картинка 9:16 со счётом: страны не показываем, чтобы не подсказывать друзьям ----
    async function png(a, day) {
      try { await Promise.all([document.fonts.load('400 40px Osifont'), document.fonts.load('700 40px "Golos Text"')]); } catch (e) { /* */ }
      const W = 1080, H = 1920, cv = document.createElement('canvas'), INK = '#1D2224', MUT = '#5C625F'; cv.width = W; cv.height = H; const g = cv.getContext('2d');
      const disp = s => '400 ' + s + 'px Osifont, "Golos Text", sans-serif', ui = (w, s) => w + ' ' + s + 'px "Golos Text", system-ui, sans-serif';
      g.fillStyle = '#E8E2CF'; g.fillRect(0, 0, W, H); g.fillStyle = '#FBF8EE'; g.fillRect(54, 70, W - 108, H - 140);
      g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(72, 88, W - 144, H - 176); g.lineWidth = 2; g.strokeRect(86, 102, W - 172, H - 204);
      g.textAlign = 'center'; g.fillStyle = INK; g.font = disp(48); g.fillText('PIXEL WAR', W / 2, 210); g.fillRect(150, 250, W - 300, 3);
      g.font = disp(84); g.fillText('GUESS THE COUNTRY', W / 2, 390, W - 220);
      g.font = ui(500, 36); g.fillStyle = MUT; g.fillText(day.split('-').reverse().join('.'), W / 2, 455);
      g.font = ui(800, 380); g.fillStyle = '#194F93'; g.fillText(String(sum(a)), W / 2, 850); g.font = ui(700, 64); g.fillStyle = INK; g.fillText('out of 9 points', W / 2, 950);
      a.forEach((p, i) => { const x = W / 2 - 330 + i * 230; g.fillStyle = p ? '#1D7F52' : '#C9CCC6'; g.fillRect(x, 1040, 200, 200); g.fillStyle = '#fff'; g.font = ui(800, 110); g.fillText(String(p), x + 100, 1180); });
      g.fillStyle = INK; g.font = disp(80); g.fillText('CAN YOU BEAT IT?', W / 2, 1400, W - 220);
      const ok = host.qr(g, link('quizcard'), W / 2 - 150, 1450, 300);
      g.font = ui(500, 34); g.fillStyle = MUT; g.fillText(location.host + location.pathname.replace(/index\.html$/, '').replace(/\/$/, ''), W / 2, ok ? 1795 : 1560);
      return cv;
    }
    const link = from => location.origin + location.pathname.replace(/index\.html$/, '') + '?quiz=1&from=' + from + (host.pid() ? '&by=' + encodeURIComponent(host.pid()) : '');
    let busy = false;
    async function share() {
      if (busy || !G) return; busy = true; const a = G.a.slice(), url = link('quizcard');
      try {
        const cv = await png(a, G.day), blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) throw Error('png'); host.track('share');
        const text = 'Guess the country in Pixel War: I scored ' + sum(a) + ' out of 9. Can you beat it? ' + url;
        try { const f = new File([blob], 'pixel-war-quiz.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
        const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = 'pixel-war-quiz.png'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
        let cp = false; try { await navigator.clipboard.writeText(url); cp = true; } catch (e) { /* */ }
        note(cp ? t('Картинка сохранена, ссылка скопирована', 'Image saved, link copied') : t('Картинка сохранена', 'Image saved'));
      } catch (e) { note(t('Не получилось собрать картинку', 'Couldn’t make the image')); } finally { busy = false; }
    }
    function note(s) { const b = el && el.querySelector('[data-qz=share]'); if (b) b.textContent = s; }

    document.addEventListener('click', e => {
      const b = e.target.closest('[data-qz]'); if (!b || b.disabled) return; const k = b.dataset.qz;
      if (k === 'open') { host.track('src_quiz'); open('daily'); } else if (!G) return;
      else if (k === 'close') close(false); else if (k === 'play') close(true); else if (k === 'go') round(0); else if (k === 'a') answer(+b.dataset.c);
      else if (k === 'next') { if (G.n < 2) round(G.n + 1); else finish(); } else if (k === 'practice') open('practice', G.byUrl); else if (k === 'share') share();
    });
    // пока окно открыто, горячие клавиши карты не работают
    window.addEventListener('keydown', e => {
      if (!el || document.getElementById('namebox')) return; e.stopPropagation();
      if (e.key === 'Escape') { close(false); return; }
      if (e.key === 'Tab') { const f = [...el.querySelectorAll('button:not([disabled]):not([hidden])')]; if (!f.length) return; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); return; }
      const i = LET.indexOf(e.key); if (i >= 0 && e.key.length === 1 && G && G.live) answer(G.q[G.n].o[i]);
    }, true);

    return {
      claim, open,
      fromUrl() { try { if (new URLSearchParams(location.search).get('quiz') !== '1') return; } catch (e) { return; } host.track('src_quiz'); open('daily', true); },
      card() {
        const s = state(), n = s.a.length;
        return '<div class="box qzcard"><h3>' + t('Разведка дня', 'Daily recon') + '</h3><p>' + (n >= 3 ? t('Сегодня: ', 'Today: ') + '<b>' + sum(s.a) + t(' из 9', ' out of 9') + '</b>' + (s.paid ? ' · ' + reward(sum(s.a)) : '')
          : t('Угадай три страны по проступающим клеткам. До 9 жетонов, за 9 из 9 — ещё и ящик.', 'Name three countries as their tiles appear. Up to 9 tokens, plus a crate for a perfect 9.')) + '</p>' +
          '<button type="button" class="btn' + (n >= 3 ? '' : ' gold') + '" data-qz="open">' + (n >= 3 ? t('Итог и тренировка', 'Result and practice') : n ? t('Продолжить', 'Continue') : t('Угадать страны', 'Guess the countries')) + '</button></div>';
      },
      _t: { png, daily, tiers, shapes, state, get G() { return G; } }
    };
  };
})();
