// The character maker: pick a body, stretch it, paint it, and stick things on.

import * as THREE from 'three';
import * as db from './db.js?v=2';
import { h, confirmDialog, checkIcon, arrow } from './ui.js?v=2';
import { BODIES, BODY_ORDER, otherSide } from './bodies.js?v=2';
import { cubeFromUv, mirrored, toCube } from './shapes.js?v=2';
import { CATALOG, buildPart, dispose } from './parts.js?v=2';
import { MOUTHS, buildMouth } from './mouths.js?v=2';
import { Puppet, blankCharacter, blankPaint } from './puppet.js?v=2';
import { Painter, PATTERNS, STAMPS, stampTexture, hexToRgb } from './paint.js?v=2';
import { getRenderer, addLights, setView, photograph } from './studio.js?v=2';
import { pop, unpop, splat, whoosh, tada } from './sound.js?v=2';

const TABS = [
  ['body', '🧍', 'Body'], ['size', '📏', 'Size'], ['color', '🎨', 'Color'], ['eye', '👀', 'Eyes'], ['mouth', '👄', 'Mouth'],
  ['nose', '👃', 'Nose'], ['shoes', '👟', 'Shoes'], ['gloves', '🧤', 'Gloves'], ['weapon', '⚔️', 'Weapons'], ['deco', '🎩', 'Decorate'],
];
const COLORS = ['#e4312b', '#ff7a1a', '#ffc21a', '#8fd129', '#2fa84f', '#19b8b0', '#35b6f2', '#2a62d8', '#6a3fd0', '#b04fe0', '#ff4fa0', '#ffb3cf',
  '#f7d0ac', '#e2a171', '#a8683c', '#6b3f22', '#ffffff', '#c3c9d1', '#6d7580', '#17181d'];
const BRUSHES = [0.014, 0.03, 0.06, 0.115];
const SIZES = [
  ['size', 'How big', '🐜', '🐘', 0.35, 2.4], ['tall', 'How tall', '⬇️', '⬆️', 0.6, 1.8],
  ['wide', 'How wide', '🥖', '🍞', 0.65, 1.7], ['head', 'Head', '🤏', '🎈', 0.65, 1.75],
];
const copy = (d) => { const { paint, picture, ...rest } = d; void paint; void picture; return structuredClone(rest); };

// ---------- pictures for the buttons ----------

const pictures = new Map();
function pictureOf(kind, style) {
  const key = kind + '/' + style;
  if (pictures.has(key)) return pictures.get(key);
  let object, view = { size: 132, yaw: 0.35 }, clean;
  if (kind === 'body') {
    const p = new Puppet();
    p.show({ ...blankCharacter('', ''), body: style });
    p.still = true; p.pose();
    object = p.object; clean = () => p.free();
  } else if (kind === 'mouth') {
    const m = buildMouth(style);
    if (!MOUTHS[style].solid) m.place((x, y, lift, out = new THREE.Vector3()) => out.set(x, y, lift - x * x * 0.9), 1);
    m.setOpen(style === 'smile' || style === 'lips' || style === 'sad' || style === 'straight' ? 0 : 0.35);
    object = m.object; view = { size: 132, yaw: style === 'beak' ? 0.7 : 0.12, pitch: 0.05 }; clean = () => dispose(object);
  } else {
    object = buildPart(kind, style);
    if (kind === 'shoes') view = { size: 132, yaw: 0.9, pitch: 0.3, margin: 0.86 };
    if (kind === 'eye' || kind === 'nose') view = { size: 132, yaw: 0.25 };
    if (kind === 'weapon' && CATALOG.weapon[style].hold === 'up') object.rotation.z = -0.6;
    if (kind === 'weapon' && CATALOG.weapon[style].hold === 'aim') view = { size: 132, yaw: 1.15, pitch: 0.15 };
    if (style === 'bow') view = { size: 132, yaw: 1.3 };
    if (kind === 'deco' && CATALOG.deco[style].stand === 'back') view = { size: 132, yaw: style === 'tail' || style === 'spikes' ? 1.1 : 0.3, pitch: 0.1 };
    if (kind === 'deco' && CATALOG.deco[style].stand === 'top') view = { size: 132, yaw: 0.5, pitch: 0.28 };
    clean = () => dispose(object);
  }
  const url = photograph(object, view).toDataURL();
  clean();
  pictures.set(key, url);
  return url;
}

// ---------- the room ----------

function buildRoom(scene) {
  scene.background = new THREE.Color('#a9dcea');
  // Floor and wall in one smooth sweep.
  const pts = [[14, 0], [-2.2, 0]];
  for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push([-2.2 - Math.sin(a) * 1.4, 1.4 - Math.cos(a) * 1.4]); }
  pts.push([-3.6, 12]);
  const pos = [], idx = [];
  pts.forEach(([z, y], i) => { pos.push(-22, y, z, 22, y, z); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const sweep = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#7cc7dd', emissive: '#7cc7dd', emissiveIntensity: 0.22, roughness: 0.95, side: THREE.DoubleSide }));
  sweep.receiveShadow = true;
  scene.add(sweep);

  const table = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.09, 72), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }));
  table.position.y = -0.046;
  table.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.13, 0.022, 12, 90), new THREE.MeshStandardMaterial({ color: '#ffb81f', roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.012;
  scene.add(table, rim);

  // A height chart, so "how big" means something.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1536;
  const x = c.getContext('2d');
  x.fillStyle = '#fff7e3'; x.fillRect(0, 0, 256, 1536);
  x.fillStyle = '#e4483b'; x.fillRect(0, 0, 14, 1536); x.fillRect(242, 0, 14, 1536);
  x.fillStyle = '#24304a'; x.textAlign = 'left'; x.textBaseline = 'middle';
  for (let i = 1; i < 24; i++) {
    const y = 1536 - i * 64;
    x.fillRect(14, y - 3, i % 2 ? 46 : 92, 6);
    if (i % 2 === 0) { x.font = '700 66px Fredoka, sans-serif'; x.fillText(String(i / 2), 124, y + 3); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const chart = new THREE.Mesh(new THREE.BoxGeometry(0.78, 4.68, 0.04), [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial(i === 4 ? { map: tex, roughness: 0.8 } : { color: '#e4483b' })));
  chart.position.set(-1.75, 2.34, -1.75);
  chart.castShadow = true;
  scene.add(chart);
  return chart;
}

// ---------- the screen ----------

export class Maker {
  constructor(movie, cast, { onDone, onBack }) {
    this.movie = movie;
    this.cast = cast;
    this.onDone = onDone;
    this.onBack = onBack;
    this.tab = 'body';
    this.tool = 'brush';
    this.color = '#ffc21a';
    this.brush = 2;
    this.stampKind = '⭐';
    this.stampSize = 1;
    this.patternKind = 'stripes';
    this.fillAll = false;
    this.hand = 'R';
    this.selected = null;            // item id
    this.yaw = 0.35; this.pitch = 0.1; this.zoom = 1;
    this.dirtyPaint = new Set();
    this.pointers = new Map();
    this.stash = {};

    this.renderer = getRenderer();
    this.painter = new Painter(this.renderer);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    addLights(this.scene);
    buildRoom(this.scene);
    this.ray = new THREE.Raycaster();
    this.tall = 1.9;
    this.element = this.buildScreen();
    this.listen();
  }

  async start() {
    setView(this);
    this.showTab('body');
    if (!this.cast.length) await this.addCharacter(false);
    else await this.choose(this.cast[0]);
  }

  // ---------- characters ----------

  async addCharacter(save = true) {
    if (save) await this.save();
    const c = blankCharacter(this.movie.id, db.uid());
    // Give each new character a different shirt, so the cast is easy to tell apart.
    c.body = 'person';
    if (this.cast.length) c.colors.torso = c.colors.armL = c.colors.armR = ['#2fa84f', '#6a3fd0', '#ff7a1a', '#19b8b0', '#ff4fa0', '#2a62d8'][(this.cast.length - 1) % 6];
    this.cast.push(c);
    await this.choose(c, false);
    this.touch();
    this.showTab('body');
  }

  async choose(c, save = true) {
    if (save && this.data) await this.save();
    this.dropPuppet();
    this.data = c;
    this.selected = null;
    this.stash = {};
    this.past = []; this.future = [];
    this.puppet = new Puppet();
    this.puppet.show(c);
    this.scene.add(this.puppet.object);
    this.yaw = 0.35;
    this.nameBox.value = c.name;
    this.measure();
    this.showCast();
    this.showPanel();
    this.showUndo();
    // No touching until the painting is back on, or it could get lost.
    this.loading = this.puppet;
    try { await this.puppet.loadPaint(); } finally { if (this.loading === this.puppet) this.loading = null; }
  }

  dropPuppet() {
    if (!this.puppet) return;
    for (const p of this.puppet.parts.values()) p.canvas?.dispose();
    this.puppet.free();
    this.forget(this.past); this.forget(this.future);
    this.puppet = null;
  }

  async removeCharacter() {
    const name = this.data.name || 'this character';
    if (!await confirmDialog({ icon: '🗑️', text: `Throw away ${name}?`, yes: 'Throw away', no: 'Keep', danger: true })) return;
    const gone = this.data, i = this.cast.indexOf(gone);
    this.unsaved = false;
    await this.save();                     // let a save that has started finish first
    this.cast.splice(i, 1);
    this.data = null;
    await db.deleteCharacter(gone.id);
    unpop();
    if (this.cast.length) await this.choose(this.cast[Math.max(0, i - 1)], false);
    else await this.addCharacter(false);
  }

  // ---------- saving ----------

  /** Something changed: save soon, but not in the middle of a brush stroke. */
  touch() {
    this.unsaved = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.gesture ? this.touch() : this.save()), 900);
  }

  /** Saves now. Saves wait in line, so two never get mixed up. */
  save() {
    clearTimeout(this.timer);
    this.saving = (this.saving || Promise.resolve()).then(() => this.saveNow());
    return this.saving;
  }

  async saveNow() {
    if (!this.data || !this.unsaved) return;
    this.unsaved = false;
    const data = this.data, puppet = this.puppet;
    try {
      for (const name of [...this.dirtyPaint]) {
        // Cross it off first: if it is painted again meanwhile, it goes back on the list.
        this.dirtyPaint.delete(name);
        const part = puppet.parts.get(name);
        if (!part) continue;
        const blob = await this.painter.toBlob(part);
        if (puppet.parts.get(name) !== part) continue;      // got a new body meanwhile
        const paint = { ...data.paint };
        if (blob) paint[name] = blob; else delete paint[name];
        data.paint = paint;
      }
      data.paint = Object.fromEntries(Object.entries(data.paint).filter(([name]) => puppet.parts.has(name)));
      data.picture = await this.portrait(puppet);
      await db.putCharacter(data);
      this.movie.updated = Date.now();
      await db.putMovie(this.movie);
      this.saveNote.hidden = true;
    } catch (e) {
      console.error(e);
      this.unsaved = true;
      this.saveNote.hidden = false;
    }
    if (this.data === data) this.showCast();
  }

  portrait(puppet) {
    const turn = puppet.object.rotation.y, still = puppet.still;
    puppet.object.rotation.y = 0;
    puppet.still = true; puppet.pose();
    const c = photograph(puppet.object, { size: 256, yaw: 0.3, pitch: 0.06, margin: 1.04 });
    puppet.object.rotation.y = turn;
    puppet.still = still;
    this.scene.add(puppet.object);
    return new Promise((done) => c.toBlob(done, 'image/png'));
  }

  // ---------- undo ----------

  capture(names) {
    const paint = new Map();
    for (const n of names) { const p = this.puppet.parts.get(n); if (p) paint.set(n, this.painter.snapshot(p)); }
    return { data: copy(this.data), paint };
  }
  painted() { return [...this.puppet.parts.values()].filter((p) => p.canvas || p.mesh.material.map !== blankPaint).map((p) => p.name); }
  forget(list) { for (const step of list || []) for (const t of step.paint.values()) t?.dispose(); }

  /** Remembers how things are, before a change. names: the parts about to be painted. */
  remember(names = [], group = null) {
    if (group && group === this.lastGroup && performance.now() - this.lastTime < 1500) { this.lastTime = performance.now(); return; }
    this.lastGroup = group; this.lastTime = performance.now();
    this.past.push(this.capture(names));
    // Remember 24 steps, or fewer when they hold a lot of painting.
    const weight = (step) => [...step.paint.values()].reduce((n, t) => n + (t ? t.width * t.height * 4 : 0), 0);
    let total = this.past.reduce((n, step) => n + weight(step), 0);
    while (this.past.length > 24 || (total > 96e6 && this.past.length > 4)) { total -= weight(this.past[0]); this.forget(this.past.splice(0, 1)); }
    this.forget(this.future);
    this.future = [];
    this.showUndo();
  }

  step(from, to) {
    const s = from.pop();
    if (!s) return;
    const swap = s.data.body !== this.data.body;
    to.push(this.capture(swap ? this.painted() : [...s.paint.keys()]));
    const { paint, picture } = this.data;
    for (const k of Object.keys(this.data)) delete this.data[k];
    Object.assign(this.data, s.data, { paint, picture });
    if (swap) this.dropCanvases();
    this.puppet.show(this.data);
    for (const [name, snap] of s.paint) {
      const p = this.puppet.parts.get(name);
      if (p) { this.painter.restore(p, snap); this.dirtyPaint.add(name); }
      snap?.dispose();
    }
    this.lastGroup = null;
    if (!this.data.items.some((i) => i.id === this.selected)) this.selected = null;
    this.nameBox.value = this.data.name;
    this.measure();
    this.showPanel(); this.showUndo();
    this.touch();
    whoosh();
  }
  undo() { this.step(this.past, this.future); }
  redo() { this.step(this.future, this.past); }
  showUndo() { this.undoBtn.disabled = !this.past.length; this.redoBtn.disabled = !this.future.length; }
  dropCanvases() { for (const p of this.puppet.parts.values()) p.canvas?.dispose(); this.data.paint = {}; }

  /** Runs a change to the description, then shows and saves it. */
  change(fn, group = null) {
    this.remember([], group);
    fn(this.data);
    this.puppet.show(this.data);
    this.measure();
    this.touch();
  }

  // ---------- bodies ----------

  setBody(body) {
    const d = this.data, old = this.puppet;
    if (body === d.body || this.loading) return;
    const names = this.painted();
    this.remember(names);
    // Remember the paint on this body, in case Isaac comes back to it.
    this.forget([this.stash[d.body]].filter(Boolean));
    this.stash[d.body] = { data: { colors: { ...d.colors } }, paint: this.capture(names).paint };
    const before = d.items.map((i) => old.spotFor(i.kind, i.style));
    this.dropCanvases();
    d.body = body;
    d.colors = { ...(this.stash[body]?.data.colors || {}) };
    const items = d.items;
    d.items = [];
    old.show(d);
    // Move each thing to the matching place on the new body.
    items.forEach((item, i) => {
      const was = before[i], now = old.spotFor(item.kind, item.style);
      if (item.part === was.part || !old.parts.has(item.part)) {
        const v = new THREE.Vector3(...item.at);
        if (item.part === was.part) v.sub(new THREE.Vector3(...was.at)).add(new THREE.Vector3(...now.at)); else v.set(...now.at);
        item.at = toCube(v).toArray();
        item.part = now.part;
      }
    });
    d.items = items;
    old.show(d);
    for (const [name, snap] of this.stash[body]?.paint || []) if (snap && old.parts.has(name)) { this.painter.restore(old.parts.get(name), snap); this.dirtyPaint.add(name); }
    this.measure();
    old.play('jump');
    pop();
    this.touch();
    this.showPanel();
  }

  // ---------- things to stick on ----------

  itemsOf(kind) { return this.data.items.filter((i) => i.kind === kind); }
  item() { return this.data.items.find((i) => i.id === this.selected); }

  tapStyle(kind, style) {
    if (kind === 'shoes' || kind === 'gloves') {
      const on = this.data[kind]?.style === style;
      this.change((d) => { d[kind] = on ? null : { style, color: null }; });
      on ? unpop() : pop();
    } else if (kind === 'weapon') {
      const on = this.data.weapons[this.hand]?.style === style;
      this.change((d) => { d.weapons[this.hand] = on ? null : { style, color: null }; });
      on ? unpop() : pop();
    } else if (kind === 'deco') this.add('deco', style);
    else {
      const have = this.itemsOf(kind);
      if (!have.length) this.add(kind, style);
      else {
        // Change the one that is picked, or all of them.
        const picked = this.item()?.kind === kind && !this.item().pair ? [this.item()] : have;
        this.change(() => { for (const i of picked) { i.style = style; i.color = null; } });
        pop();
      }
    }
    this.showPanel();
  }

  add(kind, style, extra = {}) {
    const spot = this.puppet.spotFor(kind, style);
    const item = { id: db.uid(), kind, style, color: null, size: 1, turn: 0, pair: !!spot.pair, part: spot.part, at: spot.at, ...extra };
    this.change((d) => d.items.push(item));
    this.selected = item.id;
    if (kind === 'deco' && CATALOG.deco[style].stand === 'back') this.turnTo(Math.PI - 0.5); else if (kind === 'deco') this.turnTo(0.3);
    pop();
  }

  oneMoreEye() {
    const last = this.itemsOf('eye').at(-1);
    const f = this.puppet.def.face, n = this.itemsOf('eye').length;
    this.add('eye', last?.style || 'round', { pair: false, at: toCube(new THREE.Vector3(n > 1 ? (n % 2 ? 0.3 : -0.3) : 0, f.eyes[1] + 0.38, 1)).toArray(), color: last?.color || null });
    this.showPanel();
  }

  takeOff() {
    const kind = this.tab;
    this.change((d) => {
      if (kind === 'shoes' || kind === 'gloves') d[kind] = null;
      else if (kind === 'weapon') d.weapons[this.hand] = null;
      else d.items = d.items.filter((i) => (this.item()?.kind === kind ? i.id !== this.selected : i.kind !== kind));
    });
    this.selected = null;
    unpop();
    this.showPanel();
  }

  /** What the size, turn and color buttons change right now. */
  target() {
    const d = this.data;
    if (this.tab === 'shoes' || this.tab === 'gloves') return d[this.tab];
    if (this.tab === 'weapon') return d.weapons[this.hand];
    const item = this.item();
    if (item && item.kind === this.tab) return item;
    return this.itemsOf(this.tab).at(-1) || null;
  }

  // ---------- pointing at the character ----------

  aim(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / window.innerWidth * 2 - 1, 1 - y / window.innerHeight * 2), this.camera); }

  hitBody(x, y) {
    this.aim(x, y);
    const meshes = [...this.puppet.parts.values()].filter((p) => p.mesh.visible).map((p) => p.mesh);
    const hit = this.ray.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    const part = this.puppet.parts.get(hit.object.userData.part);
    const cube = cubeFromUv(hit.uv.x, hit.uv.y, part.spec.paint);
    return { part, cube, distance: hit.distance, spot: part.joint.worldToLocal(hit.point.clone()), out: part.surface.normal(cube) };
  }

  hitThing(x, y) {
    this.aim(x, y);
    const all = [...this.puppet.stuck.values(), ...this.puppet.wears.values()].map((v) => v.object);
    const hit = this.ray.intersectObjects(all, true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !o.userData.item && !o.userData.wear) o = o.parent;
    return o && { ...o.userData, distance: hit.distance };
  }

  listen() {
    const canvas = this.renderer.domElement;
    this.handlers = {
      pointerdown: (e) => this.down(e), pointermove: (e) => this.move(e), pointerup: (e) => this.up(e), pointercancel: (e) => this.up(e),
      wheel: (e) => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0012)); },
      contextmenu: (e) => e.preventDefault(),
    };
    for (const [k, fn] of Object.entries(this.handlers)) canvas.addEventListener(k, fn, { passive: false });
    this.keys = (e) => {
      if (e.target.matches('input') || document.querySelector('.backdrop')) return;
      const z = e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey);
      if (z) { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.item()) this.takeOff();
      if (e.key === 'ArrowLeft') this.turnTo(this.yaw - 0.5);
      if (e.key === 'ArrowRight') this.turnTo(this.yaw + 0.5);
    };
    window.addEventListener('keydown', this.keys);
    this.hide = () => { if (document.visibilityState === 'hidden') this.save(); };
    document.addEventListener('visibilitychange', this.hide);
  }

  down(e) {
    if (e.button > 0 || this.loading || !this.data) return;
    document.activeElement?.blur?.();
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {                       // two fingers: turn and zoom instead
      if (this.gesture?.kind === 'paint') { this.gesture = null; this.undo(); this.forget(this.future.splice(-1)); this.showUndo(); }
      const [a, b] = [...this.pointers.values()];
      this.gesture = { kind: 'pinch', gap: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;
    const x = e.clientX, y = e.clientY, body = this.hitBody(x, y);
    this.gesture = { kind: 'turn', x, y, startX: x, startY: y, moved: false };
    if (this.tab === 'color') {
      if (body && (this.tool === 'brush' || this.tool === 'eraser')) this.startStroke(body, x, y);
      return;
    }
    const thing = this.hitThing(x, y);
    if (thing && (!body || thing.distance < body.distance + 0.05)) {
      if (thing.item) {
        const item = this.data.items.find((i) => i.id === thing.item);
        this.selected = item.id;
        this.gesture = { kind: 'drag', item, twin: thing.twin, startX: x, startY: y, moved: false };
        if (this.tab !== item.kind) this.showTab(item.kind); else this.showPanel();
      } else {
        this.selected = null;
        if (thing.wear.slot === 'weapon') this.hand = thing.wear.side;
        this.showTab(thing.wear.slot);
      }
    }
  }

  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    const g = this.gesture;
    if (!g) return;
    if (g.kind === 'pinch') {
      const [a, b] = [...this.pointers.values()];
      if (!b) return;
      const gap = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2;
      this.zoomBy(gap / (g.gap || 1));
      this.yaw += (x - g.x) * 0.01; this.aimYaw = null;
      g.gap = gap; g.x = x;
      return;
    }
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 6) g.moved = true;
    if (g.kind === 'paint') return this.stroke(e.clientX, e.clientY);
    if (g.kind === 'turn' && g.moved) {
      this.aimYaw = null;
      this.yaw += dx * 0.011;
      this.pitch = Math.max(-0.12, Math.min(1.25, this.pitch + dy * 0.007));
    }
    if (g.kind === 'drag' && g.moved) {
      const hit = this.hitBody(e.clientX, e.clientY);
      if (!hit) return;
      if (!g.saved) { this.remember(); g.saved = true; }
      const at = hit.cube.toArray();
      g.item.at = g.twin ? mirrored(at) : at;
      g.item.part = g.twin ? otherSide(hit.part.name) : hit.part.name;
      this.puppet.stick();
      this.touch();
    }
  }

  up(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    const g = this.gesture;
    if (g?.kind === 'pinch' && this.pointers.size) return;
    this.gesture = null;
    if (!g) return;
    if (g.kind === 'turn' && !g.moved) {
      if (this.tab === 'color') this.tapPaint(e.clientX, e.clientY);
      else if (this.selected) { this.selected = null; this.showPanel(); }
    }
  }

  // ---------- painting ----------

  startStroke(hit, x, y) {
    this.remember([hit.part.name]);
    this.gesture = { kind: 'paint', x, y, last: hit, saved: new Set([hit.part.name]), hue: 0 };
    this.dab(hit, hit);
  }

  stroke(x, y) {
    const g = this.gesture;
    const steps = Math.max(1, Math.ceil(Math.hypot(x - g.x, y - g.y) / 9));
    for (let i = 1; i <= steps; i++) {
      const hit = this.hitBody(g.x + (x - g.x) * i / steps, g.y + (y - g.y) * i / steps);
      if (hit) {
        if (!g.saved.has(hit.part.name)) {                 // first time this stroke reaches this part
          this.past.at(-1).paint.set(hit.part.name, this.painter.snapshot(hit.part));
          g.saved.add(hit.part.name);
        }
        const joined = g.last && g.last.part === hit.part && g.last.spot.distanceTo(hit.spot) < 0.3;
        this.dab(joined ? g.last : hit, hit);
      }
      g.last = hit;
    }
    g.x = x; g.y = y;
  }

  dab(from, to) {
    let color = null;
    if (this.tool === 'brush') {
      if (this.color === 'rainbow') { this.gesture.hue = (this.gesture.hue + 0.012) % 1; const c = new THREE.Color().setHSL(this.gesture.hue, 0.95, 0.55, THREE.SRGBColorSpace); color = hexToRgb('#' + c.getHexString()); } else color = hexToRgb(this.color);
    }
    this.painter.dab(to.part, from.spot, to.spot, to.out, BRUSHES[this.brush], color);
    this.dirtyPaint.add(to.part.name);
    this.touch();
  }

  tapPaint(x, y) {
    const body = this.hitBody(x, y), thing = this.hitThing(x, y);
    const color = this.color === 'rainbow' ? COLORS[Math.floor(Math.random() * 12)] : this.color;
    if (this.tool === 'bucket' && thing && (!body || thing.distance < body.distance + 0.05)) {
      this.change((d) => {                                  // the bucket colors hats, eyes and weapons too
        if (thing.item) d.items.find((i) => i.id === thing.item).color = color;
        else if (thing.wear.slot === 'weapon') d.weapons[thing.wear.side].color = color;
        else d[thing.wear.slot].color = color;
      });
      splat();
      return;
    }
    if (!body) return;
    const names = this.fillAll && this.tool !== 'stamp' ? [...this.puppet.parts.keys()] : [body.part.name];
    if (this.tool === 'bucket') {
      const had = this.painted();
      this.remember(names.filter((n) => had.includes(n)));
      for (const n of names) {
        this.data.colors[n] = color;
        if (had.includes(n)) { this.painter.clear(this.puppet.parts.get(n)); this.dirtyPaint.add(n); }
      }
      this.puppet.show(this.data);
      splat();
    } else if (this.tool === 'pattern') {
      this.remember(names);
      for (const n of names) { this.painter.pattern(this.puppet.parts.get(n), this.patternKind, hexToRgb(color)); this.dirtyPaint.add(n); }
      splat();
    } else if (this.tool === 'stamp') {
      this.remember(names);
      this.painter.stamp(body.part, { ...body.part.surface.frame(body.cube), p: body.spot }, [0.13, 0.24, 0.42][this.stampSize], stampTexture(this.stampKind));
      this.dirtyPaint.add(body.part.name);
      pop();
    }
    this.touch();
  }

  // ---------- the camera ----------

  turnTo(yaw) { this.aimYaw = yaw; }
  zoomBy(f) { this.zoom = Math.max(0.7, Math.min(3.2, this.zoom * f)); }

  /** Notes how tall the character is, for the camera. */
  measure() {
    const box = new THREE.Box3();
    this.puppet.object.updateMatrixWorld(true);
    for (const p of this.puppet.parts.values()) { p.mesh.geometry.boundingBox || p.mesh.geometry.computeBoundingBox(); box.union(p.mesh.geometry.boundingBox.clone().applyMatrix4(p.mesh.matrixWorld)); }
    this.tall = Math.max(0.3, box.max.y);
    this.broad = Math.max(0.4, box.max.x - box.min.x, box.max.z - box.min.z);
  }

  resize(w, hgt) {
    this.camera.aspect = w / hgt;
    // The buttons cover the sides, so aim at the middle of what is left.
    const left = this.rail?.offsetWidth || 96, right = this.panel?.offsetWidth || 300;
    this.room = { w: Math.max(200, w - left - right), h: Math.max(200, hgt - 212) };
    this.camera.setViewOffset(w, hgt, (right - left) / 2, 16, w, hgt);
    this.camera.updateProjectionMatrix();
    this.size = { w, h: hgt };
  }

  update(dt) {
    if (this.aimYaw != null) {
      const d = Math.atan2(Math.sin(this.aimYaw - this.yaw), Math.cos(this.aimYaw - this.yaw));
      this.yaw += d * Math.min(1, dt * 7);
      if (Math.abs(d) < 0.01) this.aimYaw = null;
    }
    const p = this.puppet;
    if (!p || !this.data) return;
    p.object.rotation.y = this.yaw;
    p.still = !p.act && !p.wantWalk && (this.tab === 'color' || !!this.gesture);
    p.update(dt);
    // Bigger characters look bigger, but always fit.
    const need = Math.max(this.tall * 1.1, (this.broad * 1.2) * this.room.h / this.room.w);
    const show = need * 0.72 + Math.max(need * 0.28, 0.55);
    const tan = Math.tan(this.camera.fov * Math.PI / 360);
    const far = show / 2 / tan * (this.size.h / this.room.h);
    const ease = this.far ? Math.min(1, dt * 8) : 1;
    this.far = (this.far || far) + (far - (this.far || far)) * ease;
    this.midY = (this.midY ?? this.tall / 2) + (this.tall * 0.52 - (this.midY ?? this.tall / 2)) * ease;
    const d = this.far / this.zoom, lookY = this.midY + (this.zoom > 1 ? (this.zoom - 1) * this.tall * 0.1 : 0);
    this.camera.position.set(0, lookY + Math.sin(this.pitch) * d, Math.cos(this.pitch) * d);
    if (this.camera.position.y < 0.08) this.camera.position.y = 0.08;
    this.camera.lookAt(0, lookY, 0);
    this.showRing();
  }

  /** The dotted ring around the thing that is picked. */
  showRing() {
    const item = this.item();
    if (!item || this.tab === 'color') { this.ring.hidden = true; return; }
    const v = this.puppet.stuck.get(item.id);
    if (!v) { this.ring.hidden = true; return; }
    this.camera.updateMatrixWorld();
    const joint = this.puppet.parts.get(v.part).joint;
    joint.updateWorldMatrix(true, false);
    const c = joint.localToWorld(v.center.clone());
    const dist = c.distanceTo(this.camera.position);
    c.project(this.camera);
    const px = v.radius * this.data.shape.size * this.size.h / (2 * Math.tan(this.camera.fov * Math.PI / 360) * dist);
    const r = Math.max(22, px * 1.15);
    this.ring.hidden = false;
    Object.assign(this.ring.style, { width: r * 2 + 'px', height: r * 2 + 'px', transform: `translate(${(c.x + 1) / 2 * this.size.w - r}px, ${(1 - c.y) / 2 * this.size.h - r}px)` });
  }

  // ---------- buttons ----------

  buildScreen() {
    this.undoBtn = h('button.round', { title: 'Undo', 'aria-label': 'Undo', onclick: () => this.undo() }, arrow('undo'));
    this.redoBtn = h('button.round', { title: 'Do it again', 'aria-label': 'Redo', onclick: () => this.redo() }, arrow('redo'));
    this.castBox = h('div.cast');
    this.saveNote = h('div.save-note', { hidden: true, role: 'alert' }, 'This computer is full, so your character did not save.');
    this.rail = h('nav.rail', {}, TABS.map(([id, icon, label]) => h('button.tab', { 'data-tab': id, onclick: () => { this.selected = null; this.showTab(id); pop(); } }, h('span.tab-icon', {}, icon), h('span', {}, label))));
    this.panel = h('aside.panel');
    this.ring = h('div.pick-ring', { hidden: true });
    this.nameBox = h('input.name-box', { maxLength: 24, placeholder: 'Type a name', 'aria-label': "Character's name", autocomplete: 'off', spellcheck: false,
      oninput: () => { this.data.name = this.nameBox.value; this.touch(); }, onkeydown: (e) => { if (e.key === 'Enter') this.nameBox.blur(); } });
    const act = (icon, label, fn) => h('button.act', { onclick: fn }, h('span', {}, icon), label);
    const walkBtn = act('🚶', 'Walk', () => { const on = this.puppet.wantWalk = !this.puppet.wantWalk; walkBtn.classList.toggle('on', on); });
    this.walkBtn = walkBtn;
    const done = h('button.done', { title: 'All my characters are done', 'aria-label': 'All my characters are done', onclick: async () => {
      done.disabled = true;
      await this.save();
      tada();
      this.onDone();
    } }, checkIcon());
    return h('div.maker', {},
      h('header.maker-top', {},
        h('button.round', { title: 'Back to my movies', 'aria-label': 'Back to my movies', onclick: async () => { await this.save(); this.onBack(); } }, '🏠'),
        this.castBox, this.undoBtn, this.redoBtn, done),
      this.saveNote, this.rail, this.panel, this.ring,
      h('footer.maker-bottom', {},
        h('div.name-plate', {}, this.nameBox, h('button.bin', { title: 'Throw this character away', 'aria-label': 'Throw this character away', onclick: () => this.removeCharacter() }, '🗑️')),
        h('div.acts', {}, h('button.act.spin', { 'aria-label': 'Turn left', onclick: () => this.turnTo(this.yaw - Math.PI / 4) }, arrow('left')),
          act('👋', 'Wave', () => this.puppet.play('wave')), walkBtn, act('🦘', 'Jump', () => this.puppet.play('jump')), act('💬', 'Talk', () => this.puppet.play('talk')),
          h('button.act.spin', { 'aria-label': 'Turn right', onclick: () => this.turnTo(this.yaw + Math.PI / 4) }, arrow('right')))),
    );
  }

  showCast() {
    for (const url of this.urls || []) URL.revokeObjectURL(url);
    this.urls = [];
    this.castBox.replaceChildren(...this.cast.map((c) => {
      let pic = '🙂';
      if (c.picture) { const url = URL.createObjectURL(c.picture); this.urls.push(url); pic = h('img', { src: url, alt: '' }); }
      return h('button.cast-pic' + (c === this.data ? '.on' : ''), { title: c.name || 'No name yet', 'aria-label': c.name || 'No name yet', onclick: () => { if (c !== this.data) { pop(); this.choose(c); } } }, pic);
    }), h('button.cast-pic.new', { title: 'Make another character', 'aria-label': 'Make another character', onclick: () => { pop(); this.addCharacter(); } }, '+'));
    this.castBox.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  showTab(id) {
    this.tab = id;
    for (const b of this.rail.children) { b.classList.toggle('on', b.dataset.tab === id); b.setAttribute('aria-pressed', b.dataset.tab === id); }
    this.showPanel();
  }

  showPanel() {
    if (!this.data) return;
    const scroll = () => this.panel.querySelector('.tile-scroll') || this.panel;
    const top = scroll().scrollTop, same = this.panel.dataset.tab === this.tab;
    this.panel.dataset.tab = this.tab;
    const build = { body: () => this.bodyPanel(), size: () => this.sizePanel(), color: () => this.colorPanel() }[this.tab] || (() => this.partPanel(this.tab));
    this.panel.replaceChildren(...build().filter(Boolean));
    scroll().scrollTop = same ? top : 0;
    this.walkBtn.classList.toggle('on', !!this.puppet?.wantWalk);
  }

  tile(kind, style, on, onclick) {
    return h('button.tile' + (on ? '.on' : ''), { 'aria-label': style, 'aria-pressed': String(!!on), onclick }, h('img', { src: pictureOf(kind, style), alt: '', draggable: false }));
  }
  slider(label, small, big, lo, hi, value, oninput, mid = null) {
    // Sliders move evenly in "times bigger", so the middle feels like the middle.
    const input = h('input', { type: 'range', min: '0', max: '1000', step: '1', 'aria-label': label });
    const to = (v) => (mid === 0 ? (v - lo) / (hi - lo) : Math.log(v / lo) / Math.log(hi / lo)), from = (u) => (mid === 0 ? lo + (hi - lo) * u : lo * Math.pow(hi / lo, u));
    input.value = String(Math.round(to(value) * 1000));
    input.addEventListener('input', () => { let v = from(input.value / 1000); const home = mid ?? 1; if (Math.abs(to(v) - to(home)) < 0.022) v = home; oninput(v); });
    return h('label.slide', {}, h('span.slide-name', {}, label), h('span.slide-row', {}, h('span', {}, small), input, h('span', {}, big)));
  }
  swatches(current, pick, extra = []) {
    return h('div.swatches', {}, [...extra, ...COLORS].map((c) => h('button.swatch' + (c === current ? '.on' : ''), {
      style: { background: c === 'rainbow' ? 'conic-gradient(#f33,#fa0,#fe3,#3c4,#3bf,#63f,#f4a,#f33)' : c }, 'aria-label': c === 'rainbow' ? 'Rainbow' : `Color ${c}`, onclick: () => { pop(); pick(c); this.showPanel(); } })),
    h('label.swatch.mix', { title: 'Mix your own color' }, '＋', h('input', { type: 'color', value: /^#/.test(current || '') ? current : '#ff8800', 'aria-label': 'Mix your own color', oninput: (e) => pick(e.target.value), onchange: () => this.showPanel() })));
  }

  bodyPanel() {
    return [h('h2', {}, 'Pick a body'), h('div.tiles.big', {}, BODY_ORDER.map((b) => {
      const t = this.tile('body', b, this.data.body === b, () => this.setBody(b));
      t.append(h('span', {}, BODIES[b].label));
      return t;
    }))];
  }

  sizePanel() {
    return [h('h2', {}, 'Change the size'), ...SIZES.filter(([k]) => k !== 'head' || !BODIES[this.data.body].headless).map(([key, label, small, big, lo, hi]) =>
      this.slider(label, small, big, lo, hi, this.data.shape[key], (v) => this.change((d) => { d.shape[key] = v; }, 'size' + key))),
    h('button.btn.btn-soft', { onclick: () => { this.change((d) => { d.shape = { size: 1, tall: 1, wide: 1, head: 1 }; }); whoosh(); this.showPanel(); } }, 'Back to normal')];
  }

  colorPanel() {
    const tools = [['brush', '🖌️', 'Brush'], ['bucket', '🪣', 'Fill'], ['pattern', '🦓', 'Pattern'], ['stamp', '⭐', 'Stamp'], ['eraser', '🧽', 'Eraser']];
    const t = this.tool;
    const scope = h('div.pick-row', {}, [[false, 'One part'], [true, 'All over']].map(([v, label]) => h('button.chip' + (this.fillAll === v ? '.on' : ''), { onclick: () => { this.fillAll = v; pop(); this.showPanel(); } }, label)));
    return [
      h('div.tools', {}, tools.map(([id, icon, label]) => h('button.tool' + (t === id ? '.on' : ''), { 'aria-pressed': String(t === id), onclick: () => { this.tool = id; pop(); this.showPanel(); } }, h('span', {}, icon), label))),
      (t === 'brush' || t === 'eraser') && h('div.pick-row', {}, BRUSHES.map((_, i) => h('button.dot' + (this.brush === i ? '.on' : ''), { 'aria-label': ['Tiny', 'Small', 'Medium', 'Big'][i], onclick: () => { this.brush = i; pop(); this.showPanel(); } }, h('i', { style: { width: 8 + i * 9 + 'px', height: 8 + i * 9 + 'px' } })))),
      (t === 'bucket' || t === 'pattern') && scope,
      t === 'pattern' && h('div.pick-row.wrap', {}, Object.keys(PATTERNS).map((p) => h('button.chip' + (this.patternKind === p ? '.on' : ''), { onclick: () => { this.patternKind = p; pop(); this.showPanel(); } }, p[0].toUpperCase() + p.slice(1)))),
      t === 'stamp' && h('div.stamps', {}, STAMPS.map((s) => h('button.stamp' + (this.stampKind === s ? '.on' : ''), { onclick: () => { this.stampKind = s; pop(); this.showPanel(); } }, s))),
      t === 'stamp' && h('div.pick-row', {}, ['Small', 'Medium', 'Big'].map((label, i) => h('button.chip' + (this.stampSize === i ? '.on' : ''), { onclick: () => { this.stampSize = i; pop(); this.showPanel(); } }, label))),
      t !== 'stamp' && t !== 'eraser' && !(t === 'pattern' && this.patternKind === 'rainbow') && this.swatches(this.color, (c) => { this.color = c; }, t === 'brush' ? ['rainbow'] : []),
      h('p.tip', {}, { brush: 'Draw on your character!', eraser: 'Rub out your painting.', bucket: 'Tap a part to fill it. Tap hats and weapons too!', pattern: 'Tap a part to cover it.', stamp: 'Tap to stamp!' }[t]),
    ];
  }

  partPanel(kind) {
    const names = { eye: 'eyes', mouth: 'a mouth', nose: 'a nose', shoes: 'shoes', gloves: 'gloves', weapon: 'a weapon', deco: 'decorations' };
    const styles = Object.keys(kind === 'mouth' ? MOUTHS : CATALOG[kind]);
    const target = this.target();
    const movable = target && target.id;
    const hands = kind === 'weapon' && h('div.pick-row', {}, [['R', '⬅️ This hand'], ['L', 'This hand ➡️']].map(([side, label]) => h('button.chip' + (this.hand === side ? '.on' : ''), { onclick: () => { this.hand = side; this.turnTo(0.0); pop(); this.showPanel(); } }, label)));
    const colors = this.pickColor && target;
    const tool = (icon, label, onclick, on = false) => h('button.tool' + (on ? '.on' : ''), { onclick }, h('span', {}, icon), label);
    return [
      h('h2', {}, `Pick ${names[kind]}`), hands,
      // The choices scroll, and the buttons for changing the picked one always stay in sight.
      h('div.tile-scroll', {}, h('div.tiles', {}, styles.map((s) => this.tile(kind, s, kind !== 'deco' && target?.style === s, () => this.tapStyle(kind, s))))),
      target && h('div.adjust', {},
        movable && this.slider('Size', '🐜', '🐘', 0.35, 2.8, target.size, (v) => this.change(() => { target.size = v; }, 'isize' + target.id)),
        movable && this.slider('Turn', '↪️', '↩️', -Math.PI, Math.PI, target.turn || 0, (v) => this.change(() => { target.turn = v; }, 'iturn' + target.id), 0),
        colors && this.swatches(target.color, (c) => this.change(() => { target.color = c; }, 'icolor' + (target.id || kind))),
        h('div.tools.few', {},
          tool('🎨', 'Color', () => { this.pickColor = !this.pickColor; pop(); this.showPanel(); }, colors),
          kind === 'eye' && tool('👁️', 'One more', () => this.oneMoreEye()),
          tool('🗑️', 'Take off', () => this.takeOff()))),
    ];
  }

  async close() {
    await this.save();
    clearTimeout(this.timer);
    const canvas = this.renderer.domElement;
    for (const [k, fn] of Object.entries(this.handlers)) canvas.removeEventListener(k, fn);
    window.removeEventListener('keydown', this.keys);
    document.removeEventListener('visibilitychange', this.hide);
    for (const url of this.urls || []) URL.revokeObjectURL(url);
    for (const s of Object.values(this.stash)) this.forget([s]);
    this.dropPuppet();
  }
}
