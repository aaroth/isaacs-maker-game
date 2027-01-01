// Sparks, puffs, bits of broken blocks, flying shots, round shadows and the
// cracks in a block that is about to break. Everything that comes and goes.

import * as THREE from 'three';
import { BLOCKS, blockAtlas, uvOf, TALL } from './blocks.js?v=14';
import { canvas } from './build.js?v=14';

const { sin, cos, random, min, max, floor, PI } = Math;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Lots of the same little shape, each with its own place, colour and life. */
class Swarm {
  constructor(scene, geo, material, many) {
    this.mesh = new THREE.InstancedMesh(geo, material, many);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.many = many; this.list = [];
    this.mesh.setColorAt(0, _c.set('#fff'));
    scene.add(this.mesh);
  }
  add(one) { if (this.list.length >= this.many) this.list.shift(); this.list.push({ t: 0, vx: 0, vy: 0, vz: 0, drop: 0, spin: 0, ...one }); }
  update(dt, world) {
    let n = 0;
    this.list = this.list.filter((o) => (o.t += dt) < o.life);
    for (const o of this.list) {
      o.vy -= o.drop * dt;
      o.x += o.vx * dt; o.z += o.vz * dt; o.y += o.vy * dt;
      if (o.drop && world && TALL[world.at(floor(o.x), floor(o.y), floor(o.z))]) { o.y = Math.ceil(o.y); o.vy = -o.vy * 0.3; o.vx *= 0.6; o.vz *= 0.6; }
      const u = o.t / o.life, s = o.size * (o.puff ? sin(PI * min(1, u * 0.85 + 0.15)) * (1 + u * 0.5) : u > 0.7 ? (1 - u) / 0.3 : 1);
      _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.t * o.spin, o.t * o.spin * 0.7, 0)), _s.setScalar(max(0.001, s)));
      this.mesh.setMatrixAt(n, _m);
      this.mesh.setColorAt(n, _c.set(o.color));
      n++;
    }
    this.mesh.count = n;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  }
  free() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

// What colour the bits of a broken block are.
const BITS = {};
function bitsOf(id) {
  if (BITS[id]) return BITS[id];
  const [u0, v0, u1, v1] = uvOf(BLOCKS[id].tiles[0]), from = blockAtlas().image, c = canvas(4, 4, (x) => x.drawImage(from, u0 * from.width, v0 * from.height, (u1 - u0) * from.width, (v1 - v0) * from.height, 0, 0, 4, 4)), d = c.getContext('2d').getImageData(0, 0, 4, 4).data, out = [];
  const tint = new THREE.Color(BLOCKS[id].tint || '#ffffff').getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  for (let i = 0; i < 64; i += 12) if (d[i + 3] > 60) out.push(`rgb(${Math.round(d[i] * tint.r)},${Math.round(d[i + 1] * tint.g)},${Math.round(d[i + 2] * tint.b)})`);
  return (BITS[id] = out.length ? out : ['#8fd129']);
}

const crackTexture = () => { const t = new THREE.CanvasTexture(canvas(128, 32, (x) => { x.strokeStyle = 'rgba(20,16,30,.85)'; for (let k = 0; k < 4; k++) { x.lineWidth = 1 + k * 0.5; for (let i = 0; i < 3 + k * 3; i++) { const a = i * 2.4 + k, r = 5 + k * 4; x.beginPath(); x.moveTo(k * 32 + 16, 16); x.lineTo(k * 32 + 16 + cos(a) * r * 0.5 + sin(i * 7) * 3, 16 + sin(a) * r * 0.5); x.lineTo(k * 32 + 16 + cos(a + 0.3) * min(15, r), 16 + sin(a + 0.3) * min(15, r)); x.stroke(); } } })); t.magFilter = THREE.NearestFilter; return t; };

export class Effects {
  constructor(scene, world) {
    this.scene = scene; this.world = world;
    this.bits = new Swarm(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 360);
    this.puffs = new Swarm(scene, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.12 }), 220);
    this.hot = new Swarm(scene, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 220);
    const disc = new THREE.CircleGeometry(1, 20);
    disc.rotateX(-PI / 2);
    this.shade = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#0a0e24', transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 60);
    this.shade.frustumCulled = false; this.shade.count = 0; this.shade.renderOrder = 1;
    // The outline and the cracks on the block you are pointing at.
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
    this.crackMap = crackTexture();
    this.cracks = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), new THREE.MeshBasicMaterial({ map: this.crackMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.crackMap.repeat.set(0.25, 1);
    this.outline.visible = this.cracks.visible = false;
    scene.add(this.shade, this.outline, this.cracks);
  }

  /** Bits of a block flying off. */
  crumble(id, x, y, z, many = 14) {
    const colors = bitsOf(id);
    for (let i = 0; i < many; i++) this.bits.add({ x: x + random(), y: y + random(), z: z + random(), vx: random() * 4 - 2, vy: random() * 4 + 1, vz: random() * 4 - 2, drop: 16, spin: 9, size: 0.09 + random() * 0.1, life: 0.6 + random() * 0.4, color: colors[i % colors.length] });
  }
  sparks(x, y, z, color = '#ffe14d', many = 10, fast = 4) { for (let i = 0; i < many; i++) { const a = random() * 6.28, u = random() * 2 - 1; this.bits.add({ x, y, z, vx: cos(a) * fast * random(), vy: u * fast + 1.5, vz: sin(a) * fast * random(), drop: 9, spin: 12, size: 0.06 + random() * 0.07, life: 0.35 + random() * 0.35, color }); } }
  poof(x, y, z, size = 1, color = '#ffffff', many = 12) { for (let i = 0; i < many; i++) { const a = i * 2.4, r = size * (0.2 + random() * 0.3); this.puffs.add({ x: x + cos(a) * r, y: y + ((i % 4) / 3 - 0.4) * size, z: z + sin(a) * r, vx: cos(a) * size * 1.3, vy: 0.5 + random() * size, vz: sin(a) * size * 1.3, puff: true, size: size * (0.18 + random() * 0.14), life: 0.45 + random() * 0.3, color: i % 3 ? color : '#e6ebf2' }); } }
  smoke(x, y, z, size = 0.25, color = '#e3e8f0') { this.puffs.add({ x, y, z, vx: random() * 0.6 - 0.3, vy: 0.6 + random() * 0.4, vz: random() * 0.6 - 0.3, puff: true, size, life: 0.6 + random() * 0.4, color }); }
  flame(x, y, z, size = 0.2, color = '#ff9a1f', life = 0.25) { this.hot.add({ x, y, z, vx: random() - 0.5, vy: random() * 0.8, vz: random() - 0.5, puff: true, size, life, color }); }
  boom(x, y, z, size = 2, color = null) {
    for (let i = 0; i < 26; i++) { const a = random() * 6.28, u = random() * 2 - 1, r = Math.sqrt(1 - u * u), f = size * (1.4 + random() * 1.8); this.hot.add({ x, y, z, vx: cos(a) * r * f, vy: u * f + 0.6, vz: sin(a) * r * f, puff: true, size: size * (0.14 + random() * 0.17), life: 0.28 + random() * 0.24, color: color || ['#ffd23f', '#ff7a1a', '#fff3b0', '#f04a1a'][i % 4] }); }
    if (!color) for (let i = 0; i < 12; i++) { const a = i * 2.4; this.puffs.add({ x, y, z, vx: cos(a) * size, vy: 0.8 + random() * size * 0.6, vz: sin(a) * size, puff: true, size: size * (0.16 + random() * 0.12), life: 0.7 + random() * 0.5, color: i % 2 ? '#6a6f7a' : '#a8adb8' }); }
  }
  confetti(x, y, z, many = 40, wide = 3) { for (let i = 0; i < many; i++) this.bits.add({ x: x + (random() - 0.5) * wide, y: y + random() * 1.5, z: z + (random() - 0.5) * wide, vx: random() * 4 - 2, vy: 4 + random() * 5, vz: random() * 4 - 2, drop: 7, spin: 8, size: 0.1 + random() * 0.08, life: 1.6 + random(), color: ['#e4312b', '#ffc21a', '#2fa84f', '#35b6f2', '#b04fe0', '#ff4fa0'][i % 6] }); }

  /** Round shadows under everybody. list: [{ x, y, z, r }] */
  shadows(list) {
    let n = 0;
    for (const o of list) {
      if (n >= 60) break;
      const top = this.world.top(o.x, o.z, o.y + 0.3);
      if (top < 0 || o.y - top > 9) continue;
      const s = o.r * 1.25 * max(0.35, 1 - (o.y - top) * 0.08);
      _m.makeScale(s, 1, s).setPosition(o.x, top + 0.02, o.z);
      this.shade.setMatrixAt(n++, _m);
    }
    this.shade.count = n;
    this.shade.instanceMatrix.needsUpdate = true;
  }

  /** Shows which block is being pointed at. crack: 0 to 1. */
  point(hit, crack = 0) {
    this.outline.visible = !!hit;
    this.cracks.visible = !!hit && crack > 0;
    if (!hit) return;
    const low = BLOCKS[hit.id]?.shape === 'slab';
    for (const o of [this.outline, this.cracks]) { o.position.set(hit.x + 0.5, hit.y + (low ? 0.25 : 0.5), hit.z + 0.5); o.scale.y = low ? 0.5 : 1; }
    this.crackMap.offset.x = min(3, floor(crack * 4)) / 4;
  }

  update(dt) { for (const s of [this.bits, this.puffs, this.hot]) s.update(dt, this.world); }
  free() {
    for (const s of [this.bits, this.puffs, this.hot]) s.free();
    for (const o of [this.shade, this.outline, this.cracks]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); }
    this.crackMap.dispose(); this.shade.dispose();
  }
}

// ---------- shots ----------

const SHAPES = { long: new THREE.BoxGeometry(1, 1, 1), round: new THREE.SphereGeometry(1, 14, 10), star: new THREE.OctahedronGeometry(1.2) };
const paints = new Map();
/** Something flying through the air. look: { color, size, glow, stars } */
export function shotMesh(look, scale = 1) {
  const key = look.color + (look.glow ? '*' : '');
  if (!paints.has(key)) paints.set(key, look.glow ? new THREE.MeshBasicMaterial({ color: new THREE.Color(look.color), toneMapped: false }) : new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.4 }));
  const [a, b, c] = look.size, m = new THREE.Mesh(look.stars ? SHAPES.star : c > a * 1.5 ? SHAPES.long : SHAPES.round, paints.get(key));
  m.scale.set(a * scale, b * scale, c * scale * (c > a * 1.5 ? 1.6 : 1));
  return m;
}
