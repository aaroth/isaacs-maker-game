// The sky above a world: its colours, how bright it is, clouds, stars and snow.

import * as THREE from 'three';
import { sky, clouds, dice, clearAway, clock } from './build.js?v=14';
import { lighting } from './world.js?v=14';
import { studioLight } from './studio.js?v=14';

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

/** Puts a sky around a scene. Returns { update(dt, camera), bright(k), relight(), free() }. far: how far you can see. */
export function hangSky(scene, name, far = 80) {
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
