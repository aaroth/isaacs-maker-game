// The shapes that characters' bodies are made of.
//
// Every body part is a cube blown up into a smooth shape: a function takes a
// point c on the surface of a cube (largest coordinate = 1) and gives the
// matching point on the part. That gives three things for free:
//  - a paint picture with no squashed bits (each cube side is one square of it),
//  - a simple address for "where on the body" (the cube point), which still
//    works when the part is stretched or the body is swapped for another,
//  - a way to wrap flat things, such as mouths, around the surface.

import * as THREE from 'three';

const Q = Math.PI / 4;
export const PAD = 8;               // spare paint pixels around each square, so seams don't show

// For each cube side: which way it faces, then its left-to-right and bottom-to-top directions.
const SIDES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
].map((side) => side.map((v) => new THREE.Vector3(...v)));

/** The cube point at (a, b), each -1..1, on a side. Values past 1 carry on around the corner. */
function cubePoint(side, a, b, out = new THREE.Vector3()) {
  const [n, right, up] = SIDES[side];
  const lim = 1.9;
  out.copy(n)
    .addScaledVector(right, Math.tan(Math.max(-lim, Math.min(lim, a)) * Q))
    .addScaledVector(up, Math.tan(Math.max(-lim, Math.min(lim, b)) * Q));
  return toCube(out);
}

/** Pushes a direction out to the surface of the cube. */
export function toCube(v) {
  return v.divideScalar(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) || 1);
}

/** Which side a cube point is on, and where on that side. */
function sideOf(c) {
  const ax = Math.abs(c.x), ay = Math.abs(c.y), az = Math.abs(c.z);
  const side = az >= ax && az >= ay ? (c.z > 0 ? 4 : 5) : ax >= ay ? (c.x > 0 ? 0 : 1) : (c.y > 0 ? 2 : 3);
  const [n, right, up] = SIDES[side];
  const m = c.dot(n);
  return { side, a: Math.atan(c.dot(right) / m) / Q, b: Math.atan(c.dot(up) / m) / Q };
}

// ---------- outlines spun around an axis ----------

/** A smooth curve through [radius, y] points, listed from the top of the shape to the bottom. */
export function outline(points) {
  const first = points[0], last = points[points.length - 1];
  // Mirror the ends across the axis so the top and bottom come out round, not pointed.
  const all = [[-points[1][0], points[1][1]], ...points, [-points[points.length - 2][0], points[points.length - 2][1]]];
  const curve = new THREE.CatmullRomCurve3(all.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  const poly = [];
  const segs = all.length - 1;
  for (let i = 0; i <= 160; i++) {
    const p = curve.getPoint((1 + (i / 160) * (segs - 2)) / segs);
    poly.push([Math.max(0, p.x), p.y]);
  }
  poly[0] = [0, first[1]];
  poly[160] = [0, last[1]];
  return poly;
}

/** The outline of a pill: radius r0 at the top (y = 0), r1 at the bottom (y = -len). */
export function pill(r0, r1, len) {
  const poly = [];
  for (let i = 0; i <= 20; i++) { const t = (i / 20) * Math.PI / 2; poly.push([r0 * Math.sin(t), r0 * Math.cos(t)]); }
  for (let i = 1; i < 20; i++) { const t = i / 20; poly.push([r0 + (r1 - r0) * t, -len * t]); }
  for (let i = 0; i <= 20; i++) { const t = (i / 20) * Math.PI / 2; poly.push([r1 * Math.cos(t), -len - r1 * Math.sin(t)]); }
  return poly;
}

/**
 * Spins an outline around the y axis. `square` above 2 makes the cross-section
 * squarer; `bend(p, d)` can push points around afterwards (d is the direction).
 */
export function spin(poly, { square = 2, bend = null } = {}) {
  const dist = [0];
  for (let i = 1; i < poly.length; i++) dist.push(dist[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
  const total = dist[dist.length - 1];
  const N = 256, table = [];
  for (let i = 0, k = 0; i <= N; i++) {
    const want = (i / N) * total;
    while (k < poly.length - 2 && dist[k + 1] < want) k++;
    const f = (want - dist[k]) / ((dist[k + 1] - dist[k]) || 1);
    table.push([poly[k][0] + (poly[k + 1][0] - poly[k][0]) * f, poly[k][1] + (poly[k + 1][1] - poly[k][1]) * f]);
  }
  const d = new THREE.Vector3();
  return (c, out = new THREE.Vector3()) => {
    d.copy(c).normalize();
    const t = Math.acos(Math.max(-1, Math.min(1, d.y))) / Math.PI * N;
    const i = Math.min(N - 1, Math.floor(t)), f = t - i;
    let r = table[i][0] + (table[i + 1][0] - table[i][0]) * f;
    const y = table[i][1] + (table[i + 1][1] - table[i][1]) * f;
    const flat = Math.hypot(d.x, d.z) || 1;
    const sx = d.x / flat, sz = d.z / flat;
    if (square !== 2 && (sx || sz)) r *= Math.pow(Math.pow(Math.abs(sx), square) + Math.pow(Math.abs(sz), square), -1 / square);
    out.set(sx * r, y, sz * r);
    if (bend) bend(out, d);
    return out;
  };
}

/** A ball, stretched to x, y, z. `bend` works as in spin(). */
export function ball(x, y = x, z = x, bend = null) {
  const d = new THREE.Vector3();
  return (c, out = new THREE.Vector3()) => {
    d.copy(c).normalize();
    out.set(d.x * x, d.y * y, d.z * z);
    if (bend) bend(out, d);
    return out;
  };
}

/** A box with rounded edges; x, y, z are half its sizes. */
export function roundBox(x, y, z, r) {
  const inner = new THREE.Vector3();
  return (c, out = new THREE.Vector3()) => {
    out.set(c.x * x, c.y * y, c.z * z);
    inner.set(
      Math.max(r - x, Math.min(x - r, out.x)),
      Math.max(r - y, Math.min(y - r, out.y)),
      Math.max(r - z, Math.min(z - r, out.z)));
    return out.sub(inner).setLength(r).add(inner);
  };
}

/** A foot: a ball with a flat sole. The sole is at y = -0.35 * height. */
export const foot = (x, y, z) => ball(x, y, z, (p) => { if (p.y < 0) p.y *= 0.35; });

// ---------- surfaces ----------

const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q = new THREE.Vector3();

/** A part's surface: the shape plus how it is stretched and moved inside its joint. */
export class Surface {
  constructor(shape) {
    this.shape = shape;
    this.scale = new THREE.Vector3(1, 1, 1);
    this.offset = new THREE.Vector3();
  }
  point(c, out = new THREE.Vector3()) { return this.shape(c, out).multiply(this.scale).add(this.offset); }

  /** How the surface moves for a small step along a cube side's right and up directions. */
  slopes(c) {
    const { side, a, b } = sideOf(c);
    const e = 0.02;
    const da = this.point(cubePoint(side, a + e, b, _q), new THREE.Vector3()).sub(this.point(cubePoint(side, a - e, b, _p1), _p2)).divideScalar(2 * e);
    const db = this.point(cubePoint(side, a, b + e, _q), new THREE.Vector3()).sub(this.point(cubePoint(side, a, b - e, _p1), _p2)).divideScalar(2 * e);
    return { side, a, b, da, db };
  }
  normal(c) {
    const { da, db } = this.slopes(c);
    return da.cross(db).normalize();
  }

  /** Axes for something stuck on at c: z points out, y points up (or, on top of things, backwards). */
  frame(c) {
    const z = this.normal(c);
    const up = Math.abs(z.y) > 0.92 ? new THREE.Vector3(0, 0, z.y > 0 ? -1 : 1) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, z).normalize();
    return { p: this.point(c), x, y: new THREE.Vector3().crossVectors(z, x), z };
  }

  /**
   * Returns wrap(x, y, h, out): lays a flat picture centred on c around the
   * surface, h above it. `turn` spins the picture.
   */
  wrapper(c, turn = 0) {
    const { side, a, b, da, db } = this.slopes(c);
    const f = this.frame(c);
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const right = f.x.clone().multiplyScalar(cos).addScaledVector(f.y, sin);
    const up = f.y.clone().multiplyScalar(cos).addScaledVector(f.x, -sin);
    // Solve for the step in (a, b) that moves one unit right, and one unit up.
    const A = da.dot(da), B = da.dot(db), C = db.dot(db), det = A * C - B * B || 1e-9;
    const step = (v) => { const p = da.dot(v), q = db.dot(v); return [(C * p - B * q) / det, (A * q - B * p) / det]; };
    const R = step(right), U = step(up);
    const cc = new THREE.Vector3();
    return (x, y, lift, out = new THREE.Vector3()) => {
      cubePoint(side, a + x * R[0] + y * U[0], b + x * R[1] + y * U[1], cc);
      this.point(cc, out);
      return lift ? out.addScaledVector(this.normal(cc), lift) : out;
    };
  }
}

/** The mirror image of a cube point: same place on the other side of the body. */
export const mirrored = ([x, y, z]) => [-x, y, z];

// ---------- geometry ----------

/** Size in pixels of the paint picture for squares of size s. */
export const paintSize = (s) => ({ w: 3 * (s + 2 * PAD), h: 2 * (s + 2 * PAD) });

/** Turns a shape into a mesh geometry with n steps per cube side and paint squares of s pixels. */
export function buildGeometry(shape, n, s) {
  const { w, h } = paintSize(s);
  const surface = new Surface(shape);
  const pos = [], nor = [], uv = [], index = [];
  const c = new THREE.Vector3(), p = new THREE.Vector3();
  for (let side = 0; side < 6; side++) {
    const col = side % 3, row = Math.floor(side / 3);
    const start = pos.length / 3;
    // One extra ring of points around each square has the same place on the body as the edge
    // but sits further out in the paint picture. It is invisible in 3D and fills the spare pixels.
    for (let j = -1; j <= n + 1; j++) {
      for (let i = -1; i <= n + 1; i++) {
        const a = Math.max(0, Math.min(n, i)) / n * 2 - 1, b = Math.max(0, Math.min(n, j)) / n * 2 - 1;
        cubePoint(side, a, b, c);
        shape(c, p);
        const nn = surface.normal(c);
        pos.push(p.x, p.y, p.z);
        nor.push(nn.x, nn.y, nn.z);
        const px = PAD + (a + 1) / 2 * s + (i < 0 ? -PAD : i > n ? PAD : 0);
        const py = PAD + (b + 1) / 2 * s + (j < 0 ? -PAD : j > n ? PAD : 0);
        uv.push((col * (s + 2 * PAD) + px) / w, (row * (s + 2 * PAD) + py) / h);
      }
    }
    const m = n + 3;
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
      const k = start + j * m + i;
      index.push(k, k + 1, k + m + 1, k, k + m + 1, k + m);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** The cube point for a spot in the paint picture (what a click on the body reports). */
export function cubeFromUv(u, v, s) {
  const { w, h } = paintSize(s);
  const cell = s + 2 * PAD;
  const col = Math.min(2, Math.floor(u * w / cell)), row = Math.min(1, Math.floor(v * h / cell));
  const a = ((u * w - col * cell - PAD) / s) * 2 - 1, b = ((v * h - row * cell - PAD) / s) * 2 - 1;
  return cubePoint(row * 3 + col, Math.max(-1, Math.min(1, a)), Math.max(-1, Math.min(1, b)));
}
