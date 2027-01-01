// Suits for places without air: a space suit, an old diving suit and scuba gear,
// each with its own breathing helmet or mask.
//
// A character's suit is saved as { style, color, wear, before }:
//   wear:   'all', 'helmet' (nothing but the helmet) or 'suit' (everything but the helmet)
//   before: the shoes and gloves from before the suit, to give back when it comes off
//
// A suit has to fit every body at every size, so its cloth is a layer over the
// body's own shapes (see shell). People, robots and animals get a helmet around
// the head. Monsters and blobs have their face on their tummy, so they get a hood
// with a window in front of the face.

import * as THREE from 'three';
import { Surface, ball, roundBox, toCube } from './shapes.js?v=13';
import { DECOS, materialKit, g, mesh, ballG, rod, ring, boxG } from './parts.js?v=13';
import { MOUTHS } from './mouths.js?v=13';

const { PI, sin, cos, abs, max, min, sqrt } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const deg = PI / 180, UP = V(0, 1, 0);

// puff: how thick the cloth is. window: how wide the window is (degrees from its middle), for a
// helmet and for a hood. shoes, gloves: what goes on together with the suit.
export const SUITS = {
  space: { label: 'Space suit', color: '#f2f4f7', puff: 0.034, window: [56, 45], shoes: 'moonboots', gloves: 'space', mask: 'helmet' },
  diver: { label: 'Diving suit', color: '#c9a262', puff: 0.026, window: [44, 43], shoes: 'divingboots', gloves: 'diver', mask: 'helmet' },
  scuba: { label: 'Scuba', color: '#12a5bf', puff: 0.012, window: null, shoes: 'fins', gloves: null, mask: 'mask' },
};

const HOOD_END = 63 * deg, HOOD_ALONE = 104 * deg;      // where a hood stops: with a suit under it, and by itself
const HOOD_LIFT = 0.05, HOOD_BULGE = 0.16;

// The helmet for each body with a head, measured in heads. at: its middle, from the middle of the head.
// neck: which way the neck is. collar: how wide the ring around it is.
const HELMETS = {
  person: { shape: ball(0.5), at: [0, -0.01, 0.01], neck: V(0, -1, 0), collar: 0.3, front: V(0, -0.1, 1) },
  robot: { shape: roundBox(0.475, 0.395, 0.41, 0.2), at: [0, 0, 0.01], neck: V(0, -1, 0), collar: 0.27, front: V(0, -0.08, 1), low: 0.385 },
  animal: { shape: ball(0.54, 0.53, 0.54), at: [0, 0.05, 0.07], neck: V(0, -0.62, -0.78), collar: 0.3, front: V(0, -0.02, 1) },
};
// Where a belt goes: around which direction, and how far along it.
const BELTS = { person: [UP, 114], robot: [UP, 122], animal: [V(0, 0, 1), 96], monster: [UP, 134], blob: [UP, 126] };

/** Puts a suit on (or takes it off, with null). Boots and gloves come and go with it. */
export function wearSuit(d, next) {
  const old = d.suit;
  if (old && next && old.style === next.style && (old.wear === 'helmet') === (next.wear === 'helmet')) { Object.assign(old, next); return; }
  for (const slot of ['shoes', 'gloves']) if (old?.before && slot in old.before && d[slot]?.style === SUITS[old.style][slot]) d[slot] = old.before[slot];
  d.suit = next ? { style: next.style, color: next.color || null, wear: next.wear || 'all', before: {} } : null;
  if (!next || next.wear === 'helmet') return;
  for (const slot of ['shoes', 'gloves']) {
    const style = SUITS[next.style][slot];
    if (style) { d.suit.before[slot] = d[slot] || null; d[slot] = { style, color: null }; }
  }
}

// ---------- layers over a shape ----------

const made = new Map();
/** Cloth and glass are the same for every character with the same body, so they are made once. */
function once(key, make) {
  if (!made.has(key)) { const geo = make(); geo.userData.shared = true; made.set(key, geo); }
  return made.get(key);
}

/** Three directions at right angles; the last one is the axis. */
function axes(axis) {
  const z = axis.clone().normalize(), x = abs(z.y) > 0.98 ? V(0, 0, 1) : UP.clone().addScaledVector(z, -z.y).normalize();
  return [x, V().crossVectors(z, x), z];
}
/** The direction `a` away from the axis, turned `b` around it. */
const aim = ([x, y, z], a, b) => V().addScaledVector(z, cos(a)).addScaledVector(x, sin(a) * cos(b)).addScaledVector(y, sin(a) * sin(b));
/** The point of a surface in a direction from its middle, `lift` above it. level: keeps a belt around a box straight. */
function above(surface, d, lift, level = false) {
  const c = toCube(level ? V(d.x, 0, d.z) : d.clone());
  if (level) c.y = d.y / Math.hypot(d.x, d.z);
  const n = surface.normal(c);
  return { p: surface.point(c).addScaledVector(n, lift), n };
}

/** A layer `lift` above a shape, from `from` to `to` away from an axis. arc: only part of the way around. */
function shell(key, shape, axis, from, to, lift, { rows = 20, cols = 40, arc = null, level = false } = {}) {
  return once(key, () => {
    const surface = new Surface(shape), ax = axes(axis), pos = [], index = [], wide = arc ? cols + 1 : cols;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < wide; j++) {
      const u = i / rows, b = arc ? arc[0] + (arc[1] - arc[0]) * j / cols : j / cols * PI * 2;
      pos.push(...above(surface, aim(ax, from + (to - from) * u, b), typeof lift === 'function' ? lift(u, b) : lift, level).p.toArray());
      if (i === rows || (arc && j === cols)) continue;
      const p = i * wide + j, n = i * wide + (j + 1) % wide;
      index.push(p, p + wide, n, p + wide, n + wide, n);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
  });
}

/** A round edge along the end of a shell. */
const rim = (key, shape, axis, a, lift, r) => once(key, () => {
  const surface = new Surface(shape), ax = axes(axis);
  const points = Array.from({ length: 48 }, (_, i) => above(surface, aim(ax, a, i / 48 * PI * 2), lift).p);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 72, r, 9, true);
});

/** Evenly spaced places along the end of a shell. */
const spots = (shape, axis, a, lift, n, turn = 0, level = false) => { const surface = new Surface(shape), ax = axes(axis); return Array.from({ length: n }, (_, i) => above(surface, aim(ax, a, turn + i / n * PI * 2), lift, level)); };

/** A bent pipe through some points. */
const pipe = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, r, 10);
/** Something that can be seen, but not tapped, so that what is behind it can be. */
const untouched = (m) => { m.raycast = () => {}; m.castShadow = false; return m; };
const point = (m, n) => { m.quaternion.setFromUnitVectors(V(0, 0, 1), n); return m; };

// ---------- who wears what where ----------

const headless = (puppet) => puppet.def.headless;
const hooded = (d) => d.style !== 'scuba';
/** Which way the face of a body without a head is. */
const faceWay = (puppet) => { const f = puppet.def.face; return V(0, (f.eyes[1] + f.mouth[1]) / 2, 1).normalize(); };
const hoodEnd = (d) => (d.wear === 'helmet' ? HOOD_ALONE : HOOD_END);

/** The helmet around the face, or null: { part, surface, lift, grow, spec }. */
export function helmetOf(puppet) {
  const d = puppet.data.suit;
  if (!d || d.wear === 'suit' || !hooded(d)) return null;
  if (headless(puppet)) return { part: 'torso', surface: puppet.parts.get('torso').surface, lift: HOOD_LIFT, bulge: HOOD_BULGE, grow: 1.1 };
  const spec = HELMETS[puppet.body], head = puppet.parts.get('head'), s = head.surface.scale;
  // Big hair needs a big helmet.
  let grow = 1;
  for (const i of puppet.data.items) if (i.kind === 'deco' && i.part === 'head' && DECOS[i.style].hair) grow = max(grow, min(1.4, (DECOS[i.style].hair * i.size * puppet.def.hat.scale + 0.02) / 0.5));
  const surface = new Surface(spec.shape);
  surface.scale.copy(s).multiplyScalar(grow);
  surface.offset.copy(head.surface.offset).add(V(...spec.at).multiply(s));
  return { part: 'head', surface, lift: 0, bulge: 0, grow: grow * 1.3, spec };
}

/** How far things on a part of the body move out to lie on top of the suit. */
export function suitLift(puppet, part, at) {
  const d = puppet.data.suit;
  if (!d) return 0;
  const p = puppet.parts.get(part), thick = SUITS[d.style].puff * (p.surface.scale.x + p.surface.scale.z) / 2;
  if (p.covered) return thick;
  if (part !== 'torso' || !headless(puppet)) return 0;
  const a = V(...at).angleTo(faceWay(puppet));
  if (hooded(d) && d.wear !== 'suit' && a > SUITS[d.style].window[1] * deg && a < hoodEnd(d)) return HOOD_LIFT;
  return d.wear !== 'helmet' && a > HOOD_END ? thick : 0;
}

/** The parts of the body that can't be seen under the suit. */
export function coveredBy(puppet) {
  const d = puppet.data.suit;
  if (!d || d.wear === 'helmet') return [];
  return ['armL', 'armR', 'legL', 'legR', 'tail', ...(headless(puppet) ? [] : ['torso'])];
}

/** Everything the look of the suit depends on: when this stays the same, it doesn't have to be made again. */
export function suitKey(puppet) {
  const { suit, body, shape, items } = puppet.data;
  if (!suit) return '';
  const face = items.filter((i) => i.kind === 'eye' || i.kind === 'mouth' || (i.kind === 'deco' && (DECOS[i.style].hair || i.style === 'jetpack')));
  return JSON.stringify([suit.style, suit.color, suit.wear, body, shape, face.map((i) => [i.style, i.at, i.part, i.size])]);
}

// ---------- making a suit ----------

/** Makes the suit and puts it on. Returns { pieces, breath, regulator }. */
export function buildSuit(puppet) {
  const d = puppet.data.suit, def = SUITS[d.style], k = materialKit(d.color || def.color, '#f2b98f');
  const body = puppet.body, low = headless(puppet), pieces = [];
  const torso = puppet.parts.get('torso'), head = puppet.parts.get('head');
  const name = `${d.style}/${body}`;
  const suit = d.wear !== 'helmet', mask = d.wear !== 'suit';
  const front = low ? faceWay(puppet) : null;
  k.main.roughness = { space: 0.6, diver: 0.85, scuba: 0.42 }[d.style];

  const keep = (joint, o) => { joint.add(o); o.userData.wear = { slot: 'suit' }; pieces.push(o); return o; };
  /** Puts layers on a part, stretched the way the part is. */
  const layer = (part, ...kids) => { const o = g(...kids); o.position.copy(part.surface.offset); o.scale.copy(part.surface.scale); return keep(part.joint, o); };
  /** Sticks something on a part, like a decoration. */
  const stick = (part, at, size, o, { lift = 0, back = false } = {}) => {
    const f = part.surface.frame(V(...at));
    if (back && puppet.def.fourLegs) { const up = V(0, 0.5, 0.87); f.y.copy(up.addScaledVector(f.z, -f.z.dot(up)).normalize()); f.x.crossVectors(f.y, f.z); }
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.x, f.y, f.z));
    o.position.copy(f.p).addScaledVector(f.z, lift);
    o.scale.setScalar(size);
    keep(part.joint, o);
    o.updateMatrix();
    return o;
  };
  /** A point measured from the head's joint, as measured from the torso's joint. */
  const fromTorso = (part, v) => (part === head && head ? v.clone().add(head.joint.position) : v.clone());

  const dark = k.mat('#20242c', { roughness: 0.55 }), rubber = k.mat('#1a1c22', { roughness: 0.6 });
  const copper = k.mat(d.style === 'diver' && !suit && d.color ? d.color : '#c8713a', { metalness: 0.5, roughness: 0.3, side: THREE.DoubleSide });
  const brass = k.mat('#e3b04b', { metalness: 0.5, roughness: 0.28 });
  const glass = k.mat(d.style === 'space' ? '#a9d8ff' : '#bdeee6', { transparent: true, opacity: 0.17, roughness: 0.03, depthWrite: false });
  const shine = k.mat('#ffffff', { transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false, emissive: '#ffffff', emissiveIntensity: 0.3 });
  const accent = k.mat('#ff6a2b', { roughness: 0.5 });
  const showThrough = (m, order = 2) => { m.renderOrder = order; return untouched(m); };

  // ---------- the cloth ----------

  if (suit) {
    const folds = { space: [0.02, 0.016, 6], diver: [0.016, 0.009, 5], scuba: [0.012, 0, 1] }[d.style];
    const cloth = (u) => folds[0] + folds[1] * abs(sin(u * PI * folds[2]));
    for (const side of ['L', 'R']) for (const kind of ['arm', 'leg']) {
      const p = puppet.parts.get(kind + side);
      if (!p) continue;
      const shape = p.surface.shape, key = `${name}/${kind}`;
      const kids = [mesh(shell(key, shape, UP, 0, PI, cloth, { rows: folds[1] ? 42 : 16, cols: 22 }), k.main)];
      if (d.style === 'space' && kind === 'arm') kids.push(mesh(shell(key + 'band', shape, UP, 0.42 * PI, 0.5 * PI, (u) => 0.03 + 0.016 * sin(u * PI), { rows: 6, cols: 22 }), accent));
      if (d.style === 'scuba') kids.push(mesh(shell(key + 'dark', shape, UP, kind === 'arm' ? 0 : 0.52 * PI, kind === 'arm' ? 0.46 * PI : PI, 0.017, { rows: 14, cols: 22 }), dark));
      layer(p, ...kids);
    }
    const tail = puppet.parts.get('tail');
    if (tail) layer(tail, mesh(shell(name + '/tail', tail.surface.shape, UP, 0, PI, cloth, { rows: 24, cols: 18 }), k.main));

    const shape = torso.surface.shape, kids = [];
    if (low) {
      kids.push(mesh(shell(name + '/torso', shape, front, HOOD_END, PI, def.puff, { rows: 26, cols: 56 }), k.main));
      if (!mask || d.style === 'scuba') kids.push(mesh(rim(name + '/neck', shape, front, HOOD_END, def.puff, 0.026), d.style === 'diver' ? brass : d.style === 'space' ? k.steel : dark));
    } else {
      kids.push(mesh(shell(name + '/torso', shape, UP, 0, PI, def.puff, { rows: 26, cols: 48 }), k.main));
      // The scuba suit is dark on top, like the real ones.
      if (d.style === 'scuba') kids.push(mesh(shell(name + '/yoke', shape, puppet.def.fourLegs ? V(0, 0.3, 1) : UP, 0, 56 * deg, def.puff + 0.006, { rows: 14, cols: 48 }), dark));
    }
    // Belts, and straps over the shoulders.
    const [around, far] = BELTS[body], belt = (key, axis, a, wide, high, mat, arc) => kids.push(mesh(shell(`${name}/${key}`, shape, axis, (a - wide) * deg, (a + wide) * deg, (u) => def.puff + high * min(1, sin(u * PI) * 2.6), { rows: 8, cols: 56, arc, level: body === 'robot' && !arc }), mat));
    if (d.style !== 'space') belt('belt', around, far, 5, 0.022, d.style === 'diver' ? k.leather : rubber);
    if (d.style === 'space' && !puppet.def.fourLegs) belt('belt', around, far, 3.4, 0.016, k.steel);
    if (d.style === 'scuba' && puppet.def.fourLegs) belt('belt2', around, 66, 4, 0.02, rubber);
    if (d.style === 'scuba' && !low && !puppet.def.fourLegs) for (const s of [-1, 1]) belt('strap' + s, V(s, 0, 0), body === 'robot' ? 56 : 58, 5, 0.02, rubber, [-1.95, 1.95]);
    layer(torso, ...kids);
    if (d.style === 'diver') {                       // lead weights, so the diver sinks
      const size = puppet.scaleOn('torso', 'deco', 'medal');
      for (const s of spots(shape, around, far * deg, 0, 8, puppet.def.fourLegs ? 0 : PI / 8, body === 'robot')) {
        const o = g(mesh(boxG(0.085, 0.075, 0.045, 0.012), k.steel, [0, 0, 0.03]));
        stick(torso, toCube(s.p.clone().sub(middleOf(shape))).toArray(), size, o, { lift: def.puff });
      }
      const [ax] = axes(around), at = puppet.def.fourLegs ? V().addScaledVector(ax, -1) : aim(axes(around), far * deg, 0);
      if (!puppet.def.fourLegs) stick(torso, toCube(at).toArray(), size, g(mesh(boxG(0.1, 0.085, 0.03, 0.01), brass, [0, 0, 0.035]), mesh(boxG(0.055, 0.045, 0.03, 0.008), k.leather, [0, 0, 0.042])), { lift: def.puff });
    }
  }

  // ---------- what the air comes from, on the back ----------

  const back = puppet.def.back, size = back.scale * Math.cbrt(torso.spec.scale[0] * torso.spec.scale[1] * torso.spec.scale[2]);
  const jet = puppet.data.items.some((i) => i.style === 'jetpack');       // a jetpack takes the place of the pack
  let valve = null;                                                       // where the hose goes in
  {
    const pack = { space: spacePack, diver: airTank, scuba: scubaTank }[d.style](k, { brass, copper, rubber, accent });
    const o = stick(torso, back.at, size, pack, { lift: suit ? def.puff * 0.8 : 0, back: true });
    // The tap, and a spot just outside it. On four legs the tap is right behind the helmet, so the diver's hose goes to the top of the tank.
    valve = (d.style !== 'diver' ? [V(0, 0.3, 0.1), V(-0.02, 0.36, 0.24)] : puppet.def.fourLegs ? [V(0, -0.24, 0.22), V(0, -0.2, 0.34)] : [V(0, 0.1, 0.1), V(-0.02, 0.16, 0.24)]).map((v) => v.applyMatrix4(o.matrix));
    valve.push(V(0, 0, 1).applyQuaternion(o.quaternion));
    if (jet || !suit) { o.removeFromParent(); pieces.splice(pieces.indexOf(o), 1); drop(o); }
  }

  // ---------- the panel on the front of a space suit ----------

  if (d.style === 'space' && suit) {
    const at = low ? [0, body === 'blob' ? -0.95 : -0.92, 1] : puppet.def.fourLegs ? [0, -0.62, 1] : body === 'robot' ? [0, 0, 1] : [0, 0.08, 1], s = puppet.scaleOn('torso', 'deco', 'medal') * (low ? 1.1 : 1);
    stick(torso, at, s, g(mesh(boxG(0.25, 0.15, 0.07, 0.02), k.mat('#c5ccd6', { roughness: 0.4 }), [0, 0, 0.03]),
      mesh(boxG(0.1, 0.055, 0.02, 0.006), k.glow('#58d7ff', 0.7), [-0.055, 0.028, 0.064]),
      ...['#e5392f', '#ffc21a', '#2fa84f'].map((c, i) => mesh(rod(0.016, 0.016, 0.02, 16), k.mat(c, { roughness: 0.3 }), [0.03 + i * 0.038, 0.03, 0.068], [PI / 2, 0, 0])),
      mesh(rod(0.02, 0.02, 0.024, 18), dark, [-0.075, -0.036, 0.068], [PI / 2, 0, 0]), mesh(boxG(0.13, 0.02, 0.014, 0.004), dark, [0.035, -0.036, 0.066])), { lift: def.puff });
    if (!puppet.def.fourLegs) {
      const pipes = [-1, 1].map((x) => mesh(once(`${name}/pipe${x}`, () => {
        const surface = new Surface(torso.surface.shape), y = at[1];
        return pipe([[0.12, y - 0.05, 1, 0.03], [0.5, y - 0.22, 1, 0.075], [1, y - 0.24, 0.35, 0.085], [1, y - 0.1, -0.5, 0.08], [0.4, y + 0.1, -1, 0.05]].map(([a, b, c, h]) => above(surface, V(a * x, b, c), def.puff + h * 0.8).p), 0.021);
      }), k.mat('#8b95a3', { roughness: 0.5 })));
      layer(torso, ...pipes);
    }
  }

  // ---------- the helmet ----------

  const helmet = helmetOf(puppet);
  let breath = null, regulator = null;
  if (helmet) {
    const wide = def.window[low ? 1 : 0] * deg, shape = low ? torso.surface.shape : helmet.spec.shape, axis = low ? front : helmet.spec.front;
    const end = low ? hoodEnd(d) : PI, key = `${name}/helmet${low ? d.wear === 'helmet' : ''}`, lift = helmet.lift;
    const hull = d.style === 'space' ? k.main.clone() : copper;
    hull.side = THREE.DoubleSide;
    if (d.style === 'space') hull.roughness = 0.35;
    const bulge = low ? HOOD_BULGE : 0.02, o = new THREE.Group();
    o.position.copy(helmet.surface.offset); o.scale.copy(helmet.surface.scale);
    const hullMesh = mesh(shell(key, shape, axis, wide, end, lift, { rows: 24, cols: 56 }), hull);
    hullMesh.castShadow = false;                       // or the face would always be in the dark
    o.add(hullMesh, showThrough(mesh(shell(key + 'glass', shape, axis, 0, wide, (u) => lift + bulge * (1 - u * u), { rows: 12, cols: 48 }), glass)));
    // A curved flash of light on the glass.
    const [x, y] = [0.52, 0.3];
    for (const [b0, b1, a] of [[x, x + 0.75, 0.8], [x - y, x - 0.1, 0.8]]) o.add(showThrough(mesh(shell(`${key}shine${b1}`, shape, axis, wide * (a - 0.045), wide * (a + 0.045), (u) => lift + bulge * (1 - a * a) + 0.006 + 0.002 * sin(u * PI), { rows: 3, cols: 14, arc: [-b1, -b0] }), shine), 3));
    const edge = mesh(rim(key + 'edge', shape, axis, wide, lift + 0.004, d.style === 'space' ? 0.026 : 0.034), d.style === 'space' ? k.steel : brass);
    edge.castShadow = false;
    o.add(edge);
    if (d.style === 'diver') for (const s of spots(shape, axis, wide, lift + 0.03, 10, 0.31)) o.add(point(mesh(ballG(0.017, 10), copper, s.p.toArray()), s.n));
    if (low) o.add(mesh(rim(key + 'end', shape, axis, end, lift, 0.032), d.style === 'space' ? k.steel : brass));
    else for (const x2 of [-1, 1]) {
      const way = V(x2, 0.02, -0.06);
      if (d.style === 'diver') {                       // little windows at the sides
        o.add(mesh(rim(`${key}port${x2}`, shape, way, 17 * deg, 0.004, 0.024), brass), mesh(shell(`${key}pane${x2}`, shape, way, 0, 17 * deg, 0.004, { rows: 6, cols: 24 }), k.mat('#29474d', { roughness: 0.06 })));
      } else {                                         // earphones
        const s = above(new Surface(shape), way, 0.0), cup = g(mesh(rod(0.1, 0.115, 0.05, 28), k.steel, [0, 0, 0.012], [PI / 2, 0, 0]), mesh(rod(0.05, 0.05, 0.03, 24), accent, [0, 0, 0.034], [PI / 2, 0, 0]));
        cup.position.copy(s.p); point(cup, s.n); o.add(cup);
      }
    }
    keep(puppet.parts.get(helmet.part).joint, o);

    if (d.style === 'diver') {                         // the hose
      const s = above(helmet.surface, low ? aim(axes(front), end - 7 * deg, -0.3) : puppet.def.fourLegs ? V(0, 1, -0.75) : V(-0.2, 0.12, -1), lift), from = fromTorso(puppet.parts.get(helmet.part), s.p);
      const mid = from.clone().addScaledVector(s.n, 0.13 * size), [last, near, away] = valve;
      const pipeMesh = mesh(pipe([from.clone().addScaledVector(s.n, -0.02), mid, mid.clone().lerp(near, 0.5).addScaledVector(s.n.clone().add(away).normalize(), (low ? 0.17 : 0.05) * size), near, last], 0.027 * size), rubber);
      if (suit && !jet) keep(torso.joint, g(pipeMesh)); else pipeMesh.geometry.dispose();
    }
    breath = low ? above(torso.surface, V(-1, 0.75, 0.6), 0.1).p : above(helmet.surface, V(-1, 0.15, 0.5), 0.03).p;
    breath = { part: helmet.part, at: breath };
  }

  // The ring around the neck, and the diver's copper collar.
  if (!low) {
    const spec = HELMETS[body], s = head.surface.scale, grow = helmet ? helmet.surface.scale.x / s.x : 1, r = spec.collar;
    if (d.style !== 'scuba') {
      const drop = spec.low || sqrt(max(0.01, 0.25 * grow * grow - r * r)) * (spec.shape === HELMETS.animal.shape ? 1.05 : 1);
      const o = mesh(ring(r, 0.036, PI * 2, 48), d.style === 'space' ? k.steel : brass);
      o.position.copy(head.surface.offset).add(V(...spec.at).multiply(s)).addScaledVector(spec.neck, drop * s.x).add(head.joint.position);
      point(o, spec.neck); o.scale.setScalar(s.x);
      keep(torso.joint, g(o));
    }
    if (d.style === 'diver') {
      const shape = torso.surface.shape, neck = puppet.def.fourLegs ? V(0, 0.45, 0.9) : UP, a = (body === 'robot' ? 57 : 67) * deg, high = def.puff + 0.022;
      layer(torso, mesh(shell(name + '/collar', shape, neck, 0, a, high, { rows: 14, cols: 48 }), copper), mesh(rim(name + '/collarEdge', shape, neck, a, high - 0.004, 0.015), brass),
        ...spots(shape, neck, a * 0.86, high + 0.006, 10, 0.31).map((q) => mesh(ballG(0.014, 10), brass, q.p.toArray())));
    }
  }

  // ---------- the scuba mask, and the piece in the mouth ----------

  if (d.style === 'scuba' && mask) {
    const f = puppet.def.face, face = puppet.parts.get(f.part), unit = puppet.scaleOn(f.part, 'eye');
    const eyes = puppet.data.items.filter((i) => i.kind === 'eye' && i.part === f.part && i.at[2] > 0.6);
    const y = eyes.length ? max(-0.6, min(0.95, eyes.reduce((n, i) => n + i.at[1], 0) / eyes.length)) : f.eyes[1];
    const c = V(0, y, 1), middle = face.surface.point(c);
    let w = 0.2 * unit, tall = 0.11 * unit;
    for (const i of eyes) { const q = face.surface.point(V(...i.at)); w = max(w, abs(q.x) * 1.08 + 0.125 * unit * i.size); tall = max(tall, abs(q.y - middle.y) + 0.105 * unit * i.size); }
    keep(face.joint, scubaMask(face.surface.wrapper(c), min(w, 0.38 * unit), min(tall, 0.24 * unit), unit, { rubber, frame: k.main, glass, shine, showThrough }));
    const a = PI / 2 - Math.atan(y), strap = Math.round(a * 50) / 50;
    layer(face, mesh(shell(`${name}/maskstrap${strap}`, face.surface.shape, UP, strap - 0.075, strap + 0.075, (u) => 0.003 + 0.011 * min(1, sin(u * PI) * 3), { rows: 6, cols: 56 }), rubber));

    const m = puppet.data.items.find((i) => i.kind === 'mouth') || puppet.spotFor('mouth'), on = puppet.parts.get(m.part), view = m.id && puppet.stuck.get(m.id), us = puppet.scaleOn(m.part, 'mouth');
    const deep = view && MOUTHS[m.style].solid ? min(0.2, view.deep * 0.8) : 0;      // a beak sticks out
    regulator = stick(on, m.at, us, g(g(mesh(rod(0.072, 0.08, 0.055, 28), rubber, [0, 0, 0.06], [PI / 2, 0, 0]), mesh(rod(0.05, 0.05, 0.016, 26), k.main, [0, 0, 0.09], [PI / 2, 0, 0]),
      mesh(boxG(0.08, 0.036, 0.06, 0.012), rubber, [0, 0, 0.02]), ...[-1, 1].map((x) => mesh(new THREE.CapsuleGeometry(0.02, 0.05, 6, 12), rubber, [x * 0.078, -0.05, 0.05], [0, 0, x * 0.9])))), { lift: deep * us });
    if (suit) {
      const start = fromTorso(on, V(-0.075, 0.0, 0.055).applyMatrix4(regulator.matrix));
      const points = [start];
      if (low) points.push(...[[-0.62, m.at[1] + 0.02, 1, 0.09], [-1, m.at[1] + 0.05, 0.3, 0.09], [-1, m.at[1] + 0.25, -0.6, 0.09]].map(([a1, b1, c1, h]) => above(torso.surface, V(a1, b1, c1), h).p));
      else {
        const b = head.mesh.geometry.boundingBox || (head.mesh.geometry.computeBoundingBox(), head.mesh.geometry.boundingBox), r = b.getSize(V()).multiplyScalar(0.5).multiply(head.surface.scale), mid = fromTorso(head, head.surface.offset);
        const by = (x, y2, z) => mid.clone().add(V(x, y2, z).multiply(r));
        points.push(...(body === 'robot' ? [by(-1.12, -0.7, 0.98), by(-1.3, -0.72, 0), by(-0.85, -1.2, -0.95)] : puppet.def.fourLegs ? [by(-1.1, -0.35, 0.8), by(-1.25, -0.1, -0.3)] : [by(-0.85, -0.72, 0.85), by(-1.18, -0.62, 0.1), by(-0.8, -0.98, -0.8)]));
      }
      points.push(low || puppet.def.fourLegs ? valve[0].clone().lerp(valve[1], 0.3) : valve[0].clone());
      keep(torso.joint, g(mesh(pipe(points, 0.021 * unit), rubber)));
    }
    breath = { part: m.part, at: V(-0.09, 0.0, 0.1).applyMatrix4(regulator.matrix) };
  }

  if (breath) {                                        // measured from the ground, for the bubbles
    const at = fromTorso(puppet.parts.get(breath.part), breath.at).add(torso.joint.position);
    if (breath.part === 'snout') at.add(puppet.parts.get('snout').joint.position).add(head.joint.position);
    at.y += puppet.layout.hip;
    breath = at;
  }
  return { pieces: joined(pieces, regulator), breath, regulator: regulator?.children[0] || null };
}

/** Joins the many small pieces on each joint into a few big ones, so that a suit is quick to draw. moving: stays by itself. */
function joined(pieces, moving) {
  const joints = new Map(), done = moving ? [moving] : [];
  for (const o of pieces) if (o !== moving) { if (!joints.has(o.parent)) joints.set(o.parent, []); joints.get(o.parent).push(o); }
  for (const [joint, list] of joints) {
    const bins = new Map();
    for (const o of list) {
      o.removeFromParent();
      o.updateMatrixWorld(true);                       // measured from the joint, now that it hangs from nothing
      o.traverse((m) => {
        if (!m.isMesh) return;
        const key = m.material.uuid + m.castShadow + m.renderOrder + Object.hasOwn(m, 'raycast');
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key).push(m);
      });
    }
    const all = new THREE.Group();
    all.userData.wear = { slot: 'suit' };
    for (const list2 of bins.values()) {
      const first = list2[0], m = mesh(joinShapes(list2), first.material);
      if (Object.hasOwn(first, 'raycast')) untouched(m);
      m.castShadow = first.castShadow; m.renderOrder = first.renderOrder;
      all.add(m);
      for (const old of list2) if (!old.geometry.userData.shared) old.geometry.dispose();
    }
    joint.add(all);
    done.push(all);
  }
  return done;
}
function joinShapes(list) {
  let points = 0, corners = 0;
  for (const { geometry: q } of list) { points += q.attributes.position.count; corners += q.index ? q.index.count : q.attributes.position.count; }
  const pos = new Float32Array(points * 3), nor = new Float32Array(points * 3), index = new Uint32Array(corners), n3 = new THREE.Matrix3(), v = V();
  let at = 0, i = 0;
  for (const { geometry: q, matrixWorld } of list) {
    const p = q.attributes.position, n = q.attributes.normal, count = q.index ? q.index.count : p.count;
    n3.getNormalMatrix(matrixWorld);
    for (let j = 0; j < p.count; j++) {
      v.fromBufferAttribute(p, j).applyMatrix4(matrixWorld).toArray(pos, (at + j) * 3);
      v.fromBufferAttribute(n, j).applyMatrix3(n3).normalize().toArray(nor, (at + j) * 3);
    }
    for (let j = 0; j < count; j++) index[i++] = at + (q.index ? q.index.getX(j) : j);
    at += p.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

/** Takes the suit off and frees its memory (but not what other characters use too). */
export function dropSuit(view) { for (const o of view?.pieces || []) { o.removeFromParent(); drop(o); } }
function drop(o) { o.traverse((m) => { if (m.isMesh) { if (!m.geometry.userData.shared) m.geometry.dispose(); m.material.dispose(); } }); }

/** The point that directions are measured from: where a direction to the side comes out. */
function middleOf(shape) { const p = shape(V(1, 0, 0)); return V(0, p.y, 0); }

// ---------- things on the back ----------
// The back is at z = 0, and up is y.

const capsule = (r, long, mat, pos, s = 24) => mesh(new THREE.CapsuleGeometry(r, long, 10, s), mat, pos);

function spacePack(k, { accent }) {
  const grey = k.mat('#aab3bf', { roughness: 0.45 });
  return g(mesh(boxG(0.4, 0.42, 0.17, 0.05), k.main, [0, -0.1, 0.09]), mesh(boxG(0.28, 0.12, 0.05, 0.02), grey, [0, 0.0, 0.175]),
    ...[-1, 1].map((s) => capsule(0.045, 0.24, grey, [s * 0.205, -0.1, 0.1], 18)),
    mesh(boxG(0.3, 0.035, 0.03, 0.01), accent, [0, -0.2, 0.18]), mesh(ballG(0.02, 12), k.glow('#ff3b30', 1.2), [-0.085, 0.0, 0.203]), mesh(ballG(0.02, 12), k.glow('#38e07b', 1.0), [-0.03, 0.0, 0.203]),
    mesh(boxG(0.09, 0.045, 0.02, 0.006), k.black, [0.065, 0.0, 0.196]));
}
function airTank(k, { brass, copper, rubber }) {
  const tank = g(capsule(0.115, 0.3, copper, [0, -0.02, 0.125]), ...[-0.13, 0.09].map((y) => mesh(ring(0.117, 0.014), brass, [0, y, 0.125], [PI / 2, 0, 0])),
    mesh(rod(0.036, 0.045, 0.07, 18), brass, [0, 0.265, 0.12]), mesh(rod(0.045, 0.045, 0.022, 20), brass, [0.075, 0.27, 0.12], [0, 0, PI / 2]), mesh(rod(0.013, 0.013, 0.09, 10), brass, [0.04, 0.27, 0.12], [0, 0, PI / 2]),
    mesh(rod(0.05, 0.05, 0.02, 24), k.white, [0, 0.0, 0.245], [PI / 2, 0, 0]), mesh(ring(0.05, 0.01), brass, [0, 0.0, 0.25]), mesh(boxG(0.008, 0.04, 0.006, 0.002), k.mat('#d9252b'), [0.008, 0.012, 0.258], [0, 0, -0.6]),
    mesh(boxG(0.2, 0.22, 0.04, 0.015), rubber, [0, -0.02, 0.015]));
  tank.position.y = -0.2;                              // low, to leave room for the big helmet
  return g(tank);
}
function scubaTank(k, { rubber }) {
  const yellow = k.mat('#ffc21a', { roughness: 0.25, metalness: 0.1 });
  return g(capsule(0.1, 0.34, yellow, [0, -0.05, 0.115]), mesh(rod(0.106, 0.1, 0.09, 26), rubber, [0, -0.25, 0.115]), mesh(ring(0.102, 0.013), rubber, [0, 0.03, 0.115], [PI / 2, 0, 0]), mesh(ring(0.102, 0.013), rubber, [0, -0.12, 0.115], [PI / 2, 0, 0]),
    mesh(rod(0.026, 0.034, 0.07, 16), k.metal, [0, 0.235, 0.115]), mesh(boxG(0.075, 0.05, 0.055, 0.012), rubber, [0, 0.285, 0.115]), mesh(rod(0.022, 0.022, 0.03, 14), rubber, [0.06, 0.24, 0.115], [0, 0, PI / 2]),
    mesh(boxG(0.17, 0.24, 0.035, 0.012), rubber, [0, -0.05, 0.012]));
}

// ---------- the scuba mask ----------

/** A mask that hugs the face. w, tall: half its size. wrap lays flat things on the face (see shapes.js). */
function scubaMask(wrap, w, tall, unit, { rubber, frame, glass, shine, showThrough }) {
  const N = 64, D = 0.115 * unit, soft = (v) => Math.sign(v) * abs(v) ** 0.58;
  // The outline: a rounded box that dips down in the middle, over the nose.
  const outline = Array.from({ length: N }, (_, i) => {
    const a = i / N * PI * 2, x = soft(cos(a)) * w, y = soft(sin(a)) * tall;
    return [x, y - (sin(a) < 0 ? 0.032 * unit * Math.exp(-((x / (0.085 * unit)) ** 2)) : 0)];
  });
  const loops = (list, mat, end = false) => {          // list: [how far out from the middle, how high]
    const pos = [], index = [];
    list.forEach(([s, lift], j) => { for (const [x, y] of outline) pos.push(...wrap(x * s, y * s, lift * D).toArray()); if (j) for (let i = 0; i < N; i++) { const p = (j - 1) * N + i, n = (j - 1) * N + (i + 1) % N; index.push(p, n, p + N, n, n + N, p + N); } });
    if (end) { pos.push(...wrap(0, 0, list[0][1] * D).toArray()); for (let i = 0; i < N; i++) index.push(list.length * N, (i), (i + 1) % N); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index); geo.computeVertexNormals();
    return mesh(geo, mat);
  };
  const flashy = shine.clone();
  flashy.opacity = 0.26;
  const both = (m) => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
  const pane = showThrough(loops([[0.25, 0.98], [0.5, 0.98], [0.75, 0.98], [0.95, 0.96]], glass, true));
  const flash = [0.35, 0.2].map((s, i) => {            // two slanted flashes of light
    const geo = new THREE.PlaneGeometry(0.018 * unit * (2 - i), tall * 0.95, 1, 8), p = geo.attributes.position, x0 = w * (i ? -0.32 : -0.52), v = V();
    for (let n = 0; n < p.count; n++) { const y = p.getY(n); wrap(x0 + p.getX(n) + y * s, y, D * 1.01, v); p.setXYZ(n, v.x, v.y, v.z); }
    return showThrough(mesh(geo, flashy), 3);
  });
  const o = g(loops([[1.12, -0.06], [1.12, 0.3], [1.05, 0.85], [0.95, 0.85], [0.95, 0.1]], both(rubber)), loops([[1.06, 0.7], [1.09, 0.95], [1.05, 1.12], [0.96, 1.12], [0.92, 0.95]], both(frame)), pane, ...flash);
  for (const m of o.children) m.castShadow = false;
  return o;
}

// ---------- bubbles ----------

let ballShape = null, water = null;
const COUNT = 10, EVERY = 3.4, LIFE = 2.5, _q = new THREE.Quaternion(), _up = V(), _at = V(), _m = new THREE.Matrix4();
/** Bubbles that rise from a helmet under water, a breath at a time. They are drawn all at once. */
export function makeBubbles() {
  ballShape = ballShape || new THREE.SphereGeometry(1, 14, 10);
  water = water || new THREE.MeshStandardMaterial({ color: '#eafcff', transparent: true, opacity: 0.5, roughness: 0.05, depthWrite: false, emissive: '#9fe6ff', emissiveIntensity: 0.25 });
  const m = untouched(new THREE.InstancedMesh(ballShape, water, COUNT));
  m.frustumCulled = false; m.renderOrder = 2;
  return m;
}
/** Moves the bubbles to where they are at time t. */
export function moveBubbles(bubbles, from, t) {
  bubbles.parent.getWorldQuaternion(_q).invert();
  _up.set(0, 1, 0).applyQuaternion(_q);                // up is up, even when the character has fallen over
  for (let i = 0; i < COUNT; i++) {
    const age = ((t - i * 0.12) % EVERY + EVERY) % EVERY, swing = min(1, age) * 0.07;
    const size = age < LIFE ? (0.024 + 0.015 * (i % 4)) * (0.7 + 0.5 * age / LIFE) * min(1, age * 8, (LIFE - age) * 6) : 0;
    _at.copy(from).addScaledVector(_up, age * (0.55 + 0.07 * (i % 3)));
    _at.x += sin(age * 4 + i * 2.1) * swing - 0.05 * min(1, age * 2); _at.z += cos(age * 3.3 + i * 1.7) * swing;
    bubbles.setMatrixAt(i, _m.makeScale(size, size, size).setPosition(_at));
  }
  bubbles.instanceMatrix.needsUpdate = true;
}
