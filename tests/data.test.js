import test from 'node:test';
import assert from 'node:assert/strict';
import { recordings, recording, practiceClips, midiClip } from '../src/choco.js';
import { chart, parseLab, isChord, shift } from '../src/music.js';
import { arrangements } from '../src/plain.js';
import { archiveURL, searchLocal } from '../src/directory.js';

test('Обычный подбор содержит аккорды над текстом, несколько версий и альтернативные обозначения', () => {
  const rows = arrangements(
    'Альбом\n\t\tНазвание\n>\t\tFm#   Hm\n(1)\t\tСлово слово\n>\t\tG\n\t\tСнова строчка\n\t\tЕщё строка\n-\n>\t\tAm\n\t\tПервая строчка\n>\t\tG\n\t\tВторая строчка\n\t\tТретья строчка',
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(
    chart(rows[0].body).chords.map((c) => c.chord),
    ['F#m', 'Bm', 'G'],
  );
  const r = searchLocal('кино кукушка')[0];
  assert.equal(r.provider, 'plain');
  assert.equal(new URL(archiveURL(r.id)).hostname, 'raw.githubusercontent.com');
  assert.throws(() => archiveURL('x/y/z'));
});
test('Весь каталог времени декодируется в неперекрывающиеся интервалы', () => {
  let events = 0;
  for (const r of [...recordings, ...practiceClips]) {
    const t = r.provider === 'choco' ? recording(r.id) : midiClip(r.id);
    const a = parseLab(t.lab);
    assert.ok(a.length > 1 && a.at(-1).end <= r.duration + 2, r.id);
    for (const e of a) assert.ok(isChord(e.chord) && isChord(shift(e.chord, 1)), e.chord);
    events += a.length;
  }
  assert.equal(recordings.length, 1319);
  assert.equal(practiceClips.length, 13);
  assert.ok(events > 136000);
});
