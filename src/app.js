import { createScroller } from './scroll.js';
import { withSuggestions } from './verses.js';
import { lineOnly } from './sync-lines.js';
import { arrangement, draft, hasFixedChords } from './variants.js';
import { shift, shapes, timing, at, formatTime } from './music.js';
import { player, strum, wake } from './sound.js';
import { icon, diagram, esc } from './art.js';
import { accounts } from './account.js';
import { storedSongs, openDB, save, audioFile, validate, portable } from './store.js';
import {
  $,
  all,
  button,
  side,
  list,
  header,
  toolbar,
  hintToggle,
  lyrics,
  rail,
  diagramGrid,
  cards,
  transport,
  wave,
} from './view.js';
import { dialogs } from './dialogs.js';

let songs = [],
  s,
  score,
  sourceScore,
  plan,
  timeline,
  keys = [],
  fav = false,
  follow = true,
  active = -2,
  lastRow = -1;
let loadId = 0,
  mode = false,
  snackTimer,
  offline = false,
  selected = 0,
  lastVol = 0.8,
  lastDraw = -1;
const modal = $('#modal'),
  layout = $('#layout');
const reader = $('#reader');
const scroller = createScroller(reader, {
  blocked: () => modal.open || layout.classList.contains('open'),
  onStop: () => updateScrollSwitch(),
});
function hasSync() {
  return (
    lineOnly(s, score) ||
    ((timeline.exact || s.practice) &&
      !!timeline.events.length &&
      (timeline.matched || (!score.chords.length && !score.rows.some((r) => r.parts))))
  );
}
function syncing() {
  return !!(
    s &&
    player.playing &&
    follow &&
    !scroller.running &&
    (hasSync() || (!s.audioName && !timeline.exact && timeline.events.length))
  );
}
function updateScrollSwitch() {
  const button = $('.scroll-switch');
  const linked = syncing();
  $('#readSpeed').hidden = !scroller.running;
  if (!button) return;
  const on = linked || scroller.running;
  button.classList.toggle('on', on);
  button.classList.toggle('sync', linked);
  button.setAttribute('aria-pressed', String(on));
  button.title = linked
    ? 'Следовать за разметкой'
    : on
      ? 'Остановить прокрутку'
      : 'Прокручивать текст без запуска музыки';
  button.querySelector('span').textContent = linked
    ? hasSync()
      ? 'По меткам'
      : 'По аккордам'
    : 'Автопрокрутка';
}
function speedLabel() {
  $('#scrollSpeed').value = scroller.speed;
  $('#speedValue').textContent = scroller.speed + ' пикс/с';
}
function toggleScroll() {
  if (scroller.running || syncing()) {
    if (player.playing) follow = false;
    scroller.stop();
  } else if (player.playing && hasSync()) {
    follow = true;
    lastRow = -1;
    active = -2;
    paint();
  } else if (!scroller.start()) {
    toast('Весь текст уже на экране. Можно увеличить шрифт.');
  }
  updateScrollSwitch();
}
function practiceHints() {
  return !(
    s.audioName ||
    s.lab ||
    s.practice ||
    sourceScore.chords.some((c) => Number.isFinite(c.time))
  );
}
function updateProjection(duration = 0) {
  score =
    s.verseHints === true && plan.size
      ? withSuggestions(sourceScore, plan, practiceHints())
      : sourceScore;
  timeline = timing(s, score, duration);
}
async function toggleVerseHints(checked) {
  const top = reader.getBoundingClientRect().top;
  const anchor = all('#sheet .line').find((el) => el.getBoundingClientRect().bottom >= top);
  const y = anchor?.getBoundingClientRect().top;
  const t = player.time(),
    playing = player.playing;
  const old = score,
    idx = at(timeline.events, t),
    prev = timeline.events[idx];
  quick({ verseHints: checked });
  updateProjection(s.audioName && player.ready ? player.total : 0);
  $('#verseOption .jumpHint').hidden = !checked;
  $('#verseOption .editDraft').hidden = !checked;
  $('#verseOption small').textContent = checked ? 'Могут быть ошибки' : 'Подсказать в других куплетах';
  if (practiceHints()) {
    const original = old === sourceScore ? idx : old.chords[idx]?.original;
    const dest = checked ? score.chords.findIndex((c) => c.original === original) : original;
    player.setSong(s, timeline.events);
    if (prev && Number.isInteger(dest) && dest >= 0)
      player.seek(timeline.events[dest].start + (t - prev.start));
    else if (prev) player.seek(Math.min(t, player.total));
    else if (t > 0) player.seek(player.total);
  }
  lyrics(s, score, timeline);
  keys = cards(s, score, timeline);
  rail(keys);
  if (anchor) {
    const next = reader.querySelector('[data-row="' + anchor.dataset.row + '"]');
    if (next) reader.scrollTop += next.getBoundingClientRect().top - y;
  }
  active = -2;
  lastRow = -1;
  lastDraw = -1;
  if (playing && practiceHints() && player.time() < player.total) await player.play();
  paint();
}
const narrow = () => window.matchMedia('(max-width: 1020px)').matches;
let profile;
const localKey = (key) => 'ladi.' + (profile && key === 'last' ? profile + '.' : '') + key;
const remember = (key, value) => {
  if (portable) return;
  try {
    localStorage.setItem(localKey(key), value);
  } catch {}
};
const recall = (key) => {
  if (portable) return null;
  try {
    return localStorage.getItem(localKey(key));
  } catch {
    return null;
  }
};
function toast(message) {
  $('#snack').textContent = message;
  $('#snack').classList.add('visible');
  clearTimeout(snackTimer);
  snackTimer = setTimeout(() => $('#snack').classList.remove('visible'), 3800);
}
function report(err) {
  const message =
    err.name === 'QuotaExceededError'
      ? 'Недостаточно места. Изменения не сохранены.'
      : err.message || 'Ошибка хранения';
  if (modal.open && $('#formError')) $('#formError').textContent = message;
  else toast(message);
}
function show(title, html, wide = false) {
  modal.className = wide ? 'wide' : '';
  modal.innerHTML =
    '<div class="modalTitle"><h2>' +
    esc(title) +
    '</h2>' +
    button('close', 'X', 'Закрыть') +
    '</div><div class="modalBody">' +
    html +
    '<div role="alert" id="formError"></div></div>';
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
const close = () => modal.close();
const refresh = () => list(songs, s?.id, fav);
function offlineStatus() {
  $('#offline').innerHTML =
    icon(offline ? 'CloudCheck' : 'CloudOff', 18) +
    (offline ? 'Доступно офлайн' : 'Офлайн-копия не готова');
  $('#offline').classList.toggle('ready', offline);
}
async function cacheApp() {
  if (portable) {
    offline = true;
    $('#offline').innerHTML = icon('Download', 18) + 'Сохранить новый HTML';
    $('#offline').dataset.action = 'portable';
    $('#offline').classList.add('ready');
    $('.libbottom [data-action=backup] span').textContent = 'Копии · режим файла';
    return;
  }
  try {
    if (!('serviceWorker' in navigator)) throw Error('Для офлайн-режима нужен HTTPS или localhost.');
    await navigator.serviceWorker.register('./sw.js');
    const reg = await navigator.serviceWorker.ready;
    offline = !!reg.active;
  } catch (err) {
    toast('Офлайн-доступ не готов. ' + err.message);
  }
  offlineStatus();
}
function render() {
  refresh();
  layout.classList.toggle('emptyApp', !s);
  if (!s) {
    $('#head').innerHTML =
      '<div class="mobileHead">' + button('library', 'Menu', 'Песни') + 'Лады</div>';
    $('#toolbar').innerHTML = '';
    $('#rail').innerHTML = '';
    $('#sheet').innerHTML =
      '<div class="emptyPage"><img src="./pick.svg" alt=""><h2>Песенник пока пуст</h2>' +
      button('new', 'Plus', 'Добавить песню', 'primary', 18, true) +
      button('backup', 'FileInput', 'Из копии', '', 18, true) +
      '</div>';
    $('#transport').innerHTML = '';
    return;
  }
  header(s);
  toolbar(s);
  updateScrollSwitch();
  $('#verseOption').innerHTML = hintToggle(plan.size, s.verseHints === true, 'verseHints');
  if (s.personal && plan.size) $('#verseOption .editDraft span').textContent = 'Править';
  lyrics(s, score, timeline);
  keys = cards(s, score, timeline);
  rail(keys);
  transport(s, player.speed, player.volume);
  active = -2;
  lastRow = -1;
  lastDraw = -1;
  paint();
}
async function select(song, position = 0, resume = false) {
  const id = ++loadId;
  scroller.stop();
  if (song?.id !== s?.id) follow = true;
  player.pause();
  s = song;
  if (!song) {
    player.setSong({}, [], null);
    render();
    return;
  }
  remember('last', s.id);
  ({ base: sourceScore, plan } = arrangement(s));
  updateProjection();
  let blob;
  try {
    if (s.audioName) blob = await audioFile(s.id);
  } catch (err) {
    report(err);
  }
  if (id !== loadId) return;
  player.onReady = () => {
    if (id !== loadId) return;
    timeline = timing(s, score, player.total);
    if (position) player.seek(position);
    paint();
    const ref = s.referenceSeconds || s.lineSync?.duration;
    if (ref && Math.abs(ref - player.total) > 4)
      toast(
        'Длина записи отличается от разметки на ' +
          Math.round(Math.abs(ref - player.total)) +
          ' с. Проверьте версию песни.',
      );
    if (resume) togglePlay().catch(report);
  };
  player.setSong(s, timeline.events, blob);
  render();
  if (!position) $('#reader').scrollTop = 0;
  if (s.audioName && !blob) toast('Запись не найдена. Прикрепите файл повторно.');
  if (!s.audioName) {
    if (position) player.seek(position);
    if (resume) await togglePlay();
    paint();
  }
}
async function commit(next, blob, keep = false) {
  validate(next);
  const pos = keep ? player.time() : 0,
    play = keep && player.playing;
  await save(next, blob);
  const i = songs.findIndex((x) => x.id === next.id);
  if (i === -1) {
    songs.unshift(next);
    fav = false;
    $('#search').value = '';
  } else songs[i] = next;
  close();
  layout.classList.remove('open');
  await select(next, pos, play);
  if (!portable) navigator.storage?.persist?.().catch(() => {});
}
function quick(changes) {
  const old = s;
  const previous = { ...s };
  Object.assign(s, changes);
  save(s).catch((err) => {
    Object.assign(old, previous);
    if (s === old) select(old);
    report(err);
  });
}
function paint() {
  if (!s || !$('#seek')) return;
  const t = player.time(),
    total = player.total;
  const p = total ? Math.min(1, t / total) : 0;
  $('#elapsed').textContent = formatTime(t);
  $('#total').textContent = formatTime(total);
  $('#seek').value = p;
  $('#seek').disabled = !player.ready;
  const play = $('[data-action=play]');
  if (play.dataset.playing !== String(player.playing)) {
    play.dataset.playing = player.playing;
    play.innerHTML = icon(player.playing ? 'Pause' : 'Play', 23);
    play.title = player.playing ? 'Пауза' : 'Играть';
    play.setAttribute('aria-label', play.title);
    layout.classList.toggle('playing', player.playing);
    updateScrollSwitch();
  }
  const coord = Math.floor(p * $('.wave').clientWidth);
  if (coord !== lastDraw) {
    wave(p, timeline.events, total, !!s.audioName);
    lastDraw = coord;
  }
  const lines = lineOnly(s, score);
  const now = at(lines ? s.lineSync.points : timeline.events, t - (s.audioName ? s.offset : 0));
  if (now !== active) {
    active = now;
    highlight(t, now);
  }
}
function highlight(t, now) {
  const lines = lineOnly(s, score),
    line = lines ? s.lineSync.points[now] : null;
  const events = timeline.events,
    e = events[now],
    next =
      events[now + 1] && now !== -1
        ? events[now + 1]
        : events.find((k) => k.start > t - (s.audioName ? s.offset : 0));
  const current = e ? shift(e.chord, s.shift) : '';
  const approx = (cue) => (score.chords[cue?.i]?.inferred ? '≈' : '');
  all('.chord.live,.timeline .live,.diagram.live,.line.live,.line.kara').forEach((x) =>
    x.classList.remove('live', 'kara'),
  );
  const lineEl = line ? $('[data-row="' + line.row + '"]') : null;
  if (lineEl) lineEl.classList.add('kara', 'live');
  const el = e?.i != null ? $('[data-at="' + e.i + '"]') : null;
  if (el) {
    el.classList.add('live');
    el.closest('.line').classList.add('live');
  } else if (e) $('[data-cue="' + now + '"]')?.classList.add('live');
  const card = all('#rail .diagram').find((x) => x.dataset.chord === current);
  if (card) {
    card.classList.add('live');
    const grid = card.parentElement;
    if (
      card.offsetTop < grid.scrollTop ||
      card.offsetTop + card.offsetHeight > grid.scrollTop + grid.clientHeight
    )
      grid.scrollTop = card.offsetTop;
  }
  const target = lineEl || el || $('[data-cue="' + now + '"]');
  if (syncing() && target && target !== lastRow && scroller.follow(target)) lastRow = target;
  let hint = $('#liveHint');
  if (!hint) {
    hint = document.createElement('div');
    hint.id = 'liveHint';
    $('#toolbar').after(hint);
  }
  hint.hidden = !events.length;
  hint.innerHTML =
    '<span>Сейчас</span>' +
    (e
      ? '<button data-chord="' + esc(current) + '">' + approx(e) + esc(current) + '</button>'
      : '<b>Пауза</b>') +
    (next
      ? icon('ChevronRight', 16) +
        '<span>Далее</span><button data-chord="' +
        esc(shift(next.chord, s.shift)) +
        '">' +
        approx(next) +
        esc(shift(next.chord, s.shift)) +
        '</button>'
      : '') +
    '<button class="hintExpand" data-action="mobileChords">' +
    icon('Guitar', 18) +
    ' Схемы</button>';
  if ($('#rail .railfoot') && timeline.exact && !timeline.matched)
    $('#rail .railfoot').innerHTML = e ? 'По LAB · ' + esc(current) : 'Пауза';
  layout.classList.toggle(
    'showHint',
    !!events.length && (!timeline.matched || player.playing || !!s.audioName),
  );
}
async function togglePlay() {
  if (!player.ready) {
    if (s.audioName) ui.audio();
    else toast('Добавьте аккорды в текст или прикрепите запись.');
    return;
  }
  if (player.playing) {
    player.pause();
    scroller.stop();
  } else {
    if (scroller.running && hasSync()) {
      scroller.stop();
      follow = true;
    }
    lastRow = -1;
    active = -2;
    await player.play();
  }
  paint();
  layout.classList.toggle(
    'showHint',
    !!timeline.events.length && (!timeline.matched || player.playing || !!s.audioName),
  );
}
function seek(t) {
  player.seek(t);
  lastRow = -1;
  active = -2;
  paint();
}
function skip(dir) {
  const events = lineOnly(s, score) ? s.lineSync.points : timeline.events,
    off = s.audioName ? s.offset : 0;
  const t = player.time() - off;
  const e =
    dir < 0
      ? [...events].reverse().find((x) => x.start < t - 0.35)
      : events.find((x) => x.start > t + 0.03);
  seek(e ? e.start + off : events.length ? (dir < 0 ? 0 : player.total) : player.time() + dir * 5);
}
function transpose(n) {
  const delta = Math.max(-11, Math.min(11, n));
  if (delta === s.shift) return;
  const t = player.time(),
    playing = player.playing;
  quick({ shift: delta });
  if (!s.audioName) {
    player.setSong(s, timeline.events);
    player.seek(t);
    if (playing) player.play().catch(report);
  }
  header(s);
  toolbar(s);
  updateScrollSwitch();
  lyrics(s, score, timeline);
  keys = cards(s, score, timeline);
  rail(keys);
  active = -2;
  paint();
}
function zoom(by) {
  quick({ zoom: Math.max(-3, Math.min(6, s.zoom + by)) });
  $('#sheet').style.setProperty('--scale', s.zoom * 2 + 'px');
}
let chordTarget;
function detail(name, index = 0, target) {
  chordTarget = target;
  const variants = shapes(name),
    p = variants[index];
  selected = index;
  const summary = p ? p.frets.map((x) => (x < 0 ? '×' : x ? x + p.baseFret - 1 : 0)).join(' · ') : '';
  show(
    'Аккорд ' + name,
    p
      ? `<div class="bigChord" data-name="${esc(name)}">
 ${variants.length > 1 ? button('vprev', 'ChevronLeft', 'Предыдущая позиция') : ''}
 ${diagram(name, index)}
 ${variants.length > 1 ? button('vnext', 'ChevronRight', 'Следующая позиция') : ''}</div>
 <div class="center"><b>${summary}</b><p>Позиция ${index + 1} из ${variants.length}</p>
 ${button('listen', 'Volume2', 'Послушать', 'primary', 18, true)}</div>
 <p class="muted">Слева направо — от толстой струны к тонкой. Цифры в кружках обозначают пальцы от указательного (1) до мизинца (4). × — не играть, ○ — открытая струна.</p>`
      : '<p>Для этого обозначения пока нет схемы. Аккорд сохранён в подборе.</p>',
  );
  if (!target) return;
  const fresh = !s.personal || hasFixedChords(s);
  const title = fresh ? 'Сохранить свой вариант' : 'Сохранить правку';
  const form = document.createElement('form');
  form.id = 'chordEdit';
  form.innerHTML = `<label>Аккорд в этом месте<input name="chord" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(name)}"></label>
  <div class="chordActions"><button type="submit" class="btn primary">${esc(title)}</button><button type="submit" name="remove" class="btn" aria-label="Убрать аккорд">${icon('Trash2', 17)}</button></div>
  <p class="muted">${fresh ? 'Копия попадёт в избранное. Оригинал сохранится.' : 'Изменится только этот аккорд в вашем варианте.'}${hasFixedChords(s) ? ' Точные метки аккордов останутся в оригинале.' : ''}</p>`;
  $('.modalBody').prepend(form);
  form.append($('#formError'));
  const input = form.elements.chord;
  input.onfocus = () => input.select();
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (form.dataset.busy) return;
    const removing = ev.submitter?.name === 'remove';
    try {
      if (!removing && !input.value.trim()) throw Error('Введите аккорд или нажмите на корзину.');
      form.dataset.busy = '1';
      const next = draft(s, { ...target, from: name, to: removing ? '' : input.value }, fresh);
      const top = reader.scrollTop;
      const blob = fresh && s.audioName ? await audioFile(s.id) : undefined;
      if (fresh && s.audioName && !blob)
        throw Error('Нет записи для копирования. Прикрепите её заново.');
      await commit(next, blob);
      reader.scrollTop = top;
      toast(
        portable
          ? 'Скачайте обновлённый HTML для сохранения'
          : fresh
            ? 'Свой вариант добавлен в избранное'
            : 'Правка сохранена',
      );
    } catch (err) {
      delete form.dataset.busy;
      report(err);
    }
  };
}
function variation(step) {
  const name = $('.bigChord').dataset.name,
    len = shapes(name).length;
  detail(name, (selected + step + len) % len, chordTarget);
}
const auth = accounts({
  show,
  close,
  report,
  toast,
  canRefresh: () => !player.playing && !scroller.running && (!modal.open || !!$('#syncState')),
  refresh: async (ids, imported = false) => {
    const next = await storedSongs();
    const current = s;
    songs = next;
    if (imported) {
      fav = false;
      $('#search').value = '';
      layout.classList.remove('open');
    }
    if (imported || !current || ids.includes(current.id)) {
      const target = next.find((item) => item.id === (imported ? ids[0] : current?.id)) || next[0];
      const top = reader.scrollTop;
      await select(target);
      if (target && target.id === current?.id) reader.scrollTop = top;
    } else {
      const i = next.findIndex((item) => item.id === current.id);
      if (i !== -1) next[i] = current;
      refresh();
    }
  },
});
const ui = dialogs({
  show,
  close,
  toast,
  report,
  commit,
  refresh,
  select,
  get: () => ({ s, songs, score: sourceScore, timeline, offline, signed: auth.signed() }),
  add: (items) => {
    songs.unshift(...items);
    fav = false;
    $('#search').value = '';
    refresh();
  },
});
const actions = {
  ...auth.actions,
  ...ui,
  close,
  library: () => {
    if (narrow()) layout.classList.toggle('open');
    else layout.classList.toggle('collapsed');
  },
  all: () => {
    fav = false;
    refresh();
  },
  favs: () => {
    fav = true;
    refresh();
  },
  heart: () => {
    quick({ fav: !s.fav });
    header(s);
    refresh();
  },
  focus: () => {
    mode = !mode;
    layout.classList.toggle('focus', mode);
    if (mode) toast('Режим игры. Для выхода нажмите Esc или ещё раз выберите режим игры.');
  },
  lower: () => transpose(s.shift - 1),
  raise: () => transpose(s.shift + 1),
  reset: () => transpose(0),
  smaller: () => zoom(-1),
  bigger: () => zoom(1),
  auto: toggleScroll,
  play: togglePlay,
  prev: () => skip(-1),
  next: () => skip(1),
  mobileChords: () =>
    show(
      'Аккорды песни',
      keys.length
        ? '<div class="grid full">' + diagramGrid(keys) + '</div>'
        : '<p>В этом тексте ещё нет аккордов.</p>',
    ),
  vprev: () => variation(-1),
  vnext: () => variation(1),
  listen: () => {
    wake();
    strum($('.bigChord').dataset.name, selected);
  },
  speed: () =>
    show(
      'Скорость воспроизведения',
      '<div class="choices">' +
        [0.5, 0.65, 0.75, 0.9, 1, 1.1, 1.25, 1.5]
          .map(
            (x) =>
              '<button class="btn ' +
              (x === player.speed ? 'primary' : '') +
              '" data-speed="' +
              x +
              '">' +
              x +
              '×</button>',
          )
          .join('') +
        '</div>',
    ),
  mute: () => {
    if (player.volume) {
      lastVol = player.volume;
      volume(0);
    } else volume(lastVol);
    $('#volume').value = player.volume;
  },
};
function volume(x) {
  player.setVolume(x);
  $('[data-action=mute]').innerHTML = icon(x ? 'Volume2' : 'VolumeX', 20);
}
document.addEventListener('click', async (ev) => {
  const jump = ev.target.closest('.jumpHint');
  if (jump) {
    const sample = jump.closest('#preview');
    const box = sample?.querySelector('.sampleSheet') || reader;
    const hint = box.querySelector('.inferred');
    if (hint)
      box.scrollTo({
        top: box.scrollTop + hint.getBoundingClientRect().top - box.getBoundingClientRect().top - 42,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    return;
  }
  const b = ev.target.closest('button,[data-action]');
  if (!b) return;
  const d = b.dataset;
  try {
    if (d.action && actions[d.action]) await actions[d.action]();
    else if (d.song) {
      layout.classList.remove('open');
      await select(songs.find((x) => x.id === d.song));
    } else if (d.chord)
      detail(
        d.chord,
        0,
        d.part != null ? { row: +b.closest('[data-row]').dataset.row, part: +d.part } : undefined,
      );
    else if (d.cue != null) seek(timeline.events[+d.cue].start + (s.audioName ? s.offset : 0));
    else if (d.speed) {
      await player.setSpeed(+d.speed);
      $('.speed').textContent = player.speed + '×';
      close();
    }
  } catch (err) {
    report(err);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'scrollSpeed') {
    scroller.speed = e.target.value;
    speedLabel();
    remember('scrollSpeed', scroller.speed);
  }
  if (e.target.id === 'verseHints') toggleVerseHints(e.target.checked).catch(report);
  if (e.target.id === 'search') refresh();
  if (e.target.id === 'seek') seek(+e.target.value * player.total);
  if (e.target.id === 'volume') volume(+e.target.value);
});
document.addEventListener('keydown', (e) => {
  if (modal.open) return;
  if (e.key === 'Enter' && e.target.id === 'search') {
    ui.findSongs();
    return;
  }
  if (e.key === 'Escape') {
    layout.classList.remove('open');
    if (mode) actions.focus();
    return;
  }
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !s) return;
  if (e.code === 'Space' && scroller.running && !player.playing) {
    e.preventDefault();
    if (!e.repeat) toggleScroll();
    return;
  }
  if (e.code === 'Space' && !e.repeat) {
    e.preventDefault();
    togglePlay().catch(report);
  }
  if (e.code === 'ArrowRight') skip(1);
  if (e.code === 'ArrowLeft') skip(-1);
});
modal.addEventListener('click', (e) => {
  if (e.target === modal && e.clientX !== 0) {
    const r = modal.getBoundingClientRect();
    if (
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) &&
      !modal.querySelector('form')
    )
      close();
  }
});
new ResizeObserver(() => {
  lastDraw = -1;
  if (s) paint();
}).observe($('#transport'));
window.addEventListener('resize', () => {
  lastDraw = -1;
  if (s) paint();
});
player.onEnd = () => {
  active = -2;
  paint();
};
player.error = (message) => {
  toast(message);
  paint();
};
setInterval(() => {
  if (player.playing) paint();
}, 65);
async function init() {
  profile = await auth.init();
  side(portable);
  scroller.speed = recall('scrollSpeed');
  speedLabel();
  songs = await openDB(profile);
  cacheApp();
  await select(songs.find((x) => x.id === recall('last')) || songs[0]);
  const openCatalogLink = () => {
    if (location.hash === '#account' && !portable && !modal.open) {
      history.replaceState(null, '', location.pathname + location.search);
      auth.actions.profile().catch(report);
      return;
    }
    if (!['#rock', '#songs', '#choco'].includes(location.hash) || portable) return;
    if (modal.open && !$('#siteForm')) return;
    ui.findSongs(location.hash === '#rock' ? 'timed' : location.hash === '#choco' ? 'choco' : 'plain');
    history.replaceState(null, '', location.pathname + location.search);
  };
  openCatalogLink();
  auth.start().catch(report);
  window.addEventListener('hashchange', openCatalogLink);
  if (portable) toast('Режим файла. Чтобы сохранить изменения, скачайте новый HTML из меню библиотеки.');
}
init().catch((err) => {
  show(
    'Не удалось открыть песенник',
    '<p>Проверьте доступ к хранилищу браузера. ' +
      esc(err.message) +
      '</p>' +
      button('retry', 'RefreshCw', 'Повторить', 'primary', 18, true),
  );
  actions.retry = () => location.reload();
});
