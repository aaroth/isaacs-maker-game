// Building levels and worlds. From above, like a table full of blocks, or
// walking around inside. Both ways use the same three hands: one to move around
// and pick things, one to put things, and one to smash.

import * as THREE from 'three';
import * as db from './db.js?v=15';
import { h, openDialog, confirmDialog, toast, arrow } from './ui.js?v=15';
import { getRenderer, setView, snapshot } from './studio.js?v=15';
import { World } from './world.js?v=15';
import { Walker } from './walker.js?v=15';
import { Pad } from './pad.js?v=15';
import { BLOCKS, ID, GROUPS, SOLID, blocksIn, blockIcon } from './blocks.js?v=15';
import { BUILDS, sizeOf, stamp } from './builds.js?v=15';
import { LANDS, makeLevel, makeIsland, makeFlat } from './lands.js?v=15';
import { hangSky } from './skies.js?v=15';
import { Effects } from './fx.js?v=15';
import { Item } from './items.js?v=15';
import { loadPaints, freePaints, wideSea, moverAt } from './game.js?v=15';
import { GOODIES, goodiePicture } from './goodies.js?v=15';
import { THINGS } from './things.js?v=15';
import { spotLabel } from './trek.js?v=15';
import { askSign, signPicture, inkOn, SIGN_COLOR } from './signs.js?v=15';
import { machinePicture } from './machine.js?v=15';
import { VEHICLES } from './rides.js?v=15';
import { WEAPONS } from './parts.js?v=15';
import { dice } from './build.js?v=15';
import { pictureOf, slider, swatches } from './controls.js?v=15';
import { flip } from './games.js?v=15';
import { ROLES, HOWS, FRIENDS, SKY_NAMES, SIZES, WINS, jobOf, armName } from './rules.js?v=15';
import { pop, unpop, nope, tada, whoosh, makeNoise } from './sound.js?v=15';

const { floor, min, max, abs, round, sin, cos, hypot, PI, exp, sign } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const TABS = [['blocks', '🧱', 'Blocks'], ['builds', '🏰', 'Buildings'], ['people', '🙂', 'People'], ['weapon', '⚔️', 'Weapons'], ['goodie', '🪙', 'Goodies'], ['thing', '🌳', 'Things'], ['place', '🌄', 'Sky'], ['rules', '🏆', 'Winning']];
const HANDS = [['move', '✋', 'Move'], ['put', '🧱', 'Put'], ['take', '🧽', 'Smash']];
const SHAPES = [['dot', '🖌️', 'Draw'], ['fill', '⬛', 'Fill'], ['walls', '🔲', 'Walls'], ['swap', '🎨', 'Change']];
const WAYS = { up: ['⬆️', 'Up'], side: ['↔️', 'Sideways'], along: ['↕️', 'Back and forth'] };
const NO_COLOR = ['bow', 'wand'];

export class Builder {
  constructor(game, cast, levels, { at, onCast, onJobs, onPlay, onHome }) {
    Object.assign(this, { game, cast, levels, onCast, onJobs, onPlay, onHome });
    this.openWorld = game.kind === 'world';
    this.startAt = max(0, levels.findIndex((l) => l.id === at));
    this.tab = 'blocks'; this.hand = 'put'; this.shape = 'dot'; this.tall = 1; this.turn = 0; this.group = 'nature';
    this.holding = { kind: 'block', id: ID.grass };
    this.recent = ['grass', 'planks', 'stone', 'brick', 'glass', 'red', 'water', 'lamp', 'bounce'].map((k) => ID[k]);
    this.items = new Map(); this.past = []; this.future = []; this.fingers = new Map(); this.keys = new Set();
    this.view = { x: 0, y: 4, z: 0, yaw: 0, pitch: 0.75, far: 26 };
    this.inside = false; this.seed = floor(Math.random() * 1e9); this.time = 0;
    this.ray = new THREE.Raycaster();
    this.pad = new Pad({ clicks: ['click', 'other'], onTap: (x, y, button) => this.act(button === 2 ? 'other' : 'click', this.rayAt(x, y)), onLock: () => this.showHint() });
    this.pad.element.hidden = true;           // only for walking around inside
    this.pad.onTouch = () => this.showHint();
    getRenderer();
    this.element = this.buildScreen();
    this.listen();
  }
  get level() { return this.levels[this.at]; }

  async start() {
    this.paints = await loadPaints(this.cast);
    if (!this.levels.length) {
      if (this.openWorld) await this.addLevel(this.game.land === 'flat' ? makeFlat({ movieId: this.game.id }) : makeIsland({ cast: this.cast, movieId: this.game.id }));
      else { const l = await this.pickLand('Pick your first level!') || makeLevel('field', { cast: this.cast, movieId: this.game.id }); await this.addLevel(l); }
    } else this.openLevel(this.startAt);
    this.showTab('blocks');
  }

  // ---------- levels ----------

  async addLevel(level) {
    level.order = this.levels.length ? this.levels.at(-1).order + 1 : 0;
    this.levels.push(level);
    await db.putLevel(level);
    this.openLevel(this.levels.length - 1);
    this.unsaved = true; this.fresh = true;            // take its picture soon
    this.touch();
  }

  openLevel(at) {
    this.clear();
    this.at = at;
    const { level } = this;
    this.past = []; this.future = []; this.sel = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.08, 700);
    this.scene.add(this.camera);
    this.world = World.unpack(level.blocks, level.w, level.h, level.d);
    this.scene.add(this.world.object);
    if (level.sea) this.scene.add(this.sea = wideSea(level));
    this.fx = new Effects(this.scene, this.world);
    this.things = new THREE.Group(); this.scene.add(this.things);
    this.frameBox = frameMesh(); this.scene.add(this.frameBox);
    this.hang();
    const s = level.start;
    Object.assign(this.view, { x: s.x + sin(s.turn) * 7, y: s.y, z: s.z + cos(s.turn) * 7, yaw: s.turn + PI, pitch: 0.72, far: this.openWorld ? 34 : 27 });
    this.walker = new Walker(this.world, { r: 0.3, tall: 1.6, x: s.x, y: s.y, z: s.z });
    this.world.relight(); this.world.refresh();
    this.sync();
    this.setInside(false);
    setView(this);
    this.update(0);
    this.showLevels(); this.showUndo(); this.showPanel(); this.showBar();
  }

  hang() { this.sky?.free(); this.sky = hangSky(this.scene, this.level.sky, this.inside ? 88 : 330); }

  clear() {
    if (!this.scene) return;
    this.dropGhost();
    for (const i of this.items.values()) i.free();
    this.items.clear();
    this.fx.free(); this.sky.free(); this.world.free(); this.sky = null;
    if (this.sea) { this.sea.geometry.dispose(); this.sea.material.map.dispose(); this.sea.material.dispose(); this.sea = null; }
    this.scene = null;
  }

  // ---------- saving ----------

  touch() { this.unsaved = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.save(), 1300); }
  save() {
    clearTimeout(this.timer);
    if (!this.unsaved || !this.level) return this.saving;
    this.unsaved = false;
    const { level, game } = this;
    if (this.world.changed) { level.blocks = this.world.pack(); this.world.changed = false; }
    if (!this.inside || !level.picture) level.picture = this.photo();
    this.showLevels();
    game.updated = Date.now();
    this.saving = (this.saving || Promise.resolve()).then(async () => { await db.putLevel(level); await db.putGame(game); this.note.hidden = true; }).catch((e) => { console.error(e); this.unsaved = true; this.note.hidden = false; });
    return this.saving;
  }
  /** A small picture of the level, for the strip at the top. */
  photo() {
    const box = this.frameBox.visible, ghost = this.ghost?.object.visible;
    this.frameBox.visible = false; if (this.ghost) this.ghost.object.visible = false;
    const all = snapshot(480), { w } = this.size, k = all.width / w, mid = this.middle(), wide = min(mid.right - mid.left, 16 / 9 * (this.size.h - 100)) * k, tall = wide * 9 / 16;
    this.frameBox.visible = box; if (this.ghost) this.ghost.object.visible = ghost;
    const c = document.createElement('canvas'); c.width = 192; c.height = 108;
    c.getContext('2d').drawImage(all, mid.x * k - wide / 2, max(0, all.height / 2 - tall / 2), wide, tall, 0, 0, 192, 108);
    return c.toDataURL('image/jpeg', 0.8);
  }

  // ---------- changing things, and undoing it ----------

  data() { const { things, start, win, sky, smash } = this.level; return JSON.stringify({ things, start, win, sky, smash: smash !== false }); }
  begin() { this.before = this.data(); this.cells = new Map(); }
  /** Changes a block, and remembers what was there. */
  cell(x, y, z, id) {
    const was = this.world.set(x, y, z, id);
    if (was < 0 || was === id) return false;
    const i = x + (z + y * this.world.d) * this.world.w, c = this.cells.get(i);
    if (c) c[1] = id; else this.cells.set(i, [was, id]);
    return true;
  }
  /** Something is finished: remember it, so it can be undone. */
  commit() {
    if (this.before == null) return;
    if (this.cells.size) this.settle();
    const after = this.data(), step = { cells: this.cells, before: this.before, after };
    this.before = null;
    if (!step.cells.size && step.before === after) return;
    this.past.push(step); this.future = [];
    let many = this.past.reduce((n, s) => n + s.cells.size, 0);
    while (this.past.length > 80 || (many > 900000 && this.past.length > 1)) many -= this.past.shift().cells.size;
    this.sync(); this.showUndo(); this.touch();
  }
  step(from, to, back) {
    if (this.before != null) return;
    const s = from.pop();
    if (!s) return;
    to.push(s);
    const { w, d } = this.world, layer = w * d;
    for (const [i, [was, now]] of s.cells) this.world.set(i % w, floor(i / layer), floor(i / w) % d, back ? was : now);
    const skyWas = this.level.sky;
    Object.assign(this.level, JSON.parse(back ? s.before : s.after));
    if (this.level.sky !== skyWas) this.hang();
    if (this.sel && !this.find(this.sel)) this.sel = null;
    this.sync(); this.showUndo(); this.showPanel(); this.touch(); whoosh();
  }
  undo() { this.flushEdit(); this.step(this.past, this.future, true); }
  redo() { this.flushEdit(); this.step(this.future, this.past, false); }
  showUndo() { this.undoBtn.disabled = !this.past.length; this.redoBtn.disabled = !this.future.length; }

  /** Things whose ground went away come down, and things that got covered come up. */
  settle() {
    const { w, d } = this.world, cols = new Map();
    for (const [i, [was, now]] of this.cells) { const y = floor(i / (w * d)), key = i % (w * d); if (!cols.has(key)) cols.set(key, []); cols.get(key).push([y, was, now]); }
    for (const t of [...this.level.things, this.level.start]) {
      if (t.type === 'mover' || t.style === 'boat') continue;
      const col = cols.get(floor(t.x) + floor(t.z) * w);
      if (!col) continue;
      const at = floor(t.y + 0.01), under = col.some(([y, was, now]) => y === floor(t.y - 0.02) && SOLID[was] && !SOLID[now]);
      if (SOLID[this.world.at(floor(t.x), at, floor(t.z))]) { let y = at; while (y < this.world.h && SOLID[this.world.at(floor(t.x), y, floor(t.z))]) y++; t.y = y; } else if (under) { const y = this.world.top(t.x, t.z, t.y - 0.02); if (y >= 0) t.y = y; }
    }
  }

  /** Makes what you see match the level. */
  sync() {
    const all = [...this.level.things, Object.assign(this.level.start, { id: 'start', type: 'start' })], ids = new Set(all.map((t) => t.id));
    for (const [id, item] of this.items) if (!ids.has(id)) { item.free(); this.items.delete(id); }
    for (const t of all) {
      let item = this.items.get(t.id);
      if (item && !item.fits(t)) { item.free(); item = null; }
      if (!item) { item = new Item(t, this.cast, this.paints); this.items.set(t.id, item); this.things.add(item.object); } else { item.t = t; item.place(); }
    }
  }
  find(id) { return id === 'start' ? this.level.start : this.level.things.find((t) => t.id === id); }

  // ---------- where you point ----------

  /** The middle of the part of the screen that isn't covered. */
  middle() { const small = this.size.w <= 900, left = small ? 84 : 108, right = this.size.w - (small ? 250 : 306); return { x: (left + right) / 2, y: this.size.h / 2, left, right }; }
  rayAt(px, py) {
    const { w, h: hgt } = this.size;
    this.ray.setFromCamera(new THREE.Vector2(px / w * 2 - 1, 1 - py / hgt * 2), this.camera);
    return this.ray.ray;
  }
  /** What a line hits first: { item } or { x, y, z, id, face, far }, or null. */
  hit(line, { items = false, water = true } = {}) {
    const block = this.world.ray(line.origin, line.direction, this.inside ? 40 : 400, { water });
    if (!items) return block;
    let best = null, near = block ? block.far + 0.3 : Infinity;
    for (const item of this.items.values()) {
      if (!item.object.visible) continue;
      const p = line.intersectBox(item.box, _v);
      if (!p) continue;
      const far = p.distanceTo(line.origin);
      if (far < near && !(this.inside && far < 0.6)) { near = far; best = item; }
    }
    return best ? { item: best, far: near } : block;
  }
  /** The place for a new block: next to the one you point at. In the empty sky, on the level you built last. */
  spot(line, into = false) {
    const b = this.hit(line);
    if (b) {
      const plant = BLOCKS[b.id].shape === 'plant', inside = into || plant;
      if (plant && !into) return { x: b.x, y: b.y, z: b.z, face: [0, 1, 0], hit: b, into };         // a new block takes its place
      return { x: b.x + (inside ? 0 : b.face[0]), y: b.y + (inside ? 0 : b.face[1]), z: b.z + (inside ? 0 : b.face[2]), face: b.face.some(Boolean) ? b.face : [0, 1, 0], hit: b, into };
    }
    const y = this.lastY ?? floor(this.level.start.y), t = (y - line.origin.y) / line.direction.y;
    if (!(t > 0) || t > 300 || into) return null;
    return { x: floor(line.origin.x + line.direction.x * t), y, z: floor(line.origin.z + line.direction.z * t), face: [0, 1, 0], hit: null, into };
  }

  // ---------- drawing with blocks ----------

  startStroke(line, hand) {
    const at = this.spot(line, hand === 'take' || this.shape === 'swap');
    if (!at) return false;
    this.begin();
    const axis = at.face.findIndex(Boolean);
    this.stroke = { hand, at, last: null, now: at, axis, plane: at.into ? [at.x, at.y, at.z][axis] + (at.face[axis] > 0 ? 1 : 0) : [at.x, at.y, at.z][axis] + (at.face[axis] > 0 ? 0 : 1) };
    if (hand === 'put') this.used(this.holding.id);
    this.moveStroke(line);
    return true;
  }
  moveStroke(line) {
    const s = this.stroke, o = line.origin.toArray(), d = line.direction.toArray(), t = (s.plane - o[s.axis]) / d[s.axis];
    if (t > 0 && t < 400) { const c = o.map((v, i) => floor(v + d[i] * t)); c[s.axis] = [s.at.x, s.at.y, s.at.z][s.axis]; s.now = { x: clamp(c[0], 0, this.world.w - 1), y: clamp(c[1], 0, this.world.h - 1), z: clamp(c[2], 0, this.world.d - 1) }; }
    if (this.dotty(s.hand)) {
      const a = s.last || s.now, b = s.now, n = max(1, abs(a.x - b.x), abs(a.y - b.y), abs(a.z - b.z));
      if (s.last && a.x === b.x && a.y === b.y && a.z === b.z) return;
      let some = 0;
      for (let i = s.last ? 1 : 0; i <= n; i++) some += this.column(round(a.x + (b.x - a.x) * i / n), round(a.y + (b.y - a.y) * i / n), round(a.z + (b.z - a.z) * i / n), s);
      if (some && (!this.lastNoise || this.time - this.lastNoise > 0.07)) { this.lastNoise = this.time; makeNoise(s.hand === 'take' ? 'crumble' : 'put'); }
      s.last = s.now;
      this.frameBox.visible = false;
    } else this.showFrame(...this.area(s));
  }
  dotty(hand) { return this.shape === 'dot' || this.shape === 'swap' || (hand === 'take' && this.shape === 'walls'); }
  /** The two corners of the box being filled. */
  area(s) {
    const a = s.at, b = s.now, down = s.hand === 'take' && s.axis === 1 && s.at.face[1] > 0, up = this.shape === 'swap' ? 1 : this.tall;
    const y0 = min(a.y, b.y) - (down ? up - 1 : 0), y1 = max(a.y, b.y) + (down ? 0 : up - 1);
    return [[min(a.x, b.x), max(0, y0), min(a.z, b.z)], [max(a.x, b.x), min(this.world.h - 1, y1), max(a.z, b.z)]];
  }
  endStroke() {
    const s = this.stroke;
    this.stroke = null; this.frameBox.visible = false;
    if (!this.dotty(s.hand)) {
      const [[x0, y0, z0], [x1, y1, z1]] = this.area(s);
      for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (this.shape === 'fill' || x === x0 || x === x1 || z === z0 || z === z1) this.change(x, y, z, s);
      makeNoise(s.hand === 'take' ? 'boom' : 'thud');
    }
    if (s.hand === 'put') this.lastY = s.at.y;
    this.commit();
  }
  column(x, y, z, s) {
    const down = s.hand === 'take' && s.axis === 1 && s.at.face[1] > 0, n = this.shape === 'swap' ? 1 : this.tall;
    let some = 0;
    for (let i = 0; i < n; i++) some += this.change(x, y + (down ? -i : i), z, s) ? 1 : 0;
    return some;
  }
  change(x, y, z, s) {
    const was = this.world.at(x, y, z), id = this.holding.id;
    if (s.hand === 'take') {
      if (!was) return false;
      if (this.dotty('take') && this.fx) this.fx.crumble(was, x, y, z, 4);
      const over = this.world.at(x, y + 1, z);
      if (over && ['plant', 'spikes'].includes(BLOCKS[over].shape)) this.cell(x, y + 1, z, 0);
      return this.cell(x, y, z, 0);
    }
    if (this.shape === 'swap') return !!was && this.cell(x, y, z, id);
    if (SOLID[was]) return false;
    if (BLOCKS[id].shape === 'plant' && !SOLID[this.world.at(x, y - 1, z)]) return false;
    return this.cell(x, y, z, id);
  }
  used(id) { if (this.recent.includes(id)) return; this.recent = [id, ...this.recent].slice(0, 9); this.showBar(); }

  showFrame(a, b) {
    const f = this.frameBox;
    f.visible = true;
    f.scale.set(b[0] - a[0] + 1.04, b[1] - a[1] + 1.04, b[2] - a[2] + 1.04);
    f.position.set((a[0] + b[0] + 1) / 2, (a[1] + b[1] + 1) / 2, (a[2] + b[2] + 1) / 2);
  }

  // ---------- putting buildings and things ----------

  /** What is about to be put, shown where it will go. */
  showGhost(at) {
    const { holding: o } = this, key = o.kind === 'build' ? `${o.style}/${this.turn}/${this.seed}` : JSON.stringify(o.t) + this.turn;
    if (this.ghost?.key !== key) {
      this.dropGhost();
      if (o.kind === 'build') {
        const [w, d] = sizeOf(o.style, this.turn), W = new World(w, BUILDS[o.style].h + 2, d);
        stamp(o.style, 0, 0, 0, this.turn, (x, y, z, id) => { if (W.inside(x, y, z)) W.blocks[x + (z + y * d) * w] = id; }, dice(this.seed));
        W.relight(); W.refresh();
        this.ghost = { key, object: W.object, w, d, h: BUILDS[o.style].h, free: () => W.free() };
      } else {
        const item = new Item({ ...o.t, x: 0, y: 0, z: 0, turn: this.turn * PI / 4 }, this.cast, this.paints, true);
        this.ghost = { key, object: item.object, item, free: () => item.free() };
      }
      this.scene.add(this.ghost.object);
    }
    const g = this.ghost;
    g.object.visible = !!at;
    if (!at) { this.frameBox.visible = false; return; }
    const p = this.corner(at);
    g.at = p;
    g.object.position.set(p.x, p.y, p.z);
    if (o.kind === 'build') this.showFrame([p.x, p.y, p.z], [p.x + g.w - 1, p.y + g.h - 1, p.z + g.d - 1]); else this.showFrame([floor(p.x), p.y, floor(p.z)], [floor(p.x), p.y, floor(p.z)]);
  }
  dropGhost() { if (!this.ghost) return; this.ghost.free(); this.ghost.object.removeFromParent(); this.ghost = null; if (this.frameBox) this.frameBox.visible = false; }
  /** Where something goes when you point at a spot: a building has you point at its middle. */
  corner(at) {
    if (this.holding.kind === 'build') { const [w, d] = sizeOf(this.holding.style, this.turn); return { x: at.x - (w >> 1), y: at.y, z: at.z - (d >> 1) }; }
    const under = at.hit && at.face[1] > 0 && BLOCKS[at.hit.id].shape === 'slab' ? -0.5 : 0, afloat = at.hit && BLOCKS[at.hit.id].liquid ? -0.25 : 0;
    return { x: at.x + 0.5, y: at.y + under + afloat, z: at.z + 0.5 };
  }

  place(at) {
    const { holding: o, level } = this;
    if (!at) { nope(); return; }
    const p = this.corner(at);
    this.begin();
    if (o.kind === 'build') {
      const low = new Map(), { world } = this;
      stamp(o.style, p.x, p.y, p.z, this.turn, (x, y, z, id) => { if (!world.inside(x, y, z)) return; if (BUILDS[o.style].grows && id === 0) return; if (y === p.y && SOLID[id]) low.set(x + ',' + z, [x, z]); this.cell(x, y, z, id); }, dice(this.seed));
      // No floating houses: the ground comes up to meet them.
      if (!BUILDS[o.style].grows) for (const [x, z] of low.values()) for (let y = p.y - 1, n = 0; y >= 0 && n < 10 && !SOLID[world.at(x, y, z)]; y--, n++) { const top = world.top(x, z, y); if (top < 0) break; this.cell(x, y, z, ID.dirt); }
      this.seed = floor(Math.random() * 1e9);
      makeNoise('thud');
      this.fx.smoke(p.x, p.y + 0.5, p.z, 0.8); this.fx.smoke(at.x, p.y + 0.5, at.z, 0.8);
    } else {
      const t = { ...structuredClone(o.t), id: db.uid() + level.things.length, x: p.x, y: p.y, z: p.z, turn: this.turn * PI / 4 };
      if (o.t.type === 'start') Object.assign(level.start, { x: p.x, y: p.y, z: p.z, turn: t.turn });
      else level.things.push(t);
      makeNoise('take');
      this.fx.sparks(p.x, p.y + 0.6, p.z, '#ffe14d', 10, 3);
      if (t.type === 'flag' && !level.win.flag) { level.win.flag = true; toast('Now you win when you reach the flag!'); }
      if (t.boss && !level.win.boss) { level.win.boss = true; toast('Now you win when you beat the boss!'); }
      // A new sign asks right away what it says. Not in the same moment, or the tap would land in the box that opens.
      if (t.type === 'sign' && !t.text) setTimeout(() => this.write(t.id), 130);
    }
    this.commit();
  }

  /** Writing on a sign that is in the level. */
  async write(id) {
    const { level } = this, t = level && this.find(id);
    if (!t || !this.scene || !this.element.isConnected || document.querySelector('.backdrop')) return;
    if (this.drag) { this.drag = false; this.commit(); }
    this.carry = null;
    this.flushEdit(); this.dropGesture(); this.keys.clear(); this.pad.release(); this.pad.letGo();
    const out = await askSign({ text: t.text, big: !!t.big, color: t.color }), now = this.level === level && this.find(id);
    if (!now || (out.text === (now.text || '') && out.big === !!now.big)) return;
    this.begin();
    Object.assign(now, out);
    makeNoise('put');
    this.commit(); this.showPanel();
  }

  /** Which way something has to stand to face you. */
  facing() { const a = this.inside ? this.look.yaw + PI : this.view.yaw; return ((round(a / (PI / 4)) % 8) + 8) % 8; }

  /** Throws away something that was put. */
  remove(id) {
    if (id === 'start') { nope(); toast('You need a place to start. You can move it!'); return; }
    const t = this.find(id);
    if (!t) return;
    this.begin();
    this.level.things.splice(this.level.things.indexOf(t), 1);
    if (this.sel === id) this.sel = null;
    this.fx.poof(t.x, t.y + 0.6, t.z, 1);
    makeNoise('poof');
    this.commit(); this.showPanel();
  }
  select(id) { if (this.sel === id) return; this.sel = id; if (id) pop(); this.showPanel(); }
  /** Changes the picked thing. */
  edit(fn, show = false) { const t = this.find(this.sel); if (!t) return; if (this.before == null) this.begin(); fn(t); this.sync(); clearTimeout(this.editTimer); this.editTimer = setTimeout(() => this.commit(), 350); if (show) this.showPanel(); }
  flushEdit() { if (this.editTimer) { clearTimeout(this.editTimer); this.editTimer = 0; if (this.before != null && !this.stroke && !this.drag) this.commit(); } }

  // ---------- hands, from above ----------

  listen() {
    const view = document.getElementById('view');
    this.spots = [
      [view, 'pointerdown', (e) => this.down(e)], [view, 'pointermove', (e) => this.moved(e)], [view, 'pointerup', (e) => this.up(e)], [view, 'pointercancel', (e) => this.up(e, true)], [view, 'pointerleave', () => { if (!this.stroke && !this.inside) this.over = null; }],
      [view, 'contextmenu', (e) => e.preventDefault()], [view, 'wheel', (e) => { if (this.inside || !this.scene) return; e.preventDefault(); this.view.far = clamp(this.view.far * exp(clamp(e.deltaY, -120, 120) * 0.0022), 5, this.openWorld ? 130 : 110); if (abs(e.deltaX) > abs(e.deltaY)) this.view.yaw += e.deltaX * 0.003; }, { passive: false }],
      [window, 'keydown', (e) => this.key(e, true)], [window, 'keyup', (e) => this.key(e, false)], [window, 'blur', () => this.keys.clear()], [window, 'pointerdown', (e) => { this.touched = e.pointerType === 'touch'; }],
    ];
    for (const [who, what, fn, more] of this.spots) who.addEventListener(what, fn, more);
  }

  key(e, down) {
    if (e.target.closest?.('input, .dialog') || document.querySelector('.backdrop')) return;
    if (down && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.inside) return;
    if (!down) { this.keys.delete(e.code); return; }
    if (/^(Arrow|Key[WASDQE]$|Equal|Minus)/.test(e.code)) { e.preventDefault(); this.keys.add(e.code); }
    if (e.repeat) return;
    if (e.code === 'KeyR') this.rotate();
    if ((e.code === 'Delete' || e.code === 'Backspace') && this.sel) { e.preventDefault(); this.remove(this.sel); }
    if (e.code === 'Escape') this.select(null);
    const n = /^Digit([123])$/.exec(e.code); if (n) this.setHand(HANDS[n[1] - 1][0]);
  }

  down(e) {
    if (this.inside || !this.scene) return;
    document.activeElement?.blur?.();
    try { document.getElementById('view').setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ }
    const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, button: e.button, touch: e.pointerType !== 'mouse' };
    this.fingers.set(e.pointerId, f);
    if (this.fingers.size === 2) { this.dropGesture(); this.pinch = null; return; }     // two fingers always move the view
    if (this.fingers.size > 2) return;
    this.flushEdit();
    if (e.button === 1 || e.button === 2) { f.does = 'turn'; return; }
    const line = this.rayAt(e.clientX, e.clientY), { hand, holding } = this;
    if (hand === 'move' || (hand === 'put' && holding.kind === 'thing')) {
      const hit = this.hit(line, { items: true });
      if (hit?.item) { this.select(hit.item.t.id); f.does = 'drag'; f.id = hit.item.t.id; if (hand === 'put') this.dropGhost(); return; }
      if (hand === 'move') { f.does = 'pan'; f.empty = true; return; }
    }
    if (hand === 'take') {
      const hit = this.hit(line, { items: true });
      if (hit?.item) { f.does = 'none'; this.remove(hit.item.t.id); return; }
    }
    this.select(null);
    if (hand === 'put' && holding.kind !== 'block') { f.does = 'ghost'; this.showGhost(this.spot(line)); return; }
    f.does = this.startStroke(line, hand) ? 'stroke' : 'pan';
  }

  moved(e) {
    if (this.inside || !this.scene) return;
    const f = this.fingers.get(e.pointerId);
    if (!f) { this.over = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null; return; }
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY; f.far += hypot(dx, dy);
    if (this.fingers.size === 2) { this.twoFingers(); return; }
    if (f.does === 'turn') { this.view.yaw -= dx * 0.007; this.view.pitch = clamp(this.view.pitch + dy * 0.006, 0.12, 1.5); } else if (f.does === 'pan') this.pan(-dx, -dy);
    else if (f.does === 'stroke') this.moveStroke(this.rayAt(e.clientX, e.clientY));
    else if (f.does === 'ghost') this.showGhost(this.spot(this.rayAt(e.clientX, e.clientY)));
    else if (f.does === 'drag' && f.far > 8) this.dragTo(f.id, this.rayAt(e.clientX, e.clientY));
  }
  dragTo(id, line) {
    const t = this.find(id), at = this.spot(line);
    if (!t || !at) return;
    if (!this.drag) { this.begin(); this.drag = true; }
    const was = this.holding; this.holding = { kind: 'thing', t };
    Object.assign(t, this.corner(at));
    this.holding = was;
    this.items.get(id)?.place();
  }

  up(e, cancel = false) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId); this.pinch = null;
    if (this.inside || !this.scene) return;
    if (f.does === 'stroke' && this.stroke) this.endStroke();
    else if (f.does === 'ghost' && this.ghost) { if (!cancel && this.ghost.object.visible) this.place(this.spot(this.rayAt(e.clientX, e.clientY))); if (f.touch) this.dropGhost(); } else if (f.does === 'drag' && this.drag) { this.drag = false; makeNoise('put'); this.commit(); } else if (f.empty && f.far < 8) this.select(null);
  }
  dropGesture() {
    if (this.stroke) { const all = [...this.cells]; this.stroke = null; this.frameBox.visible = false; const { w, d } = this.world; for (const [i, [was]] of all) this.world.set(i % w, floor(i / (w * d)), floor(i / w) % d, was); this.before = null; }
    if (this.drag) { this.drag = false; this.commit(); }
    this.dropGhost();
    for (const f of this.fingers.values()) f.does = 'none';
  }
  twoFingers() {
    const [a, b] = [...this.fingers.values()], now = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: hypot(a.x - b.x, a.y - b.y), turn: Math.atan2(b.y - a.y, b.x - a.x) }, was = this.pinch;
    this.pinch = now;
    if (!was) return;
    this.view.far = clamp(this.view.far * was.far / max(20, now.far), 5, this.openWorld ? 130 : 110);
    this.view.yaw += Math.atan2(sin(now.turn - was.turn), cos(now.turn - was.turn));
    this.pan(was.x - now.x, was.y - now.y);
  }
  pan(dx, dy) {
    const v = this.view, k = 2 * v.far * Math.tan(this.camera.fov * PI / 360) / this.size.h, s = sin(v.yaw), c = cos(v.yaw), up = k / max(0.35, sin(v.pitch));
    v.x = clamp(v.x + (c * dx * k + s * dy * up), 0, this.level.w); v.z = clamp(v.z + (-s * dx * k + c * dy * up), 0, this.level.d);
  }

  // ---------- hands, from inside ----------

  setInside(on) {
    if (on === this.inside) { this.insideBtn.classList.toggle('on', on); this.element.classList.toggle('walking', on); return; }
    this.flushEdit();
    if (on) { this.dropGesture(); this.save(); }
    this.inside = on; this.pad.on = on; this.pad.element.hidden = !on || !(this.touched || matchMedia('(pointer: coarse)').matches);
    this.insideBtn.classList.toggle('on', on); this.element.classList.toggle('walking', on);
    this.over = null; this.dropGhost(); this.frameBox.visible = false; this.corner1 = null;
    const v = this.view, w = this.walker;
    if (on) { const x = clamp(v.x, 1, this.level.w - 1), z = clamp(v.z, 1, this.level.d - 1); w.place(x, max(0, this.world.top(x, z)) + 0.01, z); this.look = { yaw: v.yaw + PI, pitch: -0.25 }; this.flying = this.world.top(x, z) < 0; } else { this.pad.release(); this.pad.letGo(); if (w && this.look) Object.assign(v, { x: w.x, y: w.y, z: w.z, yaw: this.look.yaw - PI }); }
    if (this.scene) this.hang();
    this.showBar(); this.showHint();
  }

  /** Does what a hand does, where you look or tap. */
  act(what, line) {
    const hand = what === 'smash' ? 'take' : what === 'build' ? 'put' : what === 'other' ? (this.hand === 'take' ? 'put' : 'take') : this.hand;
    this.flushEdit();
    if (hand === 'move') {
      if (this.carry) { const at = this.spot(line); if (at) { this.dragTo(this.carry, line); this.drag = false; this.commit(); makeNoise('put'); } this.carry = null; return; }
      const hit = this.hit(line, { items: true });
      if (hit?.item) { this.select(hit.item.t.id); this.carry = hit.item.t.id; toast('Now tap where it should go'); } else this.select(null);
      return;
    }
    const hit = this.hit(line, { items: true, water: false }), far = hit ? hit.far : 99;
    if (hand === 'take' && hit?.item) { this.remove(hit.item.t.id); return; }
    if (hand === 'put' && this.holding.kind !== 'block') { if (far < 40) this.place(this.spot(line)); else nope(); return; }
    if (this.dotty(hand)) { if (far < 40 || !hit) { if (this.startStroke(line, hand)) this.endStroke(); } return; }
    // Fill and walls: first one corner, then the other.
    if (!this.stroke) { if (this.startStroke(line, hand)) toast('Now pick the other corner'); } else { this.moveStroke(line); this.endStroke(); }
  }

  walkAround(dt) {
    const inp = this.pad.read(), w = this.walker, l = this.look;
    if (inp.taps.has('view')) { this.setInside(false); return; }
    if (inp.taps.has('bag')) this.pad.release();
    for (const t of inp.taps) if (t.startsWith('slot') && this.recent[t[4] - 1]) this.hold({ kind: 'block', id: this.recent[t[4] - 1] });
    if (inp.taps.has('next') || inp.taps.has('last')) { const i = this.recent.indexOf(this.holding.id), n = this.recent.length; this.hold({ kind: 'block', id: this.recent[(i + (inp.taps.has('next') ? 1 : n - 1) + n) % n] }); }
    l.yaw -= inp.look.x * 0.0033 + inp.turn * dt * 2.2; l.pitch = clamp(l.pitch - inp.look.y * 0.003 + inp.tilt * dt * 1.5, -1.5, 1.5);
    if (inp.taps.has('jump') && !w.ground && !w.water && !this.flying) this.flying = true;
    if (this.flying && w.ground && inp.up <= 0) this.flying = false;
    const s = sin(l.yaw), c = cos(l.yaw), long = max(1, hypot(inp.x, inp.y)), sp = this.flying ? 11 : 6;
    if (w.y < -4) { w.place(w.x, this.world.h, w.z); this.flying = true; }
    w.move(dt, (s * inp.y - c * inp.x) / long * sp, (c * inp.y + s * inp.x) / long * sp, { up: inp.up, fly: this.flying });
    const line = this.ahead();
    this.again = max(0, (this.again || 0) - dt);
    for (const [on, tap, what] of [[inp.click, 'click', 'click'], [inp.other, 'other', 'other'], [inp.hit, 'hit', 'smash'], [inp.put, 'put', 'build']]) {
      if (!on || !(inp.taps.has(tap) || (this.again <= 0 && this.shape !== 'fill' && this.shape !== 'walls' && (this.holding.kind === 'block' || what === 'smash') && !(what === 'click' && this.hand === 'move')))) continue;
      this.again = inp.taps.has(tap) ? 0.35 : 0.16;
      this.act(what, line);
      break;
    }
    if (this.stroke) this.moveStroke(line);
    else if (this.carry) this.dragTo(this.carry, line);
    else if (this.hand === 'put' && this.holding.kind !== 'block') this.showGhost(this.spot(line));
    else if (this.hand !== 'move') this.point(this.spot(line, this.hand === 'take' || this.shape === 'swap')); else this.frameBox.visible = false;
  }
  ahead() { const d = new THREE.Vector3(); this.camera.getWorldDirection(d); return new THREE.Ray(this.camera.position.clone(), d); }
  /** A frame where the next block goes. */
  point(at) {
    if (!at || (at.hit && at.hit.far > (this.inside ? 40 : 400))) { this.frameBox.visible = false; return; }
    const n = this.shape === 'swap' ? 1 : this.tall, down = at.into && this.hand === 'take' && at.face[1] > 0;
    this.showFrame([at.x, max(0, at.y - (down ? n - 1 : 0)), at.z], [at.x, down ? at.y : at.y + n - 1, at.z]);
  }

  // ---------- every moment ----------

  resize(w, hgt) { this.size = { w, h: hgt }; if (!this.camera) return; this.camera.aspect = w / hgt; const mid = this.middle(); this.camera.setViewOffset(w, hgt, w / 2 - mid.x, 0, w, hgt); this.camera.updateProjectionMatrix(); this.cross.style.left = mid.x + 'px'; }

  update(dt) {
    const { view: v, camera: cam } = this;
    this.time += dt;
    if (this.inside) {
      this.walkAround(dt);
      const w = this.walker, l = this.look;
      if (this.inside) { cam.position.set(w.x, w.y - w.lift + 1.5, w.z); cam.rotation.set(0, 0, 0); cam.lookAt(w.x + sin(l.yaw) * cos(l.pitch), w.y - w.lift + 1.5 + sin(l.pitch), w.z + cos(l.yaw) * cos(l.pitch)); }
    }
    if (!this.inside) {
      const k = this.keys, is = (...n) => n.some((c) => k.has(c)), go = dt * 620;
      if (k.size) {
        this.pan(((is('ArrowRight', 'KeyD') ? 1 : 0) - (is('ArrowLeft', 'KeyA') ? 1 : 0)) * go, ((is('ArrowDown', 'KeyS') ? 1 : 0) - (is('ArrowUp', 'KeyW') ? 1 : 0)) * go);
        v.yaw += ((is('KeyE') ? 1 : 0) - (is('KeyQ') ? 1 : 0)) * dt * 1.8;
        v.far = clamp(v.far * exp(((is('Minus') ? 1 : 0) - (is('Equal') ? 1 : 0)) * dt * 1.4), 5, this.openWorld ? 130 : 110);
      }
      if (this.spin) { const d = this.spin * min(1, dt * 9); this.spin -= d; v.yaw += d; }
      if (this.zoomTo) { const d = (this.zoomTo - v.far) * min(1, dt * 9); v.far += d; if (abs(this.zoomTo - v.far) < 0.1) this.zoomTo = 0; }
      const ground = max(0, this.world.top(v.x, v.z)); v.y += (min(ground, this.level.start.y + 14) - v.y) * min(1, dt * 3);
      cam.position.set(v.x + sin(v.yaw) * cos(v.pitch) * v.far, v.y + 1 + sin(v.pitch) * v.far, v.z + cos(v.yaw) * cos(v.pitch) * v.far);
      cam.lookAt(v.x, v.y + 1, v.z);
      if (this.over && !this.fingers.size && !this.stroke) {
        const line = this.rayAt(...this.over);
        if (this.hand === 'put' && this.holding.kind !== 'block') { const on = this.holding.kind === 'thing' && this.hit(line, { items: true })?.item; this.showGhost(on ? null : this.spot(line)); } else { if (this.ghost) this.dropGhost(); if (this.hand === 'move') this.frameBox.visible = false; else this.point(this.spot(line, this.hand === 'take' || this.shape === 'swap')); }
      } else if (!this.over && !this.stroke && !this.fingers.size) { this.frameBox.visible = false; if (this.ghost) this.ghost.object.visible = false; }
    }
    // Far away people aren't drawn, so big worlds stay quick. Platforms show where they go.
    const eye = this.inside ? this.walker : v, reach = this.inside ? 60 : max(60, v.far * 1.3);
    for (const i of this.items.values()) {
      i.object.visible = hypot(i.t.x - eye.x, i.t.z - eye.z) < reach && !(this.inside && i.t.type === 'start');
      if (i.t.type === 'mover' && i.object.visible) { const k = moverAt(i.t, this.time), by = i.t.by || [0, 0, 0]; i.object.children[0].position.set(by[0] * k, by[1] * k, by[2] * k); }
    }
    this.world.refresh(this.stroke ? 6 : 12, eye);
    this.fx.update(dt);
    this.sky.update(dt, cam);
    cam.updateMatrixWorld(true);
    this.showPick();
    if (this.fresh && this.time > 0.6) { this.fresh = false; this.touch(); }
  }

  /** A dashed box around what is picked. */
  showPick() {
    const item = this.sel && this.items.get(this.sel);
    if (!item || !item.object.visible) { this.pickBox.hidden = true; return; }
    const { min: a, max: b } = item.box, { w, h: hgt } = this.size;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) { _v.set(i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z).applyMatrix4(this.camera.matrixWorldInverse); if (_v.z > -0.05) { this.pickBox.hidden = true; return; } _v.applyMatrix4(this.camera.projectionMatrix); const x = (_v.x + 1) / 2 * w, y = (1 - _v.y) / 2 * hgt; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); }
    this.pickBox.hidden = false;
    Object.assign(this.pickBox.style, { width: x1 - x0 + 12 + 'px', height: y1 - y0 + 12 + 'px', transform: `translate(${x0 - 6}px, ${y0 - 6}px)` });
  }

  // ---------- buttons ----------

  buildScreen() {
    const tool = (icon, label, fn, more = '') => h('button.round' + more, { title: label, 'aria-label': label, onclick: (e) => { e.currentTarget.blur(); fn(); } }, icon);
    this.undoBtn = tool(arrow('undo'), 'Undo', () => this.undo());
    this.redoBtn = tool(arrow('redo'), 'Do it again', () => this.redo());
    this.insideBtn = tool('🚶', 'Walk around inside', () => { pop(); this.setInside(!this.inside); }, '.walk-btn');
    this.strip = h('div.cast.strip');
    this.note = h('div.save-note', { hidden: true, role: 'alert' }, 'This computer is full, so it did not save.');
    this.rail = h('nav.rail.short', {}, TABS.map(([id, icon, label]) => h('button.tab', { 'data-tab': id, onclick: (e) => { e.currentTarget.blur(); pop(); this.sel = null; this.showTab(id); } }, h('span.tab-icon', {}, icon), h('span', {}, label))));
    this.panel = h('aside.panel');
    this.pickBox = h('div.pick-box', { hidden: true });
    this.cross = h('div.cross', { 'aria-hidden': 'true' });
    this.bar = h('div.hands'); this.hotbar = h('div.hotbar'); this.hint = h('p.build-hint', { hidden: true });
    const play = h('button.done.play-btn', { title: 'Play it!', 'aria-label': 'Play it!', onclick: async () => { play.disabled = true; this.flushEdit(); await this.save(); tada(); this.onPlay(this.level.id); } }, '▶');
    return h('div.maker.builder', {},
      h('div.glass', {}, this.pickBox), this.cross,
      h('header.maker-top', {}, tool('🏠', 'Back to my games', async () => { await this.leave(); this.onHome(); }), this.strip, this.undoBtn, this.redoBtn, this.insideBtn, play),
      this.note, this.rail, this.panel,
      h('footer.below', {}, this.hint, this.hotbar, this.bar),
      h('div.look-tools', {}, tool('＋', 'Closer', () => { this.zoomTo = clamp((this.zoomTo || this.view.far) * 0.7, 5, 110); }), tool('−', 'Farther away', () => { this.zoomTo = clamp((this.zoomTo || this.view.far) * 1.4, 5, this.openWorld ? 130 : 110); }), tool(arrow('left'), 'Turn left', () => { this.spin = (this.spin || 0) - PI / 4; }), tool(arrow('right'), 'Turn right', () => { this.spin = (this.spin || 0) + PI / 4; })),
      this.pad.element);
  }
  async leave() { this.flushEdit(); await this.save(); }

  setHand(hand) { this.hand = hand; this.dropGhost(); this.carry = null; if (this.stroke) this.dropGesture(); if (hand !== 'move') this.sel = null; this.showBar(); this.showPanel(); }
  hold(what) { this.holding = what; this.hand = 'put'; this.sel = null; this.carry = null; if (this.stroke) this.dropGesture(); if (what.kind === 'block') { if (this.ghost) this.dropGhost(); } this.showBar(); if (this.panel.dataset.tab === this.tab) this.showPanel(); }
  rotate() { pop(); if (this.sel) this.edit((t) => { t.turn = ((t.turn || 0) + PI / 4) % (PI * 2); }); else this.turn = (this.turn + 1) % (this.holding.kind === 'build' ? 4 : 8); }

  showBar() {
    const tool = (on, icon, label, fn) => h('button.tool' + (on ? '.on' : ''), { 'aria-label': label, 'aria-pressed': String(on), onclick: (e) => { e.currentTarget.blur(); pop(); fn(); } }, h('span', {}, icon), label);
    const blocks = this.hand === 'take' || (this.hand === 'put' && this.holding.kind === 'block');
    const step = (by) => () => { const n = clamp(this.tall + by, 1, 12); if (n === this.tall) { nope(); return; } pop(); this.tall = n; this.showBar(); };
    const icon = this.holding.kind === 'block' ? h('img', { src: blockIcon(this.holding.id), alt: '' }) : '🧱';
    this.bar.replaceChildren(
      h('div.hand-group', {}, HANDS.map(([id, pic, label]) => tool(this.hand === id, id === 'put' ? icon : pic, label, () => this.setHand(id)))),
      ...(blocks ? [h('div.hand-group', {}, SHAPES.filter(([id]) => this.hand !== 'take' || id === 'dot' || id === 'fill').map(([id, pic, label]) => tool(this.shape === id || (this.hand === 'take' && id === 'dot' && this.shape !== 'fill'), pic, label, () => { this.shape = id; this.showBar(); }))),
        this.shape !== 'swap' || this.hand === 'take' ? h('div.hand-group.tall', { title: this.hand === 'take' ? 'How deep' : 'How tall' }, h('button', { 'aria-label': 'Less', onclick: step(-1) }, '−'), h('span', {}, h('b', {}, this.tall), this.hand === 'take' ? 'deep' : 'tall'), h('button', { 'aria-label': 'More', onclick: step(1) }, '+')) : null].filter(Boolean)
        : this.hand === 'put' ? [h('div.hand-group', {}, tool(false, arrow('right'), 'Turn it', () => this.rotate()))] : []));
    this.hotbar.hidden = !this.inside;
    if (this.inside) this.hotbar.replaceChildren(...this.recent.map((id, i) => h('button.slot' + (this.holding.kind === 'block' && this.holding.id === id ? '.on' : ''), { 'aria-label': BLOCKS[id].label, onclick: (e) => { e.currentTarget.blur(); pop(); this.hold({ kind: 'block', id }); } }, h('img', { src: blockIcon(id), alt: '' }), h('small', {}, i + 1))));
  }
  showHint() { const lock = this.pad.locked; this.hint.hidden = !this.inside || !this.pad.element.hidden; this.hint.textContent = lock ? 'B lets the mouse go · Space jumps, two times to fly · V goes back up' : 'Click to look around · F smashes · G puts · Space jumps, two times to fly'; }

  showLevels() {
    if (this.openWorld) { this.strip.replaceChildren(h('span.world-name', {}, '🏝️ ', this.game.title)); return; }
    this.strip.replaceChildren(...this.levels.map((l, i) => h('button.scene-pic' + (i === this.at ? '.on' : ''), { title: l.name || `Level ${i + 1}`, 'aria-label': `Level ${i + 1}`, onclick: async () => { if (i === this.at) { this.levelMenu(); return; } pop(); this.flushEdit(); await this.save(); this.openLevel(i); } }, l.picture ? h('img', { src: l.picture, alt: '' }) : LANDS[l.land]?.icon || '🧱', h('span.scene-n', {}, i + 1), i === this.at && h('span.scene-more', {}, '•••'))),
      h('button.scene-pic.new', { title: 'Make another level', 'aria-label': 'Make another level', onclick: async () => { pop(); this.flushEdit(); await this.save(); const l = await this.pickLand('Pick a new level!'); if (l) { tada(); await this.addLevel(l); } } }, '+'));
    this.strip.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  async levelMenu() {
    pop(); this.flushEdit(); await this.save();
    const i = this.at, l = this.level;
    const what = await openDialog((close) => {
      const input = h('input.big-input', { value: l.name || '', maxLength: 30, placeholder: `Level ${i + 1}`, 'aria-label': 'Name of the level', autocomplete: 'off', spellcheck: false, oninput: () => { l.name = input.value.trim(); this.unsaved = true; }, onkeydown: (e) => { if (e.key === 'Enter') close(); } });
      return h('div.menu', {}, input, h('button.btn.btn-soft', { onclick: () => close('copy') }, '👯 Make a copy'),
        i > 0 && h('button.btn.btn-soft', { onclick: () => close('left') }, '⬅️ Play it earlier'), i < this.levels.length - 1 && h('button.btn.btn-soft', { onclick: () => close('right') }, '➡️ Play it later'),
        this.levels.length > 1 && h('button.btn.btn-danger', { onclick: () => close('gone') }, '🗑️ Throw away'));
    });
    if (what === 'copy') { const { picture, ...rest } = l; void picture; await this.addLevel({ ...structuredClone(rest), id: db.uid(), name: l.name ? l.name + ' 2' : '' }); tada(); } else if (what === 'left' || what === 'right') {
      const j = i + (what === 'left' ? -1 : 1), o = this.levels[j];
      [l.order, o.order] = [o.order, l.order]; this.levels[i] = o; this.levels[j] = l; this.at = j;
      await db.putLevel(o); this.unsaved = true; whoosh();
    } else if (what === 'gone') {
      if (await confirmDialog({ icon: '🗑️', text: 'Throw away this level?', yes: 'Throw away', no: 'Keep it', danger: true })) { this.unsaved = false; await this.saving; await db.deleteLevel(l.id); this.levels.splice(i, 1); unpop(); this.openLevel(max(0, i - 1)); return; }
    }
    this.showLevels(); this.save();
  }

  /** Cards with ready-made levels. */
  async pickLand(title) {
    let size = 'medium';
    const kind = await openDialog((close) => {
      const sizes = h('div.pick-row'), show = () => sizes.replaceChildren(...Object.entries(SIZES).map(([k, [icon, label]]) => h('button.chip' + (k === size ? '.on' : ''), { onclick: () => { pop(); size = k; show(); } }, `${icon} ${label}`)));
      show();
      return h('div.form', {}, h('h2', {}, title), h('div.land-cards', {}, Object.entries(LANDS).map(([k, l]) => h('button.scene-card', { onclick: () => close(k) }, h('span', {}, l.icon), h('b', {}, l.label), h('em', {}, l.tip)))), sizes);
    }, { className: 'wide' });
    return kind ? makeLevel(kind, { size, cast: this.cast, movieId: this.game.id }) : null;
  }

  // ---------- the panel ----------

  showTab(id) {
    this.tab = id;
    for (const b of this.rail.children) { b.classList.toggle('on', b.dataset.tab === id); b.setAttribute('aria-pressed', b.dataset.tab === id); }
    this.showPanel();
  }
  showPanel() {
    if (!this.level) return;
    const key = this.sel ? 'sel' + this.sel : this.tab, scroll = () => this.panel.querySelector('.tile-scroll') || this.panel, top = scroll().scrollTop, same = this.panel.dataset.tab === key;
    this.panel.dataset.tab = key;
    const list = this.sel && this.find(this.sel) ? this.pickedPanel(this.find(this.sel)) : { blocks: () => this.blocksPanel(), builds: () => this.buildsPanel(), people: () => this.peoplePanel(), weapon: () => this.weaponPanel(), goodie: () => this.goodiePanel(), thing: () => this.thingPanel(), place: () => this.placePanel(), rules: () => this.rulesPanel() }[this.tab]();
    this.panel.replaceChildren(...list.filter(Boolean));
    scroll().scrollTop = same ? top : 0;
  }
  tile(pic, label, on, onclick, name = false) { return h('button.tile' + (on ? '.on' : ''), { title: label, 'aria-label': label, 'aria-pressed': String(!!on), onclick: (e) => { e.currentTarget.blur(); onclick(); } }, typeof pic === 'string' && pic.length > 12 ? h('img', { src: pic, alt: '', draggable: false }) : h('span.tile-face', {}, pic), name && h('span', {}, label)); }
  holds(kind, more) { const o = this.holding; return this.hand === 'put' && o.kind === kind && Object.entries(more).every(([k, v]) => (kind === 'thing' ? o.t[k] : o[k]) === v); }
  take(what) { pop(); this.hold(what); }

  blocksPanel() {
    return [h('h2', {}, 'Blocks'), h('div.pick-row', {}, GROUPS.map(([id, icon, label]) => h('button.chip.icon' + (this.group === id ? '.on' : ''), { title: label, 'aria-label': label, onclick: () => { pop(); this.group = id; this.showPanel(); } }, icon))),
      h('div.tile-scroll', {}, h('div.tiles.small', {}, blocksIn(this.group).map((b) => this.tile(blockIcon(b.id), b.label, this.holds('block', { id: b.id }), () => this.take({ kind: 'block', id: b.id }))))),
      this.holding.kind === 'block' && h('p.tip', {}, h('b', {}, BLOCKS[this.holding.id].label), blockTip(this.holding.id))];
  }
  buildsPanel() { return [h('h2', {}, 'Buildings'), h('div.tile-scroll', {}, h('div.tiles', {}, Object.entries(BUILDS).filter(([, b]) => !b.friends).map(([k, b]) => this.tile(b.icon, b.label, this.holds('build', { style: k }), () => { this.turn = 0; this.take({ kind: 'build', style: k }); }, true))))]; }
  peoplePanel() {
    const o = this.holding.kind === 'thing' && this.holding.t.type === 'char' ? this.holding.t : null, c = o && this.cast.find((p) => p.id === o.char);
    for (const u of this.urls || []) URL.revokeObjectURL(u);
    this.urls = [];
    return [h('h2', {}, 'People'),
      h('div.tiles', {}, this.cast.map((p) => {
        let pic = '🙂';
        if (p.picture) { pic = URL.createObjectURL(p.picture); this.urls.push(pic); }
        const t = this.tile(pic, p.name || 'No name yet', this.holds('thing', { char: p.id }), () => { this.turn = 0; this.take({ kind: 'thing', t: { type: 'char', char: p.id } }); });
        t.classList.add('with-job'); t.append(h('span.job-badge', {}, ROLES[jobOf(p).role].icon));
        return t;
      }), this.tile(goodiePicture('start'), 'Where you start', this.holds('thing', { type: 'start' }), () => { this.turn = 0; this.take({ kind: 'thing', t: { type: 'start' } }); })),
      ...(c ? this.charControls(o, c, (fn) => { fn(o); this.showPanel(); }) : [h('p.tip', {}, 'Pick somebody, then tap where they go.')]),
      h('button.btn.btn-soft', { onclick: async () => { pop(); await this.leave(); this.onCast(); } }, '✏️ Characters'), h('button.btn.btn-soft', { onclick: async () => { pop(); await this.leave(); this.onJobs(); } }, '💼 Jobs')];
  }
  /** What one bad guy or friend does here. change(fn) runs fn on the thing. */
  charControls(t, c, change) {
    const job = jobOf(c), how = t.how || (job.role === 'hero' ? 'wander' : job.how), list = job.role === 'bad' ? HOWS : FRIENDS;
    return [h('div.pick-row.wrap', {}, Object.entries(list).map(([k, [icon, label]]) => h('button.chip' + (how === k ? '.on' : ''), { onclick: () => { pop(); change((o) => { o.how = k; }); } }, `${icon} ${label}`))),
      job.role === 'bad' && flip('👑', 'The boss', t.boss, (on) => change((o) => { o.boss = on; if (on && !this.level.win.boss && o.id) this.level.win.boss = true; }), 'Very big and very strong')];
  }
  weaponPanel() { return [h('h2', {}, 'Weapons to find'), h('div.tile-scroll', {}, h('div.tiles', {}, Object.keys(WEAPONS).map((k) => this.tile(pictureOf('weapon', k), armName(k), this.holds('thing', { type: 'weapon', style: k }), () => this.take({ kind: 'thing', t: { type: 'weapon', style: k } })))))]; }
  goodiePanel() {
    return [h('h2', {}, 'Goodies'), h('div.tiles', {}, Object.entries(GOODIES).map(([k, g]) => this.tile(goodiePicture(k), g.label, this.holds('thing', { type: 'goodie', style: k }), () => this.take({ kind: 'thing', t: { type: 'goodie', style: k } }), true)),
      this.tile(goodiePicture('flag'), 'Flag', this.holds('thing', { type: 'flag' }), () => this.take({ kind: 'thing', t: { type: 'flag' } }), true)), h('p.tip', {}, 'The flag is where you win.')];
  }
  thingPanel() {
    const rides = Object.keys(VEHICLES), others = Object.keys(THINGS).filter((k) => !rides.includes(k)), one = (k, label) => this.tile(pictureOf('thing', k), label || k, this.holds('thing', { type: 'thing', style: k }), () => { this.turn = 0; this.take({ kind: 'thing', t: { type: 'thing', style: k } }); }, !!label);
    const sign = (big, label) => this.tile(signPicture(big), label, this.holds('thing', { type: 'sign', big }), () => { this.turn = this.facing(); this.take({ kind: 'thing', t: { type: 'sign', big } }); }, true);
    return [h('h2', {}, 'Things'), h('div.tile-scroll', {}, h('h3', {}, 'It makes new games'), h('div.tiles.signs', {}, this.tile(machinePicture(), 'Game machine', this.holds('thing', { type: 'machine' }), () => { this.turn = this.facing(); this.take({ kind: 'thing', t: { type: 'machine' } }); }, true)),
      h('h3', {}, 'Signs to write on'), h('div.tiles.signs', {}, sign(false, 'Small sign'), sign(true, 'Big sign')), h('h3', {}, 'You can drive these'), h('div.tiles', {}, rides.map((k) => one(k, VEHICLES[k].label))),
      h('h3', {}, 'They move'), h('div.tiles', {}, [['up', [0, 4, 0]], ['side', [5, 0, 0]], ['along', [0, 0, 5]]].map(([k, by]) => this.tile(WAYS[k][0], WAYS[k][1], this.hand === 'put' && this.holding.t?.type === 'mover' && this.holding.t.way === k, () => { this.turn = 0; this.take({ kind: 'thing', t: { type: 'mover', way: k, w: 3, d: 3, by, secs: 3.5 } }); }, true))),
      h('h3', {}, 'They stand still'), h('div.tiles', {}, others.map((k) => one(k))))];
  }
  placePanel() {
    const { level } = this;
    return [h('h2', {}, 'The sky'), h('div.tiles.big', {}, [...(level.journey ? [['journey', ['🌅', 'Morning to night']]] : []), ...Object.entries(SKY_NAMES)].map(([k, [icon, label]]) => this.tile(icon, label, level.sky === k, () => { pop(); this.begin(); level.sky = k; this.hang(); this.commit(); this.showPanel(); }, true))),
      this.openWorld && this.game.land !== 'flat' && h('button.btn.btn-soft', { onclick: () => this.newIsland() }, '🎲 A new island')];
  }
  async newIsland() {
    pop();
    if (!await confirmDialog({ icon: '🏝️', text: 'Make a whole new island? The one you have now goes away.', yes: 'New island', no: 'Keep this one', danger: true })) return;
    await this.save();
    const old = this.level, l = makeIsland({ cast: this.cast, movieId: this.game.id });
    this.levels = [];
    await this.addLevel(l);
    await db.deleteLevel(old.id); await db.deleteSave(old.id);
    tada();
  }
  rulesPanel() {
    const { level, game } = this, has = { flag: level.things.some((t) => t.type === 'flag'), boss: level.things.some((t) => t.boss), all: level.things.some((t) => t.type === 'goodie' && GOODIES[t.style]?.count) }, need = { flag: 'Put a flag in first. It is in Goodies.', boss: 'Make a bad guy the boss first. Look in People.', all: 'Put some coins in first. They are in Goodies.' };
    return [h('h2', {}, 'How do you win?'), ...Object.entries(WINS).map(([k, [icon, label]]) => flip(icon, label, level.win[k], (on) => { this.begin(); level.win[k] = on; this.commit(); if (on && !has[k]) toast(need[k]); this.showPanel(); }, level.win[k] && !has[k] ? need[k] : '')),
      !Object.values(level.win).some(Boolean) && h('p.tip', {}, 'No way to win: just play as long as you like!'), h('h2', {}, 'Rules'),
      flip('🔨', 'Blocks can break', level.smash !== false, (on) => { this.begin(); level.smash = on; this.commit(); }), flip('🧱', 'Creative mode', game.creative, (on) => { game.creative = on; this.touch(); }, 'You get all the blocks')];
  }

  /** The buttons for something that is already in the level. */
  pickedPanel(t) {
    const c = t.type === 'char' && this.cast.find((o) => o.id === t.char), change = (fn, show = true) => this.edit(fn, show), turn = (by) => () => { pop(); change((o) => { o.turn = ((o.turn || 0) + by + PI * 2) % (PI * 2); }, false); };
    const name = c ? c.name || ROLES[jobOf(c).role].label : t.type === 'weapon' ? armName(t.style) : t.type === 'goodie' ? GOODIES[t.style].label : t.type === 'mover' ? 'Moving platform' : t.type === 'start' ? 'You start here' : t.type === 'flag' ? 'The flag' : t.type === 'sign' ? (t.big ? 'Big sign' : 'Small sign') : t.type === 'machine' ? 'Game machine' : ['critter', 'sight'].includes(t.type) ? spotLabel(t.style) : VEHICLES[t.style]?.label || t.style;
    const step = (label, key, lo, hi) => h('div.stepper', {}, h('span', {}, label), h('button', { 'aria-label': 'Less', onclick: () => { if (t[key] <= lo) { nope(); return; } pop(); change((o) => { o[key]--; }); } }, '−'), h('b.count', {}, t[key]), h('button', { 'aria-label': 'More', onclick: () => { if (t[key] >= hi) { nope(); return; } pop(); change((o) => { o[key]++; }); } }, '+'));
    const far = t.by ? hypot(...t.by) : 0;
    return [h('header.picked', {}, h('h2', {}, name), h('button.round', { title: 'Done', 'aria-label': 'Done', onclick: () => { unpop(); this.flushEdit(); this.select(null); } }, '✓')),
      ...(c ? this.charControls(t, c, (fn) => change(fn)) : []),
      ...(t.type === 'sign' ? [h('button.sign-says' + (t.text ? '' : '.empty'), { title: 'Write on it', 'aria-label': 'Write on it', style: { background: t.color || SIGN_COLOR, color: inkOn(t.color) }, onclick: () => { pop(); this.write(t.id); } }, t.text || 'Nothing yet'),
        h('button.btn.btn-go', { onclick: () => { pop(); this.write(t.id); } }, '✏️ Write'),
        h('div.pick-row', {}, [[false, 'Small'], [true, 'Big']].map(([big, label]) => h('button.chip' + (!!t.big === big ? '.on' : ''), { 'aria-pressed': String(!!t.big === big), onclick: () => { pop(); change((o) => { o.big = big; }); } }, label)))] : []),
      t.type === 'machine' && h('p.tip', {}, 'Walk up to it while you play. It makes new games!'),
      t.type === 'sight' && h('p.tip', {}, 'Something to spot on the hike. It goes in the hiking book!'),
      t.type !== 'mover' && t.type !== 'sight' && h('div.tools.few', {}, h('button.tool', { 'aria-label': 'Turn left', onclick: turn(PI / 4) }, h('span', {}, arrow('left')), 'Turn'), h('button.tool', { 'aria-label': 'Turn right', onclick: turn(-PI / 4) }, h('span', {}, arrow('right')), 'Turn')),
      ['char', 'thing', 'goodie', 'critter'].includes(t.type) && slider('How big', '🐜', '🐘', 0.4, 3, t.size || 1, (v) => change((o) => { o.size = v; }, false)),
      ...(t.type === 'mover' ? [step('↔️ Wide', 'w', 1, 12), step('↕️ Deep', 'd', 1, 12),
        h('div.pick-row', {}, Object.entries(WAYS).map(([k, [icon, label]]) => h('button.chip' + ((t.way || 'up') === k ? '.on' : ''), { title: label, 'aria-label': label, onclick: () => { pop(); change((o) => { o.way = k; o.by = k === 'up' ? [0, far, 0] : k === 'side' ? [far, 0, 0] : [0, 0, far]; }); } }, icon))),
        slider('How far it goes', '🤏', '📏', 1, 24, far || 4, (v) => change((o) => { const n = round(v); o.by = o.by.map((b) => sign(b) * n); }, false)), slider('How fast', '🐇', '🐢', 1, 10, t.secs || 4, (v) => change((o) => { o.secs = v; }, false))] : []),
      (t.type === 'mover' || t.type === 'thing' || t.type === 'sign' || t.type === 'machine' || (t.type === 'weapon' && !NO_COLOR.includes(t.style))) && swatches(t.color, (color) => change((o) => { o.color = color; }, false), () => this.showPanel()),
      h('div.tools.few', {}, h('button.tool', { onclick: () => { pop(); change((o) => { o.y += 0.5; }, false); } }, h('span', {}, '⬆️'), 'Up'), h('button.tool', { onclick: () => { pop(); change((o) => { o.y = max(0, o.y - 0.5); }, false); } }, h('span', {}, '⬇️'), 'Down'),
        t.type !== 'start' && h('button.tool', { onclick: () => { const { id, x, y, z, turn: way, ...rest } = t; void id; void x; void y; void z; this.turn = round((way || 0) / (PI / 4)) % 8; this.take({ kind: 'thing', t: structuredClone(rest) }); } }, h('span', {}, '👯'), 'Copy')),
      t.type !== 'start' && h('button.btn.btn-danger', { onclick: () => this.remove(t.id) }, '🗑️ Throw away')];
  }

  async close() {
    this.flushEdit();
    const saved = this.save();
    this.pad.close();
    for (const [who, what, fn, more] of this.spots) who.removeEventListener(what, fn, more);
    for (const u of this.urls || []) URL.revokeObjectURL(u);
    setView(null);
    this.clear(); freePaints(this.paints);
    await saved;
  }
}

const _v = new THREE.Vector3();
/** What a special block does. */
function blockTip(id) { const b = BLOCKS[id]; return b.bounce ? ' throws you up high.' : b.boost ? ' makes you run fast.' : b.tnt ? ' blows up when you hit it.' : b.surprise ? ' has something inside.' : b.hurts || b.touch ? ' hurts!' : b.slippery ? ' is slippery.' : b.climb ? ' is for climbing.' : b.sticky ? ' is sticky.' : b.light ? ' shines in the dark.' : b.liquid ? ' is for swimming.' : ''; }
/** A see-through box with bright edges, one block big. */
function frameMesh() {
  const g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
  const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: '#ffe14d', transparent: true, opacity: 0.22, depthWrite: false, fog: false })), edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.95, fog: false }));
  fill.renderOrder = 3; edges.renderOrder = 4;
  g.add(fill, edges); g.visible = false;
  return g;
}
