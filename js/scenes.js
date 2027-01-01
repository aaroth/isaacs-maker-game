// The scene maker: pick a place (or take a picture of one), then put characters,
// weapons, a wall of weapons, things and stickers in it. On the Action page they
// get things to do: paths to walk, jumps, fights...

import * as THREE from 'three';
import * as db from './db.js?v=11';
import { h, confirmDialog, openDialog, toast, checkIcon, arrow } from './ui.js?v=11';
import { Stage, HOME } from './stage.js?v=11';
import { Player } from './player.js?v=11';
import { Voices, recordVoice } from './voice.js?v=11';
import { STYLES, WordsArt, loadFaces, openingWords, endingWords, plainWords, creditsLength } from './words.js?v=11';
import { Timeline } from './timeline.js?v=11';
import { MOVES, SHOTS, VOICES, poseAt, insert, settle, smooth, pathLength, lengthOf, endOf, canFight, isRocket } from './acting.js?v=11';
import { SETS } from './sets.js?v=11';
import { WEAPONS } from './parts.js?v=11';
import { THINGS, ON_WALL } from './things.js?v=11';
import { STICKER_GROUPS, STICKER_NAMES, isEmoji, stickerSrc } from './stickers.js?v=11';
import { pictureOf, slider, swatches } from './controls.js?v=11';
import { getRenderer, setView, snapshot, fit } from './studio.js?v=11';
import { takePhoto, pickPhoto } from './camera.js?v=11';
import { pop, unpop, splat, whoosh, tada, nope, TUNES, startTune } from './sound.js?v=11';

const { min, max, hypot, PI } = Math;
const TABS = [['place', '🏞️', 'Place'], ['char', '🧍', 'People'], ['weapon', '⚔️', 'Weapons'], ['thing', '🌳', 'Things'], ['sticker', '⭐', 'Stickers'], ['words', '🔤', 'Words'], ['act', '🎬', 'Action']];
const FULL = 40;                                    // things in one scene, so the computer can keep up
const MISSES = [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]];
const copy = (v) => structuredClone(v);

export const blankScene = (movieId, order, place = 'castle') => ({ id: db.uid(), movieId, order, created: Date.now(), place, view: { ...HOME }, items: [], picture: null });

export class SceneMaker {
  constructor(movie, cast, scenes, photos, sounds, { onCast, onHome, onDone }) {
    Object.assign(this, { movie, cast, scenes, onCast, onHome, onDone });
    this.photos = new Map(photos.map((p) => [p.id, p]));
    this.tab = 'place';
    this.group = STICKER_GROUPS[0].id;
    this.selected = null;
    this.picked = null;                             // the id of the picked act
    this.t = 0;                                     // the time on the Action page
    this.pointers = new Map();
    this.urls = new Map();                          // Blob -> address, for pictures on buttons
    this.stage = new Stage();
    this.scene = this.stage.scene; this.camera = this.stage.camera;
    this.player = new Player(this.stage, this.voices = new Voices(sounds));
    this.canvas = getRenderer().domElement;
    // People who were thrown away are gone from the scenes too.
    const known = new Set(cast.map((c) => c.id));
    for (const s of scenes) s.items = s.items.filter((i) => i.type !== 'char' || known.has(i.who));
    this.element = this.buildScreen();
    this.listen();
  }

  async start() {
    setView(this);
    this.sweep();
    loadFaces(this.cast).then((f) => { this.faces = f; });
    if (!this.scenes.length) await this.addScene();
    else await this.choose(this.scenes[0]);
    this.showTab(this.data.items.length ? 'char' : 'place');
  }

  /** Throws away recordings that no scene uses any more. (Not sooner, because of undo.) */
  sweep() {
    const used = new Set(this.scenes.flatMap((s) => s.items.flatMap((i) => (i.acts || []).map((a) => a.sound))));
    for (const id of this.voices.sounds.keys()) if (!used.has(id)) { this.voices.sounds.delete(id); db.deleteSound(id).catch(console.warn); }
  }

  get acting() { return this.tab === 'act'; }

  // ---------- scenes ----------

  /** Asks what to make: a scene, an opening or an ending. */
  async askScene() {
    const card = (close, kind, icon, title, words) => h('button.scene-card', { onclick: () => close(kind) }, h('span', {}, icon), h('b', {}, title), h('em', {}, words));
    const kind = await openDialog((close) => h('div.form', {}, h('h2', {}, 'What comes next?'), h('div.scene-cards', {},
      card(close, 'scene', '🎬', 'A scene', 'More story'), card(close, 'open', '🌟', 'An opening', 'The name of the movie'), card(close, 'end', '🏁', 'An ending', 'The End, and who was in it'))), { className: 'wide' });
    if (!kind) return;
    pop();
    await this.addScene(null, kind);
  }

  /** What a scene is called: its number, or a star or a flag. */
  labelOf(s) { return s.kind === 'open' ? '🌟' : s.kind === 'end' ? '🏁' : String(this.scenes.filter((x) => !x.kind).indexOf(s) + 1); }
  titleOf(s) { return s.kind === 'open' ? 'the opening' : s.kind === 'end' ? 'the ending' : 'scene ' + this.labelOf(s); }

  async addScene(from = null, kind = 'scene') {
    await this.save();
    const names = Object.keys(SETS), ending = this.scenes.findIndex((s) => s.kind === 'end');
    let at = this.data ? this.scenes.indexOf(this.data) + 1 : this.scenes.length;
    if (kind === 'open') at = 0;
    if (kind === 'end') at = this.scenes.length;
    if (kind === 'scene' && !from && ending >= 0) at = min(at, ending);          // new scenes go before the ending
    const s = from ? { ...copy(from), id: db.uid(), created: Date.now() } : blankScene(this.movie.id, at, names[this.scenes.length % names.length]);
    if (kind !== 'scene') Object.assign(s, { kind, place: this.scenes.at(kind === 'open' ? 0 : -1)?.place || 'castle', words: kind === 'open' ? openingWords(this.movie.title) : endingWords(), length: kind === 'open' ? 6 : creditsLength(this.cast.length) });
    this.scenes.splice(at, 0, s);
    await this.choose(s);
    this.touch();
    await this.renumber();
    this.showTab(from ? this.tab : kind === 'scene' ? 'place' : 'words');
  }

  async renumber() {
    for (const [i, s] of this.scenes.entries()) if (s.order !== i) { s.order = i; if (s !== this.data) await db.putScene(s); else this.touch(); }
    this.showScenes();
  }

  async choose(s) {
    if (this.data && s !== this.data) await this.save();
    this.data = s;
    this.selected = this.picked = null;
    this.gesture = null;
    this.player.stop(); this.t = 0;
    this.past = []; this.future = [];
    this.stage.look = { ...HOME, ...s.view };
    await this.stage.setPlace(this.placeOf(s));
    if (this.data !== s) return;
    this.stage.limit(); this.stage.jump();
    this.sync();
    this.voices.ready(s);
    this.showScenes(); this.showPanel(); this.showUndo();
  }

  /** What to give the stage: the name of a place, or the photo. A lost photo becomes the castle. */
  placeOf(s) { return s.place.startsWith('photo:') ? this.photos.get(s.place.slice(6))?.blob || 'castle' : SETS[s.place] ? s.place : 'castle'; }

  sync() { this.stage.show(this.data.items, this.cast); }

  async sceneMenu() {
    const i = this.scenes.indexOf(this.data), last = this.scenes.length - 1;
    const pick = await openDialog((close) => h('div.form', {}, h('h2', {}, this.titleOf(this.data).replace(/^./, (c) => c.toUpperCase())), h('div.menu', {},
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
    if (!await confirmDialog({ icon: '🗑️', text: `Throw away ${this.titleOf(gone)}?`, yes: 'Throw away', no: 'Keep', danger: true })) return;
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
      // On the Action page people are in the middle of things, so keep the picture from before.
      const picture = (!this.acting || !s.picture) && snapshot(256);
      if (picture) { this.wordsArt.draw(s, null, lengthOf(s), this.cast, this.faces); picture.getContext('2d').drawImage(this.sheet, 0, 0, picture.width, picture.height); }
      if (picture) s.picture = await new Promise((done) => picture.toBlob(done, 'image/jpeg', 0.8));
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

  capture() { return copy({ place: this.data.place, view: this.stage.look, items: this.data.items, length: this.data.length, words: this.data.words }); }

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
    this.data.place = s.place; this.data.items = s.items; this.data.length = s.length; this.data.words = s.words;
    this.player.stop();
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
    if (more.style === 'rocket') spot.z = max(-5, spot.z - 2);                       // it is tall, so further back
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

  // ---------- acting ----------

  act() { return this.item()?.acts?.find((a) => a.id === this.picked) || null; }
  nameOf(item) { return (item.type === 'char' && this.cast.find((c) => c.id === item.who)?.name) || 'this one'; }

  /** Gives someone something to do now, and shows it. */
  addAct(item, act) {
    insert(item, act);
    this.picked = act.id;
    this.sync();
    this.touch();
    this.showPanel();
    this.watch(act);
  }

  addMove(move, more = {}) {
    const item = this.item();
    this.remember();
    pop();
    this.addAct(item, { id: db.uid(), kind: 'do', t: Math.round(this.t * 10) / 10, dur: MOVES[move].dur, move, ...more });
  }

  addPath(item, points) {
    const path = smooth(points), long = pathLength(path), pace = item.type === 'char' ? 1.7 : ['car', 'plane', 'boat'].includes(item.style) ? 3.2 : 2.2;
    this.addAct(item, { id: db.uid(), kind: 'go', t: Math.round(this.t * 10) / 10, dur: max(0.4, Math.round(long / pace / Math.sqrt(max(0.5, item.size)) * 10) / 10), path });
  }

  /** The megaphone. again: a recording to replace. */
  async talk(again = null) {
    const item = this.item();
    this.stop();
    const name = this.nameOf(item), made = await recordVoice(name === 'this one' ? 'This one' : name, this.face(item));
    if (!made || this.item() !== item) return;
    const sound = { id: db.uid(), movieId: this.movie.id, created: Date.now(), ...made };
    try { await db.putSound(sound); } catch (e) { console.error(e); this.saveNote.hidden = false; return; }
    await this.voices.add(sound);
    this.remember();
    const voice = again?.voice || 'mine', dur = Math.round(sound.long / VOICES[voice].rate * 100) / 100;
    if (again) { Object.assign(again, { sound: sound.id, dur }); settle(item, again); this.touch(); this.showPanel(); this.watch(again); }
    else this.addAct(item, { id: db.uid(), kind: 'say', t: Math.round(this.t * 10) / 10, dur, sound: sound.id, voice });
  }

  setVoice(act, voice) {
    const item = this.item(), sound = this.voices.sounds.get(act.sound);
    this.remember();
    pop();
    act.voice = voice;
    if (sound) act.dur = Math.round(sound.long / VOICES[voice].rate * 100) / 100;
    settle(item, act);
    this.touch(); this.showPanel();
    this.watch(act);
  }

  async askGrab() {
    const wall = this.data.items.find((i) => i.type === 'wall'), lying = this.data.items.filter((i) => i.type === 'weapon').map((i) => i.style);
    const near = [...new Set([...lying, ...(wall ? ON_WALL.filter((s) => !wall.empty?.includes(s)) : [])])], all = near.length ? near : Object.keys(WEAPONS);
    const style = await openDialog((close) => h('div.form', {}, h('h2', {}, 'Grab which weapon?'), h('div.tiles.grab', {}, all.map((s) => this.tile(pictureOf('weapon', s), s, false, () => close(s))))));
    if (style && this.item()) this.addMove('grab', { style });
  }

  /** Plays just one act. */
  watch(act) { this.play(act.t, act.move === 'hide' ? endOf(act) + 0.4 : endOf(act)); }

  play(from, to) { this.player.play(this.data, from, to); this.t = from; this.timeline.setPlaying(true); }
  stop() { this.player.stop(); this.timeline.setPlaying(false); }

  playOrStop() {
    if (this.player.playing) { this.stop(); return; }
    this.play(this.t > lengthOf(this.data) - 0.1 ? 0 : this.t);
  }

  seek(t) { this.stop(); this.t = max(0, min(lengthOf(this.data), t)); }

  removeAct() {
    const item = this.item(), act = this.act();
    if (!act) return;
    this.stop();
    this.change(() => { item.acts = item.acts.filter((a) => a !== act); });
    this.t = min(this.t, act.t);
    this.picked = null;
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
      if (e.key === 'Delete' || e.key === 'Backspace') { if (this.acting) this.removeAct(); else this.takeAway(); }
      if (e.key === ' ' && this.acting) { e.preventDefault(); this.playOrStop(); }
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
    if (this.acting) {
      this.stop();
      this.gesture = { kind: item.type === 'wall' ? 'look' : 'path', item, start: p, moved: false };
      if (item.id !== this.selected || this.picked) { this.selected = item.id; this.picked = null; this.showPanel(); }
      return;
    }
    this.gesture = { kind: 'drag', item, start: p, moved: false, slot: hit.slot };
    if (item.id !== this.selected || this.tab === 'words') { this.selected = item.id; if (this.tab === 'words') this.tab = 'char'; this.showPanel(); }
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
    if (g.kind === 'path') { this.lead(g, p); return; }
    if (!g.moved) { g.moved = true; this.pickUp(g); }
    this.carry(g, p);
  }

  /** On the Action page: leads someone along, and remembers the way. */
  lead(g, p) {
    const item = g.item;
    if (!g.moved) {
      g.moved = true;
      this.remember();
      const now = poseAt(item, this.t), foot = this.stage.toPicture(new THREE.Vector3(now.x, now.y, now.z));
      g.off = { x: g.start.x - foot.x, y: g.start.y - foot.y };
      g.points = [[now.x, now.y, now.z]];
      g.high = item.type === 'sticker' || isRocket(item) || now.y > 0.02;             // rocket ships fly, even from the ground
      g.drag = { item, at: g.points[0], turn: now.turn, far: 0 };
    }
    const last = g.points.at(-1), x = p.x - g.off.x, y = p.y - g.off.y;
    const at = g.high ? this.stage.glassAt(x, y, new THREE.Vector3(...last)) : this.stage.floorAt(x, y);
    if (!at) return;
    const spot = g.high ? [max(-10, min(10, at.x)), max(0, min(8, at.y)), max(-8, min(5, at.z))] : [at.x, 0, at.z], gap = hypot(spot[0] - last[0], spot[1] - last[1], spot[2] - last[2]);
    g.drag.at = spot;
    if (gap < 0.09) return;
    g.points.push(spot);
    g.drag.far += gap;
    if (isRocket(item)) {                           // the nose follows the finger, a little behind
      const old = g.drag.nose || [0, 1, 0], k = min(0.5, gap * 1.2), up = 1 - min(1, spot[1] / 1.4), to = old.map((n, i) => n + ((spot[i] - last[i]) / gap * (1 - up) + (i === 1 ? up : 0) - n) * k), long = hypot(...to);
      if (long > 0.1) g.drag.nose = to.map((n) => n / long);
    }
    if (item.type === 'char' && hypot(spot[0] - last[0], spot[2] - last[2]) > 0.04) g.drag.turn = Math.atan2(spot[0] - last[0], spot[2] - last[2]);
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
    if (g.kind === 'look' && !g.moved && this.selected) { this.selected = this.picked = null; this.showPanel(); }
    if (g.kind === 'path' && g.moved) { if (pathLength(g.points) > 0.2) this.addPath(g.item, g.points); else { this.past.pop(); this.showUndo(); } return; }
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

  resize(w, hgt) { this.stage.resize(w, hgt); this.wordsArt.resize(w, hgt); }

  update(dt) {
    if (this.acting && this.data) {
      const end = this.player.playing && this.player.tick();
      if (this.player.playing || end) this.t = this.player.t;
      if (end) this.stop();
      this.stage.perform(this.t, this.gesture?.drag);
      this.timeline.setTime(this.t);
    }
    this.stage.update(dt);
    this.showPaths();
    if (this.data) {
      if (this.wordsT != null && (this.wordsT += dt) > 4.5) this.wordsT = null;
      this.wordsArt.draw(this.data, this.acting ? this.t : this.wordsT ?? null, lengthOf(this.data), this.cast, this.faces);
      if (this.tune) { this.tuneT += dt; if (this.tuneT > 4) this.hush(); else this.tune.more(this.tuneT); }
    }
    if (this.bounce) {                              // new things land with a little bounce
      const v = this.stage.views.get(this.bounce.id), t = (this.bounce.t += dt) / 0.45;
      if (v && t < 1) { const s = 1 + Math.sin(t * PI * 2.5) * (1 - t) * 0.16; v.inner.scale.set(1 / Math.sqrt(s) * (v.scale0 ??= v.inner.scale.x), s * v.scale0, 1 / Math.sqrt(s) * v.scale0); } else { if (v?.scale0) v.inner.scale.setScalar(v.scale0); this.bounce = null; }
    }
    this.showBox(this.pickBox, !(this.acting && (this.player.playing || this.gesture?.drag || this.view()?.away)) && this.view());
    this.showBox(this.giveBox, this.gesture?.target && this.view(this.gesture.target));
  }

  /** Draws the paths of whoever is picked, as dots on the picture. */
  showPaths() {
    const lines = [], item = this.acting && !this.player.playing && this.item();
    if (item) {
      for (const a of item.acts || []) if (a.kind === 'go') lines.push([Array.from({ length: 25 }, (_, i) => { const p = poseAt(item, a.t + a.dur * min(0.999, i / 24)); return [p.x, p.y, p.z]; }), a.id === this.picked]);
      if (this.gesture?.points) lines.push([[...this.gesture.points, this.gesture.drag.at], true]);
    }
    while (this.pathArt.children.length < lines.length) this.pathArt.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    [...this.pathArt.children].forEach((el, i) => {
      const line = lines[i];
      el.setAttribute('d', line ? 'M' + line[0].map((p) => { const s = this.stage.toPicture(new THREE.Vector3(...p)); return `${s.x.toFixed(1)} ${s.y.toFixed(1)}`; }).join('L') : '');
      el.setAttribute('class', line?.[1] ? 'on' : '');
    });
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
    this.rail = h('nav.rail.short', {}, TABS.map(([id, icon, label]) => h('button.tab', { 'data-tab': id, onclick: () => { pop(); if (id !== 'act' && this.item()?.type !== id) this.selected = null; this.showTab(id); } }, h('span.tab-icon', {}, icon), h('span', {}, label))));
    this.panel = h('aside.panel');
    this.pickBox = h('div.pick-box', { hidden: true });
    this.giveBox = h('div.pick-box.give', { hidden: true });
    this.pathArt = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.pathArt.setAttribute('class', 'paths');
    this.sheet = h('canvas.words');
    this.wordsArt = new WordsArt(this.sheet);
    this.glass = h('div.glass', {}, this.sheet, this.pathArt, this.pickBox, this.giveBox);
    this.timeline = new Timeline({
      seek: (t) => this.seek(t), play: () => this.playOrStop(),
      pick: (item, act) => { this.stop(); this.selected = item.id; this.picked = act?.id || null; if (act) this.t = act.t; this.showPanel(); },
      change: (item, act, how, value) => { this.remember('time' + act.id); act[how] = value; this.t = act.t; this.touch(); this.showTimeline(); },
      done: (item, act) => { if (act) settle(item, act); this.touch(); this.showPanel(); },
      longer: (t) => { this.remember('longer'); this.data.length = t; this.touch(); this.showTimeline(); },
    }, (item) => this.face(item));
    const act = (icon, label, fn) => h('button.act', { title: label, 'aria-label': label, onclick: fn }, h('span', {}, icon));
    this.below = h('footer.below', {}, this.timeline.element, this.camBar = h('div.acts', {}, act('➖', 'See more', () => this.zoomBy(1.25)), act('➕', 'Look closer', () => this.zoomBy(0.8)), h('button.act', { onclick: () => this.resetLook() }, h('span', {}, '🎥'), 'Camera back')));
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
      title: s === this.data ? 'Move, copy or throw away' : this.titleOf(s), 'aria-label': `Scene ${i + 1}`,
      onclick: () => { pop(); if (s === this.data) this.sceneMenu(); else this.choose(s); } },
    s.picture && h('img', { src: this.url(s.picture), alt: '', draggable: false }), h('span.scene-n', {}, this.labelOf(s)), s === this.data && h('span.scene-more', {}, '⋯'))),
    h('button.scene-pic.new', { title: 'Make another scene', 'aria-label': 'Make another scene', onclick: () => { pop(); this.askScene(); } }, '+'));
    this.strip.scrollLeft = old;
    this.strip.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  showTab(id) {
    const was = this.acting, changed = was !== (id === 'act');
    this.tab = id;
    this.stop(); this.hush();
    this.wordsT = id === 'words' && this.data.words ? 0 : null;
    if (changed || !this.fitted) {
      this.fitted = true;
      this.picked = null; this.t = 0;
      if (!this.acting) this.stage.perform(null);
      this.timeline.element.hidden = !this.acting; this.camBar.hidden = this.acting;
      fit();                                        // the timeline needs more room under the picture
    }
    this.showPanel();
  }

  showTimeline() { if (this.acting) this.timeline.show(this.data, this.item(), this.act()); }

  /** A little picture of something in the scene. */
  face(item) {
    if (item.type === 'sticker') return isEmoji(item.art) ? h('span', {}, item.art) : h('img', { src: stickerSrc(item.art), alt: '', draggable: false });
    const who = item.type === 'char' && this.cast.find((c) => c.id === item.who);
    return who ? (who.picture ? h('img', { src: this.url(who.picture), alt: '', draggable: false }) : h('span', {}, '🙂')) : h('img', { src: pictureOf(item.type, item.type === 'wall' ? 'wall' : item.style), alt: '', draggable: false });
  }

  showPanel() {
    if (!this.data) return;
    const item = this.item();
    if (item && !this.acting && this.tab !== 'words') this.tab = item.type === 'wall' ? 'weapon' : item.type;
    this.showTimeline();
    for (const b of this.rail.children) { b.classList.toggle('on', b.dataset.tab === this.tab); b.setAttribute('aria-pressed', b.dataset.tab === this.tab); }
    const scroll = () => this.panel.querySelector('.tile-scroll') || this.panel, key = this.tab + (this.tab === 'sticker' ? this.group : '');
    const top = scroll().scrollTop, same = this.panel.dataset.tab === key;
    this.panel.dataset.tab = key;
    const build = { place: () => this.placePanel(), char: () => this.charPanel(), weapon: () => this.weaponPanel(), thing: () => this.thingPanel(), sticker: () => this.stickerPanel(), words: () => this.wordsPanel(), act: () => this.actPanel() }[this.tab];
    this.panel.replaceChildren(...[...build(), item && !this.acting && this.tab !== 'words' && this.adjust(item)].filter(Boolean));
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

  // ---------- words and music ----------

  /** Changes the words. again: show them arriving once more. */
  setWords(more, again = true, group = null) {
    this.remember(group);
    this.data.words = more && { ...(this.data.words || plainWords()), ...more };
    if (more?.credits) this.data.length = max(lengthOf(this.data), creditsLength(this.cast.length));
    this.wordsT = again && more ? 0 : null;
    this.touch();
    if (!group) this.showPanel();
  }

  hush() { this.tune?.stop(); this.tune = null; }

  setTune(name) {
    this.setWords({ music: name }, false);
    this.hush();
    this.tune = name ? startTune(name) : null; this.tuneT = 0;
    if (!name) nope();
  }

  wordsPanel() {
    const w = this.data.words;
    if (!w) return [h('h2', {}, 'Words'), h('p.tip', {}, 'Put words on this scene, like “Once upon a time”.'), h('button.btn.btn-go.photo-btn', { onclick: () => { pop(); this.selected = null; this.setWords({}); } }, '🔤 Add words'),
      h('p.tip', {}, 'For the name of your movie, or The End, tap the yellow + and pick an opening or an ending.')];
    const box = (key, label) => h('input.words-box', { value: w[key] || '', maxLength: 60, placeholder: label, 'aria-label': label, autocomplete: 'off', spellcheck: false, oninput: (e) => this.setWords({ [key]: e.target.value }, false, 'text' + key), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
    const chip = (key, icon, label) => h('button.chip' + (w[key] ? '.on' : ''), { 'aria-pressed': String(!!w[key]), onclick: () => { pop(); this.setWords({ [key]: !w[key] }); } }, `${icon} ${label}`);
    return [h('h2', {}, 'Words'), box('text', 'Big words'), box('small', 'Little words'),
      h('div.tools.three', {}, Object.entries(STYLES).map(([id, s]) => h('button.tool' + (w.style === id ? '.on' : ''), { onclick: () => { pop(); this.setWords({ style: id }); } }, h('span', {}, s.icon), s.label))),
      swatches(w.color, (c) => { this.setWords({ color: c }, false, 'wcolor'); }, () => this.showPanel()),
      h('div.pick-row', {}, chip('curtain', '🎭', 'Curtain'), chip('credits', '🧍', 'Everyone')),
      h('div.tools.three', {}, [['', { icon: '🔇', label: 'No music' }], ...Object.entries(TUNES)].map(([id, t]) => h('button.tool' + ((w.music || '') === id ? '.on' : ''), { onclick: () => this.setTune(id) }, h('span', {}, t.icon), t.label))),
      h('div.tools.few', {}, h('button.tool', { onclick: () => { pop(); this.wordsT = 0; } }, h('span', {}, '▶️'), 'Watch it'), h('button.tool', { onclick: () => { unpop(); this.hush(); this.setWords(null); } }, h('span', {}, '🗑️'), 'No words'))];
  }

  actPanel() {
    const item = this.item(), act = this.act(), items = this.data.items.filter((i) => i.type !== 'wall');
    if (!item || item.type === 'wall') return [h('h2', {}, 'Action!'), h('p.tip', {}, items.length ? 'Tap someone. Then drag them to make a path, or pick what they do.' : 'Put some people in your scene first!'),
      h('div.tile-scroll', {}, h('div.tiles', {}, items.map((i) => h('button.tile', { 'aria-label': 'Pick ' + this.nameOf(i), onclick: () => { this.selected = i.id; pop(); this.showPanel(); } }, h('span.tile-face', {}, this.face(i))))))];
    const hold = item.type === 'char' ? this.holdOf(item) : null;
    const moves = Object.entries(MOVES).filter(([, m]) => !m.who || (m.who === 'char' && item.type === 'char') || (m.who === 'fighter' && (item.type === 'char' || (item.type === 'weapon' && SHOTS[item.style]))) || (m.who === 'rocket' && isRocket(item)));
    const tap = (id) => {
      if (id === 'grab') this.askGrab();
      else if (id === 'fight' && !canFight(item, hold)) toast('They need a weapon first! Try Grab.');
      else this.addMove(id);
    };
    return [h('h2', {}, item.type === 'char' ? `What does ${this.nameOf(item) === 'this one' ? 'this person' : this.nameOf(item)} do?` : 'What does it do?'),
      h('p.tip', {}, isRocket(item) ? '👆 Drag it through the sky to make it fly!' : '👆 Drag them in the picture to make a path!'),
      h('button.btn.btn-go.photo-btn', { onclick: () => { pop(); this.talk(); } }, '📣 Talk'),
      h('div.tile-scroll', {}, h('div.tiles', {}, moves.map(([id, m]) => this.tile(h('span.tile-face', {}, m.icon), m.label, false, () => tap(id), true)))),
      act && this.actAdjust(item, act)];
  }

  /** The buttons for changing the act that is picked. */
  actAdjust(item, act) {
    const long = act.kind === 'go' && pathLength(act.path);
    const set = (dur) => { this.stop(); this.remember('dur' + act.id); act.dur = max(0.3, Math.round(dur * 20) / 20); settle(item, act); this.t = act.t; this.touch(); this.showTimeline(); };
    const tool = (icon, label, onclick) => h('button.tool', { onclick }, h('span', {}, icon), label);
    if (act.kind === 'say') return h('div.adjust', {},
      h('div.tools.voices', {}, Object.entries(VOICES).map(([id, v]) => h('button.tool' + ((act.voice || 'mine') === id ? '.on' : ''), { onclick: () => this.setVoice(act, id) }, h('span', {}, v.icon), v.label))),
      h('div.tools.few', {}, tool('▶️', 'Hear it', () => this.watch(act)), tool('📣', 'Say it again', () => this.talk(act)), tool('🗑️', 'Take away', () => this.removeAct())));
    return h('div.adjust', {},
      long ? slider('How fast', '🐢', '🐇', 0.4, 9, long / act.dur, (v) => set(long / v)) : act.kind === 'do' && act.move !== 'grab' && slider('How long', '⏱️', '⏳', 0.5, 20, act.dur, set),
      h('div.tools.few', {}, tool('▶️', 'Watch it', () => this.watch(act)), tool('🗑️', 'Take away', () => this.removeAct())));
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
    this.hush();
    setView(null);
    this.stage.close();
    for (const f of this.faces?.values() || []) f?.close();
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
  }
}
