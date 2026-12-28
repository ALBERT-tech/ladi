import { chart, parseLab } from '../src/music.js';
import { tracks } from '../src/timed.js';
export function attachKaraoke(song, id, raw) {
  const x = JSON.parse(raw),
    slug = tracks[id][0],
    score = chart(song.body);
  const fail = () => {
    throw Error('Разметка больше не совпадает с подбором');
  };
  if (
    x.song !== slug + '.md' ||
    !Number.isFinite(x.duration) ||
    !Array.isArray(x.lines) ||
    x.duration <= 0
  )
    fail();
  let n = 0;
  const points = [];
  for (const row of x.lines) {
    if (!Array.isArray(row.chords)) fail();
    for (const [k, ch] of row.chords.entries()) if (score.chords[n + k]?.chord !== ch.c) fail();
    for (const evt of row.chordEvents ?? row.chords.map((c, k) => ({ ...c, k }))) {
      const time = evt.tb ?? evt.t;
      if (
        !Number.isInteger(evt.k) ||
        !row.chords[evt.k] ||
        !Number.isFinite(time) ||
        time < 0 ||
        time >= x.duration
      )
        fail();
      points.push({
        start: time,
        index: n + evt.k,
        chord: row.chords[evt.k].c,
        raw: evt.t,
        end: evt.end,
      });
    }
    n += row.chords.length;
  }
  if (!n || n !== score.chords.length || points.length < 2) fail();
  const disorder = points.some((v, i) => v.start < points[i - 1]?.start);
  if (
    disorder &&
    points.every(
      (v, i) =>
        Number.isFinite(v.raw) && v.raw >= 0 && v.raw < x.duration && (!i || v.raw > points[i - 1].raw),
    )
  ) {
    for (const p of points) p.start = p.raw;
  }
  // Only the last of two simultaneous events has a nonzero duration.
  const distinct = [
    ...new Map(points.sort((a, b) => a.start - b.start).map((v) => [v.start, v])).values(),
  ];
  const lab = distinct
    .map((v, i) => {
      const next = distinct[i + 1]?.start ?? x.duration;
      const end = Number.isFinite(v.end) && v.end > v.start ? Math.min(next, v.end) : next;
      return [v.start, end, v.chord].join(' ');
    })
    .join('\n');
  if (parseLab(lab).length !== distinct.length) fail();
  return {
    ...song,
    lab,
    labName: 'Играй сразу · ' + song.title + '.lab',
    cueMap: distinct.map((e) => e.index),
    referenceSeconds: x.duration,
    referenceAlbum: x.lrclib_album || '',
    simultaneous: points.length - distinct.length,
    disorder,
  };
}
