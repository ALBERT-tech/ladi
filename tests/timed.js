import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { tracks } from '../src/timed.js';
import { attachKaraoke } from '../net/karaoke.js';
import { extract } from '../net/parsers.js';
import { timing, chart } from '../src/music.js';
import { validate } from '../src/store.js';
import { lookup } from '../net/routes.js';

function snapshot(id, slug) {
  const read = (name) => readFileSync('qa-output/sources/' + name, 'utf8');
  const file =
    slug === 'gruppa-krovi'
      ? 'igKino'
      : slug === 'vyhoda-net'
        ? 'igrai'
        : 'real-ig-' + id.replace('/', '_');
  const cues = slug === 'chto-takoe-osen' ? 'karaDdt' : 'kara-' + slug;
  return attachKaraoke(extract('ig', id, read(file)), id, read(cues));
}
let count = 0;
for (const [id, [slug, duration]] of Object.entries(tracks)) {
  const song = process.argv.includes('--cached')
    ? snapshot(id, slug)
    : (await lookup('ig', 'song', id)).song;
  const valid = validate({
    ...song,
    id: 'test',
    cover: 1,
    bpm: song.bpm || 90,
    shift: 0,
    zoom: 0,
    offset: 0,
  });
  assert.ok(song.lab, song.timingError);
  assert.ok(Math.abs(song.referenceSeconds - duration) < 1, id + ' duration');
  const score = chart(valid.body);
  const result = timing(valid, score);
  assert.ok(result.exact && result.matched, id);
  assert.equal(song.cueMap.length, result.events.length);
  assert.ok(
    result.events.every(
      ({ chord, i, start, end }, j) =>
        score.chords[i].chord === chord && start < end && (!j || start >= result.events[j - 1].end),
    ),
  );
  count += result.events.length;
  console.log(id, result.events.length, 'simultaneous', song.simultaneous, 'disorder', song.disorder);
}
console.log('PASS', count, 'events');
