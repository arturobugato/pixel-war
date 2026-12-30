// Оформление профиля «Пиксельной войны»: аватарки, фоны и рамки карточки. Всё нарисовано кодом, картинок нет.
// Номера менять нельзя: они записаны в профилях игроков. Новое добавляется только в конец списков.
(function (root) {
  'use strict';
  const PAL = { K: '#1D2224', W: '#F6F7F3', G: '#A9B2B6', D: '#5F6B71', R: '#C8372D', r: '#8E211B', O: '#E8822E', o: '#A9501A', Y: '#F2B632', y: '#B47C12', E: '#58A65C', e: '#2F6B3D', B: '#3A73C4', b: '#1C3563', L: '#8FC6EA', P: '#8A4BB0', p: '#EBA0A8', S: '#EDBE95', s: '#C98F63', N: '#7A4A2A', n: '#B07B4A', T: '#EAD6AC' };
  // half: 8 знаков в строке, правая половина — зеркало; иначе 16 знаков
  const AV = [
    ['Солдат', 'Soldier', 5, '........|....eeee|..eeEEEE|.eeEEEEE|.eEEeEEE|.eEEEEEE|eeeeeeee|.KsSSSSS|..sSSSSS|..sSKKSS|..sSKWSS|..sSSSSs|...sSSSS|...sSrrr|....ssSS|..eeeess'],
    ['Танк', 'Tank', 3, '................|................|.....eeeee......|....eEEEEEe.....|....eEEEEEeeeeee|....eEYEEEeKKKKK|....eEEEEEe.....|...eeeeeeeee....|..eEEEEEEEEEe...|.eEEEEEEEEEEEe..|eEEEEEEEEEEEEEe.|KKKKKKKKKKKKKKK.|KGKDKGKDKGKDKGK.|.KDKGKDKGKDKGK..|..KKKKKKKKKKK...|................'],
    ['Кот', 'Cat', 0, '..K.....|.KOK....|.KOOK.KK|.KOpOKOO|.KOOOOoO|KOOOOOoO|KOOOOOOO|KOEEKOOO|KOEKKOOO|KOOOOOOp|KoOOOWWp|KOOOWWWK|KoOOWKKW|.KOOOWWW|..KKOOOO|....KKKK'],
    ['Медведь', 'Bear', 2, '........|.NN.....|NnnN.NNN|NnTNNNNN|.NNNNNNN|.NNNNNNN|NNNNNNNN|NNNKKNNN|NNNKWNNN|NNNNNNTT|NNNNNTTT|NNNNNTKK|.NNNNTTK|.NNNNTKT|..NNNNTT|....NNNN'],
    ['Звезда', 'Star', 5, '........|.......Y|.......Y|......YY|......YY|.....YYY|YYYYYYYY|.YYYYYYY|..YYYYYY|...YYYYY|...YYYYY|..yYYYYY|..yYYYYy|..yYYyy.|.yYyy...|.yy.....'],
    ['Щит', 'Shield', 7, '................|.KKKKKKKKKKKKKK.|.KRRRRRWWBBBBBK.|.KRRRRRWWBBBBBK.|.KRRRRRWWBBBBBK.|.KRRRRRWWBBBBBK.|.KWWWWWWWWWWWWK.|.KWWWWWWWWWWWWK.|.KBBBBBWWRRRRRK.|.KBBBBBWWRRRRRK.|.KBBBBBWWRRRRRK.|..KBBBBWWRRRRK..|..KBBBBWWRRRRK..|...KBBBWWRRRK...|....KKBWWRKK....|......KKKK......'],
    // ниже — платные
    ['Волк', 'Wolf', 0, 'D.......|DD......|DGD.....|DGGDDDDD|DGGGGGGG|.DGGGGGG|.DGDDGGG|.DGYYKGG|.DGGYKGG|DGGGGGGW|DGGGGGWW|.DWGGWWW|..DWWWWK|...DWWWK|....DWWW|.....DDD'],
    ['Лиса', 'Fox', 2, 'o.......|oo......|oKo.....|oKOooooo|oOOOOOOO|.oOOOOOO|.oOOOOOO|.oOKKOOO|.oOKWOOO|oOOOOOOO|oWWOOOOO|.oWWWOOO|..oWWWWO|...oWWWK|....oWWK|......oo'],
    ['Сова', 'Owl', 4, '........|.N....NN|.NN.NNNN|.NNNNNNN|.NTTTNNN|NTTTTTNN|NTYYYTTN|NTYKKTTO|NTYKKTNO|.NTTTNNO|.NnNNnNN|.NNnNNnN|.NnNNnNN|..NNnNNn|..NNNNNN|....OO..'],
    ['Лев', 'Lion', 2, '....oooo|..oooooo|.oooOOOO|.ooOOYYY|oooOYYYY|ooOYYYYY|ooOYKKYY|ooOYKWYY|ooOYYYYY|ooOYYYWW|ooOYYWWK|.ooOYWWK|.oooYWKW|..oooYWW|...ooooo|.....ooo'],
    ['Дракон', 'Dragon', 5, 'Y.......|YY.....E|.YY..EEE|.eYEEEEE|eEEEEEEE|eEEEEEEE|eEKKEEEE|eEYYKEEE|eEEYYEEE|.eEEEEEE|..eEEEEE|..eEKEEE|..eEEEEE|...KWKWK|...eEEEE|....eeee'],
    ['Череп', 'Skull', 5, '........|....WWWW|..WWWWWW|.WWWWWWW|.WWWWWWW|GWWWWWWW|GWKKKWWW|GWKKKWWW|GWKRKWWW|GWWKWWWK|.GWWWWKK|..GWWWWW|...GWWWW|...GKWKW|...GKWKW|....GGGG'],
    ['Робот', 'Robot', 1, '.......R|.......D|..DDDDDD|.DGGGGGG|.DGGGGGG|.DGKKKKK|DDGKLLKK|DDGKLLKK|DDGKKKKK|.DGGGGGG|.DGGGGGG|.DGKWKWK|.DGGGGGG|..DDDDDD|....DGGG|...DDDDD'],
    ['Ниндзя', 'Ninja', 7, '........|....KKKK|..KKKKKK|.KKKKKKK|.KKKKKKK|.RRRRRRR|.KKKKKKK|.KSSSSSS|.KSWKSSS|.KSSSSSS|.KKKKKKK|.KKDKKKK|.KKKDKKK|..KKKDKK|...KKKKK|..KKKKKK'],
    ['Викинг', 'Viking', 0, 'W.......|WW...DDD|.WWDDGGG|..WDGGGG|..DGGGGG|..DGGGDD|..DDDDDD|..SSSSDD|..SKWSDS|..SKKSSS|..OSSSSs|..OOSOOO|..OOOOrr|..oOOOOO|...oOOOO|....ooOO'],
    ['Рыцарь', 'Knight', 4, '.......R|......RR|......RR|...GGGGG|..GGGGGG|.DGGGGGG|.DGGGGGW|.DKKKKKW|.DKKKKKW|.DGGGGGW|.DGKGKGG|.DGKGKGG|.DGGGGGG|..DGGGGG|...DGGGG|..DDDDDD'],
    ['Король', 'King', 4, 'Y...Y..Y|YY.YYY.Y|YYYYYYYY|YRYYBYYR|yyyyyyyy|..nSSSSS|.nSSSSSS|.nSKKSSS|.nSKWSSS|.nSSSSSs|.nnSSnnn|.nnnnrrr|.nnnnnnn|..nnnnnn|...nnnnn|.RRRRnnn'],
    ['Пират', 'Pirate', 6, '................|....KKKKKKKK....|..KKKKKKKKKKKK..|.KKKKKWWWWKKKKK.|KKKKKKWKKWKKKKKK|KKKKKKKWWKKKKKKK|..RRRRRRRRRRRR..|..SSKKKKSSSSSS..|..SKKKKKSSWKSS..|..SSKKKSSSKKSS..|..SSSSSssSSSSS..|..NSSNNNNNNSSN..|..NNNNNrrNNNNN..|...NNNNNNNNNN...|....NNNNNNNN....|......NNNN......'],
    ['Космонавт', 'Astronaut', 5, '........|....WWWW|..WWWWWW|.WWWWWWW|.WWbbbbb|GWbbBBBB|GWbBBBBB|GWbBLLBB|GWbBBBBB|GWbbBBBB|.WWbbbbb|.GWWWWWW|..GWWWWW|...GGGGG|..WWWWRR|.WWWWWRR'],
    ['Самурай', 'Samurai', 7, 'Y.....RR|YY..RRRR|.YYRRRRR|..YRRRRY|.RRRRRYY|RRRRRRRR|rrrrrrrr|r.SSSSSS|r.SKWSSS|rrSKKSSS|.rrSSSSs|.rKKKKKK|..KRRRKK|..KRWRWR|...KRRRR|....KKKK'],
    ['Пингвин', 'Penguin', 6, '........|....KKKK|..KKKKKK|.KKKKKKK|.KKWWWKK|.KWWWWWK|.KWKKWWW|.KWKWWWO|.KWWWWOO|.KWWWWWO|KKWWWWWW|KKWWWWWW|KKWWWWWW|.KKWWWWW|..KKWWWW|..OOOKKK'],
    ['Панда', 'Panda', 2, '........|.KKK....|KKKKWWWW|KKKWWWWW|.KWWWWWW|.WWWWWWW|GWWKKWWW|GWKKKWWW|GWKWKWWW|GWKKWWWW|GWWWWWWK|.GWWWWWK|.GWWWWKW|..GWWWWW|...GWWWW|.....GGG'],
    ['Лягушка', 'Frog', 4, '........|..EEE...|.EWWWE..|.EWKKEEE|.EWKKEEE|EEEWWEEE|EEEEEEEE|EEEEEEEE|EEEEEEKE|eEEEEEEE|eKEEEEEE|eEKKKKKK|.eEKRRRR|.eEEKKKK|..eEEEEE|....eeee'],
    ['Пришелец', 'Alien', 5, '........|....EEEE|..EEEEEE|.EEEEEEE|.EEEEEEE|EEEEEEEE|EKKKEEEE|EKKKKEEE|EKWKKKEE|.EKKKKEE|.eEKKKEE|..eEEEEE|..eEEEKE|...eEEEE|....eEKK|.....eee'],
    ['Ракета', 'Rocket', 5, '.......R|......RR|.....RRR|.....WWW|....WWWW|....WWBB|....WBLL|....WBLL|....WWBB|....WWWW|..RRWWWW|.RRRWWWW|.RRRGGGG|.RR..YYY|.....OYY|......OO'],
    ['Корабль', 'Ship', 6, '................|.......K........|.......KRRR.....|.......KRR......|......GGG.......|......GKG..D....|....GGGGGGDDDDD.|....GKGKGGDD....|..GGGGGGGGGGGG..|DDDDDDDDDDDDDDDD|.DDDDDDDDDDDDDD.|.rrrrrrrrrrrrrr.|..rrrrrrrrrrrr..|BWBBWBBWBBWBBWBB|BBBBBBBBBBBBBBBB|bBBbBBbBBbBBbBBb'],
    ['Самолёт', 'Plane', 0, '.......G|......GG|......GG|......GL|......GL|.....GGG|..GGGGGG|GGGGGGGG|GRGGGGGG|DDDDDGGG|......GG|......GG|......GG|....GGGG|...GGDGG|.......D'],
    ['Демон', 'Demon', 5, 'R.......|RR......|.RR.rrrr|.rRrRRRR|.rRRRRRR|rRRRRRRR|rRKRRRRR|rRKKRRRR|rRYYKRRR|rRRYYRRR|.rRRRRRR|.rRRRRRr|.rRKKKKK|..rRWKWK|...rRRRR|....rrrr']
  ];
  const FREE = 6;
  const COL = ['#3A73C4', '#D9A441', '#4C8A57', '#C9A777', '#8A4BB0', '#2B3338', '#9CCBE8', '#D8553F'];
  const cache = new Map();
  function img(px, w, h, key) {
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); px(g); const u = c.toDataURL(); cache.set(key, u); return u;
  }
  const okA = k => Number.isInteger(k) && k >= 0 && k < AV.length;
  function avatarUrl(k, col) {
    if (!okA(k)) k = 0; const a = AV[k], c = Number.isInteger(col) && col >= 0 && col < COL.length ? col : a[2];
    return img(g => {
      g.fillStyle = COL[c]; g.fillRect(0, 0, 18, 18);
      a[3].split('|').forEach((row, y) => { const s = row.length === 8 ? row + [...row].reverse().join('') : row; [...s].forEach((q, x) => { if (PAL[q]) { g.fillStyle = PAL[q]; g.fillRect(x + 1, y + 1, 1, 1); } }); });
    }, 18, 18, 'a' + k + '.' + c);
  }
  // ---------- фоны карточки: пиксельные полосы 160×34 ----------
  const rnd = n => { let a = n | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const BW = 160, BH = 34, R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const sky = (g, cols) => cols.forEach((c, k) => R(g, c, 0, Math.floor(BH * k / cols.length), BW, Math.ceil(BH / cols.length) + 1));
  const ridge = (g, c, base, amp, seed, cap) => { const r = rnd(seed); let y = base, d = 0; for (let x = 0; x < BW; x++) { if (x % 5 === 0) d = (r() - .5) * 2.4 + (base - y) * .12; y = Math.max(base - amp, Math.min(base + amp, y + d)); const Y = Math.round(y); R(g, c, x, Y, 1, BH - Y); if (cap) R(g, cap, x, Y, 1, 2 + (x * 7 % 3)); } };
  const BG = [
    ['Штабная карта', 'Staff map', g => { R(g, '#EDE6D2', 0, 0, BW, BH); for (let x = 0; x < BW; x += 10) R(g, '#DDD3B8', x, 0, 1, BH); for (let y = 4; y < BH; y += 10) R(g, '#DDD3B8', 0, y, BW, 1); for (const [cx, cy, m] of [[34, 18, 4], [112, 14, 5]]) for (let q = 1; q <= m; q++) for (let a = 0; a < 6.28; a += .05) R(g, q === 1 ? '#A87B4A' : '#C9AE82', Math.round(cx + Math.cos(a) * q * 6.2 * (1 + .12 * Math.sin(a * 3))), Math.round(cy + Math.sin(a) * q * 3.4), 1, 1); }],
    ['Камуфляж', 'Camouflage', g => { const r = rnd(7), c = ['#6E7F4B', '#4C5C33', '#8D8A5B', '#33402A']; R(g, c[0], 0, 0, BW, BH); for (let k = 0; k < 74; k++) { let x = r() * BW, y = r() * BH; const q = c[1 + (k % 3)]; for (let n = 0; n < 9; n++) { R(g, q, Math.round(x / 2) * 2, Math.round(y / 2) * 2, 4 + (n % 3) * 2, 2 + (n % 2) * 2); x += (r() - .4) * 7; y += (r() - .5) * 5; } } }],
    ['Ночной фронт', 'Night front', g => { sky(g, ['#0E1A33', '#132242', '#1A2D55', '#223A69']); const r = rnd(3); for (let k = 0; k < 46; k++) R(g, r() > .8 ? '#FFFFFF' : '#8FA7D6', Math.floor(r() * BW), Math.floor(r() * 20), 1, 1); for (const [x0, k] of [[30, .9], [88, -.55], [132, .35]]) for (let y = 27; y >= 0; y--) { const x = x0 + (27 - y) * k, w = 1 + (27 - y) * .32; g.globalAlpha = .26; R(g, '#FFF3B8', Math.round(x - w / 2), y, Math.max(1, Math.round(w)), 1); g.globalAlpha = 1; } ridge(g, '#0A1122', 28, 3, 5); }],
    ['Море', 'Sea', g => { sky(g, ['#BFE3F4', '#A7D6EE', '#8FC6EA', '#4F92CC', '#3A73C4', '#2B5CA3']); const r = rnd(9); for (let y = 18; y < BH; y += 3) for (let x = (y * 5) % 9; x < BW; x += 11 + Math.floor(r() * 6)) R(g, y < 22 ? '#CDE9F7' : '#7FB4E2', x, y, 5, 1); for (const [x, s] of [[118, 1], [52, .6]]) { const w = Math.round(20 * s); R(g, '#33414A', x, 14, w, 3); R(g, '#5F6B71', x + 2, 12, w - 6, 2); R(g, '#8E9AA0', x + 5, 9, 5, 3); R(g, '#C8372D', x + 7, 5, 4, 2); R(g, '#33414A', x + 6, 5, 1, 4); } }],
    ['Закат', 'Sunset', g => { sky(g, ['#3B2352', '#6B2F63', '#A93F5F', '#DB6A4B', '#F0A04A', '#F8CE6A']); for (let y = -13; y <= 13; y++) { const w = Math.round(Math.sqrt(169 - y * y)); if (y > 2 && (y % 4 === 0)) continue; R(g, y < 0 ? '#FFE79A' : '#FFD069', 108 - w, 22 + y, w * 2, 1); } ridge(g, '#2A1838', 28, 3, 12); }],
    ['Горы', 'Mountains', g => { sky(g, ['#A9D3EC', '#BEDFF1', '#D3EAF5', '#E6F3F8']); ridge(g, '#8FA6B5', 13, 9, 21, '#FFFFFF'); ridge(g, '#5F7B8C', 20, 6, 33, '#EAF2F5'); ridge(g, '#3E5F4B', 28, 3, 44); }],
    ['Город', 'City', g => { sky(g, ['#1B1F3B', '#2C2F57', '#4A3F6E', '#7A4F77']); const r = rnd(15); for (const [c, base, lit] of [['#2A2C4C', 12, 0], ['#14162B', 20, 1]]) for (let x = 0; x < BW;) { const w = 7 + Math.floor(r() * 9), h = 7 + Math.floor(r() * (lit ? 13 : 20)); R(g, c, x, BH - h - (lit ? 2 : 4), w, h + 5); if (lit) for (let yy = BH - h; yy < BH - 2; yy += 3) for (let xx = x + 1; xx < x + w - 1; xx += 2) if (r() > .45) R(g, r() > .25 ? '#F2C94C' : '#8FC6EA', xx, yy, 1, 1); x += w + (lit ? 1 : 0); } }],
    ['Космос', 'Space', g => { sky(g, ['#0A0B1E', '#100F2B', '#17133A', '#1E1747']); const r = rnd(28); for (let k = 0; k < 90; k++) R(g, ['#FFFFFF', '#8FC6EA', '#F2B632', '#B9A4F0'][k % 4], Math.floor(r() * BW), Math.floor(r() * BH), 1, 1); for (let y = -10; y <= 10; y++) { const w = Math.round(Math.sqrt(100 - y * y)); R(g, ['#D8553F', '#E8822E', '#C8472F'][Math.abs(y) % 3], 122 - w, 16 + y, w * 2, 1); } for (let x = -18; x <= 18; x++) R(g, '#F0D9A0', 122 + x, Math.round(16 + x * .28), 1, 1); for (let y = -4; y <= 4; y++) { const w = Math.round(Math.sqrt(16 - y * y)); R(g, '#8FC6EA', 44 - w, 11 + y, w * 2, 1); } }],
    ['Золотой запас', 'Gold reserve', g => { sky(g, ['#6E4708', '#8A5C0C', '#A8730F', '#C08915']); for (let y = 0; y < BH; y += 6) for (let x = (y / 6 % 2) * -8; x < BW; x += 16) { R(g, '#F2B632', x, y, 15, 5); R(g, '#FFE08A', x, y, 15, 1); R(g, '#FFE08A', x, y, 1, 5); R(g, '#B47C12', x, y + 4, 15, 1); } const r = rnd(4); for (let k = 0; k < 16; k++) { const x = Math.floor(r() * BW), y = Math.floor(r() * BH); R(g, '#FFFFFF', x, y - 1, 1, 3); R(g, '#FFFFFF', x - 1, y, 3, 1); } }]
  ];
  // с девятого номера — достопримечательности из sights.js: [название, name, рисунок, страна]
  const SIGHT = BG.length, SG = root.PWSights; if (SG) for (const q of SG.S) BG.push([q[1], q[2], q[3], q[0]]);
  const hasBg = k => cache.has('b' + k);
  const bgUrl = k => { if (!(Number.isInteger(k) && BG[k])) k = 0; return k < SIGHT ? img(BG[k][2], BW, BH, 'b' + k) : img(BG[k][2], SG.W, SG.H, 'b' + k); };
  // флаги-аватарки: номер аватарки = 100 + место в этом списке (порядок не менять, новое — в конец)
  const FLAG = 'RUS UKR POL DEU FRA ITA BLR GBR ESP PRT NLD BEL AUT IRL HUN ROU BGR CHE SWE DNK FIN NOR EST LVA LTU CZE SVK MDA SRB HRV GRC GEO ARM AZE KAZ UZB KGZ TJK TKM MNG TUR ISR IRN SAU ARE EGY ZAF CHN JPN KOR PRK IND PAK VNM IDN THA USA CAN MEX BRA ARG CHL COL CUB AUS NZL URY MYS BOL PER CYP PSE LBN ETH SSD SOM KEN MWI TZA SYR SOL SUR GUY MAR ESH CRI NIC COG COD BTN NAM OMN KHM LUX MKD ALB MNE UNK LAO LBY TUN ZMB SLE GIN LBR CAF SDN DJI ERI IRQ CIV MLI SEN NGA BEN AGO SVN QAT BWA ZWE HTI DOM TCD KWT SLV GTM TLS BRN DZA MOZ SWZ BDI RWA MMR BGD AFG BIH UGA HND ECU PRY JOR NPL LSO CMR GAB NER BFA TGO GHA GNB BLZ PAN VEN PNG YEM MRT GNQ GMB CYN MDG PHL LKA TWN ISL TTO JAM BHS SLB FJI VUT'.split(' ');
  // рамки: сами стили в index.html, .pc[data-fr="N"]
  const FR = [['Простая', 'Plain'], ['Сталь', 'Steel'], ['Алая', 'Scarlet'], ['Лесная', 'Forest'], ['Неон', 'Neon'], ['Золотая', 'Golden'], ['Корона', 'Crown'], ['Discord', 'Discord'], ['Кубок Европы', 'Europe Cup']];
  // фон 8 и рамка 6 — только у звания «Основатель»
  const api = { AV, FREE, COL, img, avatarUrl, okA, BG, bgUrl, hasBg, SIGHT, FLAG, FL0: 100, FR, FOUND_BG: 8, FOUND_FR: 6, DC_FR: 7, EU_FR: 8 };
  root.PWLook = api;
})(window);
