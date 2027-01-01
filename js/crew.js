// What friends do who build and fix stuff. First they put back what was blown up
// or smashed. When nothing is broken they look for a flat spot, and build
// something there, block by block. One Crew looks after the work of a whole game.

import { BLOCKS, ID, SOLID } from './blocks.js?v=10';
import { BUILDS, sizeOf, stamp } from './builds.js?v=10';
import { makeNoise } from './sound.js?v=10';

const { sin, cos, atan2, hypot, min, max, floor, abs, random, PI } = Math;

const GROUND = new Set([ID.grass, ID.dirt, ID.sand, ID.snow, ID.ice, ID.stone, ID.moon, ID.dark]);      // where they may build
const LEAVES = new Set([ID.leaves, ID.pinkleaves, ID.pineleaves]);
const NAMES = { house: 'a house', tower: 'a tower', fort: 'a fort', igloo: 'an igloo', hut: 'a hut' };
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
    this.sites = [];                                      // what is being built: { kind, x, z, w, d, todo: [{ x, y, z, id, was }] }
    this.built = save?.built || 0; this.rest = 5; this.calm = 0; this.count = 0; this.tries = 0; this.still = 0; this.spot = { x: 0, z: 0 };
    for (const [x, y, z, id, hand] of save?.broken || []) this.broken.set(this.key(x, y, z), { x, y, z, id, hand, wait: 0, tries: 0 });
    for (const { todo, ...more } of save?.sites || []) { const site = { ...more, todo: [] }; site.todo = todo.map(([x, y, z, id, was]) => ({ x, y, z, id, was, tries: 0, site })); this.sites.push(site); }
    this.workers = game.mobs.filter((m) => m.builds);
    this.most = game.open ? 12 : 2 + this.workers.length;
  }
  key(x, y, z) { const w = this.game.world; return x + (z + y * w.d) * w.w; }

  update(dt) {
    if (!this.workers.length) return;
    this.rest -= dt;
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
    const near = () => this.sites.find((q) => hypot(q.x + q.w / 2 - mid.x, q.z + q.d / 2 - mid.z) < (pet ? 27 : 32));
    let s = near();
    if (!s && this.rest <= 0 && this.built + this.sites.length < this.most && m.far < 34 && (!pet || this.still > 4)) { this.plan(m, mid); s = near(); }
    if (!s) return null;
    return s.todo[min(s.todo.length - 1, max(0, this.workers.indexOf(m)) * 9)];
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

  /** Puts up to four blocks. Returns how many. */
  work(m, o) {
    const s = o.site, list = s ? s.todo.slice(s.todo.indexOf(o)).slice(0, 4) : [o, ...[...this.broken.values()].filter((q) => q !== o && hypot(q.x - o.x, q.y - o.y, q.z - o.z) < 1.9 && q.y <= o.y && this.ready(q)).slice(0, 2)];
    let n = 0;
    for (const q of list) if (this.lay(m, q)) n++;
    if (n && !s) this.count += n;
    if (s && !s.todo.length) this.finish(m, s);
    return n;
  }
  drop(o) { if (o.site) o.site.todo.splice(o.site.todo.indexOf(o), 1); else this.broken.delete(this.key(o.x, o.y, o.z)); }

  lay(m, o) {
    const g = this.game, w = g.world, { x, y, z, id } = o, now = w.at(x, y, z), b = BLOCKS[id];
    if (!empty(now) && !(o.site && now === o.was)) { this.drop(o); return false; }                    // somebody put something else there
    const floating = (b.shape === 'plant' || b.shape === 'spikes') && !SOLID[w.at(x, y - 1, z)], full = !b.pass && g.crowded(x, y, z);
    if (floating || full) {
      // Standing in the way yourself? Hop, and put it under your feet.
      if (full === m.walker && floor(m.y + 0.01) === y && m.walker.free(m.x, y + 1, m.z)) m.walker.place(m.x, y + 1, m.z);
      else {
        if (++o.tries > 20) this.drop(o); else if (o.site) { this.drop(o); o.site.todo.push(o); } else o.wait = g.time + 1;
        return false;
      }
    }
    w.set(x, y, z, id);
    g.fx.crumble(id || now, x, y, z, 3);
    this.drop(o);
    if (o.hand) this.mended.add(this.key(x, y, z));
    return true;
  }

  // ---------- building something new ----------

  /** Looks for a good place near a spot, a few at a time. */
  plan(m, mid) {
    const g = this.game, w = g.world;
    for (let i = 0; i < 24; i++) {
      this.tries++;
      const a = random() * PI * 2, far = 7 + random() * min(16, 6 + this.tries * 0.1), cx = floor(mid.x + sin(a) * far), cz = floor(mid.z + cos(a) * far), ground = w.at(cx, w.top(cx, cz) - 1, cz);
      if (!GROUND.has(ground)) continue;
      // No room for a house anywhere? Then something smaller.
      const kinds = ground === ID.snow || ground === ID.ice ? ['igloo', 'house', 'tower'] : ['house', 'tower', 'fort'], kind = this.tries > 300 ? 'hut' : this.tries > 150 ? 'tower' : kinds[this.built % 3];
      const dx = g.hero.x - cx, dz = g.hero.z - cz, turn = abs(dx) > abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2, [wide, deep] = sizeOf(kind, turn);          // the door looks at the hero
      const x = cx - floor(wide / 2), z = cz - floor(deep / 2), y = this.fits(x, z, wide, deep, BUILDS[kind].h);
      if (y > 0) { this.start(m, kind, x, y, z, wide, deep, turn); return; }
    }
    if (this.tries > 600) { this.tries = 0; this.rest = 20; }
  }

  /** Is there room, with a way to walk all around it? Gives the height to build at, or -1. */
  fits(x0, z0, wide, deep, high) {
    const g = this.game, w = g.world, R = wide > 5 ? 2 : 1, h = g.hero, s = g.level.start;
    if (x0 - R < 1 || z0 - R < 1 || x0 + wide + R > w.w - 1 || z0 + deep + R > w.d - 1) return -1;
    const gap = (ax, az, bx = ax, bz = az) => hypot(max(0, x0 - bx, ax - x0 - wide), max(0, z0 - bz, az - z0 - deep));
    if (gap(h.x, h.z) < 2 || gap(s.x, s.z) < 3.5) return -1;
    for (const t of g.level.things) {
      const [bx, , bz] = t.by || [0, 0, 0], a = (t.w || 0) / 2, b = (t.d || 0) / 2;
      if (gap(t.x - a + min(0, bx), t.z - b + min(0, bz), t.x + a + max(0, bx), t.z + b + max(0, bz)) < (t.type === 'thing' ? 1 + 2.2 * (t.size || 1) : t.type === 'flag' ? 3 : 1.5)) return -1;
    }
    if (g.vehicles.some((v) => gap(v.x, v.z) < v.walker.r + 2)) return -1;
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

  start(m, kind, x0, y0, z0, wide, deep, turn) {
    const w = this.game.world, cells = new Map(), cx = x0 + wide / 2, cz = z0 + deep / 2;
    stamp(kind, x0, y0, z0, turn, (x, y, z, id) => { if (w.inside(x, y, z)) cells.set(this.key(x, y, z), { x, y, z, id }); });
    // Where the ground is a bit lower, stones go under it.
    for (const c of [...cells.values()]) if (c.y === y0) for (let y = w.top(c.x, c.z); y < y0; y++) { const n = this.key(c.x, y, c.z); if (!cells.has(n)) cells.set(n, { x: c.x, y, z: c.z, id: ID.cobble }); }
    const todo = [...cells.values()].map((c) => ({ ...c, was: w.at(c.x, c.y, c.z), tries: 0 })).filter((c) => c.was !== c.id);
    // From the bottom up, three layers each time around, one side after another.
    const way = (c) => floor(atan2(c.x + 0.5 - cx, c.z + 0.5 - cz) / PI * 4), band = (c) => floor((c.y - y0 + 1) / 3);
    todo.sort((a, b) => band(a) - band(b) || way(a) - way(b) || a.y - b.y || a.x - b.x || a.z - b.z);
    const site = { kind, x: x0, z: z0, w: wide, d: deep, todo };
    for (const c of todo) c.site = site;
    this.sites.push(site);
    this.tries = 0;
    this.game.say(`${m.name} is building ${NAMES[kind]}!`);
  }

  finish(m, s) {
    const g = this.game;
    this.sites = this.sites.filter((q) => q !== s); this.built++; this.rest = 25;
    for (const q of this.workers) if (q === m || hypot(q.x - m.x, q.z - m.z) < 15) q.cheer();
    g.fx.confetti(s.x + s.w / 2, m.y + 5, s.z + s.d / 2, 50, 4);
    makeNoise('power');
    g.say(`${m.name} built ${NAMES[s.kind]}!`);
  }

  // ---------- open worlds: carrying on another day ----------

  snapshot() {
    if (!this.workers.length) return null;
    return { built: this.built, mine: [...this.mine].slice(-8000), broken: [...this.broken.values()].map((o) => [o.x, o.y, o.z, o.id, !!o.hand]), sites: this.sites.map((s) => ({ kind: s.kind, x: s.x, z: s.z, w: s.w, d: s.d, todo: s.todo.map((o) => [o.x, o.y, o.z, o.id, o.was]) })) };
  }
}
