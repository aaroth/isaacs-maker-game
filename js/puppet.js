// A character in 3D, built from its saved description, plus everything it can
// do: stand, wave, walk, jump and talk.
//
// A character is saved as:
//   { id, movieId, name, created, body, shape: { size, tall, wide, head },
//     colors: { partName: '#rrggbb' },          (only the ones that were changed)
//     items: [{ id, kind: 'eye'|'nose'|'mouth'|'deco', style, color, size, turn, pair, part, at: [x, y, z] }],
//     shoes: { style, color } | null, gloves: { style, color } | null,
//     weapons: { L: { style, color } | null, R: ... },
//     suit: { style, color, wear, before } | null,       (see suits.js)
//     paint: { partName: PNG Blob }, picture: PNG Blob }
// `at` is a cube point (see shapes.js), so things stay stuck on whatever the size.

import * as THREE from 'three';
import { BODIES, kindOf, otherSide } from './bodies.js?v=10';
import { Surface, buildGeometry, mirrored } from './shapes.js?v=10';
import { buildPart, dispose, WEAPONS, DECOS } from './parts.js?v=10';
import { buildMouth, MOUTHS } from './mouths.js?v=10';
import { buildSuit, dropSuit, suitKey, suitLift, coveredBy, helmetOf, makeBubbles, moveBubbles } from './suits.js?v=10';

const { sin, cos, PI, abs, max, min } = Math;

// ---------- the body's material: a colour with Isaac's painting on top ----------

const LOOKS = {
  clay: { roughness: 0.62, metalness: 0 },
  fur: { roughness: 0.92, metalness: 0 },
  metal: { roughness: 0.32, metalness: 0.35 },
  jelly: { roughness: 0.16, metalness: 0 },
};

export const blankPaint = (() => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

function skinMaterial(look) {
  const m = new THREE.MeshStandardMaterial({ ...LOOKS[look], map: blankPaint });
  m.onBeforeCompile = (shader) => {
    // The painting is stored with see-through already multiplied in, in ordinary screen colours.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 paint = texture2D(map, vMapUv);
      vec3 paintColor = paint.a > 0.001 ? clamp(paint.rgb / paint.a, 0.0, 1.0) : vec3(0.0);
      paintColor = mix(paintColor / 12.92, pow((paintColor + 0.055) / 1.055, vec3(2.4)), step(0.04045, paintColor));
      diffuseColor.rgb = mix(diffuseColor.rgb, paintColor, paint.a);`);
  };
  m.customProgramCacheKey = () => 'maker-skin';
  return m;
}

const shapeCache = new Map();
/** The shape and geometry of a body part, shared by every character with that body. */
function shapeOf(body, spec) {
  const key = `${body}/${spec.shape}/${spec.paint}/${spec.n}`;
  if (!shapeCache.has(key)) {
    const shape = BODIES[body].shapes[spec.shape]();
    shapeCache.set(key, { shape, geometry: buildGeometry(shape, spec.n, spec.paint) });
  }
  return shapeCache.get(key);
}

/** Loads a saved painting as a picture the material can use. */
export async function paintTexture(blob) {
  // Flipped and multiplied here, because three.js can't do that to an ImageBitmap later.
  const img = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export const blankCharacter = (movieId, id) => ({
  id, movieId, name: '', created: Date.now(), body: 'person',
  shape: { size: 1, tall: 1, wide: 1, head: 1 },
  colors: {}, items: [], shoes: null, gloves: null, weapons: { L: null, R: null }, suit: null, paint: {}, picture: null,
});

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();

export class Puppet {
  constructor() {
    this.object = new THREE.Group();       // stands on the ground at its origin
    this.parts = new Map();                // name -> { name, spec, joint, mesh, surface }
    this.stuck = new Map();                // item id (+ 'm' for the mirrored twin) -> view
    this.wears = new Map();                // shoes, gloves and weapons, by place
    this.time = Math.random() * 10;
    this.act = null;                       // { name, t }
    this.walking = 0;                      // how much of a walk, 0..1
    this.wantWalk = false;
    this.stride = 0;
    this.mouthOpen = 0;                    // set by a voice, 0..1
    this.script = null;                    // in a movie or a game: { walk, stride, act, mouth, stance }, and nothing by itself
    this.still = false;                    // holds still while being painted
    this.suit = null;                      // the suit that is on: { key, pieces, breath, regulator }
    this.wet = false;                      // under water, where a breathing helmet makes bubbles
    this.shared = false;                   // the painting is used by other copies too, so free() leaves it alone
    this.nextBlink = 2;
  }

  /** Makes the 3D character match its description. Cheap enough to call after every change. */
  show(data) {
    this.data = data;
    if (this.body !== data.body) this.makeBody(data.body);
    this.arrange();
    this.colorBody();
    this.dress();
    this.stick();
    this.pose();
  }

  makeBody(body) {
    for (const p of this.parts.values()) p.mesh.material.dispose();
    for (const m of this.trims || []) dispose(m);
    for (const v of this.stuck.values()) this.unstick(v);
    for (const w of this.wears.values()) dispose(w.object);
    dropSuit(this.suit); this.bubbles?.dispose(); this.suit = this.bubbles = null;
    this.parts.clear(); this.stuck.clear(); this.wears.clear();
    this.object.clear();
    this.body = body;
    this.def = BODIES[body];
    this.hips = new THREE.Group();
    this.object.add(this.hips);
    const layout = this.def.build(this.data.shape);
    for (const spec of layout.parts) {
      const { shape, geometry } = shapeOf(body, spec);
      const joint = new THREE.Group();
      const mesh = new THREE.Mesh(geometry, skinMaterial(this.def.material));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.part = spec.name;
      joint.add(mesh);
      (spec.parent === 'hips' ? this.hips : this.parts.get(spec.parent).joint).add(joint);
      this.parts.set(spec.name, { name: spec.name, spec, joint, mesh, surface: new Surface(shape), rest: new THREE.Euler() });
    }
    this.trims = (layout.trims || []).map((t) => {
      const metal = new THREE.MeshStandardMaterial({ color: '#3f4d59', metalness: 0.6, roughness: 0.4 });
      const geo = t.kind === 'bolt' ? new THREE.CylinderGeometry(t.size, t.size * 1.15, t.size, 24)
        : t.kind === 'neck' ? new THREE.CylinderGeometry(t.size, t.size * 1.1, 0.14, 24) : new THREE.SphereGeometry(t.size, 20, 14);
      const m = new THREE.Mesh(geo, metal);
      if (t.kind === 'bolt') m.rotation.z = -t.side * PI / 2;
      m.castShadow = true;
      this.parts.get(t.on).joint.add(m);
      return m;
    });
  }

  /** Sizes and places the parts. */
  arrange() {
    const { size } = this.data.shape;
    const layout = this.layout = this.def.build(this.data.shape);
    this.object.scale.setScalar(size);
    this.hips.position.set(0, layout.hip, 0);
    for (const spec of layout.parts) {
      const p = this.parts.get(spec.name);
      p.spec = spec;
      p.joint.position.set(...spec.joint);
      p.rest.set(...spec.rest);
      p.surface.scale.set(...spec.scale);
      p.surface.offset.set(...spec.at);
      p.mesh.scale.copy(p.surface.scale);
      p.mesh.position.copy(p.surface.offset);
    }
    (layout.trims || []).forEach((t, i) => this.trims[i].position.set(...t.pos));
    // Lift an arm that is holding something.
    this.holding = {};
    for (const side of ['L', 'R']) {
      const w = this.data.weapons[side];
      const arm = this.parts.get('arm' + side);
      this.holding[side] = !!w && !this.def.fourLegs;
      if (!this.holding[side] || !arm) continue;
      const lift = { up: -0.95, aim: -1.35, shield: -0.75, bow: -1.3, roll: -0.6 }[WEAPONS[w.style].hold];
      arm.rest.set(lift, 0, arm.rest.z * 0.75);
    }
    for (const p of this.parts.values()) p.joint.rotation.copy(p.rest);
    this.object.updateMatrixWorld(true);
  }

  colorOf(part) { return this.data.colors[part] || this.def.colors[kindOf(part)] || this.def.colors.torso; }
  colorBody() { for (const p of this.parts.values()) p.mesh.material.color.set(this.colorOf(p.name)); }

  setPaint(part, texture) {
    const p = this.parts.get(part);
    if (p) p.mesh.material.map = texture || blankPaint;
  }

  /** Loads all the saved painting. */
  async loadPaint() {
    await Promise.all(Object.entries(this.data.paint || {}).map(async ([part, blob]) => {
      if (this.parts.has(part)) this.setPaint(part, await paintTexture(blob));
    }));
  }

  // ---------- shoes, gloves and weapons ----------

  dress() {
    const want = new Map();
    for (const side of ['L', 'R']) {
      for (const [slot, part] of [['shoes', 'foot'], ['gloves', 'hand']]) {
        const wear = this.data[slot];
        if (wear && this.parts.has(part + side)) want.set(slot + side, { kind: slot, ...wear, on: part + side, side });
        // On four legs, shoes go on the front paws too, unless there are gloves.
        if (slot === 'shoes' && wear && this.def.fourLegs && !this.data.gloves) want.set('front' + side, { kind: 'shoes', ...wear, on: 'hand' + side, side });
      }
      const w = this.data.weapons[side];
      if (w) want.set('weapon' + side, { kind: 'weapon', ...w, on: 'hand' + side, side });
    }
    for (const [key, w] of this.wears) {
      const next = want.get(key);
      if (next && next.style === w.style && next.color === w.color && next.on === w.on) continue;
      w.object.removeFromParent();
      dispose(w.object);
      this.wears.delete(key);
    }
    for (const [key, w] of want) {
      if (!this.wears.has(key)) this.wears.set(key, { ...w, object: buildPart(w.kind, w.style, w.color, this.colorOf(w.on)) });
      const view = this.wears.get(key);
      view.object.userData.wear = { slot: w.kind === 'weapon' ? 'weapon' : w.kind, side: w.side };
      this.placeWear(view);
    }
    const covered = coveredBy(this);
    for (const p of this.parts.values()) { p.covered = covered.includes(p.name); p.mesh.visible = !p.covered; }
    for (const w of this.wears.values()) if (w.kind !== 'weapon') this.parts.get(w.on).mesh.visible = false;
  }

  placeWear(w) {
    const p = this.parts.get(w.on), o = w.object;
    const box = p.mesh.geometry.boundingBox || (p.mesh.geometry.computeBoundingBox(), p.mesh.geometry.boundingBox);
    const wide = (box.max.x - box.min.x) * p.spec.scale[0], long = (box.max.z - box.min.z) * p.spec.scale[2];
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1);
    if (w.kind === 'shoes') {
      const k = long / 0.39;
      o.scale.set(max(k * 0.9, wide / 0.25), k, k);
      o.position.set(0, box.min.y * p.spec.scale[1] + p.spec.at[1], -0.005);
      p.joint.add(o);
    } else if (w.kind === 'gloves') {
      if (this.def.fourLegs) {                 // paws: turn the glove so the fingers point forwards
        o.scale.setScalar(wide / 0.2);
        o.rotation.set(-PI / 2, 0, 0);
        o.position.set(0, 0.055, 0.03);
      } else o.scale.setScalar(wide / 0.21);
      p.joint.add(o);
    } else {
      const hold = WEAPONS[w.style].hold, m = w.side === 'L' ? 1 : -1;
      const mount = this.layout.mounts?.[w.side];
      o.scale.setScalar(this.layout.hold);
      if (hold === 'roll') {                   // stands on the ground, right beside the hand
        const hand = this.object.worldToLocal(p.joint.getWorldPosition(new THREE.Vector3()));
        const body = this.layout.parts.find((x) => x.name === 'torso').scale[0] * 0.3;
        o.position.set(m * (max(abs(hand.x), body) + 0.33 * this.layout.hold), 0, 0.12);
        this.object.add(o);
        return;
      }
      if (mount) {                             // animals carry weapons on their sides
        this.parts.get(mount.on).joint.add(o);
        o.position.set(...mount.pos);
        // Leaning out from the shoulders, so the head doesn't hide them.
        if (hold === 'up') { o.rotation.set(0.2, 0, -m * 0.55); o.position.y += 0.1; o.position.z -= 0.04; }
        if (hold === 'aim') { o.position.x += m * 0.03; o.position.y += 0.13; }
        if (hold === 'bow') o.rotation.set(0, 0, 0);
        if (hold === 'shield') { o.rotation.set(0, m * PI / 2, 0); o.position.x -= m * 0.06; }
        return;
      }
      p.joint.add(o);
      const aim = { up: [0.42, 0, -m * 0.12], aim: [0, 0, 0], bow: [0, 0, 0], shield: [0, m * 0.45, 0] }[hold];
      // Point it the right way however the arm is held.
      p.joint.getWorldQuaternion(_q).invert();
      this.object.getWorldQuaternion(_q2);
      o.quaternion.copy(_q).multiply(_q2).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...aim)));
      if (hold === 'shield') o.position.copy(new THREE.Vector3(m * 0.02, 0.02, 0.02)).applyQuaternion(_q.multiply(_q2));
    }
  }

  // ---------- eyes, noses, mouths and decorations ----------

  /** Where a new thing goes to start with: { part, at }. */
  spotFor(kind, style) {
    const f = this.def.face;
    if (kind === 'eye') return { part: f.part, at: [f.eyes[0], f.eyes[1], 1], pair: true };
    if (kind === 'nose') return f.muzzle ? { part: f.muzzle, at: [0, 0.55, 1] } : { part: f.part, at: [f.nose[0], f.nose[1], 1] };
    if (kind === 'mouth') return f.muzzle ? { part: f.muzzle, at: [0, -0.3, 1] } : { part: f.part, at: [f.mouth[0], f.mouth[1], 1] };
    const on = DECOS[style].on;
    const low = this.def.headless;
    if (on === 'hat') return { part: this.def.hat.part, at: [0, 1, 0] };
    if (on === 'eyes') return { part: f.part, at: [0, f.eyes[1], 1] };
    if (on === 'lip') return f.muzzle ? { part: f.muzzle, at: [0, 0.1, 1] } : { part: f.part, at: [0, (f.nose[1] + f.mouth[1]) / 2 - 0.02, 1] };
    if (on === 'chin') return f.muzzle ? { part: f.part, at: [0, -0.9, 1] } : { part: f.part, at: [0, f.mouth[1] - (low ? 0.13 : 0.28), 1] };
    if (on === 'neck') return { part: 'torso', at: this.def.fourLegs ? [0, 0.1, 1] : [0, low ? -0.35 : 0.72, 1] };
    if (on === 'chest') return { part: 'torso', at: this.def.fourLegs ? [1, 0.3, 0.6] : [0.42, low ? -0.4 : 0.38, 1] };
    if (on === 'low') return { part: 'torso', at: this.def.fourLegs ? [0, 0.3, -1] : [0, -0.6, -1] };
    return { part: this.def.back.part, at: on === 'spine' && this.def.fourLegs ? [0, 1, -0.1] : this.def.back.at };
  }

  /** How big one unit of an item is on a part, before the item's own size. */
  scaleOn(part, kind, style) {
    const p = this.parts.get(part), f = this.def.face, [x, y, z] = p.spec.scale;
    const stretch = Math.cbrt(x * y * z);
    const deco = kind === 'deco' && DECOS[style].on;
    if (deco === 'hat' && part === this.def.hat.part) return this.def.hat.scale * stretch;
    if (['back', 'low', 'spine'].includes(deco) && part === this.def.back.part) return this.def.back.scale * stretch;
    if (part === f.part || part === f.muzzle) return f.scale * stretch;
    return (this.def.headless ? 1.2 : 1) * stretch;
  }

  stick() {
    const want = new Map();
    this.helmet = helmetOf(this);
    for (const item of this.data.items) {
      if (!this.parts.has(item.part)) Object.assign(item, this.spotFor(item.kind, item.style), { pair: item.pair });
      want.set(item.id, { item, at: item.at, part: item.part, flip: false });
      if (item.pair) want.set(item.id + 'm', { item, at: mirrored(item.at), part: otherSide(item.part), flip: true });
    }
    for (const [key, v] of this.stuck) {
      const w = want.get(key);
      const skin = w && this.colorOf(w.part);
      if (w && v.style === w.item.style && v.color === w.item.color && v.skin === skin) continue;
      this.unstick(v);
      this.stuck.delete(key);
    }
    for (const [key, w] of want) {
      let v = this.stuck.get(key);
      if (!v) {
        const { kind, style, color } = w.item, skin = this.colorOf(w.part);
        v = { kind, style, color, skin };
        if (kind === 'mouth') { v.mouth = buildMouth(style, color); v.object = v.mouth.object; } else v.object = buildPart(kind, style, color, skin);
        if (kind === 'nose' || (v.mouth && MOUTHS[style].solid)) v.deep = new THREE.Box3().setFromObject(v.object).max.z;
        v.object.userData.item = w.item.id;
        v.object.userData.twin = w.flip;
        this.stuck.set(key, v);
      }
      this.placeItem(v, w);
    }
    const key = suitKey(this);
    if (key === (this.suit?.key || '')) return;
    dropSuit(this.suit);
    this.suit = key ? { key, ...buildSuit(this) } : null;
  }

  placeItem(v, { item, at, part, flip }) {
    const p = this.parts.get(part), o = v.object;
    const c = new THREE.Vector3(...at);
    let k = this.scaleOn(part, item.kind, item.style) * item.size;
    // Hats go on top of a helmet. Everything else on the head goes inside it, and things on the body go on top of the suit.
    const deco = item.kind === 'deco' ? DECOS[item.style] : null, helmet = this.helmet?.part === part || (this.helmet && part === this.def.face.muzzle) ? this.helmet : null;
    const onTop = helmet && deco?.on === 'hat' && part === this.def.hat.part && !(deco.hair && helmet.spec);
    const out = onTop ? helmet.lift : suitLift(this, part, at), surface = onTop ? helmet.surface : p.surface;
    if (onTop) k *= helmet.grow;
    const wrapped = (turned) => { const wrap = p.surface.wrapper(c, turned); return out ? (x, y, lift, to) => wrap(x, y, (lift || 0) + out, to) : wrap; };
    v.part = part;
    v.radius = k * (item.kind === 'mouth' ? 0.19 : item.kind === 'deco' ? 0.26 : 0.13);
    p.joint.add(o);
    const turn = (item.turn || 0) * (flip ? -1 : 1);
    if (v.mouth && !MOUTHS[item.style].solid) {
      v.center = p.surface.point(c);
      v.mouth.place(wrapped(turn), k);
      return;
    }
    const f = surface.frame(c);
    if (out) f.p.addScaledVector(f.z, out);
    v.center = f.p;
    if (o.userData.bend) {                         // beards bend to fit the face
      o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1);
      const high = this.object.worldToLocal(p.joint.localToWorld(f.p.clone())).y;
      o.userData.bend(wrapped(turn), k, turn, helmet ? 0.1 * k : max(0.05, high - 0.16));      // a beard is tucked into a helmet
      return;
    }
    const stand = item.kind === 'deco' ? DECOS[item.style].stand : 'face';
    if (stand === 'back' && this.def.fourLegs) {   // on four legs, "up" for a cape or a jetpack is towards the head
      const up = new THREE.Vector3(0, 0.5, 0.87).addScaledVector(f.z, -f.z.dot(new THREE.Vector3(0, 0.5, 0.87)));
      if (up.length() > 0.1) { f.y.copy(up.normalize()); f.x.crossVectors(f.y, f.z); }
    }
    // 'top' things stand up from the surface; the rest lie against it.
    if (stand === 'top') _m.makeBasis(f.x, f.z, new THREE.Vector3().crossVectors(f.x, f.z));
    else _m.makeBasis(f.x, f.y, f.z);
    o.quaternion.setFromRotationMatrix(_m);
    if (turn) o.quaternion.multiply(_q.setFromAxisAngle(stand === 'top' ? UP : new THREE.Vector3(0, 0, 1), turn));
    o.position.copy(f.p);
    const lift = this.def.hat.lift;            // square heads wear hats a little higher
    if (lift && !onTop && deco?.on === 'hat' && part === this.def.hat.part) o.position.addScaledVector(f.z, lift * k * max(0, f.z.y));
    o.scale.set(flip ? -k : k, k, k);
    if (item.style === 'mask') {                   // bend it as much as the face bends
      const drop = f.p.clone().sub(p.surface.wrapper(c, turn)(0.3 * k, 0, 0)).dot(f.z) / k;
      const bend = max(0.06, min(1.2, drop / 0.12));
      o.scale.z = k * bend;
      o.position.addScaledVector(f.z, 0.035 * k * max(0, 1 - bend));
    }
    if (helmet && !onTop) {                        // squash what would poke through the glass
      const room = helmet.spec ? this.roomInFront(part, f.p) : helmet.lift + helmet.bulge * 0.8;
      if (item.kind === 'nose' && v.deep * k > room) o.scale.z = max(0.2 * k, room / v.deep);
      if (deco?.hair && deco.long) o.scale.y = k * 0.62;
    }
    v.baseY = k;
    v.mouth?.setOpen(0);
  }

  /** How much space there is between a spot on the face and the glass of the helmet. */
  roomInFront(part, spot) {
    const glass = this.helmet.surface.point(new THREE.Vector3(0, 0, 1)).z, z = spot.z + (part === 'head' ? 0 : this.parts.get(part).joint.position.z);
    return max(0.03, glass - z - 0.02);
  }

  unstick(v) { v.object.removeFromParent(); dispose(v.object); }

  // ---------- moving ----------

  play(name) { this.act = { name, t: 0, dur: { wave: 2.2, jump: 1.5, talk: 2.6, cheer: 2.25 }[name] }; }

  /** Lets go of a script, and stands by itself again. */
  relax() { if (this.script) { this.script = this.act = null; this.walking = this.mouthOpen = 0; } }

  update(dt) {
    this.time += dt;
    this.breathe();
    if (this.script) {
      const s = this.script;
      this.walking = s.walk; this.stride = s.stride; this.act = s.act; this.mouthOpen = s.mouth;
      this.pose();
      return;
    }
    if (this.act) {
      this.act.t += dt;
      if (this.act.t > this.act.dur) this.act = null;
    }
    const target = this.wantWalk ? 1 : 0;
    this.walking += (target - this.walking) * min(1, dt * 7);
    this.stride += dt * 7.5 * this.walking;
    this.pose();
  }

  /** Bubbles, when somebody with a breathing helmet is under water. */
  breathe() {
    const on = this.wet && this.suit?.breath;
    if (this.bubbles) this.bubbles.visible = !!on;
    if (!on) return;
    if (!this.bubbles) this.object.add(this.bubbles = makeBubbles());
    moveBubbles(this.bubbles, this.suit.breath, this.time);
  }

  turn(name, x = 0, y = 0, z = 0) {
    const p = this.parts.get(name);
    if (p) p.joint.rotation.set(p.rest.x + x, p.rest.y + y, p.rest.z + z);
  }

  pose() {
    const calm = this.still ? 0 : 1, t = this.time, w = this.walking * calm, s = this.stride;
    const four = this.def.fourLegs, blob = this.body === 'blob';
    const act = calm && this.act ? this.act : { name: '', t: 0, dur: 1 };
    const breathe = calm * sin(t * 2.1);
    let lift = 0, sway = 0, squash = 1 + 0.008 * breathe, headX = 0.02 * breathe, headY = calm * 0.06 * sin(t * 0.7), lean = 0;
    const arm = { L: [0, 0, 0.025 * breathe], R: [0, 0, 0.025 * breathe] };
    const leg = { L: 0, R: 0 };
    let talk = this.mouthOpen;

    if (w > 0.01) {
      leg.L = sin(s) * 0.62 * w; leg.R = -leg.L;
      if (four) { arm.L[0] = -leg.L; arm.R[0] = -leg.R; } else {
        const swing = blob ? 0.35 : 0.55;
        arm.L[0] = -sin(s) * swing * w * (this.holding.L ? 0.2 : 1);
        arm.R[0] = sin(s) * swing * w * (this.holding.R ? 0.2 : 1);
      }
      lift += abs(cos(s)) * 0.035 * w;
      if (blob) squash *= 1 + sin(s * 2) * 0.05 * w;
      lean = 0.05 * w;
    }
    if (act.name === 'wave') {
      const k = min(1, act.t * 5, (act.dur - act.t) * 5);
      const side = this.holding.R && !this.holding.L ? 'L' : 'R';
      if (four) { arm[side] = [-1.5 * k + sin(act.t * 11) * 0.3 * k, 0, 0]; headX -= 0.15 * k; } else arm[side] = [0, 0, (2.35 + sin(act.t * 11) * 0.32) * k];
      headY += 0.12 * k;
    }
    if (act.name === 'jump' || act.name === 'cheer') {
      const each = act.dur / max(1, Math.round(act.dur / 0.75)), u = (act.t % each) / each;
      const air = max(0, sin((u - 0.18) / 0.72 * PI));
      lift += (u > 0.18 && u < 0.9 ? air : 0) * 0.42;
      squash *= u < 0.18 ? 1 - 0.14 * sin(u / 0.18 * PI) : u > 0.9 ? 1 - 0.1 * sin((u - 0.9) / 0.1 * PI) : 1 + 0.05 * air;
      const up = (u > 0.18 && u < 0.9 ? air : 0) * (four ? 0.5 : 1.9);
      arm.L = four ? [-up, 0, 0] : [0, 0, this.holding.L ? up * 0.25 : up];
      arm.R = four ? [-up, 0, 0] : [0, 0, this.holding.R ? up * 0.25 : up];
      leg.L = -0.3 * air; leg.R = 0.3 * air;
      talk = max(talk, air * 0.8);
    }
    if (act.name === 'talk' || act.name === 'chat') {      // chat: a real voice moves the mouth
      const a = act.t;
      if (act.name === 'talk') talk = max(0, sin(a * 13) * 0.5 + sin(a * 7.3 + 1) * 0.5) * min(1, (act.dur - a) * 4);
      headX += sin(a * 6) * 0.05; headY += sin(a * 2.3) * 0.12;
      if (!four) { arm.L[0] += this.holding.L ? 0 : -0.35 - 0.25 * sin(a * 5); arm.R[0] += this.holding.R ? 0 : -0.35 - 0.25 * sin(a * 5 + 1.6); }
    }

    if (act.name === 'dance') {
      const k = min(1, act.t * 4, (act.dur - act.t) * 4), a = act.t * 7.6;
      lift += abs(sin(a)) * 0.09 * k; squash *= 1 - 0.05 * k * abs(cos(a)); sway = sin(a) * 0.13 * k;
      headY += sin(a) * 0.3 * k; headX += abs(sin(a)) * 0.12 * k;
      if (four) { arm.L[0] -= max(0, sin(a)) * 0.8 * k; arm.R[0] -= max(0, -sin(a)) * 0.8 * k; } else {
        arm.L[2] += (this.holding.L ? 0.25 : 1) * (1.2 + sin(a) * 1.05) * k; arm.R[2] += (this.holding.R ? 0.25 : 1) * (1.2 - sin(a) * 1.05) * k;
      }
      leg.L -= max(0, sin(a)) * 0.35 * k; leg.R -= max(0, -sin(a)) * 0.35 * k;
    }
    if (act.name === 'grab') {                 // reaches out and up
      const k = sin(min(1, act.t / act.dur) * PI);
      arm.R[0] -= (four ? 0.8 : 1.9) * k; arm.L[0] -= (four ? 0 : 0.5) * k; lean += 0.12 * k;
    }
    if (act.name === 'fight') {
      const u = (act.t % 1.3) / 1.3, side = this.data.weapons.R ? 'R' : 'L', hold = this.data.weapons[side] && WEAPONS[this.data.weapons[side].style].hold;
      const back = min(1, u / 0.24), hit = max(0, min(1, (u - 0.24) / 0.1)), home = max(0, min(1, (u - 0.5) / 0.4));
      if (hold === 'up') {                     // up and over the shoulder, then down hard
        const swing = -1.05 * back + 2.0 * hit - 0.95 * home;
        if (four) headY += swing * 0.35; else arm[side][0] += swing;
        lean += 0.18 * hit * (1 - home) - 0.08 * back * (1 - hit); leg[side] += 0.3 * hit * (1 - home);
      } else if (hold === 'shield') { arm[side][0] -= 0.55 * hit * (1 - home); lean += 0.2 * hit * (1 - home); } else {
        const kick = hit * (1 - home);         // shooting pushes back
        if (hold !== 'roll') arm[side][0] -= 0.22 * kick;
        lean -= 0.12 * kick; talk = max(talk, 0.3 * kick);
      }
    }

    if (act.name === 'punch') {                // one hand forwards, quickly (or both, for a big push)
      const k = sin(min(1, act.t / act.dur) * PI), side = act.side || 'R';
      arm[side][0] -= (four ? 0.9 : 1.75) * k; if (act.both) arm[side === 'R' ? 'L' : 'R'][0] -= (four ? 0.9 : 1.75) * k;
      lean += 0.16 * k; talk = max(talk, 0.4 * k);
    }
    const stance = this.script?.stance;
    if (stance === 'sit') {                    // on a pet, or in a car
      leg.L = leg.R = -1.4; lift = 0;
      if (!four) for (const side of ['L', 'R']) if (!this.holding[side]) arm[side][0] -= 0.85;
    }
    if (stance === 'soar') {                   // flying: leaning forwards, legs trailing behind
      const wave = sin(t * 3) * 0.08, k = this.script.soar ?? 1;
      lean += (four ? 0.15 : 0.85) * k; headX -= (four ? 0 : 0.6) * k; leg.L = 0.25 * k + wave; leg.R = 0.25 * k - wave; lift = wave * 0.4;
      if (!four) { arm.L[2] += 0.55 * k + 0.5 * (1 - k); arm.R[2] += 0.55 * k + 0.5 * (1 - k); arm.L[0] += this.holding.L ? 0 : 0.5 * k; arm.R[0] += this.holding.R ? 0 : 0.5 * k; }
    }
    if (stance === 'hop') { leg.L -= 0.5; leg.R += 0.35; if (!four) { arm.L[2] += this.holding.L ? 0.2 : 0.9; arm.R[2] += this.holding.R ? 0.2 : 0.9; } }

    this.hips.position.y = this.layout.hip + lift;
    this.hips.rotation.x = lean; this.hips.rotation.z = sway;
    const torso = this.parts.get('torso').joint;
    torso.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    this.turn('torso', 0, w * sin(s) * 0.06, blob ? w * sin(s) * 0.07 : 0);
    this.turn('head', headX, headY, 0);
    // Turning about z goes outwards on both sides, so the right arm is mirrored.
    this.turn('armL', arm.L[0], arm.L[1], arm.L[2]);
    this.turn('armR', arm.R[0], -arm.R[1], -arm.R[2]);
    this.turn('legL', leg.L); this.turn('legR', leg.R);
    if (blob) for (const side of ['L', 'R']) {
      const foot = this.parts.get('foot' + side);
      const f = side === 'L' ? sin(s) : -sin(s);
      foot.joint.position.set(foot.spec.joint[0], foot.spec.joint[1] + max(0, f) * 0.07 * w, foot.spec.joint[2] + cos(s) * (side === 'L' ? 0.07 : -0.07) * w);
    }
    this.turn('tail', 0, 0, calm * sin(t * (5 + 5 * w)) * 0.35);
    this.turn('earL', calm * 0.04 * sin(t * 1.7), 0, 0); this.turn('earR', calm * 0.04 * sin(t * 1.7), 0, 0);

    for (const v of this.wears.values()) if (v.style === 'bigcannon') for (const o of v.object.children) if (o.name === 'wheel') o.rotation.x = s * 0.55;

    const piece = this.suit?.regulator;            // the scuba mouthpiece wobbles while talking
    if (piece) { piece.position.z = 0.012 * talk; piece.rotation.x = 0.16 * talk; }

    // Blinking, talking and flapping.
    let shut = 1;
    if (calm) {
      if (t > this.nextBlink + 0.16) this.nextBlink = t + 1.8 + Math.random() * 3.5;
      if (t > this.nextBlink) shut = max(0.08, abs((t - this.nextBlink) / 0.08 - 1));
    }
    for (const v of this.stuck.values()) {
      if (v.kind === 'eye') { if (v.object.userData.blink) v.object.userData.blink((shut - 0.08) / 0.92); else v.object.scale.y = v.baseY * shut; }
      if (v.mouth) v.mouth.setOpen(talk);
      if (v.style === 'wings' || v.style === 'batwings') {
        const flap = calm * sin(t * (3 + 12 * (lift > 0.06 ? 1 : 0))) * (0.14 + (lift > 0.06 ? 0.35 : 0));
        for (const w2 of v.object.children) w2.rotation.y = (w2.name === 'wingL' ? -1 : 1) * (0.35 + flap);
      }
    }
  }

  /** How tall and wide the character is, with hats and weapons. */
  bounds() {
    this.object.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(this.object);
  }

  free() {
    for (const p of this.parts.values()) { if (p.mesh.material.map !== blankPaint && !this.shared) p.mesh.material.map.dispose(); p.mesh.material.dispose(); }
    for (const m of this.trims) dispose(m);
    for (const v of this.stuck.values()) dispose(v.object);
    for (const w of this.wears.values()) dispose(w.object);
    dropSuit(this.suit); this.bubbles?.dispose(); this.suit = this.bubbles = null;
    this.object.removeFromParent();
  }
}
