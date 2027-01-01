// Plays a scene: keeps the time, and makes the noises and voices at the right moments.

import { noisesOf, lengthOf } from './acting.js?v=14';
import { makeNoise, startRoar, startTune } from './sound.js?v=14';

const now = () => (window.__maker?.now || (() => performance.now()))();      // tests can bring their own clock

export class Player {
  constructor(stage, voices) {
    Object.assign(this, { stage, voices, t: 0, playing: false });
    stage.mouthAt = (sound, t) => voices.mouthAt(sound, t);
  }

  play(scene, from = 0, to = lengthOf(scene)) {
    this.stop();
    this.t = from; this.to = to;
    this.started = now() - from * 1000;
    // A long noise that has already begun goes on from the middle.
    this.noises = noisesOf(scene, (item, t) => this.stage.holdAt(item, t)).filter((n) => (n.t >= from - 0.01 || n.t + (n.dur || 0) > from) && n.t < to);
    this.long = [];
    this.voices.play(scene, from, to);
    this.tune = startTune(scene.words?.music, from);
    this.tune?.more(from);
    this.playing = true;
  }

  stop() { if (this.playing) { this.voices.stop(); this.tune?.stop(); for (const n of this.long) n?.stop(); } this.playing = false; }

  /** Moves the time on. Says true when the end was reached. */
  tick() {
    if (!this.playing) return false;
    this.t = (now() - this.started) / 1000;
    this.tune?.more(Math.min(this.t, this.to - 0.6));
    while (this.noises[0]?.t <= this.t) { const n = this.noises.shift(); if (n.dur) this.long.push(startRoar(n.kind, n.dur, Math.max(0, this.t - n.t))); else if (this.t - n.t < 0.3) makeNoise(n.name); }
    if (this.t < this.to) return false;
    this.t = this.to;
    this.stop();
    return true;
  }
}
