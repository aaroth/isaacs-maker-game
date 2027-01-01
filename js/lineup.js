// The stage: after the check mark, the whole cast comes out and takes a bow.
// Then it is time to make scenes.

import * as THREE from 'three';
import { h } from './ui.js?v=10';
import { Puppet } from './puppet.js?v=10';
import { emptyOut, getRenderer, addLights, setView } from './studio.js?v=10';
import { pop } from './sound.js?v=10';

function curtain(width, height, folds, color) {
  const geo = new THREE.PlaneGeometry(width, height, folds * 10, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / width * folds * Math.PI * 2;
    p.setZ(i, Math.sin(u) * 0.11 + Math.sin(u * 0.37 + 1) * 0.05);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export class Lineup {
  constructor(movie, cast, { onBack, onNext }) {
    this.cast = cast;
    getRenderer();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1a0c14');
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
    this.element = h('div.lineup', {},
      h('div.lineup-title', {}, h('span', {}, 'The cast of'), h('h1', {}, movie.title)),
      h('div.lineup-bottom', {},
        h('p', {}, 'Great cast!'),
        h('div.confirm-buttons', {},
          h('button.btn.btn-soft.btn-big', { onclick: () => { pop(); onBack(); } }, 'Change my characters'),
          h('button.btn.btn-go.btn-big', { onclick: () => { pop(); onNext(); } }, '🎬 Make my scenes'))));
    this.time = 0;
  }

  async start() {
    this.puppets = [];
    await Promise.all(this.cast.map(async (c) => {
      const p = new Puppet();
      p.show(c);
      await p.loadPaint();
      this.puppets.push(p);
      p.order = this.cast.indexOf(c);
    }));
    this.puppets.sort((a, b) => a.order - b.order);
    // Side by side, with room for elbows. Big casts stand in two rows.
    const rows = this.puppets.length > 6 ? [this.puppets.filter((_, i) => i % 2 === 0), this.puppets.filter((_, i) => i % 2 === 1)] : [this.puppets];
    let wide = 0, tall = 0;
    rows.forEach((row, r) => {
      const boxes = row.map((p) => p.bounds());
      const total = boxes.reduce((s, b) => s + b.max.x - b.min.x + 0.18, -0.18);
      let x = -total / 2;
      row.forEach((p, i) => {
        const b = boxes[i];
        p.home = new THREE.Vector3(x - b.min.x, 0, r ? -1.5 : 0);
        x += b.max.x - b.min.x + 0.18;
        tall = Math.max(tall, b.max.y);
        this.scene.add(p.object);
      });
      wide = Math.max(wide, total);
    });
    this.wide = Math.max(2.4, wide); this.tall = Math.max(1.7, tall);
    this.puppets.forEach((p, i) => { p.object.position.copy(p.home); p.delay = 0.7 + i * 0.35; });
    this.buildStage();
    setView(this);
  }

  buildStage() {
    const W = this.wide * 1.5 + 5, H = this.tall + 2.6;
    addLights(this.scene, { reach: Math.max(2.8, this.wide * 0.75), power: 2.6 });
    this.scene.environmentIntensity = 0.42;
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
      x.fillStyle = ['#b9783f', '#c08047', '#b17039', '#bd7c42'][i * 3 % 4];
      x.fillRect(i * 64, 0, 64, 512);
      x.fillStyle = 'rgba(70,35,10,0.55)'; x.fillRect(i * 64, 0, 3, 512);
      x.fillRect(i * 64, (i * 197) % 512, 64, 3);
    }
    const wood = new THREE.CanvasTexture(c);
    wood.colorSpace = THREE.SRGBColorSpace;
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(W / 1.8, 3);
    wood.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, 6.4), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5 }));
    floor.position.set(0, -0.2, -0.6);
    floor.receiveShadow = true;
    const back = curtain(W, H + 2, Math.round(W * 1.5), '#8f1420');
    back.position.set(0, H / 2, -3);
    this.scene.add(floor, back);
    Object.assign(this, { floor, back, wood });
    this.drapes = [-1, 1].map((s) => {
      const d = curtain(W / 2, H + 2, Math.round(W * 1.1), '#c81f2d');
      d.position.set(s * W / 4, H / 2, 1.7);
      d.userData.side = s;
      this.scene.add(d);
      return d;
    });
    this.W = W;
  }

  resize(w, hgt) {
    this.camera.aspect = w / hgt;
    const tan = Math.tan(this.camera.fov * Math.PI / 360);
    const d = Math.max((this.tall * 1.75) / 2 / tan, (this.wide * 1.12) / 2 / tan / this.camera.aspect) + 0.6;
    this.camera.position.set(0, this.tall * 0.62, d);
    this.camera.lookAt(0, this.tall * 0.47, 0);
    this.camera.updateProjectionMatrix();
    // Reach past both sides of the screen, however wide it is.
    const half = (z) => tan * (d - z) * this.camera.aspect;
    this.back.scale.x = Math.max(1, half(-3) * 2.15 / this.W);
    this.floor.scale.x = Math.max(1, half(-3.8) * 2.15 / this.W);
    this.wood.repeat.x = this.W * this.floor.scale.x / 1.8;
    this.edge = half(1.7);
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    // The curtain opens.
    const k = Math.min(1, Math.max(0, (t - 0.25) / 1.5)), open = k * k * (3 - 2 * k);
    for (const d of this.drapes) {
      const shut = Math.max(1, this.edge * 2.1 / this.W), wide = shut + (Math.max(0.2, this.edge * 0.6 / this.W) - shut) * open;
      d.scale.x = wide;
      // From meeting in the middle, to hanging at the sides.
      d.position.x = d.userData.side * (this.W / 4 * wide + open * this.edge * 0.86);
    }
    this.puppets.forEach((p, i) => {
      if (t > p.delay + 0.9 && !p.greeted) { p.greeted = true; p.play(i % 2 ? 'jump' : 'wave'); }
      if (p.greeted && !p.act && Math.random() < dt * 0.12) p.play(['wave', 'jump', 'talk'][Math.floor(Math.random() * 3)]);
      p.update(dt);
    });
  }

  close() { for (const p of this.puppets || []) { p.object.removeFromParent(); p.free(); } emptyOut(this.scene); }
}
