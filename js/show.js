// The show: plays the scenes of a movie one after another, as big as the window.

import { h } from './ui.js?v=3';
import { Stage, HOME } from './stage.js?v=3';
import { setView } from './studio.js?v=3';
import { SETS } from './sets.js?v=3';
import { pop } from './sound.js?v=3';

const LENGTH = 5;                                   // seconds a scene stays on the screen

export class Show {
  constructor(movie, cast, scenes, photos, { onBack, onHome }) {
    Object.assign(this, { movie, cast, scenes, onBack });
    this.photos = new Map(photos.map((p) => [p.id, p]));
    this.stage = new Stage();
    this.scene = this.stage.scene; this.camera = this.stage.camera;
    this.fade = h('div.show-fade');
    this.end = h('div.show-end', { hidden: true }, h('h1', {}, 'The End'), h('div.confirm-buttons', {},
      h('button.btn.btn-go.btn-big', { onclick: () => { pop(); this.play(0); } }, '🔁 Watch again'),
      h('button.btn.btn-soft.btn-big', { onclick: () => { pop(); onBack(); } }, '✏️ Change it'),
      h('button.btn.btn-soft.btn-big', { onclick: () => { pop(); onHome(); } }, 'My movies')));
    this.element = h('div.show', {}, this.fade, this.end, h('button.round.show-back', { title: 'Back to my scenes', 'aria-label': 'Back to my scenes', onclick: () => { pop(); onBack(); } }, '✏️'));
  }

  async start() { setView(this); await this.play(0); }

  async play(n) {
    this.n = n; this.t = 0; this.ready = false;
    this.end.hidden = true;
    const s = this.scenes[n], place = s.place.startsWith('photo:') ? this.photos.get(s.place.slice(6))?.blob || 'castle' : SETS[s.place] ? s.place : 'castle';
    await this.stage.setPlace(place);
    this.stage.look = { ...HOME, ...s.view };
    this.stage.limit(); this.stage.jump();
    const known = new Set(this.cast.map((c) => c.id));
    this.stage.show(s.items.filter((i) => i.type !== 'char' || known.has(i.who)), this.cast);
    this.ready = true;
  }

  box(w, hgt) { const wide = Math.min(w, hgt * 16 / 9), high = wide * 9 / 16; return { x: Math.round((w - wide) / 2), y: Math.round((hgt - high) / 2), w: Math.round(wide), h: Math.round(high) }; }
  resize(w, hgt) { this.stage.resize(w, hgt); }

  update(dt) {
    this.stage.update(dt);
    if (!this.ready) return;
    this.t += dt;
    const last = this.n === this.scenes.length - 1;
    this.fade.style.opacity = String(Math.max(1 - this.t * 2, last ? 0 : (this.t - LENGTH) * 2.5, last ? Math.min(0.72, (this.t - LENGTH) * 2) : 0, 0));
    if (this.t > LENGTH + 0.4 && !last) this.play(this.n + 1);
    if (last && this.t > LENGTH) this.end.hidden = false;
  }

  close() { setView(null); this.stage.close(); }
}
