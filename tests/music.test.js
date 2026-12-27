import test from 'node:test';
import assert from 'node:assert/strict';
import { at, shift, shapes, chart, metadata, normalize, parseLab, timing } from '../src/music.js';
import demo from '../src/demos.js';
import { validate } from '../src/store.js';
test('стандартные открытые аккорды и баррэ', () => {
  assert.deepEqual(shapes('Am')[0].frets, [-1, 0, 2, 2, 1, 0]);
  assert.deepEqual(shapes('F')[0].barres, [1]);
  assert.ok(shapes('H7').length >= 1);
  assert.ok(shapes('Db').length > 0);
});
test('тональность и бас', () => {
  assert.equal(shift('Am', 2), 'Bm');
  assert.equal(shift('C/E', -2), 'A#/D');
  assert.equal(shift('Bbmaj7/F', 2), 'Cmaj7/G');
  assert.equal(shift('F#m7', -2), 'Em7');
  assert.equal(shift('Dm', -12), 'Dm');
});
test('сохранение слов и позиции под аккордом', () => {
  const raw = 'Am      G\nПривет, друг';
  assert.equal(normalize(raw), '[Am]Привет, [G]друг');
  assert.equal(chart('[Куплет]\n' + raw).rows[1].parts[1].text, 'друг');
  assert.equal(metadata('{title: Перевал}').title, 'Перевал');
});
test('LAB паузы и обращения', () => {
  const events = parseLab('0 1 N\n1 2 A:min\n2 4 C:maj/3\n4 5 X\n5 7 Eb:7');
  assert.deepEqual(
    events.map((x) => x.chord),
    ['Am', 'C/E', 'Eb7'],
  );
  assert.equal(at(events, 0), -1);
  assert.equal(at(events, 1), 0);
  assert.equal(at(events, 2), 1);
  assert.equal(at(events, 4.1), -1);
  assert.throws(() => parseLab('1 3 D\n2 4 G'));
  assert.throws(() => parseLab('1 0 D'));
});
test('нет ложных меток в оригинале', () => {
  const score = chart('[Am]Я [Em]иду');
  const s = { audioName: 'x', bpm: 80 };
  assert.equal(timing(s, score).events.length, 0);
  const diff = timing({ ...s, lab: '0 2 Am\n2 4 Dm' }, score);
  assert.equal(diff.matched, false);
  assert.equal(diff.events[0].i, null);
  const match = timing({ ...s, lab: '0 2 Am\n2 4 E:min' }, score);
  assert.equal(match.matched, true);
  assert.equal(match.events[1].i, 1);
});
test('аппликатуры с обращениями и квинты', () => {
  const chords = [
    'Dm/C',
    'Asus4/E',
    'Bb/F',
    'Bb/A',
    'Bbmaj7/F',
    'Em7add11',
    'G5',
    'A5',
    'E5',
    'D#5',
    'B/D#',
    'Ab/Eb',
    'Fm/Ab',
  ];
  for (const chord of chords) {
    const [p] = shapes(chord);
    assert.deepEqual(
      p.frets
        .map((f, i) => (f < 0 ? null : [40, 45, 50, 55, 59, 64][i] + (f ? f + p.baseFret - 1 : 0)))
        .filter((x) => x !== null),
      p.midi,
      chord,
    );
    assert.ok(p.frets.every((f) => f >= -1 && f <= 4));
  }
  assert.deepEqual(shapes('Dm/C')[0].midi, [48, 50, 57, 62, 65]);
  assert.deepEqual(
    parseLab('0 1 F:maj(*3)\n1 2 E:min7(4)').map((e) => e.chord),
    ['F5', 'Em7add11'],
  );
});
test('метки в тексте', () => {
  const score = chart('[00:02.30][D]Текст [01:20][Am]слова');
  const seq = timing({ audioName: 'test.mp3', bpm: 90 }, score, 97);
  assert.deepEqual(
    seq.events.map((e) => e.start),
    [2.3, 80],
  );
  assert.equal(seq.events.at(-1).end, 97);
});
test('демо в каждой тональности доступно для игры', () => {
  for (const s of demo) {
    validate(s);
    const seq = timing(s, chart(s.body));
    assert.ok(seq.events.length > 5);
    for (const e of seq.events)
      for (let i = -11; i < 12; i++) assert.ok(shapes(shift(e.chord, i)).length);
  }
});
