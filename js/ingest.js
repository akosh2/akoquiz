// PDF → вопросы. Порядок: текст PDF → правила → пометки цветом и жирным → Claude, если правил не хватило.
import { parseLines, applyMarks, toRecord, detectLang } from './parse.js';
import { parseCards } from './cards.js';
import * as R from './reader.js';
import * as AI from './ai.js';

// job: { buf, mid, mode:auto|ai|vision, ocr:{стр:текст}, from, signal, on(ключ, данные), saveOcr(стр, текст), saveQs(записи), }
export async function ingest(job) {
  const { on, signal } = job, stop = () => signal.aborted;
  on('p_open');
  let pdf;
  try { pdf = await R.openPdf(job.buf); } catch (e) { throw { code: e?.name === 'PasswordException' ? 'pass' : 'pdf' }; }
  try {
    const pages = await R.readPages(pdf, (a, b) => on('p_read', { a, b }), stop);
    if (stop()) throw { code: 'cancelled' };
    const res = { pages: pdf.numPages, warn: '', partial: false, from: 0 };
    // страницы без текстового слоя (или все, если выбран режим «по изображению»)
    const scan = pages.filter(p => job.mode === 'vision' || p.chars < 40); let missing = 0, k = 0, ocr = false;
    for (const P of scan) {
      k++; let txt = job.ocr[P.p];
      if (txt == null) {
        if (!AI.hasVision()) { if (P.chars < 40) missing++; continue; }
        on('p_ocr', { a: k, b: scan.length });
        txt = await AI.ocrPage(await R.pageImages(pdf, P.p, true), signal); await job.saveOcr(P.p, txt);
      }
      if (txt.trim()) ocr = true;
      P.lines = txt.split('\n').filter(l => l.trim()).map(t => ({ t: t.replace(/\*\*/g, ''), runs: [] }));
    }
    if (missing) { res.partial = true; res.warn = 'scan'; res.missing = missing; }
    on('p_parse');
    const { lines, runs } = R.joinPages(pages), all = lines.map(l => l.t).join('\n');
    res.lang = detectLang(all);
    // карточки «номер — вопрос — ответ» среди конспекта: берём только их, конспект не трогаем
    const cards = job.mode === 'auto' && !ocr && !missing ? parseCards(pages) : null;
    if (cards) { on('p_save'); await job.saveQs(cards.map(q => toRecord(q, job.mid, 'text'))); return { ...res, complete: true }; }
    const copy = lines.map(l => ({ ...l })), P = parseLines(lines); let qs = P.questions;
    // без номера и слишком длинно — почти наверняка прилип конспект: в тесты не пускаем
    qs.forEach(q => { if (!q.rs && ((q.n == null && q.q.length > 350) || /[.!?]\s+\d{2}\s+\p{Lu}/u.test(q.q))) q.rs = 'split'; });
    if (runs.length) {
      applyMarks(qs, R.isBold(runs), 'bold');
      if (qs.filter(q => !q.at && q.o.length > 1 && q.rs === 'noans').length) applyMarks(qs, await R.colorTest(pdf, runs, qs), 'color');
    }
    const good = qs.filter(q => q.at && !q.rs).length, src = ocr ? 'ocr' : 'text';
    const weak = !qs.length || good < qs.length * 0.6 || P.coverage < 0.5;
    const save = list => job.saveQs(list.map(q => toRecord(q, job.mid, src)));
    if ((job.mode !== 'auto' || weak) && AI.hasAI() && all.trim().length > 60 && !(job.mode === 'vision' && !weak)) {
      const bold = R.isBold(runs), chunks = AI.chunkLines(copy.map(l => ({ ...l, t: runs.length && bold({ a: l.off, b: l.off + l.t.length }) ? '**' + l.t + '**' : l.t })));
      let done = job.from || 0; const kept = P.coverage >= 0.5 && qs.length > 0;
      if (kept && !done) await save(qs);            // структура ясна, не хватает только ответов: Claude дополняет, а не заменяет
      try {
        on('p_ai', { a: done + 1, b: chunks.length });
        await AI.aiExtract(chunks, P.keyText, { signal, from: done, onChunk: async (i, got) => { await save(got); done = i + 1; on('p_ai', { a: Math.min(i + 2, chunks.length), b: chunks.length }); } });
        return { ...res, complete: !res.partial };
      } catch (e) {
        if (!done && !kept && e.code !== 'cancelled') await save(qs);            // Claude недоступен: сохраняем то, что нашли правила
        return { ...res, partial: true, from: done, warn: e.code === 'cancelled' ? 'stop' : e.code === 'rate_limited' ? 'limit' : /not_|disabled|removed/.test(e.code) ? 'noai' : 'net' };
      }
    }
    on('p_save'); await save(qs);
    if (!qs.length && !res.warn) res.warn = AI.hasAI() ? 'none' : 'noai';
    return { ...res, complete: !res.partial };
  } finally { pdf.loadingTask?.destroy?.(); }
}
