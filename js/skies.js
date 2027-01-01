// The sky above a world: its colours, how bright it is, clouds, stars and snow.

import * as THREE from 'three';
import { sky, clouds, dice, clearAway, clock } from './build.js?v=15';
import { lighting } from './world.js?v=15';
import { studioLight } from './studio.js?v=15';

// sky: from straight up to the horizon. day: how bright. sun: colour of the sunlight. fall: what falls down.
export const SKIES = {
  day: { sky: ['#3f97ea', '#6cb7f3', '#bfe4fb'], fog: '#bfe4fb', day: 1, tint: '#ffffff', sun: '#fff1dd', clouds: ['#ffffff', '#d5e8f7'], tune: 'happy' },
  sunset: { sky: ['#5b4fae', '#e8728a', '#ffc27a'], fog: '#ffbf8a', day: 0.9, tint: '#ffd9b8', sun: '#ffc08a', clouds: ['#ffd9c2', '#e88f9f'], tune: 'happy' },
  night: { sky: ['#070b26', '#111b4a', '#2a3a78'], fog: '#26346e', day: 0.42, tint: '#a9bdff', sun: '#9db4ff', stars: 260, tune: 'spooky' },
  snow: { sky: ['#9fc4e2', '#c9dff0', '#eef6fc'], fog: '#e9f3fb', day: 0.98, tint: '#f1f7ff', sun: '#ffffff', clouds: ['#ffffff', '#dfeaf4'], fall: { color: '#ffffff', speed: 1.7 }, tune: 'happy' },
  spooky: { sky: ['#1a1030', '#3a2358', '#6b4a86'], fog: '#5a3f78', day: 0.5, tint: '#c6b2ff', sun: '#b7a0ff', stars: 60, clouds: ['#4a3a66', '#2e2246'], tune: 'spooky' },
  volcano: { sky: ['#2a0f14', '#6b1f1c', '#d8541f'], fog: '#a83d1d', day: 0.72, tint: '#ffc4a0', sun: '#ff9a5a', clouds: ['#5a2f2c', '#3a1b1b'], fall: { color: '#ffb066', speed: -0.9 }, tune: 'battle' },
  space: { sky: ['#02030d', '#070a22', '#151a45'], fog: '#10143a', day: 0.85, tint: '#e6e4ff', sun: '#f4f2ff', stars: 420, planet: true, tune: 'space', light: 0.55 },
  candy: { sky: ['#ff9fd0', '#ffc6e2', '#fff0d8'], fog: '#ffe6e4', day: 1, tint: '#fff4fa', sun: '#fff4ec', clouds: ['#fff5fb', '#ffc9e3'], tune: 'happy' },
};

// On a journey the day goes by. at: how far the day is, from 0 (morning) to 1 (night).
const BLUE = { sky: ['#3f97ea', '#6cb7f3', '#bfe4fb'], fog: '#bfe4fb', day: 1, tint: '#ffffff', sun: '#fff1dd', stars: 0, cloud: '#ffffff' }, DARK = { sky: ['#070b26', '#111b4a', '#2a3a78'], fog: '#26346e', day: 0.42, tint: '#a9bdff', sun: '#9db4ff', stars: 1, cloud: '#2b3970' };
const HOURS = [
  { at: 0, sky: ['#5aa6ee', '#a9d4f5', '#ffe3c2'], fog: '#fbe6cf', day: 0.95, tint: '#fff1dc', sun: '#ffe2b8', stars: 0, cloud: '#fff0de' },
  { at: 0.14, ...BLUE }, { at: 0.46, ...BLUE },
  { at: 0.6, sky: ['#4f8fd6', '#eeb582', '#ffdaa0'], fog: '#ffdcab', day: 0.96, tint: '#ffe8c6', sun: '#ffd08a', stars: 0, cloud: '#ffe9d2' },
  { at: 0.7, sky: ['#5b4fae', '#e8728a', '#ffc27a'], fog: '#ffbf8a', day: 0.86, tint: '#ffd2b0', sun: '#ffa26c', stars: 0.08, cloud: '#ffb9a6' },
  { at: 0.8, sky: ['#1c1f55', '#5a4a94', '#d98a8f'], fog: '#8a6c9c', day: 0.62, tint: '#cdb9f2', sun: '#b79cff', stars: 0.5, cloud: '#86699f' },
  { at: 0.89, ...DARK }, { at: 1, ...DARK },
];

/** The sky of a journey: the sun goes over and down, and the stars and the moon come out. time(k) says how far the day is. */
function dayGoesBy(scene, far) {
  const col = (c) => new THREE.Color(c), hours = HOURS.map((o) => ({ ...o, sky: [...o.sky, o.fog].map(col), fog: col(o.fog), tint: col(o.tint), sun: col(o.sun), cloud: col(o.cloud) }));
  const dome = new THREE.Group(), ball = sky('#fff', '#fff', '#fff', '#fff'), p = ball.geometry.attributes.position, paint = ball.geometry.attributes.color, rnd = dice(4);
  const ups = Array.from({ length: p.count }, (_, i) => { const k = (1 - Math.sqrt(Math.max(0, p.getY(i) / 95))) * 3, n = Math.min(2, Math.floor(k)); return [n, k - n]; });
  const spots = [], dots = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rnd.of(-0.2, 0.2), r = rnd.of(60, 78); spots.push([Math.cos(a) * r, rnd.of(14, 34), Math.sin(a) * r, rnd.of(4, 7.5)]); }
  for (let i = 0; i < 380; i++) { const a = rnd() * 6.283, up = 0.04 + rnd() * 0.94, r = Math.sqrt(1 - up * up); dots.push(Math.cos(a) * r * 90, up * 90, Math.sin(a) * r * 90); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false, toneMapped: false, transparent: true }));
  const disc = (r, color) => new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }));
  const sunny = disc(5.4, '#fff3c0'), moon = disc(4.6, '#f6f1d8'), puffs = clouds(spots, '#ffffff', '#d5e8f7');
  dome.add(ball, stars, sunny, moon, puffs);
  dome.children.forEach((o, i) => { o.renderOrder = -20 + i; o.material.depthWrite = false; });
  scene.add(dome);
  scene.fog = new THREE.Fog('#fff', far * 0.45, far); scene.background = col('#fff'); scene.environment = studioLight();
  const light = new THREE.DirectionalLight('#fff', 1.9), rim = new THREE.DirectionalLight('#bcd7ff', 0.5), def = { tune: 'trail' }, now = { day: 1, tint: col('#fff') }, c = col('#fff');
  light.position.set(2.6, 5, 4.2); rim.position.set(-3, 3, -4);
  scene.add(light, rim);
  let shown = -1, glow = 1;
  const relight = () => { lighting.uDay.value = now.day; lighting.uSky.value.copy(now.tint); };
  const bright = (k) => { glow = k; const full = (0.35 + 0.65 * now.day) * k; scene.environmentIntensity = 0.85 * full; light.intensity = 1.9 * full; rim.intensity = 0.5 * full; };
  const time = (k) => {
    k = Math.min(1, Math.max(0, k));
    if (Math.abs(k - shown) < 0.002) return;
    shown = k;
    const n = Math.min(hours.length - 2, Math.max(0, hours.findIndex((o) => o.at > k) - 1)), at = k >= 1 ? hours.length - 2 : n, a = hours[at], b = hours[at + 1], u = (k - a.at) / (b.at - a.at), list = a.sky.map((o, i) => o.clone().lerp(b.sky[i], u));
    ups.forEach(([i, f], v) => { c.copy(list[i]).lerp(list[i + 1], f); paint.setXYZ(v, c.r, c.g, c.b); });
    paint.needsUpdate = true;
    scene.fog.color.copy(a.fog).lerp(b.fog, u); scene.background.copy(scene.fog.color);
    now.day = a.day + (b.day - a.day) * u; now.tint.copy(a.tint).lerp(b.tint, u);
    light.color.copy(a.sun).lerp(b.sun, u); puffs.material.color.copy(a.cloud).lerp(b.cloud, u);
    stars.material.opacity = a.stars + (b.stars - a.stars) * u; stars.visible = stars.material.opacity > 0.02;
    // The sun goes up on one side and down on the other. Then the moon comes.
    const s = k / 0.8 * 2.75 + 0.3, m = (k - 0.76) / 0.24;
    sunny.position.set(Math.cos(s) * 62, Math.sin(s) * 62 - 4, -58); sunny.visible = k < 0.84; sunny.material.color.set('#fff3c0').lerp(c.set('#ff8a4a'), Math.min(1, Math.max(0, (k - 0.5) / 0.22)));
    moon.position.set(46 - m * 18, -8 + m * 52, -58); moon.visible = m > 0;
    def.tune = k > 0.8 ? 'stars' : 'trail';
    relight(); bright(glow);
  };
  time(0.25);
  return {
    def, bright, relight, time,
    update(dt, camera) { clock.value += dt; dome.position.copy(camera.position); dome.scale.setScalar(Math.max(1, (far + 6) / 95)); puffs.onUpdate?.(clock.value); },
    free() { clearAway(dome); scene.remove(light, rim); scene.fog = null; },
  };
}

/** Puts a sky around a scene. Returns { update(dt, camera), bright(k), relight(), free() }. far: how far you can see. */
export function hangSky(scene, name, far = 80) {
  if (name === 'journey') return dayGoesBy(scene, far);
  const s = SKIES[name] || SKIES.day, dome = new THREE.Group(), rnd = dice(4);
  dome.add(sky(...s.sky, s.fog));
  if (s.clouds) {
    const spots = [];
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rnd.of(-0.2, 0.2), r = rnd.of(60, 78); spots.push([Math.cos(a) * r, rnd.of(14, 34), Math.sin(a) * r, rnd.of(4, 7.5)]); }
    dome.add(clouds(spots, ...s.clouds));
  }
  if (s.stars) {
    const p = [];
    for (let i = 0; i < s.stars; i++) { const a = rnd() * 6.283, up = 0.04 + rnd() * 0.94, r = Math.sqrt(1 - up * up); p.push(Math.cos(a) * r * 90, up * 90, Math.sin(a) * r * 90); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    dome.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false, toneMapped: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4.6, 24, 16), new THREE.MeshBasicMaterial({ color: '#f6f1d8', fog: false, toneMapped: false }));
    moon.position.set(-38, 46, -58);
    if (!s.planet) dome.add(moon);
  }
  if (s.planet) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(11, 32, 20), new THREE.MeshBasicMaterial({ color: '#e08a4a', fog: false, toneMapped: false })), belt = new THREE.Mesh(new THREE.RingGeometry(15, 21, 48), new THREE.MeshBasicMaterial({ color: '#f3cf9a', side: THREE.DoubleSide, transparent: true, opacity: 0.7, fog: false, toneMapped: false }));
    ball.position.set(-34, 40, -62); belt.position.copy(ball.position); belt.rotation.set(1.25, 0.35, 0);
    dome.add(ball, belt);
  }
  // Drawn first, from back to front, so everything else goes on top.
  dome.children.forEach((o, i) => { o.renderOrder = -20 + i; o.material.depthWrite = false; });
  scene.add(dome);
  scene.fog = new THREE.Fog(s.fog, far * 0.45, far);
  scene.background = new THREE.Color(s.fog);
  scene.environment = studioLight();
  const sun = new THREE.DirectionalLight(s.sun, 1.9), rim = new THREE.DirectionalLight('#bcd7ff', 0.5);
  sun.position.set(2.6, 5, 4.2); rim.position.set(-3, 3, -4);
  scene.add(sun, rim);
  // The light on the blocks is shared by all worlds: after showing another one, this one sets it again.
  const relight = () => { lighting.uDay.value = s.day; lighting.uSky.value.set(s.tint); };
  relight();
  const full = 0.35 + 0.65 * s.day;
  const bright = (k) => { scene.environmentIntensity = 0.85 * full * k; sun.intensity = 1.9 * full * k; rim.intensity = 0.5 * full * k; };
  bright(1);
  let flakes = null;
  if (s.fall) {
    const n = 260, p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) p[i] = Math.random() * 30 - 15;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: s.fall.color, size: 0.13, transparent: true, opacity: 0.9, fog: false }));
    flakes.frustumCulled = false;
    scene.add(flakes);
  }
  return {
    def: s, bright, relight,
    update(dt, camera) {
      clock.value += dt;
      dome.position.copy(camera.position);
      dome.scale.setScalar(Math.max(1, (far + 6) / 95));
      for (const o of dome.children) o.onUpdate?.(clock.value);
      if (!flakes) return;
      const p = flakes.geometry.attributes.position, c = camera.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i) + Math.sin(clock.value + i) * dt * 0.6, y = p.getY(i) - s.fall.speed * dt * (0.7 + (i % 5) * 0.15), z = p.getZ(i);
        const wrap = (v, m) => m + ((((v - m) + 15) % 30) + 30) % 30 - 15;
        p.setXYZ(i, wrap(x, c.x), wrap(y, c.y), wrap(z, c.z));
      }
      p.needsUpdate = true;
    },
    free() { clearAway(dome); if (flakes) clearAway(flakes); scene.remove(sun, rim); scene.fog = null; },
  };
}
