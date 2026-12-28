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

import * as THREE from 'three';
import { Puppet, paintTexture } from './puppet.js?v=3';
import { buildPart, dispose, WEAPONS } from './parts.js?v=3';
import { buildWall, buildSticker } from './things.js?v=3';
import { buildSet } from './sets.js?v=3';
import { clearAway } from './build.js?v=3';
import { getRenderer, studioLight } from './studio.js?v=3';

const { min, max, sin, cos } = Math;
export const HOME = { yaw: 0, pitch: 0.09, far: 8.6, x: 0, y: 1.45, z: -0.6 };
export const FLOOR = { left: -7, right: 7, back: -6.2, front: 4 };
const _v = new THREE.Vector3(), _box = new THREE.Box3();

export class Stage {
  constructor() {
    getRenderer();
    this.scene = new THREE.Scene();
    this.scene.environment = studioLight();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 240);
    this.key = new THREE.DirectionalLight('#ffffff', 2.3);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1536, 1536);
    Object.assign(this.key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -7, near: 1, far: 40 });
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
      v.puppet.show({ ...c, weapons: { L: null, R: null, ...(item.hold || c.weapons) } });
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

  put(v, item) {
    v.item = item;
    const h = v.holder, tip = item.tip || 0;
    h.scale.setScalar(item.size);
    if (item.flip) h.scale.x *= -1;
    if (v.type === 'sticker') {              // always faces the camera; turning spins it like a wheel
      h.position.set(item.x, item.y, item.z);
      v.inner.rotation.z = (item.turn || 0) * (item.flip ? 1 : -1);
      return;
    }
    h.rotation.set(0, item.turn || 0, tip, 'ZYX');
    // Something tipped over lies on the ground, not in it.
    let low = 0;
    if (tip) for (let i = 0; i < 8; i++) { _v.set(i & 1 ? v.box.max.x : v.box.min.x, i & 2 ? v.box.max.y : v.box.min.y, i & 4 ? v.box.max.z : v.box.min.z).applyEuler(h.rotation); low = min(low, _v.y); }
    h.position.set(item.x, item.y - low * item.size * 0.86, item.z);
  }

  drop(v) {
    v.holder.removeFromParent();
    v.inner.userData.freeMap?.();
    if (v.puppet) v.puppet.free(); else dispose(v.inner);
  }

  // ---------- pointing at things ----------

  aim(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / this.size.w * 2 - 1, 1 - y / this.size.h * 2), this.camera); }

  /** What is under a spot in the picture: { view, slot } or null. slot is a weapon on the wall. */
  hit(x, y, skip = null) {
    this.aim(x, y);
    const all = [...this.views.values()].filter((v) => v !== skip).map((v) => v.holder);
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
      v.puppet?.update(dt);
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
  }
}
