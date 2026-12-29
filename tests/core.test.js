import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLines, mergeInto, toRecord } from '../js/parse.js';
import { parseCards } from '../js/cards.js';
import { review, wrongFor, levelOf } from '../js/learn.js';
const L = s => s.split('\n').map(t => ({ t, p: 1 }));

test('варианты и строка ответа', () => {
  const { questions: q } = parseLines(L('1. Сұрақ бір?\nA) а\nB) б\nC) в\nЖауап: B\n2. Сұрақ екі?\nA) г\nB) д\nC) е\nОтвет: A'));
  assert.deepEqual(q.map(x => x.at), ['б', 'г']);
});
test('ключ в конце файла', () => {
  const s = [1, 2, 3, 4].map(n => `${n}. Сұрақ ${n}?\nA) a${n}\nB) b${n}\nC) c${n}`).join('\n') + '\nОтветы:\n1-A 2-C 3-B 4-A';
  assert.deepEqual(parseLines(L(s)).questions.map(x => x.at), ['a1', 'c2', 'b3', 'a4']);
});
test('без ответа вопрос уходит на проверку', () => {
  const r = toRecord(parseLines(L('1. Сұрақ?\nA) а\nB) б\nC) в\n2. Тағы?\nA) а\nB) б\nC) в')).questions[0], 'm');
  assert.equal(r.st, 'rev'); assert.equal(r.a, '');
});
test('карточки среди конспекта: конспект не берётся, ответ целиком', () => {
  const items = [{ s: 'Конспект мәтіні, ол сұрақ емес', x: 20, y: 980, w: 300, h: 10 }];
  for (let i = 0; i < 10; i++) { const y = 900 - i * 80; items.push({ s: String(i + 1).padStart(2, '0'), x: 20, y: y + 1, w: 5, h: 5 }, { s: `Сұрақ нөмірі ${i}:`, x: 40, y, w: 100, h: 10 }, { s: `Жауаптың басы ${i}`, x: 620, y, w: 100, h: 10 }, { s: 'және соңы', x: 620, y: y - 12, w: 60, h: 10 }); }
  const c = parseCards([{ p: 1, W: 1000, H: 1000, items }]);
  assert.equal(c.length, 10); assert.equal(c[3].q, 'Сұрақ нөмірі 3:'); assert.equal(c[3].at, 'Жауаптың басы 3 және соңы');
});
test('дубликаты не добавляются, расхождение видно', () => {
  const a = { id: 'x', q: 'q', o: ['1', '2'], a: '1', st: 'ok', m: 'm1' }, g = mergeInto([a], [{ ...a, a: '2', m: 'm2' }], { mid: 'm2' });
  assert.equal(g.add.length, 0); assert.equal(a.rs, 'conflict');
});
test('интервалы растут и падают', () => {
  const now = Date.now(); let p = review(null, true, now); assert.equal(p.l, 1); assert.ok(p.d > now);
  p = review(p, true, p.d); assert.equal(p.l, 2); p = review(p, false, now); assert.equal(p.l, 0); assert.equal(p.e, 1);
});
test('три разных неправильных варианта, без пунктов того же перечня', () => {
  const pool = ['Алматы', 'Астана', 'Тараз', 'Шымкент', 'Орал'].map((a, i) => ({ id: 'i' + i, q: 'Сұрақ ' + i, a, m: 'm' })), w = wrongFor({ ...pool[0], x: ['Астана'] }, pool);
  assert.equal(new Set(w).size, 3); assert.ok(!w.includes('Алматы') && !w.includes('Астана'));
});
test('уровни', () => { assert.equal(levelOf(0).l, 1); assert.equal(levelOf(100).l, 2); });
