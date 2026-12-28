import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHits, extract } from '../net/parsers.js';
import { attachKaraoke } from '../net/karaoke.js';
import { sourceURL, searchLocal, stats } from '../src/directory.js';
import { lineOnly, matchLines, parseLRC, study } from '../src/sync-lines.js';
import { chart, timing } from '../src/music.js';

const id = 'кино/группа-крови';
test('Поиск по названию, исполнителю, сокращению и старому написанию', () => {
  assert.ok(stats.size >= 30000);
  assert.equal(searchLocal('').length, 9);
  assert.equal(searchLocal('Цой Группа крови')[0].id, 'К/Кино/Группа крови');
  assert.equal(searchLocal('Цой Группа крови').find((r) => r.provider === 'ig').id, id);
  assert.equal(
    searchLocal('КиШ проклятый старый дом').find((r) => r.provider === 'ig').id,
    'король-и-шут/проклятый-старый-дом',
  );
  assert.equal(
    searchLocal('звёзда по имени солнце кино').find((r) => r.provider === 'ig').id,
    'кино/звезда-по-имени-солнце',
  );
  assert.equal(searchLocal('zzzzнебылица').length, 0);
});
test('Адреса песен принимаются только у известных источников', () => {
  for (const [source, path] of [
    ['ig', 'кино/неизвестно'],
    ['my', 'https://example.com/'],
    ['akk', 'band/../x'],
    ['band', 'x?url='],
    ['other', id],
  ])
    assert.throws(() => sourceURL(source, path));
  assert.equal(new URL(sourceURL('ig', id)).protocol, 'https:');
});
test('Отличаем пустой ответ от сбоя и неполной выдачи', () => {
  assert.equal(parseHits('akk', '1').hits.length, 0);
  assert.throws(() => parseHits('my', '{}'));
  assert.throws(() => parseHits('akk', '[{"url":"unknown"}]'));
  const data = {
    suggestions: [
      { value: 'Кино - Пример', data: { url: '/ru/kino/123-primer.html' } },
      { value: 'Кино - Другое', data: { url: '//example.com' } },
      { value: 'Кино', data: { url: '/ru/kino/' } },
    ],
  };
  const r = parseHits('my', JSON.stringify(data));
  assert.equal(r.hits[0].title, 'Пример');
  assert.equal(r.skipped, 1);
  assert.equal(r.artistOnly, 1);
});
test('Подбор, повторы вступления и проверка соответствия аккордов', () => {
  const content = {
    sections: [
      {
        name: 'Куплет',
        lines: [
          {
            lyric: 'Тест',
            chords: [
              { c: 'G', pos: 0 },
              { c: 'Am', pos: 0 },
            ],
          },
        ],
      },
    ],
  };
  const html =
    '<button id="favBtn" data-u="/' +
    id +
    '/" data-a="Тест" data-t="Песня"></button><script id="song-json" type="application/json">' +
    JSON.stringify(content) +
    '</script>';
  const song = extract('ig', id, html);
  const score = chart(song.body);
  assert.deepEqual(
    score.chords.map((c) => c.chord),
    ['G', 'Am'],
  );
  const events = {
    song: 'gruppa-krovi.md',
    duration: 10,
    lines: [
      {
        chords: [{ c: 'G' }, { c: 'Am' }],
        chordEvents: [
          { k: 0, t: 1 },
          { k: 1, t: 3 },
          { k: 0, t: 5 },
          { k: 1, t: 7 },
        ],
      },
    ],
  };
  const ready = attachKaraoke(song, id, JSON.stringify(events));
  assert.deepEqual(
    timing(ready, score).events.map((c) => c.i),
    [0, 1, 0, 1],
  );
  assert.equal(timing(ready, score).events.at(-1).end, 10);
  events.lines[0].chordEvents[1].t = 1;
  const overlap = attachKaraoke(song, id, JSON.stringify(events));
  assert.equal(overlap.simultaneous, 1);
  assert.deepEqual(overlap.cueMap, [1, 0, 1]);
  events.lines[0].chords[0].c = 'F';
  assert.throws(() => attachKaraoke(song, id, JSON.stringify(events)), /не совпадает/);
});
test('Метки LRC следуют за строкой и не выдумывают моменты смены аккордов', () => {
  const score = chart('[G]У окна [Em]горит огонь\n[Am]Наступила ночь');
  const lrc =
    '[offset:500]\n[00:02.5][00:09.50]У окна горит огонь!\n[00:05,50]Наступила ночь\n[00:07.50]Чужой текст';
  assert.equal(parseLRC(lrc)[0].time, 2);
  const lineSync = matchLines(lrc, score, 12);
  assert.deepEqual(
    lineSync.points.map((x) => [x.row, x.start, x.end]),
    [
      [0, 2, 5],
      [1, 5, 7],
      [0, 9, 12],
    ],
  );
  const song = { audioName: 'x.wav', lineSync, bpm: 100 };
  assert.equal(lineOnly(song, score), true);
  assert.equal(timing(song, score).events.length, 0);
  assert.equal(lineOnly({ ...song, lab: '0 2 G' }, score), false);
});
test('Такты, доли и повторы работают только в учебном режиме', () => {
  const sample = {
    slug: 'x',
    bpm: 120,
    key: 'C',
    meter: '4/4',
    sections: [
      {
        name: 'Часть',
        repeat: 2,
        bars: [
          [
            { name: 'C', slots: 6 },
            { name: 'G', slots: 2 },
          ],
        ],
      },
    ],
  };
  const song = study(sample, 'x');
  const score = chart(song.body);
  assert.deepEqual(
    timing(song, score).events.map((e) => e.end),
    [1.5, 2, 3.5, 4],
  );
  assert.equal(timing({ ...song, audioName: 'x.wav' }, score).events.length, 0);
  assert.throws(() => study({ ...sample, meter: '3/4' }, 'x'));
});
