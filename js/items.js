// The things in a level while it is being built: everybody and everything stands
// still, can be tapped, and shows what it will do in the game.

import * as THREE from 'three';
import { makePuppet, bodyOf } from './mobs.js?v=15';
import { buildThing, weaponStand } from './game.js?v=15';
import { buildGoodie, finishFlag, startSign, mover } from './goodies.js?v=15';
import { buildSign } from './signs.js?v=15';
import { buildMachine } from './machine.js?v=15';
import { buildCritter } from './critters.js?v=15';
import { dispose } from './parts.js?v=15';
import { jobOf } from './rules.js?v=15';
import { canvas } from './build.js?v=15';

/** How big somebody will be in the game: bosses are giants, and friends you ride can carry you. */
export function scaleOf(t, c, puppet) {
  const job = jobOf(c);
  let k = (t.size || 1) * (t.boss && job.role === 'bad' ? 1.7 : 1);
  if (job.role === 'pal' && job.ride) { const { tall } = bodyOf(puppet, k); if (tall < 1.5) k *= 1.5 / tall; }
  return k;
}

const signs = {};
/** A little picture floating over somebody. */
function badge(text) {
  if (!signs[text]) { const t = new THREE.CanvasTexture(canvas(96, 96, (x) => { x.font = '74px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 48, 54); })); t.colorSpace = THREE.SRGBColorSpace; signs[text] = t; }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: signs[text], fog: false, toneMapped: false, depthWrite: false }));
  s.scale.setScalar(0.75);
  return s;
}

/** Everything about a thing except where it is: if that changes, it is built again. */
const looks = (t, c) => JSON.stringify({ ...t, x: 0, y: 0, z: 0, turn: 0, job: c ? c.job : 0 });

export class Item {
  /** t: the thing in the level. cast and paints: for characters. ghost: it isn't placed yet. */
  constructor(t, cast, paints, ghost = false) {
    this.t = t; this.ghost = ghost;
    this.data = t.type === 'char' ? cast.find((c) => c.id === t.char) : null;
    this.key = looks(t, this.data);
    this.object = new THREE.Group();
    this.box = new THREE.Box3();
    this.build(paints);
    this.place();
  }
  fits(t) { return this.key === looks(t, this.data); }

  build(paints) {
    const { t, data } = this, o = this.object, flat = { ...t, x: 0, y: 0, z: 0, turn: 0 };
    if (t.type === 'char') {
      if (!data) return;
      const p = this.puppet = makePuppet(data, paints), k = scaleOf(t, data, p), job = { ...jobOf(data), ...(t.how ? { how: t.how } : {}) };
      const { tall } = bodyOf(p, k);
      p.object.scale.multiplyScalar(k);
      if (job.fly) p.script.stance = 'soar';
      p.update(0.01);
      if (job.fly) p.object.position.y += 0.35;
      o.add(p.object);
      const sign = t.boss && job.role === 'bad' ? '👑' : job.role === 'bad' ? null : job.how === 'pet' ? '💛' : null;
      if (sign) { const b = badge(sign); b.position.y = tall + 0.55 + (job.fly ? 0.35 : 0); b.scale.setScalar(t.boss ? 1.2 : 0.6); o.add(b); }
    } else if (t.type === 'weapon') o.add(weaponStand(flat));
    else if (t.type === 'goodie') { const g = buildGoodie(t.style); g.scale.setScalar(t.size || 1); o.add(g); } else if (t.type === 'flag') o.add(finishFlag());
    else if (t.type === 'start') o.add(startSign());
    else if (t.type === 'thing') o.add(buildThing(flat));
    else if (t.type === 'sign') o.add(buildSign(flat, { hint: true }));
    else if (t.type === 'machine') o.add(buildMachine(flat));
    else if (t.type === 'critter') o.add(buildCritter(t.style, t.size || 1));
    else if (t.type === 'sight') { const b = badge('👀'); b.position.y = 1.2; b.scale.setScalar(1.1); o.add(b); } else if (t.type === 'mover') {
      o.add(mover(t));
      // Where it goes: a see-through copy at the other end, and dots on the way.
      const [x, y, z] = t.by || [0, 0, 0], far = Math.hypot(x, y, z);
      if (far) {
        const end = mover(t); end.position.set(x, y, z);
        end.traverse((m) => { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.4; } });
        o.add(end);
        for (let i = 1; i < far; i += 0.8) { const dot = new THREE.Mesh(DOT, DOTS); dot.position.set(x * i / far, y * i / far, z * i / far); o.add(dot); }
      }
    }
    o.traverse((m) => { m.castShadow = m.receiveShadow = false; });
  }

  place() {
    const { t } = this;
    this.object.position.set(t.x, t.y, t.z);
    this.object.rotation.y = t.type === 'mover' ? 0 : t.turn || 0;
    this.object.updateMatrixWorld(true);
    this.box.setFromObject(this.t.type === 'mover' ? this.object.children[0] : this.object);
  }

  free() { this.puppet?.free(); this.object.traverse((o) => { if (o.isSprite) o.material.dispose(); else if (this.t.type === 'start' || this.t.type === 'sign') o.material?.map?.dispose(); }); dispose(this.object); this.object.removeFromParent(); }
}
const DOT = new THREE.SphereGeometry(0.09, 8, 6), DOTS = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
DOT.userData.keep = true;
