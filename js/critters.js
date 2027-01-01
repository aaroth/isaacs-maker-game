// The animals you can spot on a journey. They live near one place, walk, hop,
// swim or flutter around there, and look at you when you come close.

import * as THREE from 'three';
import { Pile, ball, rod, cone, ring, tube, flat, group } from './build.js?v=15';
import { LIQUID, SOLID } from './blocks.js?v=15';
import { mixAngle } from './acting.js?v=15';
import { dispose } from './parts.js?v=15';

const { sin, cos, atan2, hypot, abs, min, floor, random, PI } = Math;
const BLACK = '#1d1a24', WHITE = '#ffffff';

/** An animal while it is being made: one body, and legs and wings that move. */
class Kit {
  constructor() { this.body = new Pile(); this.legs = []; this.wings = []; }
  leg(x, y, z, r, color, foot = color) {
    const p = new Pile().add(rod(r, r * 0.8, y, 8), color, [0, -y / 2, 0]).add(ball(r * 1.1, 8), foot, [0, r * 0.5 - y, r * 0.25], [0, 0, 0], [1, 0.7, 1.3]);
    this.legs.push({ p, at: [x, y, z] });
  }
  wing(p, at) { this.wings.push({ p, at }); }
  eyes(x, y, z, r = 0.035, white = false) { for (const s of [1, -1]) { if (white) this.body.add(ball(r * 1.9, 12), WHITE, [s * x, y, z - r * 0.9]); this.body.add(ball(r, 8), BLACK, [s * x, y, z + (white ? r * 0.5 : 0)]); } }
}

/** Something on four legs. l, w, h: how long, wide and high the body is. leg: how long the legs are. up, out: where the head is. */
function beast(k, { l, w, h, leg, r = 0.06, fur, light, foot = fur, head, up, out, snout = 0.5, nose = BLACK, ear = 'point', earColor = fur, neck = 0 }) {
  const y = leg + h * 0.42, p = k.body, hy = y + up, hz = l / 2 + out;
  p.add(ball(1, 18), (_, b) => (b < y - h * 0.22 ? light : fur), [0, y, 0], [0, 0, 0], [w / 2, h / 2, l / 2]);
  if (neck) p.add(rod(neck * 0.8, neck, hypot(up, out + l * 0.2) + 0.1, 12), fur, [0, y + up / 2, hz - (out + l * 0.2) / 2], [atan2(out + l * 0.2, up), 0, 0]);
  p.add(ball(head, 16), fur, [0, hy, hz]).add(ball(head * snout, 12), light, [0, hy - head * 0.22, hz + head * 0.78], [0, 0, 0], [0.9, 0.72, 1.15]).add(ball(head * 0.16, 8), nose, [0, hy - head * 0.06, hz + head * (0.82 + snout * 1.05)]);
  k.eyes(head * 0.46, hy + head * 0.22, hz + head * 0.8, head * 0.14);
  for (const s of [1, -1]) {
    if (ear === 'point') p.add(cone(head * 0.36, head * 0.85, 10), earColor, [s * head * 0.56, hy + head * 1.05, hz - head * 0.1], [0, 0, -s * 0.25]);
    if (ear === 'round') p.add(ball(head * 0.34, 10), earColor, [s * head * 0.72, hy + head * 0.74, hz - head * 0.1], [0, 0, 0], [1, 1, 0.5]);
    if (ear === 'long') p.add(ball(1, 12), earColor, [s * head * 0.36, hy + head * 1.5, hz - head * 0.25], [-0.15, 0, -s * 0.14], [head * 0.24, head * 0.95, head * 0.14]);
    if (ear === 'side') p.add(ball(1, 10), earColor, [s * head * 1.05, hy + head * 0.6, hz - head * 0.2], [0, 0, s * 0.5], [head * 0.55, head * 0.24, head * 0.16]);
    for (const q of [1, -1]) k.leg(s * w * 0.28, leg + h * 0.12, q * l * 0.32, r, fur, foot);
  }
  return { y, hy, hz };
}

// name: what you spotted. tall: how high it is. move: how it gets around. speed: in blocks a second. lands: where it lives.
export const CRITTERS = {
  bunny: { name: 'a bunny', label: 'Bunny', tall: 0.8, move: 'hop', speed: 1.9, lands: ['forest', 'blossom', 'autumn'], build(k) { const { y } = beast(k, { l: 0.52, w: 0.34, h: 0.36, leg: 0.08, r: 0.05, fur: '#c9a27c', light: '#f4e6d4', head: 0.17, up: 0.17, out: 0, ear: 'long' }); k.body.add(ball(0.09, 10), WHITE, [0, y + 0.03, -0.27]); } },
  fox: { name: 'a fox', label: 'Fox', tall: 0.9, move: 'walk', speed: 2, lands: ['forest', 'autumn', 'pines'], build(k) { const { y } = beast(k, { l: 0.82, w: 0.32, h: 0.34, leg: 0.3, r: 0.045, fur: '#e8722a', light: '#fff4e6', foot: '#3a2620', head: 0.19, up: 0.2, out: 0.03, snout: 0.58 }); k.body.add(ball(1, 14), (_, b, c) => (c < -0.78 ? WHITE : '#e8722a'), [0, y + 0.06, -0.66], [0.35, 0, 0], [0.12, 0.13, 0.32]); } },
  deer: { name: 'a deer', label: 'Deer', tall: 1.9, move: 'walk', speed: 1.8, lands: ['forest', 'pines', 'autumn', 'blossom'], build(k) {
    const { hy, hz, y } = beast(k, { l: 1.15, w: 0.46, h: 0.5, leg: 0.72, r: 0.05, fur: '#b9784a', light: '#f3dcc0', foot: '#4a2f20', head: 0.19, up: 0.5, out: 0.1, snout: 0.62, ear: 'side', neck: 0.11 });
    for (const s of [1, -1]) k.body.add(tube([[s * 0.07, hy + 0.15, hz - 0.05], [s * 0.2, hy + 0.36, hz - 0.12], [s * 0.18, hy + 0.62, hz - 0.02]], 0.024, 10, 6), '#e9d3ac').add(tube([[s * 0.17, hy + 0.3, hz - 0.1], [s * 0.3, hy + 0.44, hz + 0.02]], 0.02, 6, 6), '#e9d3ac');
    for (const [a, b, c] of [[0.2, 0.16, 0.1], [0.2, 0.18, -0.16], [0.21, 0.08, -0.04], [0.18, 0.13, 0.3]]) for (const s of [1, -1]) k.body.add(ball(0.03, 6), WHITE, [s * a, y + b - 0.03, c]);
    k.body.add(ball(0.08, 8), WHITE, [0, y + 0.12, -0.58]);
  } },
  bear: { name: 'a bear', label: 'Bear', tall: 1.6, move: 'walk', speed: 1.3, lands: ['pines', 'autumn'], build(k) { beast(k, { l: 1.5, w: 0.86, h: 0.86, leg: 0.36, r: 0.14, fur: '#7a4f30', light: '#7a4f30', head: 0.32, up: 0.28, out: 0.02, snout: 0.5, ear: 'round', neck: 0.3 }); } },
  polarbear: { name: 'a polar bear', label: 'Polar bear', tall: 1.6, move: 'walk', speed: 1.3, lands: ['snow'], build(k) { beast(k, { l: 1.5, w: 0.86, h: 0.86, leg: 0.36, r: 0.14, fur: '#f6f4ec', light: '#ffffff', head: 0.31, up: 0.26, out: 0.06, snout: 0.52, ear: 'round', neck: 0.28 }); } },
  owl: { name: 'an owl', label: 'Owl', tall: 0.8, move: 'sit', perch: true, lands: ['forest', 'pines', 'autumn'], build(k) {
    k.body.add(ball(1, 18), (_, b, c) => (c > 0.1 && b < 0.42 ? '#e8d2ac' : '#8a5f3c'), [0, 0.34, 0], [0, 0, 0], [0.25, 0.34, 0.22]).add(cone(0.05, 0.12, 8), '#ffb02e', [0, 0.5, 0.27], [PI / 2 + 0.3, 0, 0]);
    for (const s of [1, -1]) k.body.add(ball(0.115, 14), '#fff3d6', [s * 0.1, 0.55, 0.13]).add(ball(0.07, 12), '#ffc21a', [s * 0.1, 0.55, 0.2]).add(ball(0.04, 10), BLACK, [s * 0.1, 0.55, 0.245]).add(cone(0.06, 0.16, 8), '#6f4a2c', [s * 0.15, 0.72, 0.03], [0, 0, -s * 0.35]).add(ball(1, 12), '#6f4a2c', [s * 0.23, 0.32, 0], [0, 0, s * 0.12], [0.07, 0.24, 0.16]).add(ball(0.05, 8), '#ffb02e', [s * 0.09, 0.03, 0.1], [0, 0, 0], [1, 0.5, 1.5]);
  } },
  squirrel: { name: 'a squirrel', label: 'Squirrel', tall: 0.7, move: 'hop', speed: 2.3, lands: ['forest', 'autumn', 'pines'], build(k) { const { y } = beast(k, { l: 0.4, w: 0.25, h: 0.28, leg: 0.09, r: 0.035, fur: '#b5522a', light: '#ffe9d2', head: 0.13, up: 0.19, out: -0.04, snout: 0.45 }); k.body.add(tube([[0, y - 0.05, -0.18], [0, y + 0.1, -0.36], [0, y + 0.38, -0.34], [0, y + 0.5, -0.2]], 0.1, 14, 10), '#c9683a').add(ball(0.11, 10), '#e39a68', [0, y + 0.5, -0.19]); } },
  hedgehog: { name: 'a hedgehog', label: 'Hedgehog', tall: 0.45, move: 'walk', speed: 0.9, lands: ['forest', 'autumn', 'mushroom'], build(k) {
    k.body.add(ball(1, 14), '#5d4636', [0, 0.2, -0.04], [0, 0, 0], [0.21, 0.19, 0.27]).add(ball(0.13, 12), '#e8c9a4', [0, 0.16, 0.2]).add(cone(0.07, 0.17, 10), '#e8c9a4', [0, 0.14, 0.34], [PI / 2, 0, 0]).add(ball(0.03, 8), BLACK, [0, 0.14, 0.43]);
    for (let i = 0; i < 46; i++) { const a = i * 2.4, u = 0.15 + (i % 23) / 23 * 0.85, r = Math.sqrt(1 - u * u), x = cos(a) * r, z = sin(a) * r; if (z > 0.72) continue; k.body.add(cone(0.022, 0.13, 5), i % 2 ? '#8a6b52' : '#d9c3a2', [x * 0.22, 0.2 + u * 0.2, z * 0.28 - 0.04], [atan2(z, u), 0, -Math.asin(x)]); }
    k.eyes(0.055, 0.21, 0.3, 0.02); for (const s of [1, -1]) for (const z of [-0.12, 0.12]) k.leg(s * 0.1, 0.07, z, 0.03, '#d9b48c');
  } },
  frog: { name: 'a frog', label: 'Frog', tall: 0.45, move: 'hop', speed: 1.6, lands: ['mushroom', 'blossom'], wet: true, build(k) {
    k.body.add(ball(1, 16), (_, b) => (b < 0.14 ? '#e9f5b8' : '#58b83a'), [0, 0.19, 0], [0.2, 0, 0], [0.2, 0.16, 0.24]).add(ball(1, 12), '#2f7a22', [0, 0.17, 0.215], [0, 0, 0], [0.13, 0.012, 0.03]);
    for (const s of [1, -1]) k.body.add(ball(0.065, 12), '#58b83a', [s * 0.1, 0.34, 0.1]).add(ball(0.05, 10), '#fff6c8', [s * 0.105, 0.35, 0.135]).add(ball(0.027, 8), BLACK, [s * 0.108, 0.35, 0.175]).add(ball(1, 10), '#4aa52f', [s * 0.19, 0.1, -0.08], [0, 0, 0], [0.07, 0.09, 0.14]).add(ball(1, 8), '#4aa52f', [s * 0.17, 0.03, 0.15], [0, 0, 0], [0.05, 0.025, 0.09]);
  } },
  duck: { name: 'a duck', label: 'Duck', tall: 0.6, move: 'swim', speed: 1, lands: [], build(k) {
    k.body.add(ball(1, 16), '#f6f1e4', [0, 0.1, 0], [0, 0, 0], [0.2, 0.16, 0.3]).add(cone(0.1, 0.2, 10), '#f6f1e4', [0, 0.17, -0.3], [-1.1, 0, 0]).add(rod(0.07, 0.08, 0.2, 10), WHITE, [0, 0.24, 0.17]).add(ball(0.125, 14), '#1f8a52', [0, 0.4, 0.19]).add(ball(1, 10), '#ffa31a', [0, 0.375, 0.34], [0, 0, 0], [0.065, 0.025, 0.1]);
    k.eyes(0.07, 0.43, 0.285, 0.022); for (const s of [1, -1]) k.body.add(ball(1, 10), '#b9a58a', [s * 0.18, 0.14, -0.02], [0, 0, 0], [0.05, 0.1, 0.2]);
  } },
  penguin: { name: 'a penguin', label: 'Penguin', tall: 0.9, move: 'waddle', speed: 1, lands: ['snow'], build(k) {
    k.body.add(ball(1, 18), (x, b, c) => (c > 0.07 && abs(x) < 0.17 ? WHITE : '#2b3247'), [0, 0.42, 0], [0, 0, 0], [0.26, 0.4, 0.23]).add(ball(0.19, 16), (x, b, c) => (c > 0.1 && b < 0.84 ? WHITE : '#2b3247'), [0, 0.8, 0.02]).add(cone(0.05, 0.16, 8), '#ffa31a', [0, 0.79, 0.25], [PI / 2, 0, 0]);
    k.eyes(0.08, 0.87, 0.18, 0.024, true); for (const s of [1, -1]) { k.body.add(ball(1, 10), '#2b3247', [s * 0.28, 0.45, 0], [0, 0, s * 0.35], [0.045, 0.24, 0.1]); k.leg(s * 0.1, 0.08, 0.04, 0.05, '#ffa31a'); }
  } },
  camel: { name: 'a camel', label: 'Camel', tall: 2.1, move: 'walk', speed: 1.3, lands: ['desert'], build(k) { const { y } = beast(k, { l: 1.4, w: 0.62, h: 0.62, leg: 0.85, r: 0.075, fur: '#d9a762', light: '#e8c48c', head: 0.2, up: 0.62, out: 0.22, snout: 0.72, ear: 'round', neck: 0.12 }); k.body.add(ball(1, 14), '#cf9a54', [0, y + 0.34, -0.06], [0, 0, 0], [0.22, 0.3, 0.3]).add(tube([[0, y + 0.05, -0.68], [0, y - 0.35, -0.78]], 0.03, 6, 6), '#b98545').add(ball(0.06, 8), '#7a5230', [0, y - 0.38, -0.78]); } },
  turtle: { name: 'a turtle', label: 'Turtle', tall: 0.5, move: 'walk', speed: 0.5, lands: ['desert', 'mushroom', 'blossom'], build(k) {
    k.body.add(ball(1, 18), (x, b, c) => (b < 0.17 ? '#e2cf8c' : (floor(x * 7 + 9) + floor(c * 7 + 9)) % 2 ? '#4f8f3a' : '#3c7530'), [0, 0.17, 0], [0, 0, 0], [0.31, 0.26, 0.36]).add(ball(0.11, 12), '#8fbf5a', [0, 0.2, 0.43]).add(cone(0.04, 0.12, 6), '#8fbf5a', [0, 0.12, -0.38], [-PI / 2, 0, 0]);
    k.eyes(0.06, 0.24, 0.51, 0.02); for (const s of [1, -1]) for (const z of [-0.2, 0.2]) k.leg(s * 0.22, 0.11, z, 0.06, '#8fbf5a');
  } },
  snail: { name: 'a snail', label: 'Snail', tall: 0.55, move: 'walk', speed: 0.25, lands: ['mushroom', 'blossom'], build(k) {
    k.body.add(ball(1, 14), '#f0c98e', [0, 0.07, 0.04], [0, 0, 0], [0.11, 0.08, 0.34]).add(rod(0.06, 0.08, 0.2, 10), '#f0c98e', [0, 0.17, 0.29], [0.25, 0, 0]).add(ball(0.08, 10), '#f0c98e', [0, 0.27, 0.32]);
    k.body.add(ball(1, 16), '#e0648c', [0, 0.27, -0.05], [0, 0, 0], [0.13, 0.22, 0.22]); for (const s of [1, -1]) { k.body.add(ring(0.13, 0.03, 18), '#ffd0e0', [s * 0.11, 0.27, -0.05], [0, PI / 2, 0]).add(ring(0.05, 0.028, 14), '#ffd0e0', [s * 0.13, 0.27, -0.05], [0, PI / 2, 0]).add(rod(0.012, 0.014, 0.16, 6), '#f0c98e', [s * 0.045, 0.39, 0.34], [0.2, 0, -s * 0.25]).add(ball(0.03, 8), BLACK, [s * 0.066, 0.47, 0.355]); }
  } },
  butterfly: { name: 'a butterfly', label: 'Butterfly', tall: 0.5, move: 'flutter', speed: 1.5, lands: ['forest', 'blossom', 'mushroom'], build(k) {
    k.body.add(ball(1, 10), '#2b2436', [0, 0, 0], [0, 0, 0], [0.035, 0.035, 0.17]).add(ball(0.045, 8), '#2b2436', [0, 0.01, 0.18]); for (const s of [1, -1]) k.body.add(tube([[0, 0.02, 0.2], [s * 0.04, 0.08, 0.28], [s * 0.08, 0.1, 0.32]], 0.007, 6, 4), '#2b2436');
    for (const s of [1, -1]) { const p = new Pile(), lay = [PI / 2, 0, 0]; for (const [q, c, y] of [[1, '#2a62d8', 0], [0.72, '#6cc4ff', 0.008]]) p.add(flat([[0, 0], [s * 0.16 * q, 0.3 * q], [s * 0.36 * q, 0.32 * q], [s * 0.38 * q, 0.14 * q], [s * 0.2 * q, 0]], 0.012, true), c, [s * 0.02, y, 0], lay).add(flat([[0, 0], [s * 0.2 * q, 0], [s * 0.3 * q, -0.14 * q], [s * 0.18 * q, -0.28 * q], [s * 0.05 * q, -0.16 * q]], 0.012, true), c, [s * 0.02, y, 0], lay); k.wing(p, [0, 0.02, 0]); }
  } },
};

/** Builds one, standing at the origin and facing z. */
export function buildCritter(style, size = 1) {
  const k = new Kit(), plain = { cast: false, receive: false };
  CRITTERS[style].build(k);
  const o = group(k.body.mesh(plain)), part = ({ p, at }) => { const m = p.mesh(plain); m.position.set(...at); o.add(m); return m; };
  o.userData.legs = k.legs.map(part); o.userData.wings = k.wings.map(part);
  for (const w of o.userData.wings) w.material.side = THREE.DoubleSide;
  o.scale.setScalar(size);
  return o;
}

/** An animal in a game. t: { id, type: 'critter', style, x, y, z, turn, size } */
export class Critter {
  constructor(game, t) {
    this.game = game; this.t = t; this.def = CRITTERS[t.style]; this.size = t.size || 1;
    this.object = new THREE.Group(); this.object.add(this.model = buildCritter(t.style, this.size));
    Object.assign(this, { x: t.x, y: t.y, z: t.z, turn: t.turn || 0, show: t.y, goal: null, rest: 1 + random() * 2, stride: random() * 6, pace: 0, time: random() * 9 });
    game.scene.add(this.object);
    this.stand(0);
  }
  get middle() { return this.y + this.def.tall * this.size * 0.5; }

  /** Is this somewhere it can go? Gives the height there, or null. */
  ground(x, z) {
    const w = this.game.world, { move } = this.def;
    if (move === 'flutter') return this.t.y;
    if (move === 'swim') { const y = floor(this.t.y - 0.1); return LIQUID[w.at(floor(x), y, floor(z))] && !SOLID[w.at(floor(x), y + 1, floor(z))] ? this.t.y : null; }
    const y = w.top(x, z, this.y + 1.2);
    return y < 0 || abs(y - this.y) > 1.05 || LIQUID[w.at(floor(x), y, floor(z))] || SOLID[w.at(floor(x), y + 1, floor(z))] ? null : y;
  }

  update(dt) {
    const h = this.game.hero, far = hypot(h.x - this.x, h.z - this.z), { move, speed = 0 } = this.def;
    this.object.visible = far < 62;
    if (far > 48) return;
    this.time += dt;
    let want = 0;
    const shy = far < 4.5 && move !== 'flutter';
    if (shy || move === 'sit') { this.goal = null; if (far < 9) this.turn = mixAngle(this.turn, atan2(h.x - this.x, h.z - this.z), min(1, dt * 3)); } else if (!this.goal) {
      if ((this.rest -= dt) < 0) { const a = random() * 6.283, r = 0.8 + random() * 2.4, x = this.t.x + cos(a) * r, z = this.t.z + sin(a) * r; if (this.ground(x, z) != null) this.goal = { x, z, left: 6 }; else this.rest = 0.3; }
    } else {
      const dx = this.goal.x - this.x, dz = this.goal.z - this.z, d = hypot(dx, dz);
      if (d < 0.15 || (this.goal.left -= dt) < 0) { this.goal = null; this.rest = move === 'flutter' ? 0.2 : 1.5 + random() * 3.5; } else {
        this.turn = mixAngle(this.turn, atan2(dx, dz), min(1, dt * 6));
        const step = min(d, speed * dt), x = this.x + dx / d * step, z = this.z + dz / d * step, y = this.ground(x + dx / d * 0.25, z + dz / d * 0.25), on = this.ground(x, z);
        if (y == null || on == null) { this.goal = null; this.rest = 0.5; } else { this.x = x; this.z = z; this.y = on; want = 1; }
      }
    }
    this.pace += (want - this.pace) * min(1, dt * 8);
    // Somebody may have dug away the ground, or put a block there.
    if (!want && (move === 'walk' || move === 'hop' || move === 'waddle' || move === 'sit')) { const y = this.game.world.top(this.x, this.z, this.y + 1.2); if (y >= 0) this.y = y; }
    this.stand(dt);
  }

  stand(dt) {
    const { move, speed = 1 } = this.def, t = this.time, { legs, wings } = this.model.userData;
    this.stride += dt * speed * 5.5 * this.pace;
    this.show += (this.y - this.show) * min(1, dt * 12 || 1);
    let up = 0, tip = 0, lean = 0;
    if (move === 'hop') { const s = abs(sin(this.stride * 0.55)); up = s * 0.3 * this.pace; tip = -cos(this.stride * 1.1) * 0.16 * this.pace; } else if (move === 'waddle') lean = sin(this.stride) * 0.16 * this.pace; else if (move === 'swim') up = sin(t * 2.2) * 0.025 - 0.04; else if (move === 'flutter') up = 1.1 + sin(t * 1.9) * 0.3 + sin(t * 5.3) * 0.06; else up = abs(sin(this.stride)) * 0.03 * this.pace;
    this.object.position.set(this.x, this.show + up, this.z);
    this.object.rotation.set(tip, this.turn, lean, 'YXZ');
    this.model.scale.y = this.size * (1 + sin(t * 2.4) * 0.012);
    legs.forEach((l, i) => { l.rotation.x = sin(this.stride + (i === 0 || i === 3 ? 0 : PI)) * 0.55 * this.pace; });
    wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.25 + sin(t * 17) * 0.85); });
  }
  free() { dispose(this.object); this.object.removeFromParent(); }
}
