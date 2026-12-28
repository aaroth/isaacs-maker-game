// Mouths. A mouth is laid flat against the face and reshaped as it opens, so it
// can follow a voice: setOpen(0) is shut, setOpen(1) is wide open.
//
// Sizes are for a head about 0.37 from its middle to its side.

import * as THREE from 'three';

const { abs, max, min, sin, PI } = Math;
const COLS = 40;

// Flat mouths. w: half width. bend: how much the ends curl up (smile) or down.
// gap: how far it opens. rest: how open it is when nobody is talking.
// up: how much of the opening goes upwards. lip: how thick the lips are.
// top/low: tooth(u) gives a tooth's length at u (-1..1), as a share of `gap`.
const even = (len) => () => len;
const jag = (n, len, shift = 0) => (u) => len * (1 - abs(((((u + shift) * n) % 2) + 2) % 2 - 1));
const fang = (at, wide, len) => (u) => max(0, 1 - abs(abs(u) - at) / wide) * len;

const FLAT = {
  smile: { color: '#8c2430', w: 0.155, bend: 0.075, gap: 0.15, rest: 0, up: 0.1, lip: 0.011, tongue: true },
  grin: { color: '#8c2430', w: 0.17, bend: 0.07, gap: 0.145, rest: 0.55, up: 0.15, lip: 0.011, top: even(0.42), low: even(0.3) },
  laugh: { color: '#8c2430', w: 0.16, bend: 0.055, gap: 0.2, rest: 0.7, up: 0.05, lip: 0.011, top: even(0.2), tongue: true },
  fangs: { color: '#b3202c', w: 0.16, bend: 0.045, gap: 0.16, rest: 0.28, up: 0.15, lip: 0.013, top: fang(0.55, 0.17, 0.72), tongue: true },
  monster: { color: '#3c1420', w: 0.215, bend: 0.055, gap: 0.21, rest: 0.6, up: 0.25, lip: 0.016, top: jag(5, 0.44), low: jag(5, 0.4, 0.2), tongue: true },
  buck: { color: '#8c2430', w: 0.145, bend: 0.055, gap: 0.15, rest: 0.22, up: 0.1, lip: 0.011, buck: 0.085, tongue: true },
  lips: { color: '#e0244f', w: 0.125, bend: 0.03, gap: 0.14, rest: 0, up: 0.35, lip: 0.032, bow: true, top: even(0.2) },
  sad: { color: '#8c2430', w: 0.14, bend: -0.07, gap: 0.13, rest: 0, up: 0.3, lip: 0.012, tongue: true },
  oh: { color: '#8c2430', w: 0.075, bend: 0, gap: 0.16, rest: 0.62, up: 0.5, lip: 0.016, round: true, tongue: true },
  straight: { color: '#5a2a2a', w: 0.13, bend: 0, gap: 0.12, rest: 0, up: 0.35, lip: 0.012, top: even(0.25) },
};

const strip = (rows) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((COLS + 1) * rows * 3), 3));
  const index = [];
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < COLS; i++) {
    const a = r * (COLS + 1) + i, b = a + COLS + 1;
    index.push(a, b, b + 1, a, b + 1, a + 1);
  }
  g.setIndex(index);
  return g;
};

class FlatMouth {
  constructor(style, color) {
    this.def = FLAT[style];
    this.object = new THREE.Group();
    this.main = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
    const add = (rows, material) => {
      const m = new THREE.Mesh(strip(rows), material);
      m.frustumCulled = false;
      this.object.add(m);
      return m.geometry;
    };
    const paint = (c, roughness = 0.4) => new THREE.MeshStandardMaterial({ color: c, roughness, side: THREE.DoubleSide });
    this.hole = add(6, paint('#2a0a10', 0.9));
    if (this.def.tongue) this.tongue = add(3, paint('#ee6a7c', 0.35));
    if (this.def.top || this.def.buck) this.top = add(3, paint('#fffdf5', 0.2));
    if (this.def.low) this.low = add(3, paint('#fffdf5', 0.2));
    this.main.side = THREE.DoubleSide;
    this.lipTop = add(5, this.main);
    this.lipLow = add(5, this.main);
    this.wrap = null;
    this.open = -1;
  }

  /** wrap(x, y, lift, out) puts a point of the flat picture on the face; k is the size. */
  place(wrap, k) { this.wrap = wrap; this.k = k; this.open = -1; this.setOpen(0); }

  setOpen(amount) {
    const open = max(0, min(1, amount));
    if (!this.wrap || abs(open - this.open) < 0.004) return;
    this.open = open;
    const d = this.def, k = this.k, p = new THREE.Vector3();
    const gap = d.gap * (d.rest + (1 - d.rest) * open);
    const w = d.w * (1 - 0.14 * open * (1 - d.rest));
    const xs = [], tops = [], lows = [];
    for (let i = 0; i <= COLS; i++) {
      const u = -sin((0.5 - i / COLS) * PI);               // closer together at the corners
      const hump = d.round ? Math.sqrt(max(0, 1 - u * u)) : Math.pow(max(0, 1 - Math.pow(abs(u), 2.3)), 0.62);
      const mid = d.bend * (u * u - 0.45) + (d.bow ? 0.012 * (Math.cos(u * PI * 2) * -0.5) * (1 - abs(u)) : 0);
      xs.push(u);
      tops.push(mid + gap * hump * d.up);
      lows.push(mid - gap * hump * (1 - d.up));
    }
    const fill = (geo, rows, yAt, lift) => {
      const a = geo.attributes.position;
      for (let r = 0; r < rows; r++) for (let i = 0; i <= COLS; i++) {
        const [x, y, h] = yAt(i, r / (rows - 1));
        this.wrap(x * k, y * k, (h ?? lift) * k, p);
        a.setXYZ(r * (COLS + 1) + i, p.x, p.y, p.z);
      }
      a.needsUpdate = true;
      geo.computeVertexNormals();
    };
    fill(this.hole, 6, (i, t) => [xs[i] * w, tops[i] + (lows[i] - tops[i]) * t], 0.004);
    if (this.tongue) {
      fill(this.tongue, 3, (i, t) => {
        const x = xs[i] * 0.62, u = xs[i];
        const j = min(COLS, max(0, Math.round((0.5 + Math.asin(x) / PI) * COLS)));
        const y0 = lows[j], y1 = min(tops[j], y0 + gap * 0.42 * Math.sqrt(max(0, 1 - u * u)));
        return [x * w, y0 + (y1 - y0) * t, 0.007 + 0.006 * sin(t * PI)];
      });
    }
    if (this.top) {
      fill(this.top, 3, (i, t) => {
        if (d.buck) {                                       // two big front teeth, always showing
          const x = xs[i] * 0.3 * w, len = d.buck * (abs(xs[i]) < 0.06 ? 0.25 : 1) * (abs(xs[i]) > 0.97 ? 0.8 : 1);
          const j = min(COLS, max(0, Math.round((0.5 + Math.asin(xs[i] * 0.3) / PI) * COLS)));
          return [x, tops[j] - len * t, 0.013];
        }
        const y = max(lows[i], tops[i] - d.top(xs[i]) * d.gap);
        return [xs[i] * w, tops[i] + (y - tops[i]) * t, 0.01];
      });
    }
    if (this.low) fill(this.low, 3, (i, t) => { const y = min(tops[i], lows[i] + d.low(xs[i]) * d.gap); return [xs[i] * w, lows[i] + (y - lows[i]) * t, 0.009]; });
    // Lips: a rounded ribbon along each edge.
    const lip = (edge, dir) => (i, t) => {
      const fat = d.lip * (d.bow ? 0.35 + 0.65 * Math.sqrt(max(0, 1 - xs[i] ** 2)) : 1);
      const a = t * PI;
      return [xs[i] * (w + d.lip * 0.4), edge[i] + dir * (d.bow ? fat * 0.45 : 0) - Math.cos(a) * fat, 0.004 + sin(a) * fat * 0.9 + 0.004];
    };
    fill(this.lipTop, 5, lip(tops, 1));
    fill(this.lipLow, 5, lip(lows, -1));
  }
}

// Mouths made of solid pieces that move: a robot's light-up speaker and a beak.
class SolidMouth {
  constructor(style, color) {
    this.object = new THREE.Group();
    this.main = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
    this.style = style;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; this.object.add(m); return m; };
    if (style === 'robot') {
      add(new THREE.BoxGeometry(0.34, 0.13, 0.03), new THREE.MeshStandardMaterial({ color: '#1a2026', roughness: 0.3 }), 0, 0, 0.004);
      this.main.emissive.set(color);
      this.bars = Array.from({ length: 7 }, (_, i) => add(new THREE.BoxGeometry(0.026, 0.095, 0.02), this.main, (i - 3) * 0.043, 0, 0.018));
    } else {
      const half = (flip) => {
        const geo = new THREE.ConeGeometry(0.1, 0.24, 28, 1, false);
        geo.rotateX(PI / 2);
        geo.scale(1.15, 0.55, 1);
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) if (p.getY(i) * flip < 0) p.setY(i, 0);
        geo.translate(0, 0, 0.09);
        geo.computeVertexNormals();
        return add(geo, this.main, 0, 0, 0);
      };
      this.upper = half(1);
      this.lower = half(-1);
      this.lower.scale.set(0.88, 0.9, 0.86);
      add(new THREE.SphereGeometry(0.055, 14, 10), new THREE.MeshStandardMaterial({ color: '#5a1220', roughness: 0.8 }), 0, 0, 0).scale.set(1.3, 0.5, 0.5);
    }
  }
  setOpen(amount) {
    const open = max(0, min(1, amount));
    if (this.bars) {
      this.main.emissiveIntensity = 0.6 + open * 1.6;
      this.bars.forEach((b, i) => { b.scale.y = 0.18 + 0.82 * open * (0.55 + 0.45 * sin(i * 2.4 + open * 9)); });
    } else {
      this.upper.rotation.x = -open * 0.22;
      this.lower.rotation.x = 0.02 + open * 0.5;
    }
  }
}

export const MOUTHS = {
  ...Object.fromEntries(Object.entries(FLAT).map(([k, d]) => [k, { color: d.color }])),
  robot: { color: '#33e0ff', solid: true },
  beak: { color: '#ffa81f', solid: true },
};

export function buildMouth(style, color) {
  const def = MOUTHS[style];
  return def.solid ? new SolidMouth(style, color || def.color) : new FlatMouth(style, color || def.color);
}
