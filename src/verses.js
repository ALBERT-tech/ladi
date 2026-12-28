// Work from original rows only. A suggested verse is never used as a model for the next one.
const vowels = /[аеёиоуыэюяaeiouy]/gi;
const letters = /[\p{L}\p{N}]/u;
const textOf = (r) => r.parts.map((p) => p.text).join('');
function role(label) {
  if (
    /пре.?припев|pre.?chorus|бридж|bridge|проигрыш|соло|solo|intro|outro|вступлен|инстр|кода|переход/i.test(
      label,
    )
  )
    return 'other';
  if (/припев|chorus|рефрен|refrain/i.test(label)) return 'chorus';
  if (/куплет|verse|^\d+[.)]?$/.test(label.toLowerCase())) return 'verse';
  return 'other';
}
function describe(row, index) {
  const text = textOf(row);
  const units = Array.from(text.matchAll(vowels), (m) => m.index);
  const chords = [];
  let offset = 0;
  for (const p of row.parts) {
    if (p.chord) chords.push({ offset, chord: p.chord });
    offset += p.text.length;
  }
  return { index, text, chords, units, weight: units.length || Math.max(1, text.length / 3) };
}
function sections(score) {
  const blocks = [];
  let lines = [],
    kind = '';
  function add(list, tag) {
    if (list.length) blocks.push({ lines: list, kind: tag });
  }
  function flush() {
    // Older saved sheets lost blank lines. Separate a sustained run of unmarked text.
    const last = lines.findLastIndex((l) => l.chords.length);
    const marked = lines.filter((l) => l.chords.length).length;
    if (
      kind !== 'other' &&
      last >= 1 &&
      marked >= 2 &&
      lines.length - last >= 3 &&
      marked >= (last + 1) * 0.5
    ) {
      add(lines.slice(0, last + 1), kind);
      const tail = lines.slice(last + 1);
      add(tail, kind === 'chorus' && tail.length === last + 1 ? 'chorus' : '');
    } else add(lines, kind);
    lines = [];
  }
  for (const [index, r] of score.rows.entries()) {
    if (r.label !== undefined) {
      flush();
      kind = role(r.label);
      continue;
    }
    if (r.breakBefore && !lines.length && kind === 'chorus' && blocks.some((b) => b.kind === 'chorus'))
      kind = '';
    if (r.breakBefore && lines.length && kind !== 'verse') {
      flush();
      kind = '';
    }
    const line = describe(r, index);
    if (
      !letters.test(line.text) ||
      /^\s*(?:припев|проигрыш|соло|вступление|chorus|solo|intro)(?:\s*[xх×(]?\s*\d+.*|[:.!])?\s*$/i.test(
        line.text,
      )
    ) {
      flush();
      kind = '';
      continue;
    }

    lines.push(line);
  }
  flush();
  return blocks;
}

function copyLine(source, target) {
  const text = target.text;
  const starts = Array.from(text.matchAll(/[\p{L}\p{N}]+/gu), (m) => m.index);
  if (!starts.length) return null;
  const marks = [];
  for (const { chord, offset } of source.chords) {
    if (marks.at(-1)?.pos === text.length && text !== source.text) break;
    let pos;
    if (text.toLowerCase() === source.text.toLowerCase()) pos = offset;
    else if (offset <= 1) pos = 0;
    else if (offset >= source.text.trimEnd().length) pos = text.length;
    else {
      const ratio = offset / source.text.length;
      let expected = ratio * text.length;
      if (source.units.length && target.units.length) {
        const sung = source.units.filter((n) => n < offset).length;
        const k = Math.round((sung * target.units.length) / source.units.length);
        if (k < target.units.length) expected = expected * 0.35 + target.units[k] * 0.65;
      }
      const next = starts.filter((x) => x > (marks.at(-1)?.pos ?? -1));
      pos = next.reduce(
        (best, n) => (Math.abs(n - expected) < Math.abs(best - expected) ? n : best),
        next[0] ?? text.length,
      );
    }
    marks.push({ chord, pos });
  }
  const parts = [];
  let at = 0;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    if (i === 0 && m.pos > 0) parts.push({ text: text.slice(0, m.pos) });
    at = marks[i + 1]?.pos ?? text.length;
    parts.push({ chord: m.chord, text: text.slice(m.pos, at), inferred: true });
  }
  return parts;
}
function fit(model, lines) {
  const n = model.lines.length;
  let total = 0;
  for (let i = 0; i < Math.min(lines.length, n); i++) {
    const a = model.lines[i],
      b = lines[i];
    if (
      a.chords.length &&
      b.chords.length &&
      a.chords.map((c) => c.chord).join('/') !== b.chords.map((c) => c.chord).join('/')
    )
      return -1;
    total += Math.min(a.weight, b.weight) / Math.max(a.weight, b.weight);
  }
  return total / Math.min(lines.length, n);
}
export function suggestions(score) {
  const result = new Map(),
    templates = [],
    same = new Map();
  let next = 0;
  const blocks = sections(score);
  for (const [blockIndex, block] of blocks.entries()) {
    const { lines } = block;
    let kind = block.kind;
    if (
      kind === 'chorus' &&
      blocks[blockIndex - 1]?.kind === '' &&
      templates.some((t) => t.kind === 'chorus') &&
      templates.some((t) => !t.kind && t.lines.length === lines.length) &&
      !templates.some((t) => t.kind === 'chorus' && t.lines.length === lines.length) &&
      !lines.some((l) => l.chords.length)
    )
      kind = '';
    if (kind === 'other') continue;
    const marked = lines.filter((l) => l.chords.length).length;
    if (!marked && lines.length === 1 && !kind) continue;
    for (let i = 0; i < lines.length;) {
      const rest = lines.slice(i, i + 65);
      let best = null,
        quality = 0;
      // Equal line counts and similar phrasing take priority over a loose repetition.
      for (const [k, t] of templates.entries()) {
        if (kind && t.kind !== kind && !(kind === 'verse' && !t.kind)) continue;
        if (!kind && t.kind === 'chorus') continue;

        const delta = Math.abs(t.lines.length - rest.length);
        if (t.lines.length > rest.length && delta > Math.max(1, rest.length * 0.33)) continue;
        const sim = fit(t, rest);
        if (sim < 0.58) continue;
        const value =
          sim + (delta === 0 ? 0.19 : 0) + (t.kind === kind && kind ? 0.3 : 0) + (k === next ? 0.13 : 0);
        if (value > quality) {
          quality = value;
          best = { model: t, k };
        }
      }
      const span = best ? Math.min(best.model.lines.length, rest.length) : rest.length;
      for (let j = 0; j < span; j++) {
        const target = rest[j];
        if (target.chords.length) continue;
        const exact = same.get(target.text.toLowerCase());
        const from = exact || best?.model.lines[j];
        if (!from?.chords.length || from.chords.length > 16) continue;
        const parts = copyLine(from, target);
        if (parts) result.set(target.index, parts);
      }
      if (best) next = (best.k + 1) % templates.length;
      i += span;
    }
    for (const l of lines) if (l.chords.length) same.set(l.text.toLowerCase(), l);
    if (marked >= 2 && marked >= lines.length * 0.5 && lines.length <= 64 && templates.length < 48) {
      templates.push(block);
      next = 0;
    }
  }
  return result;
}
export function withSuggestions(base, plan, includeInPractice) {
  const chords = [];
  const rows = base.rows.map((r, row) => {
    if (!r.parts) return r;
    const parts = (plan.get(row) || r.parts).map((p) => {
      if (!p.chord || !includeInPractice) return p;
      const i = chords.length;
      chords.push({ chord: p.chord, row, time: null, original: p.i, inferred: !!p.inferred });
      return { ...p, i };
    });
    return { ...r, parts };
  });
  return { rows, chords: includeInPractice ? chords : base.chords };
}
