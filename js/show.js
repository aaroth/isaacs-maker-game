// The movie theater: the curtain opens, the scenes play one after another, the
// curtain closes and everybody claps. The movie can also be filmed (see film.js).

import { h } from './ui.js?v=12';
import { Stage, HOME } from './stage.js?v=12';
import { setView, getRenderer } from './studio.js?v=12';
import { SETS } from './sets.js?v=12';
import { Player } from './player.js?v=12';
import { Voices } from './voice.js?v=12';
import { lengthOf } from './acting.js?v=12';
import { WordsArt, loadFaces } from './words.js?v=12';
import { pop, applause } from './sound.js?v=12';
import { film } from './film.js?v=12';

const { min, max, floor } = Math;
const CURTAIN = 1.4, FADE = 0.4;                    // seconds
const ease = (u) => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const clock = (s) => `${floor(s / 60)}:${String(floor(s % 60)).padStart(2, '0')}`;

export class Show {
  constructor(movie, cast, scenes, photos, sounds, { onBack, onHome }) {
    const known = new Set(cast.map((c) => c.id));
    Object.assign(this, { movie, cast });
    this.scenes = scenes.map((s) => ({ ...s, items: s.items.filter((i) => i.type !== 'char' || known.has(i.who)) }));
    this.lengths = this.scenes.map(lengthOf);
    this.photos = new Map(photos.map((p) => [p.id, p]));
    this.stage = new Stage();
    this.player = new Player(this.stage, this.voices = new Voices(sounds));
    this.scene = this.stage.scene; this.camera = this.stage.camera;
    this.canvas = getRenderer().domElement;
    this.sheet = h('canvas.show-words');
    this.words = new WordsArt(this.sheet);
    this.fade = h('div.show-fade');
    const own = scenes.at(-1)?.kind === 'end';      // the movie has its own ending
    const button = (kind, words, fn) => h('button.btn.btn-big.' + kind, { onclick: () => { pop(); fn(); } }, words);
    this.end = h('div.show-end', { hidden: true }, h('h1', {}, own ? '👏👏👏' : 'The End'), h('div.confirm-buttons', {},
      button('btn-go', '🔁 Watch again', () => this.start()), button('btn-soft', '💾 Save my movie', () => this.film()),
      button('btn-soft', '✏️ Change it', () => leave(onBack)), button('btn-soft', '🏠 My movies', () => leave(onHome))));
    const leave = (fn) => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); fn(); };
    this.big = h('div.show-paused', { hidden: true }, '▶');
    this.bar = h('div.show-bar', {}, h('i'));
    const small = (icon, label, fn) => h('button.round', { title: label, 'aria-label': label, onclick: () => { pop(); fn(); } }, icon);
    this.tools = h('div.show-tools', {}, small('✏️', 'Back to my scenes', () => leave(onBack)), this.pauseBtn = small('⏸', 'Stop for a moment', () => this.pause()),
      document.fullscreenEnabled && small('⛶', 'Fill the whole screen', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }));
    this.filmNote = h('div.film-note', { hidden: true });
    this.element = h('div.show', {}, this.sheet, this.fade, this.big, this.end, this.bar, this.tools, this.filmNote);
    this.tapped = () => { if (!this.filming && this.end.hidden) this.pause(); };
    this.canvas.addEventListener('click', this.tapped);
    // The movie waits while another tab is in front. Filming goes on by itself afterwards.
    this.hidden = () => { if (!this.end.hidden) return; if (document.visibilityState === 'hidden') this.pause(true); else if (this.filming) this.pause(false); };
    document.addEventListener('visibilitychange', this.hidden);
    this.keys = (e) => { if (e.key === ' ' && !this.filming && this.end.hidden) { e.preventDefault(); this.pause(); } };
    window.addEventListener('keydown', this.keys);
  }

  /** Starts the movie from the beginning. */
  async start() {
    this.end.hidden = true; this.paused = this.stopped = false; this.big.hidden = true; this.pauseBtn.textContent = '⏸';
    this.faces = this.faces || await loadFaces(this.cast);
    if (!this.canvasOn) { this.canvasOn = true; setView(this); }
    this.over = 0;
    this.before = this.scenes[0].words?.curtain && this.scenes[0].kind !== 'end' ? 0 : CURTAIN;       // the theater's own curtain opens first
    await this.load(0);
    if (!this.before) this.roll();
  }

  /** Gets a scene ready, standing still at its first moment. */
  async load(n) {
    this.ready = false;
    this.player.stop();
    const s = this.scenes[n], photo = s.place.startsWith('photo:') && this.photos.get(s.place.slice(6))?.blob;
    await Promise.all([this.stage.setPlace(photo || (SETS[s.place] ? s.place : 'castle')), this.voices.ready(s)]);
    this.stage.look = { ...HOME, ...s.view };
    this.stage.limit(); this.stage.jump();
    this.stage.show(s.items, this.cast);
    this.stage.perform(0);
    this.n = n; this.t = 0; this.now = s; this.length = this.lengths[n]; this.fading = 0;
    this.ready = true;
  }

  roll(from = 0) {
    if (this.paused) { this.wasPlaying = true; return; }         // it starts when the pause is over
    this.player.play(this.now, from, this.length);
  }

  /** Stops the movie for a moment, or goes on. */
  pause(on = !this.paused) {
    if (this.paused === on || this.stopped) return;
    this.paused = on;
    this.big.hidden = !on;
    this.pauseBtn.textContent = on ? '▶️' : '⏸';
    this.camcorder?.pause(on);
    if (on) { this.wasPlaying = this.player.playing; this.player.stop(); } else if (this.wasPlaying) this.roll(this.t);
  }

  /** How far the movie is, in seconds, and how long it is. */
  get done() { return this.lengths.slice(0, this.n).reduce((a, b) => a + b, 0) + min(this.t, this.length || 0); }
  get total() { return this.lengths.reduce((a, b) => a + b, 0); }

  box(w, hgt) { const wide = min(w, hgt * 16 / 9), high = wide * 9 / 16; return (this.frame = { x: Math.round((w - wide) / 2), y: Math.round((hgt - high) / 2), w: Math.round(wide), h: Math.round(high) }); }
  resize(w, hgt) {
    this.stage.resize(w, hgt);
    this.words.resize(w, hgt);
    for (const el of [this.sheet, this.fade]) Object.assign(el.style, { left: this.frame.x + 'px', top: this.frame.y + 'px', width: w + 'px', height: hgt + 'px' });
  }

  update(dt) {
    if (!this.ready || this.stopped) return;
    const last = this.n === this.scenes.length - 1;
    let open = 1, dark = 0;
    if (!this.paused) {
      if (this.before) { this.before = max(0, this.before - dt); open = ease(1 - this.before / CURTAIN); if (!this.before) this.roll(); } else if (this.player.playing) { this.player.tick(); this.t = this.player.t; } else this.fading += dt;
    } else if (this.before) open = ease(1 - this.before / CURTAIN);
    this.stage.perform(this.t);
    this.stage.update(this.paused ? 0 : dt);
    if (this.fading && !last) { dark = min(1, this.fading / FADE); if (this.fading > FADE) { this.fading = 0; this.load(this.n + 1).then(() => this.roll()); dark = 1; } }
    else if (this.n && this.t < FADE) dark = 1 - this.t / FADE;
    const shut = this.now.words?.curtain && this.now.kind === 'end';           // the ending closes its own curtain
    if (this.fading && last) {
      if (!shut) open = 1 - ease(this.fading / 1.1);
      if (!this.over) { this.over = 1; if (!this.filming) applause(); }
      if (this.fading > 1.5 && this.over === 1) { this.over = 2; this.filming?.done(); if (!this.filming) { this.stopped = true; this.end.hidden = false; } }
    }
    this.words.draw(this.now, this.t, this.length, this.cast, this.faces);
    if (open < 1) { this.words.last = null; this.words.curtain(open); }
    this.dark = dark;
    this.fade.style.opacity = String(dark);
    this.bar.firstChild.style.width = this.done / this.total * 100 + '%';
    if (this.filming) { const text = `🔴 Filming your movie… ${clock(this.done)} of ${clock(this.total)}`; if (this.filmText.textContent !== text) this.filmText.textContent = text; }
  }

  /** After each picture is drawn: hands it to the camcorder. */
  after() { this.camcorder?.shoot(this.canvas, this.sheet, this.dark); }

  /** Plays the movie once more, and films it. */
  async film() {
    this.end.hidden = true;
    this.filmText = h('span', {}, 'Getting ready…');
    this.filmNote.replaceChildren(this.filmText, h('button.btn.btn-soft', { onclick: () => this.filming?.stop() }, 'Stop'));
    this.filmNote.hidden = false; this.tools.hidden = true;
    try { await film(this); } finally { this.filming = this.camcorder = null; this.filmNote.hidden = true; this.tools.hidden = false; }
    this.player.stop();
    if (this.element.isConnected) { this.stopped = true; this.big.hidden = true; this.end.hidden = false; }
  }

  close() {
    this.filming?.stop();
    this.canvas.removeEventListener('click', this.tapped);
    document.removeEventListener('visibilitychange', this.hidden);
    window.removeEventListener('keydown', this.keys);
    this.ready = false;
    this.player.stop(); setView(null); this.stage.close();
    for (const f of this.faces?.values() || []) f?.close();
  }
}
