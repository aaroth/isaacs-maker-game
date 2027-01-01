// Talking: recording a voice with the megaphone, and playing it back in a scene.
//
// A recording is saved as:
//   { id, movieId, created, blob, from, long, gain, levels }
// from and long (seconds) skip the quiet at both ends, levels says how loud it is
// (0 to 255, 30 for each second), so mouths can move with it.

import { h, openDialog, toast } from './ui.js?v=10';
import { VOICES, endOf } from './acting.js?v=10';
import { machine, tick } from './sound.js?v=10';

const LONGEST = 30, STEP = 1 / 30;
const { min, max, round, floor } = Math;

// ---------- recording ----------

/** Measures a recording: where the talking starts and stops, and how loud it is. null: nothing to hear. */
export function measure(buffer) {
  const data = buffer.getChannelData(0), size = floor(buffer.sampleRate * STEP), loud = [];
  for (let i = 0; i + size <= data.length; i += size) { let sum = 0; for (let k = i; k < i + size; k += 2) sum += data[k] * data[k]; loud.push(Math.sqrt(sum / (size / 2))); }
  const top = [...loud].sort((a, b) => b - a)[floor(loud.length * 0.04)] || 0;
  if (top < 0.004) return null;
  const heard = (v) => v > max(0.003, top * 0.1), first = loud.findIndex(heard), last = loud.findLastIndex(heard);
  const from = max(0, first * STEP - 0.08), long = max(0.3, min(buffer.duration, (last + 1) * STEP + 0.15) - from);
  return { from, long, gain: min(6, 0.2 / top), levels: Uint8Array.from(loud, (v) => min(255, round(v / top * 255))) };
}

/** Opens the megaphone. face: a picture of who is going to talk. Gives back a recording (without id), or null. */
export async function recordVoice(name, face) {
  let stream;
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('no microphone');
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (err) {
    console.warn(err);
    await openDialog((close) => h('div.confirm', {}, h('div.confirm-icon', {}, '📣'), h('p.confirm-text', {}, err?.name === 'NotAllowedError' ? 'The microphone is turned off for this page. A grown-up can allow it in the browser.' : "I couldn't find a microphone."),
      h('div.confirm-buttons', {}, h('button.btn.btn-go', { onclick: () => close() }, 'OK'))));
    return null;
  }
  const { audio } = machine(), listen = audio.createAnalyser(), ear = audio.createMediaStreamSource(stream);
  listen.fftSize = 512;
  ear.connect(listen);
  let looking = 0;
  try {
    const blob = await openDialog((close) => {
      const bars = h('div.voice-bars', {}, Array.from({ length: 24 }, () => h('i'))), words = h('p.confirm-text', {}, 'Tap the megaphone and talk!'), waves = new Float32Array(listen.fftSize), past = Array(24).fill(0);
      let recorder = null, began = 0;
      const button = h('button.megaphone', { 'aria-label': 'Talk', onclick: () => {
        if (recorder) { recorder.stop(); button.disabled = true; return; }
        const chunks = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => close(new Blob(chunks, { type: recorder.mimeType }));
        recorder.start();
        began = performance.now();
        button.classList.add('on'); button.setAttribute('aria-label', 'Stop');
        button.replaceChildren(h('span', {}, '⏹'));
        words.textContent = 'Talk now! Tap when you are done.';
        back.hidden = true;
      } }, h('span', {}, '📣'));
      const back = h('button.btn.btn-soft', { onclick: () => close(null) }, 'Go back');
      const box = h('div.confirm.voice', {}, h('div.voice-face', {}, face), h('h2', {}, `${name} says…`), bars, button, words, back);
      looking = setInterval(() => {
        listen.getFloatTimeDomainData(waves);
        let sum = 0; for (const v of waves) sum += v * v;
        past.push(min(1, Math.sqrt(sum / waves.length) * 6)); past.shift();
        [...bars.children].forEach((b, i) => { b.style.height = 6 + past[i] * 42 + 'px'; });
        if (recorder?.state === 'recording' && performance.now() - began > LONGEST * 1000) button.click();
        if (!box.isConnected && recorder?.state === 'recording') recorder.stop();
      }, 50);
      tick();
      return box;
    });
    if (!blob) return null;
    const heard = measure(await audio.decodeAudioData(await blob.arrayBuffer()));
    if (!heard) { toast("I didn't hear anything. Try again!"); return null; }
    return { blob, ...heard };
  } catch (err) {
    console.error(err);
    toast('That did not work. Try again!');
    return null;
  } finally {
    clearInterval(looking);
    ear.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  }
}

// ---------- playing ----------

export class Voices {
  constructor(sounds) { this.sounds = new Map(sounds.map((s) => [s.id, s])); this.buffers = new Map(); this.playing = []; }

  add(sound) { this.sounds.set(sound.id, sound); return this.buffer(sound.id); }

  /** The sound itself, ready to play. */
  buffer(id) {
    if (!this.buffers.has(id)) this.buffers.set(id, (async () => { const s = this.sounds.get(id), m = machine(); return s && m ? m.audio.decodeAudioData(await s.blob.arrayBuffer()) : null; })().catch((e) => { console.warn(e); return null; }));
    return this.buffers.get(id);
  }

  /** Gets every voice of a scene ready, so they start on time. */
  ready(scene) { return Promise.all(scene.items.flatMap((i) => (i.acts || []).filter((a) => a.kind === 'say').map((a) => this.buffer(a.sound)))); }

  /** How far open a mouth is, t seconds into the talking. */
  mouthAt(id, t) {
    const s = this.sounds.get(id);
    if (!s) return 0;
    const at = (s.from + t) / STEP, i = floor(at), a = (s.levels[i] || 0) / 255, b = (s.levels[i + 1] || 0) / 255, v = a + (b - a) * (at - i);
    return min(1, v < 0.12 ? 0 : v * 1.1);
  }

  /** Plays the voices of a scene, from a time in it to another. */
  play(scene, from, to) {
    this.stop();
    const m = machine();
    if (!m) return;
    const { audio, bus } = m, mine = this.turn = {}, zero = audio.currentTime + 0.02 - from;
    for (const item of scene.items) for (const act of item.acts || []) {
      if (act.kind !== 'say' || endOf(act) <= from || act.t >= to) continue;
      const sound = this.sounds.get(act.sound);
      if (!sound) continue;
      this.buffer(act.sound).then((buffer) => {
        if (!buffer || this.turn !== mine) return;
        const { rate, robot } = VOICES[act.voice] || VOICES.mine, now = audio.currentTime, start = max(zero + act.t, now), skip = (start - zero - act.t) * rate;
        const left = min(sound.long - skip, (min(to, endOf(act)) - (start - zero)) * rate);
        if (left <= 0.02) return;
        const src = audio.createBufferSource(), loud = audio.createGain(), parts = [src, loud];
        src.buffer = buffer; src.playbackRate.value = rate; loud.gain.value = sound.gain;
        if (robot) {                                // buzzes like a robot
          const buzz = audio.createOscillator(), ring = audio.createGain(), tin = audio.createBiquadFilter();
          buzz.type = 'square'; buzz.frequency.value = 62; ring.gain.value = 0.35; tin.type = 'bandpass'; tin.frequency.value = 1500; tin.Q.value = 0.5;
          const deep = audio.createGain(); deep.gain.value = 0.65;
          buzz.connect(deep).connect(ring.gain);
          src.connect(ring).connect(tin).connect(loud);
          buzz.start();
          parts.push(buzz, ring, tin, deep);
          loud.gain.value *= 1.9;
        } else src.connect(loud);
        loud.connect(bus);
        src.start(start, sound.from + skip, left);
        this.playing.push(parts);
        src.onended = () => { for (const p of parts) { p.stop && p !== src && p.stop(); p.disconnect(); } this.playing = this.playing.filter((x) => x !== parts); };
      });
    }
  }

  stop() { this.turn = null; for (const [src] of this.playing) { try { src.stop(); } catch { /* it had not started */ } } }
}
