import { shapes, shift } from './music.js';
let ctx, bus;
const notes = new Map(),
  voices = new Set();
export function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    bus = ctx.createGain();
    bus.gain.value = 0.78;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 5;
    bus.connect(compressor).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// Plucked string, a filtered delay loop with a short, progressively damped attack.
function pluck(midi) {
  if (notes.has(midi)) return notes.get(midi);
  const sr = ctx.sampleRate,
    b = ctx.createBuffer(1, Math.ceil(3.2 * sr), sr);
  const out = b.getChannelData(0),
    freq = 440 * 2 ** ((midi - 69) / 12),
    period = sr / freq - 0.5,
    k = Math.floor(period),
    d = period - k;
  let seed = midi,
    avg = 0,
    last = 0;
  for (let i = 0; i < k; i++) {
    seed = (seed * 16807) % 2147483647;
    last = 0.52 * last + 0.48 * (seed / 1073741824 - 1);
    out[i] = last;
    avg += last / k;
  }
  for (let i = 0; i < k; i++) out[i] -= avg;
  for (let i = k; i < out.length; i++) {
    const a = out[i - k],
      b = out[i - k - 1] || 0,
      c = out[i - k - 2] || 0;
    out[i] = ((a + b) * (1 - d) + (b + c) * d) * 0.497;
  }
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    out[i] =
      (0.68 * out[i] +
        0.16 * Math.sin(2 * Math.PI * freq * t) * Math.exp(-2.2 * t) +
        0.06 * Math.sin(4 * Math.PI * freq * t) * Math.exp(-3.2 * t)) *
      Math.min(1, t * 900, (3.2 - t) * 10);
  }
  notes.set(midi, b);
  return b;
}
export function strum(chord, index = 0, start = 0, strength = 0.75, up = false, length = 2.8) {
  const p = shapes(chord)[index];
  if (!p) return false;
  wake();
  let strings = p.midi.slice();
  if (up) strings = strings.reverse().slice(0, 4);
  strings.forEach((m, i) => {
    const at = (start || ctx.currentTime) + i * 0.014;
    const node = ctx.createBufferSource(),
      g = ctx.createGain();
    node.buffer = pluck(m);
    g.gain.setValueAtTime(strength, at);
    g.gain.setTargetAtTime(0.0001, at + Math.max(0.05, length - 0.08), 0.035);
    node.connect(g).connect(bus);
    voices.add(node);
    node.onended = () => voices.delete(node);
    node.start(at);
    node.stop(at + length + 0.12);
  });
  return true;
}
export function silence() {
  for (const v of voices) v.stop();
  voices.clear();
}
const audio = new Audio();
audio.preload = 'metadata';
export const player = {
  playing: false,
  ready: false,
  speed: 1,
  volume: 0.8,
  seconds: 0,
  total: 0,
  backing: [],
  url: null,
  time() {
    return this.url
      ? audio.currentTime
      : this.playing
        ? this.seconds + (ctx.currentTime - this.started) * this.speed
        : this.seconds;
  },
  setSong(song, events, blob) {
    this.pause();
    this.seconds = 0;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    audio.removeAttribute('src');
    audio.load();
    this.total = events.at(-1)?.end || 0;
    this.ready = false;
    this.backing = [];
    if (blob) {
      this.total = 0;
      this.url = URL.createObjectURL(blob);
      audio.src = this.url;
      audio.volume = this.volume;
      audio.playbackRate = this.speed;
    } else if (!song.audioName && events.length) {
      const beat = 60 / song.bpm;
      for (const e of events) {
        const len = e.end - e.start;
        const offsets = song.lab || len < beat * 3.9 ? [0] : [0, 1, 1.5, 2.5, 3, 3.5];
        offsets.forEach((o, j) =>
          this.backing.push({
            t: e.start + o * beat,
            n: shift(e.chord, song.shift),
            up: j === 2 || j === 3 || j === 5,
            vol: [0.78, 0.44, 0.28, 0.35, 0.47, 0.25][j],
            len: Math.min(1.7, len - o * beat),
          }),
        );
      }
      this.ready = true;
    }
  },
  async play() {
    if (!this.ready || this.playing) return;
    if (this.time() >= this.total - 0.03) this.seek(0);
    if (!this.url && !this.seconds && this.backing[0]?.t > 2) this.seconds = this.backing[0].t;
    if (this.url) {
      await audio.play();
      this.playing = !audio.paused;
      return;
    }
    wake();
    this.started = ctx.currentTime;
    this.playing = true;
    this.next = this.backing.findIndex((e) => e.t >= this.seconds - 0.02);
    this.tick();
  },
  tick() {
    if (!this.playing || this.url) return;
    const t = this.time();
    if (t >= this.total) {
      this.pause();
      this.seconds = this.total;
      this.onEnd();
      return;
    }
    while (this.next >= 0 && this.next < this.backing.length && this.backing[this.next].t <= t + 0.13) {
      const x = this.backing[this.next++];
      if (x.t > t - 0.15)
        strum(
          x.n,
          0,
          ctx.currentTime + Math.max(0, x.t - t) / this.speed,
          x.vol,
          x.up,
          x.len / this.speed,
        );
    }
  },
  pause() {
    if (this.playing) this.seconds = this.time();
    this.playing = false;
    audio.pause();
    silence();
  },
  seek(t) {
    const active = this.playing;
    t = Math.max(0, Math.min(t, this.total));
    if (this.url) audio.currentTime = t;
    else {
      this.pause();
      this.seconds = t;
      if (active && t < this.total) this.play();
    }
  },
  setSpeed(x) {
    const active = this.playing;
    this.pause();
    this.speed = x;
    audio.playbackRate = x;
    if (active) return this.play();
  },
  setVolume(x) {
    this.volume = x;
    audio.volume = x;
    if (bus) bus.gain.value = x;
  },
};
audio.onloadedmetadata = () => {
  if (!player.url) return;
  if (!Number.isFinite(audio.duration)) return player.error('Браузер не смог определить длину записи');
  player.total = audio.duration;
  player.ready = true;
  audio.playbackRate = player.speed;
  player.onReady();
};
audio.onended = () => {
  player.playing = false;
  player.onEnd();
};
audio.onerror = () => {
  if (player.url) {
    player.ready = false;
    player.error('Запись не читается. Попробуйте MP3 или WAV.');
  }
};
audio.onpause = () => {
  if (audio.paused && player.playing && player.url) {
    player.playing = false;
    player.onEnd();
  }
};
setInterval(() => player.tick(), 40);
