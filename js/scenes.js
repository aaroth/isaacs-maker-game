// The scene maker: pick a place (or take a picture of one), then put characters,
// weapons, a wall of weapons, things and stickers in it.

import * as THREE from 'three';
import * as db from './db.js?v=3';
import { h, confirmDialog, openDialog, toast, checkIcon, arrow } from './ui.js?v=3';
import { Stage, HOME } from './stage.js?v=3';
import { SETS } from './sets.js?v=3';
import { WEAPONS } from './parts.js?v=3';
import { THINGS } from './things.js?v=3';
import { STICKER_GROUPS, STICKER_NAMES, isEmoji, stickerSrc } from './stickers.js?v=3';
import { pictureOf, slider, swatches } from './controls.js?v=3';
import { getRenderer, setView, snapshot } from './studio.js?v=3';
import { takePhoto, pickPhoto } from './camera.js?v=3';
import { pop, unpop, splat, whoosh, tada } from './sound.js?v=3';

const { min, max, hypot, PI } = Math;
const TABS = [['place', '🏞️', 'Place'], ['char', '🧍', 'People'], ['weapon', '⚔️', 'Weapons'], ['thing', '🌳', 'Things'], ['sticker', '⭐', 'Stickers']];
const FULL = 40;                                    // things in one scene, so the computer can keep up
const MISSES = [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]];
const copy = (v) => structuredClone(v);

export const blankScene = (movieId, order, place = 'castle') => ({ id: db.uid(), movieId, order, created: Date.now(), place, view: { ...HOME }, items: [], picture: null });

export class SceneMaker {
  constructor(movie, cast, scenes, photos, { onCast, onHome, onDone }) {
    Object.assign(this, { movie, cast, scenes, onCast, onHome, onDone });
    this.photos = new Map(photos.map((p) => [p.id, p]));
    this.tab = 'place';
    this.group = STICKER_GROUPS[0].id;
    this.selected = null;
    this.pointers = new Map();
    this.urls = new Map();                          // Blob -> address, for pictures on buttons
    this.stage = new Stage();
    this.scene = this.stage.scene; this.camera = this.stage.camera;
    this.canvas = getRenderer().domElement;
    // People who were thrown away are gone from the scenes too.
    const known = new Set(cast.map((c) => c.id));
    for (const s of scenes) s.items = s.items.filter((i) => i.type !== 'char' || known.has(i.who));
    this.element = this.buildScreen();
    this.listen();
  }

  async start() {
    setView(this);
    if (!this.scenes.length) await this.addScene();
    else await this.choose(this.scenes[0]);
    this.showTab(this.data.items.length ? 'char' : 'place');
  }

  // ---------- scenes ----------

  async addScene(from = null) {
    await this.save();
    const names = Object.keys(SETS), at = this.data ? this.scenes.indexOf(this.data) + 1 : this.scenes.length;
    const s = from ? { ...copy(from), id: db.uid(), created: Date.now() } : blankScene(this.movie.id, at, names[this.scenes.length % names.length]);
    this.scenes.splice(at, 0, s);
    await this.choose(s);
    this.touch();
    await this.renumber();
    this.showTab(from ? this.tab : 'place');
  }

  async renumber() {
    for (const [i, s] of this.scenes.entries()) if (s.order !== i) { s.order = i; if (s !== this.data) await db.putScene(s); else this.touch(); }
    this.showScenes();
  }

  async choose(s) {
    if (this.data && s !== this.data) await this.save();
    this.data = s;
    this.selected = null;
    this.gesture = null;
    this.past = []; this.future = [];
    this.stage.look = { ...HOME, ...s.view };
    await this.stage.setPlace(this.placeOf(s));
    if (this.data !== s) return;
    this.stage.limit(); this.stage.jump();
    this.sync();
    this.showScenes(); this.showPanel(); this.showUndo();
  }

  /** What to give the stage: the name of a place, or the photo. A lost photo becomes the castle. */
  placeOf(s) { return s.place.startsWith('photo:') ? this.photos.get(s.place.slice(6))?.blob || 'castle' : SETS[s.place] ? s.place : 'castle'; }

  sync() { this.stage.show(this.data.items, this.cast); }

  async sceneMenu() {
    const i = this.scenes.indexOf(this.data), last = this.scenes.length - 1;
    const pick = await openDialog((close) => h('div.form', {}, h('h2', {}, `Scene ${i + 1}`), h('div.menu', {},
      h('button.btn.btn-soft', { disabled: i === 0, onclick: () => close('left') }, '⬅️ Move earlier'),
      h('button.btn.btn-soft', { disabled: i === last, onclick: () => close('right') }, 'Move later ➡️'),
      h('button.btn.btn-soft', { onclick: () => close('copy') }, '👯 Make a copy'),
      h('button.btn.btn-danger', { onclick: () => close('gone') }, '🗑️ Throw away'))));
    if (pick === 'copy') { pop(); await this.addScene(this.data); }
    if (pick === 'left' || pick === 'right') {
      const to = i + (pick === 'left' ? -1 : 1);
      this.scenes.splice(to, 0, ...this.scenes.splice(i, 1));
      whoosh();
      await this.renumber();
    }
    if (pick === 'gone') await this.removeScene();
  }

  async removeScene() {
    const gone = this.data, i = this.scenes.indexOf(gone);
    if (!await confirmDialog({ icon: '🗑️', text: `Throw away scene ${i + 1}?`, yes: 'Throw away', no: 'Keep', danger: true })) return;
    this.unsaved = false;
    await this.save();                              // let a save that has started finish first
    this.scenes.splice(i, 1);
    this.data = null;
    await db.deleteScene(gone.id);
    unpop();
    if (this.scenes.length) { await this.choose(this.scenes[max(0, i - 1)]); await this.renumber(); } else await this.addScene();
  }

  // ---------- saving ----------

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
    const s = this.data;
    s.view = { ...this.stage.look };
    try {
      const picture = snapshot(256);
      s.picture = await new Promise((done) => picture.toBlob(done, 'image/jpeg', 0.8));
      await db.putScene(s);
      this.movie.updated = Date.now();
      await db.putMovie(this.movie);
      this.saveNote.hidden = true;
    } catch (e) {
      console.error(e);
      this.unsaved = true;
      this.saveNote.hidden = false;
    }
    this.showScenes();
  }

  // ---------- undo ----------

  capture() { return copy({ place: this.data.place, view: this.stage.look, items: this.data.items }); }

  /** Remembers how things are, before a change. Changes with the same group close together count as one. */
  remember(group = null) {
    const now = performance.now(), same = group && group === this.lastGroup && now - this.lastTime < 1500;
    this.lastGroup = group; this.lastTime = now;
    if (same) return;
    this.past.push(this.capture());
    if (this.past.length > 60) this.past.shift();
    this.future = [];
    this.showUndo();
  }

  async step(from, to) {
    if (this.gesture || !from.length) return;
    to.push(this.capture());
    const s = from.pop();
    this.data.place = s.place; this.data.items = s.items;
    this.lastGroup = null;
    this.stage.look = s.view;
    this.showUndo();
    whoosh();
    await this.stage.setPlace(this.placeOf(this.data));
    this.sync();
    if (!this.item()) this.selected = null;
    this.showPanel();
    this.touch();
  }
  undo() { return this.step(this.past, this.future); }
  redo() { return this.step(this.future, this.past); }
  showUndo() { this.undoBtn.disabled = !this.past.length; this.redoBtn.disabled = !this.future.length; }

  /** Runs a change to the scene, then shows and saves it. */
  change(fn, group = null) {
    this.remember(group);
    fn(this.data);
    this.sync();
    this.touch();
  }

  // ---------- putting things in the scene ----------

  item() { return this.data?.items.find((i) => i.id === this.selected) || null; }
  view(item = this.item()) { return item && this.stage.views.get(item.id); }

  /** A free spot on the floor, in front of the camera. */
  freeSpot() {
    const e = this.stage.look, others = this.data.items.filter((i) => i.type !== 'sticker');
    let best = null;
    for (const [side, near] of [[0, 0.6], [-1.5, 0.5], [1.5, 0.5], [-0.8, 1.5], [0.8, 1.5], [-2.8, 0.2], [2.8, 0.2], [0, -1.2], [-1.6, -1.4], [1.6, -1.4]]) {
      const x = e.x + side * Math.cos(e.yaw) + near * Math.sin(e.yaw), z = e.z + near * Math.cos(e.yaw) - side * Math.sin(e.yaw);
      const gap = min(9, ...others.map((i) => hypot(i.x - x, i.z - z)));
      if (!best || gap > best.gap + 0.4) best = { x, z, gap };
      if (gap > 1.35) break;
    }
    return { x: max(-6, min(6, best.x)), z: max(-5, min(3, best.z)) };
  }

  add(type, more = {}) {
    if (this.data.items.length >= FULL) { toast('This scene is full! Take something away first.'); return null; }
    const e = this.stage.look, n = this.data.items.length;
    const spot = type === 'sticker' ? { x: e.x + ((n % 3) - 1) * 0.9, y: e.y + 0.35, z: e.z + 0.9 } : { y: 0, ...this.freeSpot() };
    if (type === 'wall') Object.assign(spot, { x: max(-3.5, min(3.5, e.x - 1.6)), z: -2.6 });
    const item = { id: db.uid(), type, size: 1, turn: 0, tip: 0, ...spot, ...more };
    this.change((s) => s.items.push(item));
    this.selected = item.id;
    pop();
    this.bounce = { id: item.id, t: 0 };
    return item;
  }

  takeAway() {
    const item = this.item();
    if (!item) return;
    this.change((s) => { s.items = s.items.filter((i) => i !== item); });
    this.selected = null;
    unpop();
    this.showPanel();
  }

  copyItem() {
    const item = this.item();
    if (!item) return;
    if (this.add(item.type, { ...copy(item), id: db.uid(), x: min(6.5, item.x + 0.9 * item.size), z: min(3.6, item.z + 0.25) })) this.showPanel();
  }

  /** The weapons a character has in this scene. */
  holdOf(item) { return item.hold || this.cast.find((c) => c.id === item.who)?.weapons || { L: null, R: null }; }

  /** Gives a weapon that is lying about to a character. left: put it in the hand on the left of the picture. */
  give(weapon, who, left) {
    const hold = { L: null, R: null, ...copy(this.holdOf(who)) };
    // Facing us, their right hand is on the left.
    let side = left === Math.cos(who.turn - this.stage.look.yaw) >= 0 ? 'R' : 'L';
    if (hold[side] && !hold[side === 'L' ? 'R' : 'L']) side = side === 'L' ? 'R' : 'L';
    const old = hold[side];
    hold[side] = { style: weapon.style, color: weapon.color };
    who.hold = hold;
    this.data.items = this.data.items.filter((i) => i !== weapon);
    if (old) this.data.items.push({ ...weapon, id: db.uid(), style: old.style, color: old.color, x: who.x + (left ? -1 : 1) * who.size, y: 0, z: who.z + 0.5 });
    this.selected = who.id;
    splat();
    this.bounce = { id: who.id, t: 0 };
  }

  putDown(side) {
    const who = this.item(), hold = copy(this.holdOf(who)), w = hold[side];
    if (!w) return;
    this.change((s) => {
      who.hold = { ...hold, [side]: null };
      s.items.push({ id: db.uid(), type: 'weapon', style: w.style, color: w.color, x: who.x + (side === 'R' ? -0.9 : 0.9) * who.size, y: 0, z: who.z + 0.4, size: 1, turn: 0, tip: 0 });
    });
    unpop();
    this.showPanel();
  }

  // ---------- places and photos ----------

  async setPlace(place) {
    if (place === this.data.place) return;
    this.remember();
    this.data.place = place;
    pop();
    this.showPanel();
    await this.stage.setPlace(this.placeOf(this.data));
    this.stage.limit();
    this.touch();
  }

  async photo(how) {
    const blob = await how();
    if (!blob) return;
    const p = { id: db.uid(), movieId: this.movie.id, created: Date.now(), blob };
    try { await db.putPhoto(p); } catch (e) { console.error(e); this.saveNote.hidden = false; return; }
    this.photos.set(p.id, p);
    await this.setPlace('photo:' + p.id);
    tada();
  }

  async removePhoto() {
    const place = this.data.place, id = place.slice(6), used = this.scenes.filter((s) => s.place === place);
    if (!await confirmDialog({ icon: '🗑️', text: used.length > 1 ? `Throw away this picture? ${used.length} scenes use it.` : 'Throw away this picture?', yes: 'Throw away', no: 'Keep', danger: true })) return;
    this.photos.delete(id);
    for (const s of used) { s.place = 'castle'; if (s !== this.data) await db.putScene(s); }
    await db.deletePhoto(id);
    await this.stage.setPlace('castle');
    unpop();
    this.touch(); this.showPanel();
  }

  // ---------- touching the picture ----------

  spot(e) { return { x: e.clientX - this.frame.x, y: e.clientY - this.frame.y }; }

  /** What is under a finger, with a little help for small things. */
  find(x, y, skip) { for (const [dx, dy] of MISSES) { const hit = this.stage.hit(x + dx, y + dy, skip); if (hit) return hit; } return null; }

  listen() {
    this.handlers = {
      pointerdown: (e) => this.down(e), pointermove: (e) => this.move(e), pointerup: (e) => this.up(e), pointercancel: (e) => this.up(e),
      wheel: (e) => { e.preventDefault(); this.zoomBy(Math.exp(e.deltaY * 0.0012)); },
      contextmenu: (e) => e.preventDefault(),
    };
    for (const [k, fn] of Object.entries(this.handlers)) this.canvas.addEventListener(k, fn, { passive: false });
    this.keys = (e) => {
      if (e.target.matches('input') || document.querySelector('.backdrop')) return;
      if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
      if (e.key === 'Delete' || e.key === 'Backspace') this.takeAway();
    };
    window.addEventListener('keydown', this.keys);
    this.hide = () => { if (document.visibilityState === 'hidden') this.save(); };
    document.addEventListener('visibilitychange', this.hide);
  }

  down(e) {
    if (e.button > 0 || !this.data) return;
    document.activeElement?.blur?.();
    this.canvas.setPointerCapture?.(e.pointerId);
    const p = this.spot(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 2) {                 // two fingers: move the camera
      const [a, b] = [...this.pointers.values()];
      this.gesture = { kind: 'pinch', gap: hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;
    const hit = this.find(p.x, p.y);
    if (!hit) { this.gesture = { kind: 'look', start: p, moved: false }; return; }
    const item = hit.view.item;
    this.gesture = { kind: 'drag', item, start: p, moved: false, slot: hit.slot };
    if (item.id !== this.selected) { this.selected = item.id; this.showPanel(); }
  }

  /** Starts moving something: works out how far the finger is from where it stands. */
  pickUp(g) {
    this.remember();
    if (g.slot) {                                   // off the wall of weapons
      const wall = g.item;
      wall.empty = [...(wall.empty || []), g.slot];
      g.item = { id: db.uid(), type: 'weapon', style: g.slot, color: null, x: wall.x, y: 0, z: wall.z + 1, size: wall.size, turn: 0, tip: 0 };
      this.data.items.push(g.item);
      this.selected = g.item.id;
      this.sync();
      pop();
      this.showPanel();
      const f = this.stage.frameOf(this.view(g.item));
      g.off = { x: 0, y: -(f.bottom - f.top) / 2 };
      return;
    }
    const foot = this.stage.toPicture(new THREE.Vector3(g.item.x, g.item.y, g.item.z));
    g.off = { x: g.start.x - foot.x, y: g.start.y - foot.y };
  }

  move(e) {
    const last = this.pointers.get(e.pointerId), g = this.gesture;
    if (!last) return;
    const p = this.spot(e), dx = p.x - last.x, dy = p.y - last.y;
    this.pointers.set(e.pointerId, p);
    if (!g) return;
    const look = this.stage.look, size = this.stage.size;
    if (g.kind === 'pinch') {
      if (this.pointers.size < 2) return;
      const [a, b] = [...this.pointers.values()], gap = hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      this.remember('look');
      const per = look.far * 0.61 / size.h;         // how far one dot of the picture is, at the middle of the scene
      look.x -= (x - g.x) * per * Math.cos(look.yaw); look.z += (x - g.x) * per * Math.sin(look.yaw); look.y += (y - g.y) * per;
      look.far *= g.gap / max(20, gap);
      Object.assign(g, { gap, x, y });
      this.stage.limit();
      this.touch();
      return;
    }
    if (!g.moved && hypot(p.x - g.start.x, p.y - g.start.y) < 7) return;
    if (g.kind === 'look') {
      if (!g.moved) this.remember('look');
      g.moved = true;
      look.yaw -= dx / size.w * 2.4; look.pitch += dy / size.h * 1.5;
      this.stage.limit();
      this.lastTime = performance.now();
      this.touch();
      return;
    }
    if (!g.moved) { g.moved = true; this.pickUp(g); }
    this.carry(g, p);
  }

  /** Moves the thing being dragged to the finger. */
  carry(g, p) {
    const { item, off } = g, x = p.x - off.x, y = p.y - off.y;
    if (item.type === 'sticker' || item.y > 0.02) {
      const at = this.stage.glassAt(x, y, new THREE.Vector3(item.x, item.y, item.z));
      if (at) {
        item.x = max(-9, min(9, at.x)); item.z = max(-7, min(4.5, at.z));
        item.y = max(item.type === 'sticker' ? 0.15 : 0, min(7, at.y));
      }
    } else { const at = this.stage.floorAt(x, y); item.x = at.x; item.z = at.z; }
    this.stage.put(this.view(item), item);
    g.target = item.type === 'weapon' ? this.taker(item, p) : null;
    this.touch();
  }

  /** Who (or which wall) would get the weapon if it was dropped here. */
  taker(weapon, p) {
    const hit = this.find(p.x, p.y, this.view(weapon));
    if (!hit) return null;
    const to = hit.view.item;
    if (to.type === 'char') return to;
    return to.type === 'wall' && to.empty?.includes(weapon.style) ? to : null;
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    const g = this.gesture;
    if (!g || this.pointers.size) return;
    this.gesture = null;
    if (g.kind === 'look' && !g.moved && this.selected) { this.selected = null; this.showPanel(); }
    if (g.kind !== 'drag' || !g.moved) return;
    if (g.target?.type === 'char') {
      const mid = this.stage.toPicture(new THREE.Vector3(g.target.x, g.target.y, g.target.z));
      this.give(g.item, g.target, p.x < mid.x);
      this.sync(); this.showPanel();
    } else if (g.target) {                          // back on the wall
      g.target.empty = g.target.empty.filter((s) => s !== g.item.style);
      this.data.items = this.data.items.filter((i) => i !== g.item);
      this.selected = g.target.id;
      splat();
      this.sync(); this.showPanel();
    }
    this.lastGroup = null;
    this.touch();
  }

  // ---------- the camera ----------

  zoomBy(f) {
    if (!this.data) return;
    this.remember('look');
    const look = this.stage.look, item = this.item();
    look.far *= f;
    // Zooming in goes towards the thing that is picked.
    if (item && f < 1) {
      const v = this.view(item), k = min(1, (1 - f) * 2), tall = item.type === 'sticker' ? 0 : (v.box.max.y - v.box.min.y) * item.size * 0.55;
      look.x += (item.x - look.x) * k; look.z += (item.z - look.z) * k; look.y += (item.y + tall - look.y) * k;
    }
    this.stage.limit();
    this.touch();
  }

  resetLook() { this.remember('look'); this.stage.look = { ...HOME }; this.stage.limit(); whoosh(); this.touch(); }

  // ---------- the picture ----------

  /** The movie-shaped space between the buttons. */
  box(w, hgt) {
    const left = (this.rail.offsetWidth || 92) + 20, right = (this.panel.offsetWidth || 292) + 20, top = 86, bottom = this.below.offsetHeight + 20;
    const wide = max(160, min(w - left - right, (hgt - top - bottom) * 16 / 9)), high = wide * 9 / 16;
    this.frame = { x: Math.round(left + (w - left - right - wide) / 2), y: Math.round(top + max(0, (hgt - top - bottom - high) / 2)), w: Math.round(wide), h: Math.round(high) };
    Object.assign(this.glass.style, { left: this.frame.x + 'px', top: this.frame.y + 'px', width: this.frame.w + 'px', height: this.frame.h + 'px' });
    return this.frame;
  }

  resize(w, hgt) { this.stage.resize(w, hgt); }

  update(dt) {
    this.stage.update(dt);
    if (this.bounce) {                              // new things land with a little bounce
      const v = this.stage.views.get(this.bounce.id), t = (this.bounce.t += dt) / 0.45;
      if (v && t < 1) { const s = 1 + Math.sin(t * PI * 2.5) * (1 - t) * 0.16; v.inner.scale.set(1 / Math.sqrt(s) * (v.scale0 ??= v.inner.scale.x), s * v.scale0, 1 / Math.sqrt(s) * v.scale0); } else { if (v?.scale0) v.inner.scale.setScalar(v.scale0); this.bounce = null; }
    }
    this.showBox(this.pickBox, this.view());
    this.showBox(this.giveBox, this.gesture?.target && this.view(this.gesture.target));
  }

  /** Draws the dashed box around something. */
  showBox(el, v) {
    el.hidden = !v;
    if (!v) return;
    const f = this.stage.frameOf(v), pad = 5;
    if (!Number.isFinite(f.left)) { el.hidden = true; return; }
    Object.assign(el.style, { transform: `translate(${f.left - pad}px, ${f.top - pad}px)`, width: f.right - f.left + pad * 2 + 'px', height: f.bottom - f.top + pad * 2 + 'px' });
  }

  // ---------- buttons ----------

  buildScreen() {
    this.undoBtn = h('button.round', { title: 'Undo', 'aria-label': 'Undo', onclick: () => this.undo() }, arrow('undo'));
    this.redoBtn = h('button.round', { title: 'Do it again', 'aria-label': 'Redo', onclick: () => this.redo() }, arrow('redo'));
    this.strip = h('div.cast.strip');
    this.saveNote = h('div.save-note', { hidden: true, role: 'alert' }, 'This computer is full, so your scene did not save.');
    this.rail = h('nav.rail.short', {}, TABS.map(([id, icon, label]) => h('button.tab', { 'data-tab': id, onclick: () => { pop(); if (this.item()?.type !== id) this.selected = null; this.showTab(id); } }, h('span.tab-icon', {}, icon), h('span', {}, label))));
    this.panel = h('aside.panel');
    this.pickBox = h('div.pick-box', { hidden: true });
    this.giveBox = h('div.pick-box.give', { hidden: true });
    this.glass = h('div.glass', {}, this.pickBox, this.giveBox);
    const act = (icon, label, fn) => h('button.act', { title: label, 'aria-label': label, onclick: fn }, h('span', {}, icon));
    this.below = h('footer.below', {}, h('div.acts', {}, act('➖', 'See more', () => this.zoomBy(1.25)), act('➕', 'Look closer', () => this.zoomBy(0.8)), h('button.act', { onclick: () => this.resetLook() }, h('span', {}, '🎥'), 'Camera back')));
    const leave = (fn) => async () => { await this.save(); fn(); };
    const done = h('button.done', { title: 'Watch my movie', 'aria-label': 'Watch my movie', onclick: async () => { done.disabled = true; tada(); await this.save(); this.onDone(); } }, checkIcon());
    return h('div.maker.scenes', {},
      h('header.maker-top', {},
        h('button.round', { title: 'Back to my movies', 'aria-label': 'Back to my movies', onclick: leave(() => this.onHome()) }, '🏠'),
        h('button.round', { title: 'Change my characters', 'aria-label': 'Change my characters', onclick: leave(() => this.onCast()) }, '🧍'),
        this.strip, this.undoBtn, this.redoBtn, done),
      this.saveNote, this.rail, this.panel, this.glass, this.below);
  }

  /** The address of a picture that is a Blob. */
  url(blob) { if (!this.urls.has(blob)) this.urls.set(blob, URL.createObjectURL(blob)); return this.urls.get(blob); }

  showScenes() {
    if (!this.data) return;
    // Forget pictures that were replaced.
    const used = new Set([...this.scenes.map((s) => s.picture), ...this.cast.map((c) => c.picture), ...[...this.photos.values()].map((p) => p.blob)]);
    for (const [blob, url] of this.urls) if (!used.has(blob)) { URL.revokeObjectURL(url); this.urls.delete(blob); }
    const old = this.strip.scrollLeft;
    this.strip.replaceChildren(...this.scenes.map((s, i) => h('button.scene-pic' + (s === this.data ? '.on' : ''), {
      title: s === this.data ? 'Move, copy or throw away this scene' : `Scene ${i + 1}`, 'aria-label': `Scene ${i + 1}`,
      onclick: () => { pop(); if (s === this.data) this.sceneMenu(); else this.choose(s); } },
    s.picture && h('img', { src: this.url(s.picture), alt: '', draggable: false }), h('span.scene-n', {}, String(i + 1)), s === this.data && h('span.scene-more', {}, '⋯'))),
    h('button.scene-pic.new', { title: 'Make another scene', 'aria-label': 'Make another scene', onclick: () => { pop(); this.addScene(); } }, '+'));
    this.strip.scrollLeft = old;
    this.strip.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  showTab(id) {
    this.tab = id;
    this.showPanel();
  }

  showPanel() {
    if (!this.data) return;
    const item = this.item();
    if (item) this.tab = item.type === 'wall' ? 'weapon' : item.type;
    for (const b of this.rail.children) { b.classList.toggle('on', b.dataset.tab === this.tab); b.setAttribute('aria-pressed', b.dataset.tab === this.tab); }
    const scroll = () => this.panel.querySelector('.tile-scroll') || this.panel, key = this.tab + (this.tab === 'sticker' ? this.group : '');
    const top = scroll().scrollTop, same = this.panel.dataset.tab === key;
    this.panel.dataset.tab = key;
    const build = { place: () => this.placePanel(), char: () => this.charPanel(), weapon: () => this.weaponPanel(), thing: () => this.thingPanel(), sticker: () => this.stickerPanel() }[this.tab];
    this.panel.replaceChildren(...[...build(), item && this.adjust(item)].filter(Boolean));
    scroll().scrollTop = same ? top : 0;
  }

  /** A button with a picture. */
  tile(src, label, on, onclick, name = false) {
    return h('button.tile' + (on ? '.on' : ''), { 'aria-label': label, title: label, onclick }, typeof src === 'string' ? h('img', { src, alt: '', draggable: false, loading: 'lazy' }) : src, name && h('span', {}, label));
  }

  placePanel() {
    const wide = (src, label, place) => { const t = this.tile(src, label, this.data.place === place, () => this.setPlace(place), SETS[place]); t.classList.add('wide'); return t; };
    return [h('h2', {}, 'Where is it?'),
      h('div.pick-row', {}, h('button.btn.btn-go.photo-btn', { onclick: () => { pop(); this.photo(takePhoto); } }, '📷 Take a picture')),
      h('div.tile-scroll', {}, h('div.tiles.big', {},
        [...this.photos.values()].reverse().map((p) => wide(this.url(p.blob), 'My picture', 'photo:' + p.id)),
        Object.entries(SETS).map(([name, s]) => wide(`img/${name}.jpg`, s.label, name)))),
      h('div.tools.few', {}, h('button.tool', { onclick: () => { pop(); this.photo(pickPhoto); } }, h('span', {}, '🖼️'), 'Use a picture I have'),
        this.data.place.startsWith('photo:') && h('button.tool', { onclick: () => this.removePhoto() }, h('span', {}, '🗑️'), 'Throw away'))];
  }

  charPanel() {
    return [h('h2', {}, 'Who is in it?'), h('div.tile-scroll', {}, h('div.tiles.big', {}, this.cast.map((c) =>
      this.tile(c.picture ? this.url(c.picture) : h('span.tile-face', {}, '🙂'), c.name || 'Add them', false, () => { if (this.add('char', { who: c.id })) this.showPanel(); }, !!c.name))))];
  }

  weaponPanel() {
    return [h('h2', {}, 'Pick a weapon'), h('div.tile-scroll', {}, h('div.tiles', {},
      this.tile(pictureOf('wall', 'wall'), 'The wall of weapons', false, () => { if (this.add('wall', { empty: [] })) this.showPanel(); }),
      Object.keys(WEAPONS).map((s) => this.tile(pictureOf('weapon', s), s, false, () => { if (this.add('weapon', { style: s, color: null })) this.showPanel(); }))))];
  }

  thingPanel() {
    return [h('h2', {}, 'Pick a thing'), h('div.tile-scroll', {}, h('div.tiles', {}, Object.keys(THINGS).map((s) =>
      this.tile(pictureOf('thing', s), s, false, () => { if (this.add('thing', { style: s, color: null, turn: ['car', 'boat', 'plane'].includes(s) ? 0.7 : 0 })) this.showPanel(); }))))];
  }

  stickerPanel() {
    const group = STICKER_GROUPS.find((g) => g.id === this.group);
    return [h('h2', {}, group.label),
      h('div.groups', {}, STICKER_GROUPS.map((g) => h('button.group' + (g === group ? '.on' : ''), { title: g.label, 'aria-label': g.label, onclick: () => { this.group = g.id; pop(); this.showPanel(); } }, g.icon))),
      h('div.tile-scroll', {}, h('div.tiles', {}, group.items.map((id) => this.tile(isEmoji(id) ? h('span.tile-face', {}, id) : stickerSrc(id), STICKER_NAMES[id] || id, false, () => { if (this.add('sticker', { art: id })) this.showPanel(); }))))];
  }

  /** The buttons for changing the thing that is picked. */
  adjust(item) {
    const set = (key) => (v) => this.change(() => { item[key] = v; }, key + item.id);
    const tool = (icon, label, onclick, on = false) => h('button.tool' + (on ? '.on' : ''), { onclick }, h('span', {}, icon), label);
    const hold = item.type === 'char' && this.holdOf(item), sticker = item.type === 'sticker';
    const colors = this.pickColor && (item.type === 'weapon' || item.type === 'thing');
    const tip = { weapon: 'Drop it on someone to give it to them!', wall: 'Drag a weapon off the wall!' }[item.type];
    return h('div.adjust', {},
      tip && h('p.tip', {}, tip),
      slider('Size', '🐜', '🐘', 0.3, 4, item.size, set('size')),
      slider('Turn', '↪️', '↩️', -PI, PI, item.turn || 0, set('turn'), 0),
      !sticker && slider('Up', '⬇️', '⬆️', 0, 4, item.y, set('y'), 0),
      (item.type === 'char' || item.type === 'thing' || item.type === 'weapon') && slider('Tip over', '🧍', '🛌', -PI, PI, item.tip || 0, set('tip'), 0),
      colors && swatches(item.color, (c) => this.change(() => { item.color = c; }, 'color' + item.id), () => this.showPanel()),
      h('div.tools.few', {},
        (item.type === 'weapon' || item.type === 'thing') && tool('🎨', 'Color', () => { this.pickColor = !this.pickColor; pop(); this.showPanel(); }, colors),
        sticker && tool('🪞', 'Flip', () => { this.change(() => { item.flip = !item.flip; }); pop(); }),
        // Facing us, their right hand is on the left.
        hold && ['R', 'L'].map((side) => hold[side] && tool(side === 'R' ? '🫳' : '🫴', 'Put down', () => this.putDown(side))),
        tool('👯', 'Copy', () => this.copyItem()),
        tool('🗑️', 'Take away', () => this.takeAway())));
  }

  async close() {
    await this.save();
    clearTimeout(this.timer);
    for (const [k, fn] of Object.entries(this.handlers)) this.canvas.removeEventListener(k, fn);
    window.removeEventListener('keydown', this.keys);
    document.removeEventListener('visibilitychange', this.hide);
    setView(null);
    this.stage.close();
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
  }
}
