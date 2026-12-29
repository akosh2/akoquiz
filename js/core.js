// Состояние приложения и производные величины
import { Store } from './store.js';
import { t, setLang, tn } from './i18n.js';
import * as L from './learn.js';
import { ic, saiga } from './art.js';

export const S = { qs: [], by: new Map(), mats: [], P: {}, days: {}, tests: {}, meta: {}, party: [], jobs: {} };
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DEF = { lang: 'kk', theme: 'auto', size: 20, goal: 20 };
export const cfg = k => S.meta[k] ?? DEF[k];
export const setMeta = p => { S.store.merge('meta', p); S.meta = S.store.docs.meta; try { localStorage.setItem('ent-look', JSON.stringify({ lang: cfg('lang'), theme: cfg('theme') })); } catch { /* необязательно */ } };

// Дневные счётчики ведёт каждое устройство отдельно, показывается сумма: занятия без сети на двух устройствах не затирают друг друга
let dev = null; try { dev = localStorage.getItem('ent-device'); if (!dev) localStorage.setItem('ent-device', dev = '@' + Math.random().toString(36).slice(2, 10)); } catch { dev = '@' + Math.random().toString(36).slice(2, 10); }
const own = {};
function sumDay(k, d) {
  const o = {}, add = x => { for (const f in x) if (f[0] !== '@') { if (f === 'qd') o.qd = { ...o.qd, ...x.qd }; else if (f === 'k') o.k = Math.max(o.k || 0, x.k); else if (typeof x[f] === 'number') o[f] = (o[f] || 0) + x[f]; } };
  add(d); for (const f in d) if (f[0] === '@' && d[f]) add(d[f]); own[k] = { ...(d[dev] || {}) }; return o;
}
export function index() {
  const st = S.store; S.meta = st.docs.meta || {}; S.qs = []; S.by = new Map();
  for (const [k, d] of st.list('questions')) for (const id in d.q || {}) if (d.q[id]) { const q = { ...d.q[id], _k: 'questions/' + k }; if (!S.by.has(id)) { S.by.set(id, q); S.qs.push(q); } }
  S.mats = st.list('materials').map(([id, d]) => ({ id, ...d })).sort((a, b) => b.at - a.at);
  // порядок как в PDF: материал, страница, номер
  const at = Object.fromEntries(S.mats.map(m => [m.id, m.at || 0]));
  S.qs.sort((a, b) => (at[a.m] || 0) - (at[b.m] || 0) || (a.m < b.m ? -1 : a.m > b.m ? 1 : 0) || (a.p || 0) - (b.p || 0) || (a.n || 0) - (b.n || 0) || (a.i || 0) - (b.i || 0));
  S.P = {}; for (const [, d] of st.list('progress')) for (const id in d.p || {}) { const v = d.p[id]; if (v) S.P[id] = { c: v[0], w: v[1], t: v[2], l: v[3], d: v[4], s: v[5], e: v[6] }; }
  S.days = {}; S.tests = {}; for (const k in own) delete own[k]; for (const [, d] of st.list('history')) { for (const k in d.d) if (d.d[k]) S.days[k] = sumDay(k, d.d[k]); Object.assign(S.tests, d.t); }
}
export async function boot() { S.store = await Store.open(); index(); setLang(cfg('lang')); }

// m — id материала или «id#тема»
export const inMat = (q, m) => { if (!m || m === 'all') return true; const i = m.indexOf('#'); if (i > 0) return q.t === m.slice(i + 1) && inMat(q, m.slice(0, i)); return q.m === m || !!q.m2?.[m]; };
export const active = (m) => S.qs.filter(q => q.st === 'ok' && q.a && inMat(q, m));
export const toReview = (m) => S.qs.filter(q => q.st !== 'ok' && inMat(q, m));
export const strip = q => { const { _k, ...r } = q; return r; };
export const updQ = (q, patch) => { Object.assign(q, patch); S.store.merge(q._k, { q: { [q.id]: patch } }); };
export async function addQs(mid, recs) {
  const now = Date.now(); let box = {}, n = 0, size = 0, c = 0;
  const put = async () => { if (!n) return; const k = `questions/${mid}-${now.toString(36)}${(c++).toString(36)}`; await S.store.put(k, { m: mid, q: box }); for (const id in box) { const q = { ...box[id], _k: k }; S.by.set(id, q); S.qs.push(q); } box = {}; n = 0; size = 0; };
  for (const r of recs) { const x = { ...strip(r), m: mid, at: r.at || now, i: S.qs.length + n }; const z = JSON.stringify(x).length * 2; if (n >= 40 || size + z > 150000) await put(); box[r.id] = x; n++; size += z; }
  await put();
}
const shard = id => 'progress/p' + (parseInt(id.slice(-2), 36) % 16 || 0);
export function saveP(id, p) { S.P[id] = p; S.store.merge(shard(id), { p: { [id]: [p.c, p.w, p.t, p.l, p.d, p.s, p.e] } }); }
export function bumpDay(add, max = {}) {
  const k = L.dayKey(), d = S.days[k] || {}, me = own[k] ||= {}, n = {}, sum = {};
  for (const x in add) if (add[x]) { n[x] = (me[x] || 0) + add[x]; sum[x] = (d[x] || 0) + add[x]; } for (const x in max) if (max[x] > (d[x] || 0)) n[x] = sum[x] = max[x];
  if (!Object.keys(n).length) return; Object.assign(me, n); S.days[k] = { ...d, ...sum }; S.store.merge('history/' + k.slice(0, 7), { d: { [k]: { [dev]: n } } });
}
export const today = () => S.days[L.dayKey()] || {};
export function agg() {
  const a = { answered: 0, correct: 0, xp: 0, sec: 0, days: 0 };
  for (const k in S.days) { const d = S.days[k]; if (!d) continue; a.answered += d.a || 0; a.correct += d.c || 0; a.xp += d.x || 0; a.sec += d.s || 0; if (d.a) a.days++; }
  const qs = active(), now = Date.now(); a.total = qs.length; a.learned = a.seen = a.due = a.errs = 0; let m = 0; a.lv = [0, 0, 0, 0];
  for (const q of qs) { const p = S.P[q.id]; if (!p?.t) { a.lv[0]++; continue; } a.seen++; m += Math.min(p.l, L.LEARNED) / L.LEARNED; if (p.l >= L.LEARNED) a.learned++; a.lv[p.l >= 5 ? 3 : p.l >= L.LEARNED ? 2 : 1]++; if (p.e) a.errs++; else if (p.d <= now) a.due++; }
  a.mastery = a.total ? Math.floor(m / a.total * 100) : 0; if (a.total && m > 0 && !a.mastery) a.mastery = 1;
  a.acc = a.answered ? Math.round(a.correct / a.answered * 100) : 0; a.streak = L.streakOf(S.days); a.best = L.bestStreak(S.days);
  const r = S.meta.r || ''; a.last100 = r.length; a.last100acc = r.length ? [...r].filter(x => x === '1').length / r.length * 100 : 0;
  a.combo = S.meta.combo || 0; const T = Object.values(S.tests).filter(x => x?.m === 'exam'); a.exams = T.length; a.examBest = Math.max(0, ...T.map(x => x.n >= 10 ? Math.round(x.c / x.n * 100) : 0));
  if (a.total < 20) a.mastery = Math.min(a.mastery, 100); return a;
}
export function addTest(r) { const id = Date.now().toString(36), k = 'history/' + L.dayKey().slice(0, 7); S.tests[id] = r; S.store.merge(k, { t: { [id]: r } }); }

// Награды: проверяются после каждого ответа, крупная анимация показывается в конце тренировки
export function checkRewards(xpBefore) {
  const d = today(), done = d.qd || {};
  for (const q of L.quests(L.dayKey(), cfg('goal'))) if (!done[q.id] && q.v(d) >= q.goal) { bumpDay({ x: q.xp }); S.days[L.dayKey()].qd = { ...S.days[L.dayKey()].qd, [q.id]: 1 }; S.store.merge('history/' + L.dayKey().slice(0, 7), { d: { [L.dayKey()]: { qd: { [q.id]: 1 } } } }); toast(`${t('questDone')}: +${q.xp} XP`, 'star'); }
  let a = agg(); const got = S.meta.ach || {};
  for (const x of L.ACH) { if (got[x.id]) continue; if (['half', 'full'].includes(x.id) && a.total < 50) continue; if (x.v(a) >= x.goal) { setMeta({ ach: { [x.id]: Date.now() } }); bumpDay({ x: x.xp }); S.party.push({ k: 'ach', x }); toast(`${t('achNew')}: ${t('a_' + x.id)}`, x.ic); } }
  a = agg(); const b = L.levelOf(xpBefore).l, n = L.levelOf(a.xp).l; if (n > b) { S.party = S.party.filter(p => p.k !== 'lvl'); S.party.push({ k: 'lvl', l: n }); }
}
export function toast(msg, icon = 'check', ms = 3200) {
  const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.innerHTML = ic(icon); e.append(msg); const T = $('#toasts'); T.append(e); while (T.children.length > 2) T.firstChild.remove();
  setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 300); }, ms);
}
export function dialog(html, cls = '') { const d = $('#dlg'); d.className = cls; d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; return d; }
export const closeDlg = () => { const d = $('#dlg'); if (d.open) d.close(); d.innerHTML = ''; };
export function confirmDlg(title, body, yes, danger, no) {
  return new Promise(res => {
    const d = dialog(`<h2>${esc(title)}</h2><p>${esc(body || '')}</p><div class="row end"><button class="btn ghost" data-r="0">${esc(no || t('cancel'))}</button><button class="btn ${danger ? 'danger' : ''}" data-r="1">${esc(yes)}</button></div>`);
    let v = false; d.onclick = e => { const b = e.target.closest('[data-r]'); if (b) { v = b.dataset.r === '1'; closeDlg(); } }; d.onclose = () => { d.onclick = d.onclose = null; res(v); };
  });
}
export function confetti(n = 60) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const b = document.createElement('div'); b.className = 'confetti'; const c = ['#ffc21a', '#00a3bd', '#ff7a59', '#21a366', '#fff'];
  b.innerHTML = Array.from({ length: n }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${c[i % 5]};animation-delay:${Math.random() * 0.5}s;animation-duration:${1.6 + Math.random() * 1.4}s;--r:${Math.random() * 900 - 450}deg;--x:${Math.random() * 160 - 80}px"></i>`).join('');
  ($('#dlg').open ? $('#dlg') : document.body).append(b); setTimeout(() => b.remove(), 3800);
}
export async function showParty() {
  while (S.party.length) {
    const p = S.party.shift();
    await new Promise(res => {
      const d = dialog(p.k === 'lvl' ? `<div class="party"><div class="medal lvl"><b>${p.l}</b></div>${saiga('joy')}<h2>${t('lvlUp')}</h2><p>${t('level', { n: p.l })}. ${t('r' + L.rankOf(p.l))}</p><button class="btn wide" data-ok autofocus>${t('great')}</button></div>`
        : `<div class="party"><div class="medal">${ic(p.x.ic)}</div>${saiga('joy')}<h2>${t('achNew')}</h2><p>${t('a_' + p.x.id)}</p><p class="xpb">${t('reward', { n: p.x.xp })}</p><button class="btn wide" data-ok autofocus>${t('great')}</button></div>`, 'celebrate');
      confetti(); d.onclick = e => e.target.closest('[data-ok]') && closeDlg(); d.onclose = () => { d.onclick = d.onclose = null; res(); };
    });
  }
}
export { tn };
