// Тренировка и экзамен
import { S, $, esc, cfg, active, saveP, bumpDay, agg, checkRewards, setMeta, addTest, updQ, toast, confirmDlg, showParty, confetti, today } from './core.js';
import { t, tn, lang, num, DEMO } from './i18n.js';
import * as L from './learn.js';
import * as AI from './ai.js';
import { ic, saiga } from './art.js';

let s = null, shown = 0, tick = null, onExit = () => {}, abort = null;
export const setExit = f => { onExit = f; };
const KEY = 'ent-session';
const keep = () => { if (s?.demo) return; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* сессия просто не восстановится */ } };
const Q = id => s?.demo ? s.dq.find(q => q.id === id) : S.by.get(id);
const opts = q => (s.ch[q.id] ||= L.choices(q, s.demo ? s.dq : S.qs));

export function start(mode, { scope = 'all', count = cfg('size'), minutes, ids } = {}) {
  const demo = mode === 'demo', base = active(scope); let list;
  if (demo) { const dq = DEMO.map(f => f()); s = { demo: 1, dq, mode, ids: dq.map(q => q.id) }; }
  else {
    if (ids) list = ids.map(i => S.by.get(i)).filter(Boolean);
    else {
      let since = Date.now() - 14 * L.DAY; if (mode === 'new' && !base.some(q => q.at >= since)) since = Math.max(0, ...base.map(q => q.at || 0)) - L.DAY;
      list = L.pick(mode, base, S.P, { count: mode === 'all' ? 1e9 : mode === 'marathon' ? 20 : count, newSince: since });
      if (mode === 'all') { const i = list.findIndex(q => q.id === S.meta.pos?.[scope]); if (i >= 0 && i < list.length - 1) list = list.slice(i + 1); }
    }
    if (!list.length) { toast(t('noQ'), 'warn'); return; }
    s = { mode, scope, ids: list.map(q => q.id) };
  }
  Object.assign(s, { i: 0, ch: {}, ans: {}, log: [], xp: 0, combo: 0, best: 0, sec: 0, t0: Date.now(), re: {} });
  if (mode === 'exam') s.end = Date.now() + minutes * 6e4;
  keep(); open();
}
export function saved() { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && x.ids.every(i => S.by.has(i)) ? x : null; } catch { return null; } }
export function resume() { s = saved(); if (s) open(); }
export const playing = () => !!s;
function open() { $('#play').hidden = false; document.body.classList.add('playing'); shown = Date.now(); s.mode === 'exam' ? exam() : question(); }
function shut() { clearInterval(tick); abort?.abort(); s = null; keep(); $('#play').hidden = true; $('#play').innerHTML = ''; document.body.classList.remove('playing'); onExit(); }
const secs = () => { const n = Math.min(90, Math.round((Date.now() - shown) / 1000)); shown = Date.now(); return n; };

const optHtml = (o, i, c = '') => `<button class="opt ${c}" data-o="${i}"><span class="lt">${'ABCD'[i]}</span><span>${esc(cap(o))}</span></button>`;
// регистр первой буквы в PDF разный и мог бы подсказать ответ
const cap = s => s.replace(/^\p{Ll}/u, c => c.toUpperCase());
const size = q => q.q.length > 220 ? 'long' : q.q.length > 90 ? 'mid' : '';

function question() {
  const q = Q(s.ids[s.i]); if (!q) { s.ids.splice(s.i, 1); return s.i < s.ids.length ? question() : results(); }
  const o = opts(q), endless = s.mode === 'marathon'; s.pick = null; abort?.abort();
  $('#play').innerHTML = `<header class="ph"><button class="ib" data-p="leave" aria-label="${t('close')}">${ic('x')}</button><div class="bar" role="progressbar" aria-valuenow="${s.i}" aria-valuemax="${s.ids.length}"><i style="width:${endless ? 100 : s.i / s.ids.length * 100}%"></i></div><span class="cnt">${endless ? s.i + 1 : `${s.i + 1}/${s.ids.length}`}</span>${endless ? `<button class="btn sm ghost" data-p="done">${t('finish')}</button>` : ''}</header>
<main class="pm" tabindex="-1">${s.demo ? `<p class="note">${t('demoNote')}</p>` : ''}<p class="tags">${s.combo > 2 ? `<span class="tag hot">${ic('flame')}${t('combo', { n: s.combo })}</span>` : ''}${q.x?.length ? `<span class="tag">${t('oneOf')}</span>` : ''}${!q.o?.length && !s.demo ? `<span class="tag">${t('genO')}</span>` : ''}</p><h1 class="qt ${size(q)}">${esc(q.q)}</h1><div class="opts">${o.map((x, i) => optHtml(x, i)).join('')}</div></main><footer class="pf" aria-live="polite"></footer>`;
  $('.pm').scrollTop = 0; $('.pm').focus({ preventScroll: true }); shown = Date.now();
}
function choose(i) {
  if (s.pick != null) return; const q = Q(s.ids[s.i]), o = opts(q); if (o[i] == null) return;
  s.pick = i; const ok = o[i] === q.a, sec = secs(); s.sec += sec;
  s.combo = ok ? s.combo + 1 : 0; s.best = Math.max(s.best, s.combo);
  const was = S.P[q.id], gain = ok ? 10 + (was?.e ? 5 : 0) + (s.combo >= 5 ? 3 : 0) : 0; s.xp += gain;
  s.log.push({ id: q.id, ok, a: o[i] });
  let next = null;
  if (!s.demo) {
    const xp0 = agg().xp, p = L.review(was, ok, Date.now(), S.meta.examAt); saveP(q.id, p); next = p.d;
    bumpDay({ a: 1, c: ok ? 1 : 0, x: gain, s: sec, f: ok && was?.e ? 1 : 0 }, { k: s.combo });
    setMeta({ r: ((S.meta.r || '') + (ok ? 1 : 0)).slice(-100), ...(s.combo > (S.meta.combo || 0) ? { combo: s.combo } : {}), ...(s.mode === 'all' ? { pos: { [s.scope]: q.id } } : {}) });
    if (!ok && ['smart', 'errors', 'due', 'new'].includes(s.mode) && !s.re[q.id]) { s.re[q.id] = 1; s.ids.splice(Math.min(s.ids.length, s.i + 5), 0, q.id); }
    if (s.mode === 'marathon' && s.ids.length - s.i < 5) { const near = new Set(s.ids.slice(-15)); s.ids.push(...L.pick('marathon', active(s.scope).filter(x => !near.has(x.id) || active(s.scope).length < 25), S.P, { count: 20, lastId: q.id }).map(x => x.id)); }
    checkRewards(xp0);
  }
  s.nextI = s.i + 1; keepAnswered();
  document.querySelectorAll('.opt').forEach((b, k) => { b.disabled = true; if (o[k] === q.a) { b.classList.add('right'); b.insertAdjacentHTML('beforeend', ic('check')); } else if (k === i) { b.classList.add('wrong'); b.insertAdjacentHTML('beforeend', ic('x')); } else b.classList.add('dim'); });
  const f = $('.pf'), days = next ? Math.round((L.startOfDay(next) - L.startOfDay()) / L.DAY) : 0;
  f.className = 'pf open ' + (ok ? 'good' : 'bad');
  f.innerHTML = `<div class="fb">${saiga(ok ? 'joy' : 'sad')}<div class="ft"><h2>${ok ? t('ok' + (1 + Math.random() * 3 | 0)) : t('bad')}${gain && !s.demo ? `<span class="xpp">+${gain} XP</span>` : ''}</h2>${ok ? '' : `<p class="ra">${esc(q.a)}</p>`}${q.e ? `<p class="ex"><b>${t('expl')}.</b> ${esc(q.e)}</p>` : ''}<p class="ai" hidden></p>${s.demo ? '' : `<p class="sm">${ok ? t('nextRep', { d: days <= 0 ? t('today') : days === 1 ? t('tomorrow') : t('inDays', { n: tn(days, 'days') }) }) : t('badN')}</p><p class="lk">${AI.hasAI() && !q.e ? `<button class="link" data-p="ai">${ic('spark')}${t('askAI')}</button>` : ''}<button class="link" data-p="flag">${ic('warn')}${t('report')}</button></p>`}</div></div><button class="btn wide" data-p="next">${s.nextI >= s.ids.length ? t('finish') : t('next')}</button>`;
  $('.pm').style.paddingBottom = f.offsetHeight + 24 + 'px'; $('[data-p=next]').focus({ preventScroll: true });
  if (!ok) $('.opt.right')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
// после ответа сессия сохраняется уже на следующем вопросе: перезагрузка не даст ответить дважды
const keepAnswered = () => { const i = s.i; s.i = s.nextI; if (s.i < s.ids.length) keep(); else try { localStorage.removeItem(KEY); } catch { /* */ } s.i = i; };
const next = () => { if (s.pick == null) return; s.i = s.nextI; s.i >= s.ids.length ? results() : question(); };

async function leave() {
  if (s.mode === 'exam') { if (await confirmDlg(t('exEnd'), leftText(), t('finish'), 1, t('leaveN'))) results(); return; }
  if (!s.log.length) return shut();
  if (s.pick != null || await confirmDlg(t('leave'), s.demo ? '' : t('leaveB'), t('leaveY'), 1, t('leaveN'))) results();
}
const leftText = () => { const n = s.ids.length - Object.keys(s.ans).length; return n ? t('exLeft', { n }) : t('exAll'); };

// --- экзамен: свободный переход между вопросами, ответы проверяются в конце
const clock = () => { const n = Math.max(0, Math.round((s.end - Date.now()) / 1000)), p = x => String(x).padStart(2, '0'); return (n >= 3600 ? (n / 3600 | 0) + ':' : '') + p((n % 3600) / 60 | 0) + ':' + p(n % 60); };
function exam() {
  const q = Q(s.ids[s.i]), o = opts(q); keep();
  $('#play').innerHTML = `<header class="ph ex"><button class="ib" data-p="leave" aria-label="${t('close')}">${ic('x')}</button><span class="cnt">${t('qOf', { a: s.i + 1, b: s.ids.length })}</span><time class="clk">${clock()}</time><button class="btn sm" data-p="leave">${t('finish')}</button></header><nav class="pal scroll">${s.ids.map((id, i) => `<button data-g="${i}" class="${s.ans[id] != null ? 'on' : ''} ${i === s.i ? 'cur' : ''}" aria-label="${i + 1}">${i + 1}</button>`).join('')}</nav>
<main class="pm" tabindex="-1"><h1 class="qt ${size(q)}">${esc(q.q)}</h1><div class="opts">${o.map((x, i) => optHtml(x, i, s.ans[q.id] === x ? 'sel' : '')).join('')}</div></main><footer class="pf nav"><button class="btn ghost" data-p="prev" ${s.i ? '' : 'disabled'}>${t('prev')}</button><button class="btn" data-p="${s.i + 1 < s.ids.length ? 'fwd' : 'leave'}">${s.i + 1 < s.ids.length ? t('nextS') : t('finish')}</button></footer>`;
  const c = $('.pal .cur'); if (c) c.parentNode.scrollLeft = c.offsetLeft - c.parentNode.clientWidth / 2;
  clearInterval(tick); tick = setInterval(() => { const e = $('.clk'); if (!e || !s) return; e.textContent = clock(); e.classList.toggle('low', s.end - Date.now() < 3e5); if (Date.now() >= s.end) { clearInterval(tick); toast(t('timeUp'), 'clock'); if ($('#dlg').open) $('#dlg').close(); results(); } }, 500);
}
function finishExam() {
  const xp0 = agg().xp; let c = 0; const now = Date.now(); s.sec = Math.round((Math.min(now, s.end) - s.t0) / 1000);
  s.log = s.ids.map(id => { const q = Q(id), a = s.ans[id], ok = a != null && a === q.a; if (ok) c++; if (a != null) saveP(id, L.review(S.P[id], ok, now, S.meta.examAt)); return { id, ok, a }; });
  const n = Object.keys(s.ans).length; s.xp = c * 8;
  if (n) { bumpDay({ a: n, c, x: s.xp, s: s.sec }); setMeta({ r: ((S.meta.r || '') + s.log.filter(x => x.a != null).map(x => +x.ok).join('')).slice(-100) }); }
  return xp0;
}
function results() {
  clearInterval(tick); abort?.abort(); let xp0 = null; if (s.mode === 'exam') xp0 = finishExam();
  const c = s.log.filter(x => x.ok).length, n = s.log.length, pc = n ? Math.round(c / n * 100) : 0;
  if (!s.demo && n) {
    if (s.mode === 'daily' && s.i >= s.ids.length - 0) { xp0 ??= agg().xp; bumpDay({ dt: 1 }); }
    addTest({ m: s.mode, n, c, s: s.sec, at: Date.now(), x: s.xp }); if (xp0 != null) checkRewards(xp0);
  }
  try { localStorage.removeItem(KEY); } catch { /* */ }
  const seen = new Set(), bad = s.log.filter(x => !x.ok && !seen.has(x.id) && seen.add(x.id)), skip = s.log.filter(x => x.a == null).length;
  const m = s.sec / 60 | 0, by = {}; if (s.mode === 'exam') s.log.forEach(x => { const k = Q(x.id).m; (by[k] ||= [0, 0])[1]++; if (x.ok) by[k][0]++; });
  const names = Object.keys(by).map(k => [S.mats.find(y => y.id === k)?.name || '—', ...by[k]]);
  s.bad = bad.map(x => x.id);
  $('#play').innerHTML = `<main class="pm res" tabindex="-1"><section class="rh">${saiga(pc >= 70 ? 'joy' : pc >= 40 ? 'ok' : 'sad')}<div><h1>${pc >= 80 ? t('resG') : pc >= 50 ? t('resM') : t('resL')}</h1><p class="big">${pc}%</p><p>${t('resOf', { a: num(c), b: num(n) })}</p></div></section>
<dl class="trio">${s.demo ? '' : `<div><dt>XP</dt><dd>+${s.xp}</dd></div>`}<div><dt>${t('time')}</dt><dd>${m ? `${m} ${t('min')}` : `${s.sec} ${t('sec')}`}</dd></div><div><dt>${s.mode === 'exam' ? t('skipped') : t('combo', { n: '' })}</dt><dd>${s.mode === 'exam' ? skip : s.best}</dd></div></dl>
${names.length > 1 ? `<h2>${t('byMat')}</h2><div class="hb">${names.map(([a, x, y]) => `<div><span>${esc(a)}</span><div class="bar"><i style="width:${x / y * 100}%"></i></div><b>${x}/${y}</b></div>`).join('')}</div>` : ''}
<h2>${bad.length ? t('mist') : t('noMist')}</h2><ol class="mist">${bad.slice(0, 200).map(x => { const q = Q(x.id); return `<li><p>${esc(q.q)}</p>${x.a != null ? `<p class="no">${ic('x')}<span><span class="vh">${t('yourA')}: </span>${esc(x.a)}</span></p>` : `<p class="no">${t('skipped')}</p>`}<p class="yes">${ic('check')}<span>${esc(q.a)}</span></p>${q.e ? `<p class="sm">${esc(q.e)}</p>` : ''}</li>`; }).join('')}</ol></main>
<footer class="pf nav">${bad.length && !s.demo ? `<button class="btn ghost" data-p="redo">${t('again')}</button>` : ''}<button class="btn" data-p="home">${s.demo ? t('close') : t('toHome')}</button></footer>`;
  s.over = 1; $('.pm').focus({ preventScroll: true }); if (pc >= 80) confetti(); setTimeout(showParty, 500);
}
async function explain(btn) {
  const q = Q(s.ids[s.i]), el = $('.ai'); btn.remove(); el.hidden = false; el.textContent = t('thinking'); abort = new AbortController();
  const fit = () => { const f = $('.pf.open'); if (f) $('.pm').style.paddingBottom = f.offsetHeight + 24 + 'px'; };
  try { const x = await AI.aiExplain(q, lang(), v => { el.textContent = v; fit(); }, abort.signal); el.textContent = x; const b = document.createElement('small'); b.textContent = t('aiBy'); el.append(b); }
  catch (e) { if (e.code !== 'cancelled') el.textContent = e.code === 'rate_limited' ? t('e_limit').split('.')[0] + '.' : t('e_gen'); } fit();
}
const act = {
  next, leave, prev() { s.i--; exam(); }, fwd() { s.i++; exam(); }, done: () => results(), home: () => shut(),
  redo() { const b = s.bad; s = null; start('errors', { ids: b }); },
  ai: b => explain(b), flag(b) { const q = Q(s.ids[s.i]); updQ(q, { st: 'rev', rs: 'man' }); b.remove(); toast(t('reported')); }
};
document.addEventListener('click', e => {
  if (!s || !e.target.closest('#play')) return; const p = e.target.closest('[data-p]'), o = e.target.closest('[data-o]'), g = e.target.closest('[data-g]');
  if (p) act[p.dataset.p](p); else if (g) { s.i = +g.dataset.g; exam(); }
  else if (o) { if (s.mode === 'exam') { const q = Q(s.ids[s.i]), v = opts(q)[+o.dataset.o]; if (s.ans[q.id] === v) delete s.ans[q.id]; else s.ans[q.id] = v; exam(); } else choose(+o.dataset.o); }
});
document.addEventListener('keydown', e => {
  if (!s || s.over || $('#dlg').open || e.ctrlKey || e.metaKey || e.altKey) return;
  const i = '1234'.indexOf(e.key); if (i >= 0) document.querySelectorAll('.opt')[i]?.click();
  else if (s.mode === 'exam' && e.key === 'ArrowRight' && s.i + 1 < s.ids.length) act.fwd(); else if (s.mode === 'exam' && e.key === 'ArrowLeft' && s.i) act.prev();
  else if (e.key === 'Escape') leave();
});
