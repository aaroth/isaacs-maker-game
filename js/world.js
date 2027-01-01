// A world made of blocks: keeps them, works out how light falls on them, and
// draws them in pieces ("chunks") of 16 by 16, so changing a block is quick.
// x goes right, y up, z towards you. Block (x, y, z) fills the space from there to one further.

import * as THREE from 'three';
import { BLOCKS, ID, SOLID, OPAQUE, TALL, LIGHT, LIQUID, blockAtlas, uvOf } from './blocks.js?v=12';
import { clock } from './build.js?v=12';

const { min, max, floor, abs, ceil } = Math;
const C = 16;

// ---------- drawing ----------

// The six sides: which way each looks, and its corners, anticlockwise from bottom left.
const SIDES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], u: 2, v: 1, shade: 0.8 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], u: 2, v: 1, shade: 0.76 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], u: 0, v: 2, shade: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], u: 0, v: 2, shade: 0.55 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], u: 0, v: 1, shade: 0.9 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], u: 0, v: 1, shade: 0.68 },
];
const DARK = [0.5, 0.68, 0.84, 1];                       // corners between blocks are darker
const UVS = BLOCKS.map((b) => b.tiles.map(uvOf));
const TINT = BLOCKS.map((b) => { const c = new THREE.Color(b.tint || '#ffffff'); return [c.r, c.g, c.b]; });

/** One light setting for everything made of blocks. day: how bright the sky is. */
export const lighting = { uDay: { value: 1 }, uSky: { value: new THREE.Color('#ffffff') }, uClock: clock };

function lit(material, waves = false) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lighting);
    s.vertexShader = 'attribute vec2 light;\nvarying vec2 vLight;\nuniform float uClock;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLight = light;
      ${waves ? 'if (fract(position.y) > 0.5) transformed.y += sin(uClock * 1.7 + position.x * 0.9 + position.z * 1.1) * 0.045;' : ''}`);
    s.fragmentShader = 'varying vec2 vLight;\nuniform float uDay;\nuniform vec3 uSky;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float fromSky = uDay * (0.13 + 0.87 * vLight.x * sqrt(vLight.x));
      float fromLamp = vLight.y * vLight.y;
      diffuseColor.rgb *= min(vec3(1.12), uSky * fromSky + vec3(1.05, 0.84, 0.58) * fromLamp);`);
  };
  material.customProgramCacheKey = () => 'blocks' + waves;
  return material;
}

let materials = null;
function blockMaterials() {
  if (materials) return materials;
  const map = blockAtlas(), all = { map, vertexColors: true };
  materials = {
    solid: lit(new THREE.MeshBasicMaterial(all)),
    cut: lit(new THREE.MeshBasicMaterial({ ...all, alphaTest: 0.5, side: THREE.DoubleSide })),
    clear: lit(new THREE.MeshBasicMaterial({ ...all, transparent: true, opacity: 0.78, side: THREE.DoubleSide }), true),
  };
  return materials;
}

/** Collects corners for one mesh. */
class Sheet {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.light = []; this.index = []; }
  /** Four corners: p = 12 numbers, q = [u0, v0, u1, v1], c = 3 numbers a corner, l = 2 a corner. */
  quad(p, q, c, l, flip) {
    const at = this.pos.length / 3;
    for (let i = 0; i < 12; i++) this.pos.push(p[i]);
    this.uv.push(q[0], q[3], q[2], q[3], q[2], q[1], q[0], q[1]);
    for (let i = 0; i < 12; i++) this.col.push(min(255, c[i] * 255));
    for (let i = 0; i < 8; i++) this.light.push(l[i] * 17);
    if (flip) this.index.push(at + 1, at + 2, at + 3, at + 1, at + 3, at); else this.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  geometry() {
    if (!this.index.length) return null;
    const g = new THREE.BufferGeometry(), many = this.pos.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.col), 3, true));
    g.setAttribute('light', new THREE.BufferAttribute(new Uint8Array(this.light), 2, true));
    g.setIndex(new THREE.BufferAttribute(many > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- the world ----------

export class World {
  constructor(w, h, d, blocks = null) {
    Object.assign(this, { w, h, d });
    this.blocks = blocks || new Uint8Array(w * h * d);
    this.light = new Uint8Array(w * h * d).fill(0xf0);     // sky light in the top half of each number, lamps in the bottom half
    this.object = new THREE.Group();
    this.across = ceil(w / C); this.deep = ceil(d / C);
    this.chunks = new Array(this.across * this.deep).fill(null);
    this.stale = new Set();                                // chunks to draw again
    this.box = null;                                       // where blocks have changed since the light was worked out
    this.changed = false;                                  // since it was last saved
  }

  at(x, y, z) { return x < 0 || z < 0 || y < 0 || x >= this.w || z >= this.d || y >= this.h ? 0 : this.blocks[x + (z + y * this.d) * this.w]; }
  inside(x, y, z) { return x >= 0 && z >= 0 && y >= 0 && x < this.w && z < this.d && y < this.h; }
  block(x, y, z) { return BLOCKS[this.at(floor(x), floor(y), floor(z))]; }

  /** Changes a block. Returns what was there, or -1 if it is outside the world. */
  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return -1;
    const i = x + (z + y * this.d) * this.w, was = this.blocks[i];
    if (was === id) return was;
    this.blocks[i] = id;
    this.changed = true;
    const b = this.box;
    if (b) { b[0] = min(b[0], x); b[1] = max(b[1], x); b[2] = min(b[2], z); b[3] = max(b[3], z); } else this.box = [x, x, z, z];
    // The chunks next door are drawn again too: the light at their edges changes.
    for (let cz = floor((z - 1) / C); cz <= floor((z + 1) / C); cz++) for (let cx = floor((x - 1) / C); cx <= floor((x + 1) / C); cx++) {
      if (cx >= 0 && cz >= 0 && cx < this.across && cz < this.deep) this.stale.add(cx + cz * this.across);
    }
    return was;
  }

  /** The height of the ground at a spot: the top of the highest block you can stand on, at or below `from`. -1: none. */
  top(x, z, from = this.h - 1) {
    x = floor(x); z = floor(z);
    if (x < 0 || z < 0 || x >= this.w || z >= this.d) return -1;
    for (let y = min(this.h - 1, floor(from)); y >= 0; y--) { const id = this.blocks[x + (z + y * this.d) * this.w]; if (SOLID[id]) return y + TALL[id]; }
    return -1;
  }

  // ---------- light ----------

  /** Works out the light again in part of the world. Light reaches 15 blocks. */
  relight(x0 = 0, x1 = this.w - 1, z0 = 0, z1 = this.d - 1) {
    const { w, h, d, blocks, light } = this, layer = w * d;
    x0 = max(0, x0); z0 = max(0, z0); x1 = min(w - 1, x1); z1 = min(d - 1, z1);
    const whole = x0 === 0 && z0 === 0 && x1 === w - 1 && z1 === d - 1, wide = x1 - x0 + 1, deep = z1 - z0 + 1;
    const old = whole ? null : new Uint8Array(wide * deep * h);
    if (old) for (let y = 0, n = 0; y < h; y++) for (let z = z0; z <= z1; z++, n += wide) old.set(light.subarray(x0 + (z + y * d) * w, x0 + (z + y * d) * w + wide), n);
    // Straight down from the sky.
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      let s = 15;
      for (let y = h - 1, i = x + (z + y * d) * w; y >= 0; y--, i -= layer) {
        const id = blocks[i];
        if (OPAQUE[id]) s = 0; else if (LIQUID[id] && s) s--;
        light[i] = (s << 4) | LIGHT[id];
      }
    }
    // Then sideways and into the corners, getting darker on the way.
    const spread = (shift) => {
      let now = [], next = [];
      const get = (i) => (light[i] >> shift) & 15;
      const mask = shift ? 0x0f : 0xf0;
      const byLevel = Array.from({ length: 16 }, () => []);
      for (let y = 0; y < h; y++) for (let z = z0; z <= z1; z++) for (let x = x0, i = x0 + (z + y * d) * w; x <= x1; x++, i++) {
        const v = get(i);
        if (v < 2) continue;
        // Only bother with places that have somewhere darker next to them.
        if ((x > 0 && get(i - 1) < v - 1 && !OPAQUE[blocks[i - 1]]) || (x < w - 1 && get(i + 1) < v - 1 && !OPAQUE[blocks[i + 1]]) || (z > 0 && get(i - w) < v - 1 && !OPAQUE[blocks[i - w]]) || (z < d - 1 && get(i + w) < v - 1 && !OPAQUE[blocks[i + w]])
          || (y > 0 && get(i - layer) < v - 1 && !OPAQUE[blocks[i - layer]]) || (y < h - 1 && get(i + layer) < v - 1 && !OPAQUE[blocks[i + layer]])) byLevel[v].push(i);
      }
      if (!whole) {                                        // light coming in from just outside this part
        const from = (x, z) => { for (let y = 0, i = x + z * w; y < h; y++, i += layer) { const v = get(i); if (v > 1) byLevel[v].push(i); } };
        if (x0 > 0) for (let z = z0; z <= z1; z++) from(x0 - 1, z);
        if (x1 < w - 1) for (let z = z0; z <= z1; z++) from(x1 + 1, z);
        if (z0 > 0) for (let x = x0; x <= x1; x++) from(x, z0 - 1);
        if (z1 < d - 1) for (let x = x0; x <= x1; x++) from(x, z1 + 1);
      }
      for (let v = 15; v > 1; v--) {
        now = byLevel[v].concat(next); next = [];
        for (const i of now) {
          if (get(i) !== v) continue;
          const x = i % w, z = floor(i / w) % d, y = floor(i / layer), to = v - 1;
          const go = (j, xx, zz) => { if (xx < x0 || xx > x1 || zz < z0 || zz > z1 || OPAQUE[blocks[j]] || get(j) >= to) return; light[j] = (light[j] & mask) | (to << shift); next.push(j); };
          if (x > 0) go(i - 1, x - 1, z); if (x < w - 1) go(i + 1, x + 1, z);
          if (z > 0) go(i - w, x, z - 1); if (z < d - 1) go(i + w, x, z + 1);
          if (y > 0) go(i - layer, x, z); if (y < h - 1) go(i + layer, x, z);
        }
      }
    };
    spread(4); spread(0);
    if (!old) { for (let i = 0; i < this.chunks.length; i++) this.stale.add(i); return; }
    for (let y = 0, n = 0; y < h; y++) for (let z = z0; z <= z1; z++) for (let x = x0, i = x0 + (z + y * d) * w; x <= x1; x++, i++, n++) {
      if (old[n] !== light[i]) this.stale.add(floor(x / C) + floor(z / C) * this.across);
    }
  }

  /** How light it is at a spot, 0 to 1: [from the sky, from lamps]. */
  lightAt(x, y, z) {
    x = floor(x); y = floor(y); z = floor(z);
    if (!this.inside(x, y, z)) return [1, 0];
    const l = this.light[x + (z + y * this.d) * this.w];
    return [(l >> 4) / 15, (l & 15) / 15];
  }

  // ---------- drawing ----------

  /** Draws what has changed. many: how many chunks at most (the nearest to `eye` first). */
  refresh(many = Infinity, eye = null) {
    if (this.box) { const [a, b, c, e] = this.box; this.box = null; this.relight(a - 15, b + 15, c - 15, e + 15); }
    if (!this.stale.size) return false;
    let list = [...this.stale];
    if (list.length > many) {
      const far = (n) => { const x = (n % this.across + 0.5) * C - (eye?.x ?? this.w / 2), z = (floor(n / this.across) + 0.5) * C - (eye?.z ?? this.d / 2); return x * x + z * z; };
      list = list.sort((a, b) => far(a) - far(b)).slice(0, many);
    }
    for (const n of list) { this.stale.delete(n); this.draw(n); }
    return true;
  }

  draw(n) {
    const { w, h, d, blocks, light } = this, layer = w * d, cx = n % this.across, cz = floor(n / this.across);
    const x0 = cx * C, z0 = cz * C, x1 = min(w, x0 + C), z1 = min(d, z0 + C);
    const sheets = { solid: new Sheet(), cut: new Sheet(), clear: new Sheet() };
    const at = (x, y, z) => (x < 0 || z < 0 || y < 0 || x >= w || z >= d || y >= h ? 0 : blocks[x + (z + y * d) * w]);
    const lightOf = (x, y, z) => (x < 0 || z < 0 || y < 0 || x >= w || z >= d || y >= h ? 0xf0 : light[x + (z + y * d) * w]);
    const p = new Array(12), c = new Array(12), l = new Array(8), ao = [0, 0, 0, 0], t = [0, 0, 0];
    for (let y = 0; y < h; y++) for (let z = z0; z < z1; z++) for (let x = x0, i = x0 + (z + y * d) * w; x < x1; x++, i++) {
      const id = blocks[i];
      if (!id) continue;
      const b = BLOCKS[id], tint = TINT[id];
      if (b.shape === 'plant' || b.shape === 'spikes' || b.shape === 'ladder') { this.thin(sheets.cut, b, x, y, z, light[i]); continue; }
      const water = b.shape === 'water', high = b.shape === 'slab' ? 0.5 : water && at(x, y + 1, z) !== id ? 0.88 : 1;
      const sheet = b.glass || id === ID.water ? sheets.clear : sheets.solid;
      if (!water && high === 1 && x > 0 && z > 0 && y > 0 && x < w - 1 && z < d - 1 && y < h - 1
        && OPAQUE[blocks[i - 1]] && OPAQUE[blocks[i + 1]] && OPAQUE[blocks[i - w]] && OPAQUE[blocks[i + w]] && OPAQUE[blocks[i - layer]] && OPAQUE[blocks[i + layer]]) continue;      // deep underground
      for (let s = 0; s < 6; s++) {
        const { n: dir, c: corners, u, v, shade } = SIDES[s];
        const nx = x + dir[0], ny = y + dir[1], nz = z + dir[2], next = at(nx, ny, nz);
        if (OPAQUE[next] && !(s === 2 && high < 1)) continue;
        if (next === id && b.see && b.shape !== 'slab') continue;             // no walls inside water or glass
        if (next === id && b.shape === 'slab' && s !== 2 && s !== 3) continue;
        if (y === 0 && s === 3) continue;                                     // nobody sees the very bottom
        const inFront = high < 1 && s === 2 ? lightOf(x, y, z) : lightOf(nx, ny, nz);
        for (let k = 0; k < 4; k++) {
          const co = corners[k];
          p[k * 3] = x + co[0]; p[k * 3 + 1] = y + co[1] * high; p[k * 3 + 2] = z + co[2];
          let dark = 3, sky = inFront >> 4, lamp = inFront & 15, count = 1;
          if (!water && high === 1) {
            // The three places around this corner, in front of the side: blocks there make it darker.
            t[0] = nx; t[1] = ny; t[2] = nz;
            const du = co[u] ? 1 : -1, dv = co[v] ? 1 : -1;
            t[u] += du; const a1 = at(t[0], t[1], t[2]), l1 = lightOf(t[0], t[1], t[2]);
            t[v] += dv; const a3 = at(t[0], t[1], t[2]), l3 = lightOf(t[0], t[1], t[2]);
            t[u] -= du; const a2 = at(t[0], t[1], t[2]), l2 = lightOf(t[0], t[1], t[2]);
            const o1 = OPAQUE[a1], o2 = OPAQUE[a2], o3 = OPAQUE[a3];
            dark = o1 && o2 ? 0 : 3 - o1 - o2 - o3;
            if (!o1) { sky += l1 >> 4; lamp += l1 & 15; count++; }
            if (!o2) { sky += l2 >> 4; lamp += l2 & 15; count++; }
            if (!o3 && !(o1 && o2)) { sky += l3 >> 4; lamp += l3 & 15; count++; }
          }
          ao[k] = dark;
          const m = DARK[dark] * (b.light ? 1 : shade);
          c[k * 3] = tint[0] * m; c[k * 3 + 1] = tint[1] * m; c[k * 3 + 2] = tint[2] * m;
          l[k * 2] = sky / count; l[k * 2 + 1] = max(lamp / count, b.light);
        }
        let q = UVS[id][s];
        if (high < 1 && s !== 2 && s !== 3) q = [q[0], q[3] - (q[3] - q[1]) * high, q[2], q[3]];
        sheet.quad(p, q, c, l, ao[0] + ao[2] < ao[1] + ao[3]);
      }
    }
    const M = blockMaterials();
    let chunk = this.chunks[n];
    if (!chunk) chunk = this.chunks[n] = {};
    for (const kind of ['solid', 'cut', 'clear']) {
      const geo = sheets[kind].geometry();
      chunk[kind]?.geometry.dispose();
      if (!geo) { if (chunk[kind]) { this.object.remove(chunk[kind]); chunk[kind] = null; } continue; }
      if (chunk[kind]) chunk[kind].geometry = geo; else {
        const m = chunk[kind] = new THREE.Mesh(geo, M[kind]);
        m.matrixAutoUpdate = false;
        if (kind === 'clear') m.renderOrder = 2;
        this.object.add(m);
      }
    }
  }

  /** Flowers, ladders and spikes: flat pictures standing up. */
  thin(sheet, b, x, y, z, light) {
    const q = UVS[b.id][0], l = Array.from({ length: 8 }, (_, i) => (i % 2 ? max(light & 15, b.light) : light >> 4)), c = new Array(12).fill(1);
    const wall = (ax, az, bx, bz) => sheet.quad([x + ax, y, z + az, x + bx, y, z + bz, x + bx, y + 1, z + bz, x + ax, y + 1, z + az], q, c, l, false);
    if (b.shape === 'plant') { wall(0.1, 0.1, 0.9, 0.9); wall(0.9, 0.1, 0.1, 0.9); return; }
    if (b.shape === 'spikes') { wall(0, 0.25, 1, 0.25); wall(0, 0.75, 1, 0.75); wall(0.25, 0, 0.25, 1); wall(0.75, 0, 0.75, 1); return; }
    // A ladder leans on whichever block is behind it.
    const s = [[0, -1], [0, 1], [-1, 0], [1, 0]].find(([dx, dz]) => SOLID[this.at(x + dx, y, z + dz)]) || [0, -1];
    if (s[1]) { const f = s[1] < 0 ? 0.06 : 0.94; wall(0, f, 1, f); } else { const f = s[0] < 0 ? 0.06 : 0.94; wall(f, 0, f, 1); }
  }

  // ---------- touching ----------

  /** The first block along a line: { x, y, z, id, face: [x, y, z], far }, or null. */
  ray(from, dir, far = 60, { water = false } = {}) {
    let x = floor(from.x), y = floor(from.y), z = floor(from.z), t = 0;
    const sx = dir.x > 0 ? 1 : -1, sy = dir.y > 0 ? 1 : -1, sz = dir.z > 0 ? 1 : -1;
    const dx = abs(1 / (dir.x || 1e-9)), dy = abs(1 / (dir.y || 1e-9)), dz = abs(1 / (dir.z || 1e-9));
    let tx = (dir.x > 0 ? x + 1 - from.x : from.x - x) * dx, ty = (dir.y > 0 ? y + 1 - from.y : from.y - y) * dy, tz = (dir.z > 0 ? z + 1 - from.z : from.z - z) * dz;
    let face = [0, 0, 0];
    while (t <= far) {
      const id = this.at(x, y, z);
      if (id && (water || !LIQUID[id])) {
        if (BLOCKS[id].shape !== 'slab') return { x, y, z, id, face, far: t };
        const top = y + 0.5, hitY = from.y + dir.y * t;                  // half a block: is the line low enough?
        if (hitY <= top) return { x, y, z, id, face, far: t };
        const down = dir.y < 0 ? (top - from.y) / dir.y : Infinity;
        if (down <= min(tx, ty, tz)) return { x, y, z, id, face: [0, 1, 0], far: down };
      }
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += dx; face = [-sx, 0, 0]; } else if (ty < tz) { y += sy; t = ty; ty += dy; face = [0, -sy, 0]; } else { z += sz; t = tz; tz += dz; face = [0, 0, -sz]; }
      if ((x < 0 && sx < 0) || (z < 0 && sz < 0) || (y < 0 && sy < 0) || (x >= this.w && sx > 0) || (z >= this.d && sz > 0) || (y >= this.h && sy > 0)) return null;
    }
    return null;
  }

  /** Is there a block you would bump into in this box? The edge of the world counts as one. */
  bumps(x0, y0, z0, x1, y1, z1) {
    if (x0 < 0 || z0 < 0 || x1 > this.w || z1 > this.d) return true;
    const ax = floor(x0), bx = ceil(x1), az = floor(z0), bz = ceil(z1), ay = max(0, floor(y0)), by = min(this.h, ceil(y1));
    for (let y = ay; y < by; y++) for (let z = az; z < bz; z++) for (let x = ax; x < bx; x++) {
      const tall = TALL[this.blocks[x + (z + y * this.d) * this.w]];
      if (tall && y0 < y + tall) return true;
    }
    return false;
  }

  /** Runs fn(id, x, y, z) for each block that a box touches. */
  touching(x0, y0, z0, x1, y1, z1, fn) {
    for (let y = max(0, floor(y0)); y <= min(this.h - 1, floor(y1)); y++) for (let z = max(0, floor(z0)); z <= min(this.d - 1, floor(z1)); z++) for (let x = max(0, floor(x0)); x <= min(this.w - 1, floor(x1)); x++) {
      const id = this.blocks[x + (z + y * this.d) * this.w];
      if (id) fn(id, x, y, z);
    }
  }

  // ---------- saving ----------

  /** The blocks squeezed small: how many in a row, then which. */
  pack() {
    const b = this.blocks, out = [];
    for (let i = 0; i < b.length;) { let n = 1; while (n < 256 && i + n < b.length && b[i + n] === b[i]) n++; out.push(n - 1, b[i]); i += n; }
    return new Uint8Array(out);
  }
  static unpack(small, w, h, d) {
    const b = new Uint8Array(w * h * d);
    for (let i = 0, at = 0; i < small.length; i += 2) { b.fill(small[i + 1], at, at + small[i] + 1); at += small[i] + 1; }
    return new World(w, h, d, b);
  }

  free() {
    for (const chunk of this.chunks) for (const m of Object.values(chunk || {})) m?.geometry.dispose();
    this.chunks.fill(null);
    this.object.removeFromParent();
    this.object.clear();
  }
}
