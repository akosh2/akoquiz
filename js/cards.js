// Вёрстка «карточки»: маленький номер в рамке, слева вопрос, справа ответ. Между ними конспект, который в базу не идёт.
// Работает по координатам: x, y — начало фрагмента, h — кегль.
const med = a => { a = [...a].sort((x, y) => x - y); return a[a.length >> 1]; };
const SUFFIX = new Set('мен бен пен ның нің дың дің тың тің дағы дегі тағы тегі да де та те ға ге қа ке на не дан ден тан тен нан нен лар лер дар дер тар тер ды ді ты ті ны ні сы сі дық дік лық лік тық тік'.split(' '));
const low = s => s.toLowerCase();

// Перенос на конце строки: «тұрғындар-/мен» склеиваем, «отырықшы-/көшпелі» сохраняем с дефисом
export function joiner(allText) {
  const flat = low(allText.replace(/-\n\s*/g, '\u0001').replace(/\s+/g, ' ')), words = new Set(flat.match(/[\p{L}-]+/gu) || []);
  return lines => lines.reduce((s, l) => {
    l = l.trim(); if (!s) return l;
    const a = s.match(/([\p{L}-]*\p{L})[-\u00ad]$/u), b = l.match(/^\p{L}+/u); if (!a || !b) return s + ' ' + l;
    const x = low(a[1]), y = low(b[0]);
    if (words.has(x + '-' + y)) return s.replace(/\u00ad$/, '-') + l;
    return SUFFIX.has(y) || words.has(x + y) ? s.slice(0, -1) + l : s.replace(/\u00ad$/, '-') + l;
  }, '').replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
}
function rows(items, h) {
  const r = []; for (const i of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) { const k = r.find(k => Math.abs(k.y - i.y) < h * 0.45); k ? k.it.push(i) : r.push({ y: i.y, it: [i] }); }
  return r.map(k => { let t = '', p = null; for (const i of k.it.sort((a, b) => a.x - b.x)) { if (p && i.x - p.x - p.w > h * 0.15 && !/\s$/.test(t) && !/^\s/.test(i.s)) t += ' '; t += i.s; p = i; } return { y: k.y, t: t.trim() }; }).filter(k => k.t);
}
// строки подряд, до большого просвета: всё, что ниже, к карточке не относится
function block(items, h) { const out = []; for (const l of rows(items, h)) { if (out.length && out.at(-1).y - l.y > h * 2.1) break; out.push(l); } return out.map(l => l.t); }

export function parseCards(pages) {
  const all = pages.flatMap(p => p.items.filter(i => i.s.trim())); if (all.length < 40) return null;
  const h = med(all.filter(i => i.s.trim().length > 6).map(i => i.h)); if (!h) return null;
  const isB = i => /^\s*\d{1,3}\s*$/.test(i.s) && i.h < h * 0.65;
  const B = pages.map(P => P.items.filter(isB)), n = B.flat().length; if (n < 8) return null;
  const left = pages.map((P, k) => B[k].length ? Math.min(...B[k].map(b => b.x / P.W)) : 1), x0 = med(left.filter(x => x < 1));
  // граница столбца ответов — самое частое начало строки правее середины вопроса
  const cnt = new Map(); pages.forEach((P, k) => { if (B[k].length) P.items.forEach(i => { const v = Math.round(i.x / P.W * 50); if (i.s.trim() && v > 18) cnt.set(v, (cnt.get(v) || 0) + 1); }); });
  const top = [...cnt].sort((a, b) => b[1] - a[1])[0]; if (!top || top[1] < n * 0.4) return null;
  const split = top[0] / 50 - 0.025, join = joiner(pages.map(P => rows(P.items, h).map(l => l.t).join('\n')).join('\n')), out = [];
  let sec = '', g = -1, last = 1e9;
  pages.forEach((P, k) => {
    const foot = i => i.y < P.H * 0.03 && /^\s*\d+\s*$/.test(i.s), body = P.items.filter(i => i.s.trim() && !isB(i) && !foot(i));
    const main = B[k].filter(b => Math.abs(b.x / P.W - x0) < 0.03).sort((a, b) => b.y - a.y), sub = B[k].filter(b => !main.includes(b));
    if (main.length || !/мазмұны|содержание|оглавление/i.test(body.map(i => i.s).join(' '))) {
      const L = rows(body, h), i = L.findIndex(l => /^§/.test(l.t)); if (i >= 0) { const t = []; for (let j = i; j < L.length && t.length < 5; j++) { t.push(L[j].t); if (/\(\d+.{0,3}([сc]ынып|класс)/i.test(L[j].t) || (L[j + 1] && L[j].y - L[j + 1].y > h * 2.2)) break; } sec = join(t).replace(/\s*\(\d+[^)]*\)?\.?\s*$/, '').replace(/\.$/, '').slice(0, 160); }
    }
    main.forEach((b, i) => {
      const lo = main[i + 1] ? main[i + 1].y + h * 0.15 : -1e9, inn = (x, a, z) => x.y <= a + h * 0.15 && x.y > z, num = +b.s; if (num <= last && num <= 2) g++; last = num;
      const r = { n: num, g: Math.max(0, g), p: P.p, o: [], e: '', rs: '', via: 'card', t: sec }, S = sub.filter(s => inn(s, b.y, lo)).sort((a, c) => c.y - a.y);
      if (S.length) {
        r.q = join(block(body.filter(x => inn(x, b.y, S[0].y + h * 0.15)), h));
        const its = S.map((s, j) => join(block(body.filter(x => inn(x, s.y, S[j + 1] ? S[j + 1].y + h * 0.15 : lo) && x.x > s.x), h)).replace(/[;.,]$/, '')).filter(Boolean);
        // перечень: каждый пункт — отдельный верный ответ, остальные пункты запрещены как «неправильные»
        its.forEach(a => out.push({ ...r, at: a, x: its.filter(z => z !== a), e: its.map((z, j) => `${j + 1}) ${z}`).join('; ') })); return;
      }
      const c = body.filter(x => inn(x, b.y, lo)); r.q = join(block(c.filter(x => x.x / P.W < split && x.x > b.x), h)); r.at = join(block(c.filter(x => x.x / P.W >= split), h));
      if (r.q.length < 3) return; if (!r.at) r.rs = 'noans'; out.push(r);
    });
  });
  const ok = out.filter(r => r.at).length; return out.length >= 6 && ok / out.length > 0.8 ? out : null;
}
