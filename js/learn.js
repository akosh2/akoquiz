// Память и игра: интервальное повторение, подбор вопросов, варианты ответа, XP, уровни, достижения.
import { norm } from './parse.js';
export const DAY = 864e5;
export const dayKey = (d = new Date()) => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return +d; };

// Уровни освоения 0…7 и пауза до следующего показа, в днях
export const GAPS = [0, 1, 3, 7, 14, 30, 60, 90];
export const LEARNED = 3;
// Запись прогресса: c верно, w неверно, t последний ответ, l уровень, d когда повторить, s верных подряд, e в списке ошибок
export function review(p, ok, now, examAt) {
  p = p ? { ...p } : { c: 0, w: 0, t: 0, l: 0, d: 0, s: 0, e: 0 };
  const due = !p.t || p.d <= now;
  if (ok) {
    p.c++; p.s++;
    if (due) {
      p.l = Math.min(GAPS.length - 1, p.l + 1);
      let at = addDays(startOfDay(now), GAPS[p.l]);
      if (examAt && examAt > now && at >= examAt) at = Math.max(addDays(startOfDay(now), 1), addDays(startOfDay(examAt), -2)); // успеть повторить до экзамена
      p.d = at;
    }
    if (p.e && p.s >= 2) p.e = 0;
  } else { p.w++; p.s = 0; p.e = 1; p.l = Math.max(0, p.l - 2); p.d = now; }
  p.t = now; return p;
}

export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hard = p => p ? p.w / (p.c + p.w + 1) : 0;

export function pick(mode, qs, P, { count, now = Date.now(), newSince = 0, lastId = null }) {
  const pr = q => P[q.id], seen = q => pr(q)?.t, due = q => seen(q) && pr(q).d <= now;
  const errs = shuffle(qs.filter(q => pr(q)?.e)), dues = shuffle(qs.filter(q => due(q) && !pr(q).e)).sort((a, b) => pr(a).l - pr(b).l), fresh = qs.filter(q => !seen(q));
  const take = (...lists) => { const s = new Set(), out = []; for (const l of lists) for (const q of l) if (!s.has(q.id) && out.length < count) { s.add(q.id); out.push(q); } return out; };
  switch (mode) {
    case 'smart': return take(errs.slice(0, Math.ceil(count * 0.4)), dues.slice(0, Math.ceil(count * 0.6)), shuffle(fresh.slice(0, count * 3)), dues, errs, shuffle(qs));
    case 'daily': return shuffle(take(errs.slice(0, Math.ceil(count * 0.2)), dues.slice(0, Math.ceil(count * 0.3)), shuffle(qs)));
    case 'due': return take(errs, dues);
    case 'errors': return take(errs);
    case 'hard': return take(qs.filter(q => pr(q)?.w > 0).sort((a, b) => hard(pr(b)) - hard(pr(a)) || pr(b).w - pr(a).w));
    case 'new': return take(shuffle(qs.filter(q => !seen(q) && q.at >= newSince)));
    case 'exam': return take(shuffle(qs));
    case 'marathon': return take(shuffle([...errs, ...dues]), shuffle(fresh), shuffle(qs.filter(q => q.id !== lastId)));
    case 'all': return qs;
  }
  return [];
}

// --- четыре варианта
const kind = s => { const t = s.trim(); if (/^\D{0,3}\d{3,4}\D{0,8}$/.test(t)) return 'year'; if (/^[-+]?\d+([.,]\d+)?\s*%?$/.test(t)) return 'num'; if (/б\.\s?з\.|ғасыр|мыңжылд|\d\S*\s+жыл|жылдар|(^|\s)век/i.test(t)) return 'era'; if (/\d/.test(t)) return 'mix'; return t.split(/\s+/).length < 5 ? 'short' : 'long'; };
// О чём вопрос: чтобы к учёному подбирались учёные, к местности — местности
const TYPES = [
  ['person', /\p{Lu}\.\s?\p{Lu}/u, /(автор|тарихшы|патша|импера|қолбас|елші|көсем|тұлға|ғалым|жауынг|жазған|жазды|жазад|историк|учёны|учены|царь|хан|писат)\S*$/],
  ['culture', /(мәдениет|культур)\S*$/i, /(мәдениет|культур)\S*$/],
  ['place', /қазақстан|сібір|(^|\s)азия|орал(?!ды)|алтай|кавказ|жетісу|ферғана|өзен|теңіз|алқаб|дала(сы)?$|шегара|моңғолия|казахстан|сибир|река|море|озеро/i, /(аймақ|аумақ|өңір|жерле|теңіз|өзен|көлде|қоныс|қала|облыс|мемлек|орталы|регион|город|област|место|страна)\S*$/],
  ['work', /шаруашылы|кәсіп|егіншілік|аңшылық|балық аулау|хозяйств|земледел|скотовод/i, /(шаруаш|кәсіп|өнім)\S*$/],
  ['people', /^[\p{L}-]+(тар|тер|лар|лер|дар|дер)( [\p{L}]+)?$/iu, /(тайпа|халық|топтар|атады|племя|народ)\S*$/]
];
const typeOf = q => { const a = q.a.trim(), t = (q.q || '').toLowerCase().replace(/[\s:?.»"”]+$/, ''); return (TYPES.find(x => x[1].test(a)) || TYPES.find(x => x[2].test(t)) || [''])[0]; };
const STOP = new Set(['және', 'мен', 'бен', 'пен', 'или']);
const stems = s => new Set(norm(s).split(/[\s-]+/).filter(w => w.length > 1 && !STOP.has(w)).map(w => w.slice(0, 5)));
// «Қола» и «Қола дәуірі», «Федоров мәдениеті» и «Федоров» — по сути один ответ, рядом их ставить нельзя
const alike = (a, b) => { const n = Math.min(a.size, b.size); if (!n) return false; let k = 0; a.forEach(x => b.has(x) && k++); return k === n || (n > 2 && k / n > 0.7); };
const tail = s => (norm(s).split(/[\s-]+/).pop() || '').slice(0, 5);
export function wrongFor(q, pool) {
  const used = new Set([norm(q.a)]), out = [], bad = [stems(q.a), ...(q.x || []).map(stems)], nq = norm(q.q);
  const add = (t, strict) => { const n = norm(t); if (!n || used.has(n) || out.length >= 3) return; if (strict) { const s = stems(t); if (bad.some(b => alike(b, s))) return; bad.push(s); } used.add(n); out.push(t); };
  shuffle((q.o || []).filter(t => norm(t) !== norm(q.a))).forEach(t => add(t));
  (q.w || []).forEach(t => add(t));
  if (out.length < 3) {
    const k = kind(q.a), len = q.a.length, m = q.a.match(/\d+/), ty = typeOf(q), hq = tail(q.q), ha = tail(q.a);
    // ответы других вопросов материала: ближе те, где спрашивают о том же («…мәдениет:», «…тайпа:»), и похожие по виду и длине
    const c = pool.filter(x => x.id !== q.id && x.a && x.m === q.m && norm(x.q) !== nq && (kind(x.a) === k || (!['year', 'num', 'era'].includes(k) && tail(x.q) === hq && !['year', 'num', 'era'].includes(kind(x.a)))))
      .map(x => ({ t: x.a, s: Math.abs(x.a.length - len) / (len + 8) - (hq && tail(x.q) === hq ? 0.9 : 0) - (ha && tail(x.a) === ha ? 0.45 : 0) + ((y => ty === y ? (ty ? -0.6 : -0.2) : 0.9)(typeOf(x))) - (q.t && x.t === q.t ? 0.15 : 0) + Math.random() * 0.35 })).sort((a, b) => a.s - b.s);
    if (k === 'year' || k === 'num') {
      c.filter(x => k !== 'year' || Math.abs(parseInt(x.t.match(/\d+/)) - +m[0]) < 120).slice(0, 2).forEach(x => add(x.t));
      const v = +m[0], st = k === 'year' ? [1, 2, 3, 5, 10, 12, 20] : v < 10 ? [1, 2, 3, 4] : [1, 2, 5, 10, Math.round(v * 0.1) || 1];
      if (!/[.,]\d/.test(q.a)) for (const d of shuffle(st.flatMap(x => [x, -x]))) if (v + d > 0) add(q.a.replace(/\d+/, v + d));
    }
    c.forEach(x => add(x.t, true));
    shuffle(pool.filter(x => x.id !== q.id && x.a && norm(x.q) !== nq && x.a.length < len * 4 + 20)).slice(0, 60).forEach(x => add(x.a, true));
  }
  return out;
}
export const choices = (q, pool) => shuffle([q.a, ...wrongFor(q, pool)]);

// --- XP и уровни
export const levelXp = l => 50 * l * (l - 1);           // порог уровня: 0, 100, 300, 600, 1000…
export function levelOf(xp) { let l = 1; while (levelXp(l + 1) <= xp) l++; return { l, from: levelXp(l), to: levelXp(l + 1) }; }
export const RANKS = [1, 3, 6, 10, 15, 20, 30];
export const rankOf = l => RANKS.filter(r => r <= l).length - 1;
export function streakOf(days, now = Date.now()) {
  let d = startOfDay(now), n = 0; const has = t => days[dayKey(t)]?.a > 0;
  if (!has(d)) d = addDays(d, -1);
  while (has(d)) { n++; d = addDays(d, -1); } return n;
}
export const bestStreak = days => { const k = Object.keys(days).filter(k => days[k]?.a > 0).sort(); let b = 0, c = 0, prev = null; for (const x of k) { const t = +new Date(x + 'T12:00'); c = prev && Math.round((t - prev) / DAY) === 1 ? c + 1 : 1; b = Math.max(b, c); prev = t; } return b; };

export const ACH = [
  { id: 'q10', ic: 'flag', xp: 20, goal: 10, v: s => s.answered }, { id: 'c100', ic: 'check', xp: 50, goal: 100, v: s => s.correct },
  { id: 'c1000', ic: 'star', xp: 200, goal: 1000, v: s => s.correct }, { id: 's7', ic: 'flame', xp: 70, goal: 7, v: s => s.best },
  { id: 's30', ic: 'flame', xp: 300, goal: 30, v: s => s.best }, { id: 'd30', ic: 'calendar', xp: 150, goal: 30, v: s => s.days },
  { id: 'l50', ic: 'book', xp: 60, goal: 50, v: s => s.learned }, { id: 'l500', ic: 'book', xp: 400, goal: 500, v: s => s.learned },
  { id: 'p90', ic: 'target', xp: 100, goal: 90, v: s => s.last100 >= 100 ? s.last100acc : 0 }, { id: 'combo20', ic: 'bolt', xp: 60, goal: 20, v: s => s.combo },
  { id: 'exam1', ic: 'clock', xp: 50, goal: 1, v: s => s.exams }, { id: 'exam80', ic: 'trophy', xp: 150, goal: 80, v: s => s.examBest },
  { id: 'half', ic: 'mountain', xp: 200, goal: 50, v: s => s.mastery }, { id: 'full', ic: 'trophy', xp: 1000, goal: 100, v: s => s.mastery }
];
// Три задания на день: одинаковы на всех устройствах, зависят только от даты
export function quests(day, goal) {
  const all = [{ id: 'goal', goal, xp: 30, v: d => d.a || 0 }];
  const pool = [{ id: 'right', goal: 15, xp: 20, v: d => d.c || 0 }, { id: 'combo', goal: 7, xp: 20, v: d => d.k || 0 }, { id: 'fix', goal: 5, xp: 25, v: d => d.f || 0 }, { id: 'time', goal: 10, xp: 20, v: d => Math.floor((d.s || 0) / 60) }, { id: 'daily', goal: 1, xp: 25, v: d => d.dt || 0 }];
  const n = +day.replace(/-/g, ''), i = n % 5; return [...all, pool[i], pool[(i + 1 + (n % 3)) % 5 === i ? (i + 1) % 5 : (i + 1 + (n % 3)) % 5]];
}
