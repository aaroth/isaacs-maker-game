// What friends do who build and fix stuff. First they put back what was blown up
// or smashed. When nothing is broken they look for a flat spot, and build
// something there, block by block. One Crew looks after the work of a whole game.

import { BLOCKS, ID, SOLID } from './blocks.js?v=15';
import { BUILDS, sizeOf, stamp } from './builds.js?v=15';
import { makeNoise } from './sound.js?v=15';

const { sin, cos, atan2, hypot, min, max, floor, abs, random, PI } = Math;

const GROUND = new Set([ID.grass, ID.dirt, ID.sand, ID.snow, ID.ice, ID.stone, ID.moon, ID.dark]);      // where they may build
const LEAVES = new Set([ID.leaves, ID.pinkleaves, ID.pineleaves]), TREES = new Set([ID.log, ...LEAVES]);
/** What friends can build. Only things that are all right anywhere: no bridges without a river. */
export const MAKES = {
  house: 'a house', hut: 'a hut', tower: 'a tower', fort: 'a fort', castle: 'a castle', igloo: 'an igloo', pyramid: 'a pyramid', ship: 'a pirate ship', wall: 'a wall',
  maze: 'a maze', pool: 'a pool', jumps: 'some jumps', volcano: 'a volcano', tnttower: 'a TNT tower', tree: 'a tree', pinetree: 'a pine tree', pinktree: 'a blossom tree',
};
const turned = (a) => atan2(sin(a), cos(a));
/** Nothing is there that you would miss: air, water, or a flower. */
const empty = (id) => id === 0 || BLOCKS[id].liquid || (BLOCKS[id].shape === 'plant' && BLOCKS[id].group === 'nature');

export class Crew {
  /** save: what snapshot() gave, for an open world. */
  constructor(game, save = null) {
    this.game = game;
    this.broken = new Map();                              // what to put back: number of the place -> { x, y, z, id, wait, hand }
    this.mine = new Set(save?.mine || []);                // where the hero put blocks: those are nobody else's business
    this.mended = new Set();                              // what the hero smashed, and a friend put back
    this.sites = [];                                      // what is being built: { kind, by, many, x, z, w, d, todo: [{ x, y, z, id, was }] }
    this.done = save?.done || [];                         // where the finished buildings are: [x, z, w, d]
    this.built = save?.built || 0; this.calm = 0; this.count = 0; this.still = 0; this.spot = { x: 0, z: 0 };
    for (const [x, y, z, id, hand] of save?.broken || []) this.broken.set(this.key(x, y, z), { x, y, z, id, hand, wait: 0, tries: 0 });
    for (const { todo, ...more } of save?.sites || []) { const site = { many: 4, ...more, todo: [] }; site.todo = todo.map(([x, y, z, id, was, step = 2]) => ({ x, y, z, id, was, step, tries: 0, site })); this.sites.push(site); }
    this.workers = game.mobs.filter((m) => m.builds);
    for (const m of this.workers) { m.breather = 5; m.made = 0; m.wishes = (m.job.make || []).filter((k) => MAKES[k]); }
    this.most = game.open ? 12 : 2 + this.workers.length;
  }
  key(x, y, z) { const w = this.game.world; return x + (z + y * w.d) * w.w; }

  update(dt) {
    if (!this.workers.length) return;
    for (const m of this.workers) m.breather -= dt;
    const h = this.game.hero;
    if (hypot(h.x - this.spot.x, h.z - this.spot.z) > 4) { this.spot = { x: h.x, z: h.z }; this.still = 0; } else this.still += dt;
  }

  // ---------- what there is to mend ----------

  /** A block broke. hand: the hero smashed it, so it may be on purpose. */
  broke(x, y, z, id, hand = false) {
    const b = BLOCKS[id], n = this.key(x, y, z), g = this.game;
    if (!this.workers.length || !b.group || !b.hits || b.tnt || b.surprise || this.broken.size > 2500) return;
    this.calm = g.time + 2.5;
    if (hand) {
      // Digging and chopping trees is fine, and so is taking away your own blocks. Smashing the same wall twice means: leave it.
      if (this.mine.delete(n) || this.mended.has(n) || (b.group === 'nature' && !this.timber(x, y, z, id))) return;
    }
    this.broken.set(n, { x, y, z, id, hand, wait: g.time + 3, tries: 0 });
  }
  /** A tree trunk that is part of a building. */
  timber(x, y, z, id) { const w = this.game.world; if (id !== ID.log) return false; while (w.at(x, ++y, z) === ID.log); return !LEAVES.has(w.at(x, y, z)); }
  /** The hero put a block somewhere. */
  put(x, y, z) { if (this.workers.length) { const n = this.key(x, y, z); this.mine.add(n); this.broken.delete(n); } }

  ready(o) {
    const { time, hero: h } = this.game;
    return o.wait <= time && !(abs(o.x + 0.5 - h.x) < 1.6 && abs(o.z + 0.5 - h.z) < 1.6 && o.y > h.y - 4 && o.y < h.y + 5);          // never wall the hero in
  }

  // ---------- who does what ----------

  /** The next thing to do for a friend, or null. */
  find(m) {
    const g = this.game, pet = m.job.how === 'pet', mid = pet ? g.hero : m.home, wide = pet ? 15 : 24;
    let best = null, least = Infinity, later = false;
    for (const o of this.broken.values()) {
      if (hypot(o.x - mid.x, o.z - mid.z) > wide) continue;
      if (g.time < this.calm || !this.ready(o)) { later = true; continue; }
      if (this.workers.some((q) => q !== m && q.task === o)) continue;
      const score = o.y * 4 + hypot(o.x - m.x, o.z - m.z);
      if (score < least) { least = score; best = o; }
    }
    if (best) return best;
    if (this.count && !later && !this.workers.some((q) => q !== m && q.task && !q.task.site)) { this.count = 0; m.cheer(); makeNoise('heal'); g.say(`${m.name} fixed it!`); }
    // A pet doesn't stay behind when the hero goes far away. It finishes the building when they are back.
    // Friends work on their own building, or help with one they would like too.
    const near = this.sites.filter((q) => hypot(q.x + q.w / 2 - mid.x, q.z + q.d / 2 - mid.z) < 33);
    let s = near.find((q) => q.by === m.placed.id) || near.find((q) => !m.wishes.length || m.wishes.includes(q.kind));
    if (!s && m.breather <= 0 && this.built + this.sites.length < this.most * (g.open && m.wishes.length ? 4 : 1) && m.far < 34 && (!pet || this.still > 4)) s = this.plan(m, mid);
    s ||= near[0];
    if (!s) return null;
    return s.todo[min(s.todo.length - 1, max(0, this.workers.indexOf(m)) * 3 * s.many)];
  }
  /** Is this still to be done? */
  open(o) { return o.site ? this.sites.includes(o.site) && o.site.todo.includes(o) : this.broken.get(this.key(o.x, o.y, o.z)) === o; }

  /** Where to stand for it: next to a building going round it, or near what is broken. */
  stand(m, o) {
    const s = o.site;
    if (!s) return { x: o.x + 0.5, z: o.z + 0.5, near: hypot(o.x + 0.5 - m.x, o.z + 0.5 - m.z) < 2.6 + m.walker.r };
    const cx = s.x + s.w / 2, cz = s.z + s.d / 2, out = min(1.5, m.walker.r + 0.7), here = atan2(m.x - cx, m.z - cz), turn = turned(atan2(o.x + 0.5 - cx, o.z + 0.5 - cz) - here), a = here + max(-0.35, min(0.35, turn));
    const far = min((s.w / 2 + out) / max(0.001, abs(sin(a))), (s.d / 2 + out) / max(0.001, abs(cos(a)))), x = cx + sin(a) * far, z = cz + cos(a) * far;
    return { x, z, near: abs(turn) < 0.6 && hypot(x - m.x, z - m.z) < 2.2 };
  }

  /** Puts a few blocks, more for a big building. Returns how many. */
  work(m, o) {
    const s = o.site, list = s ? s.todo.slice(s.todo.indexOf(o)).slice(0, o.step === 2 ? s.many : s.many * 3) : [o, ...[...this.broken.values()].filter((q) => q !== o && hypot(q.x - o.x, q.y - o.y, q.z - o.z) < 1.9 && q.y <= o.y && this.ready(q)).slice(0, 2)];
    let n = 0;
    for (const q of list) if (this.lay(m, q, n < 4)) n++;
    if (n && !s) this.count += n;
    if (s && !s.todo.length) this.finish(m, s);
    return n;
  }
  drop(o) { if (o.site) o.site.todo.splice(o.site.todo.indexOf(o), 1); else this.broken.delete(this.key(o.x, o.y, o.z)); }

  lay(m, o, dust) {
    const g = this.game, w = g.world, { x, y, z, id } = o, now = w.at(x, y, z), b = BLOCKS[id];
    if (!empty(now) && !(o.site && now === o.was)) { this.drop(o); return false; }                    // somebody put something else there
    const floating = (b.shape === 'plant' || b.shape === 'spikes') && !SOLID[w.at(x, y - 1, z)], full = !b.pass && g.crowded(x, y, z);
    if (floating || full) {
      // Standing in the way yourself? Hop, and put it under your feet.
      if (full === m.walker && floor(m.y + 0.01) === y && m.walker.free(m.x, y + 1, m.z)) m.walker.place(m.x, y + 1, m.z);
      else {
        if (++o.tries > (o.site ? 60 : 20)) this.drop(o); else if (o.site) { this.drop(o); o.site.todo.push(o); } else o.wait = g.time + 1;
        return false;
      }
    }
    w.set(x, y, z, id);
    if (o.site) this.shift(x, y, z, id);
    if (dust) g.fx.crumble(id || now, x, y, z, 3);
    this.drop(o);
    if (o.hand) this.mended.add(this.key(x, y, z));
    return true;
  }

  // ---------- building something new ----------

  /** What a friend would like to build now, best first. */
  ideas(m, mid) {
    const w = this.game.world, from = (list) => [...list.slice(m.made % list.length), ...list.slice(0, m.made % list.length)];
    if (m.wishes.length) return from(m.wishes);
    const ground = w.at(floor(mid.x), w.top(mid.x, mid.z) - 1, floor(mid.z));
    return [...from(['house', 'tower', ground === ID.snow || ground === ID.ice ? 'igloo' : 'fort']), 'hut'];                 // no room for a house? Then something small
  }

  /** Looks for a good place near a spot, some at a time. Returns what it started, or undefined. */
  plan(m, mid) {
    const g = this.game;
    // What you chose for them may cost some work: when there is no good place for it, they make one.
    if (!m.search || hypot(m.search.x - mid.x, m.search.z - mid.z) > 6) m.search = { x: mid.x, z: mid.z, ideas: this.ideas(m, mid).flatMap((kind) => (m.wishes.length ? [{ kind }, { kind, dig: true }] : [{ kind }])), spots: null };
    const search = m.search, { kind, dig } = search.ideas[0], { w, d, h } = BUILDS[kind], most = min(dig ? 31 : 25, 16 + max(w, d) * (dig ? 0.7 : 0.5));
    // All the places around there, the near ones first, but not always the same.
    if (!search.spots) {
      search.spots = []; search.shapes = []; search.soil = new Map();
      for (let dz = -31; dz <= 31; dz++) for (let dx = -31; dx <= 31; dx++) { const far = hypot(dx, dz); if (far > 5 && far < most) search.spots.push([floor(mid.x) + dx, floor(mid.z) + dz, far + random() * 9]); }
      search.spots.sort((a, b) => b[2] - a[2]);
    }
    // Only a few thousandths of a second each time, so that the game keeps running smoothly.
    for (const stop = performance.now() + 3; search.spots.length && performance.now() < stop;) {
      const [cx, cz] = search.spots.pop(), dx = g.hero.x - cx, dz = g.hero.z - cz, turn = abs(dx) > abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2, [wide, deep] = sizeOf(kind, turn);          // the door looks at the hero
      const x = cx - floor(wide / 2), z = cz - floor(deep / 2), shape = search.shapes[turn] ||= this.shape(kind, turn);
      if (dig) {
        // The world may have changed since the first look, so look again before starting.
        if (this.digs(x, z, wide, deep, h, shape, search.soil) > 0) { const y = this.digs(x, z, wide, deep, h, shape, search.soil = new Map()); if (y > 0) return this.start(m, kind, x, y, z, wide, deep, shape, search.soil); }
      } else { const y = this.fits(x, z, wide, deep, h); if (y > 0) return this.start(m, kind, x, y, z, wide, deep, shape); }
    }
    if (search.spots.length) return undefined;
    search.spots = null; search.ideas.shift();
    if (search.ideas.length) return undefined;
    // No room for any of it.
    if (m.wishes.length && !m.sorry) { m.sorry = true; const what = m.wishes.length > 1 ? 'a building' : MAKES[m.wishes[0]]; g.say(m.job.how === 'pet' ? `${m.name} needs more room for ${what}. Walk somewhere else!` : `${m.name} can't find room for ${what} here.`); }
    m.search = null; m.breather = 15;
    return undefined;
  }

  /** The blocks of a building, and where its floor is free. */
  shape(kind, turn) {
    const cells = new Map(), full = new Set();
    stamp(kind, 0, 0, 0, turn, (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]));
    for (const [x, y, z, id] of cells.values()) if ((y === 0 || y === 1) && id !== 0 || (y === -1 && id !== 0 && !SOLID[id])) full.add(`${x},${z}`);
    return { cells: [...cells.values()], full };
  }

  /** Is anybody or anything in the way? shape: things may lie where its floor is free. */
  blocked(x0, z0, wide, deep, shape) {
    const g = this.game, h = g.hero, s = g.level.start, gap = (ax, az, bx = ax, bz = az) => hypot(max(0, x0 - bx, ax - x0 - wide), max(0, z0 - bz, az - z0 - deep));
    if (gap(h.x, h.z) < 2 || gap(s.x, s.z) < 3.5) return true;
    // Not where somebody is building, and not on top of what friends made before (they would cut down the tree they planted).
    if (this.sites.some((q) => gap(q.x, q.z, q.x + q.w, q.z + q.d) < 4) || this.done.some(([x, z, w, d]) => gap(x, z, x + w, z + d) < 2)) return true;
    for (const t of g.level.things) {
      if (shape && !t.boss && (t.type === 'char' || t.type === 'goodie' || t.type === 'weapon')) {
        for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) if (shape.full.has(`${floor(t.x + dx) - x0},${floor(t.z + dz) - z0}`)) return true;
        continue;
      }
      const [bx, , bz] = t.by || [0, 0, 0], a = (t.w || 0) / 2, b = (t.d || 0) / 2;
      if (gap(t.x - a + min(0, bx), t.z - b + min(0, bz), t.x + a + max(0, bx), t.z + b + max(0, bz)) < (t.type === 'thing' ? 1 + 2.2 * (t.size || 1) : t.type === 'flag' ? 3 : t.type === 'sign' && t.big ? 2.7 : t.type === 'machine' ? 2.4 : 1.5)) return true;
    }
    return g.vehicles.some((v) => gap(v.x, v.z) < v.walker.r + 2);
  }

  /** Is there room, with a way to walk all around it? Gives the height to build at, or -1. */
  fits(x0, z0, wide, deep, high) {
    const w = this.game.world, R = wide > 5 ? 2 : 1;
    if (x0 - R < 1 || z0 - R < 1 || x0 + wide + R > w.w - 1 || z0 + deep + R > w.d - 1 || this.blocked(x0, z0, wide, deep)) return -1;
    let low = Infinity, top = -1;
    for (let z = z0 - R; z < z0 + deep + R; z++) for (let x = x0 - R; x < x0 + wide + R; x++) {
      let y = w.top(x, z);
      // Walking under a tree is fine, building in one is not.
      if ((x < x0 || z < z0 || x >= x0 + wide || z >= z0 + deep) && LEAVES.has(w.at(x, y - 1, z))) { let under = y; while (y > 0 && LEAVES.has(w.at(x, y - 1, z))) { under = y - 1; while (LEAVES.has(w.at(x, under - 1, z))) under--; y = w.top(x, z, under - 1); } if (under - y < 3) return -1; }
      if (y < 1 || !GROUND.has(w.at(x, y - 1, z)) || !empty(w.at(x, y, z)) || BLOCKS[w.at(x, y, z)].liquid || this.mine.has(this.key(x, y - 1, z))) return -1;
      low = min(low, y); top = max(top, y);
      if (top - low > 2) return -1;
    }
    return top + high < w.h ? top : -1;
  }

  /** What the ground is like when the trees are gone: { y, wet: how deep the water is, top: where the sky begins }, or null where nobody may dig. */
  ground(x, z, soil) {
    const w = this.game.world, n = x + z * w.w;
    if (soil.has(n)) return soil.get(n);
    const top = w.top(x, z);
    let y = top, wet = 0, fine = true;
    while (y > 0 && fine) {
      const id = w.at(x, y - 1, z);
      if (!TREES.has(id) && !empty(id)) break;
      if (this.mine.has(this.key(x, y - 1, z)) || this.timber(x, y - 1, z, id)) fine = false;
      y--;
    }
    while (w.at(x, y + wet, z) === ID.water) wet++;
    if (y < 1 || wet > 4 || !GROUND.has(w.at(x, y - 1, z)) || w.at(x, y, z) === ID.lava || this.mine.has(this.key(x, y - 1, z))) fine = false;
    const is = fine ? { y, wet, top } : null;
    soil.set(n, is);
    return is;
  }

  /** Can it be made flat here: trees cut, bumps dug away, holes and shallow water filled up? Gives the height to build at, or -1. */
  digs(x0, z0, wide, deep, high, shape, soil) {
    const w = this.game.world, R = 2, levels = [];
    if (x0 - R < 1 || z0 - R < 1 || x0 + wide + R > w.w - 1 || z0 + deep + R > w.d - 1 || this.blocked(x0, z0, wide, deep, shape)) return -1;
    let low = Infinity, top = -1, sea = 0, wet = 0;
    for (let z = z0 - R; z < z0 + deep + R; z++) for (let x = x0 - R; x < x0 + wide + R; x++) {
      const is = this.ground(x, z, soil);
      if (!is) return -1;
      low = min(low, is.y); top = max(top, is.y); levels.push(is.y + is.wet);
      if (top - low > 9) return -1;
      if (is.wet) { wet++; sea = max(sea, is.y + is.wet); }
    }
    const y = max(sea, levels.sort((a, b) => a - b)[levels.length >> 1]);
    return wet > levels.length * 0.4 || top - y > 5 || y - low > 5 || y + high >= w.h ? -1 : y;
  }

  /** What to do to make it flat: cells to clear, and cells to fill. */
  flatten(x0, y0, z0, wide, deep, soil, cells) {
    const w = this.game.world, R = 2, spots = [], count = new Map(), inside = (x, z) => x >= x0 - R && z >= z0 - R && x < x0 + wide + R && z < z0 + deep + R;
    for (let z = z0 - R; z < z0 + deep + R; z++) for (let x = x0 - R; x < x0 + wide + R; x++) { const is = this.ground(x, z, soil), id = w.at(x, is.y - 1, z); spots.push([x, z, is]); if (!is.wet) count.set(id, (count.get(id) || 0) + 1); }
    const face = [...count].sort((a, b) => b[1] - a[1])[0][0], under = face === ID.grass ? ID.dirt : face;
    const add = (x, y, z, id, step) => { const n = this.key(x, y, z); if (!cells.has(n)) cells.set(n, { x, y, z, id, step }); };
    for (const [x, z, is] of spots) {
      for (let y = y0; y < is.top; y++) if (w.at(x, y, z)) add(x, y, z, 0, 0);
      for (let y = is.y; y < y0; y++) add(x, y, z, y === y0 - 1 ? face : under, 1);
      if (is.y > y0) add(x, y0 - 1, z, face, 1);
      // A tree that is cut down takes its leaves along, but not those of the tree next to it.
      for (let y = is.y; y < is.top; y++) if (w.at(x, y, z) === ID.log) {
        for (let dy = 0; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
          const a = x + dx, b = y + dy, c = z + dz;
          if (inside(a, c) || !LEAVES.has(w.at(a, b, c)) || this.mine.has(this.key(a, b, c))) continue;
          let other = false;
          for (let ez = -3; ez <= 3 && !other; ez++) for (let ex = -3; ex <= 3 && !other; ex++) if (!inside(a + ex, c + ez)) for (let ey = -3; ey <= 1; ey++) if (w.at(a + ex, b + ey, c + ez) === ID.log) { other = true; break; }
          if (!other) add(a, b, c, 0, 0);
        }
      }
    }
  }

  /** The ground went up or down here: what lies on it goes along. */
  shift(x, y, z, id) {
    const g = this.game, move = (t) => {
      if (floor(t.x) !== x || floor(t.z) !== z) return false;
      const on = floor(t.y + 0.01);
      if (SOLID[id] ? on !== y : on !== y + 1) return false;
      t.y = SOLID[id] ? y + 1 : g.world.top(x, z, y);
      return true;
    };
    for (const q of g.goodies.list) move(q);
    for (const a of g.arms) if (move(a)) a.object.position.y = a.y;
    // An open world stays like this, so they should be in the right place next time too.
    if (g.open) for (const t of g.level.things) if (t.type === 'char' || t.type === 'goodie' || t.type === 'weapon') move(t);
  }

  /** soil: make the ground flat first. */
  start(m, kind, x0, y0, z0, wide, deep, shape, soil) {
    const w = this.game.world, cells = new Map(), cx = x0 + wide / 2, cz = z0 + deep / 2;
    for (const [a, b, c, id] of shape.cells) { const x = x0 + a, y = y0 + b, z = z0 + c; if (y > 0 && w.inside(x, y, z)) cells.set(this.key(x, y, z), { x, y, z, id, step: soil && !id ? 0 : 2 }); }
    if (soil) this.flatten(x0, y0, z0, wide, deep, soil, cells);
    // Where the ground is a bit lower, stones go under it.
    else for (const c of [...cells.values()]) if (c.y === y0) for (let y = w.top(c.x, c.z); y < y0; y++) { const n = this.key(c.x, y, c.z); if (!cells.has(n)) cells.set(n, { x: c.x, y, z: c.z, id: ID.cobble, step: 2 }); }
    const todo = [...cells.values()].map((c) => ({ ...c, was: w.at(c.x, c.y, c.z), tries: 0 })).filter((c) => c.was !== c.id);
    // First clear the place from the top down, and fill it up. Then from the bottom up, a few layers each time around, one side after another.
    const way = (c) => floor(atan2(c.x + 0.5 - cx, c.z + 0.5 - cz) / PI * 4), layers = max(3, Math.ceil(BUILDS[kind].h / 3)), band = (c) => (c.step ? floor((c.y - y0 + 1) / layers) : -floor(c.y / 4)), up = (c) => (c.step ? c.y : -c.y);
    todo.sort((a, b) => a.step - b.step || band(a) - band(b) || way(a) - way(b) || up(a) - up(b) || a.x - b.x || a.z - b.z);
    const site = { kind, by: m.placed.id, many: max(4, Math.ceil(todo.length / 170)), x: x0, z: z0, w: wide, d: deep, todo };
    for (const c of todo) c.site = site;
    this.sites.push(site);
    m.search = null; m.sorry = false; m.made++;
    this.game.say(`${m.name} is ${BUILDS[kind].grows ? 'planting' : 'building'} ${MAKES[kind]}!`);
    return site;
  }

  finish(m, s) {
    const g = this.game;
    this.sites = this.sites.filter((q) => q !== s); this.built++; this.done.push([s.x, s.z, s.w, s.d]);
    for (const q of this.workers) if (q === m || q.placed.id === s.by || hypot(q.x - m.x, q.z - m.z) < 15) { q.breather = 25; q.cheer(); }
    g.fx.confetti(s.x + s.w / 2, m.y + 5, s.z + s.d / 2, 50, 4);
    makeNoise('power');
    const who = this.workers.find((q) => q.placed.id === s.by) || m;
    g.say(`${who.name} ${BUILDS[s.kind].grows ? 'planted' : 'built'} ${MAKES[s.kind]}!`);
  }

  // ---------- open worlds: carrying on another day ----------

  snapshot() {
    if (!this.workers.length) return null;
    return { built: this.built, done: this.done, mine: [...this.mine].slice(-8000), broken: [...this.broken.values()].map((o) => [o.x, o.y, o.z, o.id, !!o.hand]), sites: this.sites.map((s) => ({ kind: s.kind, by: s.by, many: s.many, x: s.x, z: s.z, w: s.w, d: s.d, todo: s.todo.map((o) => [o.x, o.y, o.z, o.id, o.was, o.step]) })) };
  }
}
