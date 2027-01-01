// Ready-made levels and worlds. Each one fills a world with blocks, and puts in
// the bad guys, friends, weapons and coins, so there is something to play right
// away. Everything can be changed afterwards.

import { World } from './world.js?v=15';
import { ID, SOLID, TALL, BLOCKS } from './blocks.js?v=15';
import { stamp, tools, sizeOf } from './builds.js?v=15';
import { dice } from './build.js?v=15';
import { uid } from './db.js?v=15';
import { jobOf, blankWin, SIZES } from './rules.js?v=15';

const { floor, hypot, min, max, sin, cos, PI, abs, round } = Math;

/** Smooth hills made of random numbers: about -1 to 1. */
export function noise(seed) {
  const r = dice(seed), table = Array.from({ length: 512 }, () => r() * 2 - 1);
  const at = (x, z) => table[((x * 57 + z * 131) % 512 + 512) % 512] * 0.5 + table[((x * 193 + z * 71 + 87) % 512 + 512) % 512] * 0.5;
  const soft = (u) => u * u * (3 - 2 * u);
  const one = (x, z) => { const i = floor(x), k = floor(z), u = soft(x - i), v = soft(z - k); return (at(i, k) * (1 - u) + at(i + 1, k) * u) * (1 - v) + (at(i, k + 1) * (1 - u) + at(i + 1, k + 1) * u) * v; };
  return (x, z, layers = 3) => { let sum = 0, big = 1; for (let n = 0; n < layers; n++) { sum += one(x, z) * big; x = x * 2.03 + 17; z = z * 2.03 + 31; big *= 0.5; } return sum * 1.35; };
}

/** Somewhere to build a level: blocks, things, and who is there to put in. */
export class Land {
  constructor(w, h, d, cast, seed) {
    this.world = new World(w, h, d); this.w = w; this.h = h; this.d = d;
    this.rnd = dice(seed); this.things = []; this.win = blankWin(); this.sky = 'day'; this.base = 4;
    this.bad = cast.filter((c) => jobOf(c).role === 'bad'); this.pals = cast.filter((c) => jobOf(c).role === 'pal');
    this.nextBad = 0; this.nextPal = 0;
    this.t = tools((x, y, z, id) => this.set(x, y, z, id));
  }
  set(x, y, z, id) { if (this.world.inside(x, y, z)) this.world.blocks[x + (z + y * this.d) * this.w] = id; }
  floor(top = 'grass', under = 'dirt', deep = 'stone') { this.t.box(0, 0, 0, this.w - 1, this.base - 1, this.d - 1, deep); this.t.box(0, this.base - 2, 0, this.w - 1, this.base - 2, this.d - 1, under); this.t.box(0, this.base - 1, 0, this.w - 1, this.base - 1, this.d - 1, top); }
  top(x, z, from) { return this.world.top(x, z, from); }
  build(kind, x, z, turn = 0, y = null) { const [w, d] = sizeOf(kind, turn); y ??= max(0, round(this.top(x + w / 2, z + d / 2))); stamp(kind, x, y, z, turn, (a, b, c, id) => this.set(a, b, c, id), this.rnd); return y; }
  add(type, x, z, more = {}, from) { const y = more.y ?? max(0, this.top(x, z, from)); this.things.push({ id: uid() + this.things.length, type, turn: 0, ...more, x, y, z }); }
  /** Somewhere to stand in the open: not in a tree, on a roof or in the water. [x, z] near where it was asked, or anywhere in a box. */
  spot(x0, z0, x1, z1) {
    const ground = [ID.grass, ID.dirt, ID.sand, ID.snow, ID.moon, ID.dark, ID.gray, ID.cobble];
    for (let i = 0; i < 90; i++) { const x = floor(x0 + this.rnd() * (x1 - x0)), z = floor(z0 + this.rnd() * (z1 - z0)), y = this.top(x, z); if (y > 0 && y < this.h && ground.includes(this.world.at(x, y - 1, z)) && !this.world.at(x, y, z)) return [x, z]; }
    return [floor(x0), floor(z0)];
  }
  /** Puts something in the open, close to here. */
  near(type, x, z, more) { const [a, b] = this.spot(x - 3, z - 3, x + 4, z + 4); this.add(type, a + 0.5, b + 0.5, more); }
  /** Cuts down whatever stands here. */
  clear(x0, z0, x1, z1, y) { this.t.box(x0, y, z0, x1, this.h - 1, z1, 'air'); }
  coin(x, z, more, from) { this.add('goodie', x + 0.5, z + 0.5, { style: 'coin', ...more }, from); }
  /** One of the bad guys, each in turn. Nobody, if there are none. */
  foe(x, z, more = {}, from) { if (this.bad.length) this.add('char', x + 0.5, z + 0.5, { char: this.bad[this.nextBad++ % this.bad.length].id, ...more }, from); }
  /** The last bad guy in the cast is the boss. */
  boss(x, z, more = {}, from) { if (!this.bad.length) return; this.add('char', x + 0.5, z + 0.5, { char: this.bad.at(-1).id, boss: true, how: 'guard', ...more }, from); this.win.boss = true; }
  friend(x, z, more = {}, from) { if (this.pals.length) this.add('char', x + 0.5, z + 0.5, { char: this.pals[this.nextPal++ % this.pals.length].id, ...more }, from); }
  flag(x, z, from) { this.add('flag', x + 0.5, z + 0.5, {}, from); this.win.flag = true; }
  trees(kinds, many, keepOut = () => false) {
    for (let i = 0, tries = 0; i < many && tries < many * 12; tries++) {
      const kind = this.rnd.pick(kinds), [w, d] = sizeOf(kind, 0), x = floor(this.rnd() * (this.w - w)), z = floor(this.rnd() * (this.d - d)), cx = x + (w >> 1), cz = z + (d >> 1), y = this.top(cx, cz);
      if (y < 1 || keepOut(cx, cz) || this.things.some((o) => hypot(o.x - cx - 0.5, o.z - cz - 0.5) < 3.4) || ![ID.grass, ID.snow, ID.dirt].includes(this.world.at(cx, y - 1, cz))) continue;
      stamp(kind, x, y, z, 0, (a, b, c, id) => { if (id !== 0 && (this.world.at(a, b, c) === 0 || id === ID.log)) this.set(a, b, c, id); }, this.rnd);
      i++;
    }
  }
  plants(kinds, many) { for (let i = 0; i < many; i++) { const x = floor(this.rnd() * this.w), z = floor(this.rnd() * this.d), y = this.top(x, z); if (y > 0 && y < this.h && this.world.at(x, y, z) === 0 && [ID.grass, ID.snow].includes(this.world.at(x, y - 1, z))) this.set(x, y, z, ID[this.rnd.pick(kinds)]); } }
  done(more = {}) {
    const start = more.start || { x: this.w / 2, z: this.d - 5, turn: PI };
    start.y ??= max(1, this.top(start.x, start.z));
    return { w: this.w, h: this.h, d: this.d, blocks: this.world.pack(), sky: this.sky, smash: true, win: this.win, things: this.things, ...more, start };
  }
}

const FLOWERS = ['redflower', 'yellowflower', 'blueflower', 'tallgrass', 'tallgrass', 'tallgrass'];

// Every ready-made level: fill(land) puts everything in, and says where the hero starts.
export const LANDS = {
  battle: { icon: '⚔️', label: 'Boss battle', tip: 'Weapons, bad guys and a boss', fill(l) {
    const { w, d, t } = l, m = floor(w / 2);
    l.floor();
    // A path to the arena, with weapons on the way.
    t.box(m - 2, 3, 0, m + 1, 3, d - 1, 'cobble');
    const back = 3, front = floor(d * 0.44);
    t.box(m - 12, 3, back, m + 11, 3, front, 'sand'); t.walls(m - 13, 4, back - 1, m + 12, 7, front + 1, 'castle'); t.teeth(m - 13, 8, back - 1, m + 12, front + 1, 'castle');
    t.box(m - 2, 4, front + 1, m + 1, 7, front + 1, 'air'); t.box(m - 3, 4, front + 1, m - 3, 9, front + 1, 'cobble'); t.box(m + 2, 4, front + 1, m + 2, 9, front + 1, 'cobble'); t.box(m - 3, 9, front + 1, m + 2, 9, front + 1, 'red');
    for (const x of [m - 12, m + 11]) for (const z of [back, front]) { t.box(x, 4, z, x, 5, z, 'cobble'); t.put(x, 6, z, 'torch'); }
    for (const [x, z] of [[m - 7, back + 5], [m + 6, back + 5], [m - 7, front - 5], [m + 6, front - 5]]) t.box(x, 4, z, x + 1, 5, z + 1, 'castle');
    l.boss(m, back + 5);
    l.foe(m - 8, back + 9, { how: 'guard' }); l.foe(m + 8, back + 9, { how: 'guard' });
    l.add('weapon', m - 3.5, d - 10.5, { style: 'sword' }); l.add('weapon', m + 3.5, d - 10.5, { style: 'bow' });
    l.add('weapon', m - 5.5, front + 5.5, { style: 'hammer' }); l.add('weapon', m + 5.5, front + 5.5, { style: 'cannon' });
    l.add('goodie', m - 9.5, front + 4.5, { style: 'heart' }); l.add('goodie', m + 9.5, front + 4.5, { style: 'heart' }); l.add('goodie', m + 0.5, back + 1.5, { style: 'star' });
    for (let i = 0; i < 4; i++) l.foe(m + (i % 2 ? 7 : -8), front + 6 + i * 3);
    for (let i = 0; i < 6; i++) l.coin(m + (i % 2), front + 3 + i * 2);
    l.friend(m + 3, d - 6);
    const clear = (x, z) => (x > m - 16 && x < m + 15 && z < front + 4) || abs(x - m) < 5;
    l.trees(['tree', 'tree', 'pinetree'], round(w / 6), clear); l.plants(FLOWERS, w * 2);
    return { start: { x: m, z: d - 4, turn: PI } };
  } },
  castle: { icon: '🏰', label: 'Castle', tip: 'The boss is on the throne', fill(l) {
    const { w, d, t } = l, x = floor(w / 2) - 11, z = 3;
    l.floor();
    t.box(x - 3, 2, z - 3, x + 25, 3, z + 25, 'water'); t.box(x - 0, 2, z, x + 22, 3, z + 22, 'dirt'); t.box(x, 3, z, x + 22, 3, z + 22, 'grass');
    l.build('castle', x, z, 0, 4);
    t.box(x + 9, 3, z + 21, x + 13, 3, z + 27, 'planks');
    l.boss(x + 11, z + 7, {}, 6);
    l.foe(x + 7, z + 15, { how: 'guard' }, 6); l.foe(x + 15, z + 15, { how: 'guard' }, 6); l.foe(x + 8, z + 29); l.foe(x + 14, z + 31);
    l.add('weapon', x + 19.5, z + 5.5, { style: 'laser' }, 6); l.add('weapon', x + 11.5, z + 34.5, { style: 'spear' }); l.add('weapon', x + 3.5, z + 30.5, { style: 'shield' });
    for (let i = 0; i < 5; i++) l.coin(x + 11, z + 23 + i * 2); for (let i = 0; i < 6; i++) l.coin(x + 5 + i * 2, z + 18, {}, 6);
    l.add('goodie', x + 5.5, z + 13.5, { style: 'heart' }, 6); l.add('goodie', x + 17.5, z + 18.5, { style: 'heart' }, 6);
    l.friend(x + 20, z + 32);
    l.trees(['tree', 'pinktree'], round(w / 7), (a, b) => (a > x - 5 && a < x + 28 && b < z + 28) || abs(a - x - 11) < 5); l.plants(FLOWERS, w * 2);
    return { start: { x: x + 11.5, z: d - 3.5, turn: PI } };
  } },
  jumps: { icon: '🦘', label: 'Jumping', tip: 'Hop across the sky to the flag', fill(l) {
    const { w, d, t, rnd } = l, m = floor(w / 2), pick = ['red', 'orange', 'yellow', 'lime', 'sky', 'purple', 'pink'];
    l.sky = 'day';
    t.disc(m, 6, d - 6, 4.4, 'dirt'); t.disc(m, 7, d - 6, 4.4, 'grass');
    let x = m, z = d - 13, y = 7, n = 0;
    while (z > 11) {
      const kind = n % 7, wide = 2 + floor(rnd() * 2);
      if (kind === 3) { l.add('mover', x + 0.5, z + 0.5, { w: 3, d: 3, y: y + 1, by: [n % 2 ? 7 : -7, 0, 0], secs: 4 }); x += n % 2 ? 7 : -7; } else if (kind === 5) { t.box(x - 1, y, z - 1, x + 1, y, z + 1, 'bounce'); y += 4; } else {
        t.box(x - 1, y, z - 1, x + wide - 1, y, z + 1, kind === 6 ? 'cloud' : pick[n % 7]);
        if (kind !== 1) l.coin(x, z);
        if (kind === 2) l.foe(x + 1, z, { how: 'guard' });
      }
      z -= kind === 5 ? 4 : 5; x = max(4, min(w - 8, x + round((rnd() - 0.5) * 6))); if (kind !== 5 && rnd() < 0.6 && y < l.h - 9) y++;
      n++;
    }
    const end = max(4, z - 3);                              // close enough for a last jump
    t.disc(x, y - 1, end + 1, 4, 'dirt'); t.disc(x, y, end + 1, 4, 'grass');
    l.flag(x, end);
    return { start: { x: m + 0.5, z: d - 5.5, turn: PI } };
  } },
  forest: { icon: '🌲', label: 'Forest', tip: 'Hills, a lake and a cave', fill(l) {
    const { w, d } = l, n = noise(floor(l.rnd() * 9999)), m = floor(w / 2);
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      const calm = min(1, hypot(x - m, z - d + 6) / 12) * max(0, min(1, (hypot(x - 11, z - 14) - 11) / 6)), hill = 6 + round((n(x / 17, z / 17) * 4.2) * calm), top = max(2, hill);
      for (let y = 0; y < top; y++) l.set(x, y, z, y < top - 3 ? ID.stone : y < top - 1 ? ID.dirt : top <= 5 ? ID.sand : ID.grass);
      for (let y = top; y < 5; y++) l.set(x, y, z, ID.water);
    }
    const cave = l.build('cave', 4, 4, 0); l.build('house', w - 14, floor(d * 0.45), 1);
    l.trees(['tree', 'tree', 'pinetree', 'pinetree', 'pinktree'], round(w * d / 85), (x, z) => (x < 21 && z < 24) || (x > w - 17 && abs(z - d * 0.45 - 4) < 9) || hypot(x - m, z - d + 6) < 6);
    l.plants([...FLOWERS, 'mushroom'], w * 4);
    for (let i = 0; i < 6; i++) l.foe(...l.spot(6, 8, w - 6, d - 16), i % 2 ? { how: 'wander' } : {});
    for (let i = 0; i < 14; i++) l.coin(...l.spot(4, 4, w - 4, d - 4));
    l.things.push({ id: uid(), type: 'goodie', style: 'gem', x: 11.5, y: cave, z: 9.5, turn: 0 });
    l.near('weapon', m + 5, d - 10, { style: 'axe' }); l.near('weapon', w - 9, floor(d * 0.45) + 13, { style: 'bow' }); l.near('goodie', m - 6, d - 14, { style: 'heart' });
    l.friend(...l.spot(m - 6, d - 10, m - 2, d - 6)); l.friend(...l.spot(m + 5, d - 21, m + 11, d - 15));
    l.win.all = true;
    return { start: { x: m, z: d - 5, turn: PI } };
  } },
  snow: { icon: '⛄', label: 'Snow', tip: 'Slippery ice and igloos', fill(l) {
    const { w, d, t } = l, n = noise(floor(l.rnd() * 9999)), m = floor(w / 2);
    l.sky = 'snow';
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      const calm = min(1, hypot(x - m, z - d + 6) / 10), top = max(4, 5 + round(n(x / 15, z / 15) * 3.6 * calm)), lake = hypot((x - m) / 1.5, z - d * 0.45) < w * 0.13;
      for (let y = 0; y < (lake ? 5 : top); y++) l.set(x, y, z, y < top - 3 ? ID.stone : y === (lake ? 5 : top) - 1 ? (lake ? ID.ice : ID.snow) : ID.dirt);
    }
    const one = l.build('igloo', 6, floor(d * 0.6), 0), two = l.build('igloo', w - 16, floor(d * 0.5), 1);
    l.trees(['pinetree'], round(w * d / 130), (x, z) => hypot((x - m) / 1.5, z - d * 0.45) < w * 0.15 || hypot(x - m, z - d + 6) < 6 || hypot(x - m, z - 6) < 7 || (x < 17 && abs(z - d * 0.6 - 5) < 8) || (x > w - 18 && abs(z - d * 0.5 - 5) < 8));
    for (let i = 0; i < 5; i++) l.foe(m - 8 + i * 4, floor(d * 0.45) - 5 + (i % 2) * 4); l.boss(m, 6);
    for (let i = 0; i < 8; i++) l.coin(m - 8 + i * 2, floor(d * 0.45));
    for (const x of [m - 9, m + 9]) l.add('thing', x + 0.5, d * 0.62, { style: 'snowman' });
    l.near('weapon', m - 4, d - 12, { style: 'hammer' }); l.near('weapon', m + 3, d - 12, { style: 'wand' }); l.add('goodie', 10.5, floor(d * 0.6) + 4.5, { style: 'heart', y: one }); l.add('goodie', w - 11.5, floor(d * 0.5) + 4.5, { style: 'boots', y: two });
    l.friend(m + 4, d - 7);
    t.put(m, 4, 2, 'snow');
    return { start: { x: m, z: d - 5, turn: PI } };
  } },
  volcano: { icon: '🌋', label: 'Volcano', tip: 'Climb up. Don’t touch the lava!', fill(l) {
    const { w, d, t } = l, m = floor(w / 2);
    l.sky = 'volcano'; l.floor('dark', 'dark', 'dark');
    const n = noise(floor(l.rnd() * 9999));
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { const q = n(x / 9, z / 9); if (q > 0.42 && hypot(x - m, z - d + 5) > 7) { l.set(x, 3, z, ID.lava); l.set(x, 2, z, ID.lava); } else if (q < -0.5) l.set(x, 4, z, ID.dark); }
    l.build('volcano', m - 10, 3, 0, 4);
    t.box(m - 1, 3, d - 12, m + 1, 4, 24, 'cobble'); t.box(m - 1, 3, 22, m + 1, 3, d - 5, 'cobble'); t.box(m - 13, 3, 25, m + 13, 3, 27, 'cobble');
    for (let i = 0; i < 5; i++) l.foe(m - 8 + i * 4, 28 + (i % 2) * 4, i === 2 ? { how: 'guard' } : {});
    l.boss(m, 26);
    l.add('weapon', m - 4.5, d - 8.5, { style: 'trident' }); l.add('weapon', m + 4.5, d - 8.5, { style: 'blaster' }); l.add('goodie', m + 12.5, 26.5, { style: 'heart' }); l.add('goodie', m - 11.5, 26.5, { style: 'wings' });
    for (let i = 0; i < 8; i++) l.coin(m, 24 + i * 2);
    l.add('flag', m - 7.5, 13.5, {}); l.win.flag = true;
    l.friend(m + 3, d - 5);
    return { start: { x: m + 0.5, z: d - 4.5, turn: PI } };
  } },
  space: { icon: '🪐', label: 'Moon', tip: 'Craters and a rocket ship', fill(l) {
    const { w, d } = l, m = floor(w / 2), n = noise(floor(l.rnd() * 9999)), holes = Array.from({ length: round(w / 6) }, () => [l.rnd() * w, l.rnd() * (d - 14), 3 + l.rnd() * 4]);
    l.sky = 'space';
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      let top = 6 + n(x / 14, z / 14) * 1.4;
      for (const [a, b, r] of holes) { const q = hypot(x - a, z - b) / r; if (q < 1.35) top += q < 1 ? -(1 - q * q) * 3 : (1.35 - q) * 3.4; }
      for (let y = 0; y < max(1, round(top)); y++) l.set(x, y, z, ID.moon);
    }
    for (let i = 0; i < 6; i++) l.foe(...l.spot(5, 5, w - 5, d - 17));
    l.boss(m, 7);
    for (let i = 0; i < 5; i++) l.add('goodie', floor(holes[i % holes.length][0]) + 0.5, floor(holes[i % holes.length][1]) + 0.5, { style: 'gem' });
    l.add('thing', m + 6.5, d - 7.5, { style: 'rocket' }); l.add('weapon', m - 4.5, d - 9.5, { style: 'blaster' }); l.add('weapon', m + 2.5, d - 12.5, { style: 'laser' }); l.add('goodie', m - 8.5, d - 14.5, { style: 'heart' }); l.add('goodie', m, d - 18.5, { style: 'boots' });
    l.friend(m - 3, d - 5);
    return { start: { x: m, z: d - 4, turn: PI } };
  } },
  town: { icon: '🏘️', label: 'Town', tip: 'Houses and cars to drive', fill(l) {
    const { w, d, t } = l, m = floor(w / 2);
    l.floor();
    for (const z of [floor(d * 0.3), floor(d * 0.72)]) t.box(0, 3, z - 2, w - 1, 3, z + 2, 'gray');
    t.box(m - 2, 3, 0, m + 2, 3, d - 1, 'gray');
    for (let z = 1; z < d; z += 4) t.box(m, 3, z, m, 3, min(d - 1, z + 1), 'white');
    for (let x = 2; x < m - 11; x += 12) { l.build('house', x, floor(d * 0.72) - 13, 0, 4); l.build('house', w - x - 9, floor(d * 0.72) - 13, 0, 4); }
    l.build('tower', m + 5, 1, 0, 4); l.build('pool', 3, floor(d * 0.72) + 5, 1, 4);
    l.add('thing', m + 1.5, d - 9.5, { style: 'car', turn: PI }); l.add('thing', m - 8.5, floor(d * 0.3) + 0.5, { style: 'car', color: '#2a62d8', turn: PI / 2 });
    for (const x of [m - 4, m + 4]) for (const z of [floor(d * 0.3) + 4, floor(d * 0.72) - 4, floor(d * 0.72) + 4]) l.add('thing', x + 0.5, z + 0.5, { style: 'lamp' });
    l.add('weapon', m + 8.5, 4.5, { style: 'bow' }, 8); l.add('weapon', m - 5.5, d - 10.5, { style: 'hammer' }); l.add('goodie', m + 5.5, d - 14.5, { style: 'shoes' });
    l.trees(['tree', 'pinktree'], round(w / 7), (x, z) => abs(z - d * 0.3) < 6 || abs(z - d * 0.72) < 6 || abs(x - m) < 6 || (z > d * 0.72 - 15 && z < d * 0.72 + 14) || (x > m + 2 && x < m + 15 && z < 11));
    for (let i = 0; i < 6; i++) l.foe(...l.spot(4, 4, w - 4, d * 0.62), i % 2 ? { how: 'wander' } : {});
    l.friend(...l.spot(3, d - 9, m - 4, d - 3)); l.friend(...l.spot(m + 4, d - 11, w - 4, d - 4)); l.friend(...l.spot(4, d * 0.4, m - 4, d * 0.55));
    for (let i = 0; i < 12; i++) l.coin(floor(l.rnd() * (w - 2)) + 1, floor(d * (i % 2 ? 0.3 : 0.72)));
    l.win.all = true;
    return { start: { x: m - 0.5, z: d - 4.5, turn: PI } };
  } },
  field: { icon: '🌱', label: 'Empty field', tip: 'Build it all yourself', fill(l) { l.floor(); return { start: { x: l.w / 2, z: l.d - 6, turn: PI } }; } },
  sky: { icon: '☁️', label: 'Empty sky', tip: 'Just one little island', fill(l) { const m = l.w / 2; l.t.disc(m, 6, l.d - 7, 4, 'dirt'); l.t.disc(m, 7, l.d - 7, 4, 'grass'); return { start: { x: m, z: l.d - 6, turn: PI } }; } },
};

/** Makes a new level. size: from SIZES. */
export function makeLevel(kind, { size = 'medium', cast = [], movieId, order = 0, seed = floor(Math.random() * 1e9) }) {
  const [, , wide, high] = SIZES[size], l = new Land(wide, high, wide, cast, seed);
  const more = LANDS[kind].fill(l);
  return { id: uid(), movieId, order, name: '', land: kind, created: Date.now(), ...l.done(more) };
}

// ---------- open worlds ----------

/** A big island: beaches, woods, desert, snowy mountains, caves with treasure, and places to find. */
export function makeIsland({ cast = [], movieId, seed = floor(Math.random() * 1e9) }) {
  const S = 160, H = 48, SEA = 12, l = new Land(S, H, S, cast, seed), { rnd } = l, W = l.world, B = W.blocks;
  const hills = noise(seed % 9973), bumps = noise(seed % 7919 + 3), warm = noise(seed % 6007 + 11), caves = noise(seed % 5003 + 5), deep = noise(seed % 4001 + 9);
  const heights = new Int16Array(S * S), kinds = new Uint8Array(S * S);      // 0 grass, 1 desert, 2 snow, 3 beach, 4 sea
  const peak = [S * (0.3 + rnd() * 0.4), S * (0.2 + rnd() * 0.25)];
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const out = hypot(x - S / 2, z - S / 2) / (S / 2) + bumps(x / 22, z / 22, 2) * 0.1, land = min(1, max(0, (0.93 - out) * 3.4));
    const mount = max(0, 1 - hypot(x - peak[0], z - peak[1]) / 34);
    let y = SEA - 7 + land * (8.6 + hills(x / 34, z / 34) * 4.6 + bumps(x / 11, z / 11, 2) * 1.1) + mount * mount * 24 * land * (0.85 + hills(x / 9, z / 9, 2) * 0.22);
    y = max(2, min(H - 9, round(y)));
    const heat = warm(x / 46, z / 46, 2), kind = y < SEA ? 4 : y <= SEA + 1 && land < 0.8 ? 3 : y > SEA + 13 ? 2 : heat > 0.34 ? 1 : heat < -0.52 ? 2 : 0;
    heights[x + z * S] = y; kinds[x + z * S] = kind;
    for (let j = 0, i = x + z * S; j < y; j++, i += S * S) B[i] = j === 0 ? ID.metal : j < y - 3 ? ID.stone : kind === 1 || kind >= 3 ? ID.sand : j === y - 1 ? (kind === 2 ? ID.snow : ID.grass) : ID.dirt;
    for (let j = y; j < SEA; j++) B[x + (z + j * S) * S] = ID.water;
  }
  // Caves: long winding holes under the ground, some with a way in, and treasure in the walls.
  for (let z = 3; z < S - 3; z++) for (let x = 3; x < S - 3; x++) {
    const top = heights[x + z * S];
    if (top <= SEA + 1) continue;
    const a = abs(caves(x / 15, z / 15, 2)), mid = 7 + deep(x / 24, z / 24, 2) * 5 + (top > SEA + 6 ? 4 : 0);
    if (a < 0.085) { const tall = 2.4 * (1 - a / 0.085) + 1.2; for (let y = max(2, round(mid - tall)); y <= mid + tall && y < top + 1; y++) B[x + (z + y * S) * S] = 0; }
  }
  for (let i = 0; i < 620; i++) { const x = 4 + floor(rnd() * (S - 8)), z = 4 + floor(rnd() * (S - 8)), y = 2 + floor(rnd() * 18), id = y < 8 ? rnd.pick([ID.diamondore, ID.rubyore, ID.goldore]) : rnd.pick([ID.goldore, ID.goldore, ID.rubyore]); for (let n = 0; n < 4; n++) { const a = x + floor(rnd() * 2), b = y + floor(rnd() * 2), c = z + floor(rnd() * 2); if (W.at(a, b, c) === ID.stone) l.set(a, b, c, id); } }
  const kindAt = (x, z) => kinds[floor(x) + floor(z) * S], flatness = (x, z, w, d) => { let lo = 99, hi = 0; for (let a = 0; a <= w; a += 2) for (let b = 0; b <= d; b += 2) { const y = heights[floor(x + a) + floor(z + b) * S] ?? 0; lo = min(lo, y); hi = max(hi, y); } return [lo, hi]; };
  // Places to find. The ground is made level for them.
  const taken = [[S / 2, S / 2, 7]];
  const spot = (w, d, want, room = 6) => {
    let best = null, how = 99;
    for (let i = 0; i < 260; i++) {
      const x = floor(12 + rnd() * (S - 24 - w)), z = floor(12 + rnd() * (S - 24 - d)), [lo, hi] = flatness(x, z, w, d);
      if (lo <= SEA || (want != null && kindAt(x + w / 2, z + d / 2) !== want) || taken.some(([a, b, r]) => hypot(a - x - w / 2, b - z - d / 2) < r + max(w, d) / 2 + room)) continue;
      if (hi - lo < how) { how = hi - lo; best = [x, z, round((lo + hi) / 2)]; }
      if (how < 2) break;
    }
    if (!best) return null;
    const [x, z, y] = best;
    taken.push([x + w / 2, z + d / 2, max(w, d) / 2]);
    const ground = [ID.grass, ID.sand, ID.snow, ID.sand, ID.sand][kindAt(x + w / 2, z + d / 2)];
    for (let c = z - 1; c <= z + d; c++) for (let a = x - 1; a <= x + w; a++) { for (let j = y; j < min(H, y + 16); j++) l.set(a, j, c, 0); for (let j = max(1, y - 8); j < y; j++) if (!SOLID[W.at(a, j, c)]) l.set(a, j, c, ID.dirt); l.set(a, y - 1, c, ground); heights[a + c * S] = y; }
    return best;
  };
  const castle = spot(23, 23, null, 4);
  if (castle) { const [x, z, y] = castle; l.build('castle', x, z, 0, y); l.boss(x + 11, z + 7, {}, y + 2); l.foe(x + 7, z + 15, { how: 'guard' }, y + 2); l.foe(x + 15, z + 15, { how: 'guard' }, y + 2); l.add('weapon', x + 19.5, z + 5.5, { style: 'laser' }, y + 2); for (let i = 0; i < 6; i++) l.coin(x + 5 + i * 2, z + 18, {}, y + 2); l.win.boss = l.bad.length > 0; }
  for (const [kind, want, w, d] of [['pyramid', 1, 15, 15], ['igloo', 2, 9, 10], ['fort', null, 11, 11], ['maze', null, 17, 17], ['tower', null, 7, 7], ['house', 0, 9, 9], ['house', 0, 9, 9], ['house', 0, 9, 9]]) {
    const s = spot(w, d, want) || (kind === 'pyramid' || kind === 'igloo' ? null : spot(w, d, null));
    if (!s) continue;
    const [x, z, y] = s; l.build(kind, x, z, 0, y);
    if (kind === 'fort') { l.foe(x + 5, z + 5, { how: 'guard' }, y + 1); l.foe(x + 7, z + 7, { how: 'guard' }, y + 1); l.add('weapon', x + 8.5, z + 3.5, { style: 'hammer' }, y + 1); }
    if (kind === 'pyramid') { l.add('goodie', x + 7.5, z + 6.5, { style: 'gem' }, y + 1); l.add('goodie', x + 6.5, z + 6.5, { style: 'gem' }, y + 1); }
    if (kind === 'maze') l.add('goodie', x + 9.5, z + 9.5, { style: 'wings' }, y + 1);
    if (kind === 'tower') l.add('weapon', x + 2.5, z + 3.5, { style: 'bow' }, y + 8);
    if (kind === 'igloo') l.add('goodie', x + 4.5, z + 4.5, { style: 'boots' }, y + 1);
    if (kind === 'house') { l.friend(x + 4, z + 11); l.add('goodie', x + 5.5, z + 4.5, { style: 'heart' }, y + 1); }
  }
  const near = (x, z) => taken.some(([a, b, r]) => hypot(a - x, b - z) < r + 4);
  // Trees and plants. Woods are thicker in some places.
  for (let i = 0; i < 950; i++) {
    const x = floor(8 + rnd() * (S - 16)), z = floor(8 + rnd() * (S - 16)), kind = kindAt(x, z), y = l.top(x, z);
    if (kind >= 3 || near(x, z) || y <= SEA || rnd() > (kind === 1 ? 0.14 : 0.32 + warm(x / 12, z / 12, 2) * 0.5)) continue;
    const under = W.at(x, y - 1, z);
    if (kind === 1) { if (under === ID.sand) for (let n = 0; n < 2 + floor(rnd() * 2); n++) l.set(x, y + n, z, ID.cactus); continue; }
    if (under !== ID.grass && under !== ID.snow) continue;
    const style = kind === 2 ? 'pinetree' : warm(x / 30 + 50, z / 30, 1) > 0.5 ? 'pinktree' : rnd() < 0.75 ? 'tree' : 'pinetree', [w, d] = sizeOf(style, 0);
    stamp(style, x - (w >> 1), y, z - (d >> 1), 0, (a, b, c, id) => { if (id !== 0 && (W.at(a, b, c) === 0 || BLOCKS[W.at(a, b, c)].shape === 'plant' || id === ID.log)) l.set(a, b, c, id); }, rnd);
  }
  l.plants([...FLOWERS, 'mushroom'], 2600);
  // Bad guys, friends, coins, weapons and things to drive.
  const land = (keep = 14) => { for (let i = 0; i < 80; i++) { const x = floor(10 + rnd() * (S - 20)), z = floor(10 + rnd() * (S - 20)); if (kindAt(x, z) < 4 && !near(x, z) && hypot(x - S / 2, z - S / 2) > keep && TALL[W.at(x, l.top(x, z) - 1, z)] === 1 && W.at(x, l.top(x, z) - 1, z) !== ID.leaves && W.at(x, l.top(x, z) - 1, z) !== ID.cactus) return [x, z]; } return null; };
  for (let i = 0; i < 26; i++) { const s = land(20); if (s) l.foe(...s, i % 3 === 0 ? { how: 'wander' } : {}); }
  for (let i = 0; i < 10; i++) { const s = land(8); if (s) l.friend(...s); }
  for (let i = 0; i < 40; i++) { const s = land(6); if (s) l.coin(...s, i % 8 ? {} : { style: 'gem' }); }
  for (const style of ['sword', 'axe', 'bow', 'cannon', 'wand', 'spear', 'blaster', 'bomb']) { const s = land(style === 'sword' ? 5 : 16); if (s) l.add('weapon', s[0] + 0.5, s[1] + 0.5, { style }); }
  for (const style of ['heart', 'heart', 'heart', 'heart', 'shoes', 'star', 'boots', 'wings']) { const s = land(10); if (s) l.add('goodie', s[0] + 0.5, s[1] + 0.5, { style }); }
  for (const [style, turn] of [['car', 0], ['plane', 1], ['rocket', 0]]) { const s = land(9); if (s) { l.t.box(s[0] - 2, l.top(...s), s[1] - 2, s[0] + 2, l.top(...s) + 3, s[1] + 2, 'air'); l.add('thing', s[0] + 0.5, s[1] + 0.5, { style, turn }); } }
  for (let i = 0; i < 2; i++) for (let a = rnd() * 6.28, r = S / 2 - 6; r > 20; r -= 1) { const x = floor(S / 2 + cos(a) * r), z = floor(S / 2 + sin(a) * r); if (kindAt(x, z) === 4 && kindAt(S / 2 + cos(a) * (r - 6), S / 2 + sin(a) * (r - 6)) !== 4) { l.things.push({ id: uid() + i, type: 'thing', style: 'boat', x: x + 0.5, y: SEA - 0.2, z: z + 0.5, turn: a }); break; } }
  // Start in the middle, on the ground.
  const cx = floor(S / 2), cz = floor(S / 2);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const y = heights[cx + cz * S]; for (let j = max(y, SEA); j < H; j++) l.set(cx + a, j, cz + b, 0); if (y <= SEA) for (let j = y; j < SEA; j++) l.set(cx + a, j, cz + b, ID.sand); }
  return { id: uid(), movieId, order: 0, name: '', land: 'island', sea: SEA, created: Date.now(), ...l.done({ start: { x: cx + 0.5, z: cz + 0.5, turn: PI } }) };
}

/** A big flat world with nothing in it. */
export function makeFlat({ movieId }) {
  const l = new Land(160, 48, 160, [], 1);
  l.base = 12;
  l.t.box(0, 0, 0, 159, 0, 159, 'metal'); l.t.box(0, 1, 0, 159, 8, 159, 'stone'); l.t.box(0, 9, 0, 159, 10, 159, 'dirt'); l.t.box(0, 11, 0, 159, 11, 159, 'grass');
  return { id: uid(), movieId, order: 0, name: '', land: 'flat', created: Date.now(), ...l.done({ start: { x: 80, z: 80, turn: PI } }) };
}
