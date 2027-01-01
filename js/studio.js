// The 3D picture behind the buttons: one renderer shared by every screen.
// A screen gives it a view: { scene, camera, update(dt), resize(w, h), box(w, h) }.
// after() runs when a picture was just drawn. box is for a view that fills only part of the window: it returns { x, y, w, h }.

import * as THREE from 'three';

let renderer = null, view = null, running = false, last = 0, softLight = null;

export function getRenderer() {
  if (renderer) return renderer;
  const canvas = document.getElementById('view');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  window.addEventListener('resize', fit);
  // If the graphics chip drops the picture (it happens when a laptop sleeps), start this screen again.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 300); });
  return renderer;
}

/** Soft light from all around, so shiny things have something to reflect. */
export function studioLight() {
  if (softLight) return softLight;
  const room = new THREE.Scene();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 7, 10), new THREE.MeshBasicMaterial({ color: '#8d97a8', side: THREE.BackSide }));
  room.add(wall);
  const lamp = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  lamp('#ffffff', 7, 5, 3, 0, 3.3, 0.5);
  lamp('#fff0dc', 5, 2.4, 3.6, 4.4, 1, 3);
  lamp('#dcebff', 3.2, 2.4, 3.6, -4.4, 0.8, 2.4);
  lamp('#ffffff', 2, 4, 1.6, 0, 0.5, -4.6);
  const pm = new THREE.PMREMGenerator(getRenderer());
  softLight = pm.fromScene(room, 0.03).texture;
  pm.dispose();
  return softLight;
}

/** The usual lights: a warm lamp with shadows, and light from the sky. */
export function addLights(scene, { reach = 2.6, power = 2.15 } = {}) {
  scene.environment = studioLight();
  scene.environmentIntensity = 0.85;
  const key = new THREE.DirectionalLight('#fff1dd', power);
  key.position.set(2.6, 5, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach * 1.3, bottom: -reach * 0.7, near: 0.5, far: 14 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 5;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#bcd7ff', 0.7);
  rim.position.set(-3, 3, -4);
  scene.add(rim);
  return key;
}

/** Fits the picture to the window (or to the view's box). */
export function fit() {
  if (!renderer || !view) return;
  const box = view.box?.(window.innerWidth, window.innerHeight) || { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
  Object.assign(renderer.domElement.style, { left: box.x + 'px', top: box.y + 'px' });
  renderer.domElement.classList.toggle('framed', !!view.box);
  renderer.setSize(box.w, box.h);
  view.resize?.(box.w, box.h);
}

/** Throws away everything in a scene that nobody else uses. */
export function emptyOut(scene) {
  scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } });
}

export function setView(next) {
  // Shadows take a lot of memory on the graphics chip: give it back when a screen goes away.
  if (view?.scene && view.scene !== next?.scene) view.scene.traverse((o) => { if (o.isLight && o.shadow?.map) { o.shadow.map.dispose(); o.shadow.map = null; } });
  view = next;
  const canvas = document.getElementById('view');
  canvas.hidden = !next;
  if (next) {
    getRenderer();
    fit();
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
  }
}

/** Draws one picture, dt seconds after the last. */
export function frame(dt) {
  if (!view) return;
  view.update(dt);
  renderer.render(view.scene, view.camera);
  view.after?.();
}

// If the computer can't keep up, draw a less sharp picture, in steps. If that
// doesn't help (some laptops slow every page down to save power), go back.
let slow = 0, count = 0, before = 0, settled = false;
export function keepUp(ms) {
  if (settled || ms > 250) { slow = count = 0; return; }        // was hidden, or busy with something else
  slow += ms;
  if (++count < 50) return;
  const each = slow / count, ratio = renderer.getPixelRatio();
  slow = count = 0;
  if (before && each > before * 0.88) { settled = true; renderer.setPixelRatio(ratio / 0.8); fit(); return; }
  if (each > 38 && ratio > 0.6) { before = each; renderer.setPixelRatio(ratio * 0.8); fit(); } else before = 0;
}

function loop(now) {
  if (!view) { running = false; return; }
  keepUp(now - last);
  frame(Math.min(0.05, (now - last) / 1000));
  last = now;
  requestAnimationFrame(loop);
}

// ---------- little pictures ----------

/** What is on the screen right now, as a small picture w wide. */
export function snapshot(w) {
  renderer.render(view.scene, view.camera);
  const from = renderer.domElement, c = document.createElement('canvas');
  c.width = w; c.height = Math.round(w * from.height / from.width);
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(from, 0, 0, c.width, c.height);
  return c;
}

/** A picture of a scene through another camera than the one on the screen, as a canvas. */
export function takePhoto(scene, camera, w, h) {
  const r = getRenderer(), was = r.getSize(new THREE.Vector2()), ratio = r.getPixelRatio(), c = document.createElement('canvas');
  c.width = w; c.height = h;
  r.setPixelRatio(1); r.setSize(w, h, false);
  r.render(scene, camera);
  c.getContext('2d').drawImage(r.domElement, 0, 0);
  r.setPixelRatio(ratio); r.setSize(was.x, was.y, false);
  return c;
}

let booth = null;
/** A small see-through picture of an object, as a canvas. */
export function photograph(object, { size = 160, yaw = 0.45, pitch = 0.12, margin = 1.08 } = {}) {
  const r = getRenderer();
  if (!booth) {
    booth = { scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 40) };
    addLights(booth.scene).castShadow = false;
  }
  const { scene, camera } = booth;
  const home = object.parent;
  scene.add(object);
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const mid = box.getCenter(new THREE.Vector3());
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  camera.position.copy(mid).addScaledVector(dir, 12);
  camera.lookAt(mid);
  camera.updateMatrixWorld(true);
  // Frame the corners of the box as the camera sees them.
  let reach = 0.01;
  const p = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
    reach = Math.max(reach, Math.abs(p.x), Math.abs(p.y));
  }
  reach *= margin;
  Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  camera.updateProjectionMatrix();

  const was = r.getSize(new THREE.Vector2()), ratio = r.getPixelRatio();
  r.setPixelRatio(1);
  r.setSize(size, size, false);
  r.setClearColor(0, 0);
  r.render(scene, camera);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').drawImage(r.domElement, 0, 0);
  r.setPixelRatio(ratio);
  r.setSize(was.x, was.y, false);
  scene.remove(object);
  home?.add(object);
  if (view) r.render(view.scene, view.camera);          // put the real picture back
  return c;
}
