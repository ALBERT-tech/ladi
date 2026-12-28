import test from 'node:test';
import assert from 'node:assert/strict';
import { chart, timing } from '../src/music.js';
import { suggestions, withSuggestions } from '../src/verses.js';

const lyrics = (score) => score.rows.map((r) => r.label ?? r.parts.map((p) => p.text).join(''));
const chords = (row) => row.parts.filter((p) => p.chord).map((p) => p.chord);
const song = [
  '{c: Куплет 1}',
  '[Am]Скоро [F]солнце встанет',
  '[C]В небе [G]облака',
  '{c: Припев}',
  '[Dm]Подними свой [E]голос',
  '[Dm]Начинай [E]сначала',
  '{c: Куплет 2}',
  'Вновь поют сегодня',
  'В поле соловьи',
  '{c: Бридж}',
  'Тропинка в даль ведёт',
  'Открылась нам река',
  '{c: Куплет 3}',
  '[Am]И на [F]крыше ветер',
  'На руках струна',
].join('\n');

test('По образцу куплета, без подмены авторских строк и бриджа', () => {
  const base = chart(song),
    before = structuredClone(base);
  const plan = suggestions(base),
    result = withSuggestions(base, plan, true);
  assert.deepEqual([...plan.keys()], [7, 8, 14]);
  assert.deepEqual(chords(result.rows[7]), ['Am', 'F']);
  assert.deepEqual(chords(result.rows[8]), ['C', 'G']);
  assert.deepEqual(chords(result.rows[14]), ['C', 'G']);
  assert.deepEqual(lyrics(result), lyrics(base));
  assert.deepEqual(base, before);
  assert.equal(result.chords.filter((c) => c.inferred).length, 6);
  assert.deepEqual(
    result.rows.flatMap((row) => (row.parts || []).filter((p) => p.chord).map((p) => p.i)),
    result.chords.map((_, i) => i),
  );
});
test('Обычные строфы и старые подборы без пустых строк', () => {
  const a = [
    '[Am]Опускается туман',
    '[F]День сменяет ночь',
    'В темноте бежит река',
    'Звёзды за окном',
    'За окном стоит рассвет',
    'Звуки в тишине',
  ];
  for (const text of [
    a.join('\n'),
    a.join('\n').replace('ночь\n', 'ночь\n\n').replace('окном\n', 'окном\n\n'),
  ]) {
    const base = chart(text),
      plan = suggestions(base);
    assert.equal(plan.size, 4);
    assert.deepEqual(
      withSuggestions(base, plan, true).chords.map((c) => c.chord),
      ['Am', 'F', 'Am', 'F', 'Am', 'F'],
    );
  }
});
test('С метками меняются только подсказки, индексы и время сохраняются', () => {
  const base = chart(song),
    display = withSuggestions(base, suggestions(base), false);
  const track = {
    lab: base.chords.map((c, i) => [i, i + 1, c.chord].join(' ')).join('\n'),
    bpm: 85,
    audioName: 'demo.wav',
  };
  const t = timing(track, display);
  assert.equal(t.matched, true);
  assert.deepEqual(t, timing(track, base));
  assert.equal(display.rows[7].parts[0].i, undefined);
  assert.ok(display.rows[7].parts[0].inferred);
  assert.deepEqual(lyrics(base), lyrics(display));
});
test('Не заполнять неразмеченный припев по куплету и не сочинять аккорды без образца', () => {
  assert.equal(suggestions(chart('Слова без аккордов\nЕщё одна строка')).size, 0);
  assert.equal(
    suggestions(chart('[C]Белый парус\n[G]Золотой рассвет\nПрипев:\nВыше неба\nСнова в тишине')).size,
    0,
  );
  assert.equal(
    suggestions(
      chart(
        '[C]Белый парус\n[G]Золотой рассвет\n\nДругой абзац совершенно другой длины и размера\nПродолжается какое-то произвольное пояснение к тексту',
      ),
    ).size,
    0,
  );
});
