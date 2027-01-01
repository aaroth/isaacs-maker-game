// The jail, from the outside and from the inside. Made the same way as the places in buildings.js.

import * as THREE from 'three';
import { dice, ball, box, rod, cone, ring, spun, tube, flat, arch, lumpy, Pile, texture, speckle, ground, sky, clouds, many, shining, glow, group, at, rug, flag, stonework, room, picture } from './build.js?v=13';
import { matte, oval, shape, words, stick, slabs, tree, lying } from './buildings.js?v=13';

const { PI, sin, cos, max, min, sqrt, round } = Math;
const IRON = '#5b6577', DARK = '#3c4454';
const smooth = (k, a, long) => { const u = max(0, min(1, (k - a) / long)); return u * u * (3 - 2 * u); };

/** Upright bars from a to e, with flat strips across them at the heights in strips. */
function bars(pile, a, e, low, high, z, strips = [], gap = 0.25, r = 0.032) {
  const n = max(1, round((e - a) / gap));
  for (let i = 0; i <= n; i++) pile.add(rod(r, r, high - low, 10), IRON, [a + (e - a) * i / n, (low + high) / 2, z]);
  for (const y of strips) pile.add(box(e - a + r * 2, 0.075, r * 2.2), IRON, [(a + e) / 2, y, z]);
}

/** A chain that hangs along a line of points. */
function chain(pile, pts) {
  const line = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = round(line.getLength() / 0.085), X = new THREE.Vector3(1, 0, 0), turn = new THREE.Quaternion(), size = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i <= n; i++) {
    const link = new THREE.TorusGeometry(0.042, 0.013, 5, 9).scale(1.35, 1, 1);
    if (i % 2) link.rotateX(PI / 2);
    pile.put(link, '#8e99aa', new THREE.Matrix4().compose(line.getPointAt(i / n), turn.setFromUnitVectors(X, line.getTangentAt(i / n)), size));
  }
}

/** A key as long as 1, hanging down from the origin. */
function key(pile, x, y, z, size, color, tip = 0, turn = 0) {
  const put = (geo, dx, dy, more = 0) => pile.add(geo, color, [x + (dx * cos(tip) - dy * sin(tip)) * size, y + (dx * sin(tip) + dy * cos(tip)) * size, z], [0, turn, tip + more], size);
  put(ring(0.17, 0.05, 18), 0, -0.17); put(rod(0.045, 0.045, 0.62, 8), 0, -0.66); put(box(0.2, 0.08, 0.06), 0.11, -0.9); put(box(0.15, 0.08, 0.06), 0.09, -0.74);
}

/** A poster of somebody the guards are looking for. draw(x, w, h) paints the face. */
const wanted = (px, y, z, turn, name, draw) => picture(0.95, 1.25, px, y, z, turn, (x, w, h) => {
  x.fillStyle = '#f0ddb0'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(170,125,60,.22)'; for (const [a, b, r] of [[0, 0, 60], [w, h, 70], [w, h * 0.2, 34]]) oval(x, a, b, r);
  x.strokeStyle = '#6d4022'; x.lineWidth = 6; x.strokeRect(9, 9, w - 18, h - 18);
  words(x, 'WANTED', w / 2, h * 0.13, w * 0.21, '#5b3216'); x.fillStyle = '#d9bd84'; x.fillRect(w * 0.15, h * 0.23, w * 0.7, h * 0.52);
  x.save(); x.beginPath(); x.rect(w * 0.15, h * 0.23, w * 0.7, h * 0.52); x.clip(); draw(x, w, h); x.restore();
  words(x, name, w / 2, h * 0.86, w * 0.13, '#5b3216');
}, 230);

// ---------- jail, outside ----------

/** A searchlight. aim(x, z) points it at a spot on the ground. */
function searchlight(x, y, z) {
  const lamp = new Pile().add(rod(0.27, 0.19, 0.42, 20), DARK, [0, 0, 0], [PI / 2, 0, 0]).add(rod(0.29, 0.29, 0.07, 20), '#8e99aa', [0, 0, 0.2], [PI / 2, 0, 0]).mesh();
  const glass = at(new THREE.Mesh(new THREE.CircleGeometry(0.25, 20), shining('#fff6cf', 1.05)), 0, 0, 0.245);
  // The beam: bright by the lamp and fading away towards the ground.
  const geo = new THREE.CylinderGeometry(0.85, 0.22, 1, 30, 8, true).translate(0, 0.5, 0).rotateX(PI / 2), p = geo.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const k = 0.11 * (1 - p.getZ(i)) + 0.035; col.push(k, k * 0.93, k * 0.7); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const see = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false };
  const beam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, ...see }));
  const head = at(group(lamp, glass, beam), x, y, z);
  const pool = rug(3.6, 3.6, new THREE.MeshBasicMaterial({ map: texture(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,190,.6)'); g.addColorStop(0.55, 'rgba(255,238,185,.42)'); g.addColorStop(0.7, 'rgba(255,235,180,.1)'); g.addColorStop(1, 'rgba(255,235,180,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), ...see }), 0, 0, 0.02);
  pool.receiveShadow = false;
  return { object: group(head, pool), aim(px, pz) { head.lookAt(px, 0, pz); beam.scale.z = Math.hypot(px - x, y, pz - z); pool.position.set(px, 0.02, pz); } };
}

/** A police car, 3.2 long, that looks towards x. */
function policeCar() {
  const c = new Pile(), blue = '#2456b8', white = '#f5f7fa', glass = '#23344f';
  const side = (pts, deep, color) => c.add(flat(pts, deep), color);
  side([[-1.6, 0.32], [1.6, 0.32], [1.62, 0.62], [1.5, 0.78], [0.8, 0.88], [-1.45, 0.88], [-1.6, 0.76]], 1.36, blue);
  side([[-1.18, 0.86], [0.86, 0.86], [0.4, 1.36], [-0.86, 1.36]], 1.18, white);
  side([[-1.0, 0.92], [-0.24, 0.92], [-0.24, 1.29], [-0.8, 1.29]], 1.2, glass); side([[-0.14, 0.92], [0.66, 0.92], [0.34, 1.29], [-0.14, 1.29]], 1.2, glass);
  c.add(box(0.05, 0.5, 1.02), glass, [0.655, 1.11, 0], [0, 0, 0.744]).add(box(0.05, 0.46, 1.02), glass, [-1.045, 1.11, 0], [0, 0, -0.57]);
  c.add(box(1.32, 0.5, 1.38), white, [-0.2, 0.6, 0]).add(box(0.02, 0.5, 1.39), '#b9c3cf', [-0.2, 0.6, 0]).add(box(3.3, 0.14, 1.3), '#39434d', [0, 0.36, 0]);
  for (const s of [-1, 1]) {
    for (const x of [-1.0, 1.02]) c.add(rod(0.32, 0.32, 0.24, 26), '#1f242b', [x, 0.32, s * 0.6], [PI / 2, 0, 0]).add(rod(0.18, 0.18, 0.26, 20), '#c3ccd8', [x, 0.32, s * 0.6], [PI / 2, 0, 0]).add(rod(0.06, 0.06, 0.28, 12), '#5b6577', [x, 0.32, s * 0.6], [PI / 2, 0, 0]);
    c.add(ball(1, 14), '#fff3c4', [1.57, 0.66, s * 0.46], [0, 0, 0], [0.07, 0.1, 0.14]).add(box(0.05, 0.12, 0.26), '#e4392f', [-1.6, 0.68, s * 0.5]);
    for (const x of [-0.72, 0.02]) c.add(box(0.14, 0.035, 0.02), '#8e99aa', [x, 0.76, s * 0.7]);
  }
  c.add(box(0.03, 0.14, 0.6), '#8e99aa', [1.62, 0.58, 0]).add(box(0.26, 0.05, 0.95), '#39434d', [-0.24, 1.39, 0]);
  const word = (s) => picture(1.0, 0.24, -0.2, 0.58, s * 0.7, s > 0 ? 0 : PI, (x, w, h) => { x.fillStyle = '#f5f7fa'; x.fillRect(0, 0, w, h); x.letterSpacing = '6px'; words(x, 'POLICE', w / 2 + 3, h / 2 + 3, 56, '#1a3f8c'); }, 280);
  const lights = [['#ff3b30', 0.27], ['#3f8bff', -0.27]].map(([color, z]) => { const m = at(new THREE.Mesh(box(0.22, 0.15, 0.4), shining(color)), -0.24, 1.48, z), halo = at(glow(color, 1.7, 0.7), -0.24, 1.52, z * 1.2); return { m, halo, bright: new THREE.Color(color) }; });
  const g = group(c.mesh({ rough: 0.4 }), word(1), word(-1), ...lights.flatMap((l) => [l.m, l.halo]));
  g.tick = (t) => lights.forEach((l, i) => { const on = sin(t * 7 + i * PI) > 0 ? 1 : 0.32; l.m.material.color.copy(l.bright).multiplyScalar(on); l.halo.material.opacity = on > 0.5 ? 0.75 : 0.06; });
  return g;
}

export function jail() {
  const rnd = dice(131), out = new THREE.Group(), ticks = [], F = -10;              // F = the front wall
  out.add(sky('#131a4d', '#343d8a', '#8d5f9c', '#f3a684'), clouds([[-34, 13, -58, 3], [33, 10, -56, 2.6], [4, 19, -66, 3.4], [-60, 14, -14, 3.4], [58, 15, -18, 3.2]], '#c98fb4', '#6f5596'));
  const stars = [];
  while (stars.length < 90) { const a = rnd.of(0, PI * 2), up = rnd.of(0.14, 0.95), r = sqrt(1 - up * up) * 88; stars.push({ at: [cos(a) * r, up * 88, sin(a) * r], size: rnd.of(0.1, 0.24) }); }
  out.add(many(ball(1, 6), shining('#ffffff'), stars));
  const moon = at(new THREE.Mesh(ball(3.3, 28), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, map: texture(256, 128, (x, w, h) => { x.fillStyle = '#fff3cc'; x.fillRect(0, 0, w, h); x.fillStyle = '#ead9a6'; for (let i = 0; i < 26; i++) oval(x, rnd() * w, rnd.of(14, h - 14), rnd.of(3, 11)); }) })), -21.5, 13.4, -60);
  out.add(moon, at(glow('#ffe9b0', 17, 0.45), -21.5, 13.4, -59));

  out.add(ground(texture(512, 512, (x, w, h) => { x.fillStyle = '#527f57'; x.fillRect(0, 0, w, h); speckle(x, w, h, ['#4d7a55', '#5b8a5c', '#46704e'], 700, 3, 9, rnd, 1.7); }), 6));
  out.add(rug(5.2, 16.6, matte(texture(512, 512, slabs('#8f8f9b', ['#85858f', '#9a9aa6', '#7e7e8c'], '#6a6a78', rnd, 6), { repeat: [1.5, 4.8] })), 0, -1.4));

  const stone = new Pile(), pale = new Pile(), other = new Pile(), iron = new Pile(), green = new Pile(), trim = '#c9cddb', lit = '#ffd98a', night = '#262b45';
  // The big building with teeth along the top, and a part that sticks out with the gate in it.
  stone.add(box(10, 5, 5), '#ffffff', [0, 2.5, F - 2.5], [0, 0, 0], 1, { fade: 0.15 }).add(box(3.9, 4.35, 1.6), '#ffffff', [0, 2.18, F + 0.1], [0, 0, 0], 1, { fade: 0.12 });
  pale.add(box(10.3, 0.4, 5.3), '#ffffff', [0, 0.2, F - 2.5]).add(box(4.15, 0.4, 1.8), '#ffffff', [0, 0.2, F + 0.12]).add(box(10.35, 0.2, 5.35), '#ffffff', [0, 5.0, F - 2.5]).add(box(4.2, 0.18, 1.9), '#ffffff', [0, 4.36, F + 0.1]).add(box(10.1, 0.12, 0.12), '#ffffff', [0, 2.5, F + 0.02]);
  for (let i = 0; i < 9; i++) stone.add(box(0.66, 0.5, 0.45), '#ffffff', [-4.72 + i * 1.18, 5.33, F - 0.12]);
  for (let i = 0; i < 4; i++) stone.add(box(0.56, 0.4, 0.4), '#ffffff', [-1.75 + i * 3.5 / 3, 4.63, F + 0.78]);
  // The gate, with warm light behind the bars.
  const G = F + 0.9;
  pale.add(flat(arch(2.6, 2.95), 0.16), '#ffffff', [0, 0, G + 0.02]);
  const hall = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(arch(2.05, 2.62).map((p) => new THREE.Vector2(...p))), 12), new THREE.MeshBasicMaterial({ toneMapped: false, map: texture(256, 256, (x, w, h) => { const g = x.createRadialGradient(w / 2, h * 0.5, 8, w / 2, h * 0.5, w * 0.72); g.addColorStop(0, '#ffe7a8'); g.addColorStop(0.5, '#eba85c'); g.addColorStop(1, '#8a4f3c'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#7a4a3a'; for (const [a, k] of [[0.3, 1], [0.7, -1]]) { x.beginPath(); x.moveTo(w * a, h); x.lineTo(w * a + k * 22, h * 0.42); x.lineTo(w * a - k * 60, h * 0.42); x.lineTo(w * a - k * 90, h); x.fill(); } }, {}) })), uv = hall.geometry.attributes.uv, hp = hall.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, hp.getX(i) / 2.05 + 0.5, hp.getY(i) / 2.62);
  out.add(at(hall, 0, 0, G + 0.105));
  for (let i = -4; i <= 4; i++) { const x = i * 0.225, h = 1.6 + sqrt(1.03 * 1.03 - x * x); iron.add(rod(0.04, 0.04, h, 10), IRON, [x, h / 2, G + 0.17]); }
  for (const y of [0.12, 0.95, 1.75]) iron.add(box(2.05, 0.1, 0.07), IRON, [0, y, G + 0.17]);
  iron.add(box(0.1, 2.6, 0.09), DARK, [0, 1.3, G + 0.18]); other.add(box(0.4, 0.46, 0.14), '#e0a92e', [0, 1.02, G + 0.23]).add(rod(0.055, 0.055, 0.15, 14), '#3a2c12', [0, 1.09, G + 0.235], [PI / 2, 0, 0]).add(box(0.045, 0.16, 0.15), '#3a2c12', [0, 0.98, G + 0.235]);
  // The sign, and a red light that flashes on top.
  other.add(box(3.3, 0.96, 0.12), '#232a47', [0, 3.6, G + 0.05]);
  out.add(picture(3.14, 0.8, 0, 3.6, G + 0.12, 0, (x, w, h) => { x.fillStyle = '#2d3763'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffd23a'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); x.letterSpacing = '30px'; words(x, 'JAIL', w / 2 + 15, h / 2 + 7, 116, '#ffd23a'); }, 190));
  other.add(rod(0.2, 0.24, 0.12, 18), DARK, [0, 4.5, G - 0.15]);
  const alarm = at(new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 10, 0, PI * 2, 0, PI / 2), shining('#ff4438')), 0, 4.55, G - 0.15), alarmed = at(glow('#ff5a45', 2.2, 0.5), 0, 4.66, G);
  alarm.scale.y = 1.35; out.add(alarm, alarmed);
  ticks.push((t) => { alarmed.material.opacity = 0.15 + 0.6 * max(0, sin(t * 3.2)) ** 2; });
  for (const s of [-1, 1]) { iron.add(box(0.08, 0.08, 0.26), DARK, [s * 1.62, 2.3, G + 0.1]); other.add(rod(0.13, 0.09, 0.3, 12), '#ffe9a8', [s * 1.62, 2.08, G + 0.22]).add(cone(0.18, 0.14, 12), DARK, [s * 1.62, 2.3, G + 0.22]); out.add(at(glow('#ffcf7a', 1.7, 0.5), s * 1.62, 2.08, G + 0.35)); }

  // Windows with bars. One is dark with somebody in it, and somebody has climbed out of another.
  const W = 0.86, H = 1.02;
  for (const s of [-1, 1]) for (const x of [2.72, 4.15]) for (const y of [1.45, 3.6]) {
    const px = s * x, peeking = px === -2.72 && y === 3.6, gone = px === 4.15 && y === 3.6;
    pale.add(box(W + 0.26, H + 0.26, 0.12), '#ffffff', [px, y, F + 0.03]).add(box(W + 0.42, 0.13, 0.3), '#ffffff', [px, y - H / 2 - 0.17, F + 0.1]);
    other.add(box(W, H, 0.14), peeking || (px === -4.15 && y === 1.45) ? night : lit, [px, y, F + 0.035]);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const bx = px - W / 2 + W * (i + 0.5) / n;
      if (gone && (i === 1 || i === 2)) { const k = i === 1 ? -1 : 1; iron.add(tube([[bx, y - H / 2, F + 0.15], [bx + k * 0.05, y - 0.25, F + 0.15], [bx + k * 0.13, y, F + 0.17], [bx + k * 0.05, y + 0.25, F + 0.15], [bx, y + H / 2, F + 0.15]], 0.032, 14), IRON); } else iron.add(rod(0.032, 0.032, H, 10), IRON, [bx, y, F + 0.15]);
    }
    if (!gone) iron.add(box(W, 0.06, 0.05), IRON, [px, y + 0.02, F + 0.15]);
  }
  const eyes = new Pile(), pupils = new Pile();
  for (const s of [-1, 1]) { eyes.add(ball(1, 14), '#ffffff', [s * 0.13, 0, 0], [0, 0, 0], [0.105, 0.12, 0.05]); pupils.add(ball(1, 10), '#1b1b20', [s * 0.13, 0, 0.045], [0, 0, 0], [0.045, 0.055, 0.02]); other.add(ball(1, 12), '#efbd92', [-2.72 + s * 0.215, 3.36, F + 0.18], [0, 0, 0], [0.075, 0.09, 0.07]).add(rod(0.075, 0.09, 0.2, 12), '#f5f7fa', [-2.72 + s * 0.215, 3.2, F + 0.13], [0.4, 0, 0]).add(rod(0.082, 0.088, 0.06, 12), '#2b3239', [-2.72 + s * 0.215, 3.21, F + 0.135], [0.4, 0, 0]); }
  const looking = pupils.mesh({ cast: false }), peek = at(group(eyes.mesh({ cast: false }), looking), -2.72, 3.79, F + 0.1);
  out.add(peek);
  ticks.push((t) => { const k = t % 7; looking.position.x = (smooth(k, 1, 0.3) * 2 - smooth(k, 3.4, 0.4) * 2 - 1) * 0.045 + smooth(k, 5.4, 0.3) * 0.045 - smooth(k, 6.6, 0.3) * 0.045; peek.scale.y = t % 3.1 > 2.96 ? 0.1 : 1; });
  // A rope made of sheets, with knots in it.
  const rope = new Pile(), cloth = ['#ffffff', '#8fc4ec', '#ffd98a', '#ff9ea0', '#ffffff', '#a9dfb4', '#8fc4ec'];
  let from = [0, 0, 0];
  cloth.forEach((c, i) => { const to = [sin(i * 1.9) * 0.05, -0.43 * (i + 1), 0.05 + sin(i) * 0.03]; stick(rope, from, to, 0.07, c, 0.085); rope.add(ball(1, 12), c, to, [0, 0, 0], [0.115, 0.095, 0.11]).add(cone(0.06, 0.22, 7), c, [to[0] + 0.12, to[1] - 0.02, to[2] + 0.03], [0, 0, 1.9]).add(cone(0.055, 0.2, 7), c, [to[0] - 0.12, to[1] - 0.04, to[2] + 0.03], [0, 0, -2.1]); from = to; });
  const sheets = at(rope.mesh(), 4.15, 3.12, F + 0.3);
  other.add(ball(1, 12), '#ffffff', [4.15, 3.12, F + 0.2], [0, 0, 0], [0.16, 0.1, 0.16]);
  out.add(sheets);
  ticks.push((t) => { sheets.rotation.z = sin(t * 1.1) * 0.045; sheets.rotation.x = -0.02 + sin(t * 0.8) * 0.02; });
  const banner = at(flag('#ffd23a', 1.35, 0.95, 0.55), 3.4, 5.0, F - 1.6); out.add(banner); ticks.push(banner.tick);

  // High walls with curly wire on top, and two towers with searchlights.
  for (const s of [-1, 1]) {
    stone.add(box(22, 3, 0.6), '#ffffff', [s * 16, 1.5, F - 0.9], [0, 0, 0], 1, { fade: 0.15 }); pale.add(box(22, 0.18, 0.8), '#ffffff', [s * 16, 3.05, F - 0.9]);
    const coil = Array.from({ length: 401 }, (_, i) => [s * (5 + i * 0.05), 3.42 + sin(i * 0.72) * 0.25, F - 0.9 + cos(i * 0.72) * 0.25]);
    iron.add(tube(coil, 0.017, 1300, 4), '#aab4c4'); for (let x = 5.4; x < 25; x += 2.4) iron.add(rod(0.03, 0.03, 0.75, 6), DARK, [s * x, 3.45, F - 0.9]);
    const x = s * 7.75, z = F + 0.1;
    stone.add(new THREE.CylinderGeometry(0.98, 1.14, 3.75, 28, 1), '#ffffff', [x, 1.87, z], [0, 0, 0], 1, { fade: 0.15 });
    pale.add(rod(1.2, 1.28, 0.4, 28), '#ffffff', [x, 0.2, z]).add(rod(1.42, 1.02, 0.36, 28), '#ffffff', [x, 3.86, z]);
    other.add(rod(0.86, 0.86, 1.0, 8), '#7f4f33', [x, 4.5, z], [0, PI / 8, 0]).add(cone(1.4, 0.95, 8), '#3f5a9c', [x, 5.5, z], [0, PI / 8, 0]).add(ball(0.1, 12), '#ffd23a', [x, 6.0, z]);
    for (const a of [-PI / 4, 0, PI / 4]) other.add(box(0.46, 0.46, 0.06), lit, [x + sin(a) * 0.79, 4.68, z + cos(a) * 0.79], [0, a, 0]).add(box(0.04, 0.46, 0.08), '#4d2f1e', [x + sin(a) * 0.795, 4.68, z + cos(a) * 0.795], [0, a, 0]).add(box(0.46, 0.04, 0.08), '#4d2f1e', [x + sin(a) * 0.795, 4.68, z + cos(a) * 0.795], [0, a, 0]);
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; iron.add(rod(0.025, 0.025, 0.42, 6), DARK, [x + sin(a) * 1.32, 4.24, z + cos(a) * 1.32]); }
    iron.add(ring(1.32, 0.03, 32), DARK, [x, 4.45, z], [PI / 2, 0, 0]);
    pale.add(box(0.46, 0.8, 0.1), '#ffffff', [x, 2.3, z + 1.03]); other.add(box(0.26, 0.6, 0.12), lit, [x, 2.3, z + 1.04]); for (const e of [-0.06, 0.06]) iron.add(rod(0.02, 0.02, 0.6, 6), IRON, [x + e, 2.3, z + 1.12]);
    const search = searchlight(x, 4.62, z + 1.3);
    iron.add(rod(0.05, 0.07, 0.6, 8), DARK, [x, 4.25, z + 1.3]);
    out.add(search.object);
    ticks.push((t) => search.aim(s * (3.4 + sin(t * 0.42 + s) * 2.9), -6.9 + sin(t * 0.61 + s * 2) * 0.9));
  }

  // The guard's hut, with a striped pole that goes up to let cars in.
  const hx = -3.75, hz = -7.5;
  other.add(box(1.2, 1.0, 1.1), '#2f6f9c', [hx, 0.5, hz]).add(box(1.12, 0.95, 1.02), '#2b3239', [hx, 1.45, hz]).add(box(1.24, 0.09, 1.14), '#e9edf3', [hx, 1.0, hz]).add(box(1.5, 0.12, 1.4), '#e9edf3', [hx, 2.0, hz]).add(box(1.2, 0.12, 1.1), '#2f6f9c', [hx, 2.12, hz]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) other.add(box(0.1, 1.0, 0.1), '#e9edf3', [hx + x * 0.56, 1.48, hz + z * 0.51]);
  other.add(box(0.92, 0.72, 0.02), '#ffe3a0', [hx, 1.46, hz + 0.52]).add(ball(0.17, 16), '#8a5a32', [hx, 1.36, hz + 0.44]).add(rod(0.2, 0.19, 0.1, 16), '#1f3a6e', [hx, 1.52, hz + 0.45]).add(rod(0.13, 0.2, 0.08, 16), '#1f3a6e', [hx, 1.6, hz + 0.45]).add(box(0.05, 0.05, 0.04), '#ffd23a', [hx, 1.54, hz + 0.65]).add(ball(1, 14), '#2f5fae', [hx, 1.09, hz + 0.42], [0, 0, 0], [0.24, 0.16, 0.14]);
  for (const s of [-1, 1]) other.add(ball(0.025, 8), '#1b1b20', [hx + s * 0.06, 1.38, hz + 0.6]);
  other.add(ring(0.055, 0.012, 14, PI), '#4d2f1e', [hx, 1.32, hz + 0.6], [0, 0, PI]).add(ball(1, 10), '#7a4d28', [hx, 1.355, hz + 0.61], [0, 0, 0], [0.028, 0.025, 0.025]);
  other.add(box(0.26, 1.0, 0.26), '#e9edf3', [hx + 0.86, 0.5, hz + 0.45]).add(box(0.28, 0.14, 0.28), '#e4392f', [hx + 0.86, 0.7, hz + 0.45]).add(box(0.12, 0.86, 0.12), '#e9edf3', [hx + 5.75, 0.43, hz + 0.45]);
  const pole = new Pile();
  for (let i = 0; i < 12; i++) pole.add(box(0.405, 0.13, 0.09), i % 2 ? '#ffffff' : '#e4392f', [0.2 + i * 0.405, 0, 0]);
  pole.add(box(0.6, 0.24, 0.2), DARK, [-0.35, 0, 0]);
  const stop = new Pile().add(rod(0.36, 0.36, 0.05, 8), '#ffffff', [0, 0, 0], [PI / 2, PI / 8, 0]).add(rod(0.32, 0.32, 0.06, 8), '#e4392f', [0, 0, 0.005], [PI / 2, PI / 8, 0]).mesh();
  const word = picture(0.5, 0.22, 0, 0, 0.042, 0, (x, w, h) => { x.fillStyle = '#e4392f'; x.fillRect(0, 0, w, h); words(x, 'STOP', w / 2, h / 2 + 3, 58, '#ffffff'); }, 280);
  const arm = at(group(pole.mesh(), at(group(stop, word), 2.45, 0, 0.08)), hx + 0.86, 0.93, hz + 0.66); out.add(arm);
  ticks.push((t) => { const k = (t + 4) % 14; arm.rotation.z = (smooth(k, 8, 1.6) - smooth(k, 11.8, 1.6)) * 1.25; });

  // A police car, and the end of a secret tunnel.
  const car = at(policeCar(), 6.35, 0, -6.75); car.rotation.y = PI + 0.32; out.add(car); ticks.push(car.tick);
  const qx = -6.7, qz = -6.5;
  for (let i = 0; i < 15; i++) { const a = i / 15 * PI * 2, s = rnd.of(0.24, 0.36); green.add(lumpy(ball(1, 10), 0.1, i), rnd.pick(['#8a6040', '#7a5236', '#966a48']), [qx + cos(a) * 0.72, 0.04, qz + sin(a) * 0.52], [0, 0, 0], [s, s * (a > PI ? 1.05 : 0.6), s * 0.85]); }
  green.add(lumpy(ball(1, 14), 0.09, 7), '#7a5236', [qx - 1.0, 0.12, qz - 0.35], [0, 0, 0], [0.62, 0.52, 0.48]);
  other.add(rod(0.62, 0.62, 0.03, 26), '#17131c', [qx, 0.03, qz], [0, 0, 0], [1, 1, 0.72]);
  stick(other, [qx - 1.0, 0.5, qz - 0.3], [qx - 0.72, 1.5, qz - 0.42], 0.032, '#c58a4b'); other.add(box(0.26, 0.05, 0.05), '#c58a4b', [qx - 0.715, 1.52, qz - 0.42], [0, 0, -0.27]).add(box(0.28, 0.34, 0.035), '#aab4c4', [qx - 1.05, 0.5, qz - 0.27], [0, 0, -0.27]);
  // Somebody with a lamp on their hat pops up to have a look.
  const digger = new Pile().add(ball(1, 18), '#efbd92', [0, 0.2, 0], [0, 0, 0], [0.24, 0.25, 0.22]).add(new THREE.SphereGeometry(0.265, 20, 10, 0, PI * 2, 0, PI / 2), '#ffc42e', [0, 0.27, 0]).add(rod(0.3, 0.3, 0.035, 22), '#ffc42e', [0, 0.28, 0.02]).add(rod(0.075, 0.06, 0.09, 14), '#5b6577', [0, 0.38, 0.25], [PI / 2, 0, 0]).add(ball(1, 12), '#e09b78', [0, 0.16, 0.22], [0, 0, 0], [0.05, 0.045, 0.045]).add(ball(1, 14), '#f5f7fa', [0, -0.16, 0], [0, 0, 0], [0.27, 0.22, 0.2]);
  for (const s of [-1, 1]) digger.add(ball(1, 10), '#ffffff', [s * 0.09, 0.22, 0.185], [0, 0, 0], [0.055, 0.06, 0.035]).add(ball(0.027, 8), '#1b1b20', [s * 0.085, 0.22, 0.215]);
  for (const y of [-0.06, -0.18]) digger.add(rod(0.262, 0.268, 0.055, 20), '#2b3239', [0, y, 0], [0, 0, 0], [1, 1, 0.76]);
  const up = group(digger.mesh(), at(glow('#fff0b0', 0.9, 0.7), 0, 0.38, 0.34)); up.position.set(qx, -1, qz); out.add(up);
  ticks.push((t) => { const k = t % 8; up.position.y = -0.75 + (smooth(k, 1.5, 0.5) - smooth(k, 5.6, 0.35)) * 0.98; up.visible = up.position.y > -0.72; up.rotation.y = (smooth(k, 2.4, 0.4) - smooth(k, 3.4, 0.6) * 2 + smooth(k, 4.6, 0.4)) * 0.8; });

  // Dark trees behind the walls.
  for (let x = -29; x < 30; x += 3.6) tree(green, x + rnd.of(-0.8, 0.8), rnd.of(-22, -18.5), rnd.of(1.7, 2.3), rnd, ['#3b6a5c', '#437566', '#355f56'], '#4f3b3a');
  for (const [x, z, s] of [[-17, -33, 9], [16, -36, 11], [-42, -26, 12], [42, -25, 11]]) green.add(lumpy(ball(1, 20), 0.05, x), '#56709a', [x, -s * 0.25, z], [0, 0, 0], [s * 1.7, s * 0.72, s]);
  const blocks = stonework('#aeb4c6', '#959cb1', '#767d93', rnd);
  out.add(stone.mesh({ map: blocks, tile: 3.4 }), pale.mesh({ color: trim }), other.mesh({ side: THREE.DoubleSide }), iron.mesh({ rough: 0.4, metalness: 0.35 }), green.mesh());
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: ['#c08699', 34, 125], light: { color: '#ffe6d2', power: 2.2, from: [3.4, 6.5, 4.8], all: 0.82, rim: '#a9b8ff' }, turn: 0.9, far: 14 };
}

// ---------- jail, inside ----------

export function jailInside() {
  const rnd = dice(137), out = new THREE.Group(), ticks = [];
  // Three cells behind the wall at z = FRONT. A character who stands further back than that is locked in.
  const W = 15, D = 12.2, H = 6, back = -7.4, side = W / 2, FRONT = -3.9, HIGH = 3.3, IN = FRONT - 0.25;
  out.add(sky('#1b2145', '#2a3160', '#3c4478'));
  const floor = texture(512, 512, slabs('#83878f', ['#7a7e88', '#8c9097', '#737782'], '#5b606b', rnd), { repeat: [3.4, 2.8] });
  const wall = () => stonework('#b9bfca', '#a3aab8', '#858c9c', rnd);
  out.add(room({ W, D, H, back, floor, rough: 0.7, paper: wall(), tile: 3.4 }));

  const stone = new Pile(), iron = new Pile(), b = new Pile(), gold = new Pile();
  // The front of the cells, the walls in between, and their roof.
  stone.add(box(W, H - HIGH, 0.5), '#ffffff', [0, (H + HIGH) / 2, IN]);
  for (const s of [-1, 1]) stone.add(box(0.6, HIGH, 0.5), '#ffffff', [s * 2.05, HIGH / 2, IN]).add(box(1.6, HIGH, 0.5), '#ffffff', [s * 6.7, HIGH / 2, IN]).add(box(0.3, HIGH, -back + IN), '#eef0f6', [s * 2.05, HIGH / 2, (back + IN) / 2]);
  stone.add(box(W, 0.2, -back + IN), '#dfe2ea', [0, HIGH + 0.1, (back + IN) / 2]);
  b.add(box(W, 0.14, 0.66), '#7d8597', [0, HIGH + 0.02, IN]);
  for (const s of [-1, 1]) b.add(box(0.1, 0.32, D - 3.5), '#7d8597', [s * (side - 0.05), 0.16, FRONT + (D - 3.5) / 2]);

  // Bars. The door on the right was left open.
  const strips = [0.06, 1.0, 2.45, HIGH - 0.12];
  const frame = (pile, x, y, z, w, h) => { for (const s of [-1, 1]) pile.add(box(0.09, h, 0.1), DARK, [x + s * w / 2, y + h / 2, z]); for (const e of [0.045, h - 0.045]) pile.add(box(w, 0.09, 0.1), DARK, [x, y + e, z]); };
  const lock = (x, z) => { gold.add(box(0.27, 0.36, 0.16), '#e0a92e', [x, 1.22, z]).add(rod(0.045, 0.045, 0.17, 12), '#3a2c12', [x, 1.27, z + 0.003], [PI / 2, 0, 0]).add(box(0.035, 0.13, 0.17), '#3a2c12', [x, 1.18, z + 0.003]); };
  bars(iron, -1.72, 1.72, 0, HIGH, IN, strips); frame(iron, 0, 0, IN + 0.03, 1.24, 2.5); lock(0.5, IN + 0.08);
  bars(iron, -5.86, -2.38, 0, HIGH, IN, strips); frame(iron, -4.1, 0, IN + 0.03, 1.24, 2.5); lock(-3.6, IN + 0.08);
  bars(iron, 2.38, 3.5, 0, HIGH, IN, strips); bars(iron, 4.74, 5.86, 0, HIGH, IN, strips); bars(iron, 3.5, 4.74, 2.5, HIGH, IN, [2.5, HIGH - 0.12]);
  const gate = new Pile(), latch = new Pile();
  bars(gate, -1.18, -0.06, 0.04, 2.44, 0, [1.0]); frame(gate, -0.62, 0.02, 0, 1.24, 2.44);
  latch.add(box(0.27, 0.36, 0.16), '#e0a92e', [-1.1, 1.22, 0]);
  const swing = at(group(gate.mesh({ rough: 0.4, metalness: 0.35 }), latch.mesh({ rough: 0.35, metalness: 0.3 })), 4.74, 0, IN + 0.12); out.add(swing);
  ticks.push((t) => { swing.rotation.y = 1.85 + sin(t * 0.7) * 0.09; });

  // Signs.
  const sign = (text, x, y, w, h, bg, ink, size, sharp = 190) => { b.add(box(w + 0.16, h + 0.16, 0.08), '#232a47', [x, y, FRONT + 0.03]); out.add(picture(w, h, x, y, FRONT + 0.08, 0, (c, cw, ch) => { c.fillStyle = bg; c.fillRect(0, 0, cw, ch); c.strokeStyle = ink; c.lineWidth = 6; c.strokeRect(9, 9, cw - 18, ch - 18); words(c, text, cw / 2, ch / 2 + 5, size, ink); }, sharp)); };
  sign('J A I L', 0, 4.02, 2.5, 0.72, '#2d3763', '#ffd23a', 100); sign('NO TUNNELS!', -4.12, 3.86, 2.3, 0.46, '#fff6dd', '#c9362c', 56); sign('KEEP DOOR SHUT!', 4.12, 3.86, 2.3, 0.46, '#fff6dd', '#c9362c', 46);
  out.add(wanted(-6.6, 1.95, FRONT + 0.03, 0, 'RACCOON', (x, w, h) => { x.fillStyle = '#2b3239'; for (const s of [-1, 1]) { oval(x, w * (0.5 + s * 0.19), h * 0.36, 22); } x.fillStyle = '#8d97a8'; oval(x, w / 2, h * 0.52, 62, 58); x.fillStyle = '#e9edf3'; oval(x, w / 2, h * 0.62, 40, 30); x.fillStyle = '#2b3239'; oval(x, w * 0.39, h * 0.5, 25, 18, 0.35); oval(x, w * 0.61, h * 0.5, 25, 18, -0.35); oval(x, w / 2, h * 0.6, 10, 8); x.fillStyle = '#ffffff'; for (const e of [0.41, 0.59]) oval(x, w * e, h * 0.5, 9); x.fillStyle = '#1b1b20'; for (const e of [0.42, 0.6]) oval(x, w * e, h * 0.5, 4); x.strokeStyle = '#2b3239'; x.lineWidth = 4; x.beginPath(); x.arc(w / 2, h * 0.625, 15, 0.3, PI - 0.3); x.stroke(); }));
  out.add(wanted(6.6, 1.95, FRONT + 0.03, 0, 'BIG TOE BOB', (x, w, h) => { x.fillStyle = '#7cc355'; x.beginPath(); x.roundRect(w * 0.27, h * 0.34, w * 0.46, h * 0.5, 40); x.fill(); shape(x, '#fff3d6', [w * 0.3, h * 0.38], [w * 0.24, h * 0.25], [w * 0.4, h * 0.35]); shape(x, '#fff3d6', [w * 0.7, h * 0.38], [w * 0.76, h * 0.25], [w * 0.6, h * 0.35]); x.fillStyle = '#ffffff'; oval(x, w / 2, h * 0.47, 27); x.fillStyle = '#1b1b20'; oval(x, w / 2, h * 0.47, 11); x.beginPath(); x.roundRect(w * 0.35, h * 0.6, w * 0.3, h * 0.08, 10); x.fill(); for (const e of [0.4, 0.5, 0.6]) shape(x, '#ffffff', [w * e - 9, h * 0.6], [w * e + 9, h * 0.6], [w * e, h * 0.65]); }));

  // Beds that hang from chains, with striped blankets.
  const bed = (x, s, y, color) => {              // s: which side of it the wall is on
    const z = back + 1.3;
    b.add(box(1.0, 0.1, 2.3), '#7d5a3c', [x, y, z]).add(lumpy(new THREE.BoxGeometry(0.96, 0.2, 2.24, 6, 3, 12), 0.01, y), '#ece6d6', [x, y + 0.14, z]).add(lumpy(new THREE.BoxGeometry(0.66, 0.16, 0.42, 6, 3, 5), 0.03, 3), '#ffffff', [x, y + 0.3, back + 0.42]);
    for (let i = 0; i < 9; i++) b.add(box(1.02, 0.25, 0.165), i % 2 ? '#ffffff' : color, [x, y + 0.135, z - 0.33 + i * 0.165]);
    for (const e of [-0.95, 1.05]) chain(iron, [[x - s * 0.5, y + 0.02, z + e], [x, y + 0.38, z + e], [x + s * 0.5, y + 0.85, z + e]]);
  };
  bed(-1.38, -1, 0.55, '#3566b4'); bed(-2.72, 1, 0.55, '#c9362c'); bed(2.72, -1, 0.45, '#2f8f5a'); bed(2.72, -1, 1.75, '#e08a2a');
  // A window with bars, and the moon outside.
  const view = texture(256, 220, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#111a4a'); g.addColorStop(1, '#4b56a8'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; for (let i = 0; i < 26; i++) oval(x, rnd() * w, rnd() * h, rnd.of(1, 2.6)); x.fillStyle = '#fff3cc'; oval(x, w * 0.64, h * 0.4, 38); x.fillStyle = '#ead9a6'; oval(x, w * 0.6, h * 0.36, 8); oval(x, w * 0.69, h * 0.47, 10); });
  const peep = (x, y) => { b.add(box(1.36, 1.16, 0.08), '#d5d9e3', [x, y, back + 0.04]).add(box(1.5, 0.12, 0.24), '#d5d9e3', [x, y - 0.6, back + 0.12]); out.add(at(new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.94), new THREE.MeshBasicMaterial({ map: view, toneMapped: false })), x, y, back + 0.09)); bars(iron, x - 0.42, x + 0.42, y - 0.47, y + 0.47, back + 0.14, [], 0.21, 0.03); };
  peep(0.2, 2.3); peep(4.5, 2.3);
  // Days counted on the wall with chalk, and a drawing.
  const chalk = picture(1.15, 1.3, 1.27, 1.35, back + 0.02, 0, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.lineCap = 'round'; for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { if (r === 3 && c) continue; const ox = 18 + c * 110, oy = 14 + r * 56; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(ox + i * 19 + rnd.of(-2, 2), oy); x.lineTo(ox + i * 19 + rnd.of(-3, 3), oy + 38); x.stroke(); } x.beginPath(); x.moveTo(ox - 8, oy + 31); x.lineTo(ox + 66, oy + 7); x.stroke(); } x.beginPath(); x.arc(168, 205, 22, 0, 7); x.stroke(); x.beginPath(); x.arc(168, 208, 11, 0.2, PI - 0.2); x.stroke(); x.fillStyle = '#ffffff'; oval(x, 160, 200, 3.5); oval(x, 176, 200, 3.5); }, 195);
  chalk.material.transparent = true; out.add(chalk);

  // Cell 1: somebody dug a tunnel behind their poster.
  const tx = -4.55, hole = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * PI * 2, r = 0.62 + sin(i * 2.7) * 0.07; return [cos(a) * r * 1.05, max(-0.62, sin(a) * r)]; });
  b.add(flat(hole, 0.03), '#2f2630', [tx, 0.66, back + 0.02]).add(flat(hole.map(([x, y]) => [x * 0.8 + 0.03, y * 0.8 - 0.05]), 0.03), '#1d1620', [tx, 0.66, back + 0.035]).add(flat(hole.map(([x, y]) => [x * 0.55 + 0.05, y * 0.55 - 0.1]), 0.03), '#0d0a10', [tx, 0.66, back + 0.05]);
  for (let i = 0; i < 11; i++) { const a = -0.25 + i / 10 * (PI + 0.5); b.add(box(0.27, 0.2, 0.16), rnd.pick(['#a3aab8', '#b9bfca', '#959cab']), [tx + cos(a) * 0.76, 0.66 + sin(a) * 0.7, back + 0.07], [rnd.of(-0.1, 0.1), 0, a + PI / 2 + rnd.of(-0.2, 0.2)]); }
  for (const [x, z, r] of [[-0.75, 0.5, 0.4], [0.62, 0.72, 1.2], [-0.35, 0.95, 2.1], [0.2, 0.55, 0.1], [-1.05, 0.95, 1.7]]) b.add(box(0.36, 0.2, 0.22), rnd.pick(['#a3aab8', '#b9bfca']), [tx + x, 0.1, back + z], [0, r, 0]);
  for (const [x, z, s] of [[0.1, 0.3, 0.34], [-0.45, 0.35, 0.26], [0.55, 0.3, 0.24]]) b.add(lumpy(ball(1, 12), 0.12, x), '#8a6040', [tx + x, 0.02, back + z], [0, 0, 0], [s * 1.3, s * 0.6, s]);
  const poster = picture(0.95, 1.2, tx - 0.72, 2.12, back + 0.06, 0, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h * 0.6); g.addColorStop(0, '#ff9a5a'); g.addColorStop(1, '#ffe08f'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; oval(x, w * 0.72, h * 0.28, 24); x.fillStyle = '#2f9fd0'; x.fillRect(0, h * 0.55, w, h * 0.2); x.fillStyle = '#ffe3a0'; oval(x, w / 2, h * 0.98, w * 0.9, h * 0.28); x.strokeStyle = '#7a4d28'; x.lineWidth = 10; x.beginPath(); x.moveTo(w * 0.28, h * 0.8); x.quadraticCurveTo(w * 0.3, h * 0.5, w * 0.4, h * 0.32); x.stroke(); x.fillStyle = '#2fa84f'; for (let i = 0; i < 6; i++) { x.save(); x.translate(w * 0.4, h * 0.32); x.rotate(i * PI / 3 + 0.2); oval(x, 26, 0, 28, 7); x.restore(); } words(x, 'BEACH', w / 2, h * 0.9, 42, '#c9362c'); }, 190);
  poster.rotation.z = -0.42; poster.material.side = THREE.DoubleSide; out.add(poster);
  stick(iron, [tx + 0.95, 0.06, back + 1.05], [tx + 0.72, 0.09, back + 1.25], 0.016, '#c3ccd8'); iron.add(ball(1, 12), '#c3ccd8', [tx + 0.67, 0.09, back + 1.3], [0, 0.8, 0], [0.055, 0.02, 0.08]);

  // Cell 3: a toilet, a ball and chain.
  const lx = 5.35, lz = back + 0.62;
  b.add(spun([[0, 0], [0.2, 0], [0.16, 0.12], [0.15, 0.22], [0.27, 0.4], [0.29, 0.46], [0.22, 0.47], [0.16, 0.36], [0, 0.32]], 26), '#ffffff', [lx, 0, lz + 0.1], [0, 0, 0], [1, 1, 1.15]).add(box(0.62, 0.52, 0.26), '#ffffff', [lx, 0.72, back + 0.2]).add(box(0.68, 0.07, 0.31), '#eef1f5', [lx, 1.0, back + 0.2]).add(rod(0.3, 0.3, 0.05, 26), '#dfe5ec', [lx, 0.78, back + 0.4], [PI / 2 - 0.12, 0, 0], [1, 1, 1.15]); iron.add(box(0.14, 0.035, 0.05), '#c3ccd8', [lx - 0.18, 0.86, back + 0.35]);
  const cx = 4.15, cz = -5.3;
  b.add(ball(0.27, 24), '#2b3039', [cx, 0.27, cz]); iron.add(ring(0.06, 0.02, 14), '#8e99aa', [cx, 0.57, cz]).add(ring(0.13, 0.035, 20), '#8e99aa', [cx + 1.0, 0.04, cz + 0.42], [PI / 2, 0, 0]);
  chain(iron, [[cx + 0.05, 0.56, cz + 0.02], [cx + 0.27, 0.44, cz + 0.1], [cx + 0.4, 0.05, cz + 0.2], [cx + 0.6, 0.04, cz + 0.42], [cx + 0.75, 0.04, cz + 0.3], [cx + 0.88, 0.04, cz + 0.4]]);

  // The guard's desk on the right, with a doughnut and a hot drink, and lots of keys on the wall.
  const dx = 6.25, dz = -2.35, wood = '#8a5530';
  b.add(box(1.9, 0.1, 0.95), '#6d4022', [dx, 0.95, dz]).add(box(1.75, 0.55, 0.06), wood, [dx, 0.62, dz + 0.38]); for (const s of [-1, 1]) b.add(box(0.42, 0.9, 0.82), wood, [dx + s * 0.66, 0.45, dz]); for (const y of [0.25, 0.5, 0.75]) for (const s of [-1, 1]) b.add(box(0.34, 0.2, 0.03), '#a56a3e', [dx + s * 0.66, y, dz + 0.42]).add(ball(0.025, 8), '#ffc53a', [dx + s * 0.66, y, dz + 0.45]);
  b.add(rod(0.17, 0.17, 0.02, 20), '#ffffff', [dx - 0.5, 1.01, dz + 0.1]).add(new THREE.TorusGeometry(0.09, 0.05, 10, 20), '#e0a052', [dx - 0.5, 1.06, dz + 0.1], [PI / 2, 0, 0]).add(new THREE.TorusGeometry(0.09, 0.045, 10, 20), '#ff8fb8', [dx - 0.5, 1.08, dz + 0.1], [PI / 2, 0, 0]);
  b.add(rod(0.09, 0.08, 0.2, 16), '#2a7fe0', [dx - 0.12, 1.1, dz + 0.18]).add(ring(0.06, 0.017, 14), '#2a7fe0', [dx - 0.01, 1.1, dz + 0.18]).add(rod(0.075, 0.075, 0.01, 16), '#4a2f1c', [dx - 0.12, 1.2, dz + 0.18]).add(box(0.42, 0.015, 0.3), '#fffdf5', [dx + 0.28, 1.01, dz + 0.12], [0, 0.2, 0]).add(box(0.36, 0.13, 0.26), '#c9362c', [dx + 0.64, 1.07, dz - 0.18]).add(box(0.46, 0.07, 0.09), '#a82a22', [dx + 0.64, 1.18, dz - 0.18]); for (const s of [-1, 1]) b.add(ball(0.065, 10), '#a82a22', [dx + 0.64 + s * 0.2, 1.16, dz - 0.18]);
  lying(b, dx + 0.02, 1.0, dz - 0.26, 0.42, 0.09, 0.3, '#2fa84f', 0.2);
  b.add(rod(0.26, 0.26, 0.09, 20), '#3a4a6e', [dx - 0.1, 0.56, dz - 0.85]).add(rod(0.04, 0.04, 0.5, 8), DARK, [dx - 0.1, 0.28, dz - 0.85]).add(rod(0.25, 0.28, 0.05, 18), DARK, [dx - 0.1, 0.03, dz - 0.85]);
  b.add(box(0.08, 1.15, 1.9), '#7a4a2a', [side - 0.04, 2.1, -2.3]).add(box(0.1, 0.95, 1.7), '#c9a26a', [side - 0.05, 2.1, -2.3]);
  for (let i = 0; i < 8; i++) { const z = -2.98 + (i % 4) * 0.45, y = i < 4 ? 2.5 : 2.06; b.add(ball(0.03, 8), DARK, [side - 0.12, y, z]); const k = new Pile(); key(k, 0, 0, 0, 0.32, ['#e0a92e', '#c3ccd8', '#d98a4a'][i % 3]); if (i !== 5) gold.put(k.geometry(), ['#e0a92e', '#c3ccd8', '#d98a4a'][i % 3], new THREE.Matrix4().makeRotationY(-PI / 2).setPosition(side - 0.14, y + 0.02, z)); }
  // On the left: lines that show how tall you are, for taking pictures, and a bench.
  b.add(box(0.06, 3.15, 2.9), '#5b6577', [-side + 0.03, 1.75, -1.6]);
  out.add(picture(2.74, 3.0, -side + 0.07, 1.75, -1.6, PI / 2, (x, w, h) => { x.fillStyle = '#f5f7fa'; x.fillRect(0, 0, w, h); for (let i = 1; i <= 6; i++) { const y = h - (i * 0.5 - 0.25) * (h / 3); x.fillStyle = i % 2 ? '#aab4c4' : '#2d3763'; x.fillRect(0, y - 3, w, i % 2 ? 4 : 7); if (!(i % 2)) for (const a of [0.09, 0.91]) { x.fillStyle = '#f5f7fa'; x.fillRect(w * a - 28, y - 34, 56, 68); words(x, String(i / 2), w * a, y + 2, 58, '#2d3763'); } } }, 150));
  b.add(box(0.5, 0.08, 2.0), wood, [-side + 0.45, 0.5, 1.4]); for (const z of [0.6, 2.2]) b.add(box(0.42, 0.48, 0.09), '#6d4022', [-side + 0.45, 0.24, z]);

  // A guard dog, fast asleep next to the keys.
  const fur = '#b9824e', dark = '#8a5a32', dog = new Pile().add(ball(1, 20), fur, [0, 0.21, 0], [0, 0, 0], [0.5, 0.24, 0.3]).add(ball(1, 16), '#c48f5b', [0.24, 0.22, 0.02], [0, 0, 0], [0.27, 0.23, 0.28]).add(ball(1, 18), fur, [0.58, 0.2, 0.12], [0, 0, 0], [0.21, 0.18, 0.19]).add(ball(1, 14), '#ecd3a6', [0.73, 0.13, 0.19], [0, 0, 0], [0.15, 0.1, 0.12]).add(ball(0.042, 10), '#2b2422', [0.87, 0.17, 0.23]).add(tube([[-0.46, 0.18, 0], [-0.64, 0.1, 0.1], [-0.6, 0.06, 0.3], [-0.42, 0.05, 0.38]], 0.045, 14), dark).add(rod(0.2, 0.2, 0.06, 20), '#e4392f', [0.4, 0.21, 0.07], [0, 0, PI / 2 - 0.2]);
  for (const s of [-1, 1]) dog.add(ball(1, 12), dark, [0.52, 0.2, 0.12 + s * 0.19], [s * 0.25, 0, 0], [0.09, 0.15, 0.05]).add(ball(1, 12), '#ecd3a6', [0.5 + s * 0.06, 0.05, 0.36], [0, 0, 0], [0.16, 0.055, 0.07]);
  dog.add(box(0.07, 0.013, 0.013), '#4d2f1e', [0.67, 0.245, 0.277], [0, 0.55, 0]).add(ball(1, 14), fur, [-0.27, 0.12, 0.2], [0, 0, 0], [0.2, 0.13, 0.16]).add(ball(1, 12), '#ecd3a6', [-0.12, 0.05, 0.34], [0, 0, 0], [0.13, 0.05, 0.07]);
  const pup = at(dog.mesh(), -5.1, 0, -3.2); pup.scale.setScalar(1.2); out.add(pup);
  ticks.push((t) => { pup.scale.y = 1.2 * (1 + sin(t * 1.7) * 0.04); });
  const lost = new Pile(); lost.add(ring(0.19, 0.022, 26), '#e0a92e', [0, 0, 0]); for (const a of [-0.9, -0.1, 0.7]) key(lost, sin(a) * 0.18, -cos(a) * 0.15, 0.01 * a, 0.34, '#e0a92e', a);
  gold.put(lost.geometry(), '#e0a92e', new THREE.Matrix4().makeRotationX(-PI / 2 + 0.03).setPosition(-3.75, 0.035, -3.1));

  // Black and yellow stripes on the floor, and lamps that swing a little.
  out.add(rug(W - 0.2, 0.24, matte(texture(128, 32, (x, w, h) => { x.fillStyle = '#ffcf2e'; x.fillRect(0, 0, w, h); for (let i = -1; i < 3; i++) shape(x, '#2b3039', [i * 64, h], [i * 64 + 32, h], [i * 64 + 64, 0], [i * 64 + 32, 0]); }, { repeat: [14, 1] })), 0, FRONT + 0.32));
  for (const s of [-1, 1]) {
    const shade = new Pile().add(rod(0.012, 0.012, 1.85, 6), '#2b3039', [0, -0.92, 0]).add(spun([[0.06, 0.12], [0.1, 0.1], [0.36, -0.12], [0.38, -0.12], [0.12, 0.13], [0.06, 0.14]], 26), '#2f8f5a', [0, -1.9, 0]).mesh({ side: THREE.DoubleSide });
    const lamp = at(group(shade, at(new THREE.Mesh(ball(0.13, 16), shining('#fff0c0')), 0, -2.0, 0), at(glow('#ffdf9a', 1.9, 0.45), 0, -2.0, 0.12)), s * 2.35, H, -2.4);
    out.add(lamp); ticks.push((t) => { lamp.rotation.z = sin(t * 1.2 + s) * 0.05; lamp.rotation.x = cos(t * 0.9 + s) * 0.03; });
  }
  // A mouse runs from one hole to the other.
  for (const s of [-1, 1]) b.add(flat(arch(0.24, 0.27), 0.02), '#1d1620', [s * 2.05, 0, FRONT + 0.005]);
  const m = new Pile().add(ball(1, 14), '#9aa3b2', [0, 0.085, 0], [0, 0, 0], [0.13, 0.08, 0.075]).add(ball(1, 12), '#9aa3b2', [0.12, 0.1, 0], [0, 0, 0], [0.075, 0.06, 0.055]).add(ball(0.016, 6), '#ff8fa8', [0.195, 0.1, 0]).add(tube([[-0.12, 0.07, 0], [-0.24, 0.05, 0.02], [-0.36, 0.09, -0.01]], 0.01, 10, 5), '#e8a8b4');
  for (const s of [-1, 1]) m.add(ball(1, 10), '#e8a8b4', [0.085, 0.165, s * 0.045], [0, 0, 0], [0.018, 0.042, 0.04]).add(ball(0.013, 6), '#1b1b20', [0.165, 0.125, s * 0.034]);
  const mouse = m.mesh(); mouse.scale.setScalar(1.25); out.add(mouse);
  ticks.push((t) => { const k = t % 11, go = smooth(k, 1.5, 1.5), home = smooth(k, 7, 1.5), x = -2.05 + 4.1 * (go - home); mouse.visible = (go > 0.01 && go < 0.99) || (home > 0.01 && home < 0.99); mouse.position.set(x, Math.abs(sin(t * 16)) * 0.02, FRONT + 0.02 + 0.42 * min(1, sin(min(1, max(0, (x + 2.05) / 4.1)) * PI) * 3)); mouse.rotation.y = home > 0.01 ? PI : 0; });

  out.add(stone.mesh({ map: wall(), tile: 3.4 }), iron.mesh({ rough: 0.4, metalness: 0.35 }), gold.mesh({ rough: 0.35, metalness: 0.3 }), b.mesh({ side: THREE.DoubleSide }));
  return { object: out, tick: (t) => ticks.forEach((f) => f(t)), fog: null, light: { color: '#fff0dc', power: 2.1, from: [2.2, 5.4, 6.6], all: 0.95, rim: '#c9d6ff' }, turn: 0.75, far: 11 };
}
