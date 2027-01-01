// What happens on a journey while you walk (see journey.js for how one is made):
// how far along the trail you are, the day that goes by, resting at camps, and
// spotting animals and special places, which puts a photo in the hiking book.

import * as THREE from 'three';
import { CRITTERS } from './critters.js?v=15';
import { SIGHTS } from './journey.js?v=15';
import { takePhoto } from './studio.js?v=15';
import { makeNoise } from './sound.js?v=15';

const { min, max, hypot, abs, atan2, random, sin, cos } = Math;
const _eye = new THREE.Vector3(), _at = new THREE.Vector3(), _look = new THREE.Vector3(), _way = new THREE.Vector3(), _top = new THREE.Vector3();

/** What a thing to spot is called, like 'a fox'. */
export const spotName = (style) => (CRITTERS[style] || SIGHTS[style])?.name || 'something';
export const spotLabel = (style) => (CRITTERS[style] || SIGHTS[style])?.label || '';

export class Trek {
  /** save: { most, camp, seen: [id], photos: { id: picture } }, from snapshot(). The photos stay when you start again. */
  constructor(game, save) {
    const { level } = game, j = level.journey;
    Object.assign(this, { game, end: j.end, trail: j.trail, many: j.trail.length / 3, camps: j.camps, camp: save?.camp ?? -1, most: save?.most || 0, photos: { ...save?.photos }, seen: new Set(save?.seen) });
    this.spots = level.things.filter((t) => t.type === 'critter' || t.type === 'sight').map((t) => ({ t, critter: game.critters.find((c) => c.t === t), held: 0, at: this.nearest(t) })).sort((a, b) => a.at - b.at);      // in the order you get to them
    this.here = Math.round(this.most * (this.many - 1)); this.day = this.most; this.wait = 0; this.lostFor = 0; this.glint = 0;
    this.find();
    game.sky.time?.(this.day);
  }

  /** The spot of the trail that is closest to a thing. */
  nearest({ x, z }) { const T = this.trail; let n = 0, far = 1e9; for (let i = 0; i < this.many; i++) { const d = hypot(T[i * 3] - x, T[i * 3 + 2] - z); if (d < far) { far = d; n = i; } } return n; }
  /** How far along the trail you are now, from 0 to 1. */
  get far() { return this.here / max(1, this.many - 1); }
  /** Where you go when something goes wrong: the last camp, or the start. */
  get home() { const c = this.camps[this.camp]; return c ? { x: c.x, y: c.y, z: c.z, turn: c.turn } : { ...this.game.level.start }; }

  /** The spot of the trail that is closest to you. */
  find() {
    const h = this.game.hero, T = this.trail, gap = (i) => hypot(T[i * 3] - h.x, T[i * 3 + 2] - h.z) + abs(T[i * 3 + 1] - h.y) * 0.4;
    const best = (a, b) => { let n = a; for (let i = a; i <= b; i++) if (gap(i) < gap(n)) n = i; return n; };
    let i = best(max(0, this.here - 8), min(this.many - 1, this.here + 8));
    if (gap(i) > 13) i = best(0, this.many - 1);
    this.here = i; this.off = gap(i);
    this.most = max(this.most, this.far);
  }

  update(dt) {
    const { game } = this, h = game.hero;
    if ((this.wait -= dt) <= 0) { this.wait = 0.2; if (game.state === 'on') { this.find(); this.rest(); this.wayBack(0.2); } }
    // The day goes by as you walk. Never in one big jump.
    if (this.day < this.most) { this.day = min(this.most, this.day + dt * 0.02); game.sky.time?.(this.day); }
    if (game.state === 'on') this.look(dt);
    // Little lights in the dark.
    if (this.day > 0.78 && random() < dt * 5) { const a = random() * 6.283, r = 2.5 + random() * 9, x = h.x + cos(a) * r, z = h.z + sin(a) * r, y = h.y + 0.5 + random() * 2.2; if (!game.world.at(Math.floor(x), Math.floor(y), Math.floor(z))) game.fx.flame(x, y, z, 0.045, random() < 0.5 ? '#e8ff7a' : '#b8ff9a', 1.1); }
  }

  /** At a camp your hearts fill up, and this is where you come back to. */
  rest() {
    const { game } = this, h = game.hero, n = this.camps.findIndex((c) => hypot(c.x - h.x, c.z - h.z) < 6 && abs(c.y - h.y) < 3.5);
    if (n < 0) return;
    if (h.hearts < h.most && (this.cozy = (this.cozy || 0) + 0.2) > 0.5) { this.cozy = 0; h.hearts = min(h.most, h.hearts + 0.5); makeNoise('heal'); game.fx.sparks(h.x, h.y + h.walker.tall, h.z, '#ff6a80', 6, 2); game.changed(); }
    if (n <= this.camp) return;
    this.camp = n; makeNoise('power');
    game.fx.confetti(h.x, h.y + 1.5, h.z, 30, 3);
    game.tell('camp', n);
  }

  /** Far from the trail: sparkles show the way back. */
  wayBack(dt) {
    const { game, trail: T } = this, h = game.hero;
    this.lostFor = this.off > 15 ? this.lostFor + dt : 0;
    if (this.lostFor < 5) return;
    if (!this.told || game.time - this.told > 20) { this.told = game.time; game.say('Follow the sparkles back to the trail!'); }
    const n = min(this.many - 1, this.here + 1), a = atan2(T[n * 3] - h.x, T[n * 3 + 2] - h.z);
    for (let r = 1.5; r < 6; r += 1.1) { const x = h.x + sin(a) * r, z = h.z + cos(a) * r; game.fx.flame(x, max(h.y, game.world.top(x, z, h.y + 3)) + 0.5, z, 0.08, '#ffe14d', 0.5); }
  }

  // ---------- spotting things ----------

  /** Where to look to see it, and how big it is. */
  target(s, to) {
    const { t, critter } = s;
    if (critter) { to.set(critter.object.position.x, critter.object.position.y + critter.def.tall * critter.size * 0.5, critter.object.position.z); return critter.def.tall * critter.size; }
    const { size } = SIGHTS[t.style];
    to.set(t.x, t.y + size * 0.42, t.z); return size;
  }

  look(dt) {
    const { game } = this, h = game.hero, w = h.walker;
    _eye.set(w.x, w.y + w.tall * 0.85, w.z); game.camera.getWorldDirection(_look);
    const shine = (this.glint -= dt) < 0;
    if (shine) this.glint = 0.45;
    for (const s of this.spots) {
      if (this.seen.has(s.t.id)) continue;
      const size = this.target(s, _at), far = hypot(_at.x - w.x, _at.z - w.z), { critter } = s;
      // A twinkle from far away, so you know there is something.
      if (shine && far < 34 && random() < 0.7) game.fx.flame(_at.x + (random() - 0.5) * size, _at.y + size * (0.3 + random() * 0.5), _at.z + (random() - 0.5) * size, 0.07, '#fff3a0', 0.6);
      const close = critter ? 11 : 6 + size * 0.8;
      _way.copy(_at).sub(_eye);
      const long = _way.length(), open = critter ? 0.5 : size * 0.62;
      if (far > close || abs(_at.y - _eye.y) > 9) { s.held = 0; continue; }
      _way.normalize();
      const facing = _look.dot(_way) > (critter ? 0.72 : 0.62);
      if (!facing || (long > open && game.world.ray(_eye, _way, long - open) && !this.peeps(size, open))) { s.held = 0; continue; }
      if ((s.held += dt) > 0.35) { this.spot(s); return; }
    }
  }

  /** Is the top of it to be seen, over what hides the rest? */
  peeps(size, open) { _top.copy(_at).setY(_at.y + size * 0.42).sub(_eye); const long = _top.length(); return !this.game.world.ray(_eye, _top.normalize(), max(0.1, long - open)); }

  spot(s) {
    const { game } = this, { t, critter } = s, size = this.target(s, _at), again = !!this.photos[t.id];
    this.seen.add(t.id);
    if (critter) critter.goal = null;
    const pic = this.photo(size * (critter ? 0.85 : 0.64));
    if (pic) this.photos[t.id] = pic;
    makeNoise('snap');
    game.fx.sparks(_at.x, _at.y + size * 0.4, _at.z, '#ffe14d', 12, 3);
    game.tell('spotted', { style: t.style, name: spotName(t.style), pic, again });
  }
  /** A photo of what is at _at, from where the hero stands. size: how much around its middle is in the picture. */
  photo(size) {
    const { game } = this, h = game.hero, cam = (this.camera ||= new THREE.PerspectiveCamera(50, 4 / 3, 0.06, 200)), far = max(0.6, _eye.distanceTo(_at));
    cam.position.copy(_eye); cam.lookAt(_at);
    cam.fov = max(16, min(68, atan2(size, far) * 2 * 57.3)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const hide = [h.object, h.hand, h.ride?.object, game.fx.outline, game.fx.cracks, game.fx.bits.mesh, game.fx.puffs.mesh, game.fx.hot.mesh].filter((o) => o?.visible);
    for (const o of hide) o.visible = false;
    let pic = null;
    try { pic = takePhoto(game.scene, cam, 320, 240).toDataURL('image/jpeg', 0.84); } catch (e) { console.error(e); }
    for (const o of hide) o.visible = true;
    return pic;
  }

  /** Everything there is to spot, for the hiking book: [{ id, style, pic, seen }]. */
  get book() { return this.spots.map(({ t }) => ({ id: t.id, style: t.style, pic: this.photos[t.id], seen: this.seen.has(t.id) })); }
  snapshot() { return { most: this.most, camp: this.camp, seen: [...this.seen], photos: this.photos }; }
}
