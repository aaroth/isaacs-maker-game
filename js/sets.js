// The places to film in: castle, space, jungle, city, underwater and bedroom.
//
// The camera looks towards -z. Characters act on flat ground at y = 0, from
// about x = -6 to 6 and z = -5 to 3, so big scenery stays out of there.
// Each place returns:
//   { object, tick(t), fog: [color, near, far], light: { color, power, from, all, rim }, turn, far }
//   turn = how far round the camera may go, far = how far away.

import * as THREE from 'three';
import { dice, ball, box, rod, cone, ring, spun, tube, flat, lumpy, Pile, canvas, texture, speckle, ground, sky, clouds, clock, sway, many, shining, glow } from './build.js?v=4';

const { PI, sin, cos, abs, max, min } = Math;
const group = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

/** A plane lying on the ground, just above it. */
function rug(w, d, material, x = 0, z = 0, y = 0.006) {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-PI / 2);
  Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

/** A flag that waves, on a pole that stands at the origin. */
function flag(color, high = 1.6, w = 1.1, h = 0.65) {
  const geo = new THREE.PlaneGeometry(w, h, 12, 2);
  geo.translate(w / 2, 0, 0);
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide }));
  cloth.position.y = high - h / 2;
  const pole = new Pile().add(rod(0.03, 0.04, high, 8), '#e8e3d6', [0, high / 2, 0]).add(ball(0.07, 10), '#ffc53a', [0, high + 0.04, 0]).mesh();
  const g = group(pole, cloth), phase = high * 7 + w;
  g.tick = (t) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, sin(x * 5 / w - t * 5 + phase) * 0.13 * x / w); }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  };
  return g;
}

/** A flickering flame with a glow around it. */
function flame(size = 1) {
  const big = new THREE.Mesh(cone(0.12, 0.42, 12), shining('#ff8a1c', 1.05)), hot = new THREE.Mesh(cone(0.065, 0.26, 10), shining('#ffe27a', 1.1));
  big.position.y = 0.2; hot.position.set(0, 0.14, 0.05);
  const halo = at(glow('#ff9a3a', 1.7, 0.55), 0, 0.2, 0.1), g = group(big, hot, halo), phase = Math.random() * 9;
  g.scale.setScalar(size);
  g.tick = (t) => {
    const f = sin(t * 13 + phase) * 0.5 + sin(t * 21.7 + phase * 2) * 0.5;
    big.scale.set(1 - f * 0.1, 1 + f * 0.2, 1 - f * 0.1); hot.scale.y = 1 - f * 0.2;
    halo.material.opacity = 0.5 + f * 0.1;
  };
  return g;
}

const stonework = (light, dark, mortar, rnd) => texture(512, 512, (x, w, h) => {
  x.fillStyle = mortar; x.fillRect(0, 0, w, h);
  const a = new THREE.Color(light), b = new THREE.Color(dark), c = new THREE.Color();
  for (let r = 0; r < 8; r++) for (let i = 0; i < 4; i++) {
    x.fillStyle = '#' + c.copy(a).lerp(b, rnd()).getHexString();
    const px = i * 128 + (r % 2) * 64;
    for (const dx of [0, -w]) { x.beginPath(); x.roundRect(px + 3 + dx, r * 64 + 3, 122, 58, 9); x.fill(); }
  }
}, { repeat: true });

// ---------- castle ----------

function castle() {
  const rnd = dice(11), out = new THREE.Group(), ticks = [];
  out.add(sky('#2b7fd8', '#6fb8f0', '#cdeafa'), clouds([[-24, 19, -52, 4.4], [9, 25, -60, 5], [33, 17, -48, 4], [-52, 16, -25, 4], [54, 20, -22, 4.4]]));
  out.add(ground(texture(512, 512, (x, w, h) => { x.fillStyle = '#5b9c40'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#54933a', '#66a749', '#4d8935'], 700, 3, 9, rnd, 1.7); }), 6));

  // The path to the gate.
  const cobbles = texture(256, 1024, (x, w, h) => {
    for (let r = 0; r < 23; r++) for (let i = 0; i < 6; i++) {
      const edge = i === 0 || i === 5;
      if (edge && rnd() < 0.3) continue;
      x.fillStyle = rnd.pick(['#b8ab95', '#a89a84', '#c6baa5', '#9d917d']);
      x.beginPath(); x.roundRect(i * 42 + 4 + (r % 2) * 5 + rnd.of(-2, 2), r * 45 + 4, rnd.of(32, 37), rnd.of(35, 39), 13); x.fill();
    }
  });
  out.add(rug(3.4, 17, new THREE.MeshStandardMaterial({ map: cobbles, transparent: true, roughness: 0.95 }), 0, -0.4));

  const stone = new Pile(), other = new Pile();
  const merlons = (x0, x1, y, z, s = 0.75) => { for (let x = x0; x <= x1 + 0.01; x += s * 2) stone.add(box(s, s, 0.55), '#ffffff', [x, y + s / 2, z]); };
  const tower = (x, z, r, h, roof) => {
    stone.add(rod(r, r * 1.08, h, 22), '#ffffff', [x, h / 2, z], [0, 0, 0], 1, { fade: 0.18 });
    stone.add(rod(r * 1.24, r, 0.7, 22), '#f0ebe2', [x, h + 0.2, z]);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; stone.add(box(r * 0.42, 0.55, 0.3), '#ffffff', [x + sin(a) * r * 1.12, h + 0.8, z + cos(a) * r * 1.12], [0, a, 0]); }
    other.add(cone(r * 1.12, r * 2.1, 26), roof, [x, h + 0.5 + r * 1.05, z], [0, 0, 0], 1, { fade: 0.25 });
    const f = at(flag(roof === '#c9362c' ? '#ffc42e' : '#e4483b', 1.5), x, h + 0.35 + r * 2.1, z);
    out.add(f); ticks.push(f.tick);
    for (const [a, y] of [[0, 0.72], [0.5, 0.42], [-0.6, 0.55]]) window_(x + sin(a) * r * 1.02, h * y, z + cos(a) * r * 1.02, a, r * 0.42);
  };
  const arch = (w, h) => { const p = [[-w / 2, 0], [w / 2, 0]]; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI; p.push([cos(a) * w / 2, h - w / 2 + sin(a) * w / 2]); } return p; };
  const window_ = (x, y, z, a, s) => { other.add(flat(arch(1.25, 2.1), 0.1), '#7f786d', [x, y - 0.15 * s, z], [0, a, 0], s); other.add(flat(arch(0.9, 1.75), 0.14), '#2c2f4a', [x, y, z], [0, a, 0], s); };

  stone.add(box(46, 4.6, 1.4), '#ffffff', [0, 2.3, -10], [0, 0, 0], 1, { fade: 0.18 });
  stone.add(box(46, 0.28, 1.75), '#efe9df', [0, 4.6, -10]);
  merlons(-22.5, 22.5, 4.7, -9.4);
  tower(-3.5, -9.4, 1.25, 7, '#c9362c'); tower(3.5, -9.4, 1.25, 7, '#c9362c');
  tower(-13, -10, 1.7, 7.6, '#3a63b8'); tower(13, -10, 1.7, 7.6, '#3a63b8');
  tower(-22, -10, 1.7, 7.2, '#c9362c'); tower(22, -10, 1.7, 7.2, '#c9362c');
  // The big keep behind the wall.
  stone.add(box(11, 11, 6), '#f3eee6', [0, 5.5, -19]);
  merlons(-5.2, 5.2, 11, -16.2, 0.9);
  tower(-6.4, -18, 1.5, 12.5, '#3a63b8'); tower(6.4, -18, 1.5, 12.5, '#3a63b8'); tower(0, -20, 2.2, 15.5, '#c9362c');
  for (const x of [-3, 0, 3]) window_(x, 7.4, -15.98, 0, 0.9);

  // The gate: an arch, a dark tunnel and an iron grille.
  stone.add(box(5, 5.6, 1), '#f6f1e9', [0, 2.8, -9.2]);
  merlons(-2.0, 2.2, 5.6, -8.9, 0.68);
  other.add(flat(arch(3.1, 3.9), 0.1), '#8e867a', [0, 0, -8.7]);
  other.add(flat(arch(2.5, 3.55), 0.14), '#231d1c', [0, 0, -8.69]);
  for (let i = -3; i <= 3; i++) other.add(rod(0.05, 0.05, 3.3 - i * i * 0.09, 8), '#5a5f68', [i * 0.35, 1.95 - i * i * 0.045 + 0.25, -8.58]);
  for (const y of [1.0, 1.7, 2.4]) other.add(box(2.4, 0.09, 0.07), '#5a5f68', [0, y, -8.56]);
  other.add(flat([[0, 0.34], [-0.3, 0.3], [-0.3, -0.05], [0, -0.38], [0.3, -0.05], [0.3, 0.3]], 0.12), '#ffc42e', [0, 4.65, -8.65], [0, 0, 0], 1.35);
  other.add(flat([[0, 0.34], [-0.3, 0.3], [-0.3, -0.05], [0, -0.38], [0.3, -0.05], [0.3, 0.3]], 0.14), '#c9362c', [0, 4.65, -8.63], [0, 0, 0], 1.05);
  // Long banners and torches on both sides.
  for (const s of [-1, 1]) {
    other.add(flat([[-0.55, 0], [0.55, 0], [0.55, -2.4], [0, -1.95], [-0.55, -2.4]], 0.05), '#c9362c', [s * 6.7, 3.9, -9.2]);
    other.add(flat(Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + i * PI / 5, r = i % 2 ? 0.15 : 0.36; return [cos(a) * r, sin(a) * r]; }), 0.05), '#ffc42e', [s * 6.7, 3, -9.16]);
    other.add(rod(0.05, 0.05, 1.3, 8), '#8a5a2c', [s * 6.7, 3.95, -9.14], [0, 0, PI / 2]);
    other.add(rod(0.09, 0.05, 0.45, 10), '#5b3820', [s * 1.98, 2.3, -8.45], [0.3, 0, 0]);
    const f = at(flame(1.3), s * 1.98, 2.5, -8.4); out.add(f); ticks.push(f.tick);
  }
  out.add(stone.mesh({ map: stonework('#c9c3b8', '#aaa398', '#8d877d', rnd), tile: 3.4 }), other.mesh());

  // Trees, bushes, hills and flowers.
  const green = new Pile();
  for (const [x, z, s] of [[-15.5, -29, 9], [18, -32, 11], [-38, -26, 12], [40, -24, 11], [0, -44, 16]]) green.add(lumpy(ball(1, 20), 0.05, x), '#7cc355', [x, -s * 0.25, z], [0, 0, 0], [s * 1.7, s * 0.75, s]);
  for (const [x, z, s] of [[-9.8, -7, 1], [10.1, -7.3, 1.1], [-14.5, -6.2, 1.25], [16, -6.6, 1.15], [-19, -4, 1.2], [21, -3, 1.3]]) {
    green.add(rod(0.16, 0.26, 1.7, 9), '#7a4d28', [x, 0.8 * s, z], [0, 0, 0], s);
    for (const [dx, y, dz, r] of [[0, 2.5, 0, 1.05], [0.6, 2.05, 0.25, 0.75], [-0.62, 2.1, 0.1, 0.78], [0.1, 3.15, -0.1, 0.72]]) green.add(lumpy(ball(1, 14), 0.06, dx * 9), '#3f9142', [x + dx * s, y * s, z + dz * s], [0, 0, 0], r * s, { fade: 0.35 });
  }
  for (let i = 0; i < 16; i++) { const x = (i < 8 ? -1 : 1) * rnd.of(5.2, 21), s = rnd.of(0.4, 0.75); green.add(lumpy(ball(1, 12), 0.08, i), rnd.pick(['#4aa045', '#3f9142', '#57ad4c']), [x, s * 0.4, rnd.of(-8.6, -7.9)], [0, 0, 0], [s * 1.25, s, s], { fade: 0.35 }); }
  out.add(green.mesh());
  const petals = [];
  for (let i = 0; i < 90; i++) { const x = rnd.of(2.2, 20) * (i % 2 ? 1 : -1), z = rnd.of(-7.8, -1.5); petals.push({ at: [x, 0.05, z], size: rnd.of(0.035, 0.06), color: rnd.pick(['#ffffff', '#ffd23a', '#ff6f9c', '#b98cff']) }); }
  out.add(many(ball(1, 8), new THREE.MeshStandardMaterial({ roughness: 0.8 }), petals));
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#cdeafa', 30, 120], light: { color: '#fff1d6', power: 2.5, from: [3.5, 6, 4.5], all: 0.8, rim: '#bcd7ff' }, turn: 0.95, far: 14 };
}

// ---------- space ----------

function space() {
  const rnd = dice(23), out = new THREE.Group();
  out.add(sky('#04050d', '#0a0c22', '#191343', '#432063'));
  const stars = [], tints = [], c = new THREE.Color();
  for (let i = 0; i < 1300; i++) { const a = rnd() * PI * 2, y = rnd() ** 0.8, r = Math.sqrt(1 - y * y); stars.push(cos(a) * r * 90, y * 90, sin(a) * r * 90); c.set(rnd.pick(['#ffffff', '#cfe0ff', '#fff0cc', '#ffd6e6'])).multiplyScalar(rnd.of(0.35, 1)); tints.push(c.r, c.g, c.b); }
  for (const [from, to, size] of [[0, 1080, 1.6], [1080, 1300, 3]]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(stars.slice(from * 3, to * 3), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(tints.slice(from * 3, to * 3), 3));
    out.add(new THREE.Points(geo, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, toneMapped: false })));
  }

  // The moon: flat where the acting happens, with craters and hills all around.
  const holes = [[-9.5, -9, 3], [3.5, -14, 2.8], [-3, -17, 3], [15, -4, 3.4], [-17, -3, 3.8], [1.8, -9.4, 1.6], [-22, -18, 5], [22, -20, 6], [-8, 7, 2.4], [9, 8, 2.6], [5, -26, 5], [-12, -30, 6]];
  const land = new THREE.PlaneGeometry(130, 130, 150, 150);
  land.rotateX(-PI / 2);
  const p = land.attributes.position, col = [], pale = new THREE.Color('#a5a1b3'), dark = new THREE.Color('#5f5b73');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let y = 0, tone = 0.72 + 0.14 * sin(x * 1.7 + sin(z * 2.3)) * sin(z * 1.9 + 1.3);
    for (const [hx, hz, r] of holes) {
      const d = Math.hypot(x - hx, z - hz) / r;
      if (d < 1.7) { y += d < 1 ? -r * 0.22 * (1 - d * d) : 0; const rim = Math.exp(-(((d - 1) / 0.24) ** 2)); y += r * 0.13 * rim; tone += rim * 0.25 - (d < 0.85 ? 0.3 : 0); }
    }
    const out_ = max(0, Math.hypot(x * 0.8, z + 1) - 14) / 30;
    y += min(1.5, out_) * (1.1 + 0.9 * sin(x * 0.21) + 0.8 * sin(z * 0.27 + x * 0.1));
    p.setY(i, y);
    c.copy(dark).lerp(pale, max(0, min(1, tone)));
    col.push(c.r, c.g, c.b);
  }
  land.computeVertexNormals();
  land.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const moon = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
  moon.receiveShadow = true;
  const things = new Pile();
  for (let i = 0; i < 46; i++) { const x = rnd.of(-22, 22), z = rnd.of(-20, 3); if (abs(x) < 6.4 && z > -6) continue; const s = rnd.of(0.12, 0.6); things.add(lumpy(ball(1, 9), 0.13, i), '#918da2', [x, s * 0.25, z], [rnd() * 3, rnd() * 3, 0], [s * 1.2, s, s], { fade: 0.3 }); }
  // A rocket ship, parked.
  const rx = 7.4, rz = -11;
  things.add(spun([[0, 6.6], [0.22, 6.2], [0.62, 5.2], [0.92, 4], [1, 2.8], [0.9, 1.6], [0.66, 0.85], [0, 0.85]], 28), (x, y) => (y > 5.05 ? '#e4392f' : y > 4.7 && y < 4.95 ? '#e4392f' : '#f1f3f7'), [rx, 0.25, rz]);
  for (let i = 0; i < 3; i++) things.add(flat([[0.62, 2.3], [1.75, 1.0], [1.85, -0.15], [1.5, 0.35], [0.75, 0.9]], 0.14, false), '#e4392f', [rx, 0.25, rz], [0, i * PI * 2 / 3 - PI / 2 + 0.6, 0]);
  things.add(rod(0.42, 0.6, 0.5, 20, true), '#585d6b', [rx, 0.95, rz]);
  things.add(ring(0.42, 0.09), '#8b94a3', [rx - 0.24, 3.9, rz + 0.88], [-0.08, -0.26, 0]);
  // Flying saucer.
  const saucer = new Pile().add(spun([[0, 0.34], [0.8, 0.28], [1.75, 0.02], [1.75, -0.04], [0.9, -0.3], [0, -0.36]], 32), '#aeb8c8').add(ball(0.72, 20), '#8fe8ff', [0, 0.25, 0], [0, 0, 0], [1, 0.8, 1]).mesh({ rough: 0.35, metalness: 0.3, fog: false });
  const ufo = group(saucer);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; const l = new THREE.Mesh(ball(0.11, 8), shining(i % 2 ? '#ffe14a' : '#ff5fa2')); l.position.set(cos(a) * 1.4, -0.06, sin(a) * 1.4); ufo.add(l); }
  const port = at(new THREE.Mesh(ball(0.36, 16), shining('#7fe3ff', 0.9)), rx - 0.24, 4.15, rz + 0.72); port.scale.z = 0.45;
  out.add(moon, things.mesh(), ufo, port);

  // A planet with rings, and the Earth.
  const stripes = texture(64, 256, (x, w, h) => { let y = 0; while (y < h) { const s = rnd.of(8, 26); x.fillStyle = rnd.pick(['#f0b867', '#e39a4b', '#f6d08e', '#d98241', '#f3c07a']); x.fillRect(0, y, w, s + 1); y += s; } });
  const giant = new THREE.Mesh(new THREE.SphereGeometry(8, 40, 26), new THREE.MeshStandardMaterial({ map: stripes, roughness: 1, fog: false }));
  const hoop = new THREE.RingGeometry(10, 16, 80, 1), q = hoop.attributes.position, uv = hoop.attributes.uv;
  for (let i = 0; i < q.count; i++) uv.setXY(i, (Math.hypot(q.getX(i), q.getY(i)) - 10) / 6, 0.5);
  const bands = texture(256, 4, (x, w) => { for (let i = 0; i < w; i++) { x.fillStyle = `rgba(${240 - i * 0.2},${205 - i * 0.15},${165 + i * 0.12},${i < 6 || i > 250 ? 0 : 0.35 + 0.5 * abs(sin(i * 0.11) * sin(i * 0.037))})`; x.fillRect(i, 0, 1, 4); } });
  const rings = new THREE.Mesh(hoop, new THREE.MeshBasicMaterial({ map: bands, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  rings.rotation.x = PI / 2;
  const saturn = at(group(giant, rings), -21, 15, -62);
  saturn.rotation.set(0.42, 0, 0.36);
  const world = texture(512, 256, (x, w, h) => {
    x.fillStyle = '#2f79d8'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#4fae52';
    for (const [bx, by] of [[90, 90], [130, 160], [250, 80], [280, 140], [380, 90], [430, 170], [30, 150]]) for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(bx + rnd.of(-34, 34), by + rnd.of(-30, 30), rnd.of(9, 25), rnd.of(8, 20), 0, 0, 7); x.fill(); }
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, 16); x.fillRect(0, h - 16, w, 16);
    x.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 40; i++) { x.beginPath(); x.ellipse(rnd() * w, rnd() * h, rnd.of(14, 46), rnd.of(2, 7), 0.15, 0, 7); x.fill(); }
  });
  const earth = at(new THREE.Mesh(new THREE.SphereGeometry(5, 36, 24), new THREE.MeshStandardMaterial({ map: world, roughness: 0.8, fog: false })), 15, 18, -64);
  const halo = at(glow('#58a6ff', 17, 0.4), 15, 18, -65);
  // A shooting star now and then.
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.16), new THREE.MeshBasicMaterial({ map: texture(128, 4, (x) => { const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, 128, 4); }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  out.add(saturn, earth, halo, streak);
  const tick = (t) => {
    giant.rotation.y = t * 0.05; earth.rotation.y = t * 0.06;
    ufo.position.set(-1.2 + sin(t * 0.35) * 2.2, 5.3 + sin(t * 1.1) * 0.3, -14 + cos(t * 0.35) * 1.2); ufo.rotation.set(sin(t * 0.8) * 0.1, t * 1.2, 0);
    const u = (t % 7) / 0.9; streak.visible = u < 1; streak.position.set(-20 + u * 36, 27 - u * 13, -72); streak.rotation.z = -0.36;
  };
  return { object: out, tick, fog: null, light: { color: '#ffffff', power: 2.9, from: [-4, 6, 4.5], all: 0.5, rim: '#8f7bff' }, turn: 0.95, far: 14 };
}

// ---------- jungle ----------

function jungle() {
  const rnd = dice(37), out = new THREE.Group(), ticks = [];
  out.add(sky('#8fd07a', '#c4e88a', '#eef6b8', '#b7dd8c'));
  out.add(ground(texture(512, 512, (x, w, h) => { x.fillStyle = '#5a7a33'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#4d6c2b', '#6b8f3c', '#75592f', '#81a347', '#496528'], 800, 4, 13, rnd, 1.3); }), 6));
  const dirt = texture(512, 512, (x, w, h) => { for (let i = 0; i < 260; i++) { const a = rnd() * PI * 2, d = Math.sqrt(rnd()) * 205; x.fillStyle = rnd.pick(['rgba(150,113,66,.55)', 'rgba(134,99,56,.55)', 'rgba(166,128,78,.5)']); x.beginPath(); x.ellipse(w / 2 + cos(a) * d, h / 2 + sin(a) * d, rnd.of(18, 48), rnd.of(12, 30), a, 0, 7); x.fill(); } });
  out.add(rug(13, 9, new THREE.MeshStandardMaterial({ map: dirt, transparent: true, roughness: 1 }), 0, -0.6));

  // Giant trees with roots, and a roof of leaves.
  const wood = new Pile(), leaves = new Pile(), far = new Pile();
  const trunk = (x, z, r, h = 15) => {
    wood.add(lumpy(new THREE.CylinderGeometry(r * 0.72, r, h, 14, 12), 0.03, x), '#7b5633', [x, h / 2, z], [0, rnd() * 6, 0], 1, { fade: 0.35 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + rnd(); wood.add(cone(r * 0.5, r * 2.6, 8), '#6f4c2c', [x + cos(a) * r * 0.95, r * 0.55, z + sin(a) * r * 0.95], [sin(a) * 0.75, 0, -cos(a) * -0.75], [1, 1, 1], { fade: 0.35 }); }
  };
  for (const [x, z, r] of [[-7.8, -6.8, 0.85], [8.6, -7.6, 0.95], [-12.5, -2.6, 1.1], [13.6, -3, 1.05], [-3.4, -12.5, 0.8], [4.4, -14.5, 0.85], [-15, -11, 1.2], [17, -11, 1.2], [-20, -4, 1.3], [21, -5, 1.2]]) trunk(x, z, r);
  for (let i = 0; i < 30; i++) { const x = rnd.of(-36, 36), z = rnd.of(-34, -19), r = rnd.of(0.5, 1); far.add(rod(r * 0.8, r, 18, 8), '#6f8f4e', [x, 9, z]); }
  for (let i = 0; i < 26; i++) { const s = rnd.of(3, 5.5); far.add(lumpy(ball(1, 12), 0.08, i), rnd.pick(['#7cb056', '#8cc060', '#6ea34d']), [rnd.of(-40, 40), rnd.of(0, 2), rnd.of(-38, -26)], [0, 0, 0], [s * 1.5, s, s]); }
  for (let i = 0; i < 62; i++) { const x = rnd.of(-24, 24), z = rnd.of(-19, -2 + min(0, (abs(x) - 10) * -0.1)), s = rnd.of(1.6, 3); leaves.add(lumpy(ball(1, 12), 0.09, i), rnd.pick(['#3f8a34', '#4c9a3a', '#347a30', '#5cab42']), [x, rnd.of(9.4, 12.4), z], [0, 0, 0], [s * 1.3, s * 0.7, s], { fade: 0.4 }); }
  // Bushes along the edges.
  for (let i = 0; i < 34; i++) { const x = rnd.of(6.5, 24) * (i % 2 ? 1 : -1), z = rnd.of(-12, -2.2), s = rnd.of(0.7, 1.5); leaves.add(lumpy(ball(1, 12), 0.1, i * 3), rnd.pick(['#4c9a3a', '#3f8a34', '#62b148']), [x, s * 0.35, z], [0, 0, 0], [s * 1.2, s * 0.9, s], { fade: 0.4 }); }
  for (let i = 0; i < 14; i++) { const x = rnd.of(-7, 7), s = rnd.of(0.7, 1.3); if (abs(x - 0.4) < 2.6) continue; leaves.add(lumpy(ball(1, 12), 0.1, i * 5), rnd.pick(['#4c9a3a', '#3f8a34', '#62b148']), [x, s * 0.35, rnd.of(-9.5, -7.6)], [0, 0, 0], [s * 1.2, s * 0.9, s], { fade: 0.4 }); }
  // Vines between the trees.
  for (const [a, b, sag] of [[[-7.6, 8.6, -6.2], [-3.3, 9, -12], 2.6], [[-3.4, 8.2, -11.8], [4.4, 8.6, -13.8], 2.8], [[4.6, 9, -14], [8.4, 8, -7], 2.4], [[-12, 8.4, -2.2], [-7.8, 9, -6.4], 2.5], [[8.7, 9, -7], [13.4, 8.2, -2.6], 2.6]]) {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2];
    wood.add(tube([a, [(a[0] + m[0]) / 2, (a[1] + m[1]) / 2 - sag * 0.22, (a[2] + m[2]) / 2], m, [(b[0] + m[0]) / 2, (b[1] + m[1]) / 2 - sag * 0.22, (b[2] + m[2]) / 2], b], 0.075, 24), '#5d7a2e');
  }
  out.add(wood.mesh(), leaves.mesh(), far.mesh({ cast: false }));
  const strands = new Pile();
  for (let i = 0; i < 20; i++) {
    const x = rnd.of(-14, 14), z = rnd.of(-12, -6), low = rnd.of(3.6, 6.4);
    strands.add(rod(0.035, 0.035, 10 - low, 6), '#5d8a30', [x, (10 + low) / 2, z]);
    for (let y = low; y < 9; y += 0.5) strands.add(ball(1, 7), '#6fb03e', [x + (rnd() - 0.5) * 0.3, y, z + 0.05], [0.4, rnd() * 6, 0.4], [0.17, 0.05, 0.11]);
  }
  out.add(strands.mesh({ sway: { hang: 10, amount: 0.035, speed: 1.1 } }));

  // Ferns: one leaf shape, many times.
  const leaf = new THREE.PlaneGeometry(0.34, 1.5, 4, 10), lp = leaf.attributes.position, lc = [];
  const deep = new THREE.Color('#ffffff'), rib = new THREE.Color('#b7d9a0'), cc = new THREE.Color();
  for (let i = 0; i < lp.count; i++) { const u = lp.getX(i) / 0.17, v = lp.getY(i) / 1.5 + 0.5; const w = sin(min(1, v * 1.02) * PI) ** 0.6; lp.setXYZ(i, u * 0.17 * w, 0.95 * sin(v * 1.9), v * 1.05 - abs(u) * 0.0 + 0.05); lp.setY(i, lp.getY(i) - abs(u) * w * 0.09); cc.copy(rib).lerp(deep, min(1, abs(u) * 2)); lc.push(cc.r, cc.g, cc.b); }
  leaf.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  leaf.computeVertexNormals();
  const ferns = [];
  const fern = (x, z, s) => { const n = 8, col = rnd.pick(['#3f9a36', '#57b043', '#2f8534', '#74c04c']), t0 = rnd() * 6; for (let i = 0; i < n; i++) ferns.push({ at: [x, 0, z], turn: [0, t0 + i / n * PI * 2, 0], size: [s * 1.2, s * rnd.of(0.8, 1.25), s], color: col }); };
  for (let i = 0; i < 44; i++) { const side = i % 2 ? 1 : -1, back = i % 4 === 0; const x = back ? rnd.of(-9, 9) : side * rnd.of(5.8, 15), z = back ? rnd.of(-8.2, -6.4) : rnd.of(-7, -1.2); if (back && abs(x - 0.4) < 2.2) continue; fern(x, z, rnd.of(0.75, 1.5)); }
  out.add(many(leaf, sway(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), { amount: 0.05, speed: 1.6 }), ferns));
  // Flowers.
  const bloom = [];
  for (let i = 0; i < 26; i++) { const x = rnd.of(5.6, 13) * (i % 2 ? 1 : -1), z = rnd.of(-7, 1.5), y = rnd.of(0.35, 0.8), col = rnd.pick(['#ff4f7b', '#ff9a2e', '#ffd23a', '#c86bff', '#ffffff']); for (let j = 0; j < 5; j++) { const a = j / 5 * PI * 2; bloom.push({ at: [x + cos(a) * 0.1, y + sin(a) * 0.1, z], size: [0.085, 0.085, 0.04], color: col }); } bloom.push({ at: [x, y, z + 0.03], size: 0.055, color: '#ffe27a' }); }
  out.add(many(ball(1, 8), new THREE.MeshStandardMaterial({ roughness: 0.7 }), bloom));

  // A waterfall into a pool.
  const rock = new Pile();
  for (const [x, y, z, sx, sy] of [[-1.9, 1.6, -10.4, 1.5, 2.6], [2.7, 1.8, -10.4, 1.6, 2.9], [0.4, 4.9, -11.3, 2.4, 1.2], [-1.6, 4.2, -11, 1.4, 1.6], [2.5, 4.4, -11, 1.4, 1.6], [0.4, 2, -11.6, 2, 3], [-2.6, 0.3, -9, 0.8, 0.6], [3.3, 0.3, -9.1, 0.9, 0.7]]) rock.add(lumpy(ball(1, 16), 0.09, x + y), '#8b8d86', [x, y, z], [0, 0, 0], [sx, sy, 1.1], { fade: 0.35 });
  const water = texture(128, 256, (x, w, h) => { x.fillStyle = '#7fd0ee'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.fillStyle = rnd.pick(['rgba(255,255,255,.75)', 'rgba(206,241,252,.8)', 'rgba(70,160,210,.5)']); const px = rnd() * w, py = rnd() * h, s = rnd.of(30, 90); for (const dy of [0, -h]) { x.beginPath(); x.roundRect(px, py + dy, rnd.of(2, 6), s, 3); x.fill(); } } }, { repeat: true });
  const sheet = new THREE.PlaneGeometry(2.3, 5.2, 6, 12), sp = sheet.attributes.position;
  for (let i = 0; i < sp.count; i++) { const v = sp.getY(i) / 5.2 + 0.5; sp.setZ(i, (1 - v) ** 0.5 * 0.9 - (sp.getX(i) / 1.15) ** 2 * 0.12); }
  sheet.computeVertexNormals();
  const fall = at(new THREE.Mesh(sheet, new THREE.MeshStandardMaterial({ map: water, roughness: 0.25, emissive: '#5fb8dd', emissiveIntensity: 0.25 })), 0.4, 2.5, -10.6);
  const pool = rug(5.4, 2.6, new THREE.MeshStandardMaterial({ color: '#4fb4dc', roughness: 0.08, metalness: 0.1 }), 0.4, -8.9, 0.02);
  pool.geometry.dispose(); pool.geometry = new THREE.CircleGeometry(1, 40).rotateX(-PI / 2).scale(2.7, 1, 1.35);
  const foam = [];
  for (let i = 0; i < 18; i++) foam.push({ at: [0.4 + rnd.of(-1.15, 1.15), rnd.of(0, 0.18), -9.5 + rnd.of(-0.2, 0.25)], size: rnd.of(0.14, 0.3) });
  out.add(rock.mesh(), fall, pool, many(ball(1, 9), new THREE.MeshStandardMaterial({ color: '#eefaff', roughness: 0.9 }), foam));
  ticks.push((t) => { water.offset.y = t * 0.7; });

  // Sunbeams and butterflies.
  const beam = texture(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,250,200,0)'); g.addColorStop(0.5, 'rgba(255,250,200,.55)'); g.addColorStop(1, 'rgba(255,250,200,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; const f = x.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#fff'); f.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = f; x.fillRect(0, 0, w, h); });
  for (const [x, z, w, o] of [[-4.6, -6.6, 2.4, 0.5], [2.6, -7.6, 1.7, 0.38], [6.4, -5.8, 2.7, 0.45], [-1.4, -8.2, 1.4, 0.35]]) { const b = at(new THREE.Mesh(new THREE.PlaneGeometry(w, 12), new THREE.MeshBasicMaterial({ map: beam, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })), x, 5.4, z); b.rotation.z = -0.32; b.material.userData.keepMap = x !== -4.6; b.raycast = () => {}; out.add(b); }
  for (let i = 0; i < 4; i++) {
    const wing = flat([[0, 0], [0.16, 0.16], [0.24, 0.08], [0.16, -0.02], [0.18, -0.13], [0.06, -0.12]], 0.008), mat = new THREE.MeshStandardMaterial({ color: ['#ff8a2a', '#4aa8ff', '#ffdc3a', '#ff6fb0'][i], emissive: ['#ff8a2a', '#4aa8ff', '#ffdc3a', '#ff6fb0'][i], emissiveIntensity: 0.45, roughness: 0.6, side: THREE.DoubleSide });
    const l = new THREE.Mesh(wing, mat), r = new THREE.Mesh(wing, mat), b = group(l, r, new THREE.Mesh(rod(0.012, 0.012, 0.2, 6), new THREE.MeshStandardMaterial({ color: '#2b2320' })));
    out.add(b);
    ticks.push((t) => { const u = t * 0.4 + i * 1.9, f = sin(t * 13 + i) * 1.05; l.rotation.y = f; r.rotation.y = PI - f; b.position.set(sin(u) * 4.6 + (i % 2 ? 2.4 : -2.4), 2.3 + sin(u * 2.3) * 0.6 + i * 0.2, -4.4 + cos(u * 1.3) * 1.3); b.rotation.set(0.5, cos(u) * 0.8, 0); });
  }
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#c3e39a', 13, 52], light: { color: '#fff3c4', power: 2.5, from: [2.5, 7, 4], all: 0.72, rim: '#d2ff9a' }, turn: 0.9, far: 13 };
}

// ---------- city ----------

const SHOPS = [['PIZZA', '#d8342b', '#fff3d6', '🍕'], ['TOYS', '#2a6fd8', '#ffe14a', '🧸'], ['ICE CREAM', '#ff7fb0', '#ffffff', '🍦'], ['COMICS', '#6a3fd0', '#ffd23a', '💥'], ['PETS', '#2fa84f', '#ffffff', '🐶'], ['CAKES', '#19a7a0', '#fff3d6', '🎂'], ['BOOKS', '#b0562a', '#fff3d6', '📚']];

function city() {
  const rnd = dice(41), out = new THREE.Group(), ticks = [];
  out.add(sky('#2f86dc', '#79bdf0', '#d6ecf8'), clouds([[-30, 26, -60, 4.6], [4, 30, -66, 5], [32, 24, -58, 4.4], [-60, 20, -20, 4], [60, 22, -18, 4]]));
  out.add(ground(null, 6, { color: '#8b9298' }));

  // The street: road, yellow lines, a crossing and pavements.
  const tarmac = texture(512, 512, (x, w, h) => { x.fillStyle = '#5d636b'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#565c64', '#666c75', '#50565d'], 1500, 1, 3.4, rnd); }, { repeat: [16, 1.6] });
  out.add(rug(96, 9.4, new THREE.MeshStandardMaterial({ map: tarmac, roughness: 0.95 }), 0, 1.1, 0.002));
  const slabs = texture(256, 256, (x, w, h) => { x.fillStyle = '#c9c7c0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#aeaca5'; x.lineWidth = 5; x.strokeRect(0, 0, 128, 128); x.strokeRect(128, 0, 128, 128); x.strokeRect(0, 128, 128, 128); x.strokeRect(128, 128, 128, 128); speckle(x, w, h, ['#c1bfb8', '#d2d0c9'], 120, 2, 5, rnd); }, { repeat: [40, 1.35] });
  out.add(rug(96, 3.3, new THREE.MeshStandardMaterial({ map: slabs, roughness: 0.9 }), 0, -5.25, 0.004));
  const paint = new Pile();
  for (let x = -46; x < 46; x += 2.6) if (abs(x - 5.6) > 1.9) paint.add(box(1.4, 0.004, 0.16), '#ffcf3a', [x, 0.012, 1.1]);
  for (let i = 0; i < 7; i++) paint.add(box(2.4, 0.004, 0.62), '#f3f4f2', [5.6, 0.012, -2.7 + i * 1.18]);
  paint.add(box(96, 0.05, 0.22), '#a9a7a1', [0, 0.02, -3.6]);
  out.add(paint.mesh({ cast: false }));

  // Tall buildings. The windows are one picture used over and over.
  const windows = (glass, lit) => texture(256, 256, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { x.fillStyle = '#d9d9d9'; x.fillRect(i * 64 + 11, r * 64 + 9, 42, 46); x.fillStyle = rnd() < 0.22 ? lit : rnd.pick(glass); x.fillRect(i * 64 + 15, r * 64 + 12, 34, 38); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(i * 64 + 15, r * 64 + 34); x.lineTo(i * 64 + 37, r * 64 + 12); x.lineTo(i * 64 + 46, r * 64 + 12); x.lineTo(i * 64 + 15, r * 64 + 43); x.fill(); }
  }, { repeat: true });
  const near = new Pile(), back = new Pile(), bits = new Pile();
  let i = 0;
  for (let x = -44; x < 46; x += 5.5, i++) {
    const high = [9, 13.5, 7.6, 11.4, 16, 8.4, 12.2, 10][(i * 5 + 3) % 8], wall = ['#e0785a', '#f0d9a8', '#9fc4dd', '#e9e4da', '#c98f6b', '#a9cfae', '#d9a7b5'][(i * 3) % 7];
    near.add(box(5.4, high - 3.2, 5), (px, py) => wall, [x, 3.2 + (high - 3.2) / 2, -9.5]);
    bits.add(box(5.6, 0.3, 5.3), '#f2efe8', [x, high, -9.5]).add(box(5.5, 0.22, 0.4), '#f2efe8', [x, 3.25, -7.05]);
    if (i % 3 === 0) { bits.add(rod(0.75, 0.75, 1.3, 14), '#9a6b43', [x + 0.8, high + 1.5, -9.5]).add(cone(0.95, 0.7, 14), '#7d5334', [x + 0.8, high + 2.5, -9.5]); for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) bits.add(rod(0.05, 0.05, 0.9, 6), '#6b6f76', [x + 0.8 + a, high + 0.5, -9.5 + b]); }
    if (i % 3 === 1) bits.add(rod(0.03, 0.05, 2.2, 6), '#6b6f76', [x - 1, high + 1.2, -9]).add(ball(0.12, 8), '#ff4a3d', [x - 1, high + 2.35, -9]);
  }
  for (let k = 0; k < 42; k++) { const x = rnd.of(-66, 66), z = rnd.of(-52, -20), h = rnd.of(13, 24) + (abs(x) < 24 ? 5 : 0); back.add(box(rnd.of(5, 8), h, 5), rnd.pick(['#b8cbdc', '#c9d4de', '#a9bfd3', '#d6d6dd']), [x, h / 2, z]); }
  out.add(near.mesh({ map: windows(['#5d8fbb', '#6fa3cc', '#4f7fab'], '#ffe08a'), tile: 5.4 }), back.mesh({ map: windows(['#8fb2cf', '#a3c1da'], '#eef4f8'), tile: 7, cast: false }));

  // Shops along the bottom.
  for (let s = -4; s <= 4; s++) {
    const [name, color, ink, icon] = SHOPS[(s + 11) % SHOPS.length], x = s * 5.5;
    const front = texture(512, 304, (c, w, h) => {
      c.fillStyle = color; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 250, w, 54);
      const glass = c.createLinearGradient(0, 100, 0, 260); glass.addColorStop(0, '#bfe6f7'); glass.addColorStop(1, '#eaf8fd');
      c.fillStyle = '#fff'; c.fillRect(24, 104, 288, 156); c.fillRect(348, 104, 132, 200);
      c.fillStyle = glass; c.fillRect(34, 114, 268, 136); c.fillRect(358, 114, 112, 180);
      c.font = '88px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, 168, 190);
      c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(60, 114); c.lineTo(110, 114); c.lineTo(40, 250); c.lineTo(34, 250); c.lineTo(34, 170); c.fill();
      c.fillStyle = '#ffc53a'; c.beginPath(); c.arc(374, 212, 8, 0, 7); c.fill();
      c.fillStyle = ink; c.font = `700 ${name.length > 7 ? 60 : 70}px Fredoka, sans-serif`; c.fillText(name, 256, 46);
    });
    const face = at(new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.2), new THREE.MeshStandardMaterial({ map: front, roughness: 0.7 })), x, 1.6, -6.98);
    face.receiveShadow = true;
    out.add(face);
    for (let j = 0; j < 8; j++) bits.add(box(0.655, 0.05, 1.15), j % 2 ? '#ffffff' : color, [x - 2.3 + j * 0.657, 2.02, -6.5], [0.42, 0, 0]);
  }

  // Street lamps, a traffic light, trees in tubs, a hydrant and parked cars.
  for (const x of [-20, -9.6, 9.8, 20]) bits.add(rod(0.06, 0.1, 4.2, 10), '#3c4a55', [x, 2.1, -4.1]).add(tube([[x, 4.1, -4.1], [x, 4.6, -4.0], [x, 4.7, -3.5]], 0.05), '#3c4a55').add(ball(0.22, 14), '#fff3c4', [x, 4.55, -3.4]);
  for (const [x, z] of [[-6.6, -6.1], [-14.8, -6.1], [15, -6.1], [24, -6.1]]) { bits.add(rod(0.42, 0.34, 0.6, 14), '#b5623a', [x, 0.3, z]).add(rod(0.07, 0.09, 1.1, 8), '#7a4d28', [x, 1, z]); for (const [a, b, r] of [[0, 2, 0.75], [0.35, 1.75, 0.5], [-0.36, 1.8, 0.5]]) bits.add(lumpy(ball(1, 12), 0.08, a * 7), '#46a04a', [x + a, b, z], [0, 0, 0], r, { fade: 0.35 }); }
  bits.add(rod(0.05, 0.07, 3, 8), '#3c4a55', [7.6, 1.5, -4]).add(box(0.42, 1.15, 0.34), '#2b3239', [7.6, 3.3, -4]);
  bits.add(rod(0.15, 0.17, 0.5, 14), '#e4392f', [-4.2, 0.25, -4.25]).add(ball(0.15, 12), '#e4392f', [-4.2, 0.52, -4.25]).add(rod(0.06, 0.06, 0.46, 10), '#f3c23a', [-4.2, 0.34, -4.25], [0, 0, PI / 2]);
  const car = (x, z, color) => {
    bits.add(box(3.2, 0.55, 1.4), color, [x, 0.62, z]).add(box(1.75, 0.55, 1.2), color, [x - 0.1, 1.12, z]).add(box(1.55, 0.4, 1.24), '#bfe2f3', [x - 0.1, 1.12, z]).add(box(0.12, 0.42, 1.26), color, [x - 0.1, 1.12, z]);
    for (const dx of [-0.95, 1]) for (const dz of [-0.62, 0.62]) bits.add(rod(0.33, 0.33, 0.26, 18), '#22252b', [x + dx, 0.33, z + dz], [PI / 2, 0, 0]).add(rod(0.16, 0.16, 0.28, 14), '#d5dbe1', [x + dx, 0.33, z + dz], [PI / 2, 0, 0]);
    bits.add(ball(0.13, 10), '#fff6cf', [x + 1.6, 0.68, z + 0.42]).add(ball(0.13, 10), '#fff6cf', [x + 1.6, 0.68, z - 0.42]).add(box(0.1, 0.12, 1.42), '#d5dbe1', [x + 1.6, 0.42, z]).add(box(0.1, 0.12, 1.42), '#d5dbe1', [x - 1.6, 0.42, z]);
  };
  car(-12.4, -2.7, '#ffc21a'); car(12.9, -2.7, '#e4392f'); car(-19, -2.7, '#3a7be0'); car(19.6, -2.7, '#3bb273');
  out.add(bits.mesh());
  const lamps = ['#ff3b30', '#ffc52e', '#2fd05a'].map((c, k) => { const m = at(new THREE.Mesh(ball(0.12, 12), shining(c)), 7.6, 3.65 - k * 0.35, -3.82); out.add(m); return m; });
  ticks.push((t) => { const n = t % 11 < 5 ? 2 : t % 11 < 6.4 ? 1 : 0; lamps.forEach((m, k) => m.scale.setScalar(k === n ? 1.15 : 0.55)); });
  // A blimp in the sky.
  const blimp = new Pile().add(ball(1, 20), (x) => (abs(x) < 0.5 || abs(x) > 2.1 ? '#e4392f' : '#fff6df'), [0, 0, 0], [0, 0, 0], [3, 1.1, 1.1]).add(box(1.1, 0.4, 0.5), '#8b94a3', [0, -1.2, 0]).add(box(0.8, 1.5, 0.08), '#e4392f', [-2.7, 0, 0]).add(box(0.8, 0.08, 1.5), '#e4392f', [-2.7, 0, 0]).mesh({ fog: false });
  out.add(blimp);
  ticks.push((t) => { blimp.position.set(((t * 0.55 + 22) % 90) - 45, 20 + sin(t * 0.5) * 0.4, -34); });
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#d6ecf8', 28, 95], light: { color: '#fff4dd', power: 2.45, from: [3, 6.5, 5], all: 0.82, rim: '#bcd7ff' }, turn: 0.85, far: 14 };
}

// ---------- underwater ----------

function underwater() {
  const rnd = dice(53), out = new THREE.Group(), ticks = [];
  out.add(sky('#7fe0f5', '#36b2e2', '#1583c4', '#0f6aae'));
  const sand = texture(512, 512, (x, w, h) => { x.fillStyle = '#c9ae72'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#bfa367', '#d4bb82', '#b6995c'], 700, 2, 6, rnd); x.strokeStyle = 'rgba(170,140,80,.28)'; x.lineWidth = 5; for (let i = 0; i < 9; i++) { x.beginPath(); for (let k = 0; k <= 32; k++) x.lineTo(k * 16, i * 56.9 + 20 + sin(k / 32 * PI * 4 + i) * 9); x.stroke(); } });
  out.add(ground(sand, 6));
  // Dancing light on the sand.
  const net = texture(256, 256, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    const spots = Array.from({ length: 22 }, () => [rnd() * w, rnd() * h]), data = x.getImageData(0, 0, w, h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      let a = 1e9, b = 1e9;
      for (const [sx, sy] of spots) { const dx = min(abs(px - sx), w - abs(px - sx)), dy = min(abs(py - sy), h - abs(py - sy)), d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      const v = 235 * max(0, 1 - (b - a) / 11) ** 2;
      data.data.set([v, v, v, 255], (py * w + px) * 4);
    }
    x.putImageData(data, 0, 0);
  }, { repeat: [9, 9] });
  const ripples = [0, 1].map((i) => { const map = i ? net.clone() : net; if (i) { map.repeat.set(7, 7); map.needsUpdate = true; } const m = rug(46, 46, new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, opacity: 0.1, color: '#dff6ff', depthWrite: false, toneMapped: false }), 0, -6, 0.012 + i * 0.004); m.receiveShadow = false; m.raycast = () => {}; out.add(m); return map; });
  ticks.push((t) => { ripples[0].offset.set(t * 0.012, t * 0.02); ripples[1].offset.set(-t * 0.016, t * 0.009); });

  // Rocks, coral, sponges, starfish and a rock arch.
  const reef = new Pile();
  const boulder = (x, y, z, s, sy = 1) => reef.add(lumpy(ball(1, 16), 0.1, x + z), '#6d7f96', [x, y, z], [0, 0, 0], [s, s * sy, s], { fade: 0.4 });
  for (const [x, z, s] of [[-8.5, -6.5, 1.7], [-11, -4, 1.4], [9, -7, 1.9], [12.4, -4.5, 1.6], [-15, -8, 2.6], [16, -9, 2.8], [2.5, -12, 2], [-4, -14, 2.4], [-19, -3, 2], [20, -3, 2.1]]) boulder(x, s * 0.25, z, s, 0.8);
  reef.add(lumpy(new THREE.TorusGeometry(2.7, 0.85, 12, 26, PI), 0.05, 3), '#5f7189', [9.6, -0.2, -11.5], [0, -0.35, 0], 1.25, { fade: 0.35 });
  const coral = (x, z, s, color) => { const grow = (p, a, tilt, len, r, n) => { const q = [p[0] + sin(a) * sin(tilt) * len, p[1] + cos(tilt) * len, p[2] + cos(a) * sin(tilt) * len]; reef.add(tube([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.03, (p[2] + q[2]) / 2], q], r, 5, 7), color); reef.add(ball(r * 1.12, 8), color, q); if (n) for (let k = 0; k < 3; k++) grow(q, a + (k - 1) * 1.9 + rnd() * 0.6, tilt * 0.5 + 0.5, len * 0.72, r * 0.76, n - 1); }; for (let k = 0; k < 4; k++) grow([x, 0, z], k * 1.6 + rnd(), 0.32, 0.55 * s, 0.1 * s, 2); };
  coral(-7, -5.6, 1.5, '#ff6f61'); coral(7.4, -5.8, 1.7, '#ff9a3d'); coral(-10.6, -2.4, 1.3, '#ff5fa2'); coral(11, -2.6, 1.4, '#b56bff'); coral(4.4, -8.4, 1.3, '#ff5fa2'); coral(-3, -9.6, 1.4, '#ffb23d');
  for (const [x, z, s, c] of [[-6, -7, 1.1, '#ffd15c'], [8.4, -4.6, 1, '#ff86b5'], [-12, -5.6, 1.4, '#8ee08a'], [1, -9.4, 1, '#c98bff'], [13.6, -6, 1.3, '#ffd15c']]) for (let k = 0; k < 5; k++) { const h = rnd.of(0.5, 1.25) * s, a = k * 1.3; reef.add(rod(0.17 * s, 0.11 * s, h, 12), c, [x + cos(a) * 0.3 * s, h / 2, z + sin(a) * 0.3 * s], [sin(a) * 0.12, 0, -cos(a) * 0.12]).add(ring(0.155 * s, 0.04 * s, 14), c, [x + cos(a) * 0.3 * s - cos(a) * -0.06 * h, h, z + sin(a) * 0.3 * s + sin(a) * 0.06 * h], [PI / 2, 0, 0]).add(rod(0.13 * s, 0.13 * s, 0.02, 12), '#4b2f52', [x + cos(a) * 0.3 * s + cos(a) * 0.06 * h, h, z + sin(a) * 0.3 * s + sin(a) * 0.06 * h]); }
  for (const [x, z, s, c] of [[-9.4, -3.6, 0.6, '#ff9ec4'], [9.8, -3.2, 0.65, '#8fe3c0'], [5.4, -6.9, 0.5, '#ffc36b']]) reef.add(lumpy(ball(1, 22), 0.05, 7), c, [x, s * 0.5, z], [0, 0, 0], s, { fade: 0.35 });
  for (const [x, z, a, c] of [[-5.4, -3.6, 0.4, '#ff7a3d'], [5.9, -3.2, 1.2, '#ff5f7a'], [2.2, -6.2, 2, '#ffb23d']]) reef.add(flat(Array.from({ length: 10 }, (_, i) => { const b = i * PI / 5, r = i % 2 ? 0.13 : 0.34; return [cos(b) * r, sin(b) * r]; }), 0.08), c, [x, 0.05, z], [-PI / 2, 0, a]);
  out.add(reef.mesh());

  // A sunken ship.
  const ship = new Pile(), plank = '#7a5636';
  const hull = new THREE.CylinderGeometry(1, 1, 1, 24, 10, true, PI / 2, PI), hp = hull.attributes.position;
  for (let i = 0; i < hp.count; i++) { const u = hp.getY(i) * 2, w = Math.sqrt(max(0.02, 1 - abs(u) ** 2.6)); const a = hp.getX(i), b = hp.getZ(i); hp.setXYZ(i, u * 4.4, (b) * 1.7 * (0.75 + 0.25 * w) + abs(u) ** 3 * 0.9, a * 1.5 * w); }
  hull.computeVertexNormals();
  ship.add(hull, (x, y) => (Math.floor(y * 3.4) % 2 ? '#7a5636' : '#69482c'), [0, 1.9, 0]);
  ship.add(box(7.2, 0.12, 2.3), '#8a6542', [0, 1.75, 0]).add(box(1.9, 1.1, 2.1), plank, [-3, 2.4, 0]).add(box(2.2, 0.14, 2.4), '#5f4128', [-3, 3, 0]);
  ship.add(rod(0.11, 0.15, 6, 10), '#6b4a2d', [0.4, 4.4, 0]).add(rod(0.07, 0.07, 3.6, 8), '#6b4a2d', [0.4, 5.9, 0], [PI / 2, 0, 0.15]).add(ring(0.62, 0.08, 20), '#5f4128', [0.4, 4.8, 0], [PI / 2, 0, 0]);
  ship.add(tube([[4.2, 2.7, 0], [5.2, 3.2, 0], [6, 3.5, 0]], 0.1), '#6b4a2d');
  for (const x of [-1.6, 0, 1.6]) ship.add(rod(0.3, 0.3, 0.1, 16), '#2a1d14', [x, 1.15, 1.42], [PI / 2 - 0.3, 0, 0]);
  const wreck = ship.mesh({ side: THREE.DoubleSide });
  wreck.position.set(-8.4, 0.1, -13.6); wreck.rotation.set(0.26, 0.45, 0.13); wreck.scale.setScalar(1.12);
  out.add(wreck);

  // Seaweed.
  const weed = new Pile();
  for (let i = 0; i < 46; i++) {
    const x = rnd.of(5.6, 17) * (i % 2 ? 1 : -1) * (i % 5 ? 1 : 0.55), z = i % 5 ? rnd.of(-9, 1) : rnd.of(-9.5, -7), h = rnd.of(1.6, 4.6), w = rnd.of(0.13, 0.22), geo = new THREE.PlaneGeometry(w, h, 2, 14), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const v = p.getY(k) / h + 0.5; p.setXYZ(k, p.getX(k) * (1.15 - v * v) + sin(v * 9 + i) * 0.12, v * h, cos(v * 7 + i) * 0.08); }
    geo.computeVertexNormals();
    weed.add(geo, rnd.pick(['#2f9d57', '#43b54a', '#1f8a5b', '#7fbf3a']), [x, 0, z], [0, rnd.of(-0.7, 0.7), 0], 1, { fade: 0.45 });
  }
  out.add(weed.mesh({ side: THREE.DoubleSide, sway: { amount: 0.09, speed: 1.2 } }));

  // Two schools of fish, a turtle, jellyfish and bubbles.
  const body = new Pile().add(ball(1, 12), '#ffffff', [0, 0, 0], [0, 0, 0], [0.26, 0.15, 0.08]).add(flat([[-0.2, 0], [-0.42, 0.14], [-0.36, 0], [-0.42, -0.14]], 0.02), '#ffffff').add(flat([[-0.08, 0.12], [0.08, 0.13], [-0.06, 0.23]], 0.02), '#ffffff').add(ball(0.03, 6), '#111111', [0.17, 0.04, 0.06]).add(ball(0.03, 6), '#111111', [0.17, 0.04, -0.06]);
  const o = new THREE.Object3D();
  [['#ffb01f', 16, 3.4, -7.4, 7.6, 0.32, 1], ['#4fd0ff', 18, 5.1, -11, 11, -0.22, 1.25], ['#ff6fa8', 9, 2.1, -6.6, 9.5, 0.2, 0.9]].forEach(([color, n, y, z, wide, speed, size], s) => {
    const fish = many(body.geometry(), new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.4 }), Array.from({ length: n }, () => ({ at: [0, 0, 0] })));
    fish.raycast = () => {};
    const spots = Array.from({ length: n }, () => [rnd.of(-0.12, 0.12), rnd.of(-0.7, 0.7), rnd.of(-0.8, 0.8), rnd() * 6]);
    ticks.push((t) => {
      spots.forEach(([lag, dy, dz, ph], k) => {
        const u = t * speed + lag * 2.2 + s * 2, dir = Math.sign(speed);
        o.position.set(sin(u) * wide, y + dy + sin(t * 1.3 + ph) * 0.12, z + cos(u) * 1.6 + dz);
        o.rotation.set(0, (cos(u) * dir > 0 ? 0 : PI) + sin(t * 9 + ph) * 0.16, 0);
        o.scale.setScalar(size); o.updateMatrix(); fish.setMatrixAt(k, o.matrix);
      });
      fish.instanceMatrix.needsUpdate = true;
    });
    out.add(fish);
  });
  const bubbles = Array.from({ length: 42 }, () => ({ x: rnd.of(-11, 11), z: rnd.of(-10, -3.5), s: rnd.of(0.03, 0.12), v: rnd.of(0.5, 1.2), p: rnd() * 12 }));
  const froth = many(ball(1, 10), new THREE.MeshStandardMaterial({ color: '#e8fbff', transparent: true, opacity: 0.55, roughness: 0.05 }), bubbles.map(() => ({ at: [0, 0, 0] })));
  froth.raycast = () => {};
  ticks.push((t) => { bubbles.forEach((b, k) => { const y = (t * b.v + b.p) % 11; o.position.set(b.x + sin(t * 2 + b.p) * 0.14, y, b.z); o.rotation.set(0, 0, 0); o.scale.setScalar(b.s * (0.7 + y * 0.05)); o.updateMatrix(); froth.setMatrixAt(k, o.matrix); }); froth.instanceMatrix.needsUpdate = true; });
  out.add(froth);
  for (const [x, z, c, k] of [[-4.6, -8.5, '#ff9be0', 0], [6.4, -9.6, '#a8b8ff', 2], [11.5, -7.5, '#ffb0c8', 4]]) {
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.55, 22, 12, 0, PI * 2, 0, PI * 0.55), new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.75, roughness: 0.2, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.3 }));
    const arms = new Pile(); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2, r = 0.3; arms.add(tube([[cos(a) * r, 0, sin(a) * r], [cos(a) * r * 1.2, -0.5, sin(a) * r], [cos(a) * r * 0.8, -1, sin(a) * r * 1.2], [cos(a) * r, -1.5, sin(a) * r]], 0.022, 12, 5), c); }
    const jelly = group(bell, arms.mesh({ cast: false }));
    out.add(jelly);
    ticks.push((t) => { const b = sin(t * 1.7 + k); bell.scale.set(1 + b * 0.09, 1 - b * 0.13, 1 + b * 0.09); jelly.position.set(x + sin(t * 0.23 + k) * 0.8, 4.4 + sin(t * 0.5 + k) * 0.8, z); });
  }
  // Light from above.
  const beam = texture(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(200,245,255,0)'); g.addColorStop(0.5, 'rgba(200,245,255,.6)'); g.addColorStop(1, 'rgba(200,245,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; const f = x.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#fff'); f.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = f; x.fillRect(0, 0, w, h); });
  [[-6, -9, 3], [-1, -10.5, 2.2], [4.6, -9.4, 3.4], [10, -11, 2.6]].forEach(([x, z, w], i) => { const b = at(new THREE.Mesh(new THREE.PlaneGeometry(w, 15), new THREE.MeshBasicMaterial({ map: beam, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })), x, 6.6, z); b.rotation.z = -0.22; b.material.userData.keepMap = i > 0; b.raycast = () => {}; out.add(b); ticks.push((t) => { b.material.opacity = 0.32 + sin(t * 0.6 + i * 1.7) * 0.14; }); });
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#1a8bca', 9, 44], light: { color: '#d8f6ff', power: 2.3, from: [1.5, 7, 4], all: 0.78, rim: '#6fe0ff' }, turn: 0.95, far: 13 };
}

// ---------- bedroom ----------

function bedroom() {
  const rnd = dice(61), out = new THREE.Group(), ticks = [];
  const W = 13, D = 11, H = 6, back = -6, left = -W / 2, right = W / 2;
  out.add(sky('#20264f', '#2b3266', '#39407c'));
  const boards = texture(512, 512, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = ['#c98f56', '#d29a62', '#c08550', '#cc945b'][(i * 3) % 4]; x.fillRect(i * 64, 0, 64, h); x.fillStyle = 'rgba(95,55,20,.5)'; x.fillRect(i * 64, 0, 3, h); x.fillRect(i * 64, (i * 197) % h, 64, 3); x.strokeStyle = 'rgba(120,75,35,.16)'; x.lineWidth = 2; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(i * 64 + 10 + k * 14, 0); x.bezierCurveTo(i * 64 + 4 + k * 14, h / 3, i * 64 + 18 + k * 14, h / 1.6, i * 64 + 10 + k * 14, h); x.stroke(); } } }, { repeat: [3, 2.6] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: boards, roughness: 0.6 }));
  floor.position.z = back + D / 2; floor.receiveShadow = true;
  // Walls you can see through from the outside, so the camera is never blocked.
  const paper = texture(512, 512, (x, w, h) => { x.fillStyle = '#5fa8dc'; x.fillRect(0, 0, w, h); x.fillStyle = '#6cb2e3'; for (let i = 0; i < 4; i++) x.fillRect(i * 128, 0, 64, h); x.fillStyle = '#fff3b8'; for (const [px, py, r] of [[70, 90, 17], [230, 210, 12], [390, 70, 14], [330, 370, 18], [130, 330, 12], [470, 470, 13]]) { x.beginPath(); for (let k = 0; k < 10; k++) { const a = -PI / 2 + k * PI / 5, q = k % 2 ? r * 0.45 : r; x.lineTo(px + cos(a) * q, py + sin(a) * q); } x.fill(); } }, { repeat: true });
  const wall = (w, x, z, turn) => { const map = paper.clone(); map.repeat.set(w / 3.4, H / 3.4); map.needsUpdate = true; const m = at(new THREE.Mesh(new THREE.PlaneGeometry(w, H), new THREE.MeshStandardMaterial({ map, roughness: 0.95 })), x, H / 2, z); m.rotation.y = turn; m.receiveShadow = true; return m; };
  out.add(floor, wall(W, 0, back, 0), wall(D, left, back + D / 2, PI / 2), wall(D, right, back + D / 2, -PI / 2));
  const b = new Pile();
  b.add(box(W, 0.32, 0.08), '#ffffff', [0, 0.16, back + 0.04]).add(box(0.08, 0.32, D), '#ffffff', [left + 0.04, 0.16, back + D / 2]).add(box(0.08, 0.32, D), '#ffffff', [right - 0.04, 0.16, back + D / 2]);

  // The rug.
  const mat = texture(512, 512, (x) => { [['#e4483b', 250], ['#ffc93c', 212], ['#ffffff', 172], ['#3f9be0', 134], ['#ffffff', 60]].forEach(([c, r]) => { x.fillStyle = c; x.beginPath(); x.arc(256, 256, r, 0, 7); x.fill(); }); x.fillStyle = '#ffc93c'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -PI / 2 + k * PI / 5, q = k % 2 ? 48 : 112; x.lineTo(256 + cos(a) * q, 256 + sin(a) * q); } x.fill(); });
  out.add(rug(5.2, 4, new THREE.MeshStandardMaterial({ map: mat, transparent: true, roughness: 1 }), 0.3, -0.9));

  // The bed, along the left wall.
  const bx = -4.75, bz = -3.7;
  b.add(box(2.5, 0.4, 4), '#a9713d', [bx, 0.5, bz]).add(box(2.6, 1.9, 0.18), '#a9713d', [bx, 0.95, bz - 2.05]).add(box(2.6, 1.1, 0.18), '#a9713d', [bx, 0.55, bz + 2.05]);
  for (const s of [-1, 1]) b.add(ball(0.16, 12), '#ffc53a', [bx + s * 1.2, 2, bz - 2.05]).add(ball(0.14, 12), '#ffc53a', [bx + s * 1.2, 1.18, bz + 2.05]);
  b.add(lumpy(new THREE.BoxGeometry(2.3, 0.42, 3.8, 10, 3, 14), 0.012, 2), '#fdfdfd', [bx, 0.86, bz]);
  b.add(lumpy(new THREE.BoxGeometry(2.56, 0.42, 2.7, 12, 3, 14), 0.02, 5), (x, y, z) => (Math.floor((z + 20) * 1.5) % 2 ? '#e4483b' : '#ffd23a'), [bx, 0.94, bz + 0.62]);
  b.add(lumpy(ball(1, 20), 0.02, 1), '#ffffff', [bx, 1.22, bz - 1.45], [0.25, 0, 0], [0.82, 0.24, 0.48]);
  // Teddy on the pillow.
  const tx = bx + 0.45, ty = 1.35, tz = bz - 0.9;
  b.add(ball(0.24, 14), '#b57a42', [tx, ty, tz]).add(ball(0.2, 14), '#b57a42', [tx, ty + 0.38, tz + 0.03]).add(ball(0.09, 10), '#eccfa4', [tx, ty + 0.33, tz + 0.2]).add(ball(0.03, 8), '#2b1d16', [tx, ty + 0.36, tz + 0.28]);
  for (const s of [-1, 1]) b.add(ball(0.08, 10), '#b57a42', [tx + s * 0.16, ty + 0.54, tz]).add(ball(0.028, 8), '#1b1b20', [tx + s * 0.075, ty + 0.44, tz + 0.2]).add(ball(0.1, 10), '#b57a42', [tx + s * 0.25, ty + 0.05, tz + 0.1]).add(ball(0.11, 10), '#b57a42', [tx + s * 0.15, ty - 0.17, tz + 0.2]);

  // The window, with the moon outside.
  const view = texture(512, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d1440'); g.addColorStop(1, '#4a4a9c'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,255,255,${rnd.of(0.4, 1)})`; x.beginPath(); x.arc(rnd() * w, rnd() * h * 0.85, rnd.of(1, 3), 0, 7); x.fill(); } x.fillStyle = '#fff6cf'; x.beginPath(); x.arc(350, 150, 62, 0, 7); x.fill(); x.fillStyle = 'rgba(214,196,150,.6)'; for (const [a, c, r] of [[330, 135, 13], [372, 168, 17], [362, 118, 8]]) { x.beginPath(); x.arc(a, c, r, 0, 7); x.fill(); } x.fillStyle = '#1b2350'; x.beginPath(); x.ellipse(120, 520, 220, 90, 0, 0, 7); x.ellipse(420, 530, 230, 80, 0, 0, 7); x.fill(); });
  out.add(at(new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.5), new THREE.MeshBasicMaterial({ map: view, toneMapped: false })), 0.3, 3.5, back + 0.03));
  for (const [x, y, w, h] of [[0.3, 4.82, 3, 0.16], [0.3, 2.2, 3.2, 0.2], [-1.1, 3.5, 0.16, 2.6], [1.7, 3.5, 0.16, 2.6], [0.3, 3.5, 0.09, 2.5], [0.3, 3.5, 2.7, 0.09]]) b.add(box(w, h, 0.18), '#ffffff', [x, y, back + 0.1]);
  b.add(rod(0.05, 0.05, 4.8, 10), '#ffc53a', [0.3, 5.12, back + 0.32], [0, 0, PI / 2]);
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(1, 3.3, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, sin(p.getX(i) * PI * 8) * 0.07); g.computeVertexNormals(); b.add(g, '#e4483b', [0.3 + s * 1.85, 3.45, back + 0.32]); }

  // Shelves of books and toys on the right.
  const sx = 4.6, sz = back + 0.42;
  b.add(box(3.1, 4.2, 0.08), '#8f5f33', [sx, 2.1, back + 0.05]);
  for (const x of [sx - 1.55, sx + 1.55]) b.add(box(0.12, 4.2, 0.8), '#a9713d', [x, 2.1, sz]);
  for (const y of [0.1, 1.15, 2.2, 3.2, 4.2]) b.add(box(3.2, 0.12, 0.8), '#a9713d', [sx, y, sz]);
  const books = (x0, x1, y) => { for (let x = x0; x < x1;) { const w = rnd.of(0.09, 0.17), h = rnd.of(0.55, 0.8); b.add(box(w * 0.93, h, 0.5), rnd.pick(['#e4483b', '#2a7fe0', '#ffc93c', '#2fa84f', '#8b5fe0', '#ff8a2a', '#f5f1e6']), [x + w / 2, y + h / 2 + 0.06, sz + 0.02]); x += w; } };
  books(3.15, 5.0, 2.2); books(4.4, 6.05, 3.2); books(3.15, 4.3, 1.15);
  b.add(ball(0.32, 18), (x) => (Math.floor((x + 9) * 5) % 2 ? '#ff5a4a' : '#ffffff'), [5.5, 2.58, sz]).add(box(0.3, 0.3, 0.3), '#ffc93c', [4.8, 1.36, sz]).add(box(0.3, 0.3, 0.3), '#3f9be0', [5.15, 1.36, sz], [0, 0.4, 0]).add(box(0.28, 0.28, 0.28), '#e4483b', [4.98, 1.65, sz], [0, 0.2, 0]);
  b.add(rod(0.16, 0.2, 0.55, 14), '#f4f5f8', [3.6, 3.54, sz]).add(cone(0.16, 0.32, 14), '#e4483b', [3.6, 3.97, sz]); for (let i = 0; i < 3; i++) b.add(box(0.05, 0.25, 0.2), '#e4483b', [3.6 + sin(i * 2.1) * 0.2, 3.36, sz + cos(i * 2.1) * 0.2], [0, i * 2.1, 0]);
  b.add(box(0.8, 0.42, 0.55), '#2fa84f', [3.7, 0.42, sz]).add(box(0.42, 0.3, 0.5), '#2fa84f', [3.62, 0.75, sz]); for (const dx of [-0.24, 0.26]) b.add(rod(0.14, 0.14, 0.62, 14), '#22252b', [3.7 + dx, 0.3, sz], [PI / 2, 0, 0]);
  b.add(box(1.3, 0.62, 0.62), '#7a4be0', [5.2, 0.48, sz]).add(box(1.4, 0.12, 0.7), '#ffc93c', [5.2, 0.83, sz]);

  // Desk, chair and lamp on the right wall, and a door.
  b.add(box(1.3, 0.12, 2.6), '#d9a05f', [5.75, 1.45, -1.2]); for (const z of [-2.35, -0.05]) for (const x of [5.25, 6.25]) b.add(box(0.12, 1.4, 0.12), '#c58a4b', [x, 0.72, z]);
  b.add(rod(0.2, 0.24, 0.08, 16), '#e4483b', [6, 1.55, -2]).add(rod(0.035, 0.035, 0.8, 8), '#e4483b', [6, 1.95, -2]).add(rod(0.16, 0.36, 0.42, 20, true), '#ffe9a8', [6, 2.45, -2]);
  b.add(box(0.7, 0.04, 0.5), '#ffffff', [5.6, 1.53, -1], [0, 0.3, 0]).add(rod(0.025, 0.025, 0.4, 6), '#ffc93c', [5.5, 1.56, -0.6], [PI / 2, 0, 0.6]).add(rod(0.1, 0.09, 0.28, 12), '#3f9be0', [6.1, 1.65, -0.5]);
  const shade = at(glow('#ffd58a', 3.2, 0.5), 5.8, 2.4, -1.9);
  out.add(shade);
  b.add(box(0.1, 3.9, 2), '#ffffff', [left + 0.06, 1.95, 1.8]).add(box(0.12, 3.6, 1.7), '#ffd98a', [left + 0.08, 1.8, 1.8]).add(ball(0.1, 12), '#c98f1c', [left + 0.22, 1.7, 2.45]);
  // Pictures on the wall.
  const picture = (w, h, x, y, z, turn, draw) => { const m = at(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture(Math.round(w * 170), Math.round(h * 170), draw), roughness: 0.8 })), x, y, z); m.rotation.y = turn; out.add(m); };
  picture(1.5, 1.9, -4.7, 4, back + 0.03, 0, (x, w, h) => { x.fillStyle = '#fff3c4'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff8a2a'; x.fillRect(12, 12, w - 24, h - 24); x.font = `${w * 0.62}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🦖', w / 2, h * 0.47); x.fillStyle = '#fff'; x.font = '700 48px Fredoka, sans-serif'; x.fillText('ROAR!', w / 2, h * 0.84); });
  picture(1.6, 1.25, left + 0.03, 3.9, -1.2, PI / 2, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d2350'; x.fillRect(12, 12, w - 24, h - 24); x.font = `${h * 0.6}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🚀', w / 2, h * 0.52); });
  out.add(b.mesh({ side: THREE.DoubleSide }));

  // Planets hanging from strings, turning slowly.
  const hang = new Pile();
  [['#ffc93c', 0.34, 0, 0], ['#e4483b', 0.17, 0.75, 0.3], ['#3f9be0', 0.2, -0.8, 0.5], ['#8b5fe0', 0.16, 0.3, -0.9], ['#5fd08a', 0.22, -0.45, -0.85]].forEach(([c, r, x, z], i) => { const y = 4.6 - (i % 3) * 0.28; hang.add(ball(r, 16), c, [x, y, z]).add(rod(0.008, 0.008, 6 - y, 4), '#eef2fa', [x, (6 + y) / 2, z]); });
  hang.add(ring(0.5, 0.05), '#ffe6a3', [0, 4.6, 0], [PI / 2 - 0.3, 0, 0]);
  const mobile = at(hang.mesh(), -2.6, 0, -4.2);
  out.add(mobile);
  ticks.push((t) => { mobile.rotation.y = t * 0.25; shade.material.opacity = 0.48; });
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: null, light: { color: '#fff0d8', power: 2.1, from: [2.2, 6.5, 5], all: 0.92, rim: '#ffd9a8' }, turn: 0.75, far: 11, indoors: true };
}

export const SETS = {
  castle: { label: 'Castle', build: castle }, space: { label: 'Space', build: space }, jungle: { label: 'Jungle', build: jungle },
  city: { label: 'City', build: city }, underwater: { label: 'Under the sea', build: underwater }, bedroom: { label: 'Bedroom', build: bedroom },
};

/** Builds a place. Call tick(t) on it for every picture. */
export function buildSet(name) {
  const set = SETS[name].build(), extra = [];
  set.object.traverse((o) => { if (o.onUpdate) extra.push(o.onUpdate); });
  const inner = set.tick;
  set.tick = (t) => { clock.value = t; inner(t); for (const f of extra) f(t); };
  return set;
}

void canvas;
