// A scene in 3D: the place, the light, and everybody and everything in it.
//
// A scene is saved as:
//   { id, movieId, order, created,
//     place: 'castle' (see sets.js) or 'photo:<id>',
//     view: { yaw, pitch, far, x, y, z },               (where the camera is, and what it looks at)
//     items: [{ id, type, x, y, z, size, turn, tip, ... }], picture: JPEG Blob }
// and the items are:
//   char:    who = the character's id, hold = { L, R } once its weapons were changed in this scene
//   weapon:  style, color
//   wall:    the wall of weapons; empty = the styles that were taken off it
//   thing:   style, color (see things.js)
//   sticker: art (see stickers.js), flip
// Any of them can have acts: what they do, and when (see acting.js). length: seconds, if the
// scene was made longer than what happens in it.

import * as THREE from 'three';
import { Puppet, paintTexture } from './puppet.js?v=14';
import { buildPart, dispose, WEAPONS } from './parts.js?v=14';
import { buildWall, buildSticker } from './things.js?v=14';
import { buildSet } from './sets.js?v=14';
import { clearAway } from './build.js?v=14';
import { poseAt, mixAngle, isRocket, SHOTS, ROUND } from './acting.js?v=14';
import { getRenderer, studioLight } from './studio.js?v=14';

const { min, max, sin, cos, PI, hypot, atan2 } = Math;
export const HOME = { yaw: 0, pitch: 0.09, far: 8.6, x: 0, y: 1.45, z: -0.6 };
export const FLOOR = { left: -7, right: 7, back: -6.2, front: 4 };
const _v = new THREE.Vector3(), _box = new THREE.Box3(), _spot = new THREE.Vector3(), _up = new THREE.Vector3(), _nose = new THREE.Vector3(), _turn = new THREE.Euler(), _q = new THREE.Quaternion();

export class Stage {
  constructor() {
    getRenderer();
    this.scene = new THREE.Scene();
    this.scene.environment = studioLight();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 240);
    this.key = new THREE.DirectionalLight('#ffffff', 2.3);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1536, 1536);
    Object.assign(this.key.shadow.camera, { left: -9, right: 9, top: 12, bottom: -6, near: 1, far: 40 });
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.03;
    this.key.shadow.radius = 4;
    this.rim = new THREE.DirectionalLight('#bcd7ff', 0.7);
    this.rim.position.set(-3, 4, -5);
    this.scene.add(this.key, this.key.target, this.rim);
    this.ray = new THREE.Raycaster();
    this.time = 0;
    this.views = new Map();                  // item id -> { item, holder, inner, box, puppet }
    this.paints = new Map();                 // character id -> their painting, shared by every copy of them
    this.fx = new THREE.Group();             // smoke, cannonballs and other short-lived things
    this.scene.add(this.fx);
    this.look = { ...HOME };
    this.eased = { ...HOME };
  }

  // ---------- the place ----------

  /** place: a name from sets.js, or a photo (a Blob) to put behind everything. */
  async setPlace(place) {
    if (this.place === place) return;
    this.place = place;
    let photo = null;
    if (place instanceof Blob) {
      const img = await createImageBitmap(place, { imageOrientation: 'flipY' });
      if (this.place !== place) return;
      photo = new THREE.Texture(img);
      photo.flipY = false;
      photo.colorSpace = THREE.SRGBColorSpace;
      photo.needsUpdate = true;
    }
    this.dropPlace();
    if (photo) {
      this.scene.background = this.photo = photo;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.32 }));
      floor.receiveShadow = true;
      this.set = { object: floor, tick() {}, fog: null, light: { color: '#ffffff', power: 2.2, from: [2.6, 7, 4.5], all: 0.85, rim: '#dfe9ff' }, turn: 0.9, far: 13 };
    } else this.set = buildSet(place);
    this.scene.add(this.set.object);
    const { light, fog } = this.set;
    this.scene.fog = fog ? new THREE.Fog(...fog) : null;
    this.key.color.set(light.color); this.key.intensity = light.power * 1.25;
    this.key.position.set(...light.from).multiplyScalar(2.4);
    this.rim.color.set(light.rim);
    this.scene.environmentIntensity = light.all * 0.55;
  }

  dropPlace() {
    if (this.set) clearAway(this.set.object);
    this.photo?.image.close?.(); this.photo?.dispose();
    this.set = this.photo = this.scene.background = null;
  }

  // ---------- who and what is in the scene ----------

  /** Makes the 3D scene match the list of items. Cheap enough to call after every change. */
  show(items, cast) {
    this.cast = cast;
    const want = new Map(items.map((i) => [i.id, i]));
    for (const [id, v] of this.views) if (!want.has(id) || v.look !== this.lookOf(want.get(id))) { this.drop(v); this.views.delete(id); }
    for (const item of items) {
      if (!this.views.has(item.id)) this.views.set(item.id, this.build(item));
      this.put(this.views.get(item.id), item);
    }
  }

  /** Everything about an item that means building it again when it changes. */
  lookOf(i) {
    if (i.type === 'char') return JSON.stringify([i.who, i.hold || 0]);
    return JSON.stringify([i.type, i.style, i.color, i.art, i.empty]);
  }

  build(item) {
    const holder = new THREE.Group(), v = { item, holder, look: this.lookOf(item), type: item.type };
    if (item.type === 'char') {
      const c = this.cast.find((x) => x.id === item.who);
      v.puppet = new Puppet();
      v.puppet.shared = true;
      v.data = c; v.grabbed = '';
      v.puppet.show({ ...c, weapons: this.holdAt(item) });
      v.puppet.still = true; v.puppet.pose(); v.puppet.still = false;
      v.inner = v.puppet.object;
      this.paintOf(c).then((list) => { for (const [part, t] of list) v.puppet.setPaint(part, t); });
    } else if (item.type === 'weapon') {
      const part = buildPart('weapon', item.style, item.color), hold = WEAPONS[item.style].hold;
      part.scale.setScalar(1.15);
      if (hold === 'up') part.rotation.z = -0.3;
      if (hold === 'bow') part.rotation.set(0, 1.2, 0.12);
      if (hold === 'shield') part.rotation.x = -0.16;
      if (hold === 'aim') part.rotation.set(0, 0.9, 0);
      _box.setFromObject(part);
      part.position.set(-(_box.min.x + _box.max.x) / 2, -_box.min.y, 0);
      v.inner = new THREE.Group().add(part);
    } else if (item.type === 'wall') v.inner = buildWall(item.empty || []);
    else if (item.type === 'sticker') v.inner = buildSticker(item.art);
    else v.inner = buildPart('thing', item.style, item.color);
    holder.add(v.inner);
    holder.userData.view = v;
    v.box = new THREE.Box3().setFromObject(v.inner);
    this.scene.add(holder);
    return v;
  }

  /** Loads a character's painting once, however many times they are in the scene. */
  paintOf(c) {
    if (!this.paints.has(c.id)) this.paints.set(c.id, Promise.all(Object.entries(c.paint || {}).map(async ([part, blob]) => [part, await paintTexture(blob)])).catch(() => []));
    return this.paints.get(c.id);
  }

  put(v, item) { v.item = item; this.stand(v, item); }

  /** Puts something in its place. pose has the same x, y, z, size, turn and tip as an item. */
  stand(v, item) {
    const h = v.holder, tip = item.tip || 0;
    h.scale.setScalar(item.size);
    if (item.flip) h.scale.x *= -1;
    if (v.type === 'sticker') {              // always faces the camera; turning spins it like a wheel
      h.position.set(item.x, item.y, item.z);
      v.inner.rotation.z = ((item.turn || 0) + tip) * (item.flip ? 1 : -1);
      return;
    }
    h.rotation.set(0, item.turn || 0, tip, 'ZYX');
    this.seat(v, item);
    h.position.copy(_spot);
    if (item.nose) h.quaternion.premultiply(_q.setFromUnitVectors(_up, _nose.set(...item.nose)));
  }

  /** Works out where something's foot is (_spot). With a nose it turns about its middle. */
  seat(v, item) {
    const tip = item.tip || 0;
    _turn.set(0, item.turn || 0, tip, 'ZYX');
    // Something tipped over lies on the ground, not in it.
    let low = 0;
    if (tip) for (let i = 0; i < 8; i++) { _v.set(i & 1 ? v.box.max.x : v.box.min.x, i & 2 ? v.box.max.y : v.box.min.y, i & 4 ? v.box.max.z : v.box.min.z).applyEuler(_turn); low = min(low, _v.y); }
    _spot.set(item.x, item.y - low * item.size * 0.86, item.z);
    _up.set(0, 1, 0).applyEuler(_turn);
    if (item.nose) { const half = v.box.max.y * item.size / 2; _spot.addScaledVector(_up, half).addScaledVector(_nose.set(...item.nose), -half); }
  }

  drop(v) {
    v.holder.removeFromParent();
    v.inner.userData.freeMap?.();
    if (v.puppet) v.puppet.free(); else dispose(v.inner);
  }

  // ---------- acting ----------

  /** The weapons a character has: the ones from the start, and the ones grabbed by time t. */
  holdAt(item, t = null, grabbed = t == null ? null : poseAt(item, t).grabbed) {
    let hold = { L: null, R: null, ...(item.hold || this.cast.find((c) => c.id === item.who)?.weapons) };
    for (const style of grabbed || []) {
      const lying = [...this.views.values()].find((v) => v.type === 'weapon' && v.item.style === style);
      hold = { ...hold, [!hold.R ? 'R' : !hold.L ? 'L' : 'R']: { style, color: lying?.item.color || null } };
    }
    return hold;
  }

  /**
   * Shows the scene as it is t seconds after it starts. null shows it as it was set up.
   * drag: { item, at, far } is someone being dragged right now.
   */
  perform(t, drag = null) {
    this.puffs = 0;
    const poses = new Map(), taken = [];
    for (const v of this.views.values()) {
      if (t == null) { if (v.acting) this.calm(v); continue; }
      v.acting = true;
      const p = poseAt(v.item, t);
      if (drag?.item === v.item) { [p.x, p.y, p.z] = drag.at; p.turn = drag.turn ?? p.turn; p.walk = 1; p.far = drag.far; p.speed = 2; p.hidden = p.away = false; if (drag.nose) { p.nose = drag.nose; p.burn = 1; } }
      poses.set(v, p);
      if (p.grabbed) taken.push(...p.grabbed);
    }
    if (t == null) { this.tidy(); return; }
    // What was grabbed is gone from the ground, or from the wall.
    const slots = new Map();
    for (const v of this.views.values()) if (v.type === 'wall') v.inner.traverse((o) => { if (o.userData.slot) { o.visible = true; slots.set(o.userData.slot, o); } });
    for (const style of taken) {
      const lying = [...poses].find(([v, p]) => v.type === 'weapon' && v.item.style === style && !p.hidden);
      if (lying) lying[1].hidden = true; else if (slots.has(style)) slots.get(style).visible = false;
    }
    for (const [v, p] of poses) {
      if (p.fight) this.fight(v, p, poses);
      const mouth = p.say && this.mouthAt ? this.mouthAt(p.say.sound, p.say.t) : 0;
      if (!v.puppet) p.size *= 1 + mouth * 0.09;        // things without a mouth bounce when they talk
      this.stand(v, p);
      v.holder.visible = !p.hidden;
      v.away = !!p.away;
      if (isRocket(v.item)) { v.inner.userData.burn = p.burn; if (drag?.item !== v.item) this.exhaust(v, t); }
      if (p.puff != null) this.poof(p, v, p.puff);
      if (!v.puppet) continue;
      const grabbed = (p.grabbed || []).join();
      if (grabbed !== v.grabbed) { v.grabbed = grabbed; v.puppet.show({ ...v.data, weapons: this.holdAt(v.item, t, p.grabbed) }); }
      const step = 1.3 * p.size * v.data.shape.size * max(1, Math.sqrt(p.speed / 1.7));
      v.puppet.script = { walk: p.walk * (p.y > 0.15 ? 0.2 : 1), stride: p.far / step * PI * 2, act: p.act || (p.say && { name: 'chat', t: p.say.t, dur: 99 }), mouth };
    }
    this.tidy();
  }

  /** Back to how it was set up. */
  calm(v) {
    v.acting = v.away = false;
    v.holder.visible = true;
    if (isRocket(v.item)) v.inner.userData.burn = 0;
    if (v.type === 'wall') v.inner.traverse((o) => { if (o.userData.slot) o.visible = true; });
    if (v.puppet) { v.puppet.relax(); if (v.grabbed) { v.grabbed = ''; v.puppet.show({ ...v.data, weapons: this.holdAt(v.item) }); } }
    this.stand(v, v.item);
  }

  /** Turns to the nearest other person, and shoots if the weapon can. */
  fight(v, p, poses) {
    let target = null, near = Infinity;
    for (const [o, q] of poses) { const d = hypot(q.x - p.x, q.z - p.z); if (o !== v && o.type === 'char' && !q.hidden && d < near && d > 0.05) { near = d; target = [o, q]; } }
    if (target) p.turn = mixAngle(p.turn, atan2(target[1].x - p.x, target[1].z - p.z), p.fight.k);
    const hold = v.puppet ? this.holdAt(v.item, null, p.grabbed) : null, style = hold ? (hold.R || hold.L)?.style : v.item.style, shot = SHOTS[style];
    if (!shot) return;
    const size = p.size * (v.data?.shape.size || 1), fx = sin(p.turn), fz = cos(p.turn), hand = hold ? (hold.R ? 0.34 : -0.34) * size : 0, tall = v.box.max.y * p.size;
    const from = [p.x + fx * 0.75 * size - fz * hand, p.y + (style === 'bigcannon' ? 0.5 * size : hold ? tall * 0.45 : tall * 0.7), p.z + fz * 0.75 * size + fx * hand];
    const to = target ? [target[1].x, target[1].y + target[0].box.max.y * target[1].size * 0.5, target[1].z] : [p.x + fx * 7, from[1], p.z + fz * 7];
    const long = max(0.3, hypot(to[0] - from[0], to[2] - from[2]) - 0.25), life = min(0.85, long / shot.speed);
    for (let s = p.fight.s - 0.4; s >= 0; s -= ROUND) {
      if (shot.smoke && s < 0.45) for (let i = 0; i < 5; i++) { const u = s / 0.45, a = i * 2.4; this.puff(from[0] + fx * (0.2 + u * 0.5) + cos(a) * u * 0.22, from[1] + sin(a) * u * 0.2 + u * 0.15, from[2] + fz * (0.2 + u * 0.5) + sin(a) * u * 0.2, 0.17 * sin(PI * min(1, u + 0.18)) * size, '#f3f4f6'); }
      if (s < life) {
        const u = s / life;
        const b = this.puff(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u + (shot.arc || 0) * sin(u * PI) * 1.2, from[2] + (to[2] - from[2]) * u, 1, shot.color, shot.glow);
        b.scale.set(...shot.size.map((n) => n * max(0.6, size))); b.rotation.y = atan2(to[0] - from[0], to[2] - from[2]);
        if (shot.stars) for (let i = 1; i < 5; i++) { const w = max(0, u - i * 0.07); this.puff(from[0] + (to[0] - from[0]) * w, from[1] + (to[1] - from[1]) * w + sin(i * 9 + s * 20) * 0.08, from[2] + (to[2] - from[2]) * w, 0.05 / i * 1.6, i % 2 ? '#ff8ad8' : '#8fe3ff', true); }
      } else if (shot.boom && s < life + 0.5) {
        const u = (s - life) / 0.5;
        for (let i = 0; i < 9; i++) { const a = i * 2.4, up = (i % 3) - 0.7, r = shot.boom * (0.15 + u * 0.55); this.puff(to[0] + cos(a) * r, max(0.1, to[1] + up * r * 0.7), to[2] + sin(a) * r, shot.boom * 0.3 * (1 - u) * (0.7 + (i % 4) * 0.15), shot.stars ? ['#ffe14d', '#ff8ad8', '#8fe3ff'][i % 3] : ['#ffd23f', '#ff8a1f', '#f2452e'][i % 3], true); }
      }
    }
  }

  /** The smoke behind a rocket ship: a puff for every bit of time its engine was burning, spreading out over the ground when it is low. */
  exhaust(v, t) {
    const GAP = 0.08, LIFE = 1.7;
    let next = null;                                 // where it was one puff later
    for (let n = Math.floor(t / GAP); n >= 0 && n * GAP > t - LIFE; n--) {
      const q = poseAt(v.item, n * GAP), age = t - n * GAP, u = age / LIFE, a = n * 2.4, s = q.size;
      if (q.hidden || q.burn < 0.4) { next = null; continue; }
      this.seat(v, q);
      if (q.nose) _up.set(...q.nose);
      const { x, y, z } = _spot, back = next && (next[0] - x) * _up.x + (next[1] - y) * _up.y + (next[2] - z) * _up.z < -0.01;
      next = [x, y, z];
      const hot = age < 0.1, fat = min(s, 1.7) * (0.6 + q.burn * 0.4) * sin(PI * min(1, u * 0.88 + 0.12));
      if (y < 1.3 * s) for (const side of [0, PI]) {
        const far = s * (0.35 + (1.5 + (n % 5) * 0.2) * (1 - (1 - u) ** 2)), r = fat * (0.33 + (n % 3) * 0.08);
        this.puff(x + cos(a + side) * far, r * 0.7 + u * 0.3 * s, z + sin(a + side) * far * 0.8, r, hot ? '#ffb04a' : side ? '#ffffff' : '#e3e8f0', hot);
      } else if (!hot && !back) for (const side of [0, 1]) {        // a wobbly trail in the air, but not when it comes down tail first
        const off = (0.1 + u * 0.32) * s * (side ? 1 : -1), low = (0.9 + side * 0.35) * s;
        this.puff(x - _up.x * low + cos(a) * off, y - _up.y * low + sin(a * 1.7) * off * 0.6 - u * 0.2, z - _up.z * low + sin(a) * off, fat * (0.24 + (n * 3 + side * 2) % 5 * 0.045), side ? '#ffffff' : '#e3e8f0');
      }
    }
  }

  poof(p, v, u) {
    const tall = (v.type === 'sticker' ? 0.5 : v.box.max.y) * p.size, wide = max(0.3, (v.box.max.x - v.box.min.x) * p.size * 0.4), low = v.type === 'sticker' ? p.y - tall : p.y;
    for (let i = 0; i < 12; i++) { const a = i * 2.4, r = wide * (0.35 + u * 0.9); this.puff(p.x + cos(a) * r, low + tall * ((i % 4) + 0.6) / 4.4 + u * 0.2, p.z + sin(a) * r, max(0.14, tall * 0.2) * sin(PI * min(1, u * 0.85 + 0.15)), i % 3 ? '#ffffff' : '#dbe6ff'); }
  }

  /** One round puff of something. They are used again and again. */
  puff(x, y, z, r, color, glow = false) {
    this.puffLooks = this.puffLooks || new Map();
    const key = color + glow;
    if (!this.puffLooks.has(key)) this.puffLooks.set(key, glow ? new THREE.MeshBasicMaterial({ color, toneMapped: false }) : new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    let m = this.fx.children[this.puffs];
    if (!m) { this.puffShape = this.puffShape || new THREE.SphereGeometry(1, 14, 10); m = new THREE.Mesh(this.puffShape); this.fx.add(m); }
    this.puffs++;
    m.visible = true; m.material = this.puffLooks.get(key);
    m.position.set(x, y, z); m.rotation.set(0, 0, 0); m.scale.setScalar(max(0.001, r));
    return m;
  }
  tidy() { for (let i = this.puffs; i < this.fx.children.length; i++) this.fx.children[i].visible = false; }

  // ---------- pointing at things ----------

  aim(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / this.size.w * 2 - 1, 1 - y / this.size.h * 2), this.camera); }

  /** What is under a spot in the picture: { view, slot } or null. slot is a weapon on the wall. */
  hit(x, y, skip = null) {
    this.aim(x, y);
    const all = [...this.views.values()].filter((v) => v !== skip && v.holder.visible).map((v) => v.holder);
    for (const h of this.ray.intersectObjects(all, true)) {
      let o = h.object, slot = null;
      if (o.userData.solidAt && !o.userData.solidAt(h.uv)) continue;       // a see-through bit of a sticker
      while (o && !o.userData.view) { slot = slot || o.userData.slot; o = o.parent; }
      if (o) return { view: o.userData.view, slot, point: h.point };
    }
    return null;
  }

  /** Where a spot in the picture lands on the floor. */
  floorAt(x, y) {
    this.aim(x, y);
    const { origin, direction } = this.ray.ray, far = 26;
    const t = direction.y < -0.0001 ? min(far, -origin.y / direction.y) : far;
    const p = origin.clone().addScaledVector(direction, t);
    p.x = max(FLOOR.left, min(FLOOR.right, p.x)); p.z = max(FLOOR.back, min(FLOOR.front, p.z));
    return p;
  }

  /** Where a spot in the picture lands on an upright sheet of glass through a point, facing the camera. */
  glassAt(x, y, point) {
    this.aim(x, y);
    const n = new THREE.Vector3(sin(this.eased.yaw), 0, cos(this.eased.yaw));
    return this.ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, point), new THREE.Vector3());
  }

  /** Where a place in the scene is in the picture. */
  toPicture(p) { _v.copy(p).project(this.camera); return { x: (_v.x + 1) / 2 * this.size.w, y: (1 - _v.y) / 2 * this.size.h }; }

  /** The box around an item, in the picture. */
  frameOf(v) {
    v.holder.updateMatrixWorld();
    const r = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? v.box.max.x : v.box.min.x, i & 2 ? v.box.max.y : v.box.min.y, i & 4 ? v.box.max.z : v.box.min.z).applyMatrix4(v.holder.matrixWorld).project(this.camera);
      const x = (_v.x + 1) / 2 * this.size.w, y = (1 - _v.y) / 2 * this.size.h;
      r.left = min(r.left, x); r.right = max(r.right, x); r.top = min(r.top, y); r.bottom = max(r.bottom, y);
    }
    return r;
  }

  // ---------- the camera ----------

  /** Keeps the camera inside the place. */
  limit(look = this.look) {
    const s = this.set || { turn: 0.9, far: 13 };
    look.yaw = max(-s.turn, min(s.turn, look.yaw));
    look.pitch = max(-0.05, min(1.1, look.pitch));
    look.far = max(1.6, min(s.far, look.far));
    look.x = max(-6, min(6, look.x)); look.y = max(0.2, min(4.5, look.y)); look.z = max(-5, min(3, look.z));
    return look;
  }

  resize(w, h) { this.size = { w, h }; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  jump() { Object.assign(this.eased, this.look); }

  update(dt) {
    this.time += dt;
    const e = this.eased, k = min(1, dt * 11);
    for (const key of ['yaw', 'pitch', 'far', 'x', 'y', 'z']) e[key] += (this.look[key] - e[key]) * k;
    this.camera.position.set(e.x + sin(e.yaw) * cos(e.pitch) * e.far, max(0.25, e.y + sin(e.pitch) * e.far), e.z + cos(e.yaw) * cos(e.pitch) * e.far);
    this.camera.lookAt(e.x, e.y, e.z);
    this.camera.updateMatrixWorld();
    this.set?.tick(this.time);
    for (const v of this.views.values()) {
      if (v.puppet) { v.puppet.wet = this.place === 'underwater'; v.puppet.update(dt); }
      if (v.type === 'sticker') v.holder.rotation.y = e.yaw;
      v.inner.userData.tick?.(this.time);
    }
  }

  close() {
    for (const v of this.views.values()) this.drop(v);
    this.views.clear();
    this.dropPlace();
    this.place = null;
    for (const p of this.paints.values()) p.then((list) => list.forEach(([, t]) => { t.image?.close?.(); t.dispose(); }));
    this.paints.clear();
    this.key.shadow.dispose();
    this.puffShape?.dispose();
    for (const m of this.puffLooks?.values() || []) m.dispose();
  }
}
