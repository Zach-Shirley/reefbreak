// All sound is synthesised with Web Audio: no audio files.
// Music: an original, laid-back steel-pan reef groove with a bubbly bass.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'reefbreak';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}

export type Sfx = 'wall' | 'paddle' | 'hit' | 'break' | 'stone' | 'power' | 'catch' | 'lost' | 'life' | 'clear' | 'gameover' | 'launch' | 'ready' | 'wave' | 'click';
// steel-pan voice: sine with a slightly sharp octave and a soft fifth partial
function pan(bus: AudioNode, t: number, f: number, vol: number, dur = 0.6) {
  tone(bus, t, f, vol, dur, 'sine');
  tone(bus, t, f * 2.01, vol * 0.35, dur * 0.5, 'sine');
  tone(bus, t, f * 3.02, vol * 0.12, dur * 0.25, 'sine');
}
const BREAK = [72, 74, 77, 79, 81, 84, 86, 89];
export function sfx(kind: Sfx, combo = 1) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'wall': tone(sfxBus, t, 520, 0.035, 0.05, 'sine'); break;
    case 'paddle': tone(sfxBus, t, 220, 0.12, 0.12, 'sine', 160); noiseHit(t, 0.04, 0.05, 1200); break;
    case 'hit': pan(sfxBus, t, mtof(91), 0.05, 0.25); break;
    case 'break': pan(sfxBus, t, mtof(BREAK[Math.min(BREAK.length - 1, combo - 1)]), 0.08, 0.4); noiseHit(t, 0.06, 0.12, 3000); break;
    case 'stone': tone(sfxBus, t, 140, 0.12, 0.1, 'triangle', 90); break;
    case 'power': tone(sfxBus, t, 600, 0.05, 0.3, 'sine', 1200); break;
    case 'catch': [77, 81, 84, 89].forEach((m, i) => pan(sfxBus, t + i * 0.05, mtof(m), 0.07, 0.3)); break;
    case 'life': [84, 88, 91, 96].forEach((m, i) => tine(sfxBus, t + i * 0.08, mtof(m), 0.08)); break;
    case 'lost': tone(sfxBus, t, 500, 0.12, 0.6, 'triangle', 120); noiseHit(t + 0.1, 0.12, 0.5, 400); break;
    case 'clear': [72, 77, 81, 84, 89, 93].forEach((m, i) => pan(sfxBus, t + i * 0.09, mtof(m), 0.09, 0.6)); break;
    case 'gameover': [72, 69, 65, 60].forEach((m, i) => pan(sfxBus, t + i * 0.18, mtof(m), 0.08, 0.6)); break;
    case 'launch': tone(sfxBus, t, 400, 0.06, 0.12, 'sine', 800); break;
    case 'ready': [84, 91].forEach((m, i) => pan(sfxBus, t + i * 0.09, mtof(m), 0.06, 0.3)); break;
    case 'wave': noiseHit(t, 0.16, 0.7, 700); tone(sfxBus, t, 180, 0.1, 0.5, 'sine', 620); break;
    case 'click': pan(sfxBus, t, mtof(84), 0.05, 0.2); break;
  }
}

// ---- music: 4/4 at 100 BPM, sixteenths, F major ----
let timer = 0, step = 0, next = 0;
const S16 = 60 / 100 / 4;
// F – Dm – Bb – C
const CHORDS = [[53, 57, 60], [50, 53, 57], [46, 50, 53], [48, 52, 55]];
const MEL = [
  [77, -1, -1, 76, 77, -1, 81, -1, -1, -1, 79, -1, 77, -1, -1, -1],
  [74, -1, -1, 72, 74, -1, 77, -1, -1, -1, 76, -1, 74, -1, 72, -1],
  [70, -1, 74, -1, 77, -1, -1, 79, 81, -1, -1, -1, 79, -1, 77, -1],
  [76, -1, -1, -1, 72, -1, 74, -1, 76, -1, 79, -1, -1, -1, -1, -1],
];
const BASS = [0, -1, -1, 0, -1, -1, 7, -1, 0, -1, -1, 0, -1, 12, -1, 7];
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 16) % 4, pos = s % 16, cycle = Math.floor(s / 64);
  const ch = CHORDS[bar];
  const b = BASS[pos];
  if (b >= 0) tone(musicBus, t, mtof(ch[0] - 12 + b), 0.11, S16 * 2.2, 'triangle');
  if (pos % 4 === 2) { pan(musicBus, t, mtof(ch[1] + 12), 0.022, 0.3); pan(musicBus, t, mtof(ch[2] + 12), 0.022, 0.3); }
  if (pos % 2 === 1 && cycle % 2 === 1) pan(musicBus, t, mtof(ch[(pos >> 1) % 3] + 24), 0.012, 0.15);
  const n = MEL[bar][pos];
  if (cycle % 4 !== 3 && n > 0) pan(musicBus, t, mtof(n), 0.06, 0.7);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += S16; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
