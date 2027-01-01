// More places to film in: a museum, a house and a library, each from the outside
// and from the inside. (The jail is in jails.js.) They are made the same way as the places in sets.js.

import * as THREE from 'three';
import { dice, ball, box, rod, cone, ring, spun, tube, flat, arch, lumpy, Pile, texture, speckle, ground, sky, clouds, many, shining, glow, group, at, rug, flag, flame, stonework, planks, room, picture } from './build.js?v=14';

const { PI, sin, cos, abs, max, min, atan2 } = Math;
export const matte = (map, more) => new THREE.MeshStandardMaterial({ map, roughness: 0.95, ...more });
export const oval = (x, cx, cy, rx, ry = rx, turn = 0) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, turn, 0, 7); x.fill(); };
export const shape = (x, color, ...pts) => { x.fillStyle = color; x.beginPath(); for (const p of pts) x.lineTo(...p); x.fill(); };
export const words = (x, text, cx, cy, size, color, weight = 700) => { x.fillStyle = color; x.font = `${weight} ${size}px Fredoka, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, cx, cy); };

/** A straight stick from one point to another. */
const Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
export function stick(pile, a, b, r, color, end = r, s = 9) {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), long = way.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(Y, way.clone().normalize());
  return pile.put(rod(end, r, long, s), color, new THREE.Matrix4().compose(from.addScaledVector(way, 0.5), turn, ONE));
}
/** A bone: a stick with a knob at both ends. */
const bone = (pile, a, b, r, color) => stick(pile, a, b, r, color).add(ball(r * 1.65, 10), color, a).add(ball(r * 1.65, 10), color, b);

const lawn = (rnd) => ground(texture(512, 512, (x, w, h) => { x.fillStyle = '#5fa444'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#579a3d', '#6bb04e', '#50903a'], 700, 3, 9, rnd, 1.7); }), 6);

/** Puts more points in the outline of a spun shape, so that stripes on it are sharp. */
const finer = (pts, step = 0.03) => pts.flatMap((p, i) => { if (!i) return [p]; const q = pts[i - 1], n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / step); return Array.from({ length: n }, (_, k) => [q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n]); });

/** Square slabs with a gap in between. */
export const slabs = (color, others, gap, rnd, n = 4) => (x, w, h) => {
  const s = w / n;
  x.fillStyle = gap; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = rnd() < 0.5 ? color : rnd.pick(others); x.beginPath(); x.roundRect(i * s + 2, j * s + 2, s - 4, s - 4, 5); x.fill(); }
};

export function tree(pile, x, z, s, rnd, colors = ['#3f9142', '#4aa045'], wood = '#7a4d28') {
  pile.add(rod(0.15, 0.25, 1.9, 9), wood, [x, 0.9 * s, z], [0, 0, 0], s);
  for (const [dx, y, dz, r] of [[0, 2.6, 0, 1.05], [0.65, 2.15, 0.25, 0.75], [-0.66, 2.2, 0.1, 0.78], [0.1, 3.25, -0.1, 0.74], [0, 2.1, 0.55, 0.6]]) pile.add(lumpy(ball(1, 14), 0.06, dx * 9 + x), rnd.pick(colors), [x + dx * s, y * s, z + dz * s], [0, 0, 0], r * s, { fade: 0.32 });
}
const bush = (pile, x, z, s, color, seed = x) => pile.add(lumpy(ball(1, 12), 0.08, seed), color, [x, s * 0.4, z], [0, 0, 0], [s * 1.25, s, s], { fade: 0.35 });
function hills(pile) { for (const [x, z, s] of [[-17, -31, 9], [16, -34, 11], [-40, -27, 12], [41, -25, 11], [-1, -46, 15]]) pile.add(lumpy(ball(1, 20), 0.05, x), '#7cc355', [x, -s * 0.25, z], [0, 0, 0], [s * 1.7, s * 0.72, s]); }
function flowers(out, rnd, spots, colors = ['#ffffff', '#ffd23a', '#ff6f9c', '#b98cff']) { out.add(many(ball(1, 8), new THREE.MeshStandardMaterial({ roughness: 0.8 }), spots.map((p) => ({ at: p, size: rnd.of(0.04, 0.07), color: rnd.pick(colors) })))); }
const bench = (pile, x, z, turn = 0) => { const c = cos(turn), s = sin(turn), put = (geo, color, dx, y, dz, tip = 0) => pile.add(geo, color, [x + dx * c + dz * s, y, z - dx * s + dz * c], [tip, turn, 0]); for (let i = 0; i < 3; i++) { put(box(1.7, 0.06, 0.13), '#b5773c', 0, 0.46, -0.16 + i * 0.16); put(box(1.7, 0.13, 0.05), '#b5773c', 0, 0.62 + i * 0.17, -0.28 - i * 0.025, -0.14); } for (const dx of [-0.7, 0.7]) { put(box(0.07, 0.46, 0.5), '#39434d', dx, 0.22, 0); put(box(0.07, 0.62, 0.07), '#39434d', dx, 0.72, -0.35, -0.14); } };
function lamppost(pile, x, z) { pile.add(rod(0.14, 0.2, 0.3, 12), '#2f3d3a', [x, 0.15, z]).add(rod(0.05, 0.075, 2.7, 10), '#2f3d3a', [x, 1.6, z]).add(rod(0.2, 0.13, 0.12, 12), '#2f3d3a', [x, 2.98, z]).add(ball(0.26, 16), '#fff3c9', [x, 3.24, z]).add(cone(0.15, 0.16, 12), '#2f3d3a', [x, 3.55, z]); }
/** A column. It narrows towards the top and has grooves. */
function column(pile, x, z, low, high, r, color = '#fbf5e6', groove = '#ddd2ba') {
  const tall = high - low;
  pile.add(box(r * 2.7, 0.14, r * 2.7), color, [x, low + 0.07, z]).add(rod(r * 1.15, r * 1.25, 0.12, 24), color, [x, low + 0.2, z]);
  pile.add(new THREE.CylinderGeometry(r * 0.86, r, tall - 0.42, 40, 1), (px, _, pz) => (Math.round((atan2(pz - z, px - x) / PI + 1) * 20) % 2 ? groove : color), [x, low + 0.22 + (tall - 0.42) / 2, z]);
  pile.add(rod(r * 1.25, r * 0.9, 0.14, 24), color, [x, high - 0.17, z]).add(box(r * 2.7, 0.12, r * 2.7), color, [x, high - 0.06, z]);
}

// ---------- museum, outside ----------

/** The pictures on the long banners. */
const BANNERS = [
  ['#1f7a6d', '#ffe39a', (x, w) => { x.fillStyle = '#fff6dd'; oval(x, w * 0.56, 176, 62, 48); x.beginPath(); x.roundRect(w * 0.12, 168, 112, 44, 16); x.fill(); x.fillStyle = '#1f7a6d'; oval(x, w * 0.6, 164, 17); oval(x, w * 0.2, 182, 6, 5); for (let i = 0; i < 5; i++) shape(x, '#fff6dd', [36 + i * 21, 206], [54 + i * 21, 206], [45 + i * 21, 234]); x.fillStyle = '#fff6dd'; x.beginPath(); x.roundRect(w * 0.18, 236, 122, 20, 10); x.fill(); }, 'DINOS'],
  ['#3a3f9e', '#ffd23a', (x, w) => { x.fillStyle = '#fff'; for (const [a, b, r] of [[40, 110, 5], [210, 150, 6], [60, 270, 4], [214, 280, 5], [190, 86, 4]]) oval(x, a, b, r); x.fillStyle = '#ff7a45'; oval(x, w / 2, 186, 54); x.strokeStyle = '#ffd98a'; x.lineWidth = 13; x.beginPath(); x.ellipse(w / 2, 188, 96, 25, -0.25, -0.35, PI + 0.35); x.stroke(); }, 'SPACE'],
  ['#c98a1c', '#fff6dd', (x, w) => { shape(x, '#fff0b8', [w / 2, 96], [226, 262], [30, 262]); shape(x, '#8e5c12', [w / 2, 96], [226, 262], [158, 262]); x.fillStyle = '#fff'; oval(x, 208, 96, 20); }, 'EGYPT'],
  ['#b8323c', '#ffe39a', (x, w) => { shape(x, '#7fe3ff', [w / 2 - 70, 160], [w / 2 - 36, 116], [w / 2 + 36, 116], [w / 2 + 70, 160], [w / 2, 260]); shape(x, '#d6f7ff', [w / 2 - 30, 160], [w / 2, 116], [w / 2 + 30, 160], [w / 2, 260]); shape(x, '#4bb8e0', [w / 2 + 30, 160], [w / 2 + 70, 160], [w / 2, 260]); }, 'GEMS'],
];

export function museum() {
  const rnd = dice(71), out = new THREE.Group(), ticks = [];
  out.add(sky('#2b7fd8', '#74bdf2', '#d4ecf9'), clouds([[-26, 20, -54, 4.6], [6, 27, -62, 5], [31, 18, -50, 4.2], [-54, 18, -24, 4], [55, 21, -20, 4.4]]));
  out.add(lawn(rnd));
  out.add(rug(30, 17.4, matte(texture(512, 512, slabs('#c9bda5', ['#bfb299', '#d2c7b1', '#b9ac93'], '#a09379', rnd), { repeat: [7.5, 4.35] })), 0, 1.3));

  const stone = new Pile(), other = new Pile(), Z = -10.8;
  // The long building behind, with steps, columns and a pointed front in the middle.
  stone.add(box(38, 4.3, 5), '#ffffff', [0, 2.15, Z - 2.5], [0, 0, 0], 1, { fade: 0.12 });
  other.add(box(38.3, 0.7, 5.3), '#d8ccb3', [0, 0.35, Z - 2.5]).add(box(38.5, 0.24, 5.5), '#fbf5e6', [0, 4.34, Z - 2.5]).add(box(38.3, 0.14, 5.3), '#e5dac3', [0, 4.1, Z - 2.5]);
  for (let x = -18.8; x <= 18.9; x += 0.47) if (abs(x) > 5) other.add(rod(0.07, 0.1, 0.42, 8), '#fbf5e6', [x, 4.66, Z + 0.05]);
  for (const s of [-1, 1]) other.add(box(14.2, 0.12, 0.3), '#fbf5e6', [s * 12, 4.92, Z + 0.05]);
  for (let i = 0; i < 5; i++) { const front = -6.75 - i * 0.36; other.add(box(9.8 - i * 0.12, 0.14, front + 12), i % 2 ? '#f3ead8' : '#e9dfc9', [0, 0.07 + i * 0.14, (front - 12) / 2]); }
  for (const x of [-4.2, -2.65, -1.15, 1.15, 2.65, 4.2]) column(other, x, -8.95, 0.7, 3.62, 0.3);
  other.add(box(9.5, 0.66, 2.6), '#f6eedc', [0, 3.95, -9.85]).add(box(9.9, 0.13, 2.9), '#fffaf0', [0, 4.33, -9.8]);
  other.add(flat([[-4.95, 0], [4.95, 0], [0, 1.22]], 2.8), '#fffaf0', [0, 4.39, -9.8]).add(flat([[-4.1, 0], [4.1, 0], [0, 1.0]], 0.1), '#cdbf9f', [0, 4.47, -8.4]);
  // A golden dinosaur footprint in the point.
  other.add(ball(1, 16), '#f0b429', [0, 4.72, -8.34], [0, 0, 0], [0.24, 0.17, 0.07]);
  for (const a of [-0.75, 0, 0.75]) other.add(ball(1, 14), '#f0b429', [sin(a) * 0.3, 4.72 + cos(a) * 0.32, -8.34], [0, 0, -a], [0.075, 0.2, 0.07]);
  out.add(picture(5.4, 0.56, 0, 3.95, -8.53, 0, (x, w, h) => { x.fillStyle = '#f6eedc'; x.fillRect(0, 0, w, h); x.letterSpacing = '34px'; words(x, 'MUSEUM', w / 2 + 17, h / 2 + 5, 100, '#8a5a1c'); }, 190));
  // The big doors.
  other.add(box(2.1, 2.55, 0.16), '#fbf5e6', [0, 1.97, Z + 0.06]).add(box(2.4, 0.16, 0.4), '#fbf5e6', [0, 3.3, Z + 0.1]);
  for (const s of [-1, 1]) {
    other.add(box(0.82, 2.35, 0.14), '#8a4b26', [s * 0.43, 1.88, Z + 0.12]).add(ball(0.07, 12), '#ffc53a', [s * 0.12, 1.8, Z + 0.24]);
    for (const y of [1.25, 1.98, 2.62]) other.add(box(0.56, 0.5, 0.05), '#a7623a', [s * 0.43, y, Z + 0.2]);
    for (const x of [2.05, 3.45]) other.add(box(0.95, 1.9, 0.12), '#fbf5e6', [s * x, 2.1, Z + 0.04]).add(box(0.72, 1.66, 0.14), '#466f9c', [s * x, 2.1, Z + 0.05]).add(box(0.05, 1.66, 0.16), '#fbf5e6', [s * x, 2.1, Z + 0.06]).add(box(0.72, 0.05, 0.16), '#fbf5e6', [s * x, 2.3, Z + 0.06]);
  }
  // Tall windows and banners along the sides.
  for (const s of [-1, 1]) for (const x of [6.15, 9.75, 13.35, 16.95]) {
    other.add(box(1.5, 2.5, 0.16), '#fbf5e6', [s * x, 2.2, Z + 0.04]).add(box(1.18, 2.2, 0.18), (_, y) => (y > 2.2 ? '#6fa0cc' : '#44709e'), [s * x, 2.2, Z + 0.06]).add(flat([[-0.9, 0], [0.9, 0], [0, 0.34]], 0.3), '#fbf5e6', [s * x, 3.5, Z + 0.08]).add(box(1.7, 0.12, 0.34), '#fbf5e6', [s * x, 0.95, Z + 0.1]);
    other.add(box(0.07, 2.2, 0.2), '#fbf5e6', [s * x, 2.2, Z + 0.07]); for (const y of [1.65, 2.2, 2.75]) other.add(box(1.18, 0.06, 0.2), '#fbf5e6', [s * x, y, Z + 0.07]);
  }
  BANNERS.forEach(([color, ink, draw, name], i) => {
    const x = [-7.95, 7.95, -11.55, 11.55][i];
    const m = at(new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.75), new THREE.MeshStandardMaterial({ roughness: 0.85, map: texture(256, 563, (c, w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); c.strokeStyle = ink; c.lineWidth = 7; c.strokeRect(13, 13, w - 26, h - 26); c.save(); c.translate(0, 50); draw(c, w); c.restore(); words(c, name, w / 2, 440, 66, ink); }) })), x, 2.35, Z + 0.24);
    m.receiveShadow = true; out.add(m);
    for (const y of [3.75, 0.95]) other.add(rod(0.05, 0.05, 1.5, 8), '#c98f1c', [x, y, Z + 0.24], [0, 0, PI / 2]);
  });
  for (const [x, c] of [[-6.15, '#e4483b'], [6.15, '#2a7fe0'], [-13.35, '#ffc42e'], [13.35, '#2fa84f']]) { const f = at(flag(c, 1.45, 0.95, 0.55), x, 4.6, Z - 0.6); out.add(f); ticks.push(f.tick); }

  // Two stone lions guard the steps.
  for (const s of [-1, 1]) {
    const x = s * 5.75, z = -7.3, c = '#cfc4ae', put = (geo, color, dx, y, dz, turn, size) => other.add(geo, color, [x + dx, y, z + dz], turn, size, { fade: 0.15 });
    put(box(1.15, 0.62, 1.9), '#e9dfc9', 0, 0.31, 0); put(box(1.3, 0.1, 2.05), '#fbf5e6', 0, 0.66, 0);
    put(ball(1, 18), c, 0, 1.06, -0.45, [0.25, 0, 0], [0.36, 0.42, 0.52]); put(ball(1, 18), c, 0, 1.32, 0.05, [-0.45, 0, 0], [0.31, 0.56, 0.33]);
    put(lumpy(ball(1, 20), 0.07, 3), '#b9ab8f', 0, 1.88, 0.16, [0, 0, 0], [0.42, 0.44, 0.33]); put(ball(1, 18), c, 0, 1.88, 0.35, [0, 0, 0], [0.27, 0.28, 0.24]); put(ball(1, 14), '#ddd3be', 0, 1.8, 0.55, [0, 0, 0], [0.15, 0.11, 0.11]); put(ball(1, 10), '#8d8069', 0, 1.86, 0.65, [0, 0, 0], [0.055, 0.04, 0.03]);
    for (const e of [-1, 1]) { put(ball(0.035, 8), '#5f5542', e * 0.11, 1.95, 0.55); put(ball(0.09, 10), c, e * 0.24, 2.16, 0.24); put(rod(0.1, 0.11, 0.6, 12), c, e * 0.17, 1.0, 0.34); put(ball(1, 12), c, e * 0.17, 0.76, 0.42, [0, 0, 0], [0.13, 0.08, 0.18]); put(ball(1, 12), c, e * 0.32, 0.82, -0.32, [0, 0, 0], [0.16, 0.13, 0.32]); }
    other.add(tube([[x + s * 0.25, 0.85, z - 0.85], [x + s * 0.5, 0.8, z - 0.5], [x + s * 0.48, 0.8, z - 0.1]], 0.05), c).add(ball(0.09, 10), '#b9ab8f', [x + s * 0.48, 0.81, z - 0.05]);
  }
  // A hedge cut into the shape of a dinosaur, and an ice cream cart.
  const green = new Pile(), dx = 9.7, dz = -8.7;
  for (const s of [-1, 1]) { for (const [x, w] of [[10, 9]]) green.add(lumpy(new THREE.BoxGeometry(w, 0.75, 0.8, 26, 3, 3), 0.012, s), '#3f9142', [s * (x + 0.4), 0.37, -9.7], [0, 0, 0], 1, { fade: 0.35 }); }
  const spine = new THREE.CatmullRomCurve3([[1.9, 0.35, 0], [1.2, 0.85, 0], [0.2, 1.25, 0], [-0.7, 1.3, 0], [-1.25, 1.9, 0], [-1.5, 2.7, 0], [-1.75, 3.15, 0]].map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i <= 20; i++) { const u = i / 20, p = spine.getPoint(u), r = 0.1 + 0.68 * max(0, sin(min(1, u / 0.72) * PI)) ** 1.1 + (u > 0.55 ? 0.13 : 0); green.add(lumpy(ball(1, 12), 0.07, i), i % 2 ? '#4aa045' : '#439643', [dx + p.x, p.y, dz], [0, 0, 0], [r, r, r * 0.85]); }
  green.add(lumpy(ball(1, 14), 0.05, 4), '#4aa045', [dx - 2.02, 3.2, dz], [0, 0, 0.12], [0.42, 0.25, 0.26]); for (const s of [-1, 1]) { green.add(ball(0.065, 10), '#ffffff', [dx - 2.12, 3.36, dz + s * 0.2]).add(ball(0.035, 8), '#1d2a1e', [dx - 2.15, 3.37, dz + s * 0.25]); for (const x of [-0.7, 0.55]) green.add(lumpy(rod(0.24, 0.27, 0.9, 10), 0.03, x), '#3f9142', [dx + x, 0.42, dz + s * 0.34]); }
  const cx = -7.8, cz = -6.95;
  other.add(box(1.35, 0.78, 0.8), '#ff9ec7', [cx, 0.78, cz]).add(box(1.42, 0.08, 0.87), '#ffffff', [cx, 1.2, cz]).add(box(1.36, 0.16, 0.82), '#ffffff', [cx, 0.62, cz]).add(rod(0.03, 0.03, 1.55, 8), '#ffffff', [cx, 1.95, cz]);
  for (const x of [-0.42, 0.42]) other.add(rod(0.28, 0.28, 0.07, 22), '#8a4b26', [cx + x, 0.28, cz + 0.43], [PI / 2, 0, 0]).add(rod(0.2, 0.2, 0.09, 22), '#ffe9a8', [cx + x, 0.28, cz + 0.43], [PI / 2, 0, 0]);
  other.add(new THREE.ConeGeometry(1.0, 0.45, 16, 1), (x, y, z) => (y > 2.93 ? '#ffffff' : Math.round((atan2(z - cz, x - cx) / PI + 1) * 8) % 2 ? '#ff6f9c' : '#ffffff'), [cx, 2.76, cz]).add(cone(0.15, 0.42, 14), '#e0a052', [cx, 0.86, cz + 0.42], [PI, 0, 0]).add(ball(0.15, 14), '#fff3d6', [cx, 1.1, cz + 0.42]).add(ball(0.12, 14), '#ff7a9c', [cx, 1.25, cz + 0.42]);
  for (const x of [-12.5, 13]) { bench(other, x, -8.6); lamppost(other, x + 1.6, -8.4); }
  for (const [x, z, s] of [[-16.6, -7.6, 1.25], [17.2, -8, 1.2], [-22, -6, 1.4], [22.5, -5, 1.3]]) tree(green, x, z, s, rnd);
  for (let x = -26; x < 27; x += 3.4) tree(green, x + rnd.of(-0.8, 0.8), rnd.of(-22, -19), rnd.of(1.9, 2.4), rnd, ['#5aa84c', '#6ab456', '#4f9d46']);
  hills(green);
  out.add(stone.mesh({ map: stonework('#f4ead4', '#e6dabf', '#cabd9f', rnd), tile: 5 }), other.mesh({ side: THREE.DoubleSide }), green.mesh());
  flowers(out, rnd, Array.from({ length: 70 }, (_, i) => [(i % 2 ? 1 : -1) * rnd.of(6, 14.6), rnd.of(0.6, 0.78), rnd.of(-9.9, -9.4)]));

  // Pigeons looking for crumbs.
  const bird = new Pile().add(ball(1, 12), '#8d97a8', [0, 0.17, 0], [0.15, 0, 0], [0.09, 0.09, 0.16]).add(ball(0.06, 10), '#5f6f8c', [0, 0.3, 0.13]).add(cone(0.02, 0.07, 6), '#ffb13a', [0, 0.295, 0.21], [PI / 2, 0, 0]).add(box(0.09, 0.02, 0.16), '#6d788c', [0, 0.17, -0.2], [0.2, 0, 0]);
  for (const s of [-1, 1]) bird.add(rod(0.01, 0.01, 0.1, 5), '#ff8a5a', [s * 0.035, 0.05, 0]).add(ball(0.012, 6), '#1b1b20', [s * 0.045, 0.31, 0.16]);
  const first = bird.mesh();
  [[-3.6, -5.9, 0.6], [-4.4, -5.6, 2.2], [4.6, -5.9, -0.9], [6.7, -5.2, -2]].forEach(([x, z, turn], i) => { const m = i ? first.clone() : first; m.position.set(x, 0, z); m.rotation.y = turn; out.add(m); ticks.push((t) => { const k = (t + i * 1.7) % 4.5; m.rotation.x = k < 1.6 ? max(0, sin(k * 12)) * 0.55 : 0; m.rotation.y = turn + (k > 3 ? sin((k - 3) / 1.5 * PI) * 0.7 : 0); }); });
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#d4ecf9', 32, 120], light: { color: '#fff1d6', power: 2.45, from: [3.5, 6.5, 4.8], all: 0.8, rim: '#bcd7ff' }, turn: 0.9, far: 14 };
}

// ---------- museum, inside ----------

/** The bones of a tyrannosaurus, 7 long, looking towards x. */
function skeleton() {
  const c = '#f4ead0', d = '#dccfae', body = new Pile(), v = (p) => new THREE.Vector3(...p);
  const back = new THREE.CatmullRomCurve3([[-3.9, 2.15, 0], [-2.7, 1.95, 0], [-1.3, 2.12, 0], [0, 2.3, 0], [0.9, 2.42, 0], [1.6, 2.72, 0], [2.0, 3.12, 0], [2.3, 3.42, 0]].map(v));
  for (let i = 0; i <= 44; i++) {
    const u = i / 44, p = back.getPoint(u), r = 0.045 + 0.085 * sin(min(1, u * 1.15) * PI * 0.62), way = back.getTangent(u), tip = atan2(way.y, way.x);
    body.add(ball(1, 9), c, [p.x, p.y, 0], [0, 0, tip], [r * 0.62, r, r]);
    body.add(cone(r * 0.55, r * 3, 6), d, [p.x - sin(tip) * r * 1.5, p.y + cos(tip) * r * 1.5, 0], [0, 0, tip + 0.25]);
  }
  body.add(new THREE.TubeGeometry(back, 40, 0.04, 6), d);
  for (let i = 0; i < 9; i++) {              // ribs
    const u = i / 8, p = back.getPoint(0.6 + u * 0.24), size = 0.62 + 0.5 * sin((u * 0.75 + 0.2) * PI);
    for (const s of [-1, 1]) body.add(tube([[p.x, p.y, 0], [p.x - 0.02, p.y - 0.12 * size, s * 0.34 * size], [p.x + 0.04, p.y - 0.55 * size, s * 0.46 * size], [p.x + 0.12, p.y - 0.95 * size, s * 0.3 * size], [p.x + 0.17, p.y - 1.1 * size, s * 0.06]], 0.036, 14, 6), c);
  }
  bone(body, [0.95, 1.32, 0], [1.75, 1.72, 0], 0.045, d);
  body.add(lumpy(ball(1, 14), 0.06, 2), c, [-0.12, 2.14, 0], [0, 0, 0.15], [0.52, 0.27, 0.27]);
  for (const [s, k] of [[1, 0.34], [-1, -0.3]]) {              // legs, one in front of the other
    const z = s * 0.36, hip = [-0.05, 2.08, z], knee = [0.42 + k, 1.38, z * 1.15], heel = [-0.18 + k * 1.5, 0.72, z * 1.15], foot = [0.02 + k * 1.7, 0.12, z * 1.15];
    bone(body, hip, knee, 0.095, c); bone(body, knee, heel, 0.07, c); bone(body, heel, foot, 0.06, c);
    for (const a of [-0.45, 0, 0.45]) { const toe = [foot[0] + cos(a) * 0.4, 0.06, foot[2] + sin(a) * 0.4]; bone(body, foot, toe, 0.04, c); stick(body, toe, [toe[0] + cos(a) * 0.17, 0.0, toe[2] + sin(a) * 0.17], 0.05, d, 0.005, 6); }
    const elbow = [1.98, 1.98, z * 0.95], hand = [2.32, 2.1, z * 0.95];              // tiny arms
    bone(body, [1.68, 2.22, z * 0.8], elbow, 0.036, c); bone(body, elbow, hand, 0.028, c);
    for (const a of [-0.3, 0.3]) stick(body, hand, [hand[0] + 0.14, hand[1] - 0.09, hand[2] + a * 0.22], 0.025, d, 0.004, 6);
  }
  // The skull: a side view with holes in it, that gets narrower towards the nose.
  const head = new Pile();
  const slab = (points, holes, wide, tip = 0) => {
    const s = new THREE.Shape(); s.moveTo(...points[0]); s.splineThru(points.slice(1).map((p) => new THREE.Vector2(...p)));
    for (const [x, y, rx, ry, turn] of holes) { const q = new THREE.Path(); q.absellipse(x, y, rx, ry, 0, PI * 2, true, turn || 0); s.holes.push(q); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: wide, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 14 }), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, (p.getZ(i) - wide / 2) * (1 - 0.52 * max(0, p.getX(i)) / 1.6));
    geo.computeVertexNormals();
    head.add(geo, c, [0, 0, 0], [0, 0, tip]);
  };
  slab([[0, 0.02], [-0.08, 0.36], [0.16, 0.72], [0.62, 0.74], [1.1, 0.63], [1.5, 0.46], [1.64, 0.22], [1.5, 0.06], [0.85, 0.1], [0.4, 0.04], [0, 0.02]], [[0.42, 0.5, 0.13, 0.15], [0.13, 0.36, 0.07, 0.17, -0.2], [0.86, 0.4, 0.17, 0.12, -0.15], [1.36, 0.36, 0.07, 0.05]], 0.46);
  slab([[0, 0], [0.1, -0.24], [0.7, -0.27], [1.35, -0.2], [1.54, -0.04], [1.2, -0.05], [0.6, -0.04], [0.2, 0.02], [0, 0]], [[0.45, -0.13, 0.12, 0.04]], 0.4, -0.3);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const x = 0.62 + i * 0.108, z = s * 0.21 * (1 - 0.52 * x / 1.6), big = 0.13 + 0.06 * sin(i * 2.4);
    head.add(cone(0.032, big, 6), '#fffaf0', [x, 0.07 - big / 2, z], [PI, 0, 0]);
    if (i % 2) head.add(cone(0.028, 0.12, 6), '#fffaf0', [x * cos(-0.3), x * sin(-0.3) + 0.02, z * 0.9], [0, 0, -0.3]);
  }
  const skull = at(head.mesh({ side: THREE.DoubleSide }), 2.18, 3.25, 0);
  skull.rotation.z = -0.06;
  return { object: group(body.mesh(), skull), skull };
}

/** The bones of a flying reptile, seen from below. It looks towards z. */
function flyer() {
  const c = '#f4ead0', b = new Pile();
  for (let i = 0; i < 9; i++) b.add(ball(1, 8), c, [0, sin(i * 0.4) * 0.04, 0.35 - i * 0.12], [0, 0, 0], [0.07, 0.055, 0.05]);
  for (const s of [-1, 1]) {
    bone(b, [s * 0.05, 0.02, 0.22], [s * 0.5, 0.14, 0.02], 0.032, c); bone(b, [s * 0.5, 0.14, 0.02], [s * 0.98, 0.12, 0.3], 0.028, c); bone(b, [s * 0.98, 0.12, 0.3], [s * 1.55, 0.08, 0.05], 0.022, c); stick(b, [s * 1.55, 0.08, 0.05], [s * 2.05, -0.04, -0.4], 0.022, c, 0.006);
    for (const a of [-0.12, 0, 0.12]) stick(b, [s * 0.98, 0.12, 0.3], [s * (1.0 + a), 0.05, 0.48], 0.014, c, 0.004, 5);
    for (let i = 0; i < 4; i++) b.add(ring(0.13 - i * 0.015, 0.014, 12, PI), c, [0, 0, 0.24 - i * 0.11], [0, 0, PI]);
    bone(b, [s * 0.06, 0, -0.6], [s * 0.22, -0.06, -0.86], 0.02, c); stick(b, [s * 0.22, -0.06, -0.86], [s * 0.2, -0.1, -1.12], 0.018, c, 0.008);
  }
  b.add(tube([[0, 0.02, 0.35], [0, 0.1, 0.5], [0, 0.12, 0.62]], 0.045, 8), c).add(ball(1, 14), c, [0, 0.14, 0.7], [0, 0, 0], [0.09, 0.1, 0.14]).add(cone(0.06, 0.62, 8), c, [0, 0.03, 1.05], [PI / 2 + 0.28, 0, 0]).add(cone(0.05, 0.42, 8), c, [0, 0.28, 0.46], [-PI / 2 + 0.45, 0, 0]);
  for (const s of [-1, 1]) b.add(ball(0.032, 8), '#2f2a2a', [s * 0.075, 0.17, 0.76]);
  return b.mesh();
}

export function museumInside() {
  const rnd = dice(73), out = new THREE.Group(), ticks = [];
  const W = 18, D = 15, H = 6.6, back = -9, side = W / 2;
  out.add(sky('#2b3550', '#3a4566', '#4a5678'));
  const marble = texture(512, 512, (x, w, h) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const pale = (i + j) % 2; x.fillStyle = pale ? '#d3c8b2' : '#7f9a92'; x.fillRect(i * 128, j * 128, 128, 128); x.strokeStyle = pale ? 'rgba(150,130,100,.2)' : 'rgba(255,255,255,.28)'; x.lineWidth = 2; for (let k = 0; k < 3; k++) { const a = i * 128 + rnd.of(8, 110), b = j * 128 + rnd.of(8, 110); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + rnd.of(-14, 14), b + rnd.of(-14, 14), min(i * 128 + 126, a + rnd.of(8, 40)), min(j * 128 + 126, b + rnd.of(8, 40))); x.stroke(); } }
    x.strokeStyle = 'rgba(120,110,90,.4)'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.strokeRect(i * 128, -2, 128, 516); x.strokeRect(-2, i * 128, 516, 128); }
  }, { repeat: [4.5, 3.75] });
  const paper = texture(256, 256, (x, w, h) => { x.fillStyle = '#3f7f86'; x.fillRect(0, 0, w, h); x.fillStyle = '#478a91'; for (const [a, b] of [[64, 64], [192, 192]]) { for (let k = 0; k < 4; k++) { x.save(); x.translate(a, b); x.rotate(k * PI / 2); oval(x, 0, -27, 12, 22); x.restore(); } oval(x, a, b, 8); } }, { repeat: true });
  out.add(room({ W, D, H, back, floor: marble, rough: 0.32, paper, tile: 1.7 }));

  const b = new Pile(), gold = new Pile(), glass = new Pile();
  // Panels along the bottom of the walls, and half columns.
  b.add(box(W, 0.95, 0.1), '#7a4a2a', [0, 0.47, back + 0.05]).add(box(W, 0.1, 0.18), '#94603a', [0, 0.98, back + 0.08]).add(box(W, 0.34, 0.24), '#f6eedc', [0, H - 0.17, back + 0.12]);
  for (const s of [-1, 1]) { b.add(box(0.1, 0.95, D), '#7a4a2a', [s * (side - 0.05), 0.47, back + D / 2]).add(box(0.18, 0.1, D), '#94603a', [s * (side - 0.08), 0.98, back + D / 2]).add(box(0.24, 0.34, D), '#f6eedc', [s * (side - 0.12), H - 0.17, back + D / 2]); for (const x of [4.75, 8.75]) column(b, s * x, back + 0.25, 0, H - 0.3, 0.32); }

  // The wall painting behind the dinosaur: a long time ago, with a volcano.
  const mural = picture(8.6, 3.5, 0, 2.95, back + 0.04, 0, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#23305e'); g.addColorStop(0.55, '#7a4a78'); g.addColorStop(0.85, '#e0825a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffd98a'; oval(x, w * 0.16, h * 0.3, h * 0.11); x.fillStyle = '#fff'; for (let i = 0; i < 40; i++) oval(x, rnd() * w, rnd() * h * 0.4, rnd.of(0.8, 2));
    shape(x, '#3d2c52', [w * 0.5, h * 0.86], [w * 0.69, h * 0.3], [w * 0.75, h * 0.3], [w * 0.98, h * 0.86]);
    shape(x, '#ff7a2a', [w * 0.69, h * 0.3], [w * 0.75, h * 0.3], [w * 0.755, h * 0.42], [w * 0.74, h * 0.37], [w * 0.727, h * 0.56], [w * 0.712, h * 0.38], [w * 0.695, h * 0.44]);
    x.fillStyle = 'rgba(70,52,86,.85)'; for (let i = 0; i < 7; i++) oval(x, w * (0.72 + i * 0.024), h * (0.25 - i * 0.034), h * (0.045 + i * 0.012));
    x.fillStyle = '#2c4a4c'; oval(x, w * 0.2, h * 1.0, w * 0.4, h * 0.22); x.fillStyle = '#1f3a3c'; oval(x, w * 0.8, h * 1.06, w * 0.5, h * 0.24);
    const far = (cx, cy, s, f) => { x.save(); x.translate(cx, cy); x.scale(s * f, s); x.fillStyle = '#2a2546'; oval(x, 0, 0, 52, 24); x.strokeStyle = '#2a2546'; x.lineCap = 'round'; x.lineWidth = 15; x.beginPath(); x.moveTo(40, -6); x.quadraticCurveTo(76, -20, 80, -76); x.stroke(); oval(x, 90, -80, 17, 9); x.lineWidth = 9; x.beginPath(); x.moveTo(-44, 0); x.quadraticCurveTo(-80, 4, -108, 24); x.stroke(); x.lineWidth = 13; for (const a of [-26, 26]) { x.beginPath(); x.moveTo(a, 10); x.lineTo(a, 42); x.stroke(); } x.restore(); };
    far(w * 0.3, h * 0.74, 0.9, 1); far(w * 0.44, h * 0.8, 0.5, -1);
    for (const [px, s] of [[0.06, 1], [0.95, 1.15], [0.56, 0.6]]) { x.strokeStyle = '#16292c'; x.lineWidth = 13 * s; x.beginPath(); x.moveTo(w * px, h); x.quadraticCurveTo(w * px + 14 * s, h * 0.75, w * px + 4 * s, h * (1 - 0.5 * s)); x.stroke(); x.fillStyle = '#16292c'; for (let k = 0; k < 7; k++) { x.save(); x.translate(w * px + 4 * s, h * (1 - 0.5 * s)); x.rotate(k / 6 * PI - PI); oval(x, 48 * s, 0, 52 * s, 10 * s); x.restore(); } }
  }, 120);
  mural.receiveShadow = true;
  out.add(mural);
  const frame = (w, h, x, y, z, turn) => { const c = cos(turn), s = sin(turn), t = 0.13; for (const [dx, dy, a, e] of [[0, h / 2, w + t * 2, t], [0, -h / 2, w + t * 2, t], [-w / 2, 0, t, h], [w / 2, 0, t, h]]) gold.add(box(a, e, 0.12), '#e0a92e', [x + dx * c, y + dy, z - dx * s], [0, turn, 0]); };
  frame(8.6, 3.5, 0, 2.95, back + 0.07, 0);
  out.add(picture(4.6, 0.72, 0, 5.32, back + 0.08, 0, (x, w, h) => { x.fillStyle = '#5b3820'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffd98a'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16); x.letterSpacing = '12px'; words(x, 'DINOSAURS', w / 2 + 6, h / 2 + 4, 82, '#ffd98a'); }));

  // The dinosaur on its stand, with a rope in front.
  const stand = -7.55;
  b.add(box(8.6, 0.28, 2.1), '#4a3527', [0, 0.14, stand]).add(box(8.4, 0.06, 1.9), '#e3cb98', [0, 0.3, stand]);
  for (let i = 0; i < 26; i++) { const s = rnd.of(0.04, 0.13); b.add(lumpy(ball(1, 8), 0.12, i), '#b59a6b', [rnd.of(-4, 4), 0.33, stand + rnd.of(-0.85, 0.85)], [0, 0, 0], [s * 1.3, s, s]); }
  const rex = skeleton();
  rex.object.position.set(0.1, 0.33, stand); rex.object.rotation.y = -0.16;
  out.add(rex.object);
  b.add(rod(0.03, 0.03, 1.9, 8), '#39434d', [-0.02, 1.25, stand - 0.02]).add(rod(0.03, 0.03, 2.5, 8), '#39434d', [1.75, 1.55, stand + 0.2]);
  out.add(picture(1.5, 0.46, -3, 0.66, -5.83, 0, (x, w, h) => { x.fillStyle = '#f0c14a'; x.fillRect(0, 0, w, h); words(x, 'T. REX', w / 2, h / 2 + 3, 58, '#4a2f12'); }));
  b.add(box(1.6, 0.56, 0.07), '#4a3527', [-3, 0.66, -5.88]).add(box(0.12, 0.5, 0.06), '#4a3527', [-3, 0.2, -5.9]).add(box(0.7, 0.05, 0.3), '#4a3527', [-3, 0.025, -5.9]);
  const posts = [-4.5, -1.5, 1.5, 4.5];
  posts.forEach((x, i) => { gold.add(rod(0.17, 0.2, 0.06, 20), '#e0a92e', [x, 0.03, -6.05]).add(rod(0.03, 0.03, 0.92, 10), '#e0a92e', [x, 0.5, -6.05]).add(ball(0.065, 12), '#e0a92e', [x, 1.0, -6.05]); if (i) b.add(tube([[x - 3, 0.88, -6.05], [x - 2.2, 0.66, -6.05], [x - 1.5, 0.58, -6.05], [x - 0.8, 0.66, -6.05], [x, 0.88, -6.05]], 0.04, 22), '#c22f3a'); });

  // The flying one hangs from the ceiling.
  const fly = flyer(); fly.position.y = -1.9;
  const wires = new Pile().add(rod(0.008, 0.008, 1.95, 4), '#e8eef5', [-0.5, -0.9, 0]).add(rod(0.008, 0.008, 1.95, 4), '#e8eef5', [0.5, -0.9, 0]).mesh({ cast: false });
  const hung = at(group(fly, wires), -6.15, 6.6, -6.3); hung.rotation.set(0.12, 0.45, 0);
  out.add(hung);
  ticks.push((t) => { hung.rotation.z = sin(t * 0.9) * 0.05; hung.rotation.y = 0.45 + sin(t * 0.35) * 0.18; });

  // A mummy's golden case.
  const mx = -7.05, mz = -7.6;
  b.add(box(1.7, 0.3, 1.2), '#4a3527', [mx, 0.15, mz]);
  b.add(spun(finer([[0, 0], [0.3, 0], [0.36, 0.08], [0.3, 0.45], [0.4, 1.15], [0.5, 1.58], [0.42, 1.78], [0.3, 1.9], [0, 1.95]]), 30), (x, y) => { const k = Math.floor(y * 6.5 + 0.001); return y > 1.75 ? '#e8b030' : k % 3 === 0 ? '#2461a8' : k % 3 === 1 ? '#e8b030' : '#d2543a'; }, [mx, 0.3, mz], [0, 0, 0], [1, 1, 0.62]);
  b.add(ball(1, 24), (x, y) => (Math.floor(y * 13) % 2 ? '#2461a8' : '#e8b030'), [mx, 2.34, mz - 0.02], [0, 0, 0], [0.42, 0.42, 0.3]);
  for (const s of [-1, 1]) { b.add(ball(1, 14), (x, y) => (Math.floor(y * 13) % 2 ? '#2461a8' : '#e8b030'), [mx + s * 0.3, 2.0, mz + 0.12], [0, 0, s * 0.18], [0.12, 0.3, 0.13]).add(ball(1, 10), '#ffffff', [mx + s * 0.1, 2.38, mz + 0.29], [0, 0, 0], [0.06, 0.038, 0.03]).add(ball(0.027, 8), '#1b1b20', [mx + s * 0.1, 2.38, mz + 0.318]).add(box(0.15, 0.022, 0.03), '#1b2b52', [mx + s * 0.11, 2.45, mz + 0.29], [0, 0, s * 0.1]); stick(b, [mx + s * 0.4, 1.66, mz + 0.18], [mx - s * 0.12, 1.42, mz + 0.38], 0.075, '#f0c14a'); stick(b, [mx - s * 0.1, 1.2, mz + 0.42], [mx - s * 0.24, 1.85, mz + 0.4], 0.028, s > 0 ? '#2461a8' : '#d2543a'); }
  b.add(ball(1, 18), '#f0c14a', [mx, 2.32, mz + 0.14], [0, 0, 0], [0.23, 0.29, 0.17]).add(ball(1, 8), '#d99a1e', [mx, 2.3, mz + 0.31], [0, 0, 0], [0.03, 0.055, 0.035]).add(box(0.12, 0.022, 0.03), '#a8641a', [mx, 2.19, mz + 0.285]).add(rod(0.05, 0.035, 0.24, 10), '#2461a8', [mx, 1.98, mz + 0.28]).add(ball(0.05, 10), '#d2543a', [mx, 2.72, mz + 0.16]);
  // A suit of armour with a spear.
  const kx = 7.1, kz = -7.55, steel = new Pile(), s1 = '#c3ccd8', s2 = '#8e99aa';
  b.add(box(1.5, 0.3, 1.2), '#4a3527', [kx, 0.15, kz]);
  for (const s of [-1, 1]) {
    steel.add(ball(1, 12), s2, [kx + s * 0.17, 0.38, kz + 0.1], [0, 0, 0], [0.12, 0.1, 0.22]).add(rod(0.115, 0.095, 0.5, 14), s1, [kx + s * 0.17, 0.65, kz]).add(ball(0.13, 12), s2, [kx + s * 0.17, 0.93, kz + 0.03]).add(rod(0.15, 0.12, 0.45, 14), s1, [kx + s * 0.16, 1.16, kz]);
    steel.add(ball(1, 14), s2, [kx + s * 0.43, 1.98, kz], [0, 0, s * -0.3], [0.2, 0.17, 0.2]); stick(steel, [kx + s * 0.47, 1.9, kz], [kx + s * 0.53, 1.52, kz + 0.06], 0.095, s1); steel.add(ball(0.11, 12), s2, [kx + s * 0.53, 1.5, kz + 0.06]); stick(steel, [kx + s * 0.53, 1.5, kz + 0.06], [kx + s * 0.5, 1.24, kz + 0.3], 0.08, s1); steel.add(ball(0.11, 12), s2, [kx + s * 0.5, 1.22, kz + 0.34]);
  }
  steel.add(spun([[0, 0], [0.34, 0], [0.27, 0.16], [0.24, 0.24], [0.36, 0.5], [0.38, 0.72], [0.24, 0.88], [0, 0.9]], 24), s1, [kx, 1.27, kz], [0, 0, 0], [1, 1, 0.72]).add(ball(1, 20), s1, [kx, 2.42, kz], [0, 0, 0], [0.24, 0.27, 0.25]).add(rod(0.255, 0.22, 0.24, 20), s2, [kx, 2.32, kz + 0.01]).add(box(0.34, 0.05, 0.1), '#22262e', [kx, 2.46, kz + 0.21]).add(cone(0.05, 0.2, 8), s2, [kx, 2.36, kz + 0.29], [PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) b.add(ball(1, 10), i % 2 ? '#e4483b' : '#c9362c', [kx, 2.72 + sin(i * 0.55) * 0.15, kz + 0.1 - i * 0.075], [0, 0, 0], [0.05, 0.11, 0.09]);
  b.add(rod(0.025, 0.025, 2.75, 8), '#7a4d28', [kx + 0.5, 1.7, kz + 0.34]); steel.add(cone(0.075, 0.34, 4), s1, [kx + 0.5, 3.22, kz + 0.34]);

  // Glass boxes: a giant gem and an old vase.
  const showcase = (x, z) => { b.add(box(0.86, 0.96, 0.86), '#6d4a34', [x, 0.48, z]).add(box(0.98, 0.09, 0.98), '#4a3527', [x, 1.0, z]).add(box(0.7, 0.03, 0.7), '#c22f3a', [x, 1.06, z]); glass.add(box(0.84, 1.0, 0.84), '#d8f4ff', [x, 1.55, z]); };
  showcase(5.55, -7.1); showcase(-5.45, -7.1); showcase(-7.6, -3.4); showcase(7.6, -3.4);
  const gem = at(new THREE.Mesh(new THREE.OctahedronGeometry(0.25), new THREE.MeshStandardMaterial({ color: '#ff4fa0', emissive: '#c4186c', emissiveIntensity: 0.55, roughness: 0.08, flatShading: true })), 5.55, 1.5, -7.1);
  gem.scale.set(1, 1.3, 1);
  const shine = at(glow('#ff8ac6', 1.7, 0.45), 5.55, 1.5, -7.0);
  out.add(gem, shine);
  ticks.push((t) => { gem.rotation.y = t * 0.8; gem.position.y = 1.5 + sin(t * 1.4) * 0.03; shine.material.opacity = 0.4 + sin(t * 2.2) * 0.1; });
  b.add(spun(finer([[0, 0], [0.12, 0], [0.13, 0.04], [0.1, 0.08], [0.24, 0.3], [0.25, 0.42], [0.12, 0.58], [0.1, 0.68], [0.15, 0.74], [0, 0.72]], 0.02), 24), (x, y) => { const k = y - 1.07; return k > 0.35 && k < 0.45 ? '#f0b45a' : k > 0.2 && k < 0.26 ? '#f0b45a' : k > 0.62 ? '#f0b45a' : '#7a2f22'; }, [-5.45, 1.07, -7.1]);
  for (const s of [-1, 1]) b.add(ring(0.12, 0.02, 14, PI), '#7a2f22', [-5.45 + s * 0.13, 1.6, -7.1], [0, 0, s > 0 ? -PI / 2 : PI / 2]);
  b.add(lumpy(ball(0.26, 18), 0.09, 4), '#5d5468', [-7.6, 1.32, -3.4]).add(spun([[0, 0], [0.2, 0], [0.12, 0.06], [0.05, 0.1], [0.05, 0.2], [0.2, 0.32], [0.24, 0.55], [0, 0.42]], 24), '#e8b030', [7.6, 1.07, -3.4]);

  // Paintings.
  const art = (w, h, x, y, z, turn, draw) => { out.add(picture(w, h, x, y, z, turn, draw, 140)); frame(w, h, x, y, z, turn); };
  const land = (x, w, h, top, low, field) => { const g = x.createLinearGradient(0, 0, 0, h * 0.7); g.addColorStop(0, top); g.addColorStop(1, low); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = field; x.fillRect(0, h * 0.68, w, h); };
  art(1.0, 1.26, -7.05, 3.72, back + 0.05, 0, (x, w, h) => { land(x, w, h, '#7fb6c9', '#e9dfa8', '#7d9a55'); x.fillStyle = '#5b3a24'; oval(x, w / 2, h * 0.4, w * 0.27, h * 0.27); x.beginPath(); x.roundRect(w * 0.23, h * 0.4, w * 0.54, h * 0.34, 20); x.fill(); x.fillStyle = '#3a4a3a'; oval(x, w / 2, h * 1.0, w * 0.42, h * 0.32); x.fillStyle = '#f0c79c'; oval(x, w / 2, h * 0.41, w * 0.18, h * 0.19); x.fillRect(w * 0.43, h * 0.55, w * 0.14, h * 0.16); oval(x, w / 2, h * 0.93, w * 0.2, h * 0.05); x.fillStyle = '#2b1d16'; oval(x, w * 0.43, h * 0.39, 5); oval(x, w * 0.57, h * 0.39, 5); x.strokeStyle = '#a8523a'; x.lineWidth = 4; x.beginPath(); x.arc(w / 2, h * 0.44, w * 0.08, 0.35, PI - 0.35); x.stroke(); });
  art(1.55, 1.2, 7.05, 4.35, back + 0.05, 0, (x, w, h) => { x.fillStyle = '#1f3f86'; x.fillRect(0, 0, w, h); x.lineWidth = 5; for (const [a, b, r] of [[0.25, 0.3, 26], [0.55, 0.42, 34], [0.5, 0.18, 14], [0.33, 0.6, 15]]) for (let k = 1; k <= 3; k++) { x.strokeStyle = ['#8fc4ec', '#5b93d6', '#f3e08a'][k - 1]; x.beginPath(); x.arc(a * w, b * h, r * k / 3, k, k + 5); x.stroke(); } x.fillStyle = '#ffe27a'; oval(x, w * 0.84, h * 0.2, 19); x.fillStyle = '#17284f'; oval(x, w * 0.5, h * 1.04, w * 0.7, h * 0.26); shape(x, '#0f1d2c', [w * 0.08, h], [w * 0.13, h * 0.3], [w * 0.2, h]); x.fillStyle = '#ffd98a'; for (let i = 0; i < 6; i++) x.fillRect(w * (0.36 + i * 0.09), h * 0.86, 8, 9); });
  for (const s of [-1, 1]) {
    art(2.3, 1.6, s * (side - 0.05), 3.3, -5.6, -s * PI / 2, s < 0 ? (x, w, h) => { land(x, w, h, '#4f9bd6', '#d8eef5', '#2f78b8'); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = (i * 71) % w, b = h * (0.74 + (i % 4) * 0.07); x.beginPath(); x.arc(a, b, 12, PI, 0); x.stroke(); } shape(x, '#7a4626', [w * 0.3, h * 0.64], [w * 0.74, h * 0.64], [w * 0.67, h * 0.8], [w * 0.37, h * 0.8]); x.fillStyle = '#5b3820'; x.fillRect(w * 0.51, h * 0.14, 7, h * 0.52); shape(x, '#fffaf0', [w * 0.5, h * 0.18], [w * 0.5, h * 0.58], [w * 0.31, h * 0.58]); shape(x, '#e4483b', [w * 0.54, h * 0.22], [w * 0.54, h * 0.58], [w * 0.72, h * 0.58]); } : (x, w, h) => { land(x, w, h, '#e9b86a', '#f7e2ae', '#b5773c'); x.fillStyle = '#4f7fb0'; x.beginPath(); x.roundRect(w * 0.4, h * 0.58, w * 0.2, h * 0.32, 14); x.fill(); for (const [a, b, r] of [[0.5, 0.26, 36], [0.33, 0.4, 30], [0.67, 0.38, 31], [0.5, 0.52, 27]]) { x.strokeStyle = '#3f7a3a'; x.lineWidth = 5; x.beginPath(); x.moveTo(w / 2, h * 0.62); x.lineTo(a * w, b * h); x.stroke(); x.fillStyle = '#ffb81c'; for (let k = 0; k < 12; k++) oval(x, a * w + cos(k * PI / 6) * r * 0.72, b * h + sin(k * PI / 6) * r * 0.72, r * 0.42, r * 0.2, k * PI / 6); x.fillStyle = '#6b3f1c'; oval(x, a * w, b * h, r * 0.45); } });
    art(1.5, 1.9, s * (side - 0.05), 3.3, -1.6, -s * PI / 2, (x, w, h) => { const [bg, skin, eye] = s < 0 ? ['#6a3f7c', '#aebccb', '#ffe14a'] : ['#8c2f3a', '#7cc355', '#ffffff']; x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = '#c22f3a'; oval(x, w / 2, h * 1.02, w * 0.44, h * 0.3); x.fillStyle = skin; x.beginPath(); x.roundRect(w * 0.27, h * 0.28, w * 0.46, h * 0.46, s < 0 ? 14 : 60); x.fill(); shape(x, '#ffc53a', [w * 0.28, h * 0.29], [w * 0.28, h * 0.12], [w * 0.4, h * 0.21], [w * 0.5, h * 0.09], [w * 0.6, h * 0.21], [w * 0.72, h * 0.12], [w * 0.72, h * 0.29]); for (const e of [0.4, 0.6]) { x.fillStyle = eye; oval(x, w * e, h * 0.46, 17); x.fillStyle = '#1b1b20'; oval(x, w * e, h * 0.46, 7); } x.strokeStyle = '#1b1b20'; x.lineWidth = 5; x.beginPath(); x.arc(w / 2, h * 0.56, w * 0.12, 0.3, PI - 0.3); x.stroke(); });
  }
  const pane = glass.mesh({ cast: false, receive: false, rough: 0.04, transparent: true, opacity: 0.2, depthWrite: false });
  pane.renderOrder = 2;
  out.add(b.mesh({ side: THREE.DoubleSide }), gold.mesh({ rough: 0.3, metalness: 0.35 }), steel.mesh({ rough: 0.28, metalness: 0.45 }), pane);
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: null, light: { color: '#fff1dc', power: 2.15, from: [2.6, 7, 5], all: 0.88, rim: '#cfe3ff' }, turn: 0.75, far: 12 };
}

// ---------- house, outside ----------

/** Painted boards for the walls of a house, and tiles for its roof. */
const siding = () => texture(256, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(0, i * 32, 0, i * 32 + 32); g.addColorStop(0, '#ffffff'); g.addColorStop(0.82, '#eeeeee'); g.addColorStop(0.88, '#b9b9b9'); g.addColorStop(1, '#dcdcdc'); x.fillStyle = g; x.fillRect(0, i * 32, w, 32); } }, { repeat: true });
const shingles = (rnd) => texture(256, 256, (x, w, h) => { x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let i = -1; i < 8; i++) { const v = Math.round(rnd.of(214, 255)); x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.roundRect(i * 32 + (r % 2) * 16 + 1, r * 32 - 6, 30, 34, [0, 0, 9, 9]); x.fill(); } }, { repeat: true });

/** A window with a white frame. at = the middle; big = [wide, high]. */
function pane(pile, x, y, z, w, h, { frame = '#ffffff', glass = '#8fd0f0', low = '#cdeefb', bars = 1 } = {}) {
  pile.add(box(w + 0.22, h + 0.22, 0.1), frame, [x, y, z]).add(box(w, h, 0.12), (_, py) => (py > y ? glass : low), [x, y, z + 0.01]).add(box(w + 0.36, 0.1, 0.24), frame, [x, y - h / 2 - 0.12, z + 0.05]).add(box(w, 0.055, 0.15), frame, [x, y, z + 0.01]);
  for (let i = 1; i <= bars; i++) pile.add(box(0.055, h, 0.15), frame, [x - w / 2 + w * i / (bars + 1), y, z + 0.01]);
}
function flowerbox(pile, x, y, z, w, rnd) {
  pile.add(box(w, 0.2, 0.26), '#a5622a', [x, y, z]);
  for (let i = 0, n = Math.round(w / 0.13); i < n; i++) { const px = x - w / 2 + 0.08 + i * (w - 0.16) / (n - 1); pile.add(ball(0.09, 8), '#3f9142', [px, y + 0.13, z + rnd.of(-0.04, 0.06)]).add(ball(0.055, 8), rnd.pick(['#ff5f8f', '#ffd23a', '#ffffff', '#e4483b']), [px + rnd.of(-0.03, 0.03), y + 0.23 + rnd.of(-0.02, 0.05), z + rnd.of(-0.02, 0.09)]); }
}

export function house() {
  const rnd = dice(83), out = new THREE.Group(), ticks = [];
  out.add(sky('#3a8fe0', '#86c8f4', '#dcf1fa'), clouds([[-28, 19, -52, 4.4], [2, 26, -60, 5], [30, 18, -50, 4.4], [-54, 17, -24, 4], [55, 19, -22, 4.2]]));
  out.add(lawn(rnd));
  const doorway = 1.75;
  out.add(rug(1.7, 14.6, matte(texture(256, 1024, (x) => { for (let r = 0; r < 14; r++) { x.fillStyle = rnd.pick(['#c2b59d', '#b6a88f', '#ccc0aa']); x.beginPath(); x.roundRect(14 + rnd.of(-5, 5), r * 73 + 5, 226 + rnd.of(-8, 8), 63, 16); x.fill(); } }), { transparent: true }), doorway, -0.9));

  const boards = new Pile(), tiles = new Pile(), other = new Pile(), bricks = new Pile(), green = new Pile();
  const wall = '#ffe08f', trim = '#ffffff', roof = '#c8473c', F = -10;              // F = the front wall
  // A roof: two slabs that lean on each other. It runs along x, or along z when across is set.
  const slabs2 = (pile, x, y, z, long, half, rise, color, across = false) => { const deep = Math.hypot(half, rise), lean = atan2(rise, half); for (const s of [-1, 1]) pile.add(across ? box(deep, 0.16, long) : box(long, 0.16, deep), color, [x + (across ? s * half / 2 : 0), y - rise / 2, z + (across ? 0 : s * half / 2)], across ? [0, 0, -s * lean] : [s * lean, 0, 0]); };
  const gable = (pile, x, w, h, top, z, deep, color) => pile.add(flat([[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, top], [-w / 2, h]], deep), color, [x, 0, z]);

  boards.add(box(9, 2.75, 5), wall, [0, 1.38, F - 2.5]);
  for (const s of [-1, 1]) boards.add(flat([[-2.5, 0], [2.5, 0], [0, 2.2]], 0.2), wall, [s * 4.4, 2.75, F - 2.5], [0, PI / 2, 0]);
  slabs2(tiles, 0, 5.12, F - 2.5, 9.9, 3.05, 2.72, roof);
  gable(boards, -2.35, 4.1, 2.75, 5.02, F - 1.2, 4, wall);
  slabs2(tiles, -2.35, 5.24, F - 1.05, 4.5, 2.5, 2.77, roof, true);
  other.add(box(9.2, 0.34, 5.2), '#a9a39a', [0, 0.17, F - 2.5]).add(box(4.3, 0.34, 4.1), '#a9a39a', [-2.35, 0.17, F - 1.2]);
  for (const x of [-4.4, -0.3]) other.add(box(0.16, 2.75, 0.16), trim, [x, 1.38, F + 0.78]);
  for (const s of [-1, 1]) { const lean = atan2(2.77, 2.5); other.add(box(3.74, 0.2, 0.1), trim, [-2.35 + s * 1.25, 5.14 - 1.385, F + 1.22], [0, 0, -s * lean]); }
  other.add(box(9.9, 0.14, 0.12), trim, [0, 2.46, F + 0.6]);
  // Windows, shutters and flower boxes.
  pane(other, -2.35, 1.42, F + 0.82, 1.5, 1.2, { bars: 2 }); pane(other, 3.7, 1.5, F + 0.02, 0.9, 1.1);
  for (const s of [-1, 1]) { for (const [x, y, z, h] of [[-2.35 + s * 1.12, 1.42, F + 0.84, 1.42], [3.7 + s * 0.76, 1.5, F + 0.04, 1.32]]) { other.add(box(0.36, h, 0.08), '#2f8f8a', [x, y, z]); for (let i = 0; i < 6; i++) other.add(box(0.28, 0.05, 0.1), '#257a76', [x, y - h / 2 + 0.14 + i * (h - 0.28) / 5, z + 0.01]); } }
  flowerbox(other, -2.35, 0.66, F + 1.0, 1.7, rnd); flowerbox(other, 3.7, 0.8, F + 0.2, 1.15, rnd);
  other.add(flat(arch(1.12, 1.35), 0.1), trim, [-2.35, 2.95, F + 0.84]).add(flat(arch(0.9, 1.16), 0.12), '#8fd0f0', [-2.35, 3.05, F + 0.85]).add(box(0.06, 1.15, 0.14), trim, [-2.35, 3.62, F + 0.86]).add(box(0.9, 0.06, 0.14), trim, [-2.35, 3.55, F + 0.86]);
  // The porch and the red front door.
  other.add(box(4.5, 0.2, 1.7), '#c9b79a', [2.3, 0.24, F + 0.85]).add(box(1.9, 0.12, 0.4), '#d8c8ae', [doorway, 0.08, F + 1.85]);
  tiles.add(box(4.9, 0.14, 2.05), roof, [2.35, 2.62, F + 0.95], [0.2, 0, 0]);
  other.add(box(4.8, 0.16, 0.12), trim, [2.35, 2.34, F + 1.82]);
  for (const x of [0.6, 2.9, 4.4]) other.add(rod(0.075, 0.085, 2.0, 12), trim, [x, 1.32, F + 1.62]).add(box(0.24, 0.1, 0.24), trim, [x, 0.38, F + 1.62]).add(box(0.24, 0.1, 0.24), trim, [x, 2.24, F + 1.62]);
  for (let x = 3.05; x < 4.35; x += 0.17) other.add(box(0.05, 0.55, 0.05), trim, [x, 0.66, F + 1.62]);
  other.add(box(1.5, 0.08, 0.1), trim, [3.65, 0.96, F + 1.62]);
  other.add(box(1.24, 2.02, 0.12), trim, [doorway, 1.33, F + 0.04]).add(box(0.98, 1.88, 0.14), '#d8362c', [doorway, 1.28, F + 0.06]).add(ball(0.055, 12), '#ffc53a', [doorway + 0.37, 1.2, F + 0.17]).add(box(1.0, 0.03, 0.55), '#7a5a3a', [doorway, 0.36, F + 0.5]);
  for (const s of [-1, 1]) other.add(box(0.36, 0.62, 0.05), '#b52a22', [doorway + s * 0.23, 0.82, F + 0.13]).add(flat(arch(0.34, 0.62), 0.05), '#ffe9a8', [doorway + s * 0.21, 1.35, F + 0.13]);
  other.add(box(0.07, 0.07, 0.2), '#39434d', [doorway + 0.86, 1.72, F + 0.1]).add(rod(0.09, 0.06, 0.2, 10), '#ffe9a8', [doorway + 0.86, 1.6, F + 0.2]);
  // The chimney, with smoke.
  bricks.add(box(0.85, 2.7, 0.75), '#ffffff', [3.1, 4.55, F - 2.2]); other.add(box(1.02, 0.16, 0.92), '#d9d2c5', [3.1, 5.92, F - 2.2]);
  const puffs = many(ball(1, 12), new THREE.MeshBasicMaterial({ color: '#f4f7fa', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }), Array.from({ length: 6 }, () => ({ at: [0, 0, 0] }))), m = new THREE.Matrix4();
  out.add(puffs);
  ticks.push((t) => { for (let i = 0; i < 6; i++) { const u = (t * 0.16 + i / 6) % 1, r = 0.12 + u * 0.42 * min(1, (1 - u) * 4); m.makeScale(r, r * 0.85, r).setPosition(3.1 + u * u * 1.7 + sin(t + i * 2) * 0.05, 6.05 + u * 2.6, F - 2.2); puffs.setMatrixAt(i, m); } puffs.instanceMatrix.needsUpdate = true; });

  // A white fence with an open gate, and a letterbox.
  const pickets = [];
  for (let x = -26; x <= 26; x += 0.27) if (x < doorway - 1.05 || x > doorway + 1.05) pickets.push(x);
  for (const x of pickets) other.add(flat([[-0.075, 0], [0.075, 0], [0.075, 0.68], [0, 0.8], [-0.075, 0.68]], 0.04), trim, [x, 0.04, -6.75]);
  for (const [a, e] of [[-26, doorway - 1.05], [doorway + 1.05, 26]]) for (const y of [0.24, 0.55]) other.add(box(e - a, 0.07, 0.05), '#eef1f3', [(a + e) / 2, y, -6.79]);
  for (const s of [-1, 1]) other.add(box(0.15, 1.0, 0.15), trim, [doorway + s * 1.02, 0.5, -6.77]).add(ball(0.1, 12), trim, [doorway + s * 1.02, 1.07, -6.77]);
  other.add(box(0.09, 1.0, 0.09), '#8a5a2c', [3.45, 0.5, -6.45]).add(box(0.3, 0.2, 0.5), '#2a7fe0', [3.45, 1.08, -6.4]).add(rod(0.15, 0.15, 0.5, 18), '#2a7fe0', [3.45, 1.18, -6.4], [PI / 2, 0, 0]).add(box(0.025, 0.26, 0.05), '#e4392f', [3.63, 1.3, -6.35]).add(box(0.025, 0.1, 0.14), '#e4392f', [3.63, 1.4, -6.3]);

  // A big tree with a tyre swing, and a dog house.
  const tx = -7.3, tz = -8.7;
  green.add(lumpy(rod(0.32, 0.5, 3.4, 12), 0.03, 2), '#7a4d28', [tx, 1.6, tz], [0, 0, 0], 1, { fade: 0.25 }); stick(green, [tx, 2.7, tz], [tx + 1.85, 3.35, tz + 0.35], 0.17, '#7a4d28', 0.1);
  for (const [x, y, z, r] of [[0, 4.6, 0, 1.55], [1.15, 4.35, 0.2, 1.05], [-1.25, 4.1, 0.1, 1.15], [0.3, 5.5, -0.2, 1.1], [-0.5, 3.9, 0.7, 0.85], [1.9, 3.95, 0.1, 0.65]]) green.add(lumpy(ball(1, 16), 0.06, x * 7), rnd.pick(['#4aa045', '#439643', '#56ab4c']), [tx + x, y, tz + z], [0, 0, 0], r, { fade: 0.32 });
  for (const [x, y, z] of [[0.7, 4.0, 1.05], [-0.9, 4.5, 1.1], [0.2, 5.2, 1.05], [-1.6, 3.8, 0.95], [1.5, 4.7, 0.95]]) green.add(ball(0.11, 10), '#e4392f', [tx + x, y, tz + z]);
  const swing = at(new Pile().add(rod(0.022, 0.022, 1.85, 6), '#d9b97a', [0, -0.92, 0]).add(new THREE.TorusGeometry(0.34, 0.13, 12, 26), '#2b2f36', [0, -2.2, 0]).mesh(), tx + 1.65, 3.28, tz + 0.32);
  swing.rotation.y = 0.5; out.add(swing);
  ticks.push((t) => { swing.rotation.x = sin(t * 1.5) * 0.14; });
  const hx = 7.1, hz = -8.2;
  gable(boards, hx, 1.3, 0.85, 1.4, hz, 1.3, '#7fc4ea'); slabs2(tiles, hx, 1.5, hz, 1.55, 0.85, 0.72, '#c8473c', true);
  other.add(flat(arch(0.62, 0.74), 0.04), '#2b2422', [hx, 0.03, hz + 0.66]).add(rod(0.2, 0.25, 0.13, 18), '#e4392f', [hx - 1.0, 0.07, hz + 0.75]).add(rod(0.17, 0.17, 0.03, 18), '#8a5a2c', [hx - 1.0, 0.13, hz + 0.75]);
  bone(other, [hx - 0.14, 1.05, hz + 0.7], [hx + 0.14, 1.05, hz + 0.7], 0.035, '#fffaf0');

  // Bushes and flowers in front of the walls, the neighbours, trees and hills.
  for (const [x, z, s] of [[-4.6, F + 1.25, 0.62], [-0.55, F + 1.3, 0.55], [4.95, F + 0.7, 0.75], [5.7, F, 0.9], [-5.3, F + 0.4, 0.85]]) bush(green, x, z, s, rnd.pick(['#3f9142', '#4aa045']));
  const spots = [];
  for (let i = 0; i < 46; i++) spots.push([rnd.of(-4.4, -0.3), rnd.of(0.12, 0.32), F + rnd.of(1.15, 1.7)]);
  for (let i = 0; i < 70; i++) { const x = rnd.of(-15, 15); if (abs(x - doorway) > 1.3) spots.push([x, rnd.of(0.06, 0.2), rnd.of(-7.3, -6.95)]); }
  flowers(out, rnd, spots);
  const home = (x, z, color, top) => { boards.add(box(6.5, 2.7, 4.5), color, [x, 1.35, z]); for (const s of [-1, 1]) boards.add(flat([[-2.25, 0], [2.25, 0], [0, 1.9]], 0.2), color, [x + s * 3.15, 2.7, z], [0, PI / 2, 0]); slabs2(tiles, x, 4.8, z, 7.2, 2.7, 2.3, top); const f = z + 2.26; pane(other, x - 1.9, 1.5, f, 1, 1); pane(other, x + 1.9, 1.5, f, 1, 1); other.add(box(1.15, 2.05, 0.1), trim, [x, 1.05, f]).add(box(0.92, 1.9, 0.12), top, [x, 0.98, f + 0.01]).add(ball(0.05, 8), '#ffc53a', [x + 0.33, 0.95, f + 0.1]); };
  home(-15.5, -14.5, '#a9d8c6', '#5f6f8c'); home(14.2, -14, '#f3b7a0', '#6a5a8c'); home(-26, -13, '#f4efe2', '#3f7a86'); home(25, -12.5, '#b9c9ee', '#b5623a');
  for (const [x, z, s] of [[10.2, -11.5, 1.35], [-11, -13, 1.3], [19.5, -10, 1.3], [-20.5, -10, 1.3], [7.2, -17, 1.8], [-6.5, -18, 1.9], [1, -20, 1.8]]) tree(green, x, z, s, rnd);
  hills(green);
  out.add(boards.mesh({ map: siding(), tile: 1.75, side: THREE.DoubleSide }), tiles.mesh({ map: shingles(rnd), tile: 1.7 }), other.mesh(), bricks.mesh({ map: stonework('#b5553c', '#9c4433', '#dcccb4', rnd), tile: 1.5 }), green.mesh());
  // A butterfly by the flowers.
  const wing = (s) => { const w = new THREE.Mesh(flat([[0, 0.02], [s * 0.13, 0.13], [s * 0.17, 0.05], [s * 0.1, -0.01], [s * 0.12, -0.1], [s * 0.04, -0.1], [0, -0.02]], 0.004), new THREE.MeshStandardMaterial({ color: '#ff9a2e', roughness: 0.8, side: THREE.DoubleSide })); return w; };
  const left = wing(-1), right = wing(1), moth = group(left, right);
  out.add(moth);
  ticks.push((t) => { const f = sin(t * 14) * 0.9; left.rotation.y = f; right.rotation.y = -f; moth.position.set(-2.6 + sin(t * 0.5) * 2.4, 1.35 + sin(t * 1.7) * 0.28, -7.6 + cos(t * 0.8) * 0.5); moth.rotation.z = sin(t * 0.9) * 0.3; });
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#dcf1fa', 32, 115], light: { color: '#fff0d2', power: 2.45, from: [3.4, 6.5, 4.8], all: 0.8, rim: '#bcd7ff' }, turn: 0.9, far: 14 };
}

// ---------- house, inside ----------

export function houseInside() {
  const rnd = dice(89), out = new THREE.Group(), ticks = [];
  const W = 17, D = 12, H = 6, back = -6.6, side = W / 2;
  out.add(sky('#3a8fe0', '#86c8f4', '#dcf1fa'));
  const paper = texture(256, 256, (x, w, h) => { x.fillStyle = '#f6d98e'; x.fillRect(0, 0, w, h); x.fillStyle = '#f9e2a4'; for (let i = 0; i < 4; i++) x.fillRect(i * 64, 0, 32, h); x.fillStyle = '#eec76c'; for (const [a, b] of [[48, 40], [112, 168], [176, 40], [240, 168]]) { oval(x, a, b, 4, 8); oval(x, a - 7, b + 4, 3, 6, 0.6); oval(x, a + 7, b + 4, 3, 6, -0.6); } }, { repeat: true });
  out.add(room({ W, D, H, back, floor: planks([4, 2.8]), paper, tile: 2.2 }));
  const b = new Pile(), bricks = new Pile(), white = '#ffffff', wood = '#a9713d';
  b.add(box(W, 0.3, 0.08), white, [0, 0.15, back + 0.04]).add(box(W, 0.22, 0.16), white, [0, H - 0.11, back + 0.08]);
  for (const s of [-1, 1]) b.add(box(0.08, 0.3, D), white, [s * (side - 0.04), 0.15, back + D / 2]).add(box(0.16, 0.22, D), white, [s * (side - 0.08), H - 0.11, back + D / 2]);

  // Stairs going up on the left.
  const steps = 10, sx = -4.55, wide = 1.25, sz = back + wide / 2 + 0.02;
  for (let i = 0; i < steps; i++) { const x = sx - i * 0.36, y = (i + 1) * 0.29; b.add(box(0.36, y - 0.05, wide), white, [x - 0.18, (y - 0.05) / 2, sz]).add(box(0.41, 0.07, wide + 0.06), wood, [x - 0.17, y - 0.03, sz + 0.02]).add(rod(0.03, 0.03, 0.86, 8), white, [x - 0.18, y + 0.4, sz + wide / 2 - 0.05]); }
  stick(b, [sx - 0.05, 1.18, sz + wide / 2 - 0.05], [sx - 3.7, 3.98, sz + wide / 2 - 0.05], 0.055, wood);
  b.add(box(0.16, 1.2, 0.16), wood, [sx + 0.02, 0.6, sz + wide / 2 - 0.05]).add(ball(0.12, 14), wood, [sx + 0.02, 1.28, sz + wide / 2 - 0.05]).add(box(0.5, 2.9, wide), white, [sx - 3.75, 1.45, sz]);
  b.add(box(0.72, 1.15, 0.05), '#f1ead9', [sx - 2.6, 0.72, sz + wide / 2 + 0.02]).add(ball(0.045, 10), '#ffc53a', [sx - 2.34, 0.75, sz + wide / 2 + 0.07]);
  b.add(box(0.06, 2.3, 1.05), white, [-side + 0.04, 4.05, sz]).add(box(0.07, 2.1, 0.85), '#8a6f8f', [-side + 0.05, 3.98, sz]);

  // The fireplace.
  const fx = -2.35, fz = back + 0.36;
  bricks.add(box(2.7, 2.0, 0.72), '#ffffff', [fx, 1.0, fz]).add(box(1.9, 4, 0.5), '#ffffff', [fx, 4.0, back + 0.25]);
  b.add(flat(arch(1.45, 1.3), 0.06), '#241c1a', [fx, 0.06, fz + 0.36]).add(box(3.0, 0.16, 0.98), wood, [fx, 2.06, fz + 0.06]).add(box(2.9, 0.1, 1.5), '#8b8f96', [fx, 0.05, fz + 0.4]);
  for (const [x, r] of [[-0.28, 0.25], [0.28, -0.25], [0, 0.05]]) b.add(rod(0.085, 0.085, 0.72, 10), '#7a4d28', [fx + x * 0.6, 0.2 + (x ? 0 : 0.13), fz + 0.5], [0, r, PI / 2 + r * 0.4]);
  for (const [x, s] of [[-0.22, 1.35], [0.2, 1.5], [0, 1.85]]) { const f = at(flame(s), fx + x, 0.25, fz + 0.5); out.add(f); ticks.push(f.tick); }
  for (const x of [-0.72, 0.72]) b.add(rod(0.03, 0.03, 0.55, 8), '#39434d', [fx + x, 0.36, fz + 0.72]).add(ball(0.05, 10), '#ffc53a', [fx + x, 0.66, fz + 0.72]);
  b.add(box(1.5, 0.04, 0.04), '#39434d', [fx, 0.42, fz + 0.72]);
  // On the shelf above it: a clock, candles and a little plant. Over that, everybody's picture.
  b.add(box(0.62, 0.08, 0.26), '#7a4a2a', [fx, 2.18, fz + 0.12]).add(rod(0.24, 0.24, 0.2, 24), '#7a4a2a', [fx, 2.42, fz + 0.12], [PI / 2, 0, 0]).add(rod(0.2, 0.2, 0.215, 24), '#fffaf0', [fx, 2.42, fz + 0.12], [PI / 2, 0, 0]).add(box(0.02, 0.14, 0.02), '#1b1b20', [fx, 2.48, fz + 0.235]).add(box(0.1, 0.02, 0.02), '#1b1b20', [fx + 0.045, 2.42, fz + 0.235]);
  for (const x of [-1.15, -0.92]) b.add(rod(0.05, 0.08, 0.06, 12), '#e0a92e', [fx + x, 2.17, fz + 0.12]).add(rod(0.035, 0.035, x < -1 ? 0.4 : 0.28, 10), '#fffaf0', [fx + x, 2.17 + (x < -1 ? 0.2 : 0.14), fz + 0.12]);
  b.add(rod(0.13, 0.1, 0.2, 14), '#2f8f8a', [fx + 1.05, 2.24, fz + 0.12]); for (let i = 0; i < 8; i++) b.add(ball(1, 8), i % 2 ? '#4aa045' : '#3f9142', [fx + 1.05 + sin(i * 0.8) * 0.12, 2.44 + (i % 3) * 0.05, fz + 0.12 + cos(i * 0.8) * 0.1], [cos(i * 0.8) * 0.7, 0, -sin(i * 0.8) * 0.7], [0.045, 0.13, 0.045]);
  const framed = (w, h, x, y, z, turn, draw, color = wood) => { const c = cos(turn), s = sin(turn); b.add(box(w + 0.2, h + 0.2, 0.06), color, [x, y, z], [0, turn, 0]); out.add(picture(w, h, x + s * 0.04, y, z + c * 0.04, turn, draw, 150)); };
  framed(1.55, 1.2, fx, 3.75, back + 0.54, 0, (x, w, h) => {
    x.fillStyle = '#a9dcea'; x.fillRect(0, 0, w, h); x.fillStyle = '#7cc355'; oval(x, w / 2, h * 1.12, w * 0.75, h * 0.4);
    const eyes = (cx, cy, d, r) => { for (const s of [-1, 1]) { x.fillStyle = '#fff'; oval(x, cx + s * d, cy, r); x.fillStyle = '#1b1b20'; oval(x, cx + s * d, cy, r * 0.5); } x.strokeStyle = '#1b1b20'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy + r * 1.2, r * 1.3, 0.3, PI - 0.3); x.stroke(); };
    x.fillStyle = '#8b5fe0'; x.beginPath(); x.roundRect(w * 0.05, h * 0.36, 54, 96, 26); x.fill(); eyes(w * 0.05 + 27, h * 0.52, 10, 8);
    x.fillStyle = '#e4392f'; x.beginPath(); x.roundRect(w * 0.32, h * 0.62, 46, 70, 12); x.fill(); x.fillStyle = '#efbd92'; oval(x, w * 0.32 + 23, h * 0.46, 25); eyes(w * 0.32 + 23, h * 0.44, 9, 6);
    x.fillStyle = '#8b99a8'; x.beginPath(); x.roundRect(w * 0.57, h * 0.62, 48, 70, 6); x.fill(); x.fillStyle = '#aebccb'; x.beginPath(); x.roundRect(w * 0.57 - 2, h * 0.32, 52, 46, 7); x.fill(); x.fillRect(w * 0.57 + 22, h * 0.22, 4, 18); eyes(w * 0.57 + 24, h * 0.44, 11, 7);
    x.fillStyle = '#b57a42'; oval(x, w * 0.88, h * 0.86, 23, 34); oval(x, w * 0.88, h * 0.6, 22); oval(x, w * 0.88 - 17, h * 0.48, 9); oval(x, w * 0.88 + 17, h * 0.48, 9); eyes(w * 0.88, h * 0.58, 8, 6);
  }, '#e0a92e');

  // The window, with the garden outside.
  const wx = 1.75, garden = texture(512, 384, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h * 0.7); g.addColorStop(0, '#5fb2ee'); g.addColorStop(1, '#d9f0fa'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; for (const [a, c, r] of [[110, 80, 26], [140, 70, 32], [172, 84, 24], [380, 120, 20], [404, 112, 26], [430, 122, 19]]) oval(x, a, c, r); x.fillStyle = '#7cc355'; oval(x, 120, 380, 260, 130); x.fillStyle = '#6ab44a'; oval(x, 420, 390, 240, 120); x.fillStyle = '#7a4d28'; x.fillRect(372, 190, 20, 110); x.fillStyle = '#3f9142'; for (const [a, c, r] of [[382, 170, 50], [345, 200, 34], [420, 200, 36]]) oval(x, a, c, r); x.fillStyle = '#fff'; for (let i = 0; i < 20; i++) { x.fillRect(i * 27 + 4, 306, 15, 60); } x.fillRect(0, 322, w, 8); for (let i = 0; i < 26; i++) { x.fillStyle = rnd.pick(['#ff6f9c', '#ffd23a', '#ffffff', '#e4483b']); oval(x, rnd() * w, rnd.of(352, 380), 6); } });
  out.add(at(new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.1), new THREE.MeshBasicMaterial({ map: garden, toneMapped: false })), wx, 3.3, back + 0.03));
  for (const [x, y, w, h] of [[wx, 4.42, 3.2, 0.16], [wx, 2.18, 3.4, 0.18], [wx - 1.5, 3.3, 0.16, 2.2], [wx + 1.5, 3.3, 0.16, 2.2], [wx - 0.48, 3.3, 0.08, 2.1], [wx + 0.48, 3.3, 0.08, 2.1], [wx, 3.3, 2.9, 0.08]]) b.add(box(w, h, 0.18), white, [x, y, back + 0.1]);
  b.add(rod(0.045, 0.045, 4.7, 10), '#7a4a2a', [wx, 4.68, back + 0.3], [0, 0, PI / 2]);
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(0.85, 2.85, 22, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, sin(p.getX(i) * PI * 9) * 0.06); g.computeVertexNormals(); b.add(g, '#2f8f8a', [wx + s * 1.78, 3.22, back + 0.3]).add(ball(0.09, 12), '#7a4a2a', [wx + s * 2.38, 4.68, back + 0.3]); }
  // The sofa under it, and a lamp and a plant beside it.
  const oz = back + 0.85, blue = '#3f74c8', soft = (x, y, z, X, Y, Z, color, tip = 0, seed = 1) => b.add(lumpy(new THREE.BoxGeometry(X, Y, Z, 8, 4, 6), 0.018, seed), color, [x, y, z], [tip, 0, 0]);
  soft(wx, 0.36, oz, 2.9, 0.42, 1.05, '#3566b4'); soft(wx, 0.98, oz - 0.42, 2.9, 1.1, 0.34, blue, -0.12, 2);
  for (const s of [-1, 1]) { soft(wx + s * 0.66, 0.66, oz + 0.08, 1.28, 0.24, 0.9, '#4b82d8', 0, s); soft(wx + s * 1.5, 0.62, oz + 0.02, 0.3, 0.78, 1.08, blue, 0, 3); b.add(rod(0.05, 0.04, 0.16, 8), '#5b3820', [wx + s * 1.35, 0.08, oz + 0.42]).add(rod(0.05, 0.04, 0.16, 8), '#5b3820', [wx + s * 1.35, 0.08, oz - 0.4]); }
  b.add(lumpy(new THREE.BoxGeometry(0.5, 0.5, 0.16, 6, 6, 3), 0.03, 4), '#ffc93c', [wx - 1.05, 0.98, oz + 0.02], [-0.3, 0.2, 0.12]).add(lumpy(new THREE.BoxGeometry(0.48, 0.48, 0.16, 6, 6, 3), 0.03, 6), '#e4483b', [wx + 1.08, 0.98, oz + 0.02], [-0.3, -0.2, -0.1]);
  const lx = wx - 2.35;
  b.add(rod(0.2, 0.24, 0.07, 18), '#7a4a2a', [lx, 0.04, oz - 0.2]).add(rod(0.03, 0.03, 1.9, 8), '#7a4a2a', [lx, 1.0, oz - 0.2]).add(rod(0.2, 0.36, 0.46, 24, true), '#ffe9b0', [lx, 2.05, oz - 0.2]);
  out.add(at(glow('#ffd58a', 2.6, 0.4), lx, 2.0, oz + 0.05));

  // The kitchen on the right.
  const kx = 6.35, kz = back + 0.42;
  out.add(rug(4.35, 3.4, matte(texture(256, 256, (x, w) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : '#7fc4bd'; x.fillRect(i * w / 8, j * w / 8, w / 8, w / 8); } }), { roughness: 0.5 }), kx, back + 1.7));
  b.add(box(4.35, 0.5, 0.04), '#d9eef0', [kx, 1.36, back + 0.03]);
  for (let x = 4.3; x < 8.5; x += 0.25) b.add(box(0.015, 0.5, 0.05), '#a9cfd2', [x, 1.36, back + 0.03]);
  b.add(box(0.98, 2.25, 0.8), '#f2f5f7', [4.75, 1.13, kz]).add(box(0.94, 0.03, 0.82), '#aeb9c2', [4.75, 1.55, kz]).add(box(0.05, 0.42, 0.06), '#8e99a5', [4.4, 1.86, kz + 0.43]).add(box(0.05, 0.6, 0.06), '#8e99a5', [4.4, 1.05, kz + 0.43]);
  for (const [x, y, c] of [[4.62, 2.05, '#e4392f'], [4.95, 1.98, '#ffc93c'], [5.08, 1.35, '#2fa84f']]) b.add(ball(1, 10), c, [x, y, kz + 0.41], [0, 0, 0], [0.05, 0.05, 0.025]);
  out.add(picture(0.42, 0.34, 4.86, 1.14, kz + 0.41, -0.0, (x, w, h) => { x.fillStyle = '#fffef8'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd23a'; oval(x, w * 0.82, h * 0.22, w * 0.1); shape(x, '#e4483b', [w * 0.14, h * 0.5], [w * 0.34, h * 0.26], [w * 0.54, h * 0.5]); x.fillStyle = '#3f9be0'; x.fillRect(w * 0.19, h * 0.5, w * 0.3, h * 0.34); x.fillStyle = '#5b9c40'; x.fillRect(0, h * 0.84, w, h * 0.16); x.strokeStyle = '#1b1b20'; x.lineWidth = 4; x.beginPath(); x.arc(w * 0.7, h * 0.52, w * 0.06, 0, 7); x.moveTo(w * 0.7, h * 0.6); x.lineTo(w * 0.7, h * 0.84); x.moveTo(w * 0.6, h * 0.68); x.lineTo(w * 0.8, h * 0.68); x.stroke(); }, 420));
  b.add(box(3.1, 0.92, 0.74), '#f4efe4', [6.9, 0.48, kz - 0.02]).add(box(3.2, 0.09, 0.84), '#b5773c', [6.88, 0.98, kz + 0.01]);
  for (const x of [7.05, 7.7, 8.2]) b.add(box(0.5, 0.68, 0.04), '#e3dac6', [x, 0.48, kz + 0.36]).add(ball(0.035, 8), '#ffc53a', [x + 0.17, 0.68, kz + 0.4]);
  b.add(box(1.1, 0.93, 0.8), '#e4483b', [6.02, 0.49, kz + 0.01]).add(box(0.84, 0.44, 0.04), '#2b3239', [6.02, 0.42, kz + 0.42]).add(box(0.84, 0.05, 0.08), '#d5dbe1', [6.02, 0.72, kz + 0.44]).add(box(1.1, 0.04, 0.8), '#2b3239', [6.02, 1.03, kz + 0.01]);
  for (let i = 0; i < 4; i++) b.add(rod(0.045, 0.045, 0.05, 12), '#f4f5f8', [5.66 + i * 0.24, 0.86, kz + 0.42], [PI / 2, 0, 0]);
  b.add(rod(0.23, 0.2, 0.26, 20), '#3f9be0', [6.2, 1.18, kz]).add(rod(0.24, 0.24, 0.03, 20), '#2f7fc0', [6.2, 1.32, kz]).add(ball(0.04, 8), '#1b1b20', [6.2, 1.36, kz]).add(rod(0.02, 0.02, 0.3, 6), '#1b1b20', [6.5, 1.24, kz], [0, 0, PI / 2]);
  b.add(box(1.25, 0.85, 0.42), '#f4efe4', [7.75, 2.85, back + 0.22]).add(box(0.02, 0.78, 0.44), '#cfc5ae', [7.75, 2.85, back + 0.23]).add(flat([[-0.62, 0], [0.62, 0], [0.24, 0.5], [0.24, 1.6], [-0.24, 1.6], [-0.24, 0.5]], 0.5), '#d5dbe1', [6.02, 2.3, back + 0.26]);
  b.add(tube([[7.35, 1.0, kz - 0.2], [7.35, 1.35, kz - 0.2], [7.35, 1.4, kz - 0.05], [7.35, 1.28, kz + 0.02]], 0.025, 12), '#aeb9c2').add(rod(0.2, 0.12, 0.13, 20), '#ffffff', [8.05, 1.09, kz]);
  for (const [x, z, c] of [[-0.07, 0, '#e4392f'], [0.07, 0.04, '#ffb13a'], [0, -0.07, '#7cc355'], [0.01, 0.02, '#e4392f']]) b.add(ball(0.075, 12), c, [8.05 + x, 1.18 + (x === 0.01 ? 0.08 : 0), kz + z]);
  // Side walls: the front door and coats on the left; a television and a bookcase on the right.
  b.add(box(0.1, 2.75, 1.5), white, [-side + 0.06, 1.38, -1.6]).add(box(0.12, 2.55, 1.24), '#d8362c', [-side + 0.08, 1.28, -1.6]).add(ball(0.08, 12), '#ffc53a', [-side + 0.2, 1.25, -1.12]).add(box(0.06, 0.12, 1.5), wood, [-side + 0.05, 2.15, 0.6]).add(box(0.9, 0.03, 1.5), '#7a5a3a', [-side + 0.75, 0.02, -1.6]);
  for (const [z, c] of [[0.1, '#ffc93c'], [0.6, '#2a7fe0'], [1.1, '#e4483b']]) b.add(ball(0.05, 8), '#ffc53a', [-side + 0.14, 2.12, z]).add(lumpy(rod(0.1, 0.27, 0.95, 12), 0.04, z), c, [-side + 0.18, 1.62, z], [0, 0, 0], [0.55, 1, 1]);
  b.add(box(0.6, 0.6, 2.4), wood, [side - 0.36, 0.3, -1.7]).add(box(0.1, 1.2, 2.05), '#1d2228', [side - 0.3, 1.32, -1.7]).add(box(0.3, 0.1, 0.6), '#1d2228', [side - 0.32, 0.65, -1.7]);
  out.add(picture(1.9, 1.06, side - 0.36, 1.32, -1.7, -PI / 2, (x, w, h) => { x.fillStyle = '#7a4be0'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffc93c'; for (let i = 0; i < 12; i += 2) { x.beginPath(); x.moveTo(w / 2, h / 2); x.arc(w / 2, h / 2, w, i * PI / 6, (i + 1) * PI / 6); x.fill(); } x.fillStyle = '#aebccb'; x.beginPath(); x.roundRect(w * 0.35, h * 0.24, w * 0.3, h * 0.42, 12); x.fill(); x.fillStyle = '#8b99a8'; x.beginPath(); x.roundRect(w * 0.38, h * 0.7, w * 0.24, h * 0.4, 8); x.fill(); for (const e of [0.43, 0.57]) { x.fillStyle = '#ffe14a'; oval(x, w * e, h * 0.4, 13); x.fillStyle = '#1b1b20'; oval(x, w * e, h * 0.4, 6); } x.fillStyle = '#1b1b20'; x.fillRect(w * 0.43, h * 0.54, w * 0.14, 7); }));
  framed(1.1, 0.85, side - 0.05, 3.5, 1.4, -PI / 2, (x, w, h) => { x.fillStyle = '#ffe9a8'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff6f9c'; for (let k = 0; k < 6; k++) oval(x, w / 2 + cos(k * PI / 3) * 30, h / 2 + sin(k * PI / 3) * 30, 20); x.fillStyle = '#ffc53a'; oval(x, w / 2, h / 2, 18); });

  // Rugs, and a cat asleep by the fire.
  out.add(rug(4.9, 3.5, matte(texture(512, 366, (x, w, h) => { const ring_ = (c, k) => { x.fillStyle = c; x.beginPath(); x.roundRect(k, k, w - k * 2, h - k * 2, 46); x.fill(); }; ring_('#2f8f8a', 2); ring_('#fff3d6', 24); ring_('#e4744a', 40); ring_('#fff3d6', 96); ring_('#2f8f8a', 108); x.fillStyle = '#ffc93c'; for (let i = 0; i < 9; i++) oval(x, 72 + i * 46, 68, 9); for (let i = 0; i < 9; i++) oval(x, 72 + i * 46, h - 68, 9); x.fillStyle = '#fff3d6'; for (const k of [-1, 0, 1]) shape(x, '#fff3d6', [w / 2 + k * 76 - 28, h / 2], [w / 2 + k * 76, h / 2 - 34], [w / 2 + k * 76 + 28, h / 2], [w / 2 + k * 76, h / 2 + 34]); }), { transparent: true, roughness: 1 }), 0.4, -1.5));
  const fur = '#f0953a', cat = new Pile().add(ball(1, 20), (x) => (Math.round(x * 13) % 3 ? fur : '#d97a22'), [0, 0.15, 0], [0, 0, 0], [0.38, 0.19, 0.26]).add(ball(1, 16), fur, [0.3, 0.17, 0.12], [0, 0, 0], [0.15, 0.125, 0.14]).add(tube([[-0.34, 0.1, 0], [-0.4, 0.07, 0.2], [-0.15, 0.06, 0.32], [0.1, 0.06, 0.33]], 0.045, 16), '#d97a22').add(ball(0.045, 8), '#fff3d6', [0.1, 0.06, 0.33]);
  for (const s of [-1, 1]) cat.add(cone(0.045, 0.1, 6), fur, [0.3 + s * 0.08, 0.3, 0.12]).add(box(0.045, 0.01, 0.01), '#5b3820', [0.3 + s * 0.055, 0.19, 0.258]).add(ball(1, 8), '#fff3d6', [0.3 + s * 0.028, 0.13, 0.25], [0, 0, 0], [0.035, 0.026, 0.02]);
  cat.add(ball(0.016, 6), '#e0607a', [0.3, 0.155, 0.265]);
  const kitty = at(cat.mesh(), -0.55, 0.0, -4.95); kitty.scale.setScalar(1.15); out.add(kitty);
  ticks.push((t) => { kitty.scale.y = 1.15 * (1 + sin(t * 1.9) * 0.035); });
  out.add(b.mesh({ side: THREE.DoubleSide }), bricks.mesh({ map: stonework('#b9694e', '#a2543e', '#e3d6c2', rnd), tile: 1.7 }));
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: null, light: { color: '#fff0d6', power: 2.15, from: [2.2, 6.5, 5], all: 0.9, rim: '#ffdcae' }, turn: 0.75, far: 11 };
}

// ---------- library, outside ----------

const COVERS = ['#e4483b', '#2a7fe0', '#ffc93c', '#2fa84f', '#8b5fe0', '#ff8a2a', '#2f8f8a', '#c2347a', '#f5f1e6', '#7a4a2a'];

/** A closed book lying down. y is its bottom. */
export function lying(pile, x, y, z, w, h, d, color, turn = 0) {
  const c = cos(turn), s = sin(turn), put = (geo, col, dx, dy, dz) => pile.add(geo, col, [x + dx * c + dz * s, y + dy, z - dx * s + dz * c], [0, turn, 0]);
  put(box(w, h * 0.14, d), color, 0, h * 0.07, 0); put(box(w, h * 0.14, d), color, 0, h * 0.93, 0); put(box(w * 0.06, h, d), color, -w * 0.47, h / 2, 0); put(box(w * 0.92, h * 0.74, d * 0.94), '#fff8e4', 0.0, h / 2, 0);
}
/** An open book, w wide, with its pages curving up from the middle. */
function open(pile, x, y, z, w, d, cover, tip = 0.5, turn = 0) {
  const lay = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, turn, 0, 'YXZ')), ONE);
  for (const s of [-1, 1]) {
    const page = new THREE.BoxGeometry(w / 2, 0.09, d, 12, 1, 1), p = page.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w / 2) + 0.5; p.setY(i, p.getY(i) * (p.getY(i) > 0 ? 1.4 : 1) + sin(min(1, u * 1.1) * PI * 0.8) * 0.13 * w / 1.6); p.setX(i, s * u * w / 2); }
    if (s < 0) for (let i = 0; i < page.index.count; i += 3) { const a = page.index.getX(i); page.index.setX(i, page.index.getX(i + 1)); page.index.setX(i + 1, a); }
    page.computeVertexNormals();
    pile.put(page, '#fffaf0', lay);
    const back = box(w / 2 + 0.06, 0.05, d + 0.12); back.translate(s * (w / 4 + 0.03), -0.06, 0); pile.put(back, cover, lay);
    for (let i = 0; i < 6; i++) { const line = box(w * 0.34, 0.012, d * 0.035); line.translate(s * w * 0.27, 0.165 * w / 1.6 + 0.035, -d * 0.36 + i * d * 0.14); pile.put(line, i === 0 ? cover : '#b9b0a0', lay); }
  }
}

export function library() {
  const rnd = dice(97), out = new THREE.Group(), ticks = [];
  out.add(sky('#3385da', '#7fc2f2', '#e2f1f6'), clouds([[-30, 20, -54, 4.6], [-3, 27, -62, 5], [27, 19, -50, 4.2], [-55, 17, -22, 4], [54, 20, -24, 4.4]]));
  out.add(lawn(rnd));
  const paving = stonework('#b0765a', '#a06548', '#c4b094', rnd); paving.repeat.set(8.5, 7.9);
  out.add(rug(15.5, 14.5, matte(paving), 0, -0.2));

  const bricks = new Pile(), other = new Pile(), tiles = new Pile(), green = new Pile(), F = -10, cream = '#fff4dc', teal = '#2f7f86';
  // The long part and the front in the middle, with a pointed top.
  bricks.add(box(17, 4.1, 5), '#ffffff', [0, 2.05, F - 2.5]).add(flat([[-2.7, 0], [2.7, 0], [2.7, 4.3], [0, 5.6], [-2.7, 4.3]], 5), '#ffffff', [0, 0, F - 1.8]);
  other.add(box(17.3, 0.5, 5.3), '#d9cbb0', [0, 0.25, F - 2.5]).add(box(5.7, 0.5, 5.2), '#d9cbb0', [0, 0.25, F - 1.8]).add(box(17.4, 0.22, 5.4), cream, [0, 4.15, F - 2.5]);
  for (const s of [-1, 1]) { tiles.add(box(17.6, 0.16, 3.4), teal, [0, 5.05, F - 2.5 + s * 1.36], [s * 0.62, 0, 0]); tiles.add(box(3.3, 0.16, 5.4), teal, [s * 1.42, 5.02, F - 1.75], [0, 0, -s * 0.449]); other.add(box(3.3, 0.18, 0.12), cream, [s * 1.42, 4.92, F + 0.96], [0, 0, -s * 0.449]); }
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) other.add(box(i % 2 ? 0.34 : 0.5, 0.42, 0.1), cream, [s * (2.7 - (i % 2 ? 0.17 : 0.25)), 0.72 + i * 0.44, F + 0.71]);
  // A clock that tells the time of the scene.
  const cy = 4.5, face = F + 0.72;
  other.add(rod(0.46, 0.46, 0.1, 36), '#7a4a2a', [0, cy, face], [PI / 2, 0, 0]).add(rod(0.39, 0.39, 0.13, 36), '#fffdf5', [0, cy, face], [PI / 2, 0, 0]);
  for (let i = 0; i < 12; i++) other.add(box(0.025, i % 3 ? 0.05 : 0.09, 0.02), '#2b3239', [sin(i * PI / 6) * 0.32, cy + cos(i * PI / 6) * 0.32, face + 0.07], [0, 0, -i * PI / 6]);
  const hand = (long, thick) => { const geo = box(thick, long, 0.02); geo.translate(0, long * 0.4, 0); const m = at(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#2b3239', roughness: 0.6 })), 0, cy, face + 0.085); out.add(m); return m; };
  const minute = hand(0.32, 0.03), hour = hand(0.22, 0.045);
  ticks.push((t) => { minute.rotation.z = -t * 0.1 - 0.4; hour.rotation.z = -t * 0.1 / 12 - 5.3; });
  // The sign and the glass doors, with a pile of giant books on both sides.
  out.add(picture(4.4, 0.72, 0, 3.42, F + 0.86, 0, (x, w, h) => { x.fillStyle = teal; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffe39a'; x.lineWidth = 7; x.strokeRect(9, 9, w - 18, h - 18); x.letterSpacing = '16px'; words(x, 'LIBRARY', w / 2 + 8, h / 2 + 5, 88, '#ffe39a'); }));
  other.add(box(4.55, 0.86, 0.1), '#7a4a2a', [0, 3.42, F + 0.79]);
  for (let i = 0; i < 3; i++) other.add(box(5.2 - i * 0.3, 0.13, 1.9 - i * 0.42), i % 2 ? '#e9dfc9' : '#ddd0b6', [0, 0.065 + i * 0.13, F + 1.65 - i * 0.21]);
  other.add(flat(arch(2.0, 2.62), 0.12), cream, [0, 0.39, F + 0.72]);
  for (const s of [-1, 1]) other.add(box(0.76, 1.95, 0.14), '#7a4a2a', [s * 0.4, 1.36, F + 0.74]).add(box(0.56, 1.35, 0.16), (_, y) => (y > 1.6 ? '#ffe9b0' : '#ffd98a'), [s * 0.4, 1.55, F + 0.75]).add(box(0.05, 0.4, 0.07), '#ffc53a', [s * 0.1, 1.35, F + 0.84]).add(box(0.56, 0.05, 0.18), '#7a4a2a', [s * 0.4, 1.6, F + 0.755]);
  other.add(flat(arch(1.6, 0.8), 0.14), '#ffe9b0', [0, 2.36, F + 0.74]); for (const a of [-0.6, 0, 0.6]) other.add(box(0.05, 0.75, 0.16), '#7a4a2a', [sin(a) * 0.36, 2.38 + cos(a) * 0.36, F + 0.75], [0, 0, -a]);
  for (const s of [-1, 1]) { let y = 0.4; for (let i = 0; y < 2.86; i++) { const h = [0.42, 0.3, 0.48, 0.34, 0.4, 0.3, 0.36][i % 7]; lying(other, s * 1.92 + rnd.of(-0.05, 0.05), y, F + 1.2, 0.98, h, 0.8, COVERS[(i * 3 + (s > 0 ? 1 : 4)) % 8], PI / 2 * (i % 2 ? 1 : -1) + rnd.of(-0.12, 0.12) + (s > 0 ? 0 : PI)); y += h; } }
  // Windows with a round top. You can see the books inside.
  const inside = texture(256, 384, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffe7b0'); g.addColorStop(1, '#f2bd74'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) { const y = h - 6 - r * 84; x.fillStyle = '#7a4a2a'; x.fillRect(0, y, w, 8); for (let a = 4; a < w - 10;) { const t = rnd.of(10, 21), k = rnd.of(46, 68); if (rnd() < 0.9) { x.fillStyle = rnd.pick(COVERS); x.fillRect(a, y - k, t - 1.5, k); x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(a + 2, y - k + 9, t - 5.5, 5); } a += t; } } });
  const shapeOf = new THREE.ShapeGeometry(new THREE.Shape(arch(1.5, 2.45).map((p) => new THREE.Vector2(...p))), 12), uv = shapeOf.attributes.uv, sp = shapeOf.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, sp.getX(i) / 1.5 + 0.5, sp.getY(i) / 2.45);
  const lit = new THREE.MeshStandardMaterial({ map: inside, roughness: 0.4 });
  const xs = [-7.1, -4.55, 4.55, 7.1];
  for (const x of xs) {
    other.add(flat(arch(1.8, 2.66), 0.1), cream, [x, 0.98, F + 0.03]).add(box(2.0, 0.14, 0.3), cream, [x, 0.98, F + 0.1]).add(box(0.06, 2.42, 0.06), cream, [x, 2.3, F + 0.12]);
    for (const y of [1.75, 2.55]) other.add(box(1.5, 0.06, 0.06), cream, [x, y, F + 0.12]);
  }
  out.add(many(shapeOf, lit, xs.map((x) => ({ at: [x, 1.08, F + 0.1] }))));

  // A giant open book on a stand, a box for bringing books back, a bench and lamps.
  other.add(box(1.5, 0.55, 1.1), '#d9cbb0', [-6.55, 0.27, -7.5]).add(box(1.65, 0.1, 1.25), cream, [-6.55, 0.58, -7.5]).add(rod(0.16, 0.24, 0.5, 14), '#a5834a', [-6.55, 0.85, -7.55]);
  open(other, -6.55, 1.35, -7.45, 1.75, 1.15, '#c9362c', 0.62, 0.18);
  other.add(box(0.95, 1.2, 0.75), '#2a7fe0', [5.0, 0.72, -7.6]).add(rod(0.375, 0.375, 0.95, 22), '#2a7fe0', [5.0, 1.32, -7.6], [0, 0, PI / 2]).add(box(0.7, 0.09, 0.05), '#12315c', [5.0, 1.3, -7.23]).add(box(1.05, 0.14, 0.85), '#1f5fae', [5.0, 0.07, -7.6]);
  out.add(picture(0.74, 0.56, 5.0, 0.82, -7.215, 0, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); words(x, 'BOOK', w / 2, h * 0.3, 40, '#12315c'); words(x, 'RETURN', w / 2, h * 0.7, 34, '#12315c'); }, 200));
  lying(other, 4.85, 1.68, -7.62, 0.5, 0.11, 0.36, '#ffc93c', 0.3);
  bench(other, 7.4, -7.9, -0.15); lying(other, 7.75, 0.53, -7.85, 0.36, 0.07, 0.26, '#e4483b', 0.5);
  for (const x of [-3.35, 3.35]) lamppost(other, x, -7.6);

  // Trees with blossom, hedges, bushes and hills.
  const pink = ['#ffb3d1', '#ff9ec4', '#ffc9de'];
  for (const [x, z, s] of [[-9.6, -8.6, 1.2], [10, -8.8, 1.25], [-14.5, -9.5, 1.3], [15.5, -9.2, 1.3]]) tree(green, x, z, s, rnd, pink, '#6b4632');
  for (const s of [-1, 1]) { for (const x of [3.6, 5.85, 8.3]) bush(green, s * x, F + 0.6, 0.62, '#3f9142', x); green.add(lumpy(new THREE.BoxGeometry(12, 0.8, 0.8, 30, 3, 3), 0.012, s), '#3f9142', [s * 15.5, 0.4, -10.6], [0, 0, 0], 1, { fade: 0.35 }); }
  for (let x = -30; x < 31; x += 4.2) tree(green, x + rnd.of(-1, 1), rnd.of(-22, -18), rnd.of(1.6, 2.2), rnd, ['#5aa84c', '#6ab456', '#4f9d46']);
  hills(green);
  flowers(out, rnd, Array.from({ length: 90 }, (_, i) => { const s = i % 2 ? 1 : -1; return i < 54 ? [s * rnd.of(3.1, 8.6), rnd.of(0.1, 0.3), F + rnd.of(1.0, 1.4)] : [s * rnd.of(8.1, 15), 0.05, rnd.of(-7.5, -3)]; }), ['#ffffff', '#ffd23a', '#ff6f9c', '#b98cff']);
  out.add(bricks.mesh({ map: stonework('#b85a40', '#a04a34', '#dccab0', rnd), tile: 1.75, side: THREE.DoubleSide }), tiles.mesh({ map: shingles(rnd), tile: 1.7 }), other.mesh({ side: THREE.DoubleSide }), green.mesh());
  // Petals blowing past.
  const drift = many(new THREE.CircleGeometry(0.045, 6), new THREE.MeshStandardMaterial({ color: '#ffb3d1', roughness: 0.9, side: THREE.DoubleSide }), Array.from({ length: 26 }, () => ({ at: [0, 0, 0] }))), o = new THREE.Object3D(), start = Array.from({ length: 26 }, () => [rnd.of(-12, 12), rnd.of(0, 5), rnd.of(-9, -5.5), rnd() * 6]);
  drift.receiveShadow = false; out.add(drift);
  ticks.push((t) => { start.forEach(([x, y, z, k], i) => { const fall = (y + 5 - (t * 0.42) % 5) % 5; o.position.set(x + sin(t * 0.8 + k) * 0.5 + (5 - fall) * 0.35, fall + 0.04, z); o.rotation.set(t * 1.3 + k, t + k, k); o.updateMatrix(); drift.setMatrixAt(i, o.matrix); }); drift.instanceMatrix.needsUpdate = true; });
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#e2f1f6', 32, 115], light: { color: '#fff0d6', power: 2.45, from: [3.6, 6.5, 4.8], all: 0.8, rim: '#bcd7ff' }, turn: 0.9, far: 14 };
}

// ---------- library, inside ----------

export function libraryInside() {
  const rnd = dice(101), out = new THREE.Group(), ticks = [];
  const W = 17, D = 13.5, H = 6.4, back = -7.8, side = W / 2, wood = '#8a5530', dark = '#6d4022';
  out.add(sky('#3a8fe0', '#86c8f4', '#dcf1fa'));
  const paper = texture(256, 256, (x, w, h) => { x.fillStyle = '#e9dcbb'; x.fillRect(0, 0, w, h); x.fillStyle = '#e0d0a8'; for (const [a, b] of [[64, 64], [192, 192]]) { shape(x, '#e0d0a8', [a, b - 30], [a + 20, b], [a, b + 30], [a - 20, b]); } }, { repeat: true });
  out.add(room({ W, D, H, back, floor: planks([4, 3.1]), paper, tile: 1.8 }));
  const b = new Pile(), books = [];

  /** A bookcase full of books. x, z = the middle of its back; turn = which way it faces. */
  const shelf = (x, z, turn, w, rows, high = 0.81) => {
    const c = cos(turn), s = sin(turn), h = rows * high + 0.2, put = (geo, color, dx, y, dz) => b.add(geo, color, [x + dx * c + dz * s, y, z - dx * s + dz * c], [0, turn, 0]);
    put(box(w, h, 0.06), dark, 0, h / 2, 0.04);
    for (const e of [-1, 1]) put(box(0.13, h, 0.66), wood, e * (w / 2 - 0.065), h / 2, 0.33);
    put(box(w + 0.16, 0.16, 0.78), wood, 0, h, 0.37); put(box(w, 0.2, 0.64), wood, 0, 0.1, 0.33);
    for (let r = 0; r < rows; r++) {
      const y = 0.2 + r * high;
      if (r) put(box(w - 0.2, 0.07, 0.62), wood, 0, y - 0.03, 0.33);
      let gap = rnd() < 0.55 ? rnd.of(-w / 2 + 0.6, w / 2 - 0.9) : 99;
      for (let a = -w / 2 + 0.17; a < w / 2 - 0.26;) {
        if (a > gap) {              // something else between the books
          const kind = Math.floor(rnd() * 3), px = a + 0.28; gap = 99; a += 0.6;
          if (a > w / 2 - 0.15) break;
          if (kind === 0) { put(rod(0.12, 0.09, 0.2, 12), '#e4744a', px, y + 0.11, 0.36); for (let i = 0; i < 6; i++) put(ball(0.09, 8), i % 2 ? '#4aa045' : '#3f9142', px + sin(i) * 0.09, y + 0.28 + (i % 3) * 0.06, 0.36 + cos(i) * 0.07); }
          if (kind === 1) for (let i = 0; i < 3; i++) put(box(0.46 - i * 0.04, 0.11, 0.36), rnd.pick(COVERS), px, y + 0.06 + i * 0.12, 0.36);
          if (kind === 2) { put(rod(0.1, 0.14, 0.05, 14), '#7a4a2a', px, y + 0.03, 0.36); put(rod(0.018, 0.018, 0.2, 6), '#e0a92e', px, y + 0.1, 0.36); put(ball(0.16, 16), (_, py) => (Math.floor(py * 17) % 3 ? '#3f9be0' : '#4fae52'), px, y + 0.33, 0.36); }
          continue;
        }
        const thick = rnd.of(0.085, 0.17), tall = high * rnd.of(0.6, 0.84), tip = rnd() < 0.05 ? 0.16 : 0;
        const dx = a + thick / 2 + tip * tall / 2, dz = 0.36;
        books.push({ at: [x + dx * c + dz * s, y + tall / 2, z - dx * s + dz * c], turn: [0, turn, -tip], size: [thick * 0.92, tall, rnd.of(0.4, 0.46)], color: rnd.pick(COVERS) });
        a += thick + tip * tall;
      }
    }
    return h;
  };
  let top = 0;
  for (const x of [-7.0, -4.05, 4.05, 7.0]) top = shelf(x, back, 0, 2.85, 5);
  for (const s of [-1, 1]) for (const z of [-3.6, -0.5]) shelf(s * side, z, -s * PI / 2, 2.85, 5);
  b.add(box(W, 0.3, 0.26), '#fff4dc', [0, H - 0.15, back + 0.13]); for (const s of [-1, 1]) b.add(box(0.26, 0.3, D), '#fff4dc', [s * (side - 0.13), H - 0.15, back + D / 2]);

  // A ladder on a rail.
  b.add(rod(0.035, 0.035, 5.9, 10), '#e0a92e', [-5.5, 3.8, back + 0.86], [0, 0, PI / 2]);
  for (const x of [-5.95, -5.35]) stick(b, [x, 0.05, back + 1.75], [x, 3.95, back + 0.9], 0.045, '#c58a4b');
  for (let i = 0; i < 9; i++) { const u = (i + 1) / 10; b.add(box(0.6, 0.05, 0.13), '#c58a4b', [-5.65, 0.05 + 3.9 * u, back + 1.75 - 0.85 * u]); }

  // The big round window with a seat full of cushions.
  const view = texture(512, 640, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h * 0.75); g.addColorStop(0, '#4fa8ea'); g.addColorStop(1, '#dff3fb'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; for (const [a, c, r] of [[120, 170, 34], [160, 154, 42], [204, 172, 32], [370, 250, 28], [404, 238, 36], [438, 252, 26]]) oval(x, a, c, r); x.fillStyle = '#8bcf68'; oval(x, 120, 620, 300, 170); x.fillStyle = '#74bb52'; oval(x, 430, 640, 290, 160); for (const [a, c, s] of [[110, 430, 1], [420, 460, 0.8]]) { x.fillStyle = '#6b4632'; x.fillRect(a - 9 * s, c, 18 * s, 110 * s); x.fillStyle = '#ffb3d1'; for (const [p, q, r] of [[0, -30, 52], [-40, 0, 36], [40, 0, 38]]) oval(x, a + p * s, c + q * s, r * s); } });
  const glassy = new THREE.ShapeGeometry(new THREE.Shape(arch(3.1, 3.9).map((p) => new THREE.Vector2(...p))), 12), uv = glassy.attributes.uv, gp = glassy.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, gp.getX(i) / 3.1 + 0.5, gp.getY(i) / 3.9);
  out.add(at(new THREE.Mesh(glassy, new THREE.MeshBasicMaterial({ map: view, toneMapped: false })), 0, 1.35, back + 0.14));
  b.add(flat(arch(3.5, 4.1), 0.1), '#fff4dc', [0, 1.35, back + 0.06]);
  for (const x of [-0.78, 0, 0.78]) b.add(box(0.08, x ? 3.7 : 3.9, 0.08), '#fff4dc', [x, 1.35 + (x ? 1.85 : 1.95), back + 0.18]);
  for (const y of [2.2, 3.0, 3.75]) b.add(box(3.1, 0.07, 0.08), '#fff4dc', [0, y, back + 0.18]);
  b.add(box(4.9, 0.72, 0.95), wood, [0, 0.36, back + 0.48]).add(lumpy(new THREE.BoxGeometry(4.8, 0.2, 0.92, 20, 3, 6), 0.008, 2), '#2f8f8a', [0, 0.82, back + 0.48]).add(box(4.9, 0.4, 0.1), wood, [0, 1.12, back + 0.06]);
  for (const x of [-1.6, 0, 1.6]) b.add(box(1.4, 0.48, 0.04), dark, [x, 0.36, back + 0.96]);
  [['#ffc93c', -1.9, 0.2], ['#e4483b', -1.35, -0.15], ['#8b5fe0', 1.8, -0.2]].forEach(([c, x, t], i) => b.add(lumpy(new THREE.BoxGeometry(0.56, 0.56, 0.18, 6, 6, 3), 0.03, i), c, [x, 1.17, back + 0.34], [-0.32, t, t * 0.6]));
  open(b, 0.7, 0.98, back + 0.55, 0.62, 0.42, '#2a7fe0', 0.06, 0.3);

  // The librarian's desk, with a lamp, a globe and a bell.
  const dx = 5.7, dz = -5.5;
  b.add(box(2.7, 0.92, 0.95), wood, [dx, 0.46, dz]).add(box(2.95, 0.1, 1.15), dark, [dx, 0.97, dz]); for (const x of [-0.85, 0, 0.85]) b.add(box(0.7, 0.6, 0.04), '#a56a3e', [dx + x, 0.47, dz + 0.48]);
  b.add(rod(0.14, 0.18, 0.05, 18), '#e0a92e', [dx + 0.95, 1.04, dz]).add(rod(0.025, 0.025, 0.46, 8), '#e0a92e', [dx + 0.95, 1.27, dz]).add(rod(0.13, 0.13, 0.62, 18, false), '#1f8f5a', [dx + 0.95, 1.52, dz], [0, 0, PI / 2]);
  b.add(rod(0.1, 0.14, 0.05, 14), '#7a4a2a', [dx - 0.95, 1.04, dz]).add(ring(0.27, 0.02, 24, PI * 1.1), '#e0a92e', [dx - 0.95, 1.38, dz], [0, 0, -PI * 0.55 - 0.4]).add(rod(0.02, 0.02, 0.1, 6), '#e0a92e', [dx - 0.95, 1.09, dz]);
  b.add(ball(0.1, 16), '#ffc53a', [dx - 0.2, 1.04, dz + 0.32]).add(ball(0.022, 8), '#7a4a2a', [dx - 0.2, 1.15, dz + 0.32]);
  for (let i = 0; i < 4; i++) lying(b, dx + 0.32, 1.02 + i * 0.1, dz - 0.05, 0.46 - i * 0.03, 0.1, 0.34, COVERS[(i * 3 + 1) % 8], rnd.of(-0.25, 0.25));
  out.add(picture(0.92, 0.36, dx, 0.5, dz + 0.51, 0, (x, w, h) => { x.fillStyle = '#ffe39a'; x.fillRect(0, 0, w, h); words(x, 'SHHH!', w / 2, h / 2 + 3, 52, '#6d4022'); }, 200), at(glow('#d9ffb8', 1.5, 0.4), dx + 0.95, 1.4, dz + 0.15));
  const world = new THREE.Mesh(new THREE.SphereGeometry(0.23, 26, 18), new THREE.MeshStandardMaterial({ roughness: 0.5, map: texture(256, 128, (x, w, h) => { x.fillStyle = '#3f8fe0'; x.fillRect(0, 0, w, h); x.fillStyle = '#58b45a'; for (const [a, c] of [[45, 45], [66, 84], [128, 40], [142, 72], [192, 44], [216, 88]]) for (let i = 0; i < 7; i++) oval(x, a + rnd.of(-16, 16), c + rnd.of(-13, 13), rnd.of(5, 12), rnd.of(4, 10)); x.fillStyle = '#fff'; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8); }) }));
  world.position.set(dx - 0.95, 1.38, dz); world.castShadow = true; out.add(world);
  ticks.push((t) => { world.rotation.set(0, t * 0.4, 0.4, 'ZYX'); });

  // Bean bags to read in, and a low box of picture books.
  for (const [x, z, s, c] of [[-6.2, -4.9, 0.62, '#e4483b'], [-7.3, -4.0, 0.58, '#ffc93c']]) b.add(lumpy(ball(1, 22), 0.035, x), c, [x, s * 0.52, z], [0, 0, 0], [s, s * 0.62, s]).add(lumpy(ball(1, 18), 0.03, z), c, [x - 0.08, s * 1.02, z - s * 0.34], [0.3, 0, 0], [s * 0.72, s * 0.62, s * 0.5]);
  open(b, -6.12, 0.84, -4.62, 0.46, 0.32, '#8b5fe0', 0.35, 0.2);
  // An owl on top of the shelves. It looks around and blinks.
  const body = new Pile().add(ball(1, 18), (_, y) => (Math.floor(y * 24) % 2 ? '#9a6b3f' : '#8a5a32'), [0, 0.27, 0], [0, 0, 0], [0.21, 0.28, 0.19]).add(ball(1, 14), '#ecd3a6', [0, 0.25, 0.07], [0, 0, 0], [0.145, 0.21, 0.145]);
  for (const s of [-1, 1]) body.add(ball(1, 12), '#7a4a2a', [s * 0.19, 0.27, -0.01], [0, 0, s * 0.18], [0.06, 0.2, 0.13]).add(ball(1, 8), '#ffa52e', [s * 0.08, 0.02, 0.14], [0, 0, 0], [0.05, 0.028, 0.06]);
  const skull = new Pile().add(ball(1, 18), '#9a6b3f', [0, 0, 0], [0, 0, 0], [0.21, 0.18, 0.18]).add(cone(0.035, 0.09, 8), '#ffa52e', [0, -0.04, 0.2], [PI / 2 + 0.7, 0, 0]);
  const lids = new Pile();
  for (const s of [-1, 1]) { skull.add(rod(0.085, 0.085, 0.03, 20), '#ecd3a6', [s * 0.085, 0.02, 0.155], [PI / 2, 0, s * 0.15]).add(ball(1, 12), '#ffd23a', [s * 0.085, 0.02, 0.17], [0, 0, 0], [0.06, 0.06, 0.025]).add(ball(1, 10), '#1b1b20', [s * 0.083, 0.02, 0.19], [0, 0, 0], [0.032, 0.032, 0.015]).add(cone(0.05, 0.14, 7), '#7a4a2a', [s * 0.14, 0.18, 0], [0, 0, -s * 0.4]); lids.add(ball(1, 12), '#b58452', [s * 0.085, 0.02, 0.175], [0, 0, 0], [0.066, 0.066, 0.036]); }
  const eyelids = lids.mesh(), head = at(group(skull.mesh(), eyelids), 0, 0.6, 0.02), owl = at(group(body.mesh(), head), 4.55, top + 0.08, back + 0.42);
  owl.scale.setScalar(1.15); out.add(owl);
  ticks.push((t) => { const k = t % 9, look = (a, e) => { const u = max(0, min(1, (k - a) / e)); return u * u * (3 - 2 * u); }; head.rotation.y = -0.15 + look(2, 0.7) * 0.95 - look(4.5, 0.9) * 1.75 + look(7.2, 0.7) * 0.8; eyelids.visible = t % 3.7 > 3.55; });

  // Round lamps, a rug with letters, and a little cart of books.
  for (const [x, z] of [[-2.75, -6.2], [2.75, -6.2]]) { b.add(rod(0.015, 0.015, 1.4, 6), '#7a4a2a', [x, H - 0.7, z]).add(cone(0.1, 0.12, 14), '#e0a92e', [x, 4.98, z]); out.add(at(new THREE.Mesh(ball(0.22, 18), shining('#ffefc0', 1.0)), x, 4.76, z), at(glow('#ffdf9a', 1.7, 0.42), x, 4.76, z + 0.1)); }
  out.add(rug(5.4, 4.0, matte(texture(640, 474, (x, w, h) => {
    x.fillStyle = '#c9362c'; oval(x, w / 2, h / 2, w / 2 - 3, h / 2 - 3); x.fillStyle = '#ffe39a'; oval(x, w / 2, h / 2, w / 2 - 20, h / 2 - 17); x.fillStyle = '#2461a8'; oval(x, w / 2, h / 2, w / 2 - 28, h / 2 - 24); x.fillStyle = '#ffe39a'; oval(x, w / 2, h / 2, w * 0.29, h * 0.27); x.fillStyle = '#c9362c'; oval(x, w / 2, h / 2, w * 0.275, h * 0.252);
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((l, i) => { const a = i / 26 * PI * 2 - PI / 2; words(x, l, w / 2 + cos(a) * w * 0.375, h / 2 + sin(a) * h * 0.355 + 3, 41, ['#ffd23a', '#ffffff', '#ff9a8a', '#8fe0b0'][i % 4]); });
    for (const s of [-1, 1]) { x.fillStyle = '#fffaf0'; x.beginPath(); x.moveTo(w / 2, h / 2 - 44); x.quadraticCurveTo(w / 2 + s * 60, h / 2 - 74, w / 2 + s * 116, h / 2 - 46); x.lineTo(w / 2 + s * 116, h / 2 + 46); x.quadraticCurveTo(w / 2 + s * 60, h / 2 + 22, w / 2, h / 2 + 52); x.fill(); x.fillStyle = '#c3b8a2'; for (let i = 0; i < 3; i++) x.fillRect(w / 2 + (s > 0 ? 24 : -96), h / 2 - 26 + i * 20, 72, 6); }
  }), { transparent: true, roughness: 1 }), 0, -1.4));
  out.add(b.mesh({ side: THREE.DoubleSide }));
  const row = many(box(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.75 }), books);
  out.add(row);
  // A pale band on the back of every book, where its name would be.
  out.add(many(box(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8, color: '#ffe9b8' }), books.filter((_, i) => i % 3 !== 1).map((k) => ({ at: [k.at[0] + sin(k.turn[1]) * 0.006, k.at[1] + k.size[1] * 0.22, k.at[2] + cos(k.turn[1]) * 0.006], turn: k.turn, size: [k.size[0] * 0.98, 0.05, k.size[2]] }))));
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: null, light: { color: '#fff0d6', power: 2.15, from: [2.4, 6.8, 5], all: 0.9, rim: '#ffe2ba' }, turn: 0.75, far: 11.5 };
}
