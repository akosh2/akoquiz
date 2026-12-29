// Хранилище. Приложение знает только класс Store; куда писать, решает адаптер.
// CloudAdapter — внутри claude.ai, LocalAdapter — только на устройстве, SyncAdapter (sync.js) — устройство + Supabase.
const COLS = ['materials', 'questions', 'progress', 'history', 'texts'];

function deepMerge(t, s) {
  for (const k in s) { const v = s[k]; if (v && typeof v === 'object' && !Array.isArray(v) && t[k] && typeof t[k] === 'object' && !Array.isArray(t[k])) deepMerge(t[k], v); else t[k] = v && typeof v === 'object' ? structuredClone(v) : v; }
  return t;
}
const timeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r({ code: 'timeout' }), ms))]);

class CloudAdapter {
  kind = 'cloud';
  constructor(db, uid, assets) { this.db = db; this.base = 'data/users/' + uid; this.assets = assets; }
  ref(key) { return this.db.doc(this.base + (key === 'meta' ? '/meta' : '/lists/' + key)); }
  async loadAll() {
    const out = {}, ok = s => { if (s.metadata?.fromCache && !(s.exists || s.size)) throw { code: 'unavailable' }; return s; };
    const [meta, ...cols] = await Promise.all([this.ref('meta').get(), ...COLS.map(c => this.db.collection(this.base + '/lists/' + c).get())]);
    if (ok(meta).exists) out.meta = structuredClone(meta.data());
    cols.forEach((s, i) => ok(s).docs.forEach(d => { out[COLS[i] + '/' + d.id] = structuredClone(d.data()); }));
    return out;
  }
  set(k, v) { return this.ref(k).set(v); }
  async update(k, patch, full) { try { await this.ref(k).update(patch); } catch (e) { if (e.code !== 'invalid_argument') throw e; await this.ref(k).set(full); } }
  del(k) { return this.ref(k).delete(); }
  async putFile(file) { if (!this.assets) throw { code: 'no_assets' }; return (await this.assets.upload(file, { type: 'application/pdf' })).id; }
  async getFile(id) { const r = await fetch('/_blob/' + id); if (!r.ok) throw { code: 'missing' }; return r.arrayBuffer(); }
  async delFile(id) { if (this.assets) await this.assets.delete(id); }
}

class LocalAdapter {
  kind = 'local';
  async open() {
    this.db = await new Promise((res, rej) => {
      const r = indexedDB.open('ent-quiz', 2);
      r.onupgradeneeded = () => { for (const n of ['docs', 'files', 'outbox', 'meta']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); }; r.onerror = () => rej(r.error); setTimeout(() => rej({ code: 'timeout' }), 10000);
    });
    navigator.storage?.persist?.().catch(() => {}); return this;
  }
  tx(st, mode, f) { return new Promise((res, rej) => { const t = this.db.transaction(st, mode), r = f(t.objectStore(st)); t.oncomplete = () => res(r?.result); t.onerror = t.onabort = () => rej(t.error || { code: 'quota_exceeded' }); }); }
  meta(k, v) { return v === undefined ? this.tx('meta', 'readonly', s => s.get(k)) : this.tx('meta', 'readwrite', s => s.put(v, k)); }
  async wipe() { for (const n of ['docs', 'files', 'outbox', 'meta']) await this.tx(n, 'readwrite', s => s.clear()); }
  async loadAll() { const [k, v] = await Promise.all([this.tx('docs', 'readonly', s => s.getAllKeys()), this.tx('docs', 'readonly', s => s.getAll())]); return Object.fromEntries(k.map((x, i) => [x, v[i]])); }
  set(k, v) { return this.tx('docs', 'readwrite', s => s.put(structuredClone(v), k)); }
  update(k, p, full) { return this.set(k, full); }
  del(k) { return this.tx('docs', 'readwrite', s => s.delete(k)); }
  async putFile(f) { const id = 'f' + Date.now().toString(36); await this.tx('files', 'readwrite', s => s.put(f, id)); return id; }
  async getFile(id) { const f = await this.tx('files', 'readonly', s => s.get(id)); if (!f) throw { code: 'missing' }; return f.arrayBuffer(); }
  delFile(id) { return this.tx('files', 'readwrite', s => s.delete(id)); }
}
class MemoryAdapter { // только если браузер запретил хранение: приложение честно предупреждает
  kind = 'memory'; f = {};
  async loadAll() { return {}; } async set() {} async update() {} async del() {}
  async putFile(f) { const id = 'f' + Math.random(); this.f[id] = f; return id; } async getFile(id) { return this.f[id].arrayBuffer(); } async delFile(id) { delete this.f[id]; }
}

const J = 'ent-journal';
export class Store {
  docs = {}; queue = {}; busy = false; onstate = () => {}; state = 'ok';
  static async open() {
    const s = new Store(); let a = null;
    if (window.claude?.use) {
      const [db, user] = await timeout(Promise.all([claude.use('db'), claude.use('user')]), 25000);
      const uid = db && user ? await timeout(user.id(), 15000) : null;
      if (uid) a = new CloudAdapter(db, uid, await timeout(claude.use('assets'), 15000).catch(() => null));
    }
    if (!a) {
      try { a = await new LocalAdapter().open(); } catch { a = new MemoryAdapter(); }
      // отдельное приложение: если выполнен вход, поверх устройства включается синхронизация
      if (!window.claude && a.kind === 'local') { const Sy = await import('./sync.js'); s.link = await Sy.fromLink().catch(() => null); if (Sy.user() || await a.meta('owner')) { a = await Sy.SyncAdapter.open(a); a.onstatus = () => s.onstate(s.state); } }
    }
    s.a = a; await s.reload();
    // недописанное в прошлый раз (вкладку закрыли до сохранения) доигрывается
    let j = null; try { j = JSON.parse(localStorage.getItem(J + a.kind)); } catch { /* пусто */ }
    if (j) for (const k in j) s.merge(k, j[k]);
    const fl = () => s.flush(); addEventListener('pagehide', fl); document.addEventListener('visibilitychange', () => document.hidden && fl()); addEventListener('online', fl);
    return s;
  }
  get kind() { return this.a.kind; }
  async reload() {
    let e; for (let i = 0; i < 3; i++) try { this.docs = await timeout(this.a.loadAll(), 25000); return; } catch (x) { e = x; await new Promise(r => setTimeout(r, 900 * (i + 1))); }
    throw e;
  }
  list(col) { return Object.keys(this.docs).filter(k => k.startsWith(col + '/')).map(k => [k.slice(col.length + 1), this.docs[k]]); }
  // частичное изменение: сразу в памяти, на диск — пачкой
  merge(key, patch) {
    this.docs[key] = deepMerge(this.docs[key] || {}, patch); this.queue[key] = deepMerge(this.queue[key] || {}, patch);
    this.journal(); clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 900);
  }
  journal() { try { const s = JSON.stringify(this.queue); s.length > 3 ? localStorage.setItem(J + this.a.kind, s) : localStorage.removeItem(J + this.a.kind); } catch { /* журнал — только подстраховка */ } }
  setState(s, e) { this.state = s; this.err = e; this.onstate(s, e); }
  async flush() {
    if (this.busy) return; this.busy = true;
    try {
      let k; while ((k = Object.keys(this.queue)[0])) {
        const p = this.queue[k]; delete this.queue[k];
        this.setState('saving');
        try { await this.a.update(k, p, this.docs[k]); this.fail = 0; } catch (e) { this.queue[k] = this.queue[k] ? deepMerge(p, this.queue[k]) : p; throw e; }
        this.journal();
      }
      if (this.state !== 'ok') this.setState('ok');
    } catch (e) {
      this.setState(e?.code === 'quota_exceeded' ? 'full' : 'error', e); this.fail = (this.fail || 0) + 1;
      if (this.fail < 6) { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 2500 * 2 ** this.fail); }
    }
    this.busy = false;
  }
  async put(key, val) { const full = structuredClone(val); await this.a.set(key, full); delete this.queue[key]; this.docs[key] = full; }
  async del(key) { await this.a.del(key); delete this.queue[key]; delete this.docs[key]; this.journal(); }
}
