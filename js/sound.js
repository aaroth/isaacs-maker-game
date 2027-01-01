// Little sounds made with the Web Audio API, so there are no sound files.

let audio = null;
let bus = null;                  // everything goes through here, so a movie can be recorded
let noise = null;
const KEY = 'isaacs-maker-game.sound';

export function soundOn() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setSoundOn(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
}

/** The sound machine: { audio, bus }, or null if this browser has none. */
export function machine() {
  if (!audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio = new Ctx();
    bus = audio.createGain();
    bus.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (audio.state === 'suspended') audio.resume();
  return { audio, bus };
}
const ready = () => soundOn() && !!machine();

function envelope(t, peak, attack, release) {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  return g;
}

function tone(freq, start, dur, peak = 0.2, type = 'sine', slideTo = null) {
  const t = audio.currentTime + start;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  osc.connect(envelope(t, peak, 0.01, dur)).connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function swish(from, to, peak, release) {
  const t = audio.currentTime;
  const src = audio.createBufferSource();
  src.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + release);
  src.connect(filter).connect(envelope(t, peak, 0.02, release)).connect(bus);
  src.start(t);
  src.stop(t + release + 0.1);
}

const play = (fn) => () => { try { if (ready()) fn(); } catch { /* sound is optional */ } };

export const pop = play(() => tone(520, 0, 0.12, 0.2, 'sine', 980));
export const unpop = play(() => tone(700, 0, 0.14, 0.18, 'sine', 260));
export const splat = play(() => { swish(900, 260, 0.35, 0.16); tone(240, 0, 0.12, 0.16, 'sine', 120); });
export const shutter = play(() => swish(5000, 2000, 0.4, 0.08));
export const tick = play(() => tone(880, 0, 0.07, 0.12, 'triangle'));
export const whoosh = play(() => swish(400, 2400, 0.25, 0.3));
export const nope = play(() => { tone(220, 0, 0.16, 0.16, 'triangle'); tone(165, 0.15, 0.24, 0.16, 'triangle'); });
export const unlock = play(() => {
  tone(523, 0, 0.2, 0.14, 'triangle'); tone(659, 0.09, 0.2, 0.14, 'triangle'); tone(784, 0.18, 0.4, 0.15, 'triangle');
});
export const tada = play(() => {
  for (const [f, s] of [[523, 0], [523, 0.13], [784, 0.26], [1047, 0.4]]) tone(f, s, s > 0.3 ? 0.7 : 0.18, 0.13, 'triangle');
  tone(659, 0.4, 0.7, 0.1, 'triangle');
});

// ---------- noises in a movie ----------

const NOISES = {
  boing: () => tone(190, 0, 0.26, 0.16, 'triangle', 520),
  swing: () => swish(600, 2600, 0.32, 0.2),
  twang: () => { tone(330, 0, 0.3, 0.16, 'sawtooth', 130); swish(1800, 3200, 0.2, 0.2); },
  zap: () => tone(1500, 0, 0.24, 0.13, 'sawtooth', 160),
  hum: () => tone(110, 0, 0.42, 0.13, 'sawtooth', 210),
  magic: () => [784, 988, 1318, 1760].forEach((f, i) => tone(f, i * 0.06, 0.28, 0.09, 'triangle')),
  boom: () => { swish(900, 70, 0.95, 0.55); tone(110, 0, 0.5, 0.4, 'sine', 34); },
  clang: () => { tone(1180, 0, 0.32, 0.1, 'square', 1120); tone(1730, 0, 0.22, 0.07, 'square'); },
  thud: () => { tone(130, 0, 0.2, 0.36, 'sine', 48); swish(300, 120, 0.4, 0.12); },
  poof: () => swish(2400, 300, 0.42, 0.32),
  up: () => tone(260, 0, 0.5, 0.13, 'triangle', 880),
  down: () => tone(880, 0, 0.5, 0.13, 'triangle', 240),
  // For the games.
  hit: () => { swish(1400, 400, 0.4, 0.09); tone(210, 0, 0.1, 0.2, 'square', 90); },
  hurt: () => { tone(420, 0, 0.13, 0.12, 'square', 190); swish(1000, 300, 0.25, 0.08); },
  ouch: () => { tone(330, 0, 0.24, 0.2, 'sawtooth', 110); tone(160, 0.02, 0.2, 0.2, 'sine', 70); },
  coin: () => { tone(988, 0, 0.08, 0.12, 'square'); tone(1319, 0.07, 0.28, 0.12, 'square'); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.25, 0.13, 'triangle')),
  power: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.055, 0.25, 0.12, 'square')),
  take: () => { tone(620, 0, 0.09, 0.15, 'triangle', 930); tone(1240, 0.08, 0.2, 0.11, 'triangle'); },
  chip: () => { swish(1500, 500, 0.32, 0.05); tone(170, 0, 0.06, 0.16, 'square', 90); },
  crumble: () => { swish(1100, 240, 0.5, 0.18); tone(120, 0, 0.12, 0.2, 'triangle', 60); },
  put: () => { tone(300, 0, 0.07, 0.22, 'triangle', 170); swish(700, 300, 0.2, 0.05); },
  snap: () => { swish(5200, 2200, 0.3, 0.06); tone(1320, 0.07, 0.1, 0.07, 'triangle'); tone(1760, 0.14, 0.22, 0.08, 'triangle'); },       // a picture for the hiking book
  tap: () => { tone(380, 0, 0.05, 0.07, 'triangle', 210); swish(1300, 500, 0.1, 0.04); },       // a friend's hammer
  splash: () => swish(700, 2200, 0.35, 0.34),
  fuse: () => swish(5200, 6000, 0.18, 0.5),
  roar: () => { tone(95, 0, 0.8, 0.3, 'sawtooth', 55); swish(300, 120, 0.5, 0.8); },
  door: () => { tone(200, 0, 0.12, 0.12, 'square', 320); tone(320, 0.12, 0.1, 0.1, 'square'); },
  lose: () => [392, 370, 349, 294].forEach((f, i) => tone(f, i * 0.2, 0.3, 0.13, 'triangle')),
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, i === 6 ? 0.9 : 0.2, 0.13, 'square')),
};
export const makeNoise = (name) => play(NOISES[name] || (() => {}))();

// How loud and how sharp a rocket ship roars: [part of the way, loudness, tone in Hz], in order.
const ROARS = {
  launch: [[0, 0.02, 200], [0.06, 0.3, 420], [0.28, 0.42, 620], [0.42, 0.47, 1300], [0.62, 0.32, 900], [1, 0.005, 180]],
  land: [[0, 0.005, 180], [0.45, 0.25, 700], [0.86, 0.5, 900], [0.94, 0.08, 260], [1, 0.005, 160]],
  go: [[0, 0.02, 250], [0.1, 0.3, 700], [0.85, 0.28, 650], [1, 0.02, 250]],
};

/** A rocket ship roaring for dur seconds, from s seconds into it. stop() ends it early. */
export function startRoar(kind, dur, s = 0) {
  if (dur - s < 0.05 || !ready()) return null;
  const now = audio.currentTime, out = audio.createGain(), soft = audio.createBiquadFilter(), shake = audio.createGain(), wobble = audio.createOscillator(), deep = audio.createGain();
  const steps = ROARS[kind].map(([u, loud, hz]) => [u * dur, loud, hz]), next = steps.findIndex(([at]) => at > s), [a, b] = [steps[next - 1], steps[next]], k = (s - a[0]) / (b[0] - a[0]);
  soft.type = 'lowpass'; soft.Q.value = 0.6;
  out.gain.setValueAtTime(a[1] + (b[1] - a[1]) * k, now); soft.frequency.setValueAtTime(a[2] + (b[2] - a[2]) * k, now);
  for (const [at, loud, hz] of steps.slice(next)) { out.gain.linearRampToValueAtTime(loud, now + at - s); soft.frequency.linearRampToValueAtTime(hz, now + at - s); }
  wobble.frequency.value = 17; deep.gain.value = 0.22;             // the rumble
  wobble.connect(deep).connect(shake.gain);
  // The same hiss at three speeds, so nobody hears it going round.
  const hiss = [1, 0.61, 0.37].map((rate) => { const n = audio.createBufferSource(); n.buffer = noise; n.loop = true; n.playbackRate.value = rate; n.connect(soft); return n; });
  soft.connect(shake).connect(out).connect(bus);
  for (const n of [...hiss, wobble]) { n.start(now); n.stop(now + dur - s + 0.05); }
  hiss[0].onended = () => out.disconnect();
  return { stop() { const t = audio.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, 0.05); for (const n of [...hiss, wobble]) try { n.stop(t + 0.3); } catch { /* already over */ } } };
}

/** A motor that hums while you drive. set(speed 0 to 1) makes it faster. */
export function startMotor(low = 55) {
  if (!ready()) return null;
  const o = audio.createOscillator(), o2 = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain(), now = audio.currentTime;
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = low; o2.frequency.value = low * 0.5; f.type = 'lowpass'; f.frequency.value = 260;
  g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.07, now + 0.2);
  o.connect(f); o2.connect(f); f.connect(g).connect(bus); o.start(); o2.start();
  return {
    set(k) { const t = audio.currentTime; o.frequency.setTargetAtTime(low * (1 + k * 1.6), t, 0.1); o2.frequency.setTargetAtTime(low * (0.5 + k * 0.8), t, 0.1); f.frequency.setTargetAtTime(240 + k * 700, t, 0.1); g.gain.setTargetAtTime(0.045 + k * 0.05, t, 0.1); },
    stop() { const t = audio.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.08); o.stop(t + 0.5); o2.stop(t + 0.5); o.onended = () => g.disconnect(); },
  };
}

// ---------- music ----------

// Notes one after another, a dot for "keep still". beat: seconds for each.
export const TUNES = {
  fanfare: { icon: '🎺', label: 'Trumpets', beat: 0.15, wave: 'sawtooth', lead: 'G4 G4 G4 C5 . . G4 . C5 . E5 . . . C5 E5 G5 . . E5 G5 . . . . . F5 F5 F5 A5 . . G5 . E5 . D5 . E5 . C5 . . . . . . .', bass: 'C3 . . . C3 . . . C3 . . . C3 . . . C3 . . . E3 . . . F3 . . . F3 . . . C3 . G3 . G2 . . . C3 . . . C3 . . .' },
  happy: { icon: '😄', label: 'Happy', beat: 0.17, wave: 'triangle', lead: 'C5 . E5 G5 . E5 F5 . A5 . G5 . . . E5 G5 C6 . G5 . A5 . F5 . D5 . . . C5 . E5 G5 . E5 F5 . A5 . G5 . . . D5 F5 E5 . D5 . C5 . . . . . . .', bass: 'C3 . G3 . C3 . F3 . C4 . C3 . G3 . C3 . G3 . F3 . C4 . G3 . D3 . G3 . C3 . G3 . C3 . F3 . C4 . C3 . G3 . G2 . D3 . C3 . G3 . C3 . . .' },
  spooky: { icon: '👻', label: 'Spooky', beat: 0.27, wave: 'sine', lead: 'A4 . C5 . B4 . G#4 . A4 . E5 . D#5 . . . F5 . E5 . C5 . A4 . B4 . G#4 . A4 . . .', bass: 'A2 . . . E3 . . . A2 . . . B2 . . . D3 . . . A2 . . . E2 . . . A2 . . .' },
  space: { icon: '🪐', label: 'Space', beat: 0.2, wave: 'sine', lead: 'C4 G4 C5 E5 G5 E5 C5 G4 A3 E4 A4 C5 E5 C5 A4 E4 F3 C4 F4 A4 C5 A4 F4 C4 G3 D4 G4 B4 D5 B4 G4 D4', bass: 'C2 . . . . . . . A2 . . . . . . . F2 . . . . . . . G2 . . . . . . .' },
  battle: { icon: '⚔️', label: 'Battle', beat: 0.14, wave: 'sawtooth', lead: 'E4 . E4 G4 . E4 A4 . B4 . A4 G4 . E4 D4 . E4 . E4 G4 . E4 D5 . B4 . A4 G4 . A4 B4 .', bass: 'E2 E2 . E2 E2 . E2 . C3 C3 . C3 D3 . D3 . E2 E2 . E2 E2 . E2 . G2 G2 . G2 B2 . B2 .' },
};
// For journeys: one to walk to, and a quiet one for when the stars are out.
const WALKS = {
  trail: { beat: 0.19, wave: 'triangle', lead: 'G4 . C5 . C5 D5 E5 . C5 . G4 . . . G4 . A4 . C5 . C5 B4 A4 . G4 . . . . . G4 . C5 . C5 D5 E5 . G5 . E5 . . . E5 . D5 . E5 D5 B4 . D5 . B4 . C5 . . . . . . .', bass: 'C3 . G3 . C3 . G3 . C3 . G3 . C3 . G3 . F3 . C4 . F3 . C4 . C3 . G3 . C3 . G3 . C3 . G3 . C3 . G3 . E3 . G3 . A2 . E3 . G2 . D3 . G2 . D3 . C3 . G3 . C3 . . .' },
  stars: { beat: 0.34, wave: 'sine', lead: 'E5 . . G5 . . C5 . . . . . D5 . . F5 . . A4 . . . . . C5 . . E5 . . G4 . . A4 . . B4 . . D5 . . C5 . . . . .', bass: 'C3 . G3 . C4 . A2 . E3 . A3 . D3 . A3 . D4 . F2 . C3 . F3 . A2 . E3 . A3 . E2 . B2 . E3 . G2 . D3 . G3 . C3 . G3 . C4 .' },
};
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (n) => 440 * 2 ** ((NAMES[n[0]] + (n[1] === '#' ? 1 : 0) + 12 * (Number(n.at(-1)) + 1) - 69) / 12);

/** Plays a tune again and again, starting s seconds into it. Call more(s) often; stop() fades it out. */
export function startTune(name, s = 0) {
  const tune = TUNES[name] || WALKS[name];
  if (!tune || !ready()) return null;
  const out = audio.createGain(), lead = tune.lead.split(' '), bass = tune.bass.split(' '), zero = audio.currentTime + 0.05 - s;
  out.gain.value = 1;
  out.connect(bus);
  let next = Math.ceil(s / tune.beat);
  const note = (n, at, long, peak, wave) => {
    const o = audio.createOscillator(), g = audio.createGain(), f = audio.createBiquadFilter();
    o.type = wave; o.frequency.value = pitch(n);
    f.type = 'lowpass'; f.frequency.value = 2200;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(f).connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.03);
  };
  const hold = (list, i) => { let n = 1; while (n < 5 && list[(i + n) % list.length] === '.') n++; return n * tune.beat; };
  return {
    more(now) {
      for (; next * tune.beat < now + 0.6; next++) {
        const at = Math.max(audio.currentTime, zero + next * tune.beat), a = lead[next % lead.length], b = bass[next % bass.length];
        if (a !== '.') note(a, at, hold(lead, next % lead.length) * 1.1, tune.wave === 'sawtooth' ? 0.05 : 0.09, tune.wave);
        if (b !== '.') note(b, at, hold(bass, next % bass.length) * 1.1, 0.1, 'triangle');
      }
    },
    stop() { const t = audio.currentTime; out.gain.setValueAtTime(1, t); out.gain.linearRampToValueAtTime(0, t + 0.25); setTimeout(() => out.disconnect(), 400); },
  };
}

/** Everybody claps. */
export const applause = play(() => {
  for (let i = 0; i < 90; i++) {
    const t = audio.currentTime + 0.05 + Math.random() * 2.6, src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = noise; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 1400; f.Q.value = 1.2;
    const loud = 0.16 * Math.min(1, (audio.currentTime + 2.9 - t) / 1.2);
    g.gain.setValueAtTime(Math.max(0.001, loud), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.3, 0.07);
  }
});
