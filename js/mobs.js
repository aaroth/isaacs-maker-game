// Everybody in a game who isn't the hero: bad guys who chase, guard, shoot and
// fly, bosses, and friends who walk around, follow you and let you ride them.

import * as THREE from 'three';
import { Puppet } from './puppet.js?v=12';
import { Walker } from './walker.js?v=12';
import { BLOCKS, LIQUID, SOLID } from './blocks.js?v=12';
import { mixAngle, SHOTS } from './acting.js?v=12';
import { jobOf, ARMS, THROWS, isShooter } from './rules.js?v=12';
import { canvas } from './build.js?v=12';
import { makeNoise } from './sound.js?v=12';

const { sin, cos, atan2, hypot, min, max, floor, abs, random, exp } = Math;

/** How big a character's body is in a game: { r, tall }. Hats and weapons don't count. */
export function bodyOf(puppet, scale = 1) {
  puppet.object.updateMatrixWorld(true);
  const box = new THREE.Box3(), one = new THREE.Box3();
  for (const p of puppet.parts.values()) if (!/arm|hand|tail|ear/.test(p.name)) { p.mesh.geometry.boundingBox || p.mesh.geometry.computeBoundingBox(); box.union(one.copy(p.mesh.geometry.boundingBox).applyMatrix4(p.mesh.matrixWorld)); }
  box.translate(puppet.object.getWorldPosition(new THREE.Vector3()).negate());
  const wide = min(box.max.x - box.min.x, box.max.z - box.min.z);
  return { r: min(1.4, max(0.16, wide * 0.42 * scale)), tall: min(6, max(0.4, box.max.y * scale)) };
}

/** Builds a character for a game, with its painting shared by all its copies. */
export function makePuppet(data, paints, weapons = null) {
  const p = new Puppet();
  p.shared = true;
  p.show(weapons ? { ...data, weapons } : data);
  for (const [part, tex] of Object.entries(paints?.get(data.id) || {})) p.setPaint(part, tex);
  p.object.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  p.script = { walk: 0, stride: 0, act: null, mouth: 0 };
  return p;
}

/** Makes somebody go red for a moment. */
export function blush(puppet, color) { for (const p of puppet.parts.values()) p.mesh.material.emissive.set(color); }

/** Makes somebody see-through (or not), so they don't hide the hero. */
function fade(puppet, on) {
  puppet.object.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      m.userData.solid ||= { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite };
      Object.assign(m, on ? { transparent: true, opacity: m.userData.solid.opacity * 0.28, depthWrite: false } : m.userData.solid);
      m.needsUpdate = true;
    }
  });
}

export class Mob {
  /** placed: what was put in the level: { id, char, x, y, z, turn, boss, how, size } */
  constructor(game, placed, data) {
    this.game = game; this.placed = placed; this.data = data;
    this.job = { ...jobOf(data), ...(placed.how ? { how: placed.how } : {}) };
    if (this.job.role === 'hero') this.job = { ...this.job, role: 'pal', how: placed.how || 'wander', help: true };       // a second hero is a friend
    this.bad = this.job.role === 'bad';
    this.boss = this.bad && !!placed.boss;
    this.scale = (placed.size || 1) * (this.boss ? 1.7 : 1);
    this.builds = this.job.role === 'pal' && !!this.job.build;
    // A friend who builds needs something to hammer with.
    this.puppet = makePuppet(data, game.paints, this.builds && !data.weapons.L && !data.weapons.R ? { L: null, R: { style: 'hammer', color: null } } : null);
    this.object = new THREE.Group();
    this.object.add(this.puppet.object);
    let body = bodyOf(this.puppet, this.scale);
    // A friend you can ride is big enough to carry you.
    if (this.job.role === 'pal' && this.job.ride && body.tall < 1.5) { this.scale *= 1.5 / body.tall; body = bodyOf(this.puppet, this.scale); }
    this.puppet.object.scale.multiplyScalar(this.scale);
    this.walker = new Walker(game.world, body);
    this.walker.place(placed.x, placed.y, placed.z);
    this.home = { x: placed.x, y: placed.y, z: placed.z };
    this.turn = placed.turn || 0;
    this.most = this.hearts = this.job.hearts * (this.boss ? 5 : 1);
    this.power = (this.job.power || 1) * (this.boss ? 1.5 : 1);
    const held = [data.weapons.R, data.weapons.L].filter(Boolean).map((w) => w.style);
    this.gun = held.find(isShooter) || null; this.blade = held.find((s) => !isShooter(s) && s !== 'shield') || null;
    this.reach = 0.55 + (this.blade ? (ARMS[this.blade].reach - 1.4) * 0.7 : 0.15) * this.scale;
    this.cool = 0.5 + random(); this.gunCool = 1 + random() * 1.5; this.stun = 0; this.red = 0; this.stride = random() * 6; this.act = null;
    this.look = random() * 0.3; this.sees = false; this.angry = 0; this.goal = null; this.rest = random() * 2; this.stuck = 0; this.detour = 0; this.side = random() < 0.5 ? 1 : -1;
    this.task = null; this.peek = 1 + random(); this.tap = 0; this.busy = 0;
    this.alive = true; this.rider = false;
    game.scene.add(this.object);
    this.stand();
  }

  get x() { return this.walker.x; } get y() { return this.walker.y; } get z() { return this.walker.z; }
  get name() { return this.data.name || 'A friend'; }
  get middle() { return this.walker.y + this.walker.tall * 0.55; }

  update(dt) {
    const { game: g, walker: w } = this, h = g.hero.walker;
    const dx = h.x - w.x, dz = h.z - w.z, dy = h.y - w.y, far = hypot(dx, dz);
    this.far = far;
    if (far > 46 && !this.rider) { this.object.visible = false; if (g.team.includes(this)) this.comeToHero(); return; }
    // Nobody hides the hero: whoever is in the way goes see-through.
    const eye = g.camera.position, thin = !this.rider && this.inTheWay(eye, h);
    if (thin !== !!this.thin) { this.thin = thin; fade(this.puppet, thin); }
    this.object.visible = this.bad || this.rider || hypot(eye.x - w.x, eye.z - w.z) > w.r + 0.5 || eye.y < w.y - 0.5 || eye.y > w.y + w.tall + 0.6;
    this.cool -= dt; this.gunCool -= dt; this.stun -= dt; this.angry = max(0, this.angry - dt);
    if (this.red > 0 && (this.red -= dt) <= 0) blush(this.puppet, '#000000');
    if (this.act && (this.act.t += dt * this.act.rate) > this.act.dur) this.act = null;
    if (this.rider) { this.pose(dt); return; }
    if ((this.look -= dt) < 0) { this.look = 0.25 + random() * 0.15; this.sees = this.canSee(h, far); }
    if (this.strike && (this.strike.wait -= dt) <= 0) { const s = this.strike; this.strike = null; s.go(); }

    let want = null, fast = 1;
    if (this.stun > 0) want = null;
    else if (this.bad) want = this.hunt(dx, dy, dz, far);
    else [want, fast] = this.mingle(dx, dy, dz, far, dt);
    this.go(dt, want, fast);
    this.checkFloor();
    if (this.alive) this.pose(dt);
  }

  /** Between the camera and the hero, or right in front of the camera. */
  inTheWay(eye, h) {
    if (this.game.view === 'first') return false;
    const w = this.walker, dx = w.x - eye.x, dz = w.z - eye.z;
    if (hypot(dx, dz) < w.r + 0.7) return eye.y > w.y - 0.5 && eye.y < w.y + w.tall + 0.8;
    const hx = h.x - eye.x, hz = h.z - eye.z, long = hypot(hx, hz);
    if (long < 1.5) return false;
    const along = (dx * hx + dz * hz) / long, side = abs(dx * hz - dz * hx) / long;
    if (along < 0.3 || along > long - 0.9 || side > w.r + h.r + 0.1) return false;
    const line = eye.y + (h.y + h.tall * 0.6 - eye.y) * along / long;          // how high the look goes past it
    return line < w.y + w.tall + 0.25;
  }
  canSee(h, far) {
    const sight = this.boss ? 24 : this.angry > 0 ? 26 : 15;
    if (far > sight || abs(h.y - this.walker.y) > (this.job.fly ? 20 : 9)) return false;
    const from = new THREE.Vector3(this.walker.x, this.walker.y + this.walker.tall * 0.8, this.walker.z), to = new THREE.Vector3(h.x, h.y + h.tall * 0.6, h.z), long = from.distanceTo(to);
    return !this.game.world.ray(from, to.sub(from).normalize(), long - 0.4);
  }

  // ---------- bad guys ----------

  hunt(dx, dy, dz, far) {
    const { game: g, walker: w, job } = this, h = g.hero.walker;
    if (g.state !== 'on') return this.stroll(5);
    const fromHome = hypot(h.x - this.home.x, h.z - this.home.z), strayed = hypot(w.x - this.home.x, w.z - this.home.z);
    if (this.sees || (far < 3 && abs(dy) < 3)) this.angry = max(this.angry, job.how === 'chase' ? 5 : 1.5);
    let cross = this.angry > 0;
    if (job.how === 'guard') { cross = cross && fromHome < (this.boss ? 18 : 10); if (!cross && strayed > 0.8) return { x: this.home.x, z: this.home.z, y: this.home.y }; if (!cross) { this.turn = mixAngle(this.turn, this.placed.turn || 0, 0.05); return null; } }
    if (job.how === 'wander' && far > 6 && !(this.hearts < this.most)) cross = false;
    if (!cross) return this.stroll(6);
    // Attack!
    const gap = far - w.r - h.r, level = dy < w.tall + 0.4 && dy > -h.tall - 0.4;
    if (this.cool <= 0 && job.hit && gap < this.reach && level && !this.strike) this.swing();
    else if (job.shoot && this.gunCool <= 0 && this.sees && far < 20 && far > 1.6 && !this.strike) this.shoot();
    this.turn = mixAngle(this.turn, atan2(dx, dz), 0.2);
    const close = job.hit ? this.reach * 0.6 : 7;
    if (gap < close) return !job.hit && gap < 4 ? { x: w.x - dx, z: w.z - dz, y: h.y } : { x: w.x, z: w.z, y: h.y + (job.fly ? 0.3 : 0), still: true };
    return { x: h.x, z: h.z, y: h.y + (job.fly ? (gap < 4 && job.hit ? 0.3 : 2.2) : 0) };
  }

  swing() {
    const { game: g } = this;
    this.cool = (this.boss ? 1.1 : 1.25) + random() * 0.4;
    this.act = this.blade ? { name: 'fight', t: 0, dur: 1.3, rate: 1.7 } : { name: 'punch', t: 0, dur: 0.5, rate: 1, side: random() < 0.5 ? 'L' : 'R', both: this.boss };
    this.strike = { wait: this.blade ? 0.26 : 0.22, go: () => {
      const h = g.hero.walker, gap = hypot(h.x - this.x, h.z - this.z) - this.walker.r - h.r;
      makeNoise('swing');
      if (gap < this.reach + 0.45 && h.y < this.y + this.walker.tall + 0.5 && h.y + h.tall > this.y - 0.5) g.hurtHero(0.5 * this.power, this);
    } };
  }

  shoot() {
    const { game: g, walker: w } = this, many = this.boss ? 3 : 1;
    this.gunCool = (this.boss ? 1.9 : 2.4) + random() * 1.2;
    this.act = this.gun ? { name: 'fight', t: 0, dur: 1.3, rate: 1.5 } : { name: 'punch', t: 0, dur: 0.55, rate: 1, side: 'R' };
    this.strike = { wait: 0.28, go: () => {
      const h = g.hero.walker, arms = this.gun ? ARMS[this.gun] : null, look = this.gun ? SHOTS[this.gun] : THROWS[this.data.body], speed = min(15, (arms?.speed || 13)) * 0.8;
      makeNoise(this.gun ? { bow: 'twang', blaster: 'zap', wand: 'magic', cannon: 'boom', bigcannon: 'boom', bomb: 'swing' }[this.gun] : 'swing');
      const from = { x: w.x + sin(this.turn) * (w.r + 0.3), y: w.y + w.tall * 0.6, z: w.z + cos(this.turn) * (w.r + 0.3) };
      const ahead = hypot(h.x - from.x, h.z - from.z) / speed * 0.45;                       // aims a little ahead of you
      for (let i = 0; i < many; i++) g.fire({ from, to: { x: h.x + h.vx * ahead, y: h.y + h.tall * 0.55, z: h.z + h.vz * ahead }, look, speed, drop: arms?.drop ?? look.drop ?? 0, hurt: 0.5 * this.power, boom: arms?.boom ? 1.3 : 0, by: this, scale: this.scale, spread: (i - (many - 1) / 2) * 0.2 });
    } };
  }

  /** Walks here and there near home. */
  stroll(wide) {
    const w = this.walker;
    if (this.goal && hypot(this.goal.x - w.x, this.goal.z - w.z) < 0.6) { this.goal = null; this.rest = 1 + random() * 3; }
    if (!this.goal) {
      if ((this.rest -= 1 / 60) > 0) return null;
      const a = random() * 6.283, r = 1.5 + random() * wide;
      this.goal = { x: this.home.x + cos(a) * r, z: this.home.z + sin(a) * r, y: this.home.y + (this.job.fly ? 1 + random() * 2 : 0), slow: true, until: 5 };
    }
    if ((this.goal.until -= 1 / 60) < 0) this.goal = null;
    return this.goal;
  }

  // ---------- friends ----------

  mingle(dx, dy, dz, far, dt) {
    const { game: g, walker: w, job } = this, h = g.hero.walker;
    if (job.help && g.state === 'on') {
      // Help with the nearest bad guy who is after the hero.
      let foe = null, near = job.how === 'pet' ? 9 : 5;
      for (const m of g.mobs) if (m.bad && m.alive && m.angry > 0) { const d = hypot(m.x - w.x, m.z - w.z); if (d < near && abs(m.y - w.y) < 4) { near = d; foe = m; } }
      if (foe && far < 14) {
        const gap = near - w.r - foe.walker.r;
        this.turn = mixAngle(this.turn, atan2(foe.x - w.x, foe.z - w.z), 0.2);
        if (this.gun && this.gunCool <= 0 && near > 2) { this.gunCool = 1.8; this.act = { name: 'fight', t: 0, dur: 1.3, rate: 1.5 }; const a = ARMS[this.gun]; g.fire({ from: { x: w.x, y: w.y + w.tall * 0.6, z: w.z }, to: { x: foe.x, y: foe.middle, z: foe.z }, look: SHOTS[this.gun], speed: a.speed * 0.7, drop: a.drop, hurt: 1, boom: 0, by: this }); }
        if (gap < this.reach) {
          if (this.cool <= 0) { this.cool = 1; this.act = this.blade ? { name: 'fight', t: 0, dur: 1.3, rate: 1.7 } : { name: 'punch', t: 0, dur: 0.45, rate: 1, side: 'R' }; this.strike = { wait: 0.22, go: () => { if (foe.alive) foe.hurt(1, this, 0.6); } }; }
          return [null, 1];
        }
        return [{ x: foe.x, z: foe.z, y: foe.y + (job.fly ? 0.6 : 0) }, 1.35];
      }
    }
    // A pet says hello first, and then gets to work.
    if (this.builds && g.state === 'on' && (job.how !== 'pet' || g.team.includes(this) || g.team.length > 2)) { const plan = this.toil(dt); if (plan) return plan; }
    if (job.how === 'pet' && !g.team.includes(this) && g.team.length < 3 && far < 7 && this.sees) {
      g.team.push(this); this.act = { name: 'jump', t: 0, dur: 1.5, rate: 1 };
      g.fx.sparks(w.x, w.y + w.tall, w.z, '#ff6aa8', 14, 3); makeNoise('heal');
      if (!this.met) g.say(`${this.name} is coming with you!`);
      this.met = true;
    }
    if (job.how === 'pet' && g.team.includes(this)) {
      if (far > 22 || (far > 9 && this.stuck > 2.5)) this.comeToHero();
      // Everybody has a place behind you or next to you.
      const n = g.team.indexOf(this), a = g.hero.yaw + Math.PI + [1.3, -1.3, 1][n], out = 1.4 + w.r + h.r + (n === 2 ? 1.3 : 0), px = h.x + sin(a) * out, pz = h.z + cos(a) * out, off = hypot(px - w.x, pz - w.z);
      if (off > (this.near ? 1.9 : 0.6) && far > 1.2) { this.near = off < 0.7; return [{ x: px, z: pz, y: h.y + (job.fly ? 1.8 : 0) }, off > 5 ? 1.9 : off > 1.5 ? 1.4 : 0.8]; }
      this.near = true;
      this.turn = mixAngle(this.turn, atan2(dx, dz), min(1, dt * 3));
      if (!this.act && random() < dt * 0.12) this.act = { name: ['jump', 'wave', 'cheer'][floor(random() * 3)], t: 0, dur: 1.5, rate: 1 };
      return [job.fly ? { x: w.x, z: w.z, y: h.y + 1.8, still: true } : null, 1];
    }
    if (far < 4 && this.sees) {                            // say hello
      this.turn = mixAngle(this.turn, atan2(dx, dz), min(1, dt * 4));
      if (!this.act && !this.greeted) { this.greeted = true; this.act = { name: 'wave', t: 0, dur: 2.2, rate: 1 }; }
      return [null, 1];
    }
    if (far > 12) this.greeted = false;
    return [this.stroll(6), 1];
  }

  /** Building and fixing: goes to the next thing to do and hammers away. Null: nothing to do. */
  toil(dt) {
    const { game: g, walker: w, job } = this, c = g.crew;
    this.tap -= dt;
    if (this.task && !c.open(this.task)) { this.task = null; this.peek = 0; }
    if (!this.task) {
      if ((this.peek -= dt) > 0) return null;
      this.task = c.find(this);
      if (!this.task) { this.peek = this.search ? 0.06 : 0.5; this.busy = 0; return null; }
    }
    const o = this.task, at = c.stand(this, o), y = job.fly ? o.y + 0.4 : w.y;
    // Can't get there? After a while it works from where it is.
    if (!at.near && (this.busy += dt) < 7) return [{ x: at.x, z: at.z, y }, 1.5];
    this.turn = mixAngle(this.turn, atan2(o.x + 0.5 - w.x, o.z + 0.5 - w.z), min(1, dt * 9));
    if (this.tap <= 0) {
      this.tap = 0.42;
      if (at.near) this.busy = 0;
      if (!this.act) this.act = { name: 'punch', t: 0, dur: 0.4, rate: 1, side: this.data.weapons.L && !this.data.weapons.R ? 'L' : 'R' };
      if (c.work(this, o) && this.far < 20) makeNoise('tap');
      this.task = null; this.peek = 0;
    }
    return [{ x: w.x, z: w.z, y, still: true }, 1];
  }
  cheer() { this.act = { name: 'cheer', t: 0, dur: 1.5, rate: 1 }; }

  comeToHero() {
    const g = this.game, h = g.hero.walker;
    for (let i = 0; i < 8; i++) {
      const a = g.hero.yaw + Math.PI + (i % 2 ? 1 : -1) * (1.2 - floor(i / 2) * 0.35), x = h.x + sin(a) * 2.2, z = h.z + cos(a) * 2.2;
      if (!this.walker.free(x, h.y + 0.1, z)) continue;
      const y = g.world.top(x, z, h.y + 1);
      if (y < 0 || h.y - y > 4) continue;
      this.walker.place(x, y, z); this.stuck = 0;
      g.fx.poof(x, y + 0.5, z, 0.8);
      return;
    }
  }

  // ---------- moving ----------

  go(dt, want, fast = 1) {
    const { walker: w, job, game: g } = this, fly = !!job.fly;
    let wx = 0, wz = 0, up = 0;
    if (want && !want.still) {
      let dx = want.x - w.x, dz = want.z - w.z;
      const long = hypot(dx, dz) || 1, speed = 3.3 * job.speed * fast * (want.slow ? 0.45 : 1) * min(1.35, max(0.75, this.scale)) * (this.boss ? 0.9 : 1);
      dx /= long; dz /= long;
      if (this.detour > 0) { this.detour -= dt; const a = this.side * 1.35, c = cos(a), s = sin(a); [dx, dz] = [dx * c - dz * s, dx * s + dz * c]; }
      // Look before stepping: no walking off high places or into lava.
      if (!fly && w.ground && !this.safe(w.x + dx * (w.r + 0.45), w.z + dz * (w.r + 0.45), want.y)) { this.stuck += dt; if (this.stuck > 0.4) { this.detour = 0.7; this.side = -this.side; this.stuck = 0; if (want === this.goal) this.goal = null; } dx = dz = 0; }
      wx = dx * speed; wz = dz * speed;
      if (long > 0.3 && !(this.bad && this.angry > 0)) this.turn = mixAngle(this.turn, atan2(dx, dz), min(1, dt * 7));
      const real = hypot(w.vx, w.vz);
      if (speed > 0.5 && (dx || dz) && real < speed * 0.3) { this.stuck += dt; if (this.stuck > 0.18 && !fly) up = 1; if (this.stuck > 1.3) { this.detour = 0.9; this.side = -this.side; this.stuck = 0.2; } } else if (dx || dz) this.stuck = max(0, this.stuck - dt * 2);
    }
    if (fly) up = want ? max(-1, min(1, (want.y - w.y) * 0.8)) : w.ground ? 0 : -0.15; else if (w.deep) up = 1;
    // Don't stand inside each other.
    for (const m of g.mobs) {
      if (m === this || !m.alive || !m.object.visible) continue;
      const dx = w.x - m.x, dz = w.z - m.z, d = hypot(dx, dz), room = (w.r + m.walker.r) * 0.95;
      if (d < room && d > 0.001 && abs(w.y - m.y) < 1.5) { wx += dx / d * 2.4; wz += dz / d * 2.4; }
    }
    if (!this.bad && !g.hero.ride) { const h = g.hero.walker, dx = w.x - h.x, dz = w.z - h.z, d = hypot(dx, dz), room = w.r + h.r + 0.15; if (d < room && d > 0.001 && abs(w.y - h.y) < 1.8) { wx += dx / d * 4; wz += dz / d * 4; } }
    w.solids = g.solidsNear(w.x, w.z);
    w.move(dt, wx, wz, { up, fly, leap: 0.62, grip: this.stun > 0 ? 3 : 10 });
    if (w.y < -9) { if (this.bad) this.beaten(true); else this.comeHome(); }
  }
  comeHome() { this.walker.place(this.home.x, this.home.y, this.home.z); if (this.game.team.includes(this)) this.comeToHero(); }

  safe(x, z, goalY = 0) {
    const w = this.walker, y = floor(w.y + 0.2), W = this.game.world;
    if (x < 0 || z < 0 || x >= W.w || z >= W.d) return false;
    const deep = this.angry > 0 && goalY < w.y - 1 ? 9 : 4;
    for (let i = 1; i >= -deep; i--) {
      const id = W.at(floor(x), y + i, floor(z));
      if (!id) continue;
      if (BLOCKS[id].hurts || BLOCKS[id].touch) return false;
      if (SOLID[id]) return true;
      if (LIQUID[id]) return w.water || i > -3;
    }
    return this.game.solidsNear(x, z).some((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y1 < w.y + 1.2 && s.y1 > w.y - 3);
  }

  /** Lava and spikes hurt bad guys too. */
  checkFloor() {
    const w = this.walker;
    if (this.sore > 0) { this.sore -= 1 / 60; return; }
    this.game.world.touching(w.x - w.r * 0.7, w.y - 0.05, w.z - w.r * 0.7, w.x + w.r * 0.7, w.y + 0.4, w.z + w.r * 0.7, (id) => { if (BLOCKS[id].hurts && !(this.sore > 0) && this.alive && !this.job.fly) { this.sore = 0.7; this.hurt(1, null, 0); w.vy = 7; } });
  }

  // ---------- being hit ----------

  hurt(amount, by = null, shove = 1) {
    if (!this.alive || !this.bad) return false;
    this.hearts -= amount;
    this.angry = 8; this.red = 0.14; blush(this.puppet, '#ff3020');
    const g = this.game, w = this.walker;
    if (by) {
      const dx = w.x - by.x, dz = w.z - by.z, d = hypot(dx, dz) || 1, k = 5.5 * shove / max(1, this.scale * 1.3);
      w.vx = dx / d * k; w.vz = dz / d * k; if (w.ground || this.job.fly) { w.vy = min(6, 4 * shove) / max(1, this.scale); w.ground = false; }
      this.stun = this.boss ? 0.08 : 0.28;
    }
    if (!this.boss) this.strike = null;
    g.fx.sparks(w.x, this.middle, w.z, '#ffe14d', 7);
    if (this.hearts <= 0.01) this.beaten(); else { makeNoise('hurt'); if (!this.boss) this.showBar(); }
    return true;
  }

  beaten(fell = false) {
    if (!this.alive) return;
    this.alive = false;
    const g = this.game, w = this.walker, s = max(0.7, w.tall * 0.7);
    if (!fell) { makeNoise('poof'); g.fx.poof(w.x, this.middle, w.z, s * 1.2, '#ffffff', this.boss ? 40 : 14); if (this.boss) { g.fx.boom(w.x, this.middle, w.z, 3); g.fx.confetti(w.x, w.y + 1, w.z, 90, 5); } }
    this.object.visible = false;
    g.mobBeaten(this, fell);
  }

  showBar() {
    if (!this.bar) {
      this.barArt = canvas(64, 12, () => {});
      const t = this.barMap = new THREE.CanvasTexture(this.barArt);
      t.colorSpace = THREE.SRGBColorSpace;
      this.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false, toneMapped: false }));
      this.bar.scale.set(0.95, 0.18, 1); this.bar.renderOrder = 5;
      this.object.add(this.bar);
    }
    this.bar.position.y = this.walker.tall + 0.35;
    const x = this.barArt.getContext('2d'), k = max(0, this.hearts / this.most);
    x.fillStyle = '#1a1f3a'; x.fillRect(0, 0, 64, 12); x.fillStyle = k > 0.5 ? '#46d05a' : k > 0.25 ? '#ffc21a' : '#f0402e'; x.fillRect(2, 2, 60 * k, 8);
    this.barMap.needsUpdate = true;
  }

  // ---------- drawing ----------

  stand() { const w = this.walker; this.object.position.set(w.x, w.y - w.lift, w.z); this.object.rotation.y = this.turn; }

  pose(dt) {
    const w = this.walker, speed = hypot(w.vx, w.vz), fly = this.job.fly && !w.ground;
    this.stand();
    this.stride += dt * speed * 4.4 / max(0.4, w.tall * 0.62) * 0.75;
    const s = this.puppet.script;
    s.walk = min(1, speed / 1.8) * (w.ground ? 1 : 0.2); s.stride = this.stride; s.act = this.act; s.mouth = 0;
    s.stance = fly ? 'soar' : !w.ground && !w.water && !w.climbing ? 'hop' : null; s.soar = min(1, speed / 4);
    this.puppet.wet = w.deep;
    // Far away it doesn't have to move so smoothly.
    this.skip = this.far > 24 ? (this.skip || 0) + dt : 0.1;
    if (this.far <= 24) this.puppet.update(dt); else if (this.skip > 0.1) { this.puppet.update(this.skip); this.skip = 0; }
  }

  free() { this.bar?.material.dispose(); this.barMap?.dispose(); this.puppet.free(); this.object.removeFromParent(); }
}
export const settle = (v, to, dt, speed) => v + (to - v) * (1 - exp(-dt * speed));
