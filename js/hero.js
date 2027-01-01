// The one you play: walking, looking around in first or third person, hitting,
// shooting, breaking and putting blocks, power-ups, and getting on things.

import * as THREE from 'three';
import { Walker } from './walker.js?v=10';
import { makePuppet, bodyOf, blush } from './mobs.js?v=10';
import { BLOCKS, TALL, blockAtlas, uvOf } from './blocks.js?v=10';
import { jobOf, ARMS, isShooter } from './rules.js?v=10';
import { SHOTS, mixAngle } from './acting.js?v=10';
import { buildPart, dispose, WEAPONS } from './parts.js?v=10';
import { makeNoise } from './sound.js?v=10';

const { sin, cos, atan2, hypot, min, max, floor, abs, exp, PI } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const NOISE = { bow: 'twang', blaster: 'zap', wand: 'magic', cannon: 'boom', bigcannon: 'boom', bomb: 'swing', laser: 'hum' };

/** A little block to hold in a hand. */
export function smallBlock(id, size = 0.3) {
  const b = BLOCKS[id], geo = new THREE.BoxGeometry(size, size, size), uv = geo.attributes.uv;
  if (['plant', 'ladder', 'spikes'].includes(b.shape)) { const g = new THREE.PlaneGeometry(size * 1.5, size * 1.5); paintUv(g.attributes.uv, 0, uvOf(b.tiles[0])); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: blockAtlas(), alphaTest: 0.5, side: THREE.DoubleSide })); }
  for (let s = 0; s < 6; s++) paintUv(uv, s * 4, uvOf(b.tiles[s]));
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: blockAtlas(), color: b.tint || '#ffffff', roughness: 0.9, transparent: !!b.glass }));
}
const paintUv = (uv, at, [u0, v0, u1, v1]) => { uv.setXY(at, u0, v0); uv.setXY(at + 1, u1, v0); uv.setXY(at + 2, u0, v1); uv.setXY(at + 3, u1, v1); };

export class Hero {
  constructor(game, data, start) {
    this.game = game; this.data = data; this.job = jobOf(data.job?.role === 'hero' ? data : { ...data, job: { role: 'hero' } });
    this.puppet = makePuppet(data, game.paints);
    this.object = new THREE.Group();
    this.object.add(this.puppet.object);
    const body = bodyOf(this.puppet);
    this.walker = new Walker(game.world, body);
    this.scale = body.tall / 1.6;
    this.walker.place(start.x, start.y, start.z);
    this.safe = { ...start };
    this.yaw = this.turn = start.turn || 0; this.pitch = -0.32;
    this.most = this.hearts = this.job.hearts;
    this.view = 'third'; this.closer = 1;
    this.flying = false; this.power = {};             // seconds left of each power-up
    this.slots = new Array(27).fill(null);        // the first nine are always at hand, the rest is the bag
    this.slot = 0;
    const mine = [data.weapons.R, data.weapons.L].filter(Boolean);
    mine.forEach((w, i) => { this.slots[i] = { kind: 'weapon', style: w.style, color: w.color }; });
    this.coins = 0; this.sore = 0; this.red = 0; this.cool = 0; this.aim = 0; this.act = null; this.strike = null; this.stride = 0;
    this.crack = null; this.ride = null; this.bob = 0; this.kick = 0; this.shake = 0;
    this.camera = game.camera;
    this.hand = new THREE.Group();                    // what you see of yourself in first person
    game.scene.add(this.object); game.camera.add(this.hand); game.scene.add(game.camera);
    this.hold();
  }

  get x() { return this.walker.x; } get y() { return this.walker.y; } get z() { return this.walker.z; }
  get held() { return this.slots[this.slot]; }
  get style() { return this.held?.kind === 'weapon' ? this.held.style : 'fist'; }
  get canFly() { return this.job.fly || this.power.wings > 0; }
  dir(to = new THREE.Vector3()) { const c = cos(this.pitch); return to.set(sin(this.yaw) * c, sin(this.pitch), cos(this.yaw) * c); }

  // ---------- holding things ----------

  /** Puts what is picked in the hero's hands. */
  hold() {
    const h = this.held, d = this.data, key = h ? h.kind + (h.style ?? h.id) + (h.color || '') : '';
    if (key === this.holding) return;
    this.holding = key;
    const shield = h?.style !== 'shield' && [d.weapons.L, d.weapons.R].find((w) => w?.style === 'shield');
    const weapons = { L: shield || null, R: h?.kind === 'weapon' ? { style: h.style, color: h.color } : null };
    if (this.block) { this.block.removeFromParent(); this.block.geometry.dispose(); this.block.material.dispose(); this.block = null; }
    this.puppet.show({ ...d, weapons });
    this.puppet.object.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    for (const o of [...this.hand.children]) { o.removeFromParent(); dispose(o); }
    const near = new THREE.Group();
    if (h?.kind === 'weapon') {
      const w = buildPart('weapon', h.style, h.color), hold = WEAPONS[h.style].hold;
      w.scale.setScalar(hold === 'roll' ? 0.4 : 0.55);
      w.position.set(0.36, hold === 'up' ? -0.34 : hold === 'roll' ? -0.42 : -0.3, -0.62);
      w.rotation.set(...(hold === 'up' ? [-0.5, 0.25, 0.12] : hold === 'shield' ? [0, PI + 0.3, 0] : [0.02, PI + 0.06, 0]));
      if (hold === 'shield') w.position.set(-0.3, -0.28, -0.6);
      near.add(w);
    } else if (h?.kind === 'block') {
      const b = smallBlock(h.id, 0.2); b.position.set(0.3, -0.24, -0.5); b.rotation.set(0.1, 0.6, 0); near.add(b);
      const arm = this.puppet.parts.get('handR')?.joint;
      if (arm) { this.block = smallBlock(h.id, 0.26); this.block.position.set(0, -0.12, 0.1); arm.add(this.block); }
    } else {
      const skin = this.puppet.colorOf('hand'), arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.3, 6, 12), new THREE.MeshStandardMaterial({ color: this.puppet.colorOf('arm'), roughness: 0.7 })), fist = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), new THREE.MeshStandardMaterial({ color: this.data.gloves?.color || skin, roughness: 0.6 }));
      arm.position.set(0.36, -0.36, -0.42); arm.rotation.set(-1.15, 0, 0.25); fist.position.set(0.31, -0.28, -0.6);
      near.add(arm, fist);
    }
    near.traverse((o) => { o.castShadow = false; o.renderOrder = 6; });
    this.hand.add(near);
    this.act = null; this.strike = null; this.crack = null;
  }
  pick(n) { if (n === this.slot || n < 0 || n > 8) return; this.slot = n; this.hold(); makeNoise('put'); this.game.changed(); }

  /** Holds something from the bag, swapping it with what is held now. */
  holdSlot(n) {
    if (n < 9) { this.pick(n); return; }
    [this.slots[n], this.slots[this.slot]] = [this.slots[this.slot], this.slots[n]];
    this.hold(); this.game.changed();
  }
  /** Takes something and holds it right away, even when there is no room (creative mode). */
  grab(item) {
    const same = this.slots.findIndex((s) => s && s.kind === item.kind && (item.kind === 'block' ? s.id === item.id : s.style === item.style));
    if (same >= 0) { this.holdSlot(same); return; }
    const free = this.slots.slice(0, 9).findIndex((s) => !s);
    if (free >= 0) this.slot = free;
    this.slots[this.slot] = { ...item };
    this.hold(); this.game.changed();
  }

  /** Something new for the bag. Returns false if there is no room. */
  take(item, use = false) {
    const same = this.slots.findIndex((s) => s && s.kind === item.kind && (item.kind === 'block' ? s.id === item.id : s.style === item.style));
    if (same >= 0) { if (item.kind === 'block') this.slots[same].n = (this.slots[same].n || 0) + (item.n || 1); else this.slots[same].color = item.color; if (use) this.holdSlot(same); this.game.changed(); return true; }
    let free = this.slots.findIndex((s, i) => !s && (item.kind === 'weapon' || i > 0 || this.slots.slice(1, 9).every(Boolean)));
    if (free < 0) return false;
    this.slots[free] = { n: 1, ...item };
    if (use) this.holdSlot(free);
    this.game.changed();
    if (free === this.slot) this.hold();
    return true;
  }

  // ---------- every moment ----------

  update(dt, inp) {
    const { game: g, walker: w } = this, live = g.state === 'on';
    this.yaw -= inp.look.x * 0.0033 + inp.turn * dt * 2.3 * (this.ride?.steers ? 0 : 1);
    this.pitch = clamp(this.pitch - inp.look.y * 0.003 + inp.tilt * dt * 1.5, -1.45, 1.4);
    for (const k of Object.keys(this.power)) if ((this.power[k] -= dt) <= 0) { delete this.power[k]; makeNoise('down'); g.changed(); }
    this.sore = max(0, this.sore - dt); this.cool -= dt; this.aim -= dt; this.kick = max(0, this.kick - dt * 5); this.shake = max(0, this.shake - dt * 2.4);
    if (this.red > 0 && (this.red -= dt) <= 0) blush(this.puppet, '#000000');
    if (this.act && (this.act.t += dt * this.act.rate) > this.act.dur) this.act = null;
    if (this.strike && (this.strike.wait -= dt) <= 0) { const s = this.strike; this.strike = null; if (live) s.go(); }
    if (live) {
      for (const t of inp.taps) {
        if (t.startsWith('slot')) this.pick(+t[4] - 1);
        if (t === 'next' || t === 'last') { let n = this.slot; do n = (n + (t === 'next' ? 1 : 8)) % 9; while (!this.slots[n] && n !== 0 && n !== this.slot); this.pick(n); }
        if (t === 'view') this.setView(this.view === 'first' ? 'third' : 'first');
        if (t === 'use') this.use();
      }
      if (this.ride) this.drive(dt, inp); else this.walk(dt, inp);
      this.findTarget();
      if (inp.hit && this.cool <= 0) this.hit();
      if (inp.put && this.cool <= 0 && !this.ride) this.put();
      this.checkSpot(dt);
    } else if (!this.ride) { w.solids = g.solidsNear(w.x, w.z); w.move(dt, 0, 0, { fly: false }); }
    this.pose(dt);
    this.look(dt);
  }

  walk(dt, inp) {
    const { game: g, walker: w } = this, s = sin(this.yaw), c = cos(this.yaw), long = max(1, hypot(inp.x, inp.y));
    if (!this.canFly) this.flying = false; else if (inp.taps.has('jump') && !this.flying && !w.ground && !w.water && !w.climbing && w.sinceGround > 0.05) { this.flying = true; makeNoise('up'); }
    if (this.flying && w.ground && !(inp.up > 0)) this.flying = false;
    const speed = 5.5 * this.job.speed * clamp(Math.sqrt(this.scale), 0.75, 1.5) * (this.power.shoes > 0 ? 1.75 : 1) * (this.flying ? 1.5 : 1);
    const fx = inp.y / long, sx = inp.x / long;
    w.solids = g.solidsNear(w.x, w.z);
    const wet = w.water;
    w.jumped = false;
    w.move(dt, (s * fx - c * sx) * speed, (c * fx + s * sx) * speed, { up: inp.up, fly: this.flying, leap: this.job.jump * (this.power.boots > 0 ? 2.6 : 1) });
    if (w.jumped || w.bounced) makeNoise('boing');
    if (w.water !== wet && abs(w.vy) > 2) { makeNoise('splash'); g.fx.sparks(w.x, w.y + 0.5, w.z, '#bfe4ff', 14, 5); }
    if (w.fell > 13) { g.fx.smoke(w.x + 0.3, w.y + 0.1, w.z, 0.2); g.fx.smoke(w.x - 0.3, w.y + 0.1, w.z, 0.2); makeNoise('thud'); }
    // Jumping on a bad guy's head.
    if (w.vy < -2) for (const m of g.mobs) if (m.bad && m.alive && hypot(m.x - w.x, m.z - w.z) < m.walker.r + w.r && w.y > m.y + m.walker.tall * 0.55 && w.y < m.y + m.walker.tall + 0.3) { m.hurt(2, null, 0); w.vy = inp.jump ? 13 : 9; makeNoise('boing'); this.sore = max(this.sore, 0.35); break; }
    if (hypot(w.vx, w.vz) > 0.6 && (inp.x || inp.y)) this.heading = atan2(w.vx, w.vz);
    if (w.y < -9) { this.fallOut(); return; }
    if (w.ground && !w.water && !BLOCKS[w.on].hurts && !w.riding && (this.steady = (this.steady || 0) + dt) > 0.5) { this.safe = { x: w.x, y: w.y, z: w.z }; this.steady = 0; }
  }

  fallOut() {
    const g = this.game;
    g.hurtHero(1, null, true);
    if (g.state === 'on') { this.walker.place(this.safe.x, this.safe.y + 0.1, this.safe.z); this.flying = false; g.fx.poof(this.x, this.y + 0.8, this.z, 1); }
  }

  /** Lava, spikes and cactuses. */
  checkSpot() {
    const w = this.walker, g = this.game;
    if (this.sore > 0 || this.ride) return;
    let ouch = 0;
    g.world.touching(w.x - w.r * 0.8, w.y + 0.02, w.z - w.r * 0.8, w.x + w.r * 0.8, w.y + w.tall * 0.8, w.z + w.r * 0.8, (id) => { ouch = max(ouch, BLOCKS[id].hurts || 0); });
    if (!ouch) g.world.touching(w.x - w.r - 0.1, w.y - 0.1, w.z - w.r - 0.1, w.x + w.r + 0.1, w.y + w.tall, w.z + w.r + 0.1, (id) => { ouch = max(ouch, BLOCKS[id].touch || 0); });
    if (ouch) { g.hurtHero(ouch, null, true); if (!this.flying) { w.vy = 9; w.ground = false; w.sinceGround = 9; } }
  }

  // ---------- looking ----------

  setView(v) { this.view = v; this.game.view = v; this.game.changed(); }

  look(dt) {
    const { camera: cam, walker: w, game: g } = this, first = this.view === 'first', d = this.dir(_d);
    const lift = w.lift, wob = this.shake > 0 ? sin(g.time * 60) * this.shake * 0.12 : 0;
    this.object.visible = !first || !!this.ride?.shows;
    this.hand.visible = first && !this.ride && g.state !== 'lost';
    if (first) {
      const walk = hypot(w.vx, w.vz) * (w.ground ? 1 : 0);
      this.bob += dt * min(9, walk * 1.7);
      const up = this.ride ? this.ride.eye : w.tall * 0.88;
      cam.position.set(w.x + d.x * 0.05, w.y - lift + up + sin(this.bob * 2) * 0.025 * min(1, walk / 3) + wob, w.z + d.z * 0.05);
      cam.lookAt(_p.copy(cam.position).add(d));
      const a = this.act, u = a ? a.t / a.dur : 0, swing = a ? sin(min(1, u * 1.6) * PI) : 0;
      this.hand.position.set(sin(this.bob) * 0.012 - swing * 0.12, abs(cos(this.bob)) * 0.012 - swing * 0.06, -swing * 0.16 + this.kick * 0.1);
      this.hand.rotation.set(-swing * 0.75 + this.kick * 0.25, swing * 0.25, 0);
    } else {
      const aim = _p.set(w.x, w.y - lift + w.tall * 1.12 + 0.15 + (this.ride ? this.ride.eye * 0.4 : 0), w.z), far = (this.ride ? 7.6 : 4.4) * clamp(this.scale, 0.75, 2.2);
      // Pull in when there is a wall behind.
      const back = _b.copy(d).negate(), hit = g.world.ray(aim, back, far + 0.4), room = hit ? clamp(hit.far - 0.35, 0.5, far) : far;
      this.closer = room < this.closer ? room : this.closer + (room - this.closer) * (1 - exp(-dt * 5));
      cam.position.copy(aim).addScaledVector(back, this.closer);
      cam.position.y += wob;
      cam.lookAt(aim);
      this.object.visible = this.closer > 1.1;
    }
    cam.updateMatrixWorld(true);
  }

  /** Which block is in front of you, close enough to reach. */
  findTarget() {
    const g = this.game, d = this.dir(_d);
    const from = _p.copy(this.camera.position), skip = this.view === 'first' ? 0 : this.closer;
    from.addScaledVector(d, skip);
    this.point = g.world.ray(from, d, this.view === 'first' ? 5.5 : 6.5);
    const block = this.held?.kind === 'block';
    if (this.point && isShooter(this.style)) this.point = null;
    if (this.crack && (!this.point || this.point.x !== this.crack.x || this.point.y !== this.crack.y || this.point.z !== this.crack.z)) this.crack = null;
    g.fx.point(this.ride || (!g.smash && !block) ? null : this.point, this.crack ? this.crack.n / BLOCKS[this.crack.id].hits : 0);
  }

  // ---------- hitting and shooting ----------

  hit() {
    const { game: g } = this, style = this.style, arm = ARMS[style], quick = 0.24 * arm.rate / 0.46;
    if (this.ride && !this.ride.hands) { this.ride.honk?.(); this.cool = 0.5; return; }
    this.cool = arm.rate; this.aim = 0.7;
    if (style === 'fist') this.act = { name: 'punch', t: 0, dur: 0.34, rate: 1, side: (this.left = !this.left) ? 'L' : 'R' };
    else this.act = { name: 'fight', t: arm.speed ? 0.22 : 0.1, dur: 1.3, rate: 1.2 / arm.rate };
    if (arm.speed) { this.strike = { wait: 0.06, go: () => this.shoot(style, arm) }; return; }
    makeNoise(NOISE[style] || 'swing');
    this.strike = { wait: min(0.2, quick * 0.7), go: () => this.slash(style, arm) };
  }

  /** A swing with a sword, an axe or a fist: hits whoever is in front, or else the block. */
  slash(style, arm) {
    const { game: g, walker: w } = this, face = this.ride ? this.ride.yaw : this.yaw;
    const near = [];
    for (const m of g.mobs) {
      if (!m.bad || !m.alive) continue;
      const dx = m.x - w.x, dz = m.z - w.z, d = hypot(dx, dz), gap = d - m.walker.r - w.r;
      if (gap > arm.reach * clamp(this.scale, 0.8, 1.6) || m.y > w.y + w.tall + 1 || m.y + m.walker.tall < w.y - 1) continue;
      if (d > 0.6 && abs(atan2(sin(atan2(dx, dz) - face), cos(atan2(dx, dz) - face))) > 1.15) continue;
      near.push([gap, m]);
    }
    near.sort((a, b) => a[0] - b[0]);
    if (near.length) {
      for (const [, m] of near.slice(0, style === 'hammer' ? 6 : 2)) m.hurt(arm.hurt, this, arm.shove || 1);
      makeNoise(style === 'fist' ? 'hit' : 'clang'); this.kick = 0.6;
      this.turnTo(near[0][1]);
      return;
    }
    if (this.point && g.smash) g.chip(this, this.point, arm.smash || 1);
  }
  turnTo(m) { this.turn = mixAngle(this.turn, atan2(m.x - this.x, m.z - this.z), 0.6); }

  shoot(style, arm) {
    const { game: g, walker: w } = this, d = this.dir(new THREE.Vector3()), look = SHOTS[style];
    const eye = this.camera.position.clone().addScaledVector(d, this.view === 'first' ? 0 : this.closer);
    // Aim where the middle of the picture is, or at a bad guy who is nearly there.
    let to = null, best = this.view === 'first' ? 0.09 : 0.2;
    for (const m of g.mobs) {
      if (!m.bad || !m.alive || !m.object.visible) continue;
      const v = _b.set(m.x - eye.x, m.middle - eye.y, m.z - eye.z), far = v.length();
      if (far > 34) continue;
      const off = v.normalize().angleTo(d) - m.walker.r / max(1, far) * 0.6;
      if (off < best && !g.world.ray(eye, v, far - m.walker.r - 0.3)) { best = off; to = { x: m.x + m.walker.vx * far / arm.speed * 0.6, y: m.middle, z: m.z + m.walker.vz * far / arm.speed * 0.6 }; }
    }
    if (!to) { const hit = g.world.ray(eye, d, 60), far = hit ? hit.far : 40; to = { x: eye.x + d.x * far, y: eye.y + d.y * far, z: eye.z + d.z * far }; }
    const face = atan2(to.x - w.x, to.z - w.z), out = w.r + 0.35, side = 0.28 * this.scale;
    const from = { x: w.x + sin(face) * out - cos(face) * side, y: w.y + w.tall * (this.view === 'first' ? 0.78 : 0.62), z: w.z + cos(face) * out + sin(face) * side };
    if (TALL[g.world.at(floor(from.x), floor(from.y), floor(from.z))]) { from.x = w.x; from.z = w.z; }
    this.turn = face; this.kick = 1;
    makeNoise(NOISE[style] || 'swing');
    if (look.smoke) for (let i = 0; i < 4; i++) g.fx.smoke(from.x, from.y, from.z, 0.22);
    g.fire({ from, to, look, speed: arm.speed, drop: arm.drop, hurt: arm.hurt, boom: arm.boom, soft: arm.soft, by: this, scale: clamp(this.scale, 0.7, 1.6) });
  }

  put() {
    const g = this.game;
    let n = this.held?.kind === 'block' ? this.slot : this.slots.findIndex((s) => s?.kind === 'block');
    if (n < 0) { this.cool = 0.5; g.say(g.creative ? 'Press B to pick a block' : 'Smash some blocks first'); return; }
    if (n !== this.slot) { this.holdSlot(n); n = this.slot; }
    const item = this.slots[n], hit = this.point;
    this.cool = 0.2;
    if (!hit) return;
    if (!g.putBlock(this, hit, item.id)) return;
    this.act = { name: 'punch', t: 0, dur: 0.26, rate: 1, side: 'R' }; this.aim = 0.5;
    if (!g.creative && --item.n <= 0) { this.slots[n] = null; this.hold(); }
    g.changed();
  }

  // ---------- getting on things ----------

  use() {
    const g = this.game;
    if (this.ride) { this.getOff(); return; }
    let best = null, near = 3;
    for (const r of g.ridesNear(this)) { const d = hypot(r.x - this.x, r.z - this.z) - (r.walker?.r || 0.5); if (d < near && abs(r.y - this.y) < 3) { near = d; best = r; } }
    if (best) { this.ride = best; best.getOn(this); this.flying = false; this.act = this.strike = null; makeNoise('take'); g.changed(); return; }
    if (this.point) g.useBlock(this.point);
  }
  getOff() {
    const r = this.ride, w = this.walker;
    this.ride = null; r.getOff(this);
    const side = r.yaw + PI / 2, out = r.walker.r + w.r + 0.25;
    let done = false;
    for (const a of [side, side + PI, r.yaw, r.yaw + PI]) { const x = r.x + sin(a) * out, z = r.z + cos(a) * out; if (w.free(x, r.y + 0.1, z)) { w.place(x, r.y + 0.1, z); done = true; break; } }
    if (!done) w.place(r.x, r.y + r.walker.tall + 0.1, r.z);
    makeNoise('put'); this.game.changed();
  }
  drive(dt, inp) {
    const r = this.ride, w = this.walker, was = r.yaw;
    r.drive(dt, inp, this);
    if (r.steers) this.yaw += r.yaw - was;
    const s = r.seat();
    w.x = s.x; w.y = s.y; w.z = s.z; w.vx = r.walker.vx; w.vz = r.walker.vz; w.vy = 0; w.lift = 0; w.ground = true;
    this.turn = r.yaw;
    if (r.y < -9) { this.ride = null; r.getOff(this); this.fallOut(); }
  }

  // ---------- drawing ----------

  pose(dt) {
    const w = this.walker, speed = this.ride ? 0 : hypot(w.vx, w.vz);
    if (!this.ride) {
      const to = this.aim > 0 || this.view === 'first' ? this.yaw : this.heading ?? this.turn;
      if (this.aim > 0 || speed > 0.6 || this.view === 'first') this.turn = mixAngle(this.turn, to, 1 - exp(-dt * 13));
    }
    this.object.position.set(w.x, w.y - w.lift, w.z);
    this.object.rotation.set(0, this.turn, 0);
    if (this.ride?.tip) { this.object.rotation.set(this.ride.tip.x, this.turn, this.ride.tip.z, 'YXZ'); }
    this.stride += dt * speed * 4.4 / max(0.4, w.tall * 0.62) * 0.75;
    const s = this.puppet.script, gone = this.game.state === 'lost';
    s.walk = min(1, speed / 2.4) * (w.ground ? 1 : w.water ? 0.7 : 0.15); s.stride = this.stride + (w.deep ? this.game.time * 5 : 0); s.act = gone ? null : this.act;
    s.stance = this.ride ? 'sit' : this.flying ? 'soar' : w.deep ? 'soar' : !w.ground && !w.climbing && !w.water ? 'hop' : null; s.soar = min(1, speed / 5) * (w.deep ? 0.8 : 1);
    this.puppet.wet = w.deep;
    if (gone) { this.down = min(1, (this.down || 0) + dt * 2.6); this.object.rotation.x = -this.down * 1.5; this.object.position.y += this.down * 0.18; } else this.down = 0;
    // Blinks for a while after being hurt.
    this.puppet.object.visible = !(this.sore > 0 && !gone && floor(this.sore * 12) % 2) && !this.ride?.hides;
    this.puppet.update(dt);
    if (this.power.star > 0) this.game.fx.sparks(w.x, w.y + w.tall * 0.6, w.z, ['#ffe14d', '#ff4fa0', '#35b6f2'][floor(this.game.time * 9) % 3], 1, 3);
    if (this.power.wings > 0 && this.flying && Math.random() < 0.3) this.game.fx.sparks(w.x, w.y + w.tall * 0.6, w.z, '#ffffff', 1, 1.5);
    if (this.power.shoes > 0 && speed > 3 && w.ground && Math.random() < 0.4) this.game.fx.smoke(w.x, w.y + 0.1, w.z, 0.14);
  }

  free() { for (const o of [...this.hand.children]) dispose(o); this.hand.removeFromParent(); if (this.block) { this.block.geometry.dispose(); this.block.material.dispose(); this.block.removeFromParent(); } this.puppet.free(); this.object.removeFromParent(); }
}
const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _b = new THREE.Vector3();
