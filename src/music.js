import db from '@tombatossals/chords-db/lib/guitar.json' with { type: 'json' };
const sharp = 'C C# D D# E F F# G G# A A# B'.split(' '),
  flat = 'C Db D Eb E F Gb G Ab A Bb B'.split(' ');
const clean = (s) => s.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/^H/, 'B').replace('/H', '/B');
const note = (n) => ((n % 12) + 12) % 12;
function index(s) {
  return note(sharp.indexOf(s[0]) + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0));
}
const parse =
  /^([A-G][#b]?)((?:maj|min|sus|add|no|aug|dim|alt|[mMΔø°+0-9()#b,*-])*)(?:\/([A-G][#b]?))?$/;
export const isChord = (s) => parse.test(clean(s));
export function shift(s, n = 0) {
  const m = clean(s).match(parse);
  if (!m || !note(n)) return clean(s);
  const trans = (k) => (m[1].includes('b') ? flat : sharp)[note(index(k) + n)];
  return trans(m[1]) + m[2] + (m[3] ? '/' + trans(m[3]) : '');
}
const names = {
  maj: 'major',
  min: 'minor',
  m: 'minor',
  M: 'major',
  M7: 'maj7',
  min7: 'm7',
  sus: 'sus4',
  m7b5: 'm7b5',
  '+': 'aug',
  '°': 'dim',
  ø: 'm7b5',
  Δ: 'maj7',
};
// Additional standard-tuning voicings for inversions in the Isophonics scores.
// Strings are low E through high E. x is silent, 0 is an open string.
const extra = {
  'Dm/C': ['x30231', '030241'],
  'Asus4/E': ['002230', '001230'],
  'Bb/F': ['113331', '112341', [1]],
  'Bb/A': ['x03331', '002341'],
  'Bbmaj7/F': ['113231', '113241', [1]],
  Em7add11: ['000000', '000000'],
  'B/D#': ['x6444x', '031110', [4]],
  'Bb/D': ['xx0331', '000231'],
  'Eb/Bb': ['668886', '112341', [6]],
  'Fm/Ab': ['4x356x', '201340'],
  'Fm/E': ['032111', '032111', [1]],
  'Fm/Eb': ['xx1111', '001111', [1]],
  'Fm/D': ['xx0111', '000111', [1]],
  'Gm/D': ['xx0333', '000111', [3]],
  'Db/C': ['x36664', '013332', [6]],
  'Db/Ab': ['446664', '112341', [4]],
  'Ab/Eb': ['x66544', '034211', [4]],
  'G7/B': ['x20001', '020001'],
  'Bbm/Db': ['x4332x', '042310'],
  'Eb/G': ['3x134x', '201340'],
};
function customPosition([strings, fingering, bars = []]) {
  const abs = [...strings].map((x) => (x === 'x' ? -1 : Number(x)));
  const baseFret = Math.max(...abs) > 4 ? Math.min(...abs.filter((f) => f > 0)) : 1;
  const rel = (f) => (f > 0 ? f - baseFret + 1 : f);
  return [
    {
      baseFret,
      frets: abs.map(rel),
      fingers: [...fingering].map(Number),
      barres: bars.map(rel),
      midi: abs.flatMap((f, i) => (f < 0 ? [] : [[40, 45, 50, 55, 59, 64][i] + f])),
    },
  ];
}
export function shapes(s) {
  const m = clean(s).match(parse);
  if (!m) return [];
  const canon = (notes) => notes[index(m[1])] + m[2] + (m[3] ? '/' + notes[index(m[3])] : '');
  const added = extra[canon(flat)] || extra[canon(sharp)];
  if (added) return customPosition(added);
  if (m[2] === '1' && !m[3]) {
    const distance = note(index(m[1]) - 4);
    const fret = distance >= 5 ? distance - 5 : distance;
    return customPosition([
      distance >= 5 ? 'x' + fret + 'xxxx' : fret + 'xxxxx',
      distance >= 5 ? '0' + (fret ? 1 : 0) + '0000' : (fret ? '1' : '0') + '00000',
    ]);
  }
  if (m[2] === '5' && !m[3]) {
    const root = note(index(m[1]) - 4),
      onA = root >= 5;
    const f = onA ? root - 5 : root;
    const p = customPosition([
      (onA ? 'x' : '') + '133' + (onA ? 'xx' : 'xxx'),
      (onA ? '0' : '') + '134' + (onA ? '00' : '000'),
    ])[0];
    p.baseFret = f || 1;
    p.midi = p.midi.map((v) => v + f - 1);
    if (!f) {
      p.frets = p.frets.map((x) => (x > 0 ? x - 1 : x));
      p.fingers = p.frets.map((x) => (x === 2 ? 2 : 0));
      p.barres = [2];
    }
    return [p];
  }
  const list = db.chords[db.keys[index(m[1])].replace('#', 'sharp')];
  const suffix = m[2].replace(/^min/, 'm').replace(/^maj$/, '');
  let found;
  if (m[3])
    found = list.find(
      (x) =>
        x.suffix.includes('/') &&
        x.suffix.split('/')[0] === suffix &&
        index(x.suffix.split('/')[1]) === index(m[3]),
    );
  else found = list.find((x) => x.suffix === (names[suffix] || suffix || 'major'));
  return found?.positions || [];
}
const blanks = /^(?:\s*|\s*[|:\-–—/]+\s*)$/;
function chordRow(line) {
  const cols = [...line.matchAll(/[^\s|:]+/g)].filter((m) => !blanks.test(m[0]));
  return cols.length && cols.every((m) => isChord(m[0])) ? cols : null;
}
export function normalize(raw) {
  const lines = raw.replace(/\r/g, '').replace(/\t/g, '    ').split('\n'),
    out = [];
  for (let i = 0; i < lines.length; i++) {
    const chords = chordRow(lines[i]);
    if (!chords) {
      out.push(lines[i].trimEnd());
      continue;
    }
    let text = lines[i + 1] || '';
    if (!text.trim() || /^\s*[{[]/.test(text) || chordRow(text)) {
      out.push(chords.map((m) => '[' + m[0] + ']').join(' '));
      continue;
    }
    for (const m of chords.reverse())
      text = text.slice(0, m.index) + '[' + m[0] + ']' + text.slice(m.index);
    out.push(text.trimEnd());
    i++;
  }
  return out.join('\n');
}
export function metadata(body) {
  const map = {
    t: 'title',
    title: 'title',
    st: 'artist',
    subtitle: 'artist',
    artist: 'artist',
    key: 'key',
    tempo: 'bpm',
  };
  const info = {};
  for (const m of body.matchAll(/^\s*\{(\w+):\s*([^}]+)\}\s*$/gm))
    if (map[m[1]]) info[map[m[1]]] = m[2].trim();
  return info;
}
export function chart(body, locations) {
  const rows = [],
    chords = [];
  let gap = false;
  for (const [index, raw] of normalize(body).split('\n').entries()) {
    const line = raw.trim();
    if (!line) {
      gap = true;
      continue;
    }
    if (line.startsWith('#')) continue;
    if (locations) locations[rows.length] = index;
    const breakBefore = gap && rows.length > 0;
    gap = false;
    const dir = line.match(/^\{(\w+)(?::\s*(.*?))?\}$/);
    if (dir) {
      const label = {
        soc: 'Припев',
        start_of_chorus: 'Припев',
        sov: 'Куплет',
        start_of_verse: 'Куплет',
        sob: 'Бридж',
        start_of_bridge: 'Бридж',
        c: '',
        comment: '',
      }[dir[1]];
      if (label !== undefined) rows.push({ label: dir[2] || label });
      continue;
    }
    if (/^\[[^\]]+\]$/.test(line) && !isChord(line.slice(1, -1)) && !/^\[\d+:/.test(line)) {
      rows.push({ label: line.slice(1, -1) });
      continue;
    }
    if (
      /^(?:\d+[.)]?\s*)?(?:куплет|припев|проигрыш|бридж|вступление|кода|соло|verse|chorus|bridge|intro|outro|solo)\s*\d*:?$/i.test(
        line,
      )
    ) {
      rows.push({ label: line.replace(/:$/, '') });
      continue;
    }
    const parts = [];
    let part = { text: '' },
      start = 0,
      stamp = null;
    for (const m of line.matchAll(/\[([^\]]+)\]/g)) {
      const t = m[1].match(/^(\d+):(\d+(?:[.,]\d+)?)$/);
      if (!t && !isChord(m[1])) continue;
      part.text += line.slice(start, m.index);
      start = m.index + m[0].length;
      if (t) {
        stamp = Number(t[1]) * 60 + Number(t[2].replace(',', '.'));
        continue;
      }
      if (part.text || part.chord) parts.push(part);
      part = { text: '', chord: clean(m[1]), i: chords.length };
      chords.push({ chord: part.chord, row: rows.length, time: stamp });
      stamp = null;
    }
    part.text += line.slice(start);
    if (part.text || part.chord) parts.push(part);
    if (parts.length) rows.push(breakBefore ? { parts, breakBefore } : { parts });
  }
  return { rows, chords };
}
const intervals = {
  1: 0,
  '#1': 1,
  b4: 4,
  bb6: 7,
  bb7: 9,
  b8: 11,
  b9: 1,
  9: 2,
  11: 5,
  b2: 1,
  2: 2,
  b3: 3,
  3: 4,
  4: 5,
  '#4': 6,
  b5: 6,
  5: 7,
  '#5': 8,
  b6: 8,
  6: 9,
  b7: 10,
  7: 11,
};
export function harte(label) {
  if (['N', 'X'].includes(label)) return '';
  const m = label.match(
    /^([A-G][#b]?)(?::?([a-zA-Z0-9#()*.,+\-ø°]*))?(?:\/([A-G][#b]?|[#b]{0,2}\d+))?$/,
  );
  if (!m || label.length > 65) throw Error('Неизвестный аккорд ' + label.slice(0, 65));
  const q = m[2] || '';
  const suf =
    {
      maj: '',
      min: 'm',
      maj6: '6',
      min6: 'm6',
      min7: 'm7',
      min9: 'm9',
      min11: 'm11',
      minmaj7: 'mmaj7',
      hdim7: 'm7b5',
      'maj(*3)': '5',
      'maj(*3,*5)': '1',
      'min(*b3,*5)': '1',
      '(1)': '1',
      'min(*3)': 'm',
      'maj(9)': 'add9',
      'maj(2)': 'add9',
      'maj(4)': 'add11',
      'maj(11)': 'add11',
      'min(9)': 'madd9',
      'min(2)': 'madd9',
      'min(11)': 'madd11',
      'min7(9)': 'm9',
      'min7(11)': 'm7add11',
      'sus4(b7)': '7sus4',
      'sus4(b7,9)': '9sus4',
      '7(#9)': '7#9',
      'sus2(b7)': '7sus2',
      'maj6(9)': '69',
      'maj(*3,9)': 'sus2',
      'maj(*3,2)': 'sus2',
      'min(*b3)': '5',
      'min7(4)': 'm7add11',
      '7(b9)': '7b9',
      '(1,5)': '5',
      '(3,5)': '',
      '(b3,5)': 'm',
    }[q] ?? q;
  const bass =
    m[3] in intervals ? (m[1].includes('b') ? flat : sharp)[note(index(m[1]) + intervals[m[3]])] : m[3];
  return m[1] + suf + (bass && bass !== m[1] ? '/' + bass : '');
}
export function parseLab(source) {
  const data = [];
  let last = 0;
  for (const [i, row] of source.split(/\r?\n/).entries()) {
    if (!row.trim() || row.trim().startsWith('#')) continue;
    const m = row.trim().match(/^(\d*\.?\d+)\s+(\d*\.?\d+)\s+(\S+)$/);
    if (!m || Number(m[1]) + 0.001 < last || Number(m[2]) <= Number(m[1]) || Number(m[2]) > 86400)
      throw Error('Проверьте строку ' + (i + 1) + ' в LAB. Нужны начало, конец и аккорд.');
    const chord = harte(m[3]);
    last = Number(m[2]);
    if (chord) data.push({ start: Number(m[1]), end: last, chord });
  }
  if (!data.length) throw Error('В разметке нет аккордов');
  return data;
}
export function timing(song, score, duration = 0) {
  const beat = 60 / song.bpm;
  let exact = false,
    matched = true,
    events = [];
  if (song.lab) {
    events = parseLab(song.lab);
    exact = true;
    if (
      Array.isArray(song.cueMap) &&
      song.cueMap.length === events.length &&
      events.every((e, i) => {
        const ix = song.cueMap[i];
        return Number.isInteger(ix) && score.chords[ix] && comparable(e.chord, score.chords[ix].chord);
      })
    )
      return { events: events.map((e, i) => ({ ...e, i: song.cueMap[i] })), matched: true, exact };
    matched =
      events.length === score.chords.length &&
      events.every((e, i) => comparable(e.chord, score.chords[i].chord));
  } else {
    const c = score.chords;
    exact = !!c.length && c.every((e, i) => Number.isFinite(e.time) && (!i || e.time > c[i - 1].time));
    if (!song.audioName && !exact && song.practice?.length === c.length) {
      let end = 0;
      events = c.map((e, i) => {
        const start = end;
        end += beat * song.practice[i];
        return { start, end, chord: e.chord };
      });
    } else if (!song.audioName || exact)
      events = c.map((e, i) => ({
        start: exact ? e.time : i * 4 * beat,
        end: exact ? (c[i + 1]?.time ?? (duration || e.time + 4 * beat)) : (i + 1) * 4 * beat,
        chord: e.chord,
      }));
  }
  return { events: events.map((e, i) => ({ ...e, i: matched ? i : null })), matched, exact };
}
function comparable(a, b) {
  const norm = (x) =>
    clean(x).replace(/(^|\/)([A-G][#b]?)/g, (_, prefix, n) => prefix + sharp[index(n)]);
  return norm(a) === norm(b);
}
export const at = (events, t) => events.findIndex((e) => e.start <= t && t < e.end);
export function formatTime(s) {
  s = Math.max(0, Math.floor(s || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
