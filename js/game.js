// A game being played: a world of blocks, the hero, everybody else, things to
// pick up, shots, explosions, and working out who wins. Screens give it what the
// player wants (see pad.js) and show what it tells them.
//
// A level is saved as:
//   { id, movieId (the game it belongs to), order, name, w, h, d, blocks (squeezed, see world.js), sky, smash,
//     start: { x, y, z, turn }, win: { flag, boss, all }, picture,
//     things: [{ id, type, x, y, z, turn, size?, color?, ... }] }
// type: char { char, boss, how }, weapon { style }, goodie { style }, flag, thing { style }, mover { w, d, by: [x, y, z], secs },
// sign { text, big }, machine (makes new games, see arcade.js), critter { style } and sight { style } (to spot on a journey)
// A level with journey: {...} is a long hike: see journey.js and trek.js.
// x and z are the middle of the thing, y is the bottom.

import * as THREE from 'three';
import { World, lighting } from './world.js?v=15';
import { BLOCKS, ID, SOLID, LIQUID, tilePicture } from './blocks.js?v=15';
import { hangSky } from './skies.js?v=15';
import { Effects, shotMesh } from './fx.js?v=15';
import { GoodieField, GOODIES, finishFlag, mover } from './goodies.js?v=15';
import { Hero } from './hero.js?v=15';
import { Mob, blush } from './mobs.js?v=15';
import { Crew } from './crew.js?v=15';
import { Vehicle, Mount, isVehicle } from './rides.js?v=15';
import { placeSign, signBoxes, signSpot } from './signs.js?v=15';
import { placeMachine, REACH } from './machine.js?v=15';
import { buildPart, dispose } from './parts.js?v=15';
import { paintTexture } from './puppet.js?v=15';
import { POWERS, armName, jobOf } from './rules.js?v=15';
import { Critter } from './critters.js?v=15';
import { Trek } from './trek.js?v=15';
import { makeNoise } from './sound.js?v=15';

const { sin, cos, hypot, min, max, floor, abs, random, ceil } = Math;

/** Loads the paintings of all the characters once, to share: a Map of id -> { part: texture }. */
export async function loadPaints(cast) {
  const all = new Map();
  await Promise.all(cast.map(async (c) => { const one = {}; await Promise.all(Object.entries(c.paint || {}).map(async ([part, blob]) => { try { one[part] = await paintTexture(blob); } catch { /* then without */ } })); all.set(c.id, one); }));
  return all;
}
export const freePaints = (paints) => { for (const one of paints?.values() || []) for (const t of Object.values(one)) t.dispose(); };

// Which things are thin (only the trunk or the pole is in the way), and which aren't in the way at all.
const THIN = { tree: 0.24, pine: 0.2, palm: 0.18, lamp: 0.12, flag: 0.08, balloons: 0.06, cactus: 0.25 }, SOFT = ['flower', 'campfire', 'ball'];

/** The space a thing takes up, for bumping into: { x0, y0, z0, x1, y1, z1 }, or null. */
export function boxOfThing(t, object) {
  if (SOFT.includes(t.style)) return null;
  const k = t.size || 1, box = new THREE.Box3().setFromObject(object), thin = THIN[t.style];
  if (thin) return { x0: t.x - thin * k, x1: t.x + thin * k, z0: t.z - thin * k, z1: t.z + thin * k, y0: t.y, y1: box.max.y * (t.style === 'tree' || t.style === 'pine' ? 0.55 : 1) + t.y * 0.45, vx: 0, vy: 0, vz: 0 };
  return { x0: box.min.x + 0.05, x1: box.max.x - 0.05, z0: box.min.z + 0.05, z1: box.max.z - 0.05, y0: t.y, y1: box.max.y, vx: 0, vy: 0, vz: 0 };
}
export function buildThing(t) {
  const o = buildPart('thing', t.style, t.color);
  o.position.set(t.x, t.y, t.z); o.rotation.y = t.turn || 0; o.scale.setScalar(t.size || 1);
  o.traverse((m) => { m.castShadow = m.receiveShadow = false; });
  o.updateMatrixWorld(true);
  return o;
}
/** A weapon waiting to be picked up. */
export function weaponStand(t) {
  const o = new THREE.Group(), w = buildPart('weapon', t.style, t.color);
  w.traverse((m) => { m.castShadow = false; });
  w.position.y = t.style === 'bigcannon' ? 0.1 : 0.55; if (t.style !== 'bigcannon') w.rotation.z = -0.5;
  o.add(w); o.position.set(t.x, t.y, t.z);
  return o;
}
/** Where a moving platform is at a time: 0 to 1 of the way, there and back again, resting a little at each end. */
export const moverAt = (m, t) => { const u = ((t / (m.secs || 4)) % 2 + 2) % 2, k = min(1, max(0, (u < 1 ? u : 2 - u) * 1.25 - 0.125)); return k * k * (3 - 2 * k); };

export class Game {
  /**
   * level: see above. cast: the characters. paints: from loadPaints. hero: which character to play.
   * open: an open world (blocks stay changed, bad guys come back). save: how far you got, for an open world.
   * carry: { slots, coins } brought along from the level before.
   * tell(what, more): called when something happens: 'say', 'win', 'lost', 'changed', 'hurt', 'back'.
   */
  constructor({ level, cast, paints, hero, creative = false, open = false, save = null, carry = null, view = 'third', tell = () => {} }) {
    Object.assign(this, { level, cast, paints, creative, open, tell });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.06, 200);
    this.state = 'on';                                    // on, lost or won
    this.time = 0; this.view = view; this.smash = level.smash !== false;
    this.world = World.unpack(level.blocks, level.w, level.h, level.d);
    this.far = level.journey ? 92 : open ? 74 : 88;
    this.sky = hangSky(this.scene, level.sky, this.far);
    this.scene.add(this.world.object);
    if (level.sea) this.scene.add(this.sea = wideSea(level));
    this.fx = new Effects(this.scene, this.world);
    this.goodies = new GoodieField(this.scene);
    this.mobs = []; this.shots = []; this.movers = []; this.props = []; this.signs = []; this.arms = []; this.vehicles = []; this.fuses = []; this.flags = []; this.critters = []; this.gone = []; this.later = [];
    this.team = [];                                       // pets that are coming with you, three at most
    this.gotten = new Set(save?.gotten || []);            // what has been picked up or beaten, by id
    const data = cast.find((c) => c.id === hero) || cast.find((c) => jobOf(c).role === 'hero') || cast[0];
    this.hero = new Hero(this, data, this.whereFrom(save));
    this.hero.view = view;
    for (const t of level.things) this.place(t);
    this.crew = new Crew(this, save?.crew);               // the work of friends who build and fix things
    if (save) this.restore(save);
    this.trek = level.journey ? new Trek(this, save?.trek) : null;
    if (carry) { carry.slots.forEach((s, i) => { this.hero.slots[i] = s ? { ...s } : null; }); this.hero.coins = carry.coins; this.hero.hold(); }
    this.total = this.goodies.list.filter((g) => GOODIES[g.kind].count && g.id).length + (this.gotten.size ? level.things.filter((t) => t.type === 'goodie' && GOODIES[t.style]?.count && this.gotten.has(t.id)).length : 0);
    this.found = this.total - this.goodies.list.filter((g) => GOODIES[g.kind].count && g.id).length;
    this.bosses = this.mobs.filter((m) => m.boss);
    this.wants = { flag: !!level.win?.flag && this.flags.length > 0, boss: !!level.win?.boss && level.things.some((t) => t.type === 'char' && t.boss), all: !!level.win?.all && this.total > 0 };
    if (creative && !save?.at && !carry) ['grass', 'planks', 'brick', 'glass', 'red', 'blue', 'lamp'].forEach((k) => this.hero.take({ kind: 'block', id: ID[k], n: 1 }));
  }

  /** Works out the light and draws the whole world. */
  prepare() { this.world.relight(); this.world.box = null; this.world.refresh(); this.update(0.016, IDLE); }

  /** Where the hero starts. The blocks of a journey are as new every time, so look whether there is still room. */
  whereFrom(save) {
    const { level, world } = this, at = save?.at;
    if (!at) return level.start;
    if (!level.journey) return at;
    const x = floor(at.x), y = floor(at.y + 0.05), z = floor(at.z), low = world.top(at.x, at.z, at.y + 0.3);
    if (!SOLID[world.at(x, y, z)] && !SOLID[world.at(x, y + 1, z)] && low >= 0 && at.y - low < 4) return at;
    const c = level.journey.camps[save.trek?.camp];
    return c ? { x: c.x, y: c.y, z: c.z, turn: c.turn } : level.start;
  }

  place(t) {
    if (t.type === 'critter') { this.critters.push(new Critter(this, t)); return; }
    if (t.type === 'char') {
      const c = this.cast.find((o) => o.id === t.char);
      if (!c || this.gotten.has(t.id)) return;
      this.mobs.push(new Mob(this, t, c));
    } else if (t.type === 'goodie') { if (!this.gotten.has(t.id)) this.goodies.add(t.style, t.x, t.y, t.z, { id: t.id, size: t.size }); } else if (t.type === 'weapon') {
      if (this.gotten.has(t.id)) return;
      const o = weaponStand(t); this.scene.add(o);
      this.arms.push({ ...t, object: o });
    } else if (t.type === 'flag') {
      const o = finishFlag(); o.position.set(t.x, t.y, t.z); o.rotation.y = t.turn || 0; this.scene.add(o);
      this.flags.push({ ...t, object: o });
    } else if (t.type === 'mover') {
      const o = mover(t); this.scene.add(o);
      this.movers.push({ ...t, object: o, box: { vx: 0, vy: 0, vz: 0 } });
      this.moveMover(this.movers.at(-1), 0);
    } else if (isVehicle(t)) this.vehicles.push(new Vehicle(this, t));
    else if (t.type === 'thing' || t.type === 'machine') { const o = t.type === 'machine' ? placeMachine(t) : buildThing(t); this.scene.add(o); this.props.push({ ...t, object: o, box: boxOfThing(t, o) }); } else if (t.type === 'sign') { const o = placeSign(t); this.scene.add(o); this.signs.push({ ...t, object: o, boxes: signBoxes(t), spot: signSpot(t) }); }
  }

  // ---------- every moment ----------

  update(dt, inp) {
    this.time += dt;
    for (const m of this.movers) this.moveMover(m, dt);
    this.hero.update(dt, inp);
    for (const v of this.vehicles) v.update(dt);
    this.crew.update(dt);
    for (const m of this.mobs) if (m.alive) m.update(dt);
    if (this.mobs.some((m) => !m.alive)) this.mobs = this.mobs.filter((m) => { if (!m.alive) this.gone.push(m); return m.alive; });
    this.fly(dt);
    this.burnFuses(dt);
    if (this.state === 'on') { this.pickUp(dt); this.checkWin(); this.checkEdge(dt); }
    for (const l of this.later) l.wait -= dt;
    for (const l of this.later.filter((o) => o.wait <= 0)) l.go();
    this.later = this.later.filter((o) => o.wait > 0);
    for (const c of this.critters) c.update(dt);
    this.trek?.update(dt);
    this.goodies.update(dt, this.hero);
    for (const p of this.props) p.object.traverse((o) => o.userData.tick?.(this.time));
    for (const f of this.flags) f.object.tick(this.time);
    const list = this.mobs.filter((m) => m.object.visible).map((m) => ({ x: m.x, y: m.y, z: m.z, r: m.walker.r }));
    if (this.hero.object.visible && !this.hero.ride) list.push({ x: this.hero.x, y: this.hero.y, z: this.hero.z, r: this.hero.walker.r });
    for (const c of this.critters) if (c.object.visible && c.def.move !== 'swim') list.push({ x: c.x, y: c.y, z: c.z, r: c.def.tall * c.size * 0.26 });
    for (const v of this.vehicles) list.push({ x: v.x, y: v.y, z: v.z, r: v.walker.r * 1.15 });
    this.fx.shadows(list);
    this.fx.update(dt);
    this.world.refresh(3, this.hero);
    // It gets darker for everybody when the hero is in a cave.
    const [sky, lamp] = this.world.lightAt(this.hero.x, this.hero.y + 1, this.hero.z), k = max(0.22 + 0.78 * sky, lamp * 0.95);
    this.glow = (this.glow ?? k) + (k - (this.glow ?? k)) * min(1, dt * 4);
    this.sky.bright(this.glow);
    this.sky.update(dt, this.camera);
  }
  /** The world stops somewhere: say so. */
  checkEdge(dt) {
    const o = this.hero.ride?.walker || this.hero.walker, out = o.x < o.r + 0.2 || o.z < o.r + 0.2 || o.x > this.world.w - o.r - 0.2 || o.z > this.world.d - o.r - 0.2;
    this.edgeWait = (this.edgeWait || 0) - dt;
    if (out && this.edgeWait <= 0) { this.edgeWait = 9; this.say('This is the end of the world. Turn around!'); }
  }
  resize(w, h) { this.camera.aspect = w / h; this.camera.fov = w > h ? 62 : 78; this.camera.updateProjectionMatrix(); }

  say(text) { this.tell('say', text); }
  changed() { this.tell('changed'); }

  /** Boxes to bump into near a spot, besides the blocks. */
  solidsNear(x, z) {
    const out = [];
    for (const m of this.movers) if (abs(m.box.x0 + m.box.x1 - x * 2) < 12 && abs(m.box.z0 + m.box.z1 - z * 2) < 12) out.push(m.box);
    for (const p of this.props) if (p.box && x > p.box.x0 - 2.5 && x < p.box.x1 + 2.5 && z > p.box.z0 - 2.5 && z < p.box.z1 + 2.5) out.push(p.box);
    for (const s of this.signs) if (abs(s.x - x) < 5 && abs(s.z - z) < 5) out.push(...s.boxes);
    return out.length ? out : NONE;
  }

  moveMover(m, dt) {
    const k = moverAt(m, this.time), [bx, by, bz] = m.by || [0, 0, 0], x = m.x + bx * k, y = m.y + by * k, z = m.z + bz * k, b = m.box, was = m.object.position;
    b.vx = dt ? (x - was.x) / dt : 0; b.vy = dt ? (y - was.y) / dt : 0; b.vz = dt ? (z - was.z) / dt : 0;
    was.set(x, y, z);
    Object.assign(b, { x0: x - m.w / 2, x1: x + m.w / 2, z0: z - m.d / 2, z1: z + m.d / 2, y0: y - 0.4, y1: y });
  }

  /** The sign with writing on it that you are close to and looking at, or null. */
  signNear() {
    const h = this.hero.walker, eye = _eye.set(h.x, h.y + h.tall * 0.85, h.z);
    let best = null, near = 1;
    this.camera.getWorldDirection(_look);
    for (const s of this.signs) {
      const { x, y, z, far } = s.spot;
      if (!s.text || hypot(x - h.x, z - h.z) / far >= near || abs(y - eye.y) > far) continue;
      _way.set(x, y, z).sub(eye);
      const long = _way.length();
      // Behind you, or behind a wall: not that one.
      if (_look.dot(_to.set(x, y, z).sub(this.camera.position).normalize()) < 0.3 || (long > 0.6 && this.world.ray(eye, _way.normalize(), long - 0.4))) continue;
      near = hypot(x - h.x, z - h.z) / far; best = s;
    }
    return best;
  }

  /** The game machine you are close enough to play, or null. */
  machineNear() {
    const h = this.hero;
    if (h.ride) return null;
    let best = null, near = REACH;
    for (const p of this.props) if (p.type === 'machine' && abs(p.y - h.y) < 1.6) { const far = hypot(p.x - h.x, p.z - h.z); if (far < near) { near = far; best = p; } }
    return best;
  }

  ridesNear(hero) { return [...this.vehicles, ...this.mobs.filter((m) => !m.bad && m.alive && m.job.ride && hypot(m.x - hero.x, m.z - hero.z) < 5).map((m) => (m.mount ||= new Mount(m)))]; }

  // ---------- picking things up ----------

  pickUp(dt) {
    const h = this.hero, w = h.walker, reach = w.r + 0.6, near = (o, up = 0.9) => hypot(o.x - w.x, o.z - w.z) < reach + (h.ride ? 0.7 : 0) && o.y < w.y + w.tall + 0.3 && o.y + up > w.y - 0.2;
    for (const g of [...this.goodies.list]) {
      if (g.wait > 0) { g.wait -= dt; continue; }
      if (g.falls) { const top = this.world.top(g.x, g.z, g.y + 0.5); if (g.y > top + 0.02 && top >= 0) g.y = max(top, g.y - dt * 7); }
      if (g.gone || !near(g)) continue;
      if (g.kind === 'heart' && h.hearts >= h.most) continue;
      this.goodies.remove(g);
      if (g.id) this.gotten.add(g.id);
      const color = { coin: '#ffd23f', gem: '#8df3ff', heart: '#ff6a80' }[g.kind] || '#ffffff';
      this.fx.sparks(g.x, g.y + 0.6, g.z, color, 10, 3);
      if (GOODIES[g.kind].count) { h.coins += g.kind === 'gem' ? 5 : 1; if (g.id) this.found++; makeNoise('coin'); } else if (g.kind === 'heart') { h.hearts = min(h.most, h.hearts + 1); makeNoise('heal'); } else {
        const p = POWERS[g.kind]; h.power[g.kind] = p.secs; makeNoise('power'); this.say(p.say);
        if (this.open && g.id) this.later.push({ wait: 60, go: () => { this.gotten.delete(g.id); this.goodies.add(g.kind, g.x, g.y, g.z, { id: g.id }); } });
      }
      this.changed();
    }
    for (const a of [...this.arms]) {
      a.object.rotation.y += dt * 1.6;
      if (!near(a)) { a.told = false; continue; }
      if (a.told) continue;
      a.told = true;
      if (!h.take({ kind: 'weapon', style: a.style, color: a.color }, true)) { this.say('Your bag is full!'); continue; }
      this.arms.splice(this.arms.indexOf(a), 1);
      this.gotten.add(a.id);
      dispose(a.object); a.object.removeFromParent();
      makeNoise('take'); this.say(armName(a.style) + '!');
      this.fx.sparks(a.x, a.y + 0.7, a.z, '#ffe14d', 14, 3);
    }
  }
  drop(kind, x, y, z) { this.goodies.add(kind, x, y, z, { falls: true, wait: 0.35 }); }

  // ---------- being hurt and winning ----------

  hurtHero(amount, by = null, always = false) {
    const h = this.hero, w = h.walker;
    if (this.state !== 'on' || h.power.star > 0 || (h.sore > 0 && !always) || (always && h.sore > 0.45)) return;
    // A shield stops half, if you are facing what hits you.
    if (by && [h.puppet.data.weapons.L, h.puppet.data.weapons.R].some((o) => o?.style === 'shield')) { const a = Math.atan2(by.x - w.x, by.z - w.z); if (abs(Math.atan2(sin(a - h.turn), cos(a - h.turn))) < 1.2) { amount *= 0.5; makeNoise('clang'); } }
    amount = max(0.5, Math.round(amount * 2) / 2);
    h.hearts = max(0, h.hearts - amount);
    h.sore = 1; h.red = 0.18; h.shake = 0.6; blush(h.puppet, '#ff3020');
    if (by && !h.ride) { const dx = w.x - by.x, dz = w.z - by.z, d = hypot(dx, dz) || 1; w.vx = dx / d * 7; w.vz = dz / d * 7; w.vy = max(w.vy, 4.5); w.ground = false; w.sinceGround = 9; }
    makeNoise('ouch');
    this.tell('hurt');
    this.changed();
    if (h.hearts <= 0) {
      this.state = 'lost';
      if (h.ride) h.getOff();
      makeNoise('lose');
      this.later.push({ wait: 1.9, go: () => (this.open ? this.comeBack() : this.tell('lost')) });
    }
  }
  /** Open world: out of hearts brings you back to the start, with everything you have. */
  comeBack() {
    const s = this.level.start;
    this.backTo(s);
    this.tell('back'); this.changed();
  }
  /** On a journey: back to the last camp. */
  toCamp() { if (this.hero.ride) this.hero.getOff(); this.backTo(this.trek.home); this.hero.yaw = this.hero.turn = this.trek.home.turn || 0; this.trek.find(); this.changed(); }
  backTo(s) {
    const h = this.hero;
    h.hearts = h.most; h.walker.place(s.x, s.y, s.z); h.safe = { ...s }; h.sore = 2; h.flying = false;
    this.state = 'on';
    for (const m of this.mobs) m.angry = 0;
    this.fx.poof(s.x, s.y + 0.8, s.z, 1.2);
  }

  mobBeaten(m, fell) {
    this.gotten.add(m.placed.id);
    const x = m.x, z = m.z, y = max(m.y, 0);
    if (!fell) { const n = m.boss ? 8 : 1; for (let i = 0; i < n; i++) this.drop(random() < 0.35 || (m.boss && i < 3) ? 'heart' : 'coin', x + (n > 1 ? cos(i) * 1.6 : 0), y + 0.4, z + (n > 1 ? sin(i) * 1.6 : 0)); }
    if (this.open && !m.boss) this.later.push({ wait: 75, go: () => { this.gotten.delete(m.placed.id); const at = m.home; if (hypot(at.x - this.hero.x, at.z - this.hero.z) > 14) this.place(m.placed); else this.later.push({ wait: 20, go: () => { this.gotten.delete(m.placed.id); this.place(m.placed); } }); } });
    if (m.boss) { this.bosses = this.bosses.filter((b) => b !== m); this.say('You beat the boss!'); makeNoise('power'); }
    this.changed();
  }

  /** What there is to do, and what is done: [{ what, done, words }] */
  get goals() {
    const out = [];
    if (this.wants.boss) out.push({ what: 'boss', done: !this.bosses.length });
    if (this.wants.all) out.push({ what: 'all', done: this.found >= this.total, words: `${this.found}/${this.total}` });
    if (this.wants.flag) out.push({ what: 'flag', done: this.touched && out.every((o) => o.done) });
    return out;
  }
  checkWin() {
    const h = this.hero;
    let at = false;
    for (const f of this.flags) if (hypot(f.x - h.x, f.z - h.z) < 1.3 + h.walker.r && abs(f.y - h.y) < 3) at = true;
    if (at && !this.touched && this.wants.flag) { const left = this.goals.find((g) => !g.done && g.what !== 'flag'); if (left && !this.toldFlag) { this.toldFlag = true; this.say(left.what === 'boss' ? 'Beat the boss first!' : 'Collect everything first!'); } }
    if (!at) this.toldFlag = false;
    this.touched = at;
    const goals = this.goals;
    if (!goals.length || this.wonAlready || !goals.every((g) => g.done)) return;
    this.wonAlready = true;
    if (!this.open) this.state = 'won';
    makeNoise('win');
    for (let i = 0; i < 5; i++) this.later.push({ wait: i * 0.35, go: () => this.fx.confetti(h.x, h.y + 1.5, h.z, 40, 4) });
    h.act = { name: 'cheer', t: 0, dur: 2.25, rate: 1 };
    this.later.push({ wait: this.open ? 0.2 : 2.2, go: () => this.tell('win') });
  }

  // ---------- shots ----------

  /** Somebody shoots: see SHOTS and ARMS for the numbers. by: who, so nobody hits their own side. */
  fire({ from, to, look, speed, drop = 0, hurt, boom = 0, soft = false, by, scale = 1, spread = 0 }) {
    let dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const flat = hypot(dx, dz), t = max(0.05, hypot(flat, dy) / speed);
    if (spread) { const c = cos(spread), s = sin(spread); [dx, dz] = [dx * c - dz * s, dx * s + dz * c]; }
    const m = shotMesh(look, scale);
    this.scene.add(m);
    this.shots.push({ x: from.x, y: from.y, z: from.z, vx: dx / t, vy: dy / t + drop * t / 2, vz: dz / t, drop, hurt, boom, soft, by, good: !(by instanceof Mob && by.bad), life: 4, mesh: m, look, r: max(...look.size.slice(0, 2)) * scale });
  }

  fly(dt) {
    for (const s of this.shots) {
      s.life -= dt; s.vy -= s.drop * dt;
      const steps = ceil(hypot(s.vx, s.vy, s.vz) * dt / 0.4) || 1, d = dt / steps;
      for (let i = 0; i < steps && s.life > 0; i++) {
        s.x += s.vx * d; s.y += s.vy * d; s.z += s.vz * d;
        const id = this.world.at(floor(s.x), floor(s.y), floor(s.z));
        if (SOLID[id] || (id && BLOCKS[id].liquid && s.vy < 0 && !s.look.glow)) { this.land(s, null, id); break; }
        const inside = (o, w) => abs(s.x - w.x) < w.r + s.r + 0.08 && abs(s.z - w.z) < w.r + s.r + 0.08 && s.y > w.y - 0.15 && s.y < w.y + w.tall + 0.2;
        if (s.good) { const m = this.mobs.find((o) => o.bad && o.alive && inside(o, o.walker)); if (m) { this.land(s, m); break; } } else if (inside(this.hero, this.hero.walker)) { this.land(s, this.hero); break; }
        for (const p of this.solidsNear(s.x, s.z)) if (s.x > p.x0 && s.x < p.x1 && s.y > p.y0 && s.y < p.y1 && s.z > p.z0 && s.z < p.z1) { this.land(s, null, 0); break; }
      }
      s.mesh.position.set(s.x, s.y, s.z);
      s.mesh.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      if (s.look.stars) { this.fx.flame(s.x, s.y, s.z, 0.07, ['#ffe14d', '#ff9ad5', '#9ad8ff'][floor(random() * 3)], 0.3); s.mesh.rotateZ(this.time * 9); } else if (s.look.smoke && random() < 0.5) this.fx.smoke(s.x, s.y, s.z, 0.1); else if (s.look.glow && s.look.size[2] < 0.19 && random() < 0.6) this.fx.flame(s.x, s.y, s.z, 0.09, s.look.color, 0.2);
    }
    this.shots = this.shots.filter((s) => { if (s.life > 0) return true; s.mesh.removeFromParent(); return false; });
  }
  land(s, who, id = 0) {
    s.life = 0;
    if (s.boom) { this.boom(s.x, s.y, s.z, s.boom, s.hurt, { good: s.good, soft: s.soft, by: s.by, color: s.soft ? '#ffe14d' : null }); return; }
    if (who === this.hero) this.hurtHero(s.hurt, { x: s.x - s.vx, z: s.z - s.vz }); else if (who) { who.hurt(s.hurt, { x: s.x - s.vx, z: s.z - s.vz }, 0.6); makeNoise('hit'); } else {
      this.fx.sparks(s.x - s.vx * 0.01, s.y, s.z - s.vz * 0.01, s.look.color, 5, 2);
      if (id === ID.tnt && s.good && this.smash) { const x = floor(s.x), y = floor(s.y), z = floor(s.z); this.light(x, y, z); }
    }
  }

  /** Blows up. good: it was the hero's (so it can't hurt the hero), soft: it doesn't break blocks. */
  boom(x, y, z, size, hurt, { good = true, soft = false, by = null, color = null, blast = false } = {}) {
    makeNoise(soft ? 'magic' : 'boom');
    this.fx.boom(x, y, z, size, color);
    if (!soft) this.hero.shake = max(this.hero.shake, min(1, 5 / max(1, hypot(x - this.hero.x, z - this.hero.z))));
    const close = (w) => { const dx = max(0, abs(w.x - x) - w.r), dz = max(0, abs(w.z - z) - w.r), dy = max(0, w.y - y, y - w.y - w.tall); return hypot(dx, dy, dz); };
    if (good || blast) for (const m of [...this.mobs]) { const d = close(m.walker); if (m.bad && m.alive && d < size) m.hurt(hurt * (d < size * 0.5 ? 1 : 0.6), { x, z }, soft ? 0.7 : 1.5); }
    if ((!good || blast) && close(this.hero.walker) < size) this.hurtHero(blast ? 1 : hurt, { x, z });
    if (soft || !this.smash) return;
    const R = size * 0.82, w = this.world;
    let shown = 0;
    for (let i = floor(x - R); i <= floor(x + R); i++) for (let j = floor(y - R); j <= floor(y + R); j++) for (let k = floor(z - R); k <= floor(z + R); k++) {
      if (hypot(i + 0.5 - x, j + 0.5 - y, k + 0.5 - z) > R) continue;
      const id = w.at(i, j, k);
      if (!id || !BLOCKS[id].hits || j < 0) continue;
      if (id === ID.tnt) { this.light(i, j, k, 0.12 + random() * 0.25); continue; }
      if (BLOCKS[id].surprise) { this.surprise(i, j, k); continue; }
      w.set(i, j, k, 0); this.crew.broke(i, j, k, id);
      if (shown++ < 14) this.fx.crumble(id, i, j, k, 4);
    }
    this.pour(floor(x - R) - 1, floor(y - R), floor(z - R) - 1, floor(x + R) + 1, floor(y + R), floor(z + R) + 1);
  }

  // ---------- blocks ----------

  /** The hero hits a block. After enough hits it breaks. */
  chip(hero, at, strong) {
    const { x, y, z, id } = at, b = BLOCKS[id];
    if (!b.hits) { makeNoise('clang'); this.fx.sparks(x + 0.5 + at.face[0] * 0.55, y + 0.5 + at.face[1] * 0.55, z + 0.5 + at.face[2] * 0.55, '#ffffff', 5, 2); return; }
    if (id === ID.tnt) { this.light(x, y, z); return; }
    if (b.surprise) { this.surprise(x, y, z); return; }
    const c = hero.crack && hero.crack.x === x && hero.crack.y === y && hero.crack.z === z ? hero.crack : (hero.crack = { x, y, z, id, n: 0 });
    c.n += this.creative ? 9 : strong;
    if (c.n < b.hits) { makeNoise('chip'); this.fx.crumble(id, x + at.face[0] * 0.5, y + at.face[1] * 0.5, z + at.face[2] * 0.5, 4); return; }
    hero.crack = null;
    this.world.set(x, y, z, 0); this.crew.broke(x, y, z, id, true);
    this.fx.crumble(id, x, y, z);
    makeNoise(b.shape === 'plant' ? 'put' : 'crumble');
    if (!this.creative && b.group) hero.take({ kind: 'block', id, n: 1 });
    const over = BLOCKS[this.world.at(x, y + 1, z)];           // a flower can't float
    if (over.shape === 'plant' || over.shape === 'spikes') { this.world.set(x, y + 1, z, 0); this.fx.crumble(over.id, x, y + 1, z, 6); if (!this.creative) hero.take({ kind: 'block', id: over.id, n: 1 }); }
    this.pour(x, y, z, x, y, z);
    this.changed();
  }

  /** Water next to an empty place runs into it, and down. */
  pour(x0, y0, z0, x1, y1, z1) {
    const w = this.world;
    let todo = [], left = 160;
    for (let y = y1; y >= y0; y--) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) todo.push([x, y, z]);
    while (todo.length && left > 0) {
      const next = [];
      for (const [x, y, z] of todo) {
        if (!w.inside(x, y, z) || w.at(x, y, z)) continue;
        const from = [w.at(x, y + 1, z), w.at(x - 1, y, z), w.at(x + 1, y, z), w.at(x, y, z - 1), w.at(x, y, z + 1)].find((id) => LIQUID[id]);
        if (!from || left-- <= 0) continue;
        w.set(x, y, z, from);
        next.push([x, y - 1, z], [x - 1, y, z], [x + 1, y, z], [x, y, z - 1], [x, y, z + 1]);
      }
      todo = next;
    }
  }

  putBlock(hero, at, id) {
    const w = this.world, b = BLOCKS[id];
    let { x, y, z } = at;
    if (BLOCKS[at.id].shape !== 'plant') { x += at.face[0]; y += at.face[1]; z += at.face[2]; }
    const there = BLOCKS[w.at(x, y, z)];
    if (!w.inside(x, y, z) || !(there.id === 0 || there.liquid || there.shape === 'plant')) return false;
    if (!b.pass && this.crowded(x, y, z)) return false;
    if (b.shape === 'plant' && !SOLID[w.at(x, y - 1, z)]) return false;
    w.set(x, y, z, id); this.crew.put(x, y, z);
    makeNoise('put');
    return true;
  }
  /** Who is standing where a block would go: somebody's walker, or undefined. */
  crowded(x, y, z) { return [this.hero.walker, ...this.mobs.map((m) => m.walker), ...this.vehicles.map((v) => v.walker)].find((o) => x + 1 > o.x - o.r && x < o.x + o.r && z + 1 > o.z - o.r && z < o.z + o.r && y + 1 > o.y + 0.02 && y < o.y + o.tall); }

  /** Lights some TNT: it goes off after a moment. */
  light(x, y, z, wait = 2.2) {
    if (this.fuses.some((f) => f.x === x && f.y === y && f.z === z)) return;
    this.fuses.push({ x, y, z, wait });
    if (wait > 1) makeNoise('fuse');
  }
  burnFuses(dt) {
    for (const f of this.fuses) {
      f.wait -= dt;
      if (random() < dt * 40) this.fx.flame(f.x + 0.5, f.y + 1.1, f.z + 0.5, 0.09, '#ffd23f', 0.25);
      if (f.wait > 0) continue;
      if (this.world.at(f.x, f.y, f.z) !== ID.tnt) continue;
      this.world.set(f.x, f.y, f.z, 0);
      this.boom(f.x + 0.5, f.y + 0.5, f.z + 0.5, 3.4, 5, { blast: true });
    }
    this.fuses = this.fuses.filter((f) => f.wait > 0);
  }

  surprise(x, y, z) {
    this.world.set(x, y, z, ID.usedbox);
    const all = ['coin', 'coin', 'gem', 'heart', 'heart', 'wings', 'boots', 'shoes', 'star'], kind = all[floor(random() * all.length)];
    this.goodies.add(kind, x + 0.5, y + 1.05, z + 0.5, { wait: 0.3 });
    this.fx.sparks(x + 0.5, y + 1.2, z + 0.5, '#ffe14d', 14, 3); makeNoise('power');
  }

  /** E on a block: lights TNT, opens a surprise box. */
  useBlock(at) { if (at.id === ID.tnt) this.light(at.x, at.y, at.z); else if (BLOCKS[at.id].surprise) this.surprise(at.x, at.y, at.z); }

  // ---------- open worlds: carrying on another day ----------

  snapshot() {
    const h = this.hero, at = h.ride ? h.safe : { x: h.x, y: h.y, z: h.z };
    // Bad guys and power-ups come back after a while, so they aren't remembered.
    const back = new Set(this.trek ? [] : this.level.things.filter((t) => (t.type === 'char' && !t.boss) || (t.type === 'goodie' && !GOODIES[t.style]?.count && t.style !== 'heart')).map((t) => t.id));
    return { at: { ...at, turn: h.yaw }, hearts: h.hearts || h.most, coins: h.coins, slots: h.slots.map((o) => (o ? { ...o } : null)), slot: h.slot, gotten: [...this.gotten].filter((id) => !back.has(id)), won: !!this.wonAlready, hero: h.data.id, crew: this.crew.snapshot(), ...(this.trek ? { trek: this.trek.snapshot() } : {}) };
  }
  restore(s) {
    const h = this.hero;
    h.hearts = min(h.most, s.hearts || h.most); h.coins = s.coins || 0;
    (s.slots || []).forEach((o, i) => { h.slots[i] = o ? { ...o } : null; });
    h.slot = s.slot || 0; this.wonAlready = !!s.won; h.hold();
    if (this.world.changed) this.world.changed = false;
  }

  free() {
    for (const o of [...this.mobs, ...this.gone, ...this.vehicles, ...this.critters, this.hero]) o.free();
    for (const s of this.signs) s.object.userData.map.dispose();
    for (const o of [...this.props, ...this.signs, ...this.arms, ...this.flags, ...this.movers]) { dispose(o.object); o.object.removeFromParent(); }
    for (const s of this.shots) s.mesh.removeFromParent();
    if (this.sea) { this.sea.removeFromParent(); this.sea.geometry.dispose(); this.sea.material.map.dispose(); this.sea.material.dispose(); }
    this.goodies.free(); this.fx.free(); this.sky.free(); this.world.free();
  }
}
const NONE = [], _eye = new THREE.Vector3(), _look = new THREE.Vector3(), _way = new THREE.Vector3(), _to = new THREE.Vector3();

/** The sea goes on around an island as far as you can see. */
export function wideSea({ w, d, sea }) {
  const far = 260, shape = new THREE.Shape([[-far, -far], [w + far, -far], [w + far, d + far], [-far, d + far]].map((p) => new THREE.Vector2(...p)));
  shape.holes.push(new THREE.Path([[0, 0], [0, d], [w, d], [w, 0]].map((p) => new THREE.Vector2(...p))));
  const map = new THREE.CanvasTexture(tilePicture('water'));
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.NearestFilter; map.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  m.onBeforeRender = () => m.material.color.copy(lighting.uSky.value).multiplyScalar(lighting.uDay.value * 0.92);
  m.rotation.x = Math.PI / 2; m.position.y = sea - 0.14;
  return m;
}
export const IDLE = { x: 0, y: 0, turn: 0, tilt: 0, up: 0, jump: false, hit: false, put: false, taps: new Set(), look: { x: 0, y: 0 } };
