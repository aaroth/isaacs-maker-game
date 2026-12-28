// Little sounds made with the Web Audio API, so there are no sound files.

let audio = null;
let noise = null;
const KEY = 'isaacs-maker-game.sound';

export function soundOn() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setSoundOn(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
}

function ready() {
  if (!soundOn()) return false;
  if (!audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    audio = new Ctx();
    noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (audio.state === 'suspended') audio.resume();
  return true;
}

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
  osc.connect(envelope(t, peak, 0.01, dur)).connect(audio.destination);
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
  src.connect(filter).connect(envelope(t, peak, 0.02, release)).connect(audio.destination);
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
