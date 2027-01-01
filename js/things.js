// Things to put in a scene (trees, a treasure chest, a car...), the wall of
// weapons, and stickers standing up like cardboard cut-outs.
//
// They are built like the things in parts.js: k.main is the part whose colour can
// be changed. They stand on the ground at y = 0 and face z. A person is about 1.6 tall.

import * as THREE from 'three';
import { CATALOG, WEAPONS, buildPart, g, mesh, ballG, domeG, rod, spike, ring, spun, flat, boxG, starPoints, tube } from './parts.js?v=10';
import { lumpy, shining } from './build.js?v=10';
import { stickerPicture } from './stickers.js?v=10';

const { PI, sin, cos } = Math;
const round = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n * PI * 2, i));
const move = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const blob = (r, seed, amount = 0.07) => lumpy(ballG(r, 18), amount, seed);

const wheel = (k, r, w) => g(mesh(rod(r, r, w, 28), k.black, null, [0, 0, PI / 2]), mesh(rod(r * 0.55, r * 0.55, w + 0.02, 20), k.metal, null, [0, 0, PI / 2]), mesh(rod(r * 0.18, r * 0.18, w + 0.05, 12), k.steel, null, [0, 0, PI / 2]));

/** A rocket ship, 3.5 tall. userData.burn (0 to 1) is how hard its engine is burning. */
function buildRocket(k) {
  k.main.roughness = 0.25;
  const shell = k.mat('#f4f7fa', { roughness: 0.28 }), dark = k.mat('#3b434d', { metalness: 0.4, roughness: 0.4 }), glass = k.mat('#4fb9ee', { roughness: 0.05, emissive: '#1c6fa8', emissiveIntensity: 0.35 });
  // How wide the body is, from the engine up to the nose.
  const body = [[0.36, 0.5], [0.47, 0.72], [0.56, 1.05], [0.6, 1.45], [0.585, 1.85], [0.52, 2.25], [0.42, 2.6]];
  const wide = (y) => { let i = 1; while (i < body.length - 1 && body[i][1] < y) i++; const [a, b] = [body[i - 1], body[i]]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); };
  const band = (y, h, m) => mesh(spun([[wide(y) - 0.02, y], [wide(y) + 0.018, y + 0.01], [wide(y + h) + 0.018, y + h - 0.01], [wide(y + h) - 0.02, y + h]], 40), m);
  const porthole = (y, r) => g(mesh(ring(r, r * 0.24), k.gold), mesh(ballG(r, 20), glass, [0, 0, -0.01], null, [1, 1, 0.3]), mesh(ballG(r * 0.2, 10), k.white, [-r * 0.36, r * 0.38, r * 0.26], null, [1, 1, 0.4]));
  const put = (o, y, a, out = 0) => { const r = wide(y) + out; o.position.set(sin(a) * r, y, cos(a) * r); o.rotation.set(0, a, 0); return o; };
  const fin = flat([[0.36, 1.3], [0.62, 1.08], [0.94, 0.62], [1.06, 0.02], [0.9, 0], [0.74, 0.3], [0.36, 0.56]], 0.05, 0.02);
  const fire = (r, m) => { const f = mesh(spun([[0, -1], [r * 0.35, -0.8], [r * 0.8, -0.5], [r, -0.25], [r * 0.8, 0]], 20), m); f.castShadow = false; return f; };
  // Only the far side of the outer flames is drawn, so the hotter ones inside show.
  const far = (color) => Object.assign(shining(color), { side: THREE.BackSide });
  const flames = [fire(0.13, shining('#fffbe0')), fire(0.23, far('#ffd23f')), fire(0.33, far('#ff7a1a'))], jet = g(...flames);
  jet.position.y = 0.34;
  const all = g(mesh(spun([[0, 0.5], ...body, [0, 2.6]], 40), shell),
    mesh(spun([[0.425, 2.58], [0.36, 2.84], [0.25, 3.1], [0.12, 3.31], [0, 3.4]], 40), k.main), mesh(ballG(0.055, 14), k.gold, [0, 3.42, 0]),
    band(2.42, 0.1, k.main), band(0.86, 0.14, k.main), band(1.06, 0.05, k.gold),
    mesh(spun([[0.2, 0.52], [0.24, 0.42], [0.35, 0.25], [0.31, 0.25], [0.2, 0.42]], 32), dark),
    ...round(4, (a) => mesh(fin, k.main, null, [0, a + PI / 4, 0])),
    ...round(4, (a) => mesh(ballG(0.06, 12), k.gold, [cos(a + PI / 4) * 0.98, 0.03, -sin(a + PI / 4) * 0.98])),
    put(porthole(1.98, 0.21), 1.98, 0, -0.01), put(porthole(1.52, 0.12), 1.52, 0, 0), ...[-1, 1].map((s) => put(porthole(1.75, 0.13), 1.75, s * PI / 2, -0.005)),
    ...[-0.55, 0.55].map((a) => put(mesh(flat(starPoints(5, 0.11, 0.046), 0.012, 0.004), k.main), 1.5, a, 0.01)),
    ...round(16, (a) => put(mesh(ballG(0.018, 8), k.steel), 2.34, a, 0.005)), jet);
  all.userData.burn = 0;
  all.userData.tick = (t) => {
    const burn = all.userData.burn;
    jet.visible = burn > 0.02;
    // Tiny when it is off, so that it doesn't count when the rocket is measured.
    if (!jet.visible) { jet.scale.setScalar(0.001); return; }
    jet.scale.set(0.55 + burn * 0.45, 0.3 + burn * 1.35, 0.55 + burn * 0.45);
    flames.forEach((f, i) => { const n = sin(t * 31 + i * 2) * 0.5 + sin(t * 47 + i) * 0.5; f.scale.set(1 - n * 0.07, (0.62 + i * 0.2) * (1 + n * 0.13), 1 - n * 0.07); });
  };
  all.userData.tick(0);
  return all;
}

export const THINGS = {
  tree: { color: '#46a04a', build: (k) => { k.main.roughness = 0.9; return g(mesh(rod(0.16, 0.25, 1.6, 12), k.wood, [0, 0.8, 0]), mesh(rod(0.05, 0.09, 0.7, 8), k.wood, [0.28, 1.45, 0], [0, 0, -0.9]),
    ...[[0, 2.45, 0, 0.85], [0.62, 2.1, 0.15, 0.6], [-0.62, 2.15, 0.1, 0.62], [0.1, 2.15, 0.5, 0.58], [0, 2.2, -0.5, 0.6], [0.1, 3.0, 0, 0.55]].map(([x, y, z, r], i) => mesh(blob(r, i), k.main, [x, y, z]))); } },
  pine: { color: '#2f8a4c', build: (k) => { k.main.roughness = 0.9; return g(mesh(rod(0.13, 0.2, 0.7, 12), k.wood, [0, 0.35, 0]), ...[[0.95, 1.2, 1.05], [0.76, 1.1, 1.75], [0.55, 1, 2.4]].map(([r, h, y]) => mesh(new THREE.ConeGeometry(r, h, 22), k.main, [0, y, 0]))); } },
  palm: { color: '#4fae3d', build: (k) => { k.main.side = THREE.DoubleSide; const leaf = new THREE.PlaneGeometry(0.42, 1.6, 4, 10), p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 1.6 + 0.5, u = p.getX(i); p.setXYZ(i, u * sin(Math.min(1, v + 0.06) * PI) ** 0.7, 0.28 * sin(v * PI * 0.8) - v * v * 0.75 - Math.abs(u) * 0.35, v * 1.5); } leaf.computeVertexNormals();
    return g(mesh(tube([[0, 0, 0], [0.12, 0.9, 0], [0.34, 1.8, 0], [0.42, 2.5, 0]], 0.13, 20), k.mat('#a9793f', { roughness: 0.8 })), ...[0.35, 0.75, 1.15, 1.55, 1.95, 2.3].map((y) => mesh(ring(0.135, 0.022), k.mat('#8a5f30', { roughness: 0.8 }), [0.42 * (y / 2.5) ** 1.35, y, 0], [PI / 2, 0, 0])),
      ...round(8, (a, i) => mesh(leaf, k.main, [0.42, 2.52, 0], [0, a, 0], [1, 1, 1 - (i % 2) * 0.16])), ...round(3, (a) => mesh(ballG(0.12), k.leather, [0.42 + cos(a) * 0.15, 2.42, sin(a) * 0.15]))); } },
  cactus: { color: '#3f9d58', build: (k) => { k.main.roughness = 0.8; const arm = (s, y, up) => [mesh(tube([[0, y, 0], [s * 0.38, y, 0], [s * 0.46, y + 0.12, 0], [s * 0.46, y + up, 0]], 0.12), k.main), mesh(ballG(0.12), k.main, [s * 0.46, y + up, 0])]; return g(mesh(new THREE.CapsuleGeometry(0.21, 1.35, 10, 20), k.main, [0, 0.86, 0]), ...arm(1, 0.75, 0.55), ...arm(-1, 0.98, 0.42), mesh(ballG(0.075), k.mat('#ff5fa2'), [0, 1.76, 0]), mesh(ballG(0.06), k.mat('#ff5fa2'), [-0.46, 1.52, 0]),
    ...round(16, (a, i) => mesh(spike(0.008, 0.08, 5), k.white, [cos(a * 5) * 0.215, 0.3 + i * 0.08, sin(a * 5) * 0.215], [sin(a * 5) * PI / 2, 0, -cos(a * 5) * PI / 2]))); } },
  flower: { color: '#ff5f8f', build: (k) => g(mesh(tube([[0, 0, 0], [0.03, 0.35, 0], [0, 0.72, 0]], 0.022), k.mat('#3f9d4a')), ...[-1, 1].map((s) => mesh(ballG(0.13), k.mat('#3f9d4a'), [s * 0.12, 0.2, 0], [0, 0, s * 0.6], [1, 0.35, 0.5])), ...round(7, (a) => mesh(ballG(0.12), k.main, [cos(a) * 0.155, 0.76 + sin(a) * 0.155, 0], [0, 0, a], [1, 0.7, 0.4])), mesh(ballG(0.105), k.mat('#ffd23a'), [0, 0.76, 0.03], null, [1, 1, 0.6])) },
  rock: { color: '#8f959c', build: (k) => { k.main.roughness = 0.95; return g(mesh(blob(0.55, 3, 0.1), k.main, [0, 0.3, 0], null, [1.15, 0.85, 0.9]), mesh(blob(0.28, 8, 0.1), k.main, [0.58, 0.16, 0.24]), mesh(blob(0.19, 5, 0.1), k.main, [-0.52, 0.1, 0.36])); } },
  campfire: { color: '#ff7a1a', build: (k) => { k.main.emissive.set(k.color); k.main.emissiveIntensity = 0.8; const hot = k.glow('#ffe06a', 1.8); const f = g(mesh(spike(0.24, 0.8), k.main, [0, 0.52, 0]), mesh(spike(0.15, 0.5), k.main, [0.16, 0.38, 0.06], [0, 0, -0.2]), mesh(spike(0.14, 0.46), k.main, [-0.16, 0.36, -0.03], [0, 0, 0.22]), mesh(spike(0.13, 0.48), hot, [0, 0.4, 0.13]));
    const all = g(...round(9, (a, i) => mesh(blob(0.13, i, 0.1), k.steel, [cos(a) * 0.5, 0.07, sin(a) * 0.5])), ...[0, PI / 3, -PI / 3].map((a) => mesh(rod(0.07, 0.08, 0.85, 12), k.wood, [0, 0.13, 0], [0, a, PI / 2 - 0.12])), f); all.userData.tick = (t) => { f.scale.set(1 + sin(t * 11) * 0.05, 1 + sin(t * 14) * 0.1 + sin(t * 23) * 0.05, 1); }; return all; } },
  tent: { color: '#ff8a2a', build: (k) => { k.main.side = THREE.DoubleSide; k.main.roughness = 0.85; const w = 1.05, h = 1.5, d = 1.1; const side = (s) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([s * w, 0, d, 0, h, d, 0, h, -d, s * w, 0, d, 0, h, -d, s * w, 0, -d], 3)); geo.computeVertexNormals(); return mesh(geo, k.main); }; const back = flat([[-w, 0], [w, 0], [0, h]], 0.01, 0); const flap = (s) => mesh(flat([[s * w, 0], [s * 0.42, 0], [0, h * 0.86], [0, h]], 0.01, 0), k.mat(k.shadeOf(0.25), { side: THREE.DoubleSide }), [0, 0, d]);
    return g(side(1), side(-1), mesh(back, k.mat(k.shadeOf(-0.3)), [0, 0, -d]), flap(1), flap(-1), mesh(rod(0.03, 0.03, h + 0.16, 8), k.wood, [0, h / 2 + 0.05, d + 0.02]), mesh(boxG(1.7, 0.02, 2.1, 0.005), k.mat('#5b3820'), [0, 0.012, 0])); } },
  snowman: { color: '#e5392f', build: (k) => { const snow = k.mat('#fbfdff', { roughness: 0.9 }); return g(mesh(ballG(0.52), snow, [0, 0.45, 0]), mesh(ballG(0.38), snow, [0, 1.12, 0]), mesh(ballG(0.28), snow, [0, 1.65, 0]), mesh(spike(0.05, 0.32), k.mat('#ff8a1f'), [0, 1.64, 0.4], [PI / 2, 0, 0]), ...[-1, 1].map((s) => mesh(ballG(0.036), k.black, [s * 0.1, 1.74, 0.25])), ...[-0.14, -0.07, 0, 0.07, 0.14].map((x) => mesh(ballG(0.02, 10), k.black, [x, 1.52 + x * x * 2, 0.262])), ...[1.0, 1.16, 1.3].map((y) => mesh(ballG(0.035), k.black, [0, y, 0.37 - Math.abs(y - 1.12) * 0.14])),
    mesh(ring(0.25, 0.065), k.main, [0, 1.43, 0], [PI / 2, 0, 0]), mesh(boxG(0.12, 0.42, 0.06, 0.02), k.main, [0.17, 1.2, 0.33], [-0.1, 0, 0.12]), mesh(rod(0.4, 0.4, 0.03, 28), k.black, [0, 1.87, 0]), mesh(rod(0.23, 0.24, 0.32, 28), k.black, [0, 2.03, 0]), mesh(rod(0.245, 0.248, 0.07, 28), k.main, [0, 1.93, 0]), ...[-1, 1].map((s) => g(mesh(rod(0.018, 0.026, 0.72, 8), k.leather, [s * 0.62, 1.3, 0], [0, 0, -s * 1.05]), mesh(rod(0.012, 0.016, 0.2, 6), k.leather, [s * 0.86, 1.52, 0], [0, 0, -s * 0.3]))))} },
  pumpkin: { color: '#ff8a1f', build: (k) => { const lit = k.glow('#ffd84a', 1.4); const at = (x, y) => Math.sqrt(Math.max(0, 1 - (x / 0.62) ** 2 - ((y - 0.42) / 0.48) ** 2)) * 0.42 + 0.12; return g(...round(9, (a) => mesh(ballG(1, 18), k.main, [cos(a) * 0.24, 0.42, sin(a) * 0.24], [0, -a, 0], [0.32, 0.42, 0.24])), mesh(tube([[0, 0.78, 0], [0.02, 0.94, 0], [0.1, 1.02, 0]], 0.05), k.mat('#4f7d2c')), ...[-1, 1].map((s) => mesh(flat([[-0.09, -0.06], [0.09, -0.06], [0, 0.1]], 0.05), lit, [s * 0.2, 0.54, at(0.2, 0.54) - 0.02], [0, s * 0.4, 0])), mesh(flat([[-0.3, 0.08], [-0.15, -0.04], [-0.08, 0.02], [0, -0.07], [0.08, 0.02], [0.15, -0.04], [0.3, 0.08], [0.17, -0.14], [0, -0.19], [-0.17, -0.14]], 0.05), lit, [0, 0.33, 0.49])); } },
  chest: { color: '#a5622a', build: (k) => { k.main.roughness = 0.7; const lidGeo = () => new THREE.CylinderGeometry(0.36, 0.36, 1.1, 24, 1, false, 0, PI); const lid = g(mesh(lidGeo(), k.main, null, [0, 0, PI / 2]), ...[-0.46, 0.46].map((x) => mesh(ring(0.365, 0.03, PI), k.gold, [x, 0, 0], [0, PI / 2, 0], [1, 1, 1.6]))); lid.position.set(0, 0.56, -0.36); lid.rotation.x = -1.0; const lidIn = g(lid); lid.children.forEach((c) => { c.position.z += 0.36; });
    return g(mesh(boxG(1.1, 0.55, 0.72, 0.02), k.main, [0, 0.28, 0]), ...[-0.46, 0.46].map((x) => mesh(boxG(0.1, 0.57, 0.75, 0.01), k.gold, [x, 0.285, 0])), mesh(boxG(0.2, 0.24, 0.05, 0.02), k.gold, [0, 0.42, 0.37]), mesh(rod(0.03, 0.03, 0.07, 12), k.black, [0, 0.44, 0.39], [PI / 2, 0, 0]), lidIn,
      mesh(ballG(1), k.gold, [0, 0.52, 0], null, [0.48, 0.16, 0.3]), ...round(12, (a, i) => mesh(rod(0.085, 0.085, 0.025, 18), k.gold, [cos(a) * 0.36, 0.6 + (i % 3) * 0.03, sin(a) * 0.2], [i, a, 0.4])), mesh(new THREE.OctahedronGeometry(0.1), k.mat('#ff3b5c', { roughness: 0.1 }), [0.16, 0.7, 0.1]), mesh(new THREE.OctahedronGeometry(0.085), k.mat('#35c4ff', { roughness: 0.1 }), [-0.2, 0.69, 0.06])); } },
  barrel: { color: '#9a6232', build: (k) => { k.main.roughness = 0.75; return g(mesh(spun([[0, 0], [0.38, 0], [0.44, 0.27], [0.46, 0.51], [0.44, 0.75], [0.38, 1.02], [0.34, 1.02], [0.34, 0.98], [0, 0.98]]), k.main), ...[[0.16, 0.415], [0.36, 0.452], [0.66, 0.452], [0.86, 0.415]].map(([y, r]) => mesh(ring(r, 0.022), k.steel, [0, y, 0], [PI / 2, 0, 0], [1, 1, 1.8]))); } },
  crate: { color: '#c08a4a', build: (k) => { k.main.roughness = 0.8; const edge = k.mat(k.shadeOf(-0.25), { roughness: 0.8 }); const bars = []; for (const z of [-0.42, 0.42]) { for (const s of [-1, 1]) bars.push(mesh(boxG(0.12, 0.92, 0.06, 0.01), edge, [s * 0.4, 0.46, z]), mesh(boxG(0.92, 0.12, 0.06, 0.01), edge, [0, 0.46 + s * 0.4, z])); bars.push(mesh(boxG(0.11, 1.05, 0.05, 0.01), edge, [0, 0.46, z], [0, 0, 0.78])); } for (const x of [-0.42, 0.42]) { for (const s of [-1, 1]) bars.push(mesh(boxG(0.06, 0.92, 0.12, 0.01), edge, [x, 0.46, s * 0.4]), mesh(boxG(0.06, 0.12, 0.92, 0.01), edge, [x, 0.46 + s * 0.4, 0])); bars.push(mesh(boxG(0.05, 1.05, 0.11, 0.01), edge, [x, 0.46, 0], [0.78, 0, 0])); } return g(mesh(boxG(0.84, 0.84, 0.84, 0.01), k.main, [0, 0.46, 0]), ...bars); } },
  table: { color: '#b5773c', build: (k) => { k.main.roughness = 0.65; return g(mesh(boxG(1.7, 0.09, 0.95, 0.03), k.main, [0, 0.8, 0]), mesh(boxG(1.45, 0.12, 0.7, 0.01), k.main, [0, 0.72, 0]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => mesh(rod(0.06, 0.045, 0.76, 14), k.main, [x * 0.7, 0.38, z * 0.36]))); } },
  chair: { color: '#e4483b', build: (k) => g(mesh(boxG(0.56, 0.07, 0.54, 0.02), k.main, [0, 0.5, 0]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => mesh(rod(0.035, 0.03, 0.5, 12), k.main, [x * 0.23, 0.25, z * 0.22])), ...[-1, 1].map((s) => mesh(rod(0.035, 0.035, 0.7, 12), k.main, [s * 0.23, 0.84, -0.24])), ...[0.78, 0.96, 1.12].map((y) => mesh(boxG(0.5, 0.1, 0.045, 0.015), k.main, [0, y, -0.24]))) },
  lamp: { color: '#3c4a55', build: (k) => { const light = k.glow('#fff0b0', 1.2); return g(mesh(rod(0.16, 0.22, 0.16, 18), k.main, [0, 0.08, 0]), mesh(rod(0.045, 0.065, 2.2, 14), k.main, [0, 1.2, 0]), mesh(ring(0.075, 0.03), k.main, [0, 0.5, 0], [PI / 2, 0, 0]), mesh(ballG(0.2), light, [0, 2.46, 0]), mesh(rod(0.14, 0.09, 0.08, 16), k.main, [0, 2.29, 0]), mesh(domeG(0.22), k.main, [0, 2.5, 0], null, [1, 0.55, 1]), mesh(ballG(0.05), k.main, [0, 2.65, 0])); } },
  flag: { color: '#e4312b', build: (k) => { k.main.side = THREE.DoubleSide; const geo = new THREE.PlaneGeometry(1.1, 0.7, 16, 2), p = geo.attributes.position; geo.translate(0.55, 0, 0); const wave = (t) => { for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, sin(x * 5.4 - t * 5) * 0.11 * x); } p.needsUpdate = true; geo.computeVertexNormals(); }; wave(0.4); const all = g(mesh(rod(0.028, 0.036, 2.3, 12), k.white, [0, 1.15, 0]), mesh(ballG(0.06), k.gold, [0, 2.33, 0]), mesh(geo, k.main, [0.02, 1.9, 0]), mesh(blob(0.2, 4, 0.08), k.steel, [0, 0.03, 0], null, [1.2, 0.7, 1.2])); all.userData.tick = wave; return all; } },
  trophy: { color: '#ffc53a', build: (k) => { k.main.metalness = 0.42; k.main.roughness = 0.25; k.main.side = THREE.DoubleSide; return g(mesh(boxG(0.44, 0.22, 0.44, 0.02), k.black, [0, 0.11, 0]), mesh(spun([[0.17, 0.22], [0.15, 0.26], [0.05, 0.32], [0.04, 0.46], [0.1, 0.54], [0.24, 0.66], [0.3, 0.84], [0.32, 1.04], [0.285, 1.04], [0.26, 0.84], [0.2, 0.7], [0, 0.6]]), k.main), ...[-1, 1].map((s) => mesh(ring(0.15, 0.03), k.main, [s * 0.34, 0.84, 0], null, [0.85, 1, 1])), mesh(flat(starPoints(5, 0.12, 0.05), 0.02), k.white, [0, 0.86, 0.3], [-0.12, 0, 0])); } },
  car: { color: '#e4312b', build: (k) => { k.main.roughness = 0.2; const pane = k.mat('#bfe6f7', { roughness: 0.05 }); const shell = flat([[-1.25, 0.32], [1.25, 0.32], [1.28, 0.62], [1.12, 0.76], [0.62, 0.82], [-1.1, 0.84], [-1.28, 0.7]], 0.98, 0.08), top = flat([[0.52, 0.8], [0.2, 1.22], [-0.62, 1.22], [-0.92, 0.8]], 0.86, 0.06); shell.rotateY(-PI / 2); top.rotateY(-PI / 2);
    const front = flat([[0.44, 0.84], [0.17, 1.16], [-0.18, 1.16], [-0.18, 0.84]], 1.02, 0), rear = flat([[-0.26, 0.84], [-0.26, 1.16], [-0.58, 1.16], [-0.8, 0.84]], 1.02, 0); front.rotateY(-PI / 2); rear.rotateY(-PI / 2);
    return g(mesh(shell, k.main), mesh(top, k.main), mesh(front, pane), mesh(rear, pane), mesh(boxG(0.8, 0.32, 0.02, 0.005), pane, [0, 1.0, 0.42], [-0.62, 0, 0]), ...[[-1, 0.78], [1, 0.78], [-1, -0.78], [1, -0.78]].map(([x, z]) => move(wheel(k, 0.29, 0.2), x * 0.52, 0.29, z)), ...[-1, 1].map((s) => mesh(ballG(0.1), k.glow('#fff4c0', 0.9), [s * 0.36, 0.62, 1.3], null, [1, 1, 0.5])), ...[-1, 1].map((s) => mesh(ballG(0.075), k.glow('#ff3b30', 0.7), [s * 0.4, 0.66, -1.33], null, [1.3, 1, 0.4])), mesh(boxG(1.1, 0.1, 0.1, 0.03), k.metal, [0, 0.38, 1.35]), mesh(boxG(1.1, 0.1, 0.1, 0.03), k.metal, [0, 0.38, -1.35])); } },
  boat: { color: '#b5622a', build: (k) => { k.main.side = THREE.DoubleSide; k.main.roughness = 0.6; const hull = new THREE.CylinderGeometry(1, 1, 1, 20, 14, true, PI / 2, PI), p = hull.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getY(i) * 2, a = p.getX(i), b = p.getZ(i), w = Math.sqrt(Math.max(0.0, 1 - Math.abs(u) ** 2.4)); p.setXYZ(i, a * 0.62 * w, b * 0.55 * (0.7 + 0.3 * w) + Math.abs(u) ** 3 * 0.28, u * 1.5); } hull.computeVertexNormals(); const sail = flat([[0.06, 0.95], [1.05, 1.02], [0.06, 2.5]], 0.012, 0.004); sail.rotateY(PI / 2);
    return g(mesh(hull, k.main, [0, 0.56, 0]), mesh(boxG(0.98, 0.04, 2.1, 0.01), k.wood, [0, 0.38, 0]), mesh(boxG(1.05, 0.05, 0.26, 0.01), k.wood, [0, 0.52, -0.55]), mesh(rod(0.045, 0.055, 2.3, 12), k.wood, [0, 1.5, 0.2]), mesh(sail, k.white, [0, 0, 0.16]), mesh(flat([[0, 0], [0.4, 0.12], [0, 0.26]], 0.012, 0.003), k.mat('#e4312b'), [0, 2.62, 0.2], [0, PI / 2, 0])); } },
  plane: { color: '#ffc21a', build: (k) => { k.main.roughness = 0.25; const prop = g(mesh(boxG(1.0, 0.1, 0.03, 0.01), k.wood), mesh(ballG(0.09), k.steel, [0, 0, 0.03])); prop.position.set(0, 0.75, 1.2); const all = g(mesh(ballG(1, 28), k.main, [0, 0.75, 0], null, [0.34, 0.36, 1.2]), mesh(boxG(3.1, 0.07, 0.62, 0.03), k.main, [0, 0.66, 0.25]), mesh(boxG(1.15, 0.05, 0.36, 0.02), k.main, [0, 0.85, -1.0]), mesh(flat([[0, 0], [-0.42, 0], [-0.42, 0.48], [-0.2, 0.5]], 0.04), k.mat('#e4312b'), [0, 0.88, -0.75], [0, -PI / 2, 0]), mesh(ballG(1, 20), k.mat('#bfe6f7', { roughness: 0.05 }), [0, 1.02, 0.18], null, [0.2, 0.2, 0.34]), prop, ...[-1, 1].map((s) => g(move(wheel(k, 0.17, 0.09), s * 0.4, 0.17, 0.4), mesh(rod(0.025, 0.025, 0.5, 8), k.steel, [s * 0.33, 0.4, 0.4], [0, 0, s * 0.25]))), ...[-1, 1].map((s) => mesh(flat(starPoints(5, 0.2, 0.085), 0.01, 0.004), k.white, [s * 1.1, 0.705, 0.25], [-PI / 2, 0, 0]))); all.userData.tick = (t) => { prop.rotation.z = t * 16; }; return all; } },
  rocket: { color: '#e4312b', build: buildRocket },
  ball: { color: '#ff4a3d', build: (k) => { k.main.roughness = 0.25; const s = 0.36, piece = (i, m) => mesh(new THREE.SphereGeometry(s, 8, 20, i * PI / 3, PI / 3), m, [0, s, 0], [0.35, 0, 0.3]); return g(...[0, 1, 2, 3, 4, 5].map((i) => piece(i, i % 2 ? k.white : k.main)), ...[[0.3, 1], [0.3, -1]].map(([, d]) => { const v = new THREE.Vector3(0, d * s * 0.985, 0).applyEuler(new THREE.Euler(0.35, 0, 0.3)); const m = mesh(ballG(0.07), k.mat('#ffd23a'), [v.x, v.y + s, v.z]); return m; })); } },
  balloons: { color: '#e4312b', build: (k) => { k.main.roughness = 0.15; const mats = [k.main, k.mat('#ffc21a', { roughness: 0.15 }), k.mat('#2a7fe0', { roughness: 0.15 })]; const spots = [[0, 1.95, 0.05], [-0.36, 1.68, -0.06], [0.37, 1.62, 0]]; const all = g(mesh(blob(0.1, 2), k.steel, [0, 0.06, 0]), ...spots.flatMap(([x, y, z], i) => [mesh(ballG(0.27, 28), mats[i], [x, y, z], null, [1, 1.2, 1]), mesh(spike(0.05, 0.07), mats[i], [x, y - 0.34, z]), mesh(tube([[0, 0.12, 0], [x * 0.3, 0.7, z], [x, y - 0.36, z]], 0.007), k.white)])); all.userData.tick = (t) => { all.rotation.z = sin(t * 1.1) * 0.035; }; return all; } },
  cake: { color: '#ff9ec7', build: (k) => { const cream = k.mat('#fffaf0', { roughness: 0.6 }); return g(mesh(rod(0.62, 0.62, 0.04, 40), k.metal, [0, 0.02, 0]), mesh(rod(0.52, 0.52, 0.34, 40), k.main, [0, 0.21, 0]), mesh(rod(0.35, 0.35, 0.28, 36), cream, [0, 0.52, 0]), ...round(16, (a) => mesh(ballG(0.06, 12), cream, [cos(a) * 0.5, 0.38, sin(a) * 0.5])), ...round(11, (a) => mesh(ballG(0.05, 12), k.main, [cos(a) * 0.32, 0.66, sin(a) * 0.32])), ...round(5, (a, i) => g(mesh(rod(0.02, 0.02, 0.2, 10), [k.mat('#2a7fe0'), k.mat('#ffc21a'), k.mat('#e4312b')][i % 3], [cos(a) * 0.18, 0.76, sin(a) * 0.18]), mesh(ballG(0.03, 10), k.glow('#ffb52e', 1.8), [cos(a) * 0.18, 0.89, sin(a) * 0.18], null, [0.8, 1.5, 0.8])))); } },
  present: { color: '#7a4be0', build: (k) => { const bow = k.mat('#ffd23a', { roughness: 0.35 }); return g(mesh(boxG(0.8, 0.6, 0.8, 0.02), k.main, [0, 0.3, 0]), mesh(boxG(0.88, 0.16, 0.88, 0.02), k.main, [0, 0.64, 0]), mesh(boxG(0.14, 0.73, 0.9, 0.005), bow, [0, 0.365, 0]), mesh(boxG(0.9, 0.73, 0.14, 0.005), bow, [0, 0.365, 0]), ...[-1, 1].map((s) => mesh(ring(0.13, 0.045), bow, [s * 0.14, 0.84, 0], [0, 0, 0], [1.15, 0.8, 1])), mesh(ballG(0.075), bow, [0, 0.78, 0])); } },
};
CATALOG.thing = THINGS;

// ---------- the wall of weapons ----------

// Where each weapon hangs: [x, y, turn (radians, x y z), size]
const HOOKS = {
  spear: [-1.5, 1.5, [0, 0, 0], 0.98], trident: [1.5, 1.5, [0, 0, 0], 0.98],
  sword: [-1.12, 2.03, [0, 0, 0], 0.88], axe: [-0.64, 2.03, [0, 0, 0], 0.86], hammer: [-0.12, 2.0, [0, 0, 0], 0.9], laser: [0.34, 2.03, [0, 0, 0], 0.76], wand: [0.68, 2.0, [0, 0, 0], 1], bow: [1.08, 2.0, [0, PI / 2, 0], 0.82],
  shield: [-0.98, 1.02, [0, 0, 0], 0.82], bomb: [-0.36, 0.98, [0, 0, 0], 0.98], cannon: [0.48, 0.82, [0, PI / 2, 0], 0.86], blaster: [0.62, 1.32, [0, PI / 2, 0], 0.98],
};

/** The wall of weapons. Every weapon on it can be taken off; empty lists the ones that are gone. */
export function buildWall(empty = []) {
  const wood = new THREE.MeshStandardMaterial({ color: '#a4713f', roughness: 0.75 }), dark = new THREE.MeshStandardMaterial({ color: '#6e4726', roughness: 0.75 }), brass = new THREE.MeshStandardMaterial({ color: '#ffc53a', metalness: 0.4, roughness: 0.3 });
  const planks = [0, 1, 2, 3, 4, 5].map((i) => mesh(boxG(3.5, 0.375, 0.09, 0.012), i % 2 ? wood : new THREE.MeshStandardMaterial({ color: '#b07c48', roughness: 0.75 }), [0, 0.56 + i * 0.38, -0.06]));
  const wall = g(...planks,
    ...[-1, 1].map((s) => mesh(boxG(0.17, 2.75, 0.2, 0.02), dark, [s * 1.82, 1.375, -0.05])), ...[-1, 1].map((s) => mesh(boxG(0.3, 0.1, 0.9, 0.02), dark, [s * 1.82, 0.05, -0.05])), ...[-1, 1].map((s) => mesh(ballG(0.12), brass, [s * 1.82, 2.83, -0.05])),
    mesh(boxG(3.8, 0.17, 0.2, 0.02), dark, [0, 2.66, -0.05]), mesh(boxG(3.6, 0.13, 0.18, 0.02), dark, [0, 0.33, -0.05]),
    ...Object.values(HOOKS).map(([x, y]) => mesh(rod(0.022, 0.022, 0.12, 8), brass, [x, y + 0.02, 0.03], [PI / 2, 0, 0])));
  const box = new THREE.Box3(), mid = new THREE.Vector3();
  for (const [style, [x, y, turn, size]] of Object.entries(HOOKS)) {
    if (empty.includes(style)) continue;
    const w = buildPart('weapon', style);
    w.rotation.set(...turn); w.scale.setScalar(size);
    w.updateMatrixWorld(true);
    box.setFromObject(w).getCenter(mid);
    const slot = new THREE.Group().add(w);
    w.position.set(-mid.x, -mid.y, -box.min.z);
    slot.position.set(x, y, 0);
    slot.userData.slot = style;
    wall.add(slot);
  }
  if (!empty.includes('bigcannon')) { const c = buildPart('weapon', 'bigcannon'); c.position.set(2.45, 0, 0.35); c.rotation.y = -0.35; c.userData.slot = 'bigcannon'; wall.add(c); }
  return wall;
}
export const ON_WALL = [...Object.keys(HOOKS), 'bigcannon'];
void WEAPONS;

// ---------- stickers ----------

/** A sticker standing up, 1 unit tall. */
export function buildSticker(art) {
  const map = new THREE.CanvasTexture(document.createElement('canvas'));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  m.castShadow = true;
  m.visible = false;
  let picture = null;
  stickerPicture(art).then((c) => { if (!c) return; picture = c; map.image = c; map.needsUpdate = true; m.visible = true; });
  // Only the picture itself can be touched, not the see-through corners.
  m.userData.solidAt = (uv) => { if (!picture || !uv) return true; const w = picture.width, x = Math.floor(uv.x * w), y = Math.floor((1 - uv.y) * w), d = picture.getContext('2d').getImageData(Math.max(0, x - 6), Math.max(0, y - 6), 13, 13).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) return true; return false; };
  const holder = g(m);
  holder.userData.freeMap = () => map.dispose();
  return holder;
}
