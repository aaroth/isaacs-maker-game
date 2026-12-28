// Everything that can be stuck on a character: eyes, noses, shoes, gloves,
// weapons and decorations. (Mouths are in mouths.js, because they move.)
//
// Each one is built from simple shapes in code. build(k) returns a group; k.main
// is the material Isaac can recolour, and k.mat() makes the others.
//   eyes, noses:  z points out of the face, y up. An eye is about 0.1 across the middle.
//   decorations:  'face' ones like eyes; 'top' ones stand up along y, facing z.
//   weapons:      held at the origin, pointing up y; 'aim' ones point along z; 'roll' ones
//                 stand on the ground at y = 0 and roll along beside the character.
//   shoes:        z is the toe, the sole is at y = 0, for a foot about 0.25 wide and 0.4 long.
//   gloves:       around the hand at the origin, the wrist is up at y = 0.1.

import * as THREE from 'three';

const { PI } = Math;
const V2 = (x, y) => new THREE.Vector2(x, y);

export function materialKit(color, skin) {
  const made = {};
  const mat = (c, o = {}) => {
    const key = c + JSON.stringify(o);
    return made[key] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, ...o });
  };
  const main = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
  const shadeOf = (amount) => {
    const c = new THREE.Color(color).lerp(new THREE.Color(amount < 0 ? '#000' : '#fff'), Math.abs(amount));
    return '#' + c.getHexString();
  };
  return {
    color, skin, main, mat, shadeOf,
    metal: mat('#e9eff4', { metalness: 0.45, roughness: 0.25 }),
    steel: mat('#8d98a4', { metalness: 0.45, roughness: 0.35 }),
    gold: mat('#ffc53a', { metalness: 0.4, roughness: 0.28 }),
    wood: mat('#8a5a2c', { roughness: 0.75 }),
    leather: mat('#5b3820', { roughness: 0.7 }),
    black: mat('#15161a', { roughness: 0.25 }),
    white: mat('#ffffff', { roughness: 0.22 }),
    glow: (c, power = 1.6) => mat(c, { emissive: c, emissiveIntensity: power, roughness: 0.3 }),
  };
}

// ---------- shape helpers ----------

export const g = (...kids) => { const x = new THREE.Group(); x.add(...kids.filter(Boolean)); return x; };
export function mesh(geo, mat, pos, rot, scale) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(...scale);
  m.castShadow = true;
  return m;
}
export const ballG = (r, s = 24) => new THREE.SphereGeometry(r, s, Math.round(s * 0.7));
export const domeG = (r, part = 0.5, s = 28) => new THREE.SphereGeometry(r, s, 14, 0, PI * 2, 0, PI * part);
export const rod = (r0, r1, h, s = 20) => new THREE.CylinderGeometry(r0, r1, h, s);
export const spike = (r, h, s = 18) => new THREE.ConeGeometry(r, h, s);
export const ring = (r, t, arc = PI * 2, s = 32) => new THREE.TorusGeometry(r, t, 10, s, arc);
export const spun = (pts, s = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), s);
export function flat(points, depth, bevel = 0.01, curved = false) {
  const shape = new THREE.Shape();
  if (curved) { shape.moveTo(...points[0]); shape.splineThru(points.slice(1).map(([x, y]) => V2(x, y))); shape.closePath(); } else shape.setFromPoints(points.map(([x, y]) => V2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}
export function boxG(x, y, z, r = 0.015) {
  const w = x / 2 - r, h = y / 2 - r;
  return flat([[-w, -h], [w, -h], [w, h], [-w, h]], Math.max(0.001, z - 2 * r), r);
}
export const starPoints = (n, r0, r1, turn = PI / 2) => Array.from({ length: n * 2 }, (_, i) => {
  const a = turn + i * PI / n, r = i % 2 ? r1 : r0;
  return [Math.cos(a) * r, Math.sin(a) * r];
});
export const tube = (pts, r, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 10);

// ---------- eyes ----------

const eyeball = (k, r = 0.1) => mesh(ballG(r), k.white, null, null, [1, 1, 0.55]);
// A round patch lying on the front of the eyeball, r across, a little above it.
const patch = (mat, r, above, tilt = [0, 0]) => {
  const geo = new THREE.SphereGeometry(0.1 * above, 28, 10, 0, PI * 2, 0, Math.asin(r / 0.1));
  geo.rotateX(PI / 2 + tilt[0]);
  geo.rotateY(tilt[1]);
  return mesh(geo, mat, null, null, [1, 1, 0.55]);
};
const glint = (k, x, y, r) => mesh(ballG(r, 10), k.white, [x, y, 0.55 * Math.sqrt(0.0108 - x * x - y * y)], null, [1, 1, 0.5]);
const iris = (k, r = 0.055) => g(patch(k.main, r, 1.02), patch(k.black, r * 0.62, 1.045), glint(k, -r * 0.34, r * 0.4, r * 0.24));
const lid = (k, r = 0.108, tilt = 0) => mesh(domeG(r), k.main, [0, 0, 0], [0, 0, tilt], [1, 1, 0.62]);

// ---------- realistic eyes ----------

const irises = new Map();
/** A close-up picture of an iris: fine threads of colour, a dark edge and a pupil. */
function irisPicture(color, slit) {
  const key = color + slit;
  let t = irises.get(key);
  if (t) return t;
  const S = 192, c = document.createElement('canvas'), x = c.getContext('2d'), base = new THREE.Color(color), mix = new THREE.Color();
  c.width = c.height = S;
  const tint = (to, k, a = 1) => { mix.copy(base).lerp(new THREE.Color(to), k); return `rgba(${mix.getStyle().slice(4, -1)},${a})`; };
  x.translate(S / 2, S / 2);
  const R = S / 2, wash = x.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
  wash.addColorStop(0, tint('#ffd98a', 0.24)); wash.addColorStop(0.4, tint('#ffffff', 0.03)); wash.addColorStop(0.75, tint('#000000', 0.06)); wash.addColorStop(0.92, tint('#000000', 0.5)); wash.addColorStop(1, tint('#000000', 0.82));
  x.fillStyle = wash; x.fillRect(-R, -R, S, S);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.lineCap = 'round';
  for (let i = 0; i < 210; i++) {
    const a = rnd() * PI * 2, r0 = R * (0.3 + rnd() * 0.22), r1 = R * (0.62 + rnd() * 0.3), bend = (rnd() - 0.5) * 0.16;
    x.strokeStyle = i % 3 ? tint('#ffffff', 0.12 + rnd() * 0.3, 0.38) : tint('#000000', 0.55, 0.45);
    x.lineWidth = 0.8 + rnd() * 1.6;
    x.beginPath(); x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    x.quadraticCurveTo(Math.cos(a + bend) * (r0 + r1) / 2, Math.sin(a + bend) * (r0 + r1) / 2, Math.cos(a) * r1, Math.sin(a) * r1); x.stroke();
  }
  x.fillStyle = '#050507'; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 7;
  x.beginPath();
  if (slit) { x.moveTo(0, -R * 0.82); x.quadraticCurveTo(R * 0.24, 0, 0, R * 0.82); x.quadraticCurveTo(-R * 0.24, 0, 0, -R * 0.82); } else x.arc(0, 0, R * 0.4, 0, 7);
  x.fill();
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  irises.set(key, t);
  if (irises.size > 24) { const [old, gone] = irises.entries().next().value; irises.delete(old); gone.dispose(); }
  return t;
}

/**
 * An eye like a real one: a wet eyeball between two eyelids the colour of the skin.
 * up, down: how far open the lids are. lash: how long the eyelashes are.
 * tilt: slants the eye. k.main is the iris. userData.blink closes the lids.
 */
function realEye(k, { up = 0.52, down = 0.4, lash = 0.032, tilt = 0, slit = false, size = 0.056, lids = null } = {}) {
  const skin = new THREE.Color(lids || k.skin), dark = '#' + skin.clone().lerp(new THREE.Color('#5a1f14'), 0.42).getHexString();
  const lidMat = k.mat('#' + skin.getHexString(), { roughness: 0.6 }), edgeMat = k.mat(dark, { roughness: 0.5 }), hair = k.mat('#17100d', { roughness: 0.6 });
  // The white is a little pink in the corners.
  const white = new THREE.SphereGeometry(0.1, 32, 22), p = white.attributes.position, tint = [], c = new THREE.Color(), pale = new THREE.Color(slit ? '#e8dfa8' : '#fbfaf7'), pink = new THREE.Color(slit ? '#a8763a' : '#e3a89c');
  for (let i = 0; i < p.count; i++) { c.copy(pale).lerp(pink, Math.max(0, Math.min(1, (Math.abs(p.getX(i)) - 0.062) / 0.038)) ** 1.4); tint.push(c.r, c.g, c.b); }
  white.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  // The iris: a cap on the front of the eyeball with the picture laid straight onto it.
  const cap = new THREE.SphereGeometry(0.1012, 36, 10, 0, PI * 2, 0, Math.asin(size / 0.1));
  cap.rotateX(PI / 2);
  const q = cap.attributes.position, uv = cap.attributes.uv;
  for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i) / size / 2.03 + 0.5, q.getY(i) / size / 2.03 + 0.5);
  k.main.color.set('#ffffff'); k.main.map = irisPicture(k.color, slit); k.main.roughness = 0.08;
  const clear = k.mat('#ffffff', { transparent: true, opacity: 0.16, roughness: 0.02, depthWrite: false });
  const wet = new THREE.SphereGeometry(0.1035, 28, 10, 0, PI * 2, 0, 0.66); wet.rotateX(PI / 2);
  const shine = (x, y, r) => mesh(ballG(r, 10), k.glow('#ffffff', 0.9), [x, y, Math.sqrt(0.0107 - x * x - y * y)], null, [1, 1, 0.35]);
  // Each lid is half a ball that turns around the corners of the eye, so the opening is almond shaped.
  const L = 0.1085;
  const lid = (s) => {
    const half = domeG(L, 0.5, 32);
    const edge = new THREE.TorusGeometry(L - 0.0015, 0.0052, 8, 36, PI);
    const parts = [mesh(half, lidMat, null, [s < 0 ? PI : 0, 0, 0]), mesh(edge, edgeMat, null, [PI / 2, 0, 0], [1, 1, 0.8])];
    if (s > 0) {
      parts.push(mesh(new THREE.TorusGeometry(L + 0.001, 0.0045, 8, 36, PI * 0.8), edgeMat, null, [PI / 2 - 0.34, 0, 0]));       // the fold above the lid
      parts.at(-1).geometry.rotateZ(PI * 0.1);
      if (lash) parts.push(mesh(new THREE.TorusGeometry(L + 0.001, 0.0042, 6, 36, PI * 0.94), hair, [0, -0.002, 0], [PI / 2, 0, 0]));
    }
    const n = !lash ? 0 : s > 0 ? 15 : 9, long = s > 0 ? lash : lash * 0.5;
    for (let i = 0; i < n; i++) {
      const a = PI * (0.13 + 0.74 * i / (n - 1)), out = Math.cos(a), len = long * (0.8 + 0.45 * Math.abs(out));
      const h = mesh(spike(0.0032, len, 5), hair);
      const dir = new THREE.Vector3(out * 1.0, s * 0.62, Math.sin(a) * 1.0).normalize();
      h.position.set(Math.cos(a) * L, 0, Math.sin(a) * L).addScaledVector(dir, len / 2);
      h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      parts.push(h);
    }
    return g(...parts);
  };
  const top = lid(1), low = lid(-1);
  const eye = g(mesh(white, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12 })), mesh(cap, k.main), mesh(wet, clear), shine(-0.02, 0.024, 0.0095), shine(0.017, -0.018, 0.0045), top, low);
  for (const m of eye.children) m.castShadow = false;
  eye.scale.set(1.1, 1.04, 0.56);
  eye.rotation.z = tilt;
  const all = g(eye);
  all.userData.blink = (open) => { top.rotation.x = -(-down * 0.6 + (up + down * 0.6) * open); low.rotation.x = down * (0.6 + 0.4 * open); };
  all.userData.blink(1);
  return all;
}

export const EYES = {
  realblue: { color: '#3f8fd0', build: (k) => realEye(k, { up: 0.68, down: 0.5 }) },
  realbrown: { color: '#7a4a22', build: (k) => realEye(k, { up: 0.74, down: 0.52 }) },
  realgreen: { color: '#4f9a4a', build: (k) => realEye(k, { up: 0.6, down: 0.44, tilt: 0.12 }) },
  reallashes: { color: '#8a6a3a', build: (k) => realEye(k, { up: 0.76, down: 0.5, lash: 0.062, tilt: 0.08 }) },
  realserious: { color: '#8a9aa8', build: (k) => realEye(k, { up: 0.42, down: 0.42, tilt: -0.16 }) },
  realdragon: { color: '#f0a81c', build: (k) => realEye(k, { up: 0.6, down: 0.5, lash: 0, tilt: 0.2, slit: true, size: 0.07 }) },
  round: { color: '#2f7fd6', build: (k) => g(eyeball(k), iris(k)) },
  googly: { color: '#1d1d22', build: (k) => g(
    mesh(rod(0.105, 0.105, 0.035, 32), k.main, [0, 0, 0.012], [PI / 2, 0, 0]),
    mesh(rod(0.096, 0.096, 0.036, 32), k.white, [0, 0, 0.016], [PI / 2, 0, 0]),
    mesh(rod(0.055, 0.055, 0.012, 28), k.black, [0.016, -0.026, 0.038], [PI / 2, 0, 0])) },
  cute: { color: '#1b1b20', build: (k) => g(
    mesh(ballG(0.085), k.main, null, null, [0.85, 1.12, 0.45]),
    mesh(ballG(0.027, 14), k.white, [-0.024, 0.044, 0.032], null, [1, 1, 0.4]),
    mesh(ballG(0.013, 10), k.white, [0.026, -0.036, 0.034], null, [1, 1, 0.4])) },
  angry: { color: 'skin', build: (k) => g(eyeball(k), pupil(k), lid(k, 0.11, 0.42)) },
  sleepy: { color: 'skin', build: (k) => g(eyeball(k), pupil(k), lid(k, 0.11, 0)) },
  cat: { color: '#f5c21b', build: (k) => g(
    mesh(ballG(0.1), k.main, null, null, [1, 0.92, 0.55]),
    mesh(ballG(0.075), k.black, [0, 0, 0.033], null, [0.26, 1, 0.45]),
    mesh(ballG(0.013, 10), k.white, [-0.028, 0.04, 0.05])) },
  alien: { color: '#101318', build: (k) => { k.main.roughness = 0.08; return g(
    mesh(ballG(0.12), k.main, null, [0, 0, 0.5], [1.1, 0.68, 0.45]),
    mesh(ballG(0.02, 10), k.white, [-0.03, 0.03, 0.045], null, [1.4, 0.8, 0.4])); } },
  robot: { color: '#33e0ff', build: (k) => { k.main.emissive.set(k.color); k.main.emissiveIntensity = 1.4; return g(
    mesh(boxG(0.2, 0.18, 0.05, 0.02), k.black, [0, 0, 0.005]),
    mesh(boxG(0.13, 0.11, 0.03, 0.014), k.main, [0, 0, 0.028])); } },
  fire: { color: '#ff3b1f', build: (k) => { k.main.emissive.set(k.color); k.main.emissiveIntensity = 1.5; return g(
    mesh(ballG(0.1), k.black, null, [0, 0, -0.35], [1.1, 0.75, 0.45]),
    mesh(ballG(0.07), k.main, [0, 0, 0.02], [0, 0, -0.35], [1.05, 0.6, 0.5])); } },
  lashes: { color: '#7b4bd1', build: (k) => g(eyeball(k), iris(k, 0.06),
    ...[-0.75, -0.3, 0.15, 0.6].map((a) => mesh(rod(0.004, 0.011, 0.062, 8), k.black, [Math.sin(a) * 0.122, Math.cos(a) * 0.118, 0.018], [0.35, 0, -a]))) },
  star: { color: '#ffc21a', build: (k) => g(
    mesh(flat(starPoints(5, 0.125, 0.06), 0.02, 0.012), k.main, [0, 0, 0.014]),
    mesh(ballG(0.034), k.black, [0, 0, 0.034], null, [1, 1, 0.4])) },
  x: { color: '#1b1b20', build: (k) => g(...[PI / 4, -PI / 4].map((a) => mesh(new THREE.CapsuleGeometry(0.021, 0.15, 6, 12), k.main, [0, 0, 0.015], [0, 0, a]))) },
};
function pupil(k) {
  return g(patch(k.black, 0.042, 1.025, [0.2, 0]), glint(k, -0.014, -0.004, 0.011));
}

// ---------- noses ----------

export const NOSES = {
  button: { color: 'skin', build: (k) => g(mesh(ballG(0.05), k.main, [0, 0, 0.02])) },
  clown: { color: '#ec2d2d', build: (k) => { k.main.roughness = 0.15; return g(mesh(ballG(0.085), k.main, [0, 0, 0.055])); } },
  person: { color: 'skin', build: (k) => g(
    mesh(ballG(0.05), k.main, [0, 0.012, 0.012], [-0.35, 0, 0], [0.62, 1.35, 0.8]),
    mesh(ballG(0.045), k.main, [0, -0.034, 0.034]),
    mesh(ballG(0.026), k.main, [0.036, -0.04, 0.018]), mesh(ballG(0.026), k.main, [-0.036, -0.04, 0.018])) },
  pig: { color: '#ff9dba', build: (k) => g(
    mesh(rod(0.082, 0.092, 0.07, 32), k.main, [0, 0, 0.035], [PI / 2, 0, 0], [1.12, 1, 0.88]),
    ...[-1, 1].map((s) => mesh(ballG(0.02, 14), k.mat(k.shadeOf(-0.55)), [s * 0.034, 0, 0.069], null, [0.8, 1.35, 0.3]))) },
  dog: { color: '#1d1a1c', build: (k) => { k.main.roughness = 0.12; return g(
    mesh(ballG(0.06), k.main, [0, 0, 0.024], null, [1.2, 0.85, 0.75]), mesh(ballG(0.012, 10), k.white, [-0.022, 0.026, 0.062], null, [1.5, 0.8, 0.5])); } },
  long: { color: '#e0a15f', build: (k) => g(mesh(rod(0.022, 0.05, 0.34, 20), k.main, [0, 0.03, 0.17], [PI / 2 - 0.16, 0, 0]), mesh(ballG(0.023), k.main, [0, 0.057, 0.338])) },
  carrot: { color: '#ff8a1f', build: (k) => g(mesh(spike(0.05, 0.27), k.main, [0, 0, 0.135], [PI / 2, 0, 0]),
    ...[0.06, 0.11, 0.17].map((z, i) => mesh(ring(0.0395 - z * 0.14, 0.003, PI * 1.1, 14), k.mat(k.shadeOf(-0.25)), [0, 0, z], [0, 0, i * 1.7]))) },
  witch: { color: '#7fae3c', build: (k) => g(mesh(tube([[0, 0.05, 0], [0, 0.05, 0.08], [0, 0.0, 0.15], [0, -0.06, 0.155]], 0.036), k.main), mesh(ballG(0.0365), k.main, [0, -0.06, 0.155]),
    mesh(ballG(0.016, 12), k.mat(k.shadeOf(-0.35)), [0.03, 0.055, 0.1])) },
  bolt: { color: '#e0a02c', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.3; return g(
    mesh(rod(0.062, 0.062, 0.035, 6), k.main, [0, 0, 0.018], [PI / 2, 0, 0]), mesh(boxG(0.075, 0.014, 0.02, 0.003), k.black, [0, 0, 0.034], [0, 0, 0.6])); } },
  triangle: { color: '#3a2a26', build: (k) => g(mesh(flat([[-0.05, 0.03], [0, -0.042], [0.05, 0.03]], 0.02, 0.013), k.main, [0, 0, 0.015])) },
};

// ---------- shoes ----------

const sole = (k, mat, x = 0.135, z = 0.215, h = 0.045) => mesh(rod(1, 1, 1, 36), mat, [0, h / 2, 0.02], null, [x, h, z]);
const upper = (mat, top = 0.13) => g(
  mesh(ballG(1, 28), mat, [0, 0.055, 0.03], null, [0.128, 0.105, 0.2]),
  mesh(rod(0.094, 0.115, top, 28), mat, [0, 0.09 + top / 2, -0.05]));

export const SHOES = {
  sneakers: { color: '#e5392f', build: (k) => g(sole(k, k.white), upper(k.main, 0.08),
    mesh(ballG(1, 24), k.white, [0, 0.04, 0.142], null, [0.119, 0.078, 0.105]),
    ...[0.03, 0.065, 0.1].map((z, i) => mesh(new THREE.CapsuleGeometry(0.009, 0.075, 4, 8), k.white, [0, 0.168 - i * 0.014, z - 0.015], [0, 0, PI / 2]))) },
  boots: { color: '#6a3f1f', build: (k) => g(sole(k, k.mat(k.shadeOf(-0.6)), 0.14, 0.22, 0.05), upper(k.main, 0.2),
    mesh(ring(0.1, 0.02), k.mat(k.shadeOf(-0.35)), [0, 0.29, -0.05], [PI / 2, 0, 0]),
    mesh(ring(0.107, 0.011), k.leather, [0, 0.15, -0.05], [PI / 2, 0, 0]), mesh(boxG(0.045, 0.04, 0.02, 0.006), k.gold, [0, 0.15, 0.062])) },
  rockets: { color: '#d8dee6', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.3; return g(sole(k, k.steel), upper(k.main, 0.17),
    mesh(ring(0.1, 0.018), k.mat('#e5392f'), [0, 0.26, -0.05], [PI / 2, 0, 0]),
    ...[-1, 1].map((s) => g(mesh(rod(0.035, 0.035, 0.12, 18), k.mat('#e5392f'), [s * 0.135, 0.12, -0.06]), mesh(spike(0.035, 0.05), k.steel, [s * 0.135, 0.205, -0.06]),
      mesh(spike(0.03, 0.09), k.glow('#ff9a1f', 1.8), [s * 0.135, 0.015, -0.06], [PI, 0, 0])))); } },
  skates: { color: '#2aa7e0', build: (k) => g(mesh(boxG(0.13, 0.03, 0.34, 0.01), k.steel, [0, 0.065, 0.02]), g2([0, 0.05, 0], sole(k, k.white), upper(k.main, 0.13)),
    ...[-1, 1].flatMap((s) => [-0.09, 0.13].map((z) => mesh(rod(0.042, 0.042, 0.04, 20), k.mat('#ffcf33'), [s * 0.075, 0.042, z], [0, 0, PI / 2])))) },
  clown: { color: '#ff4fa0', build: (k) => g(sole(k, k.white, 0.165, 0.28, 0.04), mesh(ballG(1, 28), k.main, [0, 0.07, 0.17], null, [0.17, 0.12, 0.17]), upper(k.main, 0.07),
    mesh(ballG(0.04), k.mat('#ffd23a'), [0, 0.205, 0.17])) },
  bunny: { color: '#f7b6cf', build: (k) => { k.main.roughness = 0.95; return g(sole(k, k.white, 0.145, 0.22, 0.04), mesh(ballG(1, 28), k.main, [0, 0.07, 0.03], null, [0.15, 0.12, 0.215]),
    ...[-1, 1].flatMap((s) => [mesh(ballG(1, 16), k.main, [s * 0.05, 0.22, 0.09], [-0.35, 0, -s * 0.2], [0.03, 0.095, 0.02]), mesh(ballG(0.014, 10), k.black, [s * 0.045, 0.125, 0.205])]),
    mesh(ballG(0.017, 10), k.mat('#ff6f9c'), [0, 0.095, 0.243])); } },
  moonboots: { color: '#f2f4f7', build: (k) => { k.main.roughness = 0.6; const grey = k.mat('#8b95a3', { roughness: 0.6 }); return g(sole(k, grey, 0.152, 0.232, 0.06), mesh(ballG(1, 28), k.main, [0, 0.075, 0.035], null, [0.145, 0.12, 0.208]),
    ...[0.12, 0.175, 0.23].map((y, i) => mesh(ring(0.098, 0.036, PI * 2, 28), k.main, [0, y, -0.045], [PI / 2, 0, 0], 1 + i * 0.03)), mesh(rod(0.1, 0.11, 0.2, 28), k.main, [0, 0.16, -0.045]),
    mesh(ring(0.112, 0.016), k.mat('#ff6a2b'), [0, 0.272, -0.045], [PI / 2, 0, 0]), ...[-0.12, -0.03, 0.06, 0.15].map((z) => mesh(boxG(0.25, 0.03, 0.035, 0.008), k.mat('#5d6673'), [0, 0.014, z + 0.01]))); } },
  divingboots: { color: '#6b4426', build: (k) => { k.main.roughness = 0.7; const lead = k.mat('#77818c', { metalness: 0.4, roughness: 0.45 }), brass = k.mat('#e3b04b', { metalness: 0.5, roughness: 0.28 }); return g(sole(k, lead, 0.155, 0.235, 0.075), g2([0, 0.03, 0], upper(k.main, 0.16)),
    mesh(ballG(1, 28), brass, [0, 0.075, 0.145], null, [0.131, 0.092, 0.115]),
    ...[[0.15, 0.108], [0.225, 0.1]].map(([y, r2]) => g(mesh(ring(r2, 0.013), k.leather, [0, y, -0.05], [PI / 2, 0, 0]), mesh(boxG(0.04, 0.036, 0.02, 0.006), brass, [0, y, -0.05 + r2 + 0.006])))); } },
  fins: { color: '#12a5bf', build: (k) => { const dark = k.mat('#20242c', { roughness: 0.6 }); return g(upper(dark, 0.05), sole(k, dark, 0.128, 0.2, 0.04),
    mesh(flat([[-0.088, 0], [0.088, 0], [0.13, -0.43], [0.095, -0.475], [0.035, -0.45], [0, -0.475], [-0.035, -0.45], [-0.095, -0.475], [-0.13, -0.43]], 0.012, 0.008), k.main, [0, 0.036, 0.1], [-PI / 2 - 0.05, 0, 0]),
    ...[-1, 1].map((s) => mesh(rod(0.013, 0.016, 0.42, 10), dark, [s * 0.098, 0.046, 0.3], [PI / 2 - 0.05, 0, 0], null)).map((m, i) => { m.rotation.z = (i ? -1 : 1) * 0.09; return m; }), mesh(ring(0.101, 0.012), k.main, [0, 0.14, -0.05], [PI / 2, 0, 0])); } },
};
function g2(pos, ...kids) { const x = g(...kids); x.position.set(...pos); return x; }

// ---------- gloves ----------

const cuff = (mat, r = 0.095, h = 0.07) => mesh(rod(r * 1.12, r, h, 28), mat, [0, 0.11, 0]);
export const GLOVES = {
  mittens: { color: '#e5392f', build: (k) => { k.main.roughness = 0.9; return g(mesh(ballG(1), k.main, [0, -0.015, 0], null, [0.12, 0.14, 0.115]),
    mesh(new THREE.CapsuleGeometry(0.038, 0.05, 6, 14), k.main, [0, 0.0, 0.115], [0.75, 0, 0]), mesh(ring(0.088, 0.032), k.white, [0, 0.1, 0], [PI / 2, 0, 0])); } },
  boxing: { color: '#d92525', build: (k) => { k.main.roughness = 0.2; return g(mesh(ballG(1), k.main, [0, -0.045, 0.01], null, [0.165, 0.165, 0.16]),
    mesh(new THREE.CapsuleGeometry(0.05, 0.07, 6, 16), k.main, [0, 0.0, 0.14], [0.35, 0, 0]), cuff(k.white, 0.1, 0.09)); } },
  cartoon: { color: '#ffffff', build: (k) => g(mesh(ballG(1), k.main, null, null, [0.115, 0.12, 0.11]),
    ...[-0.062, 0, 0.062].map((z) => mesh(new THREE.CapsuleGeometry(0.036, 0.055, 6, 14), k.main, [0, -0.115, z], [-z * 5, 0, 0])),
    mesh(new THREE.CapsuleGeometry(0.036, 0.045, 6, 14), k.main, [0, -0.015, 0.12], [0.85, 0, 0]), mesh(ring(0.082, 0.028), k.main, [0, 0.105, 0], [PI / 2, 0, 0])) },
  claws: { color: '#4b4f5c', build: (k) => g(mesh(ballG(1), k.main, null, null, [0.125, 0.125, 0.12]), cuff(k.main),
    ...[-0.07, 0, 0.07].map((z) => mesh(spike(0.024, 0.17, 12), k.white, [0, -0.17, z], [PI - z * 4, 0, 0]))) },
  robot: { color: '#cfd6dd', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.3; return g(mesh(boxG(0.2, 0.17, 0.2, 0.03), k.main, [0, 0.01, 0]),
    ...[-1, 1].map((s) => mesh(ring(0.075, 0.026, PI * 0.8, 20), k.steel, [0, -0.13, 0], [0, PI / 2, s > 0 ? -0.45 : PI - 0.35 + 0.8])), cuff(k.steel, 0.075, 0.08)); } },
  super: { color: '#2b62d9', build: (k) => g(mesh(ballG(1), k.main, null, null, [0.12, 0.125, 0.115]), mesh(rod(0.135, 0.085, 0.17, 28, 1), k.main, [0, 0.16, 0]),
    mesh(ring(0.135, 0.014), k.gold, [0, 0.245, 0], [PI / 2, 0, 0]), mesh(ring(0.088, 0.014), k.gold, [0, 0.085, 0], [PI / 2, 0, 0])) },
  space: { color: '#f2f4f7', build: (k) => { k.main.roughness = 0.6; return g(mesh(ballG(1), k.main, null, null, [0.122, 0.122, 0.118]),
    ...[-0.064, 0, 0.064].map((z) => g(mesh(new THREE.CapsuleGeometry(0.038, 0.045, 6, 14), k.main, [0, -0.105, z], [-z * 5, 0, 0]), mesh(ballG(0.0385, 14), k.mat('#8b95a3', { roughness: 0.6 }), [0, -0.132, z * 1.13], null, [1, 0.72, 1]))),
    mesh(new THREE.CapsuleGeometry(0.038, 0.04, 6, 14), k.main, [0, -0.015, 0.12], [0.85, 0, 0]), mesh(rod(0.108, 0.1, 0.05, 28), k.mat('#ff6a2b'), [0, 0.105, 0]), mesh(ring(0.106, 0.014), k.steel, [0, 0.135, 0], [PI / 2, 0, 0])); } },
  diver: { color: '#8a5a34', build: (k) => { k.main.roughness = 0.75; return g(mesh(ballG(1), k.main, null, null, [0.12, 0.125, 0.115]),
    ...[-0.05, 0.05].map((z) => mesh(new THREE.CapsuleGeometry(0.046, 0.05, 6, 14), k.main, [0, -0.11, z], [-z * 4, 0, 0])), mesh(new THREE.CapsuleGeometry(0.04, 0.045, 6, 14), k.main, [0, -0.015, 0.12], [0.85, 0, 0]),
    mesh(rod(0.12, 0.092, 0.11, 28), k.main, [0, 0.13, 0]), mesh(ring(0.12, 0.013), k.mat('#e3b04b', { metalness: 0.5, roughness: 0.28 }), [0, 0.185, 0], [PI / 2, 0, 0])); } },
};

// ---------- weapons ----------

const grip = (k, len = 0.2, y = 0) => mesh(rod(0.026, 0.028, len, 16), k.leather, [0, y, 0]);
/** A real cannon: an iron barrel on a wooden cart with two big wheels. */
function cannon(k) {
  k.main.metalness = 0.4; k.main.roughness = 0.38;
  const iron = k.mat(k.shadeOf(k.main.color.getHSL({}).l < 0.25 ? 0.22 : -0.3), { metalness: 0.4, roughness: 0.4 });
  const barrel = g(
    mesh(spun([[0, -0.42], [0.032, -0.41], [0.045, -0.385], [0.03, -0.35], [0.05, -0.335], [0.125, -0.32], [0.152, -0.27], [0.15, -0.1], [0.128, 0.05], [0.112, 0.4], [0.128, 0.44], [0.145, 0.475], [0.145, 0.53], [0.088, 0.53], [0.085, 0.4], [0, 0.4]], 40), k.main),
    ...[[-0.27, 0.153], [-0.06, 0.148], [0.12, 0.125]].map(([y, r]) => mesh(ring(r, 0.016), iron, [0, y, 0], [PI / 2, 0, 0])),
    mesh(rod(0.084, 0.084, 0.01, 24), k.black, [0, 0.42, 0]),
    mesh(rod(0.012, 0.012, 0.06, 10), k.mat('#e8dcc0'), [0, -0.23, 0.17], [PI / 2, 0, 0]));
  barrel.position.set(0, 0.42, 0.06);
  barrel.rotation.x = PI / 2 - 0.2;                 // tipped up a little
  const wheel = (s) => {
    const w = g(mesh(ring(0.225, 0.03, PI * 2, 36), k.wood, null, [0, PI / 2, 0]), mesh(ring(0.25, 0.012, PI * 2, 36), k.steel, null, [0, PI / 2, 0], [1, 1, 2.2]),
      ...Array.from({ length: 5 }, (_, i) => mesh(boxG(0.03, 0.44, 0.032, 0.006), k.wood, null, [i * PI / 5, 0, 0])),
      mesh(rod(0.055, 0.055, 0.085, 20), k.wood, null, [0, 0, PI / 2]), mesh(rod(0.03, 0.03, 0.1, 16), k.gold, null, [0, 0, PI / 2]));
    w.position.set(s * 0.23, 0.258, 0.06);
    w.name = 'wheel';
    return w;
  };
  return g(barrel, wheel(1), wheel(-1), mesh(rod(0.026, 0.026, 0.46, 14), k.steel, [0, 0.258, 0.06], [0, 0, PI / 2]),
    ...[-1, 1].map((s) => mesh(flat([[0.24, 0.3], [0.24, 0.42], [0.02, 0.45], [-0.12, 0.34], [-0.62, 0.075], [-0.62, 0.005], [-0.5, 0.005], [-0.06, 0.2]], 0.035, 0.008), k.wood, [s * 0.15, 0, 0.0], [0, -PI / 2, 0])),
    mesh(boxG(0.3, 0.05, 0.05, 0.01), k.wood, [0, 0.04, -0.56]), mesh(boxG(0.28, 0.05, 0.07, 0.01), k.wood, [0, 0.25, -0.17]));
}

export const WEAPONS = {
  bigcannon: { color: '#2b2e37', hold: 'roll', build: cannon },
  sword: { color: '#2f6fe0', hold: 'up', build: (k) => g(grip(k), mesh(ballG(0.04), k.main, [0, -0.125, 0]), mesh(boxG(0.3, 0.05, 0.065, 0.018), k.main, [0, 0.12, 0]),
    mesh(flat([[-0.055, 0], [0.055, 0], [0.05, 0.62], [0, 0.76], [-0.05, 0.62]], 0.012, 0.012), k.metal, [0, 0.15, 0]), mesh(boxG(0.018, 0.5, 0.042, 0.005), k.steel, [0, 0.43, 0])) },
  laser: { color: '#39e25a', hold: 'up', build: (k) => { k.main.emissive.set(k.color); k.main.emissiveIntensity = 1.7; return g(mesh(rod(0.032, 0.034, 0.26, 20), k.metal), mesh(ring(0.033, 0.01), k.black, [0, 0.06, 0], [PI / 2, 0, 0]),
    mesh(ring(0.034, 0.01), k.black, [0, -0.06, 0], [PI / 2, 0, 0]), mesh(rod(0.042, 0.034, 0.05, 20), k.steel, [0, 0.14, 0]), mesh(new THREE.CapsuleGeometry(0.03, 0.78, 8, 16), k.main, [0, 0.58, 0])); } },
  axe: { color: '#c9302c', hold: 'up', build: (k) => g(mesh(rod(0.026, 0.03, 0.86, 16), k.wood, [0, 0.22, 0]), mesh(ring(0.031, 0.014), k.main, [0, -0.16, 0], [PI / 2, 0, 0]),
    ...[-1, 1].map((s) => mesh(flat([[0, -0.06], [0.12, -0.14], [0.21, -0.17], [0.245, 0], [0.21, 0.17], [0.12, 0.14], [0, 0.06]], 0.02, 0.012), k.metal, [0, 0.52, 0], [0, s < 0 ? PI : 0, 0])),
    mesh(rod(0.05, 0.05, 0.15, 18), k.main, [0, 0.52, 0]), mesh(spike(0.04, 0.1), k.main, [0, 0.69, 0])) },
  hammer: { color: '#8a94a0', hold: 'up', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.35; return g(mesh(rod(0.03, 0.034, 0.66, 16), k.wood, [0, 0.14, 0]), mesh(ring(0.034, 0.013), k.gold, [0, -0.17, 0], [PI / 2, 0, 0]),
    mesh(rod(0.13, 0.13, 0.36, 28), k.main, [0, 0.54, 0], [0, 0, PI / 2]), ...[-1, 1].map((s) => mesh(rod(0.145, 0.145, 0.05, 28), k.gold, [s * 0.15, 0.54, 0], [0, 0, PI / 2]))); } },
  spear: { color: '#e5392f', hold: 'up', build: (k) => g(mesh(rod(0.022, 0.022, 1.35, 14), k.wood, [0, 0.12, 0]), mesh(flat([[0, 0.26], [-0.062, 0.07], [-0.022, 0], [0.022, 0], [0.062, 0.07]], 0.012, 0.01), k.metal, [0, 0.8, 0]),
    mesh(rod(0.032, 0.03, 0.09, 16), k.main, [0, 0.77, 0]), ...[0, 1, 2].map((i) => mesh(spike(0.022, 0.13, 10), k.main, [Math.cos(i * 2.1) * 0.03, 0.67, Math.sin(i * 2.1) * 0.03], [PI, 0, 0]))) },
  trident: { color: '#f2b933', hold: 'up', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.3; return g(mesh(rod(0.024, 0.024, 1.15, 14), k.main, [0, 0.04, 0]), mesh(tube([[-0.13, 0.86, 0], [-0.13, 0.7, 0], [0, 0.6, 0], [0.13, 0.7, 0], [0.13, 0.86, 0]], 0.02), k.main), mesh(rod(0.02, 0.02, 0.3, 12), k.main, [0, 0.74, 0]),
    ...[[-0.13, 0.9], [0, 0.94], [0.13, 0.9]].map(([x, y]) => mesh(spike(0.036, 0.12, 14), k.main, [x, y, 0]))); } },
  bow: { color: '#a5622a', hold: 'bow', build: (k) => g(mesh(tube([[0, -0.52, -0.16], [0, -0.42, 0.0], [0, -0.16, 0.05], [0, 0, 0.0], [0, 0.16, 0.05], [0, 0.42, 0.0], [0, 0.52, -0.16]], 0.022, 40), k.main), mesh(rod(0.034, 0.034, 0.14, 16), k.leather),
    mesh(rod(0.004, 0.004, 1.04, 6), k.white, [0, 0, -0.16]), mesh(rod(0.009, 0.009, 0.6, 8), k.wood, [0, 0.03, 0.12], [PI / 2, 0, 0]), mesh(spike(0.026, 0.07, 12), k.metal, [0, 0.03, 0.45], [PI / 2, 0, 0]),
    ...[0, PI / 2].map((a) => mesh(boxG(0.06, 0.004, 0.09, 0.001), k.mat('#e5392f'), [0, 0.03, -0.13], [0, 0, a]))) },
  shield: { color: '#2f6fe0', hold: 'shield', build: (k) => g(mesh(flat([[-0.26, 0.24], [0, 0.31], [0.26, 0.24], [0.25, -0.06], [0.14, -0.27], [0, -0.38], [-0.14, -0.27], [-0.25, -0.06]], 0.03, 0.02), k.metal, [0, 0, 0.1]),
    mesh(flat([[-0.215, 0.2], [0, 0.26], [0.215, 0.2], [0.205, -0.05], [0.115, -0.235], [0, -0.325], [-0.115, -0.235], [-0.205, -0.05]], 0.03, 0.012), k.main, [0, 0, 0.12]),
    mesh(flat(starPoints(5, 0.13, 0.056), 0.02, 0.01), k.gold, [0, -0.01, 0.15])) },
  blaster: { color: '#8b3fe0', hold: 'aim', build: (k) => g(mesh(boxG(0.065, 0.17, 0.08, 0.018), k.steel, [0, -0.02, 0], [0.2, 0, 0]), mesh(new THREE.CapsuleGeometry(0.07, 0.2, 8, 20), k.main, [0, 0.1, 0.1], [PI / 2, 0, 0]),
    ...[0.24, 0.29, 0.34].map((z, i) => mesh(ring(0.05 - i * 0.008, 0.014), k.mat('#ffcf33'), [0, 0.1, z])), mesh(rod(0.022, 0.03, 0.2, 16), k.steel, [0, 0.1, 0.3], [PI / 2, 0, 0]), mesh(ballG(0.036), k.glow('#ff5a36'), [0, 0.1, 0.42]),
    mesh(flat([[0, 0], [-0.09, 0.09], [0.05, 0.02]], 0.015, 0.006), k.mat('#ffcf33'), [0, 0.165, 0.02], [0, PI / 2, 0])) },
  cannon: { color: '#3f7d4e', hold: 'aim', build: (k) => g(mesh(boxG(0.07, 0.15, 0.08, 0.018), k.steel, [0, -0.01, 0]), mesh(rod(0.115, 0.115, 0.62, 28), k.main, [0, 0.16, 0.12], [PI / 2, 0, 0]), mesh(ring(0.115, 0.032), k.steel, [0, 0.16, 0.43]), mesh(rod(0.09, 0.09, 0.01, 24), k.black, [0, 0.16, 0.436], [PI / 2, 0, 0]),
    mesh(ring(0.117, 0.016), k.mat('#ffcf33'), [0, 0.16, 0.2]), mesh(ring(0.117, 0.016), k.mat('#ffcf33'), [0, 0.16, 0.05]), mesh(domeG(0.115), k.main, [0, 0.16, -0.19], [-PI / 2, 0, 0]), mesh(rod(0.02, 0.02, 0.1, 12), k.black, [0, 0.31, 0.1]), mesh(rod(0.026, 0.026, 0.12, 14), k.steel, [0, 0.35, 0.1], [PI / 2, 0, 0])) },
  wand: { color: '#ffcf33', hold: 'up', build: (k) => { k.main.emissive.set(k.color); k.main.emissiveIntensity = 0.5; return g(mesh(rod(0.017, 0.024, 0.56, 14), k.black, [0, 0.16, 0]), mesh(rod(0.0185, 0.0185, 0.07, 14), k.white, [0, 0.41, 0]), mesh(flat(starPoints(5, 0.13, 0.06), 0.03, 0.014), k.main, [0, 0.54, 0])); } },
  bomb: { color: '#23252d', hold: 'up', build: (k) => { k.main.roughness = 0.2; return g(mesh(ballG(0.17), k.main, [0, 0.17, 0]), mesh(rod(0.05, 0.05, 0.05, 18), k.steel, [0, 0.345, 0]), mesh(tube([[0, 0.36, 0], [0.01, 0.42, 0], [0.05, 0.46, 0], [0.1, 0.46, 0]], 0.012), k.mat('#e8dcc0')),
    mesh(flat(starPoints(8, 0.06, 0.026), 0.012, 0.005), k.glow('#ffb01f', 2), [0.115, 0.465, 0])); } },
};

// ---------- decorations ----------

const curl = (k, x, y, z, r = 0.1) => mesh(ballG(r, 18), k.main, [x, y, z]);
// Hats and hair are made for a head about 0.37 across from its middle; y = 0 is the top of the head.
const HEAD = 0.37;
const cap = (mat, part = 0.42, r = HEAD * 1.06, y = -HEAD) => mesh(domeG(r, part, 36), mat, [0, y, 0], null, [1.02, 1, 1]);

/**
 * A beard that hugs the face, whatever shape the face is. It is a band of hair
 * that runs from one ear, under the mouth, to the other ear, and hangs down in
 * the middle. Every point has a place on the face (x, y), sticks out by `lift`
 * and hangs down by `drop`; userData.bend works out where that is on this face.
 */
function beard(k, { wide, up, chin, thick, hang, locks, point = 1 }) {
  k.main.roughness = 0.95;
  k.main.side = THREE.DoubleSide;
  const across = up ? 88 : 40, front = 10, back = 4, ringSize = front + back;
  const flatPoints = [], index = [];
  const goatee = !up;
  for (let i = 0; i <= across; i++) {
    const t = i / across * 2 - 1, s = Math.abs(t), side = Math.sign(t) || 1;
    // The middle of the band: a big smile under the mouth, then straight up the cheeks.
    const cheek = goatee ? 0 : Math.max(0, (s - 0.66) / 0.34), a = goatee ? 0 : Math.min(1, s / 0.66) * PI / 2;
    const x = goatee ? t * wide : side * (Math.sin(a) * wide + cheek * 0.015), y = goatee ? -0.05 : 0.085 - Math.cos(a) * 0.175 + cheek * up;
    const outX = goatee ? 0 : side * Math.sin(a), outY = goatee ? -1 : -Math.cos(a);
    const mid = goatee ? Math.sqrt(Math.max(0, 1 - t * t)) : Math.cos(a) ** point;      // 1 at the chin, 0 at the cheeks
    const end = goatee ? mid : Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.86) / 0.14) ** 2));
    const lock = Math.abs(Math.cos(t * locks * PI / 2));                             // the tips of the locks
    const w = (goatee ? chin : 0.055 + (chin - 0.055) * Math.cos(a)) * end + 0.002;
    const h = thick * (0.45 + 0.55 * mid) * end * (0.78 + 0.22 * lock);
    const d = hang * mid * (0.72 + 0.28 * lock);
    for (let j = 0; j < ringSize; j++) {
      const f = j <= front ? j / front : 1 - (j - front) / back;
      const over = j <= front ? Math.sin(Math.min(1, f * 1.25 + 0.04) * PI * 0.62) * (1 - 0.35 * f * mid) : 0;
      const r = (f * 2 - 1) * w;
      flatPoints.push(x + outX * r, y + outY * r, h * over + 0.004, d * f * f);
    }
    if (i) for (let j = 0; j < ringSize; j++) {
      const p = (i - 1) * ringSize, q = i * ringSize, n = (j + 1) % ringSize;
      index.push(p + j, p + n, q + n, p + j, q + n, q + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(flatPoints.length / 4 * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(index);
  const hair = mesh(geo, k.main), group = g(hair);
  hair.receiveShadow = true;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  group.userData.bend = (wrap, size, turn = 0, room = Infinity) => {
    const dx = Math.sin(turn), dy = -Math.cos(turn), fit = Math.min(1, room / (hang * size + 0.001));   // short characters: stop above the ground
    for (let i = 0; i < flatPoints.length; i += 4) {
      const x = flatPoints[i] * size, y = flatPoints[i + 1] * size, lift = flatPoints[i + 2] * size, drop = flatPoints[i + 3] * size * fit;
      wrap(x, y, lift, a);
      if (drop) {
        // Hang straight down, but lie on a tummy that sticks out further.
        a.x = a.x * (1 - 0.3 * drop / (hang * size) * (point - 0.6)) + dx * drop; a.y += dy * drop; a.z += drop * 0.1;
        wrap(x, y - drop, lift, b);
        if (b.z > a.z) a.copy(b);
      }
      a.toArray(pos, i / 4 * 3);
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  };
  return group;
}

// hair: how far it reaches from the middle of the head, so that a helmet can fit around it.
export const DECOS = {
  crown: { on: 'hat', stand: 'top', color: '#f7c02e', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.25; k.main.side = THREE.DoubleSide; return g(
    mesh(new THREE.CylinderGeometry(0.235, 0.215, 0.1, 40, 1, true), k.main, [0, 0.0, 0]), mesh(ring(0.217, 0.02), k.main, [0, -0.05, 0], [PI / 2, 0, 0]),
    ...Array.from({ length: 8 }, (_, i) => { const a = i * PI / 4; return g(mesh(spike(0.062, 0.17, 4), k.main, [Math.sin(a) * 0.232, 0.12, Math.cos(a) * 0.232], [0, a + PI / 4, 0]), mesh(ballG(0.024, 12), i % 2 ? k.mat('#e5392f') : k.mat('#2f7fe0'), [Math.sin(a) * 0.236, 0.0, Math.cos(a) * 0.236]), mesh(ballG(0.02, 10), k.main, [Math.sin(a) * 0.232, 0.21, Math.cos(a) * 0.232])); })); } },
  tophat: { on: 'hat', stand: 'top', color: '#22232b', build: (k) => g(mesh(spun([[0.205, -0.04], [0.205, 0.0], [0.235, 0.36], [0.225, 0.38], [0, 0.38]]), k.main), mesh(rod(0.345, 0.345, 0.025, 40), k.main, [0, -0.045, 0]), mesh(rod(0.216, 0.212, 0.075, 36), k.mat('#c9302c'), [0, 0.015, 0])) },
  wizard: { on: 'hat', stand: 'top', color: '#4a35b5', build: (k) => g(mesh(spun([[0.4, -0.075], [0.41, -0.06], [0.26, -0.03], [0.225, 0.02], [0.15, 0.24], [0.085, 0.42], [0, 0.6]]), k.main), mesh(ring(0.23, 0.024), k.gold, [0, 0.01, 0], [PI / 2, 0, 0]),
    ...[[0.3, 0.13, 0.185], [-0.7, 0.21, 0.155], [1.5, 0.27, 0.13], [2.7, 0.14, 0.18], [4.1, 0.2, 0.155]].map(([a, y, r]) => mesh(flat(starPoints(5, 0.045, 0.019), 0.006, 0.004), k.glow('#ffd84a', 0.5), [Math.sin(a) * (r + 0.012), y, Math.cos(a) * (r + 0.012)], [-0.35, a, 0, 'YXZ']))) },
  cowboy: { on: 'hat', stand: 'top', color: '#9a6232', build: (k) => { const brim = new THREE.CylinderGeometry(0.44, 0.44, 0.02, 48, 6); const p = brim.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + Math.abs(x) ** 2.4 * 1.15); p.setX(i, x * 0.86); } brim.computeVertexNormals();
    return g(mesh(brim, k.main, [0, -0.055, 0]), mesh(spun([[0.23, -0.05], [0.22, 0.02], [0.19, 0.19], [0.15, 0.235], [0.07, 0.225], [0, 0.21]]), k.main, null, null, [0.9, 1, 1.1]), mesh(ring(0.222, 0.02), k.leather, [0, -0.02, 0], [PI / 2, 0, 0], [0.92, 1.12, 1])); } },
  cap: { on: 'hat', stand: 'top', color: '#2f6fe0', build: (k) => g(cap(k.main, 0.4), mesh(rod(1, 1, 1, 36), k.main, [0, -0.27, 0.37], [0.12, 0, 0], [0.24, 0.022, 0.2]), mesh(ballG(0.026), k.white, [0, 0.022, 0])) },
  party: { on: 'hat', stand: 'top', color: '#ff4fa0', build: (k) => g(mesh(spike(0.17, 0.42, 36), k.main, [0, 0.16, 0]), ...[0.0, 0.11, 0.22].map((y, i) => mesh(ring(0.163 - (y + 0.05) * 0.405, 0.012), [k.mat('#ffd23a'), k.mat('#35c4e8'), k.mat('#7ee04a')][i], [0, y, 0], [PI / 2, 0, 0])), mesh(ballG(0.05), k.mat('#ffd23a'), [0, 0.385, 0])) },
  knight: { on: 'hat', stand: 'top', color: '#b9c4ce', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.28; return g(cap(k.main, 0.5, HEAD * 1.09), mesh(ring(HEAD * 1.09, 0.026), k.main, [0, -HEAD, 0], [PI / 2, 0, 0], [1.02, 1, 1]), mesh(boxG(0.05, 0.27, 0.03, 0.008), k.main, [0, -0.46, 0.415]), mesh(tube([[0, 0.02, 0.2], [0, 0.13, 0.05], [0, 0.12, -0.16], [0, -0.03, -0.34], [0, -0.2, -0.45]], 0.055), k.mat('#e5392f'))); } },
  viking: { on: 'hat', stand: 'top', color: '#8d99a5', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.32; return g(cap(k.main, 0.42), mesh(ring(HEAD * 1.035, 0.03), k.gold, [0, -0.265, 0], [PI / 2, 0, 0]), ...[-1, 1].map((s) => g(mesh(tube([[s * 0.33, -0.17, 0], [s * 0.46, -0.13, 0], [s * 0.54, 0.0, 0], [s * 0.53, 0.09, 0]], 0.055), k.mat('#f4ead2')), mesh(spike(0.055, 0.17, 16), k.mat('#f4ead2'), [s * 0.518, 0.17, 0], [0, 0, s * 0.12])))); } },
  santa: { on: 'hat', stand: 'top', color: '#d9252b', build: (k) => g(mesh(spun([[0.33, -0.13], [0.29, 0.03], [0.2, 0.17], [0.11, 0.28], [0, 0.34]]), k.main), mesh(tube([[0, 0.27, 0], [0.09, 0.33, 0], [0.24, 0.26, 0], [0.33, 0.1, 0]], 0.06), k.main), mesh(ring(0.32, 0.062), k.mat('#ffffff', { roughness: 1 }), [0, -0.13, 0], [PI / 2, 0, 0]), mesh(ballG(0.08), k.mat('#ffffff', { roughness: 1 }), [0.34, 0.05, 0])) },
  halo: { on: 'hat', stand: 'top', color: '#ffd84a', build: (k) => { k.main.emissive.set(k.color); k.main.emissiveIntensity = 0.9; return g(mesh(ring(0.2, 0.028, PI * 2, 48), k.main, [0, 0.2, 0], [PI / 2 - 0.12, 0, 0])); } },
  spikyhair: { on: 'hat', hair: 0.575, stand: 'top', color: '#f0c419', build: (k) => g(cap(k.main, 0.4, HEAD * 1.05), ...Array.from({ length: 19 }, (_, i) => { const t = Math.sqrt(i / 19) * 1.15, a = i * 2.4; const d = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]; const m = mesh(spike(0.085, 0.27, 12), k.main, [d[0] * 0.44, d[1] * 0.44 - HEAD, d[2] * 0.44]); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d)); return m; })) },
  curlyhair: { on: 'hat', hair: 0.495, stand: 'top', color: '#6b3a1c', build: (k) => { k.main.roughness = 0.85; return g(...Array.from({ length: 34 }, (_, i) => { const t = 0.12 + Math.sqrt(i / 34) * 1.5, a = i * 2.4; const x = Math.sin(t) * Math.cos(a), y = Math.cos(t), z = Math.sin(t) * Math.sin(a); return z > 0.62 && y < 0.55 ? null : curl(k, x * 0.375, y * 0.385 - HEAD, z * 0.365, 0.105); })); } },
  longhair: { on: 'hat', hair: 0.44, long: true, stand: 'top', color: '#8a4a1f', build: (k) => { k.main.roughness = 0.6; return g(cap(k.main, 0.42, HEAD * 1.08), mesh(ballG(1, 28), k.main, [0, -0.55, -0.2], null, [0.375, 0.5, 0.24]), ...[-1, 1].map((s) => mesh(new THREE.CapsuleGeometry(0.075, 0.42, 8, 18), k.main, [s * 0.35, -0.5, 0.02], [0, 0, s * 0.06]))); } },
  mohawk: { on: 'hat', stand: 'top', color: '#39d353', build: (k) => g(...Array.from({ length: 9 }, (_, i) => { const t = -0.75 + i * 0.26; const m = mesh(spike(0.075, 0.33 - Math.abs(i - 3.5) * 0.02, 4), k.main, [0, Math.cos(t) * 0.46 - HEAD, -Math.sin(t) * 0.46], null, [0.6, 1, 1]); m.rotation.x = -t; return m; })) },
  horns: { on: 'hat', stand: 'top', color: '#f2e6c8', build: (k) => g(...[-1, 1].map((s) => g(mesh(tube([[s * 0.17, -0.09, 0], [s * 0.26, 0.05, 0], [s * 0.29, 0.17, 0.02]], 0.06), k.main), mesh(spike(0.06, 0.2, 18), k.main, [s * 0.288, 0.255, 0.028], [0.1, 0, s * 0.12])))) },
  bunnyears: { on: 'hat', stand: 'top', color: '#f6f2ee', build: (k) => { k.main.roughness = 0.9; return g(...[-1, 1].map((s) => { const e = g(mesh(ballG(1, 22), k.main, [0, 0.24, 0], null, [0.075, 0.3, 0.045]), mesh(ballG(1, 20), k.mat('#ff9dba'), [0, 0.24, 0.022], null, [0.045, 0.235, 0.034])); e.position.set(s * 0.14, -0.06, 0); e.rotation.z = -s * 0.2; return e; })); } },
  catears: { on: 'hat', stand: 'top', color: '#ff9a3c', build: (k) => g(...[-1, 1].map((s) => { const e = g(mesh(spike(0.115, 0.22, 24), k.main, [0, 0.09, 0], null, [1, 1, 0.55]), mesh(spike(0.07, 0.145, 20), k.mat('#ffb3c4'), [0, 0.07, 0.036], null, [1, 1, 0.5])); e.position.set(s * 0.21, -0.09, 0); e.rotation.z = -s * 0.42; return e; })) },
  antennae: { on: 'hat', stand: 'top', color: '#7ee04a', build: (k) => g(...[-1, 1].map((s) => g(mesh(tube([[s * 0.09, -0.04, 0], [s * 0.11, 0.12, 0.02], [s * 0.2, 0.26, 0.05]], 0.014), k.black), mesh(ballG(0.055), k.main, [s * 0.2, 0.28, 0.05])))) },
  glasses: { on: 'eyes', stand: 'face', color: '#1b1b20', build: (k) => g(...[-1, 1].map((s) => g(mesh(ring(0.105, 0.016), k.main, [s * 0.135, 0, 0.1]), mesh(rod(0.1, 0.1, 0.006, 28), k.mat('#bfe6ff', { transparent: true, opacity: 0.35, roughness: 0.05 }), [s * 0.135, 0, 0.1], [PI / 2, 0, 0]), mesh(rod(0.01, 0.01, 0.34, 8), k.main, [s * 0.3, 0.02, -0.02], [PI / 2, 0, s * 0.32]))), mesh(rod(0.012, 0.012, 0.07, 10), k.main, [0, 0.015, 0.105], [0, 0, PI / 2])) },
  shades: { on: 'eyes', stand: 'face', color: '#17181d', build: (k) => { k.main.roughness = 0.08; return g(...[-1, 1].map((s) => g(mesh(flat([[-0.115, 0.055], [0.115, 0.055], [0.1, -0.055], [0, -0.085], [-0.095, -0.05]], 0.012, 0.014), k.main, [s * 0.13, 0, 0.095], [0, s * 0.16, 0]), mesh(rod(0.012, 0.012, 0.34, 8), k.main, [s * 0.3, 0.035, -0.04], [PI / 2, 0, s * 0.3]))), mesh(boxG(0.08, 0.026, 0.02, 0.006), k.main, [0, 0.04, 0.1])); } },
  mask: { on: 'eyes', stand: 'face', color: '#d9252b', build: (k) => { const s = new THREE.Shape(); s.moveTo(0, 0.05); s.splineThru([V2(0.14, 0.1), V2(0.31, 0.1), V2(0.27, -0.04), V2(0.13, -0.1), V2(0, -0.035), V2(-0.13, -0.1), V2(-0.27, -0.04), V2(-0.31, 0.1), V2(-0.14, 0.1), V2(0, 0.05)]); for (const x of [-1, 1]) { const o = new THREE.Path(); o.absellipse(x * 0.14, 0.005, 0.075, 0.055, 0, PI * 2); s.holes.push(o); } const geo = new THREE.ShapeGeometry(s, 24); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.035 - p.getX(i) ** 2 * 1.45); geo.computeVertexNormals(); k.main.side = THREE.DoubleSide; return g(mesh(geo, k.main)); } },
  moustache: { on: 'lip', stand: 'face', color: '#4a2a14', build: (k) => g(...[-1, 1].map((s) => g(mesh(tube([[s * 0.01, 0, 0.03], [s * 0.07, -0.018, 0.035], [s * 0.14, -0.005, 0.012], [s * 0.18, 0.045, -0.015]], 0.028), k.main), mesh(ballG(0.0285, 14), k.main, [s * 0.18, 0.045, -0.015])))) },
  beard: { on: 'chin', stand: 'face', color: '#6b3a1c', build: (k) => beard(k, { wide: 0.3, up: 0.33, chin: 0.115, thick: 0.085, hang: 0.15, locks: 9 }) },
  longbeard: { on: 'chin', stand: 'face', color: '#f1eee8', build: (k) => beard(k, { wide: 0.285, up: 0.3, chin: 0.12, thick: 0.095, hang: 0.52, locks: 7, point: 1.5 }) },
  goatee: { on: 'chin', stand: 'face', color: '#2a2320', build: (k) => beard(k, { wide: 0.085, up: 0, chin: 0.075, thick: 0.07, hang: 0.2, locks: 3, point: 1.3 }) },
  bowtie: { on: 'neck', stand: 'face', color: '#e5392f', build: (k) => g(...[-1, 1].map((s) => mesh(spike(0.075, 0.13, 20), k.main, [s * 0.07, 0, 0.02], [0, 0, s * PI / 2], [1, 1, 0.5])), mesh(ballG(0.034), k.mat(k.shadeOf(-0.25)), [0, 0, 0.03])) },
  medal: { on: 'chest', stand: 'face', color: '#f7c02e', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.28; return g(mesh(flat([[-0.05, 0.13], [0.05, 0.13], [0.035, 0.02], [-0.035, 0.02]], 0.008, 0.004), k.mat('#2f6fe0'), [0, 0, 0.012]), mesh(rod(0.066, 0.066, 0.02, 32), k.main, [0, -0.025, 0.02], [PI / 2, 0, 0]), mesh(flat(starPoints(5, 0.045, 0.02), 0.008, 0.004), k.mat(k.shadeOf(-0.2)), [0, -0.025, 0.034])); } },
  badge: { on: 'chest', stand: 'face', color: '#f7c02e', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.28; return g(mesh(flat(starPoints(6, 0.105, 0.058), 0.012, 0.01), k.main, [0, 0, 0.014]), mesh(ballG(0.03), k.mat(k.shadeOf(-0.2)), [0, 0, 0.024], null, [1, 1, 0.4])); } },
  cape: { on: 'back', stand: 'back', color: '#d9252b', build: (k) => { const geo = new THREE.PlaneGeometry(1, 1, 24, 18); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = 0.5 - p.getY(i); const w = 0.52 + t * 0.46; p.setXYZ(i, x * w, 0.17 - t * 0.86, 0.035 + t * 0.2 + Math.cos(x * PI * 6) * 0.03 * t - x * x * 0.34 * (1 - t * 0.55)); } geo.computeVertexNormals(); k.main.side = THREE.DoubleSide; k.main.roughness = 0.7; return g(mesh(geo, k.main), ...[-1, 1].map((s) => mesh(ballG(0.038), k.gold, [s * 0.25, 0.17, -0.03]))); } },
  wings: { on: 'back', stand: 'back', color: '#ffffff', build: (k) => g(...[-1, 1].map((s) => { const w = g(...Array.from({ length: 7 }, (_, i) => mesh(ballG(1, 18), k.main, [0.17 + i * 0.045, 0.2 - i * 0.075, 0.03 + i * 0.004], [0, 0, 0.85 - i * 0.2], [0.27 - i * 0.017, 0.062, 0.028]))); w.scale.x = s; w.rotation.y = -s * 0.35; w.name = s > 0 ? 'wingL' : 'wingR'; return w; })) },
  batwings: { on: 'back', stand: 'back', color: '#3a2352', build: (k) => g(...[-1, 1].map((s) => { const w = g(mesh(flat([[0, -0.08], [0.02, 0.12], [0.22, 0.34], [0.56, 0.36], [0.5, 0.14], [0.52, -0.08], [0.36, 0.0], [0.3, -0.18], [0.18, -0.06]], 0.012, 0.008), k.main, [0, 0, 0.04]), mesh(tube([[0.01, 0.06, 0.055], [0.22, 0.34, 0.055], [0.57, 0.37, 0.055]], 0.018), k.mat(k.shadeOf(0.3)))); w.scale.x = s; w.rotation.y = -s * 0.35; w.name = s > 0 ? 'wingL' : 'wingR'; return w; })) },
  tail: { on: 'low', stand: 'back', color: '#e5392f', build: (k) => g(mesh(tube([[0, 0, 0], [0, -0.05, 0.16], [0, 0.03, 0.32], [0, 0.2, 0.38], [0, 0.34, 0.33]], 0.032), k.main), mesh(flat([[0, 0.12], [-0.085, -0.02], [0, 0.02], [0.085, -0.02]], 0.02, 0.012), k.main, [0, 0.37, 0.325], [0.25, PI / 2, 0])) },
  spikes: { on: 'spine', stand: 'back', color: '#ffb01f', build: (k) => g(...[0.24, 0.08, -0.08, -0.24].map((y, i) => mesh(spike(0.075 - Math.abs(i - 1.2) * 0.008, 0.2, 4), k.main, [0, y, 0.06 - (y * y) * 0.7], [PI / 2 - y * 0.8, 0, 0], [0.55, 1, 1]))) },
  jetpack: { on: 'back', stand: 'back', color: '#cfd6dd', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.3; return g(mesh(boxG(0.1, 0.28, 0.06, 0.02), k.steel, [0, 0, 0.05]), ...[-1, 1].map((s) => g(mesh(new THREE.CapsuleGeometry(0.088, 0.26, 10, 22), k.main, [s * 0.115, 0, 0.09]), mesh(ring(0.09, 0.013), k.mat('#e5392f'), [s * 0.115, 0.08, 0.09], [PI / 2, 0, 0]), mesh(rod(0.045, 0.07, 0.07, 18), k.black, [s * 0.115, -0.24, 0.09]), mesh(spike(0.055, 0.17, 18), k.glow('#ff9a1f', 1.8), [s * 0.115, -0.35, 0.09], [PI, 0, 0])))); } },
};

export const CATALOG = { eye: EYES, nose: NOSES, shoes: SHOES, gloves: GLOVES, weapon: WEAPONS, deco: DECOS };

/** Builds one thing from the catalog in a colour ('skin' takes the colour underneath). */
export function buildPart(kind, style, color, skin = '#f2b98f') {
  const def = CATALOG[kind][style];
  const chosen = color || def.color;
  const kit = materialKit(chosen === 'skin' ? skin : chosen, skin);
  const group = def.build(kit);
  group.userData.main = kit.main;
  return group;
}

/** Frees the memory of something made with buildPart. */
export function dispose(object) {
  object.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
}
