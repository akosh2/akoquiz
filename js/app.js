// Экраны и действия
import { S, $, esc, cfg, setMeta, boot, index, active, toReview, inMat, updQ, addQs, strip, saveP, today, agg, toast, dialog, closeDlg, confirmDlg, checkRewards } from './core.js';
import { t, tn, plural, num, lang, setLang, wd, date } from './i18n.js';
import * as L from './learn.js';
import * as AI from './ai.js';
import * as Acc from './account.js';
import * as Play from './play.js';
import { norm, mergeInto, questionId, hash } from './parse.js';
import { ic, saiga, scene, placeWalker } from './art.js';

const PV = 3;   // версия разбора: материалы с меньшей версией предлагаем обновить
const V = { route: 'home', scope: 'all', act: 7, list: { m: 'all', f: 'all', q: '', n: 40 } };
const NAV = ['home', 'learn', 'materials', 'stats', 'awards', 'options'];
const pct = (a, b) => b ? Math.min(100, a / b * 100) : 0;
const btn = (label, a, cls = '', icon = '', d = '') => `<button class="btn ${cls}" data-a="${a}" ${d}>${icon ? ic(icon) : ''}<span>${label}</span></button>`;

// --- оформление
export function look() { const th = cfg('theme'); if (th === 'auto') document.documentElement.removeAttribute('data-app'); else document.documentElement.dataset.app = th; }
function shell() {
  const link = k => `<a href="#${k}" class="${V.route === k || (k === 'materials' && V.route === 'questions') ? 'on' : ''}" ${V.route === k ? 'aria-current="page"' : ''}>${ic(k)}<span>${t(k)}</span></a>`;
  $('#nav').innerHTML = `<div class="logo">${saiga('ok')}<b>Akoquiz</b></div>${NAV.map(link).join('')}<p id="sync"></p>`; sync();
}
function sync() { const e = $('#sync'), st = S.store?.state; if (e) e.textContent = st === 'saving' ? t('saving') : st === 'error' ? t('e_save') : st === 'full' ? t('e_full') : S.store?.kind === 'sync' ? t('sy_' + S.store.a.status) : ''; const a = $('#acst'); if (a && S.store?.kind === 'sync') a.textContent = t('sy_' + S.store.a.status); }

// --- экраны
const views = {
  home() {
    const a = agg(), lv = L.levelOf(a.xp), d = today(), h = new Date().getHours(), g = cfg('goal'), name = S.meta.name;
    const hi = t(h < 5 ? 'hiN' : h < 12 ? 'hiM' : h < 18 ? 'hiD' : 'hiE') + (name ? ', ' + esc(name) : '') + '!';
    const ex = S.meta.examAt ? Math.round((L.startOfDay(S.meta.examAt) - L.startOfDay()) / L.DAY) : null, dueN = a.due + a.errs;
    const hero = `<section class="hero">${scene(a.mastery, a.total && L.streakOf(S.days) ? 'joy' : 'ok')}<div class="ht"><h1>${hi}</h1><a class="lvl" href="#awards"><b>${t('level', { n: lv.l })}</b><span>${t('r' + L.rankOf(lv.l))}</span><div class="bar"><i style="width:${pct(a.xp - lv.from, lv.to - lv.from)}%"></i></div><small>${num(a.xp)} XP. ${t('xpTo', { n: num(lv.to - a.xp) })}</small></a></div><p class="cap">${t('trail', { p: a.mastery })}${ex != null && ex >= 0 ? `<span>${lang() === 'kk' ? t('examIn', { n: ex }) : t('examIn', { n: tn(ex, 'days') })}</span>` : ''}</p></section>`;
    if (!S.qs.length) return hero + `<section class="wrap empty"><h2>${t('emptyT')}</h2><p>${t('emptyB')}</p><div class="row">${btn(t('upload'), 'pick', '', 'up')}${btn(t('demo'), 'demo', 'ghost')}</div>${jobsHtml()}</section>`;
    const sess = Play.saved(), fresh = a.total - a.seen, pace = ex > 3 ? Math.ceil(fresh / (ex - 2)) : 0;
    const wk = Array.from({ length: 7 }, (_, i) => L.addDays(L.startOfDay(), i - 6)), mx = Math.max(g, ...wk.map(x => S.days[L.dayKey(x)]?.a || 0));
    const sm = (k, n, icon) => `<button class="tile" data-a="mode" data-m="${k}">${ic(icon)}<b>${t(k)}</b><span>${n}</span></button>`;
    const rev = toReview().length;
    return hero + `<div class="wrap home">${upBar()}<section class="go">${sess ? `<button class="strip" data-a="resume">${ic('clock')}<b>${sess.mode === 'exam' ? t('exResume') : t(sess.mode === 'smart' ? 'start' : sess.mode)}</b><span>${t('cont')}</span></button>` : ''}
<button class="cta" data-a="mode" data-m="smart"><b>${t('start')}</b><span>${t('startSub')}</span>${ic('right')}</button>
<div class="tiles">${sm('daily', d.dt ? t('doneToday') : tn(cfg('size'), 'q'), 'calendar')}${sm('errors', tn(a.errs, 'q'), 'repeat')}${sm('exam', t('examSub'), 'clock')}<a class="tile" href="#materials">${ic('materials')}<b>${t('myMaterials')}</b><span>${S.mats.length} PDF</span></a></div></section>
<section class="due"><h2>${t('due')}</h2>${dueN ? `<p class="big">${num(dueN)} <small>${plural(dueN, 'q')}</small></p><p>${t('dueErr')}: ${a.errs}. ${t('dueRev')}: ${a.due}.</p>${btn(t('dueGo'), 'mode', 'dark', '', 'data-m="due"')}` : `<p>${t('dueNone')}</p>`}${pace > 0 && fresh ? `<p class="sm">${t('examPace', { n: pace })}</p>` : ''}</section>
<dl class="nums"><div><dt>${t('learnedQ')}</dt><dd>${num(a.learned)}<small> / ${num(a.total)}</small></dd></div><div><dt>${t('acc')}</dt><dd>${a.acc}%</dd></div><div><dt>${t('streak')}</dt><dd>${ic('flame')}${a.streak}</dd></div></dl>
<section class="day"><h2>${t('goal')}</h2><p>${(d.a || 0) >= g ? t('goalDone') : t('goalOf', { a: d.a || 0, b: g })}</p><div class="bar fat"><i style="width:${pct(d.a || 0, g)}%"></i></div><h3>${t('week')}</h3><div class="wk">${wk.map(x => { const n = S.days[L.dayKey(x)]?.a || 0; return `<div class="${n >= g ? 'full' : ''}"><span>${n || ''}</span><i style="height:${Math.max(n ? 6 : 2, n / mx * 100)}%"></i><b>${wd(x)}</b></div>`; }).join('')}</div></section>
<section class="qu"><h2>${t('quests')}</h2>${L.quests(L.dayKey(), g).map(q => { const v = Math.min(q.goal, q.v(d)), ok = d.qd?.[q.id]; return `<div class="quest ${ok ? 'ok' : ''}"><div><b>${t('qs_' + q.id, { n: q.goal })}</b><div class="bar"><i style="width:${pct(v, q.goal)}%"></i></div></div><span>${ok ? ic('check') : `${v}/${q.goal}`}</span><small>+${q.xp} XP</small></div>`; }).join('')}</section>
${rev ? `<button class="strip warn" data-a="review" data-m="all">${ic('warn')}<b>${t('toCheck', { n: rev })}</b><span>${t('check')}</span></button>` : ''}</div>`;
  },
  learn() {
    const m = V.scope, b = active(m), P = S.P, now = Date.now(), n = { smart: b.length, daily: Math.min(b.length, cfg('size')), marathon: b.length, errors: b.filter(q => P[q.id]?.e).length, all: b.length, exam: b.length, hard: b.filter(q => P[q.id]?.w).length, new: b.filter(q => !P[q.id]?.t).length };
    const due = b.filter(q => P[q.id]?.e || (P[q.id]?.t && P[q.id].d <= now)), tm = b.filter(q => { const d = P[q.id]?.d; return d > now && d < L.addDays(L.startOfDay(), 2); }).length;
    const I = { smart: 'learn', daily: 'calendar', marathon: 'infinity', errors: 'repeat', all: 'list', exam: 'clock', hard: 'mountain', new: 'spark' };
    return `<div class="wrap"><h1>${t('modes')}</h1>${S.qs.length ? '' : `<p>${t('emptyB')}</p><div class="row">${btn(t('upload'), 'pick', '', 'up')}${btn(t('demo'), 'demo', 'ghost')}</div>`}
${b.length || S.mats.length ? `<div class="filters"><label>${t('scope')}<select id="scope">${matOpts(m)}</select></label><label>${t('count')}${stepper('size', cfg('size'))}</label></div>` : ''}
${S.qs.length ? `<section class="due wide"><div><h2>${t('due')}</h2><p>${due.length ? t('dueSub') : t('dueNone')}</p></div><p class="big">${due.length}</p>${due.length ? btn(t('dueGo'), 'mode', 'dark', '', 'data-m="due"') : ''}<p class="sm">${t('dueNext')}: ${tn(tm, 'q')}</p></section>` : ''}
<div class="modes">${Object.keys(I).map(k => `<button data-a="mode" data-m="${k}" ${n[k] ? '' : 'disabled'}>${ic(I[k])}<span><b>${t(k === 'smart' ? 'start' : k)}</b><small>${t(k === 'smart' ? 'startSub' : k + 'Sub', { n: cfg('size') })}</small></span><em>${n[k] ? num(n[k]) : t('none')}</em></button>`).join('')}</div></div>`;
  },
  materials() {
    return `<div class="wrap"><h1>${t('myMaterials')}</h1><label class="drop" id="drop">${ic('up')}<b>${t('drop')}</b><span>${t('dropS')}</span><span class="btn">${t('choose')}</span><input type="file" id="files" accept="application/pdf,.pdf" multiple></label>${jobsHtml()}${upBar()}
${S.qs.length ? `<div class="row between"><p>${t('found', { n: num(S.qs.length) })}</p><div class="row">${toReview().length ? btn(`${t('check')} (${toReview().length})`, 'review', 'yel', 'warn', 'data-m="all"') : ''}${btn(t('questions'), 'open', 'ghost', 'list', 'data-m="all"')}</div></div>` : ''}
<div class="mats">${S.mats.filter(m => !S.jobs[m.id]).map(matCard).join('')}</div></div>`;
  },
  questions() {
    const f = V.list, m = S.mats.find(x => x.id === f.m);
    return `<div class="wrap"><a class="link" href="#materials">${ic('left')}${t('materials')}</a><h1>${m ? esc(m.name) : t('questions')}</h1><div class="filters"><label class="grow"><span class="vh">${t('search')}</span><input type="search" id="find" placeholder="${t('search')}" value="${esc(f.q)}"></label><div class="seg" role="group">${['all', 'rev', 'err', 'learned'].map(k => `<button data-a="flt" data-f="${k}" aria-pressed="${f.f === k}">${t({ all: 'fAll', rev: 'fRev', err: 'fErr', learned: 'fLearned' }[k])}</button>`).join('')}</div>${btn(t('addQ'), 'addq', 'ghost', 'plus')}</div><div id="qlist">${qlist()}</div></div>`;
  },
  stats() {
    const a = agg(); if (!a.answered) return `<div class="wrap"><h1>${t('myStats')}</h1><section class="empty">${saiga('sleep', 'mid')}<p>${t('s_none')}</p>${S.qs.length ? btn(t('start'), 'mode', '', '', 'data-m="smart"') : btn(t('upload'), 'pick', '', 'up')}</section></div>`;
    const N = V.act, ds = Array.from({ length: N }, (_, i) => L.addDays(L.startOfDay(), i - N + 1)), v = ds.map(x => S.days[L.dayKey(x)] || {}), mx = Math.max(1, ...v.map(x => x.a || 0));
    const sum = v.reduce((s, x) => [s[0] + (x.a || 0), s[1] + (x.c || 0), s[2] + (x.x || 0), s[3] + (x.s || 0)], [0, 0, 0, 0]), tm = s => s >= 3600 ? `${s / 3600 | 0} ${t('h')} ${(s % 3600) / 60 | 0} ${t('min')}` : `${Math.max(s ? 1 : 0, Math.round(s / 60))} ${t('min')}`;
    const hd = L.pick('hard', active(), S.P, { count: 8 }), T = Object.values(S.tests).filter(Boolean).sort((x, y) => y.at - x.at).slice(0, 12);
    return `<div class="wrap"><h1>${t('myStats')}</h1><section class="band"><p><b>${a.acc}%</b>${t('acc')}</p><p><b>${num(a.learned)}</b>${t('learnedQ')}</p><p><b>${a.streak}</b>${t('streak')}</p></section>
<dl class="nums six">${[['s_ans', num(a.answered)], ['s_seen', `${num(a.seen)}<small> / ${num(a.total)}</small>`], ['s_ok', num(a.correct)], ['s_no', num(a.answered - a.correct)], ['s_due', num(a.due + a.errs)], ['s_time', tm(a.sec)]].map(([k, x]) => `<div><dt>${t(k)}</dt><dd>${x}</dd></div>`).join('')}</dl>
<section class="panel"><div class="row between"><h2>${t('s_act')}</h2><div class="seg" role="group">${[7, 30].map(n => `<button data-a="act" data-n="${n}" aria-pressed="${N === n}">${t('s_' + n)}</button>`).join('')}</div></div><p>${tn(sum[0], 'ansN')}, ${sum[0] ? Math.round(sum[1] / sum[0] * 100) : 0}% ${t('s_ok').toLowerCase()}, +${num(sum[2])} XP, ${tm(sum[3])}</p><div class="cols ${N > 7 ? 'thin' : ''}">${v.map((x, i) => `<div title="${date(ds[i])}: ${x.a || 0}, ${t('s_ok').toLowerCase()} ${x.c || 0}"><span>${N === 7 && x.a ? x.a : ''}</span><i style="height:${(x.a || 0) / mx * 100}%"><u style="height:${pct(x.c || 0, x.a)}%"></u></i><b>${N === 7 ? wd(ds[i]) : (N - 1 - i) % 7 === 0 ? date(ds[i]) : ''}</b></div>`).join('')}</div><p class="key"><i class="k1"></i>${t('s_ok')}<i class="k2"></i>${t('s_no')}</p></section>
<section class="panel"><h2>${t('s_trend')}</h2>${trend()}</section>
<section class="panel"><h2>${t('s_mast')}</h2><div class="stack4">${a.lv.map((n, i) => n ? `<i class="m${i}" style="flex:${n}"></i>` : '').join('')}</div><ul class="leg">${a.lv.map((n, i) => `<li><i class="m${i}"></i>${t('m' + i)}<b>${num(n)}</b></li>`).join('')}</ul></section>
<div class="two"><section class="panel"><h2>${t('s_hard')}</h2>${hd.length ? `<ol class="hardl">${hd.map(q => { const p = S.P[q.id]; return `<li><button data-a="editq" data-id="${q.id}">${esc(q.q)}</button><div class="bar red"><i style="width:${pct(p.w, p.w + p.c)}%"></i></div><small>${t('errsShort', { a: p.w, b: p.w + p.c })}</small></li>`; }).join('')}</ol>${btn(t('hard'), 'mode', 'ghost', '', 'data-m="hard"')}` : `<p>${t('s_hardN')}</p>`}</section>
<section class="panel"><h2>${t('s_tests')}</h2>${T.length ? `<ul class="tests">${T.map(x => `<li><span><b>${t(x.m === 'smart' ? 'start' : x.m)}</b><small>${date(x.at)}</small></span><span>${x.c}/${x.n}</span><b class="${x.c / x.n >= 0.7 ? 'g' : ''}">${Math.round(x.c / x.n * 100)}%</b></li>`).join('')}</ul>` : `<p>${t('s_testsN')}</p>`}</section></div></div>`;
  },
  awards() {
    const a = agg(), got = S.meta.ach || {}, lv = L.levelOf(a.xp).l;
    return `<div class="wrap"><h1>${t('awards')}</h1><p>${t('a_got', { a: Object.keys(got).filter(k => got[k]).length, b: L.ACH.length })}</p><div class="ach">${L.ACH.map(x => { const v = got[x.id] ? x.goal : Math.min(x.goal, Math.floor(x.v(a))); return `<div class="${got[x.id] ? 'got' : ''}"><div class="medal">${ic(x.ic)}</div><b>${t('a_' + x.id)}</b>${got[x.id] ? `<small>${date(got[x.id])}</small>` : `<div class="bar"><i style="width:${pct(v, x.goal)}%"></i></div><small>${num(v)}/${num(x.goal)}</small>`}<small>+${x.xp} XP</small></div>`; }).join('')}</div>
<h2>${t('ranks')}</h2><ol class="ranks">${L.RANKS.map((r, i) => `<li class="${lv >= r ? 'got' : ''} ${L.rankOf(lv) === i ? 'now' : ''}"><b>${t('r' + i)}</b><small>${t('fromLvl', { n: r })}</small></li>`).join('')}</ol></div>`;
  },
  options() {
    const seg = (k, o) => `<div class="seg" role="group">${o.map(([v, l]) => `<button data-a="set" data-k="${k}" data-v="${v}" aria-pressed="${cfg(k) === v}">${l}</button>`).join('')}</div>`;
    const row = (l, c, s = '') => `<div class="opt-row"><div><b>${l}</b>${s ? `<small>${s}</small>` : ''}</div>${c}</div>`, ex = S.meta.examAt ? L.dayKey(S.meta.examAt) : '';
    return `<div class="wrap narrow"><h1>${t('options')}</h1><section class="panel">${row(t('o_lang'), seg('lang', [['kk', 'Қазақша'], ['ru', 'Русский']]), t('o_langS'))}${row(t('o_theme'), seg('theme', [['auto', t('t_auto')], ['light', t('t_light')], ['dark', t('t_dark')]]))}${row(`<label for="name">${t('o_name')}</label>`, `<input id="name" maxlength="40" placeholder="${t('o_nameP')}" value="${esc(S.meta.name || '')}">`)}</section>
<section class="panel">${row(t('count'), stepper('size', cfg('size')))}${row(t('o_goal'), stepper('goal', cfg('goal')))}${row(`<label for="examAt">${t('o_exam')}</label>`, `<input type="date" id="examAt" value="${ex}">`, t('o_examS'))}</section>
${window.claude ? '' : Acc.panel()}<section class="panel"><h2>${t('o_rem')}</h2><p>${t('o_remS')}</p><div class="row"><input type="time" id="remind" aria-label="${t('o_rem')}" value="${esc(S.meta.remind || '19:00')}">${btn(t('o_remGo'), 'ics', 'ghost', 'calendar')}</div></section>
<section class="panel"><h2>${t('o_data')}</h2><p>${t('o_' + S.store.kind)}</p><div class="row">${btn(t('o_exp'), 'export', 'ghost', 'down')}<label class="btn ghost">${ic('up')}<span>${t('o_imp')}</span><input type="file" id="restore" accept="application/json,.json"></label></div><div class="row"><a class="btn ghost" href="#materials">${ic('materials')}<span>${t('o_mat')}</span></a>${btn(t('o_reset'), 'reset', 'danger', 'trash')}</div></section><claude-share></claude-share></div>`;
  }
};
const matOpts = m => `<option value="all">${t('scopeAll')}</option>` + S.mats.map(x => {
  const T = [...new Set(S.qs.filter(q => q.m === x.id && q.t).map(q => q.t))], o = (v, l) => `<option value="${esc(v)}" ${v === m ? 'selected' : ''}>${esc(l)}</option>`;
  return T.length > 1 ? `<optgroup label="${esc(x.name)}">${o(x.id, x.name)}${T.map(s => o(x.id + '#' + s, s)).join('')}</optgroup>` : o(x.id, x.name);
}).join('');
const stale = () => S.mats.filter(m => (m.pv || 0) < PV && !['err', 'work'].includes(m.st) && !S.jobs[m.id] && !(m.mode && m.mode !== 'auto'));
const upBar = () => stale().length ? `<section class="up"><div><h2>${t('up_t')}</h2><p>${t('up_b')}</p></div>${btn(t('up_go'), 'upgrade', '', 'repeat')}</section>` : '';
const LIM = { size: [5, 100, 5], goal: [5, 300, 5] };
const stepper = (k, v) => `<div class="step"><button data-a="stp" data-k="${k}" data-d="-1" aria-label="−">−</button><output id="v-${k}">${v}</output><button data-a="stp" data-k="${k}" data-d="1" aria-label="+">+</button></div>`;
function trend() {
  const d = Array.from({ length: 30 }, (_, i) => L.addDays(L.startOfDay(), i - 29)).map((x, i) => ({ i, x, d: S.days[L.dayKey(x)] })).filter(p => p.d?.a); if (d.length < 2) return `<p>${t('s_trendN')}</p>`;
  const W = 640, H = 190, i0 = d[0].i, X = i => 34 + (i - i0) / (d.at(-1).i - i0) * (W - 70), Y = v => 14 + (100 - v) * 1.4, p = d.map(q => [X(q.i), Y(q.d.c / q.d.a * 100), Math.round(q.d.c / q.d.a * 100), q.x]);
  return `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('s_trend')}: ${p[0][2]}% → ${p.at(-1)[2]}%">${[0, 50, 100].map(v => `<path class="gr" d="M34 ${Y(v)}H${W - 20}"/><text x="28" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}<path class="ln" d="M${p.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L')}"/>${p.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="${i === p.length - 1 ? 6 : 3.5}"><title>${date(q[3])}: ${q[2]}%</title></circle>`).join('')}<text class="vl" x="${p.at(-1)[0]}" y="${p.at(-1)[1] < 34 ? p.at(-1)[1] + 24 : p.at(-1)[1] - 13}" text-anchor="end">${p.at(-1)[2]}%</text><text x="34" y="${H - 4}">${date(p[0][3])}</text><text x="${W - 20}" y="${H - 4}" text-anchor="end">${date(p.at(-1)[3])}</text></svg>`;
}
const prog = j => t(j.k || 'st_queue', j.d);
const jobsHtml = () => `<div class="jobs" id="jobs">${Object.keys(S.jobs).map(id => { const j = S.jobs[id]; return `<div class="job">${saiga('ok')}<div><b>${esc(j.name)}</b><p>${esc(prog(j))}</p><div class="bar"><i style="width:${j.d ? pct(j.d.a, j.d.b) : 4}%"></i></div></div><button class="btn sm ghost" data-a="stop" data-id="${id}">${t('stop')}</button></div>`; }).join('')}${Object.keys(S.jobs).length ? `<p class="sm">${t('unsafe')}</p>` : ''}</div>`;
function matCard(m) {
  const own = S.qs.filter(q => inMat(q, m.id)), rev = own.filter(q => q.st !== 'ok').length, done = own.filter(q => S.P[q.id]?.l >= L.LEARNED).length, noW = needW(m.id).length;
  const st = m.st === 'work' ? 'part' : m.st, warn = m.st === 'work' ? t('e_net') : m.warn ? (m.warn === 'scan' ? t('e_scan', { n: m.missing }) + ' ' + t('e_noai') : t('e_' + m.warn)) : '';
  return `<article class="mat"><div class="mh">${ic('materials')}<div><h3>${esc(m.name)}</h3><p class="sm">${date(m.at)}${m.pages ? '. ' + t('pagesN', { n: m.pages }) : ''}${m.lang ? '. ' + t('lang_' + m.lang) : ''}${m.dup ? '. ' + t('dupN', { n: m.dup }) : ''}</p></div><span class="chip ${st}">${t('st_' + st)}</span></div>
<p class="mn"><b>${t('found', { n: num(own.length) })}</b><span>${t('ready', { n: num(own.length - rev) })}</span>${rev ? `<button class="link" data-a="review" data-m="${m.id}">${ic('warn')}${t('toCheck', { n: rev })}</button>` : ''}</p><div class="bar"><i style="width:${pct(done, own.length)}%"></i></div>${warn ? `<p class="warnp">${esc(warn)}</p>` : ''}
${noW && AI.hasAI() ? `<p class="sm">${t('mkWS')} <button class="link" data-a="mkw" data-id="${m.id}">${ic('spark')}${t('mkW', { n: noW })}</button></p>` : ''}
<div class="row">${st === 'part' ? btn(t('cont'), 'cont', '', 'right', `data-id="${m.id}"`) : own.length ? btn(t('start'), 'mode', '', '', `data-m="smart" data-s="${m.id}"`) : ''}${btn(t('questions'), 'open', 'ghost', 'list', `data-m="${m.id}"`)}${btn(t('reproc'), 'reproc', 'ghost', 'repeat', `data-id="${m.id}"`)}<button class="ib" data-a="ren" data-id="${m.id}" aria-label="${t('rename')}">${ic('edit')}</button><button class="ib" data-a="delm" data-id="${m.id}" aria-label="${t('del')}">${ic('trash')}</button></div></article>`;
}
const needW = mid => S.qs.filter(q => q.st === 'ok' && inMat(q, mid) && !q.w && (q.o || []).length < 4);
function qlist() {
  const f = V.list, s = f.q.toLowerCase().trim(), r = S.qs.filter(q => inMat(q, f.m) && (!s || (q.q + ' ' + q.a).toLowerCase().includes(s)) && (f.f === 'all' || (f.f === 'rev' ? q.st !== 'ok' : f.f === 'err' ? S.P[q.id]?.e : S.P[q.id]?.l >= L.LEARNED)));
  return `<p class="sm">${tn(r.length, 'q')}</p>` + (r.length ? `<ul class="ql">${r.slice(0, f.n).map(q => `<li><button data-a="editq" data-id="${q.id}"><b>${esc(q.q)}</b>${q.st !== 'ok' ? `<span class="rv">${ic('warn')}${t('rs_' + (q.rs || 'man'))}</span>` : `<span class="yes">${ic('check')}${esc(q.a)}</span>`}</button></li>`).join('')}</ul>${r.length > f.n ? btn(t('more'), 'more', 'ghost') : ''}` : `<p>${t('nothing')}</p>`);
}
function render() { shell(); const m = $('#main'); m.innerHTML = views[V.route](); m.dataset.v = V.route; placeWalker(m); }
function route() { const h = location.hash.slice(1), r = views[h] ? h : 'home', ch = r !== V.route; V.route = r; render(); if (ch) { scrollTo(0, 0); } }

// --- правка вопроса
let E = null;
function edit(id, queue) {
  const q = id ? S.by.get(id) : { q: '', o: ['', '', '', ''], a: '', _new: 1 }; if (!q) return; E = { q, queue, o: [...(q.o || [])], a: q.a || '', noO: !(q.o || []).length }; draw();
}
function draw() {
  const { q, queue, o, a } = E, m = S.mats.find(x => x.id === q.m), k = o.indexOf(a);
  dialog(`<form id="ef"><div class="row between"><h2>${q._new ? t('addQ') : t('edit')}</h2><button type="button" class="ib" data-e="close" aria-label="${t('close')}">${ic('x')}</button></div>${queue ? `<p class="sm">${t('edLeft', { n: queue.length + 1 })}</p>` : ''}
${q.st === 'rev' ? `<p class="warnp">${t('rs_' + (q.rs || 'man'))}</p>` : ''}${q.alt ? `<button type="button" class="link" data-e="alt">${esc(t('edAlt', { a: q.alt }))}</button>` : ''}
<label>${t('edQ')}<textarea id="eq" rows="3">${esc(q.q)}</textarea></label>
${o.length ? `<fieldset><legend>${t('edO')}</legend>${o.map((x, i) => `<div class="eo"><input type="radio" name="r" id="r${i}" value="${i}" ${i === k && x ? 'checked' : ''} aria-label="${'ABCDEF'[i]}"><b>${'ABCDEF'[i]}</b><input id="o${i}" value="${esc(x)}"></div>`).join('')}${o.length < 6 ? `<button type="button" class="link" data-e="add">${ic('plus')}${t('edAdd')}</button>` : ''}</fieldset>` : `<label>${t('edA')}<input id="ea" value="${esc(a)}"></label><p class="sm">${t('edNoO')} <button type="button" class="link" data-e="opts">${ic('plus')}${t('edAdd')}</button></p>`}
<label>${t('edE')}<textarea id="ee" rows="2">${esc(q.e || '')}</textarea></label>
${q._new ? '' : `<p class="sm">${m ? esc(m.name) : ''}${q.p ? ', ' + t('page', { n: q.p }) : ''}${q.via && q.rs !== 'unverified' ? '. ' + t('via_' + q.via) : ''}${q.src === 'ocr' ? '. ' + t('ocr') : ''}</p>`}${m?.file && q.p ? `<button type="button" class="link" data-e="page">${ic('eye')}${t('openPdf')}</button><div id="pv"></div>` : ''}
<p class="warnp" id="em" hidden>${t('edNeed')}</p><div class="row end">${q._new ? '' : `<button type="button" class="btn ghost red" data-e="del">${ic('trash')}<span>${t('del')}</span></button>`}${queue?.length ? `<button type="button" class="btn ghost" data-e="skip">${t('edSkip')}</button>` : ''}<button class="btn">${queue?.length ? t('edNext') : t('save')}</button></div></form>`, 'edit');
}
const readE = () => { const q = E.q; q._d = 1; const o = E.o.map((_, i) => $('#o' + i)?.value.trim() || ''), r = $('input[name=r]:checked'); return { q: $('#eq').value.trim(), o, a: E.o.length ? (r ? o[+r.value] : '') : $('#ea').value.trim(), e: $('#ee').value.trim() }; };
const hold = () => { const v = readE(); E.q = { ...E.q, q: v.q, e: v.e }; E.o = v.o; E.a = v.a; };
function after() { const qu = E?.queue; E = null; if (qu?.length) edit(qu[0], qu.slice(1)); else { closeDlg(); render(); } }
const eact = {
  close: () => { E = null; closeDlg(); render(); }, add() { hold(); E.o.push(''); draw(); }, opts() { hold(); E.o = [E.a, '', '', '']; draw(); if (E.a) $('#r0').checked = true; },
  alt() { hold(); const i = E.o.findIndex(x => x === E.q.alt); E.a = E.q.alt; if (E.o.length && i < 0) E.o.push(E.q.alt); draw(); }, skip: after,
  async del() { const id = E.q.id, qu = E.queue; if (!await confirmDlg(t('delQ'), E.q.q, t('del'), 1)) return edit(id, qu); const q = S.by.get(id); S.store.merge(q._k, { q: { [id]: null } }); S.by.delete(id); S.qs = S.qs.filter(x => x.id !== id); E = { queue: qu }; after(); },
  async page(b) { b.disabled = true; const pv = $('#pv'), q = E.q; pv.textContent = t('p_open'); try { const R = await import('./reader.js'), pdf = await R.openPdf(await S.store.a.getFile(S.mats.find(x => x.id === q.m).file)), { c } = await R.renderPage(pdf, q.p, 1500); pv.replaceChildren(c); } catch { pv.textContent = t('e_file'); } }
};
async function saveE() {
  const v = readE(), o = [...new Set(v.o.filter(Boolean))]; if (v.q.length < 2 || !v.a || (E.o.length && o.length < 2)) { $('#em').hidden = false; return; }
  if (E.q._new) {
    const rec = { id: questionId(v.q, o), q: v.q, o, a: v.a, st: 'ok', via: 'man', ed: 1, ...(v.e ? { e: v.e } : {}) }; if (!S.by.has(rec.id)) { let mid = V.list.m === 'all' ? S.mats[0]?.id : V.list.m; await addQs(mid || 'own', [rec]); }
  } else { const q = S.by.get(E.q.id), ch = v.a !== q.a; updQ(q, { q: v.q, o, a: v.a, e: v.e || null, st: 'ok', rs: null, alt: null, ed: 1, ...(ch ? { via: 'man', w: null } : {}) }); }
  toast(t('saved')); after();
}

// --- материалы
let chain = Promise.resolve(), pend = null;
const saveMat = async (id, p) => { const k = 'materials/' + id, d = { ...(S.store.docs[k] || {}), ...p }; await S.store.put(k, d); const i = S.mats.findIndex(m => m.id === id); i >= 0 ? S.mats[i] = { id, ...d } : S.mats.unshift({ id, ...d }); };
function drawJobs() { const e = $('#jobs'); if (e) e.outerHTML = jobsHtml(); }
async function addFiles(files) {
  for (const f of files) {
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { toast(t('e_notpdf'), 'warn'); continue; }
    let buf; try { buf = await f.arrayBuffer(); } catch { toast(t('e_gen'), 'warn'); continue; }
    const b = new Uint8Array(buf); let s = ''; const st = Math.max(1, b.length / 6000 | 0); for (let i = 0; i < b.length; i += st) s += String.fromCharCode(b[i]); const h = hash(s + b.length);
    if (pend) { const p = pend; pend = null; run(p.id, buf, p.mode, f); continue; }
    const same = S.mats.find(m => m.h === h); if (same && (same.pv || 0) < PV && !S.jobs[same.id]) { run(same.id, buf, 'auto', f); continue; } if (same) { toast(t('e_same', { n: same.name }), 'warn', 5000); continue; }
    const id = 'm' + Date.now().toString(36) + (Math.random() * 1e4 | 0).toString(36);
    try { await saveMat(id, { name: f.name.replace(/\.pdf$/i, ''), at: Date.now(), h, st: 'work', size: b.length }); } catch (e) { toast(t(e.code === 'quota_exceeded' ? 'e_full' : 'e_save'), 'warn'); continue; }
    run(id, buf, 'auto', f);
  }
}
function run(id, buf, mode, file) {
  const m0 = S.mats.find(m => m.id === id); S.jobs[id] = { name: m0.name, ctl: new AbortController() }; render(); if (['materials', 'home'].includes(V.route)) $('#jobs')?.scrollIntoView({ block: 'nearest' });
  chain = chain.then(() => work(id, buf, mode, file)).catch(e => { console.error(e); }).finally(() => { delete S.jobs[id]; if (!Play.playing() && !$('#dlg').open && V.route !== 'options') render(); });
}
async function work(id, buf, mode, file) {
  const job = S.jobs[id], m = S.mats.find(x => x.id === id), touched = new Set(), fresh = new Set(), old = (m.pv || 0) < PV, cont = m.st === 'part' && m.mode === mode && !old; let added = 0, dup = 0;
  const on = (k, d) => { job.k = k; job.d = d; drawJobs(); };
  try {
    await saveMat(id, { st: 'work', mode, warn: null });
    if (file && !m.file) { if (file.size > 32 * 1048576) toast(t('e_big'), 'warn', 6000); else try { await saveMat(id, { file: await S.store.a.putFile(file) }); } catch (e) { console.warn('pdf', e); } }
    const { ingest } = await import('./ingest.js');
    const ocr = {}; for (const [k, d] of S.store.list('texts')) if (d.m === id) ocr[d.p] = d.t;
    const r = await ingest({
      buf, mid: id, mode, ocr, from: cont ? m.from || 0 : 0, signal: job.ctl.signal, on, saveOcr: (p, tx) => S.store.put(`texts/${id}-${p}`, { m: id, p, t: tx.slice(0, 60000) }),
      async saveQs(recs) {
        recs.forEach(x => touched.add(x.id)); const g = mergeInto(S.qs, recs, { mid: id, fresh, old });
        g.dups.forEach(q => { touched.add(q.id); if (q._k && q.m !== id && !q.m2?.[id]) { updQ(q, { m2: { ...q.m2, [id]: 1 } }); } }); dup += g.dups.filter(q => q.m !== id).length;
        g.upd.forEach(q => updQ(q, strip(q))); await addQs(id, g.add); added += g.add.length;
      }
    });
    // после полной повторной обработки убираем обломки прошлого разбора, кроме правок и того, что уже учили
    if (r.complete && touched.size && !cont) for (const q of S.qs.filter(q => q.m === id && !touched.has(q.id) && !q.ed && (old || q.st !== 'ok' || !S.P[q.id]?.t))) {
      const p = S.P[q.id];
      if (p?.t) { // ответы на старую, криво вырезанную версию вопроса засчитываются новой
        const a = norm(q.q), b = norm(q.a), n = b && S.qs.find(x => x.m === id && x !== q && touched.has(x.id) && !S.P[x.id]?.t && a.endsWith(norm(x.q)) && norm(x.a).startsWith(b)); if (n) saveP(n.id, { ...p });
      } S.store.merge(q._k, { q: { [q.id]: null } }); S.by.delete(q.id); S.qs = S.qs.filter(x => x !== q); }
    await saveMat(id, { st: r.partial ? 'part' : S.qs.some(q => inMat(q, id)) ? 'done' : 'err', pages: r.pages, lang: r.lang || null, warn: r.warn || null, missing: r.missing || null, from: r.from || 0, dup, pv: PV });
    const okN = S.qs.filter(q => inMat(q, id) && q.st === 'ok').length; if (V.scope.startsWith(id)) V.scope = 'all';
    toast(`${m.name}: ${old && m.pages ? t('doneN', { n: okN }) : t('addedN', { n: added })}`, added || okN ? 'check' : 'warn', 5000);
  } catch (e) {
    const c = e?.code; console.warn('ingest', e);
    const w = c === 'pass' ? 'pass' : c === 'pdf' ? 'pdf' : c === 'cancelled' ? 'stop' : c === 'rate_limited' ? 'limit' : c === 'quota_exceeded' ? 'full' : /not_granted|sampling|disabled/.test(c || '') ? 'noai' : 'net';
    try { await saveMat(id, { st: ['pass', 'pdf'].includes(w) ? 'err' : 'part', warn: w }); } catch { /* уже показано */ } toast(t('e_' + w), 'warn', 6000);
  }
}
async function reprocess(id, mode) {
  const m = S.mats.find(x => x.id === id); let buf = null; if (m.file) try { buf = await S.store.a.getFile(m.file); } catch { /* файла нет */ }
  if (buf) run(id, buf, mode); else { pend = { id, mode }; toast(t('e_file'), 'warn', 5000); $('#pick').click(); }
}

// --- действия
const A = {
  pick: () => $('#pick').click(), demo: () => Play.start('demo'), resume: () => Play.resume(),
  mode(d) { const scope = d.s || (V.route === 'learn' ? V.scope : 'all'); if (d.m === 'exam') return examDlg(scope); Play.start(d.m, { scope }); },
  set(d) { setMeta({ [d.k]: d.v }); setLang(cfg('lang')); look(); render(); },
  stp(d) { const [lo, hi, st] = LIM[d.k], v = Math.max(lo, Math.min(hi, cfg(d.k) + st * d.d)); setMeta({ [d.k]: v }); $('#v-' + d.k).textContent = v; },
  act(d) { V.act = +d.n; render(); }, more() { V.list.n += 60; $('#qlist').innerHTML = qlist(); },
  flt(d) { V.list.f = d.f; V.list.n = 40; render(); }, open(d) { V.list = { m: d.m, f: 'all', q: '', n: 40 }; location.hash = 'questions'; },
  review(d) { const l = toReview(d.m).map(q => q.id); if (l.length) edit(l[0], l.slice(1)); }, editq: d => edit(d.id), addq: () => edit(null),
  upgrade() { stale().forEach(m => reprocess(m.id, 'auto')); }, stop(d) { S.jobs[d.id]?.ctl.abort(); }, cont(d) { const m = S.mats.find(x => x.id === d.id); reprocess(d.id, m.mode || 'auto'); },
  async mkw(d, b) {
    b.disabled = true; const l = needW(d.id), ctl = new AbortController(); S.jobs['w' + d.id] = { name: S.mats.find(m => m.id === d.id).name, ctl }; const j = S.jobs['w' + d.id];
    try { for (let i = 0; i < l.length; i += 25) { j.k = 'p_dis'; j.d = { a: i, b: l.length }; drawJobs(); (await AI.aiDistractors(l.slice(i, i + 25), ctl.signal)).forEach((w, id) => { const q = S.by.get(id); if (q) updQ(q, { w }); }); } toast(t('saved')); }
    catch (e) { if (e.code !== 'cancelled') toast(t(e.code === 'rate_limited' ? 'e_limit' : AI.hasAI() ? 'e_net' : 'e_noai'), 'warn', 5000); }
    delete S.jobs['w' + d.id]; if (!Play.playing()) render();
  },
  reproc(d) {
    const v = AI.hasAI(), o = (m, k, off) => off && !window.claude ? '' : `<button class="pickm" data-m="${m}" ${off ? 'disabled' : ''}><b>${t(k)}</b><small>${t(k + 'S')}</small></button>`;
    const e = dialog(`<h2>${t('rp_t')}</h2><p>${t('rp_b')}</p>${o('auto', 'rp_auto')}${o('ai', 'rp_ai', !v)}${o('vision', 'rp_vis', !AI.hasVision())}<p class="sm">${v ? t('rp_cost') : t('e_noai')}</p><div class="row end"><button class="btn ghost" data-m="">${t('cancel')}</button></div>`);
    e.onclick = x => { const b = x.target.closest('[data-m]'); if (!b) return; e.onclick = null; closeDlg(); if (b.dataset.m) reprocess(d.id, b.dataset.m); };
  },
  ren(d) { const m = S.mats.find(x => x.id === d.id), e = dialog(`<form><label>${t('rename')}<input id="nm" maxlength="120" value="${esc(m.name)}"></label><div class="row end"><button class="btn">${t('save')}</button></div></form>`); $('form', e).onsubmit = async x => { x.preventDefault(); const v = $('#nm').value.trim(); closeDlg(); if (v) { await saveMat(d.id, { name: v }).catch(() => toast(t('e_save'), 'warn')); render(); } }; },
  async delm(d) {
    const m = S.mats.find(x => x.id === d.id), own = S.qs.filter(q => q.m === d.id), other = q => Object.keys(q.m2 || {}).find(k => k !== d.id && S.mats.some(x => x.id === k)), move = own.filter(other);
    if (!await confirmDlg(t('delM', { n: m.name }), t('delMB', { k: tn(own.length - move.length, 'q') }), t('del'), 1)) return;
    try {
      const by = {}; move.forEach(q => (by[other(q)] ||= []).push(strip(q))); own.forEach(q => S.by.delete(q.id)); S.qs = S.qs.filter(q => q.m !== d.id);
      for (const k in by) await addQs(k, by[k]);
      for (const c of ['questions', 'texts']) for (const [k, x] of S.store.list(c)) if (x.m === d.id) await S.store.del(c + '/' + k);
      if (m.file) await S.store.a.delFile(m.file).catch(() => {}); await S.store.del('materials/' + d.id);
    } catch { toast(t('e_save'), 'warn'); } if (V.scope.startsWith(d.id)) V.scope = 'all'; index(); render();
  },
  async reset() {
    if (!await confirmDlg(t('resetT'), t('resetB'), t('o_reset'), 1)) return;
    try { await S.store.flush(); for (const c of ['progress', 'history']) for (const [k] of S.store.list(c)) await S.store.del(c + '/' + k); const { ach, r, combo, pos, ...rest } = S.store.docs.meta || {}; await S.store.put('meta', rest); localStorage.removeItem('ent-session'); toast(t('resetOk')); } catch { toast(t('e_save'), 'warn'); } index(); render();
  },
  ics() {
    const v = $('#remind').value || '19:00', d = L.dayKey().replace(/-/g, ''), e = (S.meta.examAt ? ';UNTIL=' + L.dayKey(S.meta.examAt).replace(/-/g, '') + 'T235900' : ''); setMeta({ remind: v });
    save('akoquiz-reminder.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Akoquiz//KZ', 'BEGIN:VEVENT', `UID:ent-quiz-daily-${Date.now()}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${d}T${v.replace(':', '')}00`, 'DURATION:PT20M', 'RRULE:FREQ=DAILY' + e, 'SUMMARY:' + t('remT'), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t('remT'), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'), 'text/calendar', t('o_remSm'));
  },
  export() { save(`akoquiz-${L.dayKey()}.json`, JSON.stringify({ app: 'ent-quiz', v: 1, docs: S.store.docs }), 'application/json'); }
};
async function save(filename, data, type, msg) {
  try { const D = window.claude?.use ? await claude.use('downloads') : null; if (D) { await D.save({ filename, data }); toast(msg || t('saved'), 'check', 5000); return; } if (window.claude?.use) throw 0; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = filename; a.click(); toast(msg || t('saved'), 'check', 5000); }
  catch (e) { if (e?.code !== 'declined') toast(t('e_gen'), 'warn'); }
}
async function restore(f) {
  let j; try { j = JSON.parse(await f.text()); if (j.app !== 'ent-quiz') throw 0; } catch { return toast(t('impBad'), 'warn'); }
  try { let n = 0; await S.store.flush(); for (const k in j.docs) { if (!/^(meta|(materials|questions|progress|history|texts)\/[\w-]+)$/.test(k) || typeof j.docs[k] !== 'object') continue; const d = j.docs[k]; if (k.startsWith('materials/') && !S.store.docs[k]) d.file = null; if (k.startsWith('questions/')) n += Object.values(d.q || {}).filter(Boolean).length; await S.store.put(k, d); } index(); setLang(cfg('lang')); look(); render(); toast(t('impOk', { n })); } catch { toast(t('e_save'), 'warn'); }
}
function examDlg(scope) {
  const max = active(scope).length; if (!max) return toast(t('noQ'), 'warn'); let n = Math.min(max, 120), m = Math.max(5, n * 2);
  const ns = [...new Set([20, 40, 60, 120, max].filter(x => x <= max).sort((a, b) => a - b))].slice(-5);
  const e = dialog(`<h2>${t('exSet')}</h2><p>${t('exInfo')}</p><p><b>${t('exN')}</b></p><div class="seg" id="xn">${ns.map(x => `<button data-x="${x}" aria-pressed="${x === n}">${x}</button>`).join('')}</div><label>${t('exT')}<input type="number" id="xt" min="1" max="600" inputmode="numeric" value="${m}"></label><div class="row end"><button class="btn ghost" data-x="no">${t('cancel')}</button><button class="btn" data-x="go">${t('exGo')}</button></div>`);
  e.onclick = x => { const b = x.target.closest('[data-x]')?.dataset.x; if (!b) return; if (b === 'no' || b === 'go') { const mm = Math.max(1, Math.min(600, +$('#xt').value || m)); e.onclick = null; closeDlg(); if (b === 'go') Play.start('exam', { scope, count: n, minutes: mm }); } else { n = +b; $('#xt').value = Math.max(5, n * 2); document.querySelectorAll('#xn button').forEach(k => k.setAttribute('aria-pressed', k.dataset.x === b)); } };
}

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](b.dataset, b); const x = e.target.closest('[data-e]'); if (x && E) eact[x.dataset.e](x); });
Object.assign(A, Acc.actions);
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'acf') return Acc.submit(e.target); if (e.target.id === 'ef') saveE(); });
document.addEventListener('input', e => { if (e.target.id === 'find') { V.list.q = e.target.value; V.list.n = 40; $('#qlist').innerHTML = qlist(); } });
document.addEventListener('change', e => {
  const x = e.target;
  if (x.id === 'files' || x.id === 'pick') { addFiles([...x.files]); x.value = ''; } else if (x.id === 'scope') { V.scope = x.value; render(); } else if (x.id === 'name') setMeta({ name: x.value.trim() });
  else if (x.id === 'examAt') setMeta({ examAt: x.value ? +new Date(x.value + 'T00:00') : null }); else if (x.id === 'remind') setMeta({ remind: x.value }); else if (x.id === 'restore' && x.files[0]) { restore(x.files[0]); x.value = ''; }
});
$('#pick').addEventListener('cancel', () => { pend = null; });
$('#dlg').addEventListener('cancel', () => { E = null; });
for (const ev of ['dragover', 'drop']) document.addEventListener(ev, e => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); $('#drop')?.classList.toggle('over', ev === 'dragover'); if (ev === 'drop') { if (!Play.playing()) { location.hash = 'materials'; addFiles([...e.dataTransfer.files]); } } });
addEventListener('beforeunload', e => { if (Object.keys(S.jobs).length) e.preventDefault(); });
let hid = 0; document.addEventListener('visibilitychange', async () => {        // вернулись с другого устройства — подтянуть свежее
  if (document.hidden) { hid = Date.now(); return; } if (!S.store || !['cloud', 'sync'].includes(S.store.kind) || Date.now() - hid < 6e4 || Play.playing() || $('#dlg').open || Object.keys(S.jobs).length || Object.keys(S.store.queue).length || S.store.busy) return;
  try { await S.store.reload(); if (Play.playing() || $('#dlg').open) return index(); index(); setLang(cfg('lang')); look(); render(); } catch { /* остаёмся на прежних данных */ }
});

async function main() {
  try { const l = JSON.parse(localStorage.getItem('ent-look')); if (l) { setLang(l.lang); if (l.theme !== 'auto') document.documentElement.dataset.app = l.theme; } } catch { /* первый запуск */ }
  $('#main').innerHTML = `<div class="load">${saiga('sleep', 'mid')}<p>${t('loading')}</p></div>`;
  try { await boot(); } catch (e) { console.warn(e); $('#main').innerHTML = `<div class="load">${saiga('sad', 'mid')}<p>${t('loadErr')}</p><button class="btn" id="again">${t('retry')}</button></div>`; $('#again').onclick = main; return; }
  look(); S.store.onstate = st => { sync(); if (st === 'full') toast(t('e_full'), 'warn', 6000); };
  Play.setExit(render); addEventListener('hashchange', route); route(); if (S.store.kind === 'memory') toast(t('o_memory'), 'warn', 8000);
  Acc.init(S.store.link, render);
  AI.initAI().then(ok => { if (ok && ['materials'].includes(V.route) && !$('#dlg').open) render(); });
}
main();
