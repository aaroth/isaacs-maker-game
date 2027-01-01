// Things the hero can get on: cars, boats, planes, rocket ships, and friends
// who let you ride them.

import * as THREE from 'three';
import { Walker } from './walker.js?v=10';
import { buildPart, dispose } from './parts.js?v=10';
import { BLOCKS } from './blocks.js?v=10';
import { startMotor, startRoar, makeNoise } from './sound.js?v=10';

const { sin, cos, max, min, abs, hypot, exp } = Math;

// r, tall: how big it is. seat: where you sit. eye: how high you look from. low: how deep its motor hums.
export const VEHICLES = {
  car: { icon: '🚗', label: 'Car', r: 0.85, tall: 1.15, seat: [0, 0.22, -0.2], eye: 1.35, speed: 15, turn: 2.1, low: 55 },
  boat: { icon: '⛵', label: 'Boat', r: 0.6, tall: 0.9, seat: [0, 0.28, -0.35], eye: 1.35, speed: 9, turn: 1.7, low: 45, floats: true },
  plane: { icon: '✈️', label: 'Plane', r: 0.8, tall: 1.2, seat: [0, 0.42, -0.35], eye: 1.5, speed: 17, turn: 1.6, low: 85, flies: true },
  rocket: { icon: '🚀', label: 'Rocket', r: 0.62, tall: 3.4, seat: [0, 1.2, 0], eye: 2.2, speed: 11, turn: 1.8, flies: true, hides: true },
};
export const isVehicle = (thing) => thing.type === 'thing' && !!VEHICLES[thing.style];

export class Vehicle {
  constructor(game, placed) {
    this.game = game; this.placed = placed; this.kind = placed.style;
    this.def = VEHICLES[this.kind];
    const k = this.size = placed.size || 1;
    this.model = buildPart('thing', placed.style, placed.color);
    this.model.scale.setScalar(k);
    this.model.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    this.object = new THREE.Group();
    this.object.add(this.model);
    this.walker = new Walker(game.world, { r: this.def.r * k, tall: this.def.tall * k, step: this.def.floats ? 0 : 1.05 });
    this.walker.floats = !!this.def.floats;
    this.walker.place(placed.x, placed.y, placed.z);
    this.yaw = placed.turn || 0; this.go = 0; this.steer = 0; this.burn = 0; this.lean = 0; this.nose = 0;
    this.tip = new THREE.Vector3(); this.rider = null; this.steers = true; this.shows = true; this.hides = !!this.def.hides; this.eye = this.def.eye * k;
    game.scene.add(this.object);
    this.stand(0);
  }
  get x() { return this.walker.x; } get y() { return this.walker.y; } get z() { return this.walker.z; }

  getOn(hero) { this.rider = hero; hero.yaw = this.yaw; if (this.kind !== 'rocket') this.motor = startMotor(this.def.low); }
  getOff() { this.rider = null; this.motor?.stop(); this.motor = null; this.roar?.stop(); this.roar = null; }
  honk() { if (this.kind === 'car') makeNoise('door'); }

  seat() {
    const [x, y, z] = this.def.seat, k = this.size, h = this.rider, low = h ? h.puppet.layout.hip * h.puppet.object.scale.y : 0.5;
    // Hips on the seat, whatever the size of the hero.
    return { x: this.x + (sin(this.yaw) * z + cos(this.yaw) * x) * k, y: this.y - this.walker.lift + y * k + (this.hides ? 0 : 0.32 - low + 0.12), z: this.z + (cos(this.yaw) * z - sin(this.yaw) * x) * k };
  }

  drive(dt, inp, hero) {
    const { def, walker: w, game: g } = this;
    w.solids = g.solidsNear(w.x, w.z);
    const turn = inp.turn + inp.x, wet = w.water && !def.floats && !def.flies;
    if (def.hides) {                                       // a rocket goes up on its flames and slides wherever you look
      const s = sin(hero.yaw), c = cos(hero.yaw), up = inp.up, sp = def.speed;
      this.yaw = hero.yaw; this.steers = false;
      w.move(dt, (s * inp.y - c * inp.x) * sp, (c * inp.y + s * inp.x) * sp, { up: up || (w.ground ? 0 : -0.35), fly: !w.ground || up > 0, grip: 3 });
      if (up > 0) w.vy = min(w.vy + dt * 16, 13);
      if (w.y > g.world.h + 60) w.vy = min(0, w.vy);
      this.burn += ((up > 0 ? 1 : w.ground ? 0 : 0.35) - this.burn) * min(1, dt * 6);
      this.lean += (inp.y * 0.3 * (w.ground ? 0 : 1) - this.lean) * min(1, dt * 4); this.steer += (inp.x * 0.3 * (w.ground ? 0 : 1) - this.steer) * min(1, dt * 4);
      if (up > 0 && !this.roar) { this.roar = startRoar('go', 40, 4); } else if (up <= 0 && this.roar) { this.roar.stop(); this.roar = null; }
      if (this.burn > 0.4 && (this.puff = (this.puff || 0) + dt) > 0.05) { this.puff = 0; g.fx.smoke(w.x, w.y - 0.2, w.z, 0.45 * this.size); }
      return;
    }
    const onWay = def.floats ? w.water : def.flies ? true : w.ground, top = def.speed * (def.floats && !w.water ? 0.15 : wet ? 0.3 : 1) * (w.boosted > 0 ? 1.7 : 1);
    const want = inp.y * top * (inp.y < 0 ? 0.45 : 1);
    this.go += (want - this.go) * (1 - exp(-dt * (abs(want) > abs(this.go) ? 1.3 : 2.2)));
    this.steer += (turn - this.steer) * min(1, dt * 7);
    const quick = min(1, abs(this.go) / 4);
    this.yaw -= this.steer * dt * def.turn * (def.flies && !w.ground ? 1 : quick) * (this.go < -0.5 ? -1 : 1);
    const was = { x: w.x, z: w.z };
    if (def.flies) {
      const fast = this.go > 5, up = inp.up || (fast ? 0 : -0.25);
      w.move(dt, sin(this.yaw) * this.go, cos(this.yaw) * this.go, { up, fly: !w.ground || (inp.up > 0 && fast), grip: 6 });
      this.nose += ((w.ground ? 0 : -up * 0.35) - this.nose) * min(1, dt * 4);
      this.lean += ((w.ground ? 0 : this.steer * 0.55) - this.lean) * min(1, dt * 5);
      if (inp.up > 0 && w.ground && !fast && !this.told) { this.told = true; g.say('Go faster to take off!'); }
      if (w.y > g.world.h + 30) w.vy = min(0, w.vy);
    } else {
      w.move(dt, sin(this.yaw) * this.go, cos(this.yaw) * this.go, { up: 0, grip: onWay ? 12 : 2 });
      this.lean += ((this.steer * quick * -0.07) - this.lean) * min(1, dt * 6);
    }
    const real = hypot(w.x - was.x, w.z - was.z) / max(dt, 1e-4);
    if (abs(this.go) > 3 && real < abs(this.go) * 0.25) { if (abs(this.go) > 7) { makeNoise('thud'); hero.shake = 0.5; } this.go *= 0.3; }
    this.motor?.set(min(1, abs(this.go) / def.speed));
    // Bad guys in the way go flying.
    if (abs(this.go) > 5) for (const m of g.mobs) if (m.bad && m.alive && hypot(m.x - w.x, m.z - w.z) < m.walker.r + w.r + 0.25 && abs(m.y - w.y) < 1.6 && !(m.bumped > g.time)) { m.bumped = g.time + 0.6; m.hurt(2, this, 1.8); makeNoise('thud'); if (m.alive || m.boss) this.go *= 0.5; }
    if (!def.floats && w.ground && abs(this.go) > 8 && Math.random() < 0.3) g.fx.smoke(w.x - sin(this.yaw), w.y + 0.1, w.z - cos(this.yaw), 0.16);
    if (def.floats && w.water && abs(this.go) > 3 && Math.random() < 0.4) g.fx.sparks(w.x - sin(this.yaw), w.y + 0.3, w.z - cos(this.yaw), '#e2f4ff', 2, 2);
  }

  update(dt) {
    const w = this.walker;
    if (!this.rider) {
      this.go *= exp(-dt * 2);
      const near = hypot(w.x - this.game.hero.x, w.z - this.game.hero.z) < 40;
      if (near && (!w.ground || abs(this.go) > 0.1 || w.riding || w.water)) { w.solids = this.game.solidsNear(w.x, w.z); w.move(dt, sin(this.yaw) * this.go, cos(this.yaw) * this.go, { up: this.def.flies && w.y - max(0, this.game.world.top(w.x, w.z, w.y)) > 1 ? -0.5 : 0, fly: !!this.def.flies && !w.ground, sinks: !this.def.floats }); }
      this.burn += ((!w.ground && this.def.hides ? 0.6 : 0) - this.burn) * min(1, dt * 5); this.nose *= exp(-dt * 4); this.lean *= exp(-dt * 4); this.steer *= exp(-dt * 4);
      if (w.y < -9) { w.place(this.placed.x, this.placed.y, this.placed.z); this.go = 0; }
    }
    this.stand(dt);
  }

  stand(dt) {
    const w = this.walker, bob = this.def.floats && w.water ? sin(this.game.time * 1.8 + this.x) * 0.04 : 0;
    this.object.position.set(w.x, w.y - w.lift + bob, w.z);
    this.tip.set(this.hides ? this.lean : this.nose, 0, this.hides ? this.steer : this.lean);
    this.object.rotation.set(this.tip.x, this.yaw, this.tip.z, 'YXZ');
    if (this.def.hides) this.model.userData.burn = this.burn;
    this.model.traverse((o) => o.userData.tick?.(this.game.time, dt));
    if (this.kind === 'plane' && this.rider) this.spin = (this.spin || 0) + dt * 30;
  }

  free() { this.getOff(); dispose(this.object); this.object.removeFromParent(); }
}

/** A friend you can ride: it goes wherever you want, as it usually goes. */
export class Mount {
  constructor(mob) { this.mob = mob; this.steers = false; this.shows = true; this.hands = true; this.go = 0; }
  get x() { return this.mob.x; } get y() { return this.mob.y; } get z() { return this.mob.z; } get walker() { return this.mob.walker; }
  get yaw() { return this.mob.turn; } get alive() { return this.mob.alive; }
  get eye() { return this.high + 1.1; }
  get high() { return this.mob.walker.tall * (this.mob.data.body === 'animal' ? 0.62 : 0.8); }
  getOn(hero) { this.hero = hero; this.mob.rider = true; this.mob.act = null; }
  getOff() { this.mob.rider = false; this.hero = null; }
  seat() { const h = this.hero, low = h ? h.puppet.layout.hip * h.puppet.object.scale.y : 0.5, w = this.walker; return { x: this.x, y: this.y - w.lift + this.high - low + 0.12, z: this.z }; }
  drive(dt, inp, hero) {
    const { mob } = this, w = mob.walker, g = mob.game, s = sin(hero.yaw), c = cos(hero.yaw), long = max(1, hypot(inp.x, inp.y)), speed = 7.4 * mob.job.speed * (hero.power.shoes > 0 ? 1.6 : 1);
    const fx = inp.y / long, sx = inp.x / long;
    if (mob.job.fly) { if (inp.taps.has('jump')) this.air = true; if (w.ground && inp.up <= 0) this.air = false; }
    w.solids = g.solidsNear(w.x, w.z);
    w.jumped = false;
    w.move(dt, (s * fx - c * sx) * speed, (c * fx + s * sx) * speed, { up: inp.up || (this.air ? 0 : 0), fly: !!this.air, leap: 1.25 });
    if (w.jumped) makeNoise('boing');
    if (hypot(w.vx, w.vz) > 0.8) { const to = Math.atan2(w.vx, w.vz); mob.turn += Math.atan2(sin(to - mob.turn), cos(to - mob.turn)) * min(1, dt * 9); }
    if (BLOCKS[w.on]?.hurts) mob.checkFloor();
  }
}
