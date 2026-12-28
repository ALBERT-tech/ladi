import { chart, shift, normalize, isChord } from './music.js';
import { suggestions, withSuggestions } from './verses.js';

// A draft has a complete ChordPro body. Keep the unreviewed positions separate
// so accepting one occurrence cannot turn the rest into confirmed chords.
export function arrangement(song) {
  const full = chart(song.body);
  if (!Array.isArray(song.unconfirmed)) return { base: full, plan: suggestions(full) };
  const pending = new Set(song.unconfirmed);
  const plan = new Map(),
    chords = [];
  if (!pending.size) return { base: full, plan };
  const rows = full.rows.map((r, row) => {
    if (!r.parts) return r;
    const parts = r.parts.map((p) => {
      if (!p.chord) return p;
      if (pending.has(p.i)) return { text: p.text, chord: p.chord, inferred: true };
      const i = chords.length;
      chords.push(full.chords[p.i]);
      return { ...p, i };
    });
    if (!parts.some((p) => p.inferred)) return { ...r, parts };
    plan.set(row, parts);
    return { ...r, parts: parts.map((p) => (p.inferred ? { text: p.text } : p)) };
  });
  return { base: { rows, chords }, plan };
}

export function remainingHints(song, nextScore) {
  if (!song.unconfirmed?.length) return song.unconfirmed;
  const before = chart(song.body),
    pending = new Set(song.unconfirmed);
  const out = [];
  // Preserve a whole run of untouched lines after inserting or removing a verse.
  const text = (r) => r.label ?? r.parts.map((p) => p.text).join('');
  let tail = 0;
  while (
    tail < Math.min(before.rows.length, nextScore.rows.length) &&
    text(before.rows.at(-1 - tail)) === text(nextScore.rows.at(-1 - tail))
  )
    tail++;
  // A changed/moved token is now the player's own edit.
  for (const [i, row] of nextScore.rows.entries()) {
    let pos = 0;
    const old = new Map();
    const source =
      i >= nextScore.rows.length - tail ? before.rows.length - nextScore.rows.length + i : i;
    for (const p of before.rows[source]?.parts || []) {
      if (p.chord && pending.has(p.i)) old.set(pos, p.chord);
      pos += p.text.length;
    }
    pos = 0;
    for (const p of row.parts || []) {
      if (p.chord && old.get(pos) === p.chord) out.push(p.i);
      pos += p.text.length;
    }
  }
  return out;
}

export function hasFixedChords(song) {
  return !!(song.lab || song.practice || /\[\d+:\d/.test(song.body));
}
export function draft(song, change, duplicate = false) {
  const { base, plan } = arrangement(song);
  const useHints = song.verseHints || song.unconfirmed?.length;
  const score = useHints ? withSuggestions(base, plan, false) : base;
  const fresh = !song.personal || duplicate;
  if (change) {
    const part = score.rows[change.row]?.parts?.[change.part];
    if (!part?.chord || shift(part.chord, song.shift) !== change.from)
      throw Error('Аккорд изменился. Откройте его заново.');
    const name = change.to.trim();
    if (name && !isChord(name)) throw Error('Укажите аккорд, например Am, F# или D/F#.');
    part.chord = name ? shift(name, -song.shift) : '';
    part.inferred = false;
  }
  const lines = normalize(song.body).split('\n'),
    locations = [];
  chart(song.body, locations);
  const unconfirmed = [];
  let n = 0;
  for (const [i, r] of score.rows.entries()) {
    if (!r.parts) continue;
    const line = r.parts
      .map((p) => {
        if (!p.chord) return p.text;
        if (p.inferred) unconfirmed.push(n);
        n++;
        return '[' + p.chord + ']' + p.text;
      })
      .join('');
    lines[locations[i]] = line;
  }
  const body = lines.join('\n');
  if (body.length > 150000 || n > 4000) throw Error('Слишком много аккордов или текста для варианта.');
  const suffix = ' · мой вариант';
  const next = {
    ...song,
    body,
    unconfirmed,
    verseHints: !!song.verseHints && !!unconfirmed.length,
    personal: true,
    demo: false,
    lab: undefined,
    labName: undefined,
    practice: undefined,
    cueMap: undefined,
    sourcePath: undefined,
    collection: undefined,
    midiPractice: undefined,
    referenceSeconds: undefined,
    sourceWeb: song.web || song.sourceWeb,
    web: undefined,
  };
  if (next.lineSync && chart(body).rows.length !== score.rows.length) next.lineSync = undefined;
  if (fresh)
    Object.assign(next, {
      id: crypto.randomUUID(),
      created: Date.now(),
      fav: true,
      title: song.title.slice(0, 150 - suffix.length) + suffix,
      originalId: song.originalId || song.id,
    });
  return next;
}
