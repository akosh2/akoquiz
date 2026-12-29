// Синхронизация с Supabase. Главная копия всегда на устройстве: приложение работает без интернета,
// изменения копятся в очереди (outbox) и уходят, когда появится связь.
import { SUPABASE as C } from './config.js';
const K = 'akoquiz-auth';
const read = () => { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } };
let ses = read();
const keep = s => { ses = s; try { s ? localStorage.setItem(K, JSON.stringify(s)) : localStorage.removeItem(K); } catch { /* сессия до закрытия вкладки */ } };
export const user = () => ses && { id: ses.uid, email: ses.email };
const fromApi = j => ({ at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, uid: j.user.id, email: j.user.email });

async function auth(path, body, token) {
  let r; try { r = await fetch(C.url + '/auth/v1/' + path, { method: path === 'user' ? 'PUT' : 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); } catch { throw { code: 'net' }; }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw { code: j.error_code || j.code || 'http', status: r.status }; return j;
}
const here = () => encodeURIComponent(location.origin + location.pathname);
export async function signIn(email, password) { keep(fromApi(await auth('token?grant_type=password', { email, password }))); }
// true — вошли сразу, false — нужно подтвердить почту
export async function signUp(email, password) { const j = await auth('signup?redirect_to=' + here(), { email, password }); if (j.access_token) { keep(fromApi(j)); return true; } return false; }
export const recover = email => auth('recover?redirect_to=' + here(), { email });
export const setPassword = async password => auth('user', { password }, await token());
export async function removeAccount() { await api('/rest/v1/rpc/delete_my_account', { method: 'POST', headers: json, body: '{}' }); keep(null); }
export async function signOut() { const t = ses?.at; keep(null); if (t) await auth('logout?scope=local', {}, t).catch(() => {}); }

// ссылка из письма приводит обратно с токеном в адресе: забираем его и сразу убираем из адресной строки
export async function fromLink() {
  const p = new URLSearchParams(location.hash.slice(1)); if (!p.get('access_token') && !p.get('error_code')) return null;
  history.replaceState(null, '', location.pathname); if (p.get('error_code')) return 'expired';
  const at = p.get('access_token'); const r = await fetch(C.url + '/auth/v1/user', { headers: { apikey: C.key, Authorization: 'Bearer ' + at } }).catch(() => null); if (!r?.ok) return 'expired';
  keep(fromApi({ access_token: at, refresh_token: p.get('refresh_token'), expires_in: +p.get('expires_in'), user: await r.json() })); return p.get('type') || 'signin';
}
const json = { 'Content-Type': 'application/json' };
let ref = null;
async function token() {
  if (!ses) throw { code: 'signed_out' }; if (ses.exp - Date.now() > 60000) return ses.at;
  const go = async () => {
    const s = read(); if (s && s.uid === ses?.uid && s.exp - Date.now() > 60000) { ses = s; return s.at; }     // обновила другая вкладка
    try { keep(fromApi(await auth('token?grant_type=refresh_token', { refresh_token: ses.rt }))); } catch (e) { if (e.code !== 'net' && e.status >= 400 && e.status < 500 && e.status !== 429) { keep(null); throw { code: 'signed_out' }; } throw e; }
    return ses.at;
  };
  ref ||= (navigator.locks ? navigator.locks.request('akoquiz-refresh', go) : go()).finally(() => { ref = null; }); return ref;
}
async function api(path, o = {}) {
  const t = await token(); let r; try { r = await fetch(C.url + path, { ...o, headers: { apikey: C.key, Authorization: 'Bearer ' + t, ...o.headers } }); } catch { throw { code: 'net' }; }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw { code: r.status === 413 ? 'too_large' : r.status >= 500 || r.status === 429 ? 'net' : 'rejected', status: r.status, detail: j }; } return r;
}
const merge = (t, s) => { for (const k in s) { const v = s[k]; if (v && typeof v === 'object' && !Array.isArray(v) && t[k] && typeof t[k] === 'object' && !Array.isArray(t[k])) merge(t[k], v); else t[k] = v; } return t; };

export class SyncAdapter {
  kind = 'sync'; busy = null; status = 'ok'; onstatus = () => {};
  constructor(local) { this.l = local; }
  static async open(local) {
    const s = new SyncAdapter(local), owner = await local.meta('owner');
    if (ses && owner && owner !== ses.uid) await local.wipe();                         // на устройстве чужие данные
    if (ses && owner !== ses.uid) {
      // первый вход: всё, что накопилось без аккаунта, уедет в облако и сольётся с тем, что там уже есть
      const d = await local.loadAll(); for (const k in d) await s.queue(k, { op: 'merge', data: d[k] });
      await local.meta('owner', ses.uid);
    }
    addEventListener('online', () => s.kick()); s.timer = setInterval(() => !document.hidden && s.kick(), 60000); return s;
  }
  close() { clearInterval(this.timer); clearTimeout(this.t); this.closed = true; }
  setStatus(x) { if (x !== this.status) { this.status = x; this.onstatus(x); } }
  kick(ms = 1500) { if (this.closed) return; clearTimeout(this.t); this.t = setTimeout(() => this.push().catch(() => {}), ms); }
  async queue(k, x) {
    await this.l.tx('outbox', 'readwrite', s => { const r = s.get(k); r.onsuccess = () => { const p = r.result; if (x.op === 'merge' && p && p.op !== 'del') x = { op: p.op, data: merge(p.data, structuredClone(x.data)) }; else if (x.op === 'merge' && p) x = { op: 'set', data: x.full || x.data }; delete x.full; s.put({ ...structuredClone(x), v: Math.random() }, k); }; return r; });
  }
  pending() { return this.l.tx('outbox', 'readonly', s => s.count()); }
  push() { return this.busy ||= this._push().finally(() => { this.busy = null; }); }
  async _push() {
    if (!ses) { this.setStatus('signed_out'); return; }
    const keys = await this.l.tx('outbox', 'readonly', s => s.getAllKeys()); let bad = 0;
    try {
      for (const k of keys) {
        const x = await this.l.tx('outbox', 'readonly', s => s.get(k)); if (!x) continue; this.setStatus('saving');
        try {
          if (x.op === 'merge') await api('/rest/v1/rpc/merge_doc', { method: 'POST', headers: json, body: JSON.stringify({ p_key: k, p_patch: x.data }) });
          else await api('/rest/v1/docs?on_conflict=user_id,key', { method: 'POST', headers: { ...json, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: ses.uid, key: k, data: x.op === 'del' ? {} : x.data, deleted: x.op === 'del' }) });
        } catch (e) { if (e.code === 'rejected' || e.code === 'too_large') { bad++; console.warn('sync', k, e); continue; } else throw e; }
        // удаляем из очереди, только если за время отправки запись не изменилась
        await this.l.tx('outbox', 'readwrite', s => { const r = s.get(k); r.onsuccess = () => { if (r.result?.v === x.v) s.delete(k); }; return r; });
      }
      this.n = 0; this.setStatus(bad ? 'rejected' : 'ok'); if (!bad && await this.pending()) this.kick(300);
    } catch (e) { this.setStatus(e.code === 'signed_out' ? 'signed_out' : 'offline'); if (e.code !== 'signed_out') this.kick(Math.min(3e5, 5000 * 2 ** (this.n = (this.n || 0) + 1))); throw e; }
  }
  async pull() {
    let cur = await this.l.meta('cursor') || '', got = 0;
    const since = cur ? '&updated_at=gte.' + encodeURIComponent(new Date(Date.parse(cur) - 5000).toISOString()) : '';
    for (let off = 0; ; off += 200) {
      const rows = await (await api(`/rest/v1/docs?select=key,data,deleted,updated_at&order=updated_at.asc,key.asc&limit=200&offset=${off}${since}`)).json();
      for (const r of rows) { if (await this.l.tx('outbox', 'readonly', s => s.get(r.key))) continue; r.deleted ? await this.l.del(r.key) : await this.l.set(r.key, r.data); got++; if (r.updated_at > cur) cur = r.updated_at; }
      if (rows.length < 200) break;
    }
    await this.l.meta('cursor', cur); return got;
  }
  async sync() { await this.push(); await this.pull(); }
  async loadAll() {
    if (ses && navigator.onLine !== false) await Promise.race([this.sync().catch(e => { if (e.code !== 'signed_out') this.setStatus('offline'); }), new Promise(r => setTimeout(r, 9000))]);   // долго — показываем то, что есть на устройстве
    return this.l.loadAll();
  }
  async set(k, v) { await this.l.set(k, v); await this.queue(k, { op: 'set', data: v }); this.kick(); }
  async update(k, p, full) { await this.l.set(k, full); await this.queue(k, { op: 'merge', data: p, full }); this.kick(); }
  async del(k) { await this.l.del(k); await this.queue(k, { op: 'del' }); this.kick(); }
  // PDF не покидает устройство: в аккаунт уходят только вопросы и прогресс
  putFile(f) { return this.l.putFile(f); }
  getFile(id) { return this.l.getFile(id); }
  delFile(id) { return this.l.delFile(id); }
}
