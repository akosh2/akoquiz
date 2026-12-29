// Разбор текста PDF в вопросы. Чистые функции без DOM: работают и в браузере, и в Node.
// Правило: ответ берётся только из материала. Если его нет — вопрос уходит на проверку.

const LAB = 'A-FАБВГДЕСa-fабвгдес';
const FOLD = { А: 'A', В: 'B', С: 'C', Е: 'E', Д: 'D' };
const SEQS = [['A', 'B', 'C', 'D', 'E', 'F'], ['A', 'Б', 'B', 'Г', 'D', 'E']];
export const foldLabel = c => { c = c.toUpperCase(); return FOLD[c] || c; };

const LOOK = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', i: 'і', k: 'к', h: 'һ', t: 'т', m: 'м' };
export function norm(s) {
  return String(s || '').normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
    .replace(/[–—−‐‑]/g, '-').replace(/[\s"'`«»„“”‘’?!:;,…()\[\]|]+/g, ' ').trim().replace(/\.+$/, '')
    .replace(/\S+/g, w => /[а-яәғқңөұүһі]/.test(w) ? w.replace(/[aceopxyikhtm]/g, c => LOOK[c]) : w).trim();
}
export function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
// id зависит только от содержания: повторная загрузка находит тот же вопрос и его прогресс
export const questionId = (q, opts) => 'q' + hash(norm(q) + '|' + (opts || []).map(norm).sort().join('|'));

export function detectLang(t) {
  const cyr = (t.match(/[а-яёәғқңөұүһі]/gi) || []).length, kk = (t.match(/[әғқңөұүһі]/gi) || []).length;
  if (cyr < 20) return (t.match(/[a-z]/gi) || []).length > 40 ? 'other' : 'ru';
  return kk / cyr > 0.03 ? 'kk' : 'ru';
}

const clean = s => s.replace(/(\p{L})[-\u00ad]\n\s*(\p{Ll})/gu, '$1$2').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();
const HEAD = /^\s*(?:(?:вариант|нұсқа)\s*№?\s*\d*|\d+\s*[-–]?\s*(?:нұсқа|вариант))\s*[.:]?\s*$/i;
const KEYHEAD = /^\s*(?:ключи?|ответы?|правильные ответы|жауаптары?|дұрыс жауаптар\S*|кілт\S*|жауаптар кілті|answers?)\s*(?:к тестам?|тестам?)?\s*[:.]?\s*$/i;
const ANS_SRC = '(?:правильн\\S*\\s+ответ\\p{L}*|верн\\S*\\s+ответ\\p{L}*|дұрыс\\s+жауа\\p{L}*|жауа[бп]\\p{L}*|ответ\\p{L}*|answer|кілт\\p{L}*)';
const EXPL = /(?:^|\s)(?:объяснение|пояснение|комментарий|решение|түсіндірме\p{L}*|түсініктеме\p{L}*|шешуі)\s*[:–—-]\s*/iu;

// --- Ключ ответов: «1-A 2-C …», построчно «1. A» или таблица «числа / буквы»
export function extractKey(lines) {
  const used = new Set(), groups = []; let cur = null;
  const pair = new RegExp(`(\\d{1,4})\\s*[-–—.):]?\\s*([${LAB}])(?=[\\s,;.|)]|$)`, 'g');
  const add = (n, l) => { if (!cur || cur.has(n) || (n === 1 && cur.size > 2)) groups.push(cur = new Map()); cur.set(n, foldLabel(l)); };
  const single = new RegExp(`^\\s*(\\d{1,4})\\s*[-–—.):]?\\s*([${LAB}])\\s*[).]?\\s*$`);
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].t;
    const m = [...t.matchAll(pair)];
    if (m.length >= 3 && m.reduce((s, x) => s + x[0].length, 0) > t.replace(/[\s,;.|]+/g, ' ').length * 0.6) {
      m.forEach(x => add(+x[1], x[2])); used.add(i); continue;
    }
    if (single.test(t)) {
      let j = i; while (j < lines.length && single.test(lines[j].t)) j++;
      if (j - i >= 4) { for (let k = i; k < j; k++) { const x = lines[k].t.match(single); add(+x[1], x[2]); used.add(k); } i = j - 1; continue; }
    }
    const nums = t.trim().split(/[\s|]+/);
    if (nums.length >= 4 && nums.every(x => /^\d{1,4}\.?$/.test(x)) && +nums[1] === parseInt(nums[0]) + 1 && lines[i + 1]) {
      const ls = lines[i + 1].t.trim().split(/[\s|]+/);
      if (ls.length === nums.length && ls.every(x => new RegExp(`^[${LAB}]$`).test(x))) {
        nums.forEach((n, k) => add(parseInt(n), ls[k])); used.add(i); used.add(i + 1); i++;
      }
    }
  }
  const total = groups.reduce((s, g) => s + g.size, 0);
  if (total < 4) return { lines, groups: [], keyText: '' };
  return {
    lines: lines.filter((l, i) => !used.has(i) && !KEYHEAD.test(l.t)), groups,
    keyText: groups.map(g => [...g].map(([n, l]) => n + '-' + l).join(' ')).join('\n')
  };
}

function findOptions(txt) {
  for (const [sep, min] of [['\\)', 2], ['\\.', 3]]) {
    const re = new RegExp(`(^|[\\s;,])((?:[+*✓✔]\\s*)?)([${LAB}])\\s*${sep}\\s*(?=\\S)`, 'g'), c = []; let m;
    while ((m = re.exec(txt))) { c.push({ pos: m.index + m[1].length, end: re.lastIndex, l: foldLabel(m[3]), mk: !!m[2] }); re.lastIndex = m.index + m[0].length - (/\s$/.test(m[0]) ? 1 : 0); }
    let best = [];
    for (const seq of SEQS) for (let i = 0; i < c.length; i++) {
      if (c[i].l !== 'A') continue;
      const run = [c[i]];
      for (let j = i + 1; j < c.length && run.length < 6; j++) if (c[j].l === seq[run.length]) run.push(c[j]);
      if (run.length > best.length) best = run;
    }
    if (best.length >= min) return best;
  }
  return [];
}

function letters(s, opts) {
  const multi = s.match(new RegExp(`^\\s*([${LAB}])\\s*\\)?(?:\\s*[,;/+]\\s*|\\s+(?:и|және)\\s+)([${LAB}])(?=[\\s).,;/+]|$)`, 'i')) || s.match(/^\s*[A-F]{2,4}\s*[.;]?\s*$/);
  if (multi) return 'multi';
  const m = s.match(new RegExp(`^\\s*([${LAB}])\\s*(?=[).:;,–-]|\\s|$)`));
  if (!m) return -1;
  return opts.findIndex(o => o.l === foldLabel(m[1]));
}

export function parseBlock(txt, base = 0) {
  const r = { q: '', o: [], ai: -1, at: '', e: '', rs: '', via: '' };
  let body = txt;
  const ex = body.match(EXPL);
  if (ex && ex.index > 5) { r.e = clean(body.slice(ex.index + ex[0].length)); body = body.slice(0, ex.index); }
  const opts = findOptions(body), from = opts.length ? opts[0].pos : 0;
  let ansTxt = null, end = body.length;
  const re = new RegExp(`(^|\\s)${ANS_SRC}\\s*(?:[:–—=-]\\s*|(?=\\s[${LAB}](?:[\\s).,;]|$)))`, 'giu');
  re.lastIndex = from; let m, last = null;
  while ((m = re.exec(body))) { if (body.slice(m.index + m[0].length).trim() && (opts.length || m.index > 3)) last = { i: m.index, e: m.index + m[0].length }; if (m[0] === '') re.lastIndex++; }
  if (last) { ansTxt = clean(body.slice(last.e)); end = last.i; }
  if (opts.length) {
    r.q = clean(body.slice(0, opts[0].pos));
    r.o = opts.map((o, i) => {
      const b = i + 1 < opts.length ? opts[i + 1].pos : Math.max(end, o.end);
      let t = clean(body.slice(o.end, b)).replace(/[;,]$/, ''), mk = o.mk, tail = false;
      const w = t.match(/\s*\((?:дұрыс|верно|правильн\p{L}*|\+|✓)\)\s*$/iu) || t.match(/\s*[✓✔]\s*$/);
      if (w) { t = t.slice(0, w.index); mk = true; } else if (/\s[+*]$/.test(t)) tail = true;
      return { t, l: o.l, a: base + o.end, b: base + b, mk, tail };
    }).filter(o => o.t);
    if (!r.o.some(o => o.mk) && r.o.filter(o => o.tail).length === 1) r.o.forEach(o => { if (o.tail) { o.mk = true; o.t = o.t.replace(/\s[+*]$/, ''); } });
    const mk = r.o.filter(o => o.mk);
    if (ansTxt) {
      const n = norm(ansTxt), k = r.o.findIndex(o => norm(o.t) === n), L = k >= 0 ? k : letters(ansTxt, r.o);
      if (L === 'multi') r.rs = 'multi'; else if (L >= 0) { r.ai = L; r.via = 'text'; } else r.rs = 'nomatch';
    } else if (mk.length === 1) { r.ai = r.o.indexOf(mk[0]); r.via = 'mark'; } else if (mk.length > 1) r.rs = 'multi';
    if (r.ai >= 0) r.at = r.o[r.ai].t;
  } else if (ansTxt) { r.q = clean(body.slice(0, end)); r.at = ansTxt; r.via = 'text'; }
  else {
    const t = clean(body), tab = body.split('\t').map(clean).filter(Boolean), qm = t.match(/^(.{6,}?\?)\s*[–—:-]?\s*(\S.*)$/), d = [...t.matchAll(/\s[–—-]\s/g)];
    if (tab.length === 2) { r.q = tab[0]; r.at = tab[1]; r.via = 'table'; }
    else if (qm && !/\?\s*$/.test(t)) { r.q = qm[1]; r.at = qm[2]; r.via = 'line'; }
    else if (d.length && !/\?\s*$/.test(t)) { const x = d[d.length - 1]; r.q = t.slice(0, x.index); r.at = t.slice(x.index + x[0].length); r.via = 'line'; if (d.length > 1) r.rs = 'split'; }
    else r.q = t;
  }
  if (!r.at && !r.rs) r.rs = 'noans';
  return r;
}

const STYLES = {
  w: l => l.match(/^\s*(?:вопрос|сұрақ|задание|тапсырма)\s*№?\s*(\d{1,4})\s*[.:)]?\s*(.*)$/is) || l.match(/^\s*(\d{1,4})\s*[-–]?\s*(?:сұрақ|вопрос)\s*[.:)]?\s*(.*)$/is),
  d: l => l.match(/^\s*№?\s*(\d{1,4})\s*\.(?!\d)\s*(.*)$/s),
  p: l => l.match(/^\s*№?\s*(\d{1,4})\s*\)\s*(.*)$/s),
  s: l => l.match(/^\s*№?\s*(\d{1,4})[\s\t]+(\S.*)$/s)
};
function starts(lines, style) {
  const c = [];
  lines.forEach((l, i) => { const m = STYLES[style](l.t); if (m) c.push({ i, n: +m[1], skip: l.t.length - m[2].length }); });
  let f = c.slice(0, 10).findIndex(x => x.n === 1);
  if (f < 0) f = c.findIndex((x, k) => c.slice(k + 1, k + 12).some(y => y.n === x.n + 1));
  if (f < 0) return c.length === 1 && style !== 's' ? [{ ...c[0], g: 0 }] : [];
  const out = [{ ...c[f], g: 0 }]; let prev = c[f].n, g = 0;
  for (let k = f + 1; k < c.length; k++) {
    const n = c[k].n;
    if (n === prev + 1 || (style !== 's' && n > prev && n <= prev + 4 && !c.slice(k + 1, k + 8).some(y => y.n === prev + 1))) { out.push({ ...c[k], g }); prev = n; }
    else if (n === 1 && prev > 1) {
      // «1) 2) 3)» внутри вопроса — не новый раздел
      let inner = false;
      for (let j = k + 1; j < Math.min(c.length, k + 13); j++) if (c[j].n === prev + 1) { inner = c[j - 1].n !== prev; break; }
      if (!inner) { g++; out.push({ ...c[k], g }); prev = 1; }
    }
  }
  return out;
}

function byBlocks(lines, idx) {   // idx: [{i, skip, n, g}] начала блоков
  return idx.map((s, k) => {
    const to = k + 1 < idx.length ? idx[k + 1].i : (s.to ?? lines.length), L = lines.slice(s.i, s.to ?? to);
    const txt = L.map(l => l.t).join('\n').slice(s.skip || 0), r = parseBlock(txt, lines[s.i].off + (s.skip || 0));
    return { ...r, n: s.n ?? null, g: s.g || 0, p: lines[s.i].p, len: txt.length };
  }).filter(r => r.q.replace(/[^\p{L}\p{N}]/gu, '').length > 2);
}
function unnumbered(lines) {
  const res = [], A = new RegExp(`^\\s*[+*✓]?\\s*[AАaа]\\s*[).]\\s*\\S`), O = new RegExp(`^\\s*[+*✓]?\\s*[${LAB}]\\s*[).]\\s*\\S`);
  const ans = new RegExp(`^\\s*${ANS_SRC}\\s*[:–—-]`, 'iu');
  const byOpt = []; let st = 0;
  for (let i = 0; i < lines.length; i++) if (A.test(lines[i].t) && i > st) {
    let e = i, j = i + 1;
    for (; j < Math.min(lines.length, i + 14); j++) { if (A.test(lines[j].t)) break; if (O.test(lines[j].t)) e = j; else if (ans.test(lines[j].t)) { e = j; break; } }
    byOpt.push({ i: st, to: e + 1 }); st = e + 1; i = e;
  }
  res.push(byBlocks(lines, byOpt));
  const byAns = []; st = 0;
  lines.forEach((l, i) => { if (ans.test(l.t) && i >= st) { byAns.push({ i: st, to: i + 1 }); st = i + 1; } });
  res.push(byBlocks(lines, byAns));
  res.push(byBlocks(lines, lines.map((l, i) => ({ i, to: i + 1 })).filter(x => /\?\s*[–—:-]?\s*\S|\s[–—-]\s|\t/.test(lines[x.i].t))));
  return res.sort((a, b) => b.filter(x => x.at || x.o.length > 2).length - a.filter(x => x.at || x.o.length > 2).length)[0];
}

// lines: [{t, p, off?}] → {questions, keyText, coverage}
export function parseLines(input) {
  const src = input.filter(l => l.t.trim() && !HEAD.test(l.t));
  const key = extractKey(src), lines = key.lines;
  let off = 0; for (const l of lines) { if (l.off == null) l.off = off; off = l.off + l.t.length + 1; }
  let idx = [];
  for (const s of ['w', 'd', 'p']) { const x = starts(lines, s); if (x.length > idx.length) idx = x; }
  if (idx.length < 3) { const x = starts(lines, 's'); if (x.length >= 3) idx = x; }
  let qs = byBlocks(lines, idx);
  const good = a => a.filter(x => x.at || x.o.length > 2).length;
  const un = unnumbered(lines);
  if (good(un) > good(qs) * 1.6) qs = un;
  // ключ в конце файла: номер → буква, разделы сопоставляются только при совпадении их числа
  const G = new Set(qs.map(q => q.g)).size;
  if (key.groups.length) {
    const merged = key.groups.length > 1 && G === 1 ? key.groups.reduce((m, g) => { g.forEach((v, k) => m.set(k, m.has(k) && m.get(k) !== v ? null : v)); return m; }, new Map()) : null;
    for (const q of qs) {
      if (q.at || !q.o.length || q.n == null) continue;
      const g = merged || (key.groups.length === G ? key.groups[q.g] : null), l = g && g.get(q.n);
      const k = l ? q.o.findIndex(o => o.l === l) : -1;
      if (k >= 0) { q.ai = k; q.at = q.o[k].t; q.via = 'key'; q.rs = ''; }
    }
  }
  const chars = lines.reduce((s, l) => s + l.t.length, 0) || 1;
  return { questions: qs, keyText: key.keyText, coverage: Math.min(1, qs.filter(x => x.at || x.o.length > 2).reduce((s, x) => s + x.len, 0) / chars) };
}

// Визуальная пометка (жирный, цвет): test(option) → bool. Принимаем, только если пометка системная.
export function applyMarks(qs, test, via) {
  const un = qs.filter(q => !q.at && q.o.length > 1 && q.rs === 'noans'), hits = [];
  for (const q of un) { const m = q.o.map(test); if (m.filter(Boolean).length === 1) hits.push([q, m.indexOf(true)]); }
  if (hits.length < Math.max(1, un.length * 0.4)) return 0;
  hits.forEach(([q, k]) => { q.ai = k; q.at = q.o[k].t; q.via = via; q.rs = ''; });
  return hits.length;
}

export function toRecord(r, mid, src) {
  const o = [], seen = new Set();
  r.o.forEach(x => { const t = typeof x === 'string' ? x : x.t, n = norm(t); if (n && !seen.has(n)) { seen.add(n); o.push(t.slice(0, 600)); } });
  const rec = { id: r.x?.length ? 'q' + hash(norm(r.q) + '|=' + norm(r.at)) : questionId(r.q, o), q: r.q.slice(0, 3000), o, a: (r.at || '').slice(0, 1200), m: mid, st: r.at && !r.rs ? 'ok' : 'rev', src };
  if (r.x?.length) rec.x = r.x; if (r.t) rec.t = r.t;
  if (r.rs) rec.rs = r.rs; if (r.e) rec.e = r.e.slice(0, 2000); if (r.p) rec.p = r.p; if (r.n != null) rec.n = r.n; if (r.via) rec.via = r.via;
  return rec;
}

// Слияние с базой: дубликаты не создаются, расхождения ответов уходят на проверку
// fresh: id, уже обновлённые в этом разборе; old: прежний разбор устарел, его ответы заменяются
export function mergeInto(existing, recs, { mid, fresh = new Set(), old = false } = {}) {
  const byId = new Map(existing.map(q => [q.id, q])), byText = new Map();
  existing.forEach(q => { const n = norm(q.q); if (n.length >= 25 && !q.x) byText.set(n, q); });
  const add = [], upd = [], dups = [];
  for (const r of recs) {
    const n = norm(r.q); let e = byId.get(r.id);
    if (!e && n.length >= 25 && !r.x) { const t = byText.get(n); if (t && (!t.o.length || !r.o.length) && (!t.a || !r.a || norm(t.a) === norm(r.a))) e = t; }
    if (!e) { fresh.add(r.id); byId.set(r.id, r); if (n.length >= 25 && !r.x) byText.set(n, r); add.push(r); continue; }
    dups.push(e);
    if (e.ed) continue;                       // исправленное вручную не трогаем
    const inAdd = add.includes(e), put = p => { Object.assign(e, p); if (!inAdd && !upd.includes(e)) upd.push(e); };
    if (e.m === mid && !fresh.has(e.id) && (old || r.st === 'ok')) { fresh.add(e.id); const same = norm(e.a) === norm(r.a); put({ q: r.q, o: r.o, a: r.a, st: r.st, rs: r.rs || null, via: r.via || null, e: r.e || null, p: r.p || null, n: r.n ?? null, t: r.t || null, src: r.src, alt: null, ...(same ? {} : { w: null }) }); continue; }
    if (r.a && !e.a && r.st === 'ok') put({ a: r.a, st: 'ok', rs: null, via: r.via, o: e.o.length ? e.o : r.o, src: r.src });
    else if (r.a && e.a && norm(r.a) !== norm(e.a) && e.st === 'ok') put({ st: 'rev', rs: 'conflict', alt: r.a });
    else if (r.o.length && !e.o.length) put({ o: r.o });
  }
  return { add, upd, dups, dup: dups.length };
}
