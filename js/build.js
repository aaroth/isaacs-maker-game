// Tools for building the places in sets.js: gluing lots of simple shapes into
// one, painting textures, skies, and things that sway in the wind or the water.

import * as THREE from 'three';

const { PI } = Math;

/** Random numbers that come out the same every time, so a place always looks the same. */
export function dice(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.of = (a, b) => a + (b - a) * next();
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

// ---------- shapes ----------

export const ball = (r = 1, s = 14) => new THREE.SphereGeometry(r, s, Math.max(5, Math.round(s * 0.65)));
export const box = (x = 1, y = 1, z = 1) => new THREE.BoxGeometry(x, y, z);
export const rod = (top, bottom, h, s = 14, open = false) => new THREE.CylinderGeometry(top, bottom, h, s, 1, open);
export const cone = (r, h, s = 14) => new THREE.ConeGeometry(r, h, s);
export const ring = (r, t, s = 24, arc = PI * 2) => new THREE.TorusGeometry(r, t, 8, s, arc);
export const spun = (pts, s = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), s);
export const tube = (pts, r, seg = 16, s = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, s);
export function flat(points, depth = 0.1, curved = false) {
  const shape = new THREE.Shape();
  if (curved) { shape.moveTo(...points[0]); shape.splineThru(points.slice(1).map((p) => new THREE.Vector2(...p))); } else shape.setFromPoints(points.map((p) => new THREE.Vector2(...p)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}
/** Pushes the points of a shape about, so that rocks and hills look lumpy. */
export function lumpy(geo, amount, seed = 1) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Worked out from the place, so points that share a place stay together.
    const n = Math.sin(v.x * 5.1 + seed) * Math.sin(v.y * 4.3 + seed * 2.1) * Math.sin(v.z * 4.7 + seed * 0.7) + 0.5 * Math.sin(v.x * 9.7 + v.y * 11.3 + v.z * 8.1 + seed);
    v.multiplyScalar(1 + n * amount);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _o = new THREE.Object3D(), _c = new THREE.Color();

/** Lots of shapes glued into one, each with its own colour. One big shape draws much faster than many small ones. */
export class Pile {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.index = []; }

  /**
   * at, turn, size: where it goes. color: '#rrggbb', or a function of the point (in place) giving one.
   * fade: how much darker the bottom of the shape is, which makes it sit on the ground.
   */
  add(geo, color, at = [0, 0, 0], turn = [0, 0, 0], size = 1, { fade = 0 } = {}) {
    _o.position.set(...at);
    _o.rotation.set(...turn);
    typeof size === 'number' ? _o.scale.setScalar(size) : _o.scale.set(...size);
    _o.updateMatrix();
    return this.put(geo, color, _o.matrix, fade);
  }

  put(geo, color, matrix, fade = 0) {
    const p = geo.attributes.position, n = geo.attributes.normal, start = this.pos.length / 3;
    _m.copy(matrix); _n.getNormalMatrix(_m);
    const fixed = typeof color === 'function' ? null : new THREE.Color(color);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(_m);
      this.pos.push(_v.x, _v.y, _v.z);
      low = Math.min(low, _v.y); high = Math.max(high, _v.y);
      const x = _v.x, y = _v.y, z = _v.z;
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize();
      this.nor.push(_v.x, _v.y, _v.z);
      // Textures are laid straight on, from whichever side the surface faces.
      const ax = Math.abs(_v.x), ay = Math.abs(_v.y), az = Math.abs(_v.z);
      if (ay > ax && ay > az) this.uv.push(x, z); else if (ax > az) this.uv.push(z, y); else this.uv.push(x, y);
      const c = fixed || _c.set(color(x, y, z));
      this.col.push(c.r, c.g, c.b);
    }
    if (fade) for (let i = 0; i < p.count; i++) {
      const k = 1 - fade * (1 - (this.pos[(start + i) * 3 + 1] - low) / (high - low || 1));
      for (let j = 0; j < 3; j++) this.col[(start + i) * 3 + j] *= k;
    }
    const flip = _m.determinant() < 0, idx = geo.index;
    const count = idx ? idx.count : p.count, at = (i) => start + (idx ? idx.getX(i) : i);
    for (let i = 0; i < count; i += 3) this.index.push(at(i), at(i + (flip ? 2 : 1)), at(i + (flip ? 1 : 2)));
    geo.dispose();
    return this;
  }

  geometry(perUnit = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv.map((v) => v * perUnit), 2));
    g.setIndex(this.index);
    return g;
  }

  /** One mesh of everything. map: a texture on top of the colours; tile: how wide one copy of it is. */
  mesh({ map = null, tile = 1, cast = true, receive = true, rough = 0.85, sway: swaying = null, ...more } = {}) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, map, ...more });
    if (swaying) sway(mat, swaying);
    const m = new THREE.Mesh(this.geometry(1 / tile), mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  }
}

// ---------- textures ----------

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
export function texture(w, h, draw, { repeat = null } = {}) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat !== true) t.repeat.set(...repeat); }
  return t;
}
/** Speckles that join up at the edges, for grass, sand and dirt. */
export function speckle(x, w, h, colors, count, r0, r1, rnd, tall = 1) {
  for (let i = 0; i < count; i++) {
    const px = rnd() * w, py = rnd() * h, r = rnd.of(r0, r1);
    x.fillStyle = rnd.pick(colors);
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      if (px + dx < -r1 * 2 || px + dx > w + r1 * 2 || py + dy < -r1 * 2 * tall || py + dy > h + r1 * 2 * tall) continue;
      x.beginPath(); x.ellipse(px + dx, py + dy, r, r * tall, 0, 0, 7); x.fill();
    }
  }
}

/** Flat ground out to the horizon. */
export function ground(map, tile, { size = 70, color = '#ffffff', rough = 0.95 } = {}) {
  const geo = new THREE.CircleGeometry(size, 48);
  geo.rotateX(-PI / 2);
  if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(size * 2 / tile, size * 2 / tile); }
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, color, roughness: rough }));
  m.receiveShadow = true;
  m.name = 'ground';
  return m;
}

// ---------- sky ----------

/** A sky that fades between colours, listed from straight up to the horizon (and below). */
export function sky(...colors) {
  const geo = new THREE.SphereGeometry(95, 24, 24), p = geo.attributes.position, col = [];
  const list = colors.map((c) => new THREE.Color(c)), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const up = Math.max(0, p.getY(i) / 95), k = (1 - Math.sqrt(up)) * (list.length - 1), n = Math.min(list.length - 2, Math.floor(k));
    c.copy(list[n]).lerp(list[n + 1], k - n);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  m.renderOrder = -10;
  return m;
}

/** Puffy clouds that drift slowly. spots: [x, y, z, size] */
export function clouds(spots, color = '#ffffff', under = '#cfe2f3') {
  const pile = new Pile(), rnd = dice(5), a = new THREE.Color(color), b = new THREE.Color(under), c = new THREE.Color();
  for (const [x, y, z, s] of spots) {
    for (let i = 0; i < 6; i++) {
      const r = s * (i ? rnd.of(0.45, 0.8) : 1), cx = x + (i ? (i % 2 ? 1 : -1) * s * rnd.of(0.6, 1.7) : 0), cy = y + (i ? -s * 0.2 : 0);
      pile.add(ball(1, 12), (_, py) => '#' + c.copy(b).lerp(a, Math.max(0, Math.min(1, (py - y) / s * 0.8 + 0.7))).getHexString(), [cx, cy, z + rnd.of(-1, 1)], [0, 0, 0], [r, r * 0.72, r]);
    }
  }
  const m = new THREE.Mesh(pile.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }));
  m.onUpdate = (t) => { m.position.x = Math.sin(t * 0.012) * 9; };
  return m;
}

// ---------- moving bits ----------

export const clock = { value: 0 };          // shared by everything that sways

/** Makes a shape sway: more the further it is from the ground, or from the top if it hangs. */
export function sway(material, { amount = 0.05, speed = 1.4, hang = 0 } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = clock;
    shader.vertexShader = 'uniform float uClock;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      vec3 place = position;
      #ifdef USE_INSTANCING
        place += vec3(instanceMatrix[3]);
      #endif
      float far = ${hang ? `max(0.0, ${hang.toFixed(2)} - place.y)` : 'max(0.0, position.y)'};
      float wave = sin(uClock * ${speed.toFixed(2)} + place.x * 0.9 + place.z * 0.6 + far * 0.8);
      transformed.x += wave * far * ${amount.toFixed(3)};
      transformed.z += cos(uClock * ${(speed * 0.8).toFixed(2)} + place.x) * far * ${(amount * 0.4).toFixed(3)};`);
  };
  material.customProgramCacheKey = () => `sway ${amount} ${speed} ${hang}`;
  return material;
}

/** The same shape many times over, in different places. places: [{ at, turn, size, color }] */
export function many(geo, material, places) {
  const m = new THREE.InstancedMesh(geo, material, places.length);
  places.forEach((p, i) => {
    _o.position.set(...p.at); _o.rotation.set(...(p.turn || [0, 0, 0]));
    typeof p.size === 'number' ? _o.scale.setScalar(p.size) : _o.scale.set(...(p.size || [1, 1, 1]));
    _o.updateMatrix();
    m.setMatrixAt(i, _o.matrix);
    if (p.color) m.setColorAt(i, _c.set(p.color));
  });
  m.castShadow = false; m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

/** Something that shines by itself: lamps, windows, flames. */
export const shining = (color, power = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), toneMapped: false, fog: false });

/** A soft round glow that always faces the camera. */
let glowDot = null;
export function glow(color, size, strength = 0.7) {
  glowDot ||= texture(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot, color, opacity: strength, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  s.material.userData.keepMap = true;
  s.scale.setScalar(size);
  s.raycast = () => {};
  return s;
}

/** Frees the memory of a place. */
export function clearAway(object) {
  object.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (!o.isSprite) o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { if (m.map && !m.userData.keepMap) m.map.dispose(); m.dispose(); }
  });
  object.removeFromParent();
}
