'use strict';
// Небольшой клиент Firestore через REST для Cloudflare Worker: только то, что нужно магазину
// (документы, транзакции). Вход — ключ сервисного аккаунта Firebase; такие запросы идут мимо правил базы.
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uStr = s => b64u(enc.encode(s));

// ---- значения Firestore ⇄ обычные объекты ----
function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw Error('number');
    return Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) {
    if (v.some(Array.isArray)) throw Error('nested-array');
    return { arrayValue: v.length ? { values: v.map(toValue) } : {} };
  }
  if (typeof v === 'object') return { mapValue: { fields: toFields(v) } };
  throw Error('type');
}
function toFields(o) { const f = {}; for (const k of Object.keys(o)) if (o[k] !== undefined) f[k] = toValue(o[k]); return f; }
function fromValue(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields || {});
  return null;
}
function fromFields(f) { const o = {}; for (const k of Object.keys(f || {})) o[k] = fromValue(f[k]); return o; }

function createFirestore(saJson, opt = {}) {
  const sa = typeof saJson === 'string' ? JSON.parse(saJson) : saJson;
  const project = opt.project || sa.project_id;
  const fetcher = opt.fetch || ((...a) => fetch(...a));
  const root = 'projects/' + project + '/databases/(default)/documents';
  const base = 'https://firestore.googleapis.com/v1/' + root;
  let token = null, tokenExp = 0, key = null;

  async function accessToken() {
    if (opt.token) return opt.token;
    if (token && Date.now() < tokenExp - 60000) return token;
    if (!key) {
      const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
      const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
      key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    }
    const now = Math.floor(Date.now() / 1000);
    const head = b64uStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const body = b64uStr(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
    const sig = b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + body)));
    const r = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + body + '.' + sig }) });
    if (!r.ok) throw Error('db-auth');
    const j = await r.json(); token = j.access_token; tokenExp = Date.now() + (j.expires_in || 3600) * 1000;
    return token;
  }
  async function call(method, url, body) {
    const r = await fetcher(url, { method, headers: { authorization: 'Bearer ' + await accessToken(), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404 && method === 'GET') return null;
    if (!r.ok) { const e = Error(r.status === 409 ? 'aborted' : 'db-' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  const snap = (path, doc) => ({ id: path.split('/').pop(), exists: !!doc, data: () => (doc ? fromFields(doc.fields) : undefined) });
  async function getDoc(path, txn) {
    const doc = await call('GET', base + '/' + path + (txn ? '?transaction=' + encodeURIComponent(txn) : ''));
    return snap(path, doc);
  }
  const ref = path => ({ path, get: () => getDoc(path), set: v => commit([setW(path, v)]) });
  const setW = (path, v) => ({ update: { name: root + '/' + path, fields: toFields(v) } });
  async function commit(writes, txn) { return call('POST', base + ':commit', txn ? { writes, transaction: txn } : { writes }); }

  async function runTransaction(fn) {
    for (let attempt = 0; ; attempt++) {
      const { transaction } = await call('POST', base + ':beginTransaction', { options: { readWrite: {} } });
      const writes = [];
      const tx = {
        get: r => getDoc(r.path, transaction),
        set: (r, v) => { writes.push(setW(r.path, v)); },
        update: (r, v) => { writes.push({ ...setW(r.path, v), updateMask: { fieldPaths: Object.keys(v).map(k => /^[A-Za-z_][A-Za-z_0-9]*$/.test(k) ? k : '`' + k.replace(/[`\\]/g, m => '\\' + m) + '`') }, currentDocument: { exists: true } }); },
        delete: r => { writes.push({ delete: root + '/' + r.path }); },
        create: (r, v) => { writes.push({ ...setW(r.path, v), currentDocument: { exists: false } }); },
      };
      let result;
      try { result = await fn(tx); }
      catch (e) { try { await call('POST', base + ':rollback', { transaction }); } catch (x) { /* */ } throw e; }
      try { await commit(writes, transaction); return result; }
      catch (e) { if (e.message === 'aborted' && attempt < 4) continue; throw e; }
    }
  }
  async function list(name) {
    const out = []; let t = '';
    do {
      const j = await call('GET', base + '/' + name + '?pageSize=300' + (t ? '&pageToken=' + encodeURIComponent(t) : '')); if (!j) break;
      for (const d of j.documents || []) out.push({ id: d.name.split('/').pop(), data: fromFields(d.fields) }); t = j.nextPageToken || '';
    } while (t);
    return out;
  }
  return { list, doc: ref, collection: name => ({ doc: id => ref(name + '/' + id) }), runTransaction, _fields: { toFields, fromFields } };
}
module.exports = { createFirestore, toFields, fromFields };
