// Общие правила ника: один и тот же код в браузере (fb-src.js) и на сервере (server/nick-worker.js).
export const BAD = ['хуй', 'хуе', 'хуи', 'хуё', 'хуя', 'пизд', 'ебат', 'ебан', 'ебал', 'ебуч', 'еблан', 'ёб', 'заеб', 'уеб', 'выеб', 'бля', 'сука', 'суки', 'мудак', 'мудил', 'пидор', 'пидар', 'педик', 'гандон', 'шлюх', 'залуп', 'манда', 'дроч', 'чмо', 'даун', 'хохол', 'хохл', 'кацап', 'жид', 'чурк', 'хач', 'нигер', 'негр', 'гитлер', 'нацист', 'зигхайль', 'админ', 'модер', 'владелец', 'администр',
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'nigg', 'fag', 'whore', 'slut', 'hitler', 'nazi', 'rape', 'admin', 'moder', 'owner'];
const LOOK = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в', '3': 'з', '0': 'о', '6': 'б', u: 'и', i: 'и', '1': 'и' };
export function badName(n) {
  const raw = n.toLowerCase().replace(/ё/g, 'е');
  const flat = raw.replace(/[^a-zа-я0-9]/g, '');
  const cyr = flat.split('').map(ch => LOOK[ch] || ch).join('');
  return BAD.some(w => { const b = w.replace(/ё/g, 'е'); return flat.includes(b) || cyr.includes(b); });
}
export const cleanName = n => String(n || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
// код причины отказа или ''
export function nameFault(n) {
  if (n.length < 2 || n.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return 'short';
  if (n.length > 20) return 'long';
  if (!/^[\p{L}\p{N} _.\-]+$/u.test(n)) return 'chars';
  if (badName(n) || /^(игрок|player)[ _.\-]*\d+$/i.test(n)) return 'bad';
  return '';
}
// Отпечаток ника: без регистра, пробелов и знаков; одинаковые на вид латинские и русские буквы считаются одной.
const SAME = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в', 'ё': 'е' };
export const nickKey = n => cleanName(n).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').replace(/[aeopcxykmthbё]/g, ch => SAME[ch]);
