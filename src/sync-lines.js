import { canon } from './directory.js';
import { isChord } from './music.js';

const words = (s) => canon(s).replace(/\s/g, '');
export function parseLRC(raw) {
  const cues = [];
  const delta = Number(raw.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000;
  for (const line of raw.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.,]\d{1,3})?)\]/g)];
    const text = line
      .substring((tags.at(-1)?.index || 0) + (tags.at(-1)?.[0].length || 0))
      .replace(/<\d+:\d+(\.\d+)?>/g, '');
    for (const [, m, s] of tags)
      cues.push({ time: Math.max(0, +m * 60 + Number(s.replace(',', '.')) - delta), line: words(text) });
  }
  return cues.sort((a, b) => a.time - b.time);
}
function similarity(a, b) {
  if (a === b) return 1;
  const small = Math.min(a.length, b.length),
    big = Math.max(a.length, b.length);
  if (small < 6 || small / big < 0.62) return 0;
  if (a.includes(b) || b.includes(a)) return 0.7 + (0.25 * small) / big;
  const pairs = new Set();
  for (let i = 1; i < a.length; i++) pairs.add(a.slice(i - 1, i + 1));
  let matches = 0;
  for (let i = 1; i < b.length; i++) if (pairs.has(b.slice(i - 1, i + 1))) matches++;
  return matches / Math.max(a.length - 1, b.length - 1);
}
// Match only lines actually present in the chart. Never infer chord times inside a line.
export function matchLines(lrc, score, duration) {
  const lyrics = score.rows
    .map((r, row) => ({ row, line: words(r.parts?.map((p) => p.text).join('') || '') }))
    .filter((r) => r.line.length > 2);
  const cues = parseLRC(lrc);
  if (cues.length > 1600 || lyrics.length > 1800) throw Error('Слишком много строк для синхронизации.');
  const points = [];
  let previous = -1,
    lines = 0;
  for (const [i, c] of cues.entries()) {
    if (c.line.length < 3) continue;
    lines++;
    let best = null,
      quality = 0.74;
    for (const r of lyrics) {
      const accuracy = similarity(c.line, r.line);
      if (accuracy < 0.74) continue;
      const q = accuracy + 0.04 / (1 + Math.abs(r.row - previous - 1)) + (r.row > previous ? 0.025 : 0);
      if (q > quality) {
        quality = q;
        best = r;
      }
    }
    if (!best) continue;
    const end = Math.min(cues[i + 1]?.time ?? (duration || c.time + 6), c.time + 13);
    if (end > c.time) points.push({ row: best.row, start: c.time, end });
    previous = best.row;
  }
  return { points, lines };
}
export function lineOnly(s, score) {
  return !!(
    s.audioName &&
    s.lineSync?.points?.length &&
    !s.lab &&
    !score.chords.some((c) => Number.isFinite(c.time))
  );
}
export function study(data, id) {
  if (
    data?.slug !== id ||
    !Array.isArray(data.sections) ||
    !Number.isFinite(data.bpm) ||
    !isChord(data.key)
  )
    throw Error('Не удалось проверить партию.');
  const meter = { '4/4': [8, 2], '3/4': [6, 2], '6/8': [6, 3], '2/4': [4, 2] }[data.meter];
  if (!meter) throw Error('Размер ' + data.meter + ' пока не поддержан');
  const body = [],
    lengths = [];
  for (const section of data.sections) {
    const n = section.repeat ?? 1;
    if (!Number.isInteger(n) || n < 1 || n > 40) throw Error('Проверьте повторы раздела');
    body.push('{c: ' + section.name + '}');
    for (let i = 0; i < n; i++) {
      const bars = [];
      for (const bar of section.bars) {
        if (bar.reduce((s, c) => s + c.slots, 0) !== meter[0])
          throw Error('Длина такта не совпадает с размером');
        bars.push(
          bar
            .map((c) => {
              if (!isChord(c.name) || !Number.isInteger(c.slots) || c.slots <= 0)
                throw Error('Неизвестный аккорд или длительность');
              lengths.push(c.slots / meter[1]);
              return '[' + c.name + ']';
            })
            .join(' '),
        );
      }
      for (let j = 0; j < bars.length; j += 4) body.push(bars.slice(j, j + 4).join(' | '));
    }
  }
  if (!lengths.length) throw Error('Партия без аккордов');
  return {
    body: body.join('\n'),
    practice: lengths,
    bpm: data.bpm,
    artist: data.artist,
    title: data.title,
    key: data.key,
  };
}
