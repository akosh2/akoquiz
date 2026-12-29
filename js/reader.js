// Чтение PDF в браузере: текст с координатами, колонки, таблицы, степени, жирный и цветной шрифт.
let lib;
async function pdfjs() {
  if (!lib) {
    lib = await import('../pdfjs/pdf.js');
    lib.GlobalWorkerOptions.workerSrc = new URL('../pdfjs/pdf.worker.js', import.meta.url).href;
  }
  return lib;
}
export async function openPdf(buf) {
  const L = await pdfjs();
  return L.getDocument({ data: new Uint8Array(buf), useWasm: false, wasmUrl: new URL('../pdfjs/', import.meta.url).href, useSystemFonts: true, verbosity: 0 }).promise;
}

const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', n: 'ⁿ' };
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
const NUM = /^\s*№?\s*\d{1,4}\s*[.)]/;

function toLines(items) {
  const rows = [];
  for (const it of [...items].sort((a, b) => b.h - a.h)) {        // крупные сначала: степени прилипают к своей строке
    const r = rows.find(r => Math.abs(r.y - it.y) < Math.max(r.h, it.h) * 0.55 && (it.h > r.h * 0.8 ? Math.abs(r.y - it.y) < r.h * 0.4 : it.x > r.x0 - r.h && it.x < r.x1 + r.h));
    if (r) { r.it.push(it); r.x0 = Math.min(r.x0, it.x); r.x1 = Math.max(r.x1, it.x + it.w); } else rows.push({ y: it.y, h: it.h, x0: it.x, x1: it.x + it.w, it: [it] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(r => {
    r.it.sort((a, b) => a.x - b.x);
    let t = '', runs = [], prev = null;
    for (const it of r.it) {
      let s = it.s; const dy = it.y - r.y;
      if (it.h < r.h * 0.82 && s.trim() && prev) {
        const map = dy > r.h * 0.15 ? SUP : dy < -r.h * 0.05 ? SUB : null;
        if (map && [...s.trim()].every(c => map[c])) s = [...s.trim()].map(c => map[c]).join('');
      }
      if (prev) { const gap = it.x - prev.x - prev.w; if (gap > r.h * 3.5) t += '\t'; else if (gap > r.h * 0.17 && !/\s$/.test(t) && !/^\s/.test(s)) t += ' '; }
      runs.push({ a: t.length, b: t.length + s.length, x: it.x, y: it.y, w: it.w, h: it.h, bold: it.bold }); t += s; prev = it;
    }
    return { t, runs, y: r.y, h: r.h, x: r.x0 };
  }).filter(l => l.t.trim());
}

function layout(items, W) {
  const vis = items.filter(i => i.s.trim());
  if (vis.length < 12) return toLines(items);
  // ищем вертикальный просвет посередине страницы
  let best = null;
  for (let x = W * 0.3; x < W * 0.72; x += 4) {
    const cross = vis.filter(i => i.x < x - 3 && i.x + i.w > x + 3).length;
    if (cross <= vis.length * 0.02) { if (!best || !best.open) best = !best || best.len < 8 ? { from: x, to: x, len: 0, open: true } : best; if (best.open) { best.to = x; best.len = x - best.from; } } else if (best) best.open = false;
  }
  if (!best) return toLines(items);
  const mid = (best.from + best.to) / 2, L = items.filter(i => i.x + i.w / 2 < mid), R = items.filter(i => i.x + i.w / 2 >= mid);
  const lt = toLines(L), rt = toLines(R);
  if (rt.length < 4 || lt.length < 4) return toLines(items);
  const rn = rt.filter(l => NUM.test(l.t)).length, ln = lt.filter(l => /^\s*№?\s*\d{1,4}(?:[.)\s\t]|$)/.test(l.t));
  if (rn >= 2 && rt.filter(l => /^\s*\d{1,4}\s*[.)]\s*\S{1,2}\s*$/.test(l.t)).length < rn * 0.7) return [...lt, ...rt];
  // таблица «вопрос | ответ»: строка таблицы начинается с номера слева
  const opt = rt.filter(l => /^\s*[+*]?[A-FА-Е]\s*[).]/i.test(l.t)).length;
  if (ln.length >= 3 && opt < rt.length * 0.25 && rt.length > ln.length * 0.5) {
    const out = [];
    ln.forEach((s, i) => {
      const top = s.y + s.h * 0.8, bot = ln[i + 1] ? ln[i + 1].y + ln[i + 1].h * 0.8 : -1e9, inn = l => l.y <= top && l.y > bot;
      const r = rt.filter(inn); out.push(...lt.filter(inn));
      if (r.length) { r[0] = { ...r[0], t: 'Ответ: ' + r[0].t, runs: [] }; out.push(...r); }
    });
    return out;
  }
  return toLines(items);
}

export async function readPages(pdf, onProgress, cancelled) {
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    if (cancelled?.()) break;
    const page = await pdf.getPage(p), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
    const bold = {};
    try {
      await page.getOperatorList();
      for (const f of new Set(tc.items.map(i => i.fontName).filter(Boolean))) if (page.commonObjs.has(f)) { const o = page.commonObjs.get(f); bold[f] = !!o.bold || !!o.black || /bold|black|heavy|semibd|demi/i.test(o.name || ''); }
    } catch { /* без сведений о шрифте */ }
    const items = tc.items.filter(i => i.str).map(i => ({ s: i.str.replace(/[\u00a0\u2000-\u200a]/g, ' ').replace(/[\u200b-\u200f\ufeff]/g, '').normalize('NFC'), x: i.transform[4], y: i.transform[5], w: i.width, h: Math.hypot(i.transform[2], i.transform[3]) || i.height || 10, bold: !!bold[i.fontName] })).filter(i => i.s);
    const lines = layout(items, vp.width);
    pages.push({ p, W: vp.width, H: vp.height, items, lines, chars: lines.reduce((s, l) => s + l.t.trim().length, 0) });
    page.cleanup();
    onProgress?.(p, pdf.numPages);
    if (p % 8 === 0) await new Promise(r => setTimeout(r));
  }
  return pages;
}

// Общий поток строк: колонтитулы убраны, у каждой строки сквозное смещение, у фрагментов — координаты
export function joinPages(pages) {
  const cnt = new Map(), k = t => t.replace(/\d+/g, '#').trim();
  pages.forEach(P => new Set([...P.lines.slice(0, 2), ...P.lines.slice(-2)].map(l => k(l.t))).forEach(x => cnt.set(x, (cnt.get(x) || 0) + 1)));
  const all = new Map(); pages.forEach(P => P.lines.forEach(l => all.set(k(l.t), (all.get(k(l.t)) || 0) + 1)));   // строка, которая часто встречается и внутри страниц, — не колонтитул
  const lines = [], runs = []; let off = 0;
  for (const P of pages) P.lines.forEach((l, i) => {
    const edge = i < 2 || i >= P.lines.length - 2, c = cnt.get(k(l.t)) || 0;
    if (edge && (/^\s*[-–]?\s*\d{1,4}\s*[-–]?\s*$/.test(l.t) || (pages.length >= 3 && c >= 3 && c > pages.length * 0.4 && all.get(k(l.t)) <= c * 1.3 && !NUM.test(l.t) && !/^\s*[A-FА-Е]\s*[).]/.test(l.t)))) return;
    lines.push({ t: l.t, p: P.p, off });
    (l.runs || []).forEach(r => runs.push({ ...r, a: off + r.a, b: off + r.b, p: P.p }));
    off += l.t.length + 1;
  });
  return { lines, runs };
}
const over = (runs, o) => runs.filter(r => r.b > o.a && r.a < o.b && r.w > 0);
export const isBold = runs => o => { const r = over(runs, o); let b = 0, n = 0; r.forEach(x => { const k = Math.min(x.b, o.b) - Math.max(x.a, o.a); n += k; if (x.bold) b += k; }); return n > 0 && b / n > 0.6; };

export async function renderPage(pdf, p, maxSide) {
  const page = await pdf.getPage(p), v = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: maxSide / Math.max(v.width, v.height) });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  await page.render({ canvas: c, canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: vp, background: '#fff' }).promise;
  return { c, vp };
}
// Доля цветных пикселей в каждом варианте: ловит и цветной текст, и маркер
export async function colorTest(pdf, runs, qs) {
  const val = new Map(), byP = new Map();
  for (const q of qs) if (!q.at && q.o.length > 1) for (const o of q.o) for (const r of over(runs, o)) { if (!byP.has(r.p)) byP.set(r.p, []); byP.get(r.p).push([o, r]); }
  for (const [p, list] of byP) {
    const { c, vp } = await renderPage(pdf, p, 1100), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (const [o, r] of list) {
      const len = r.b - r.a || 1, x0 = r.x + r.w * Math.max(0, o.a - r.a) / len, x1 = r.x + r.w * Math.min(len, o.b - r.a) / len;
      const [ax, ay] = vp.convertToViewportPoint(x0, r.y - r.h * 0.2), [bx, by] = vp.convertToViewportPoint(x1, r.y + r.h * 0.8);
      const X0 = Math.max(0, Math.min(ax, bx) | 0), X1 = Math.min(c.width - 1, Math.max(ax, bx) | 0), Y0 = Math.max(0, Math.min(ay, by) | 0), Y1 = Math.min(c.height - 1, Math.max(ay, by) | 0);
      const v = val.get(o) || { s: 0, n: 0 };
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const i = (y * c.width + x) * 4; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 55) v.s++; v.n++; }
      val.set(o, v);
    }
    c.width = 0;
  }
  return o => { const v = val.get(o); return !!v && v.n > 0 && v.s / v.n > 0.035; };
}
// Для распознавания страница режется на две половины с нахлёстом: так мелкий текст читается лучше
export async function pageImages(pdf, p, halves) {
  const { c } = await renderPage(pdf, p, halves ? 2200 : 1500), out = [], n = halves ? 2 : 1, H = c.height;
  for (let i = 0; i < n; i++) {
    const y = i ? Math.floor(H * 0.47) : 0, h = n === 1 ? H : Math.ceil(H * 0.53), k = document.createElement('canvas');
    k.width = c.width; k.height = Math.min(h, H - y); k.getContext('2d').drawImage(c, 0, -y);
    out.push(await new Promise(r => k.toBlob(r, 'image/jpeg', 0.88)));
  }
  return out;
}
