// How a body moves through a world of blocks: walking, stepping up, jumping,
// falling, swimming, climbing, sliding on ice, bouncing and flying. Heroes, bad
// guys, pets and cars all use it.

import { BLOCKS, ID, SOLID } from './blocks.js?v=13';

const { min, max, floor, abs, hypot, sign, sqrt } = Math;
export const GRAVITY = 26;
const LEAP = sqrt(2 * GRAVITY * 2.3);                       // a jump goes a bit over two blocks high

export class Walker {
  /** r: half as wide as the body, tall: how high it is. x, y, z is where its feet are. */
  constructor(world, { r = 0.3, tall = 1.6, x = 0, y = 0, z = 0, step = 1.05 } = {}) {
    Object.assign(this, { world, r, tall, x, y, z, stepUp: step });
    this.vx = this.vy = this.vz = 0;
    this.ground = false; this.sinceGround = 9; this.water = false; this.deep = false; this.climbing = false; this.flying = false;
    this.lift = 0;                                          // how much the picture lags behind after stepping up
    this.fell = 0;                                          // how hard it just landed
    this.solids = null;                                     // moving platforms: [{ x0, y0, z0, x1, y1, z1, vx, vy, vz }]
    this.floats = false;                                    // boats stay on top of the water
    this.on = 0;                                            // the block underfoot
    this.boosted = 0;
  }

  free(x, y, z, r = this.r) {
    const top = y + this.tall;
    if (this.world.bumps(x - r, y, z - r, x + r, top, z + r)) return false;
    for (const s of this.solids || []) if (x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && top > s.y0 && y < s.y1) return false;
    return true;
  }

  /** Goes along one axis until something is in the way. Returns whether it got all the way. */
  slide(axis, by) {
    let left = by;
    while (abs(left) > 1e-6) {
      const step = sign(left) * min(0.4, abs(left)), was = this[axis];
      this[axis] = was + step;
      if (!this.free(this.x, this.y, this.z)) {
        let lo = 0, hi = step;                              // go as close as it fits
        for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; this[axis] = was + mid; if (this.free(this.x, this.y, this.z)) lo = mid; else hi = mid; }
        this[axis] = was + lo;
        return false;
      }
      left -= step;
    }
    return true;
  }

  /** Walks sideways, stepping up onto low blocks. */
  along(axis, by) {
    const was = this[axis], y = this.y;
    if (this.slide(axis, by)) return true;
    if (!this.stepUp || (this.sinceGround > 0.12 && !this.water) || this.flying) return false;
    const got = this[axis];
    for (const up of [0.55, this.stepUp]) {
      if (up > this.stepUp) continue;
      this[axis] = was;
      if (!this.free(this.x, y + up, this.z)) break;
      this.y = y + up;
      this[axis] = got + sign(by) * max(0.06, abs(was + by - got));
      if (this.free(this.x, this.y, this.z)) {
        this.slide('y', -up);
        this.lift = min(1.2, this.lift + this.y - y);
        return true;
      }
      this.y = y;
    }
    this[axis] = got; this.y = y;
    return false;
  }

  /**
   * One step in time. wx, wz: how fast it wants to go. up: 1 to jump, climb, swim or fly up, -1 for down.
   * leap: how strong its jump is. fly: whether it is flying. grip: how quickly it speeds up and slows down.
   */
  move(dt, wx, wz, { up = 0, leap = 1, fly = false, grip = 13, sinks = true } = {}) {
    const { world: w } = this;
    // What is it standing in?
    const mid = BLOCKS[w.at(floor(this.x), floor(this.y + this.tall * 0.45), floor(this.z))], feet = BLOCKS[w.at(floor(this.x), floor(this.y + 0.15), floor(this.z))];
    this.water = !!(feet.liquid || mid.liquid); this.deep = !!mid.liquid;
    this.climbing = !fly && (feet.climb || mid.climb);
    const sticky = feet.sticky || mid.sticky;
    const under = this.ground ? BLOCKS[this.on] : null;
    if (under?.boost) this.boosted = 0.7; else this.boosted = max(0, this.boosted - dt);
    let k = grip;
    if (this.boosted > 0) { wx *= 2.1; wz *= 2.1; }
    if (sticky) { wx *= 0.25; wz *= 0.25; }
    if (fly) k = 5; else if (this.deep) { wx *= 0.62; wz *= 0.62; k = 6; } else if (!this.ground) k = 6; else if (under?.slippery) k = 1.1;
    const mix = min(1, dt * k);
    this.vx += (wx - this.vx) * mix; this.vz += (wz - this.vz) * mix;
    this.flying = fly;
    this.sinceGround = this.ground ? 0 : this.sinceGround + dt;
    if (fly) this.vy += (up * 7.5 - this.vy) * min(1, dt * 7);
    else if (this.climbing) this.vy = up ? up * 3.6 : hypot(wx, wz) > 0.5 ? 3 : 0;
    else if (this.floats && this.water) this.vy += (((this.deep ? 3 : 0.4) - this.vy) * 5 - 1) * dt;
    else if (this.deep) { this.vy += ((up > 0 ? 4.4 : up < 0 ? -4 : sinks ? -1.4 : 0.6) - this.vy) * min(1, dt * 5); this.hop = 0.25; } else {
      if (this.hop > 0) { this.hop -= dt; if (up > 0) { this.vy = 8.5; this.hop = 0; } }                       // out of the water
      if (up > 0 && this.sinceGround < 0.12 && this.vy <= 0.5) { this.vy = LEAP * sqrt(leap) * (sticky ? 0.4 : 1); this.ground = false; this.sinceGround = 9; this.jumped = true; }
      this.vy = max(-32, this.vy - GRAVITY * dt);
      if (sticky) this.vy = max(-1.5, this.vy);
    }
    // Carried along by a moving platform.
    const p = this.riding;
    if (p) { this.slide('x', p.vx * dt); this.slide('z', p.vz * dt); if (p.vy > 0) this.y += p.vy * dt; else if (p.vy < 0) this.slide('y', p.vy * dt); }
    if (!this.free(this.x, this.y, this.z)) this.unstick();
    if (!this.along('x', this.vx * dt)) this.vx = 0;
    if (!this.along('z', this.vz * dt)) this.vz = 0;
    const fall = this.vy;
    this.fell = 0; this.bounced = false;
    if (this.slide('y', this.vy * dt)) { this.ground = false; this.riding = null; } else {
      if (fall < 0) {
        this.fell = this.ground ? 0 : -fall;
        this.ground = true;
        this.findFloor();
        if (BLOCKS[this.on].bounce && up >= 0) { this.vy = max(17, min(26, -fall * 0.95)); this.ground = false; this.sinceGround = 9; this.bounced = true; } else this.vy = 0;
      } else this.vy = 0;
    }
    if (this.ground && fly && up < 0) this.landed = true;
    this.lift *= Math.exp(-dt * 13);
    if (this.lift < 0.004) this.lift = 0;
  }

  /** Which block, or which platform, is underfoot. */
  findFloor() {
    const { world: w, r } = this, y = floor(this.y - 0.1);
    this.riding = null;
    for (const s of this.solids || []) if (this.x + r > s.x0 && this.x - r < s.x1 && this.z + r > s.z0 && this.z - r < s.z1 && abs(this.y - s.y1) < 0.12) { this.riding = s; this.on = ID.metal; return; }
    let id = w.at(floor(this.x), y, floor(this.z));
    if (!SOLID[id]) for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const other = w.at(floor(this.x + a), y, floor(this.z + b)); if (SOLID[other]) { id = other; break; } }
    this.on = id;
  }

  /** Something is where this body is: get out, upwards if possible. */
  unstick() {
    const { x, y, z } = this;
    for (let up = 0.05; up <= 3; up += 0.1) if (this.free(x, y + up, z)) { this.y = y + up; return; }
    for (let r = 0.2; r <= 3; r += 0.2) for (let a = 0; a < 8; a++) { const nx = x + Math.cos(a * 0.785) * r, nz = z + Math.sin(a * 0.785) * r; if (this.free(nx, y, nz)) { this.x = nx; this.z = nz; return; } }
    // Buried deep: come out on top.
    const top = w_top(this.world, x, z);
    if (top >= 0) this.y = top;
  }

  /** Stands it on the ground at a spot. */
  place(x, y, z) {
    Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, lift: 0, riding: null, ground: false, sinceGround: 9 });
    if (!this.free(x, y, z)) this.unstick();
  }
}
const w_top = (w, x, z) => w.top(x, z);
