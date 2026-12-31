/* Правила дуэли: одни и те же для страницы игры и для сервера, который считает итог.
   Круглая карта на 150 клеток. Ходы обоих игроков складываются по времени и проигрываются с начала, поэтому у всех выходит одно и то же.
   Ход: [мс от начала, клетка]. Пустая клетка берётся одним касанием, чужая двумя, замкнутое кольцо забирает всё внутри.
   У кого меньше WEAK клеток, тот берёт и чужие одним касанием: без этого почти каждый бой кончался разгромом (проверка bal.mjs). */
(function (g) {
  'use strict';
  const D = 14, LEN = 60000, GAP = 80, POCKET = 30, WEAK = 60, MAX = 1100;
  // круг из 150 клеток, одинаковый для обоих: поворот на 180° переводит карту саму в себя
  const id = new Map(), X = [], Y = [];
  { const L = []; for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) L.push([(x - 6.5) ** 2 + (y - 6.5) ** 2, y, x]);
    L.sort((a, b) => a[0] - b[0] || Math.abs(b[1] - 6.5) - Math.abs(a[1] - 6.5)); const R = L[149][0], K = L.filter(q => q[0] < R - 1e-9), E = L.filter(q => Math.abs(q[0] - R) < 1e-9);
    // на последнем кольце берём пары «клетка и её отражение», пока не наберётся ровно 150
    const has = new Set(K.map(q => q[1] * D + q[2])); for (const q of E) { if (has.size >= 150) break; const k = q[1] * D + q[2], m = (D - 1 - q[1]) * D + D - 1 - q[2]; if (!has.has(k)) { has.add(k); has.add(m); } }
    [...has].sort((a, b) => a - b).forEach((k, i) => { id.set(k, i); X.push(k % D); Y.push((k / D) | 0); }); }
  const N = X.length, at = (x, y) => { const i = x < 0 || y < 0 || x >= D || y >= D ? undefined : id.get(y * D + x); return i === undefined ? -1 : i; };
  const NB = X.map((x, i) => [at(x, Y[i] - 1), at(x - 1, Y[i]), at(x + 1, Y[i]), at(x, Y[i] + 1)].filter(j => j >= 0));
  const flip = i => N - 1 - i;                       // та же клетка с другой стороны стола
  const BASE = [0, at(6, 12), 0]; BASE[2] = flip(BASE[1]); // база стороны 1 внизу, стороны 2 вверху
  function fresh() {
    const own = new Uint8Array(N), dmg = new Uint8Array(N);
    for (const s of [1, 2]) { own[BASE[s]] = s; for (const j of NB[BASE[s]]) own[j] = s; }
    return { own, dmg, last: [0, -GAP, -GAP] };
  }
  // кольцо: всё, что с одной стороны закрыто клетками s и краем карты, до 30 клеток и без вражеской базы
  function ring(S, s, i) {
    const out = [], seen = new Set();
    for (const n of NB[i]) {
      if (S.own[n] === s || seen.has(n)) continue; const vis = [n], v = new Set(vis); let ok = true;
      for (let k = 0; k < vis.length && ok; k++) { if (vis[k] === BASE[3 - s]) { ok = false; break; } for (const m of NB[vis[k]]) if (S.own[m] !== s && !v.has(m)) { v.add(m); vis.push(m); if (vis.length > POCKET) { ok = false; break; } } }
      for (const q of vis) seen.add(q); if (ok) for (const q of vis) out.push(q);
    }
    for (const q of out) { S.own[q] = s; S.dmg[q] = 0; } return out;
  }
  const can = (S, s, i) => i >= 0 && i < N && S.own[i] !== s && i !== BASE[3 - s] && NB[i].some(j => S.own[j] === s);
  const weak = (S, s) => { let n = 0; for (const v of S.own) if (v === s) n++; return n < WEAK; };
  // один ход: null — не засчитан, иначе {k: 'hit'|'cap'|'fix', i, r: клетки кольца}
  function step(S, s, t, i) {
    if (!(t >= 0 && t < LEN) || t - S.last[s] < GAP) return null;
    if (S.own[i] === s) { if (!S.dmg[i]) return null; S.dmg[i] = 0; S.last[s] = t; return { k: 'fix', i, r: [] }; }
    if (!can(S, s, i)) return null; S.last[s] = t;
    if (S.own[i] && !S.dmg[i] && !weak(S, s)) { S.dmg[i] = 1; return { k: 'hit', i, r: [] }; }
    S.own[i] = s; S.dmg[i] = 0; return { k: 'cap', i, r: ring(S, s, i) };
  }
  const count = S => { const c = [0, 0, 0]; for (const v of S.own) c[v]++; return c; };
  // оба журнала вместе; при равном времени первой идёт сторона 1. on(событие, сторона, время) — для вспышек на экране
  function play(a, b, till = LEN, on) {
    const S = fresh(); let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      const one = j >= b.length || (i < a.length && a[i][0] <= b[j][0]), m = one ? a[i++] : b[j++]; if (m[0] > till) continue;
      const r = step(S, one ? 1 : 2, m[0], m[1]); if (r && on) on(r, one ? 1 : 2, m[0]);
    }
    return S;
  }
  // журнал строкой: на ход шесть знаков, клетка (2) и время (4)
  const pack = L => L.map(m => m[1].toString(36).padStart(2, '0') + Math.round(m[0]).toString(36).padStart(4, '0')).join('');
  function unpack(s) {
    const L = []; if (typeof s !== 'string') return L; let was = -1;
    for (let k = 0; k + 6 <= s.length && L.length < MAX; k += 6) { const i = parseInt(s.slice(k, k + 2), 36), t = parseInt(s.slice(k + 2, k + 6), 36); if (i >= 0 && i < N && t >= was && t < LEN) { L.push([t, i]); was = t; } }
    return L;
  }
  g.PWDuelCore = Object.freeze({ D, N, LEN, GAP, POCKET, WEAK, MAX, X, Y, NB, BASE, at, flip, fresh, step, can, weak, count, play, pack, unpack });
})(typeof globalThis !== 'undefined' ? globalThis : window);
