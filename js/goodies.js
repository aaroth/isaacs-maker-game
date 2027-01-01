// Things to pick up in a game: coins, gems, hearts and power-ups. Each kind is
// one shape, drawn many times over, so a level can be full of them. Also the
// finish flag, the start sign and moving platforms.

import * as THREE from 'three';
import { Pile, ball, box, rod, ring, flat, flag, glow, texture, group } from './build.js?v=15';
import { photograph } from './studio.js?v=15';

const { PI, sin, cos } = Math;
const star = (n, r0, r1) => Array.from({ length: n * 2 }, (_, i) => { const a = PI / 2 + i * PI / n, r = i % 2 ? r1 : r0; return [cos(a) * r, sin(a) * r]; });
const feather = [[0, 0], [0.16, 0.2], [0.5, 0.34], [0.86, 0.3], [0.78, 0.16], [0.7, 0.14], [0.68, 0.02], [0.52, 0], [0.48, -0.12], [0.3, -0.12], [0.24, -0.22], [0.06, -0.18]];
const shoe = (p, x, color, sole) => {
  p.add(flat([[-0.24, 0], [0.26, 0], [0.3, 0.08], [0.24, 0.17], [0.06, 0.22], [0, 0.42], [-0.22, 0.42]], 0.2), color, [x, -0.12, 0], [0, -PI / 2, 0]);
  p.add(box(0.24, 0.07, 0.6), sole, [x, -0.14, 0.02]);
};

export const GOODIES = {
  coin: { icon: '🪙', label: 'Coin', count: true, build: (p) => p.add(rod(0.3, 0.3, 0.07, 28), '#ffc62e', [0, 0, 0], [PI / 2, 0, 0]).add(ring(0.27, 0.045, 28), '#f0a81a').add(flat(star(5, 0.17, 0.075), 0.12), '#fff0a8', [0, 0, 0]) },
  gem: { icon: '💎', label: 'Gem', count: true, build: (p) => { const g = new THREE.CylinderGeometry(0.17, 0.32, 0.16, 6), low = new THREE.ConeGeometry(0.32, 0.4, 6); low.rotateX(PI); return p.add(g.toNonIndexed(), '#8df3ff', [0, 0.16, 0]).add(low.toNonIndexed(), '#35c6e8', [0, -0.12, 0]); } },
  heart: { icon: '❤️', label: 'Heart', build: (p) => { const s = []; for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2; s.push([sin(a) ** 3 * 0.34, (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 16 * 0.34 + 0.03]); } return p.add(flat(s, 0.18), '#f0304a').add(ball(0.06, 8), '#ffb3c0', [-0.15, 0.17, 0.09]); } },
  wings: { icon: '🪽', label: 'Wings (fly!)', build: (p) => { for (const s of [1, -1]) p.add(flat(feather, 0.07), '#ffffff', [0, 0, 0], [0, s > 0 ? 0 : PI, 0], 0.62).add(flat(feather, 0.09), '#bfe4ff', [0, -0.03, 0], [0, s > 0 ? 0 : PI, 0], 0.4); return p.add(ball(0.1, 10), '#ffc93c'); } },
  boots: { icon: '🥾', label: 'Super jump', build: (p) => { shoe(p, -0.16, '#2fa84f', '#ffffff'); shoe(p, 0.16, '#2fa84f', '#ffffff'); for (const x of [-0.16, 0.16]) for (let i = 0; i < 3; i++) p.add(ring(0.09, 0.022, 14), '#c9d2dc', [x, -0.23 - i * 0.07, 0], [PI / 2, 0, 0]); return p; } },
  shoes: { icon: '👟', label: 'Super speed', build: (p) => { shoe(p, -0.16, '#ff5a1f', '#ffffff'); shoe(p, 0.16, '#ff5a1f', '#ffffff'); for (const x of [-0.27, 0.27]) p.add(flat([[0, 0.16], [0.1, 0.02], [0.03, 0.02], [0.07, -0.12], [-0.07, 0.04], [0, 0.04]], 0.02), '#ffe14d', [x, 0.02, -0.05], [0, PI / 2, 0], 1.3); return p; } },
  star: { icon: '🌟', label: 'Super star', build: (p) => p.add(flat(star(5, 0.4, 0.19), 0.16), '#ffd83a').add(ball(0.045, 8), '#24304a', [-0.09, 0.04, 0.09]).add(ball(0.045, 8), '#24304a', [0.09, 0.04, 0.09]) },
};

let shapes = {};
const shapeOf = (kind) => (shapes[kind] ||= (() => { const p = new Pile(); GOODIES[kind].build(p); const g = p.geometry(); g.userData.keep = true; return g; })());
const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.15, emissive: '#ffffff', emissiveIntensity: 0.1 });

/** One goodie on its own, for a picture or to hold while placing it. */
export const buildGoodie = (kind) => { const m = new THREE.Mesh(shapeOf(kind), paint); m.position.y = 0.55; return group(m); };
const pictures = {};
export const goodiePicture = (kind) => (pictures[kind] ||= photograph(kind === 'flag' ? finishFlag() : kind === 'mover' ? mover({ w: 2, d: 2 }) : kind === 'start' ? startSign() : buildGoodie(kind), { size: 132, yaw: 0.4, pitch: kind === 'mover' ? 0.5 : 0.12 }).toDataURL());

/** All the goodies in a world, spinning and bobbing. Each: { kind, x, y, z, gone }. */
export class GoodieField {
  constructor(scene) { this.scene = scene; this.list = []; this.sets = {}; this.time = 0; }
  add(kind, x, y, z, more = {}) { const one = { kind, x, y, z, gone: false, turn: x * 0.7 + z * 0.4, ...more }; this.list.push(one); return one; }
  remove(one) { const i = this.list.indexOf(one); if (i >= 0) this.list.splice(i, 1); }
  update(dt, near = null) {
    this.time += dt;
    const many = {};
    for (const g of this.list) {
      if (g.gone || !GOODIES[g.kind] || (near && Math.hypot(g.x - near.x, g.z - near.z) > 70)) continue;
      let set = this.sets[g.kind];
      const n = many[g.kind] = (many[g.kind] || 0) + 1;
      if (!set || set.instanceMatrix.count < n) {
        const next = new THREE.InstancedMesh(shapeOf(g.kind), paint, Math.max(16, n * 2));
        if (set) { for (let i = 0; i < n - 1; i++) { set.getMatrixAt(i, _m); next.setMatrixAt(i, _m); } set.removeFromParent(); set.dispose(); }
        next.frustumCulled = false;
        this.scene.add(set = this.sets[g.kind] = next);
      }
      const a = this.time * 2.2 + g.turn, s = (g.size || 1) * (g.grow ?? 1);
      _m.makeRotationY(a).scale(_v.setScalar(s)).setPosition(g.x, g.y + 0.55 * s + sin(this.time * 2.6 + g.turn) * 0.07, g.z);
      set.setMatrixAt(n - 1, _m);
    }
    for (const [kind, set] of Object.entries(this.sets)) { set.count = many[kind] || 0; set.instanceMatrix.needsUpdate = true; }
  }
  free() { for (const s of Object.values(this.sets)) { s.removeFromParent(); s.dispose(); } this.sets = {}; this.list = []; }
}
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

/** The flag you have to reach. */
export function finishFlag() {
  const f = flag('#2fc552', 3.4, 1.7, 1.05), base = new Pile().add(rod(0.55, 0.7, 0.2, 24), '#ffc93c', [0, 0.1, 0]).add(ring(0.62, 0.05, 28), '#ffffff', [0, 0.2, 0], [PI / 2, 0, 0]).mesh();
  const shine = glow('#8dffa6', 2.6, 0.5);
  shine.position.y = 0.5;
  return Object.assign(group(f, base, shine), { tick: f.tick });
}
/** Where the hero starts: only seen while building. */
export function startSign() {
  const p = new Pile().add(rod(0.06, 0.07, 1.5, 10), '#a5622a', [0, 0.75, 0]).add(box(1.5, 0.62, 0.1), '#c98d52', [0, 1.35, 0]).add(rod(0.75, 0.75, 0.06, 32), '#ffc93c', [0, 0.03, 0]);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.56), new THREE.MeshBasicMaterial({ map: texture(256, 104, (x, w, h) => { x.fillStyle = '#c98d52'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = "400 74px 'Luckiest Guy', Fredoka, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('START', w / 2, h / 2 + 8); }) }));
  const back = board.clone(); board.position.set(0, 1.35, 0.056); back.position.set(0, 1.35, -0.056); back.rotation.y = PI;
  const arrow = new Pile().add(flat([[-0.3, 0], [0.3, 0], [0, 0.42]], 0.05), '#ffffff', [0, 0.07, 0.9], [PI / 2, 0, 0]).mesh();
  return group(p.mesh(), board, back, arrow);
}
/** A platform that moves. w and d: how many blocks wide and deep. */
export function mover({ w = 2, d = 2, color = '#35b6f2' }) {
  const p = new Pile().add(box(w, 0.4, d), color, [0, -0.2, 0]).add(box(w - 0.24, 0.42, d - 0.24), '#e9f6ff', [0, -0.195, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(rod(0.09, 0.09, 0.06, 10), '#ffc93c', [x * (w / 2 - 0.25), 0.03, z * (d / 2 - 0.25)]);
  return group(p.mesh({ rough: 0.4 }));
}
