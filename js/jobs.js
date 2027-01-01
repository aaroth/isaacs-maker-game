// Who does what in a game: after the check mark, every character gets a job.
// One is the hero, and the others are bad guys or friends.

import * as THREE from 'three';
import * as db from './db.js?v=15';
import { h, checkIcon, toast } from './ui.js?v=15';
import { Puppet } from './puppet.js?v=15';
import { emptyOut, getRenderer, addLights, setView } from './studio.js?v=15';
import { slider } from './controls.js?v=15';
import { flip } from './games.js?v=15';
import { BUILDS } from './builds.js?v=15';
import { MAKES } from './crew.js?v=15';
import { ROLES, HOWS, FRIENDS, jobOf, setJob, giveJobs } from './rules.js?v=15';
import { pop, tada, nope } from './sound.js?v=15';

const LOOKS = { hero: ['#8fd0f5', '#63b34a'], bad: ['#8a6fc0', '#4d4560'], pal: ['#ffe3a1', '#7cc85a'] };
const SPEEDS = ['🐢', '🐇', 0.5, 1.8];

/** The settings of one character, as buttons and sliders. change(what) is called after each change. */
export function jobControls(c, change) {
  const job = jobOf(c), set = (what) => { setJob(c, what); change(what); };
  const hearts = (most) => {
    const show = h('b.count', {}, job.hearts), step = (by) => () => { const n = Math.max(1, Math.min(most, jobOf(c).hearts + by)); if (n === jobOf(c).hearts) { nope(); return; } pop(); show.textContent = n; set({ hearts: n }); };
    return h('div.stepper', {}, h('span', {}, '❤️ Hearts'), h('button', { 'aria-label': 'Fewer hearts', onclick: step(-1) }, '−'), show, h('button', { 'aria-label': 'More hearts', onclick: step(1) }, '+'));
  };
  const chips = (list) => h('div.pick-row.wrap', {}, Object.entries(list).map(([k, [icon, label]]) => h('button.chip' + (job.how === k ? '.on' : ''), { 'aria-pressed': String(job.how === k), onclick: () => { pop(); set({ how: k }); change('again'); } }, `${icon} ${label}`)));
  const speed = slider('How fast', ...SPEEDS, job.speed, (v) => set({ speed: v }));
  // What a friend builds: as many as you like, or none, and then they think of something.
  const makes = () => {
    const made = job.make.filter((k) => MAKES[k]), one = (icon, label, on, next) => h('button.make' + (on ? '.on' : ''), { 'aria-pressed': String(on), onclick: () => { pop(); set({ make: next }); change('again'); } }, h('span', {}, icon), label);
    return h('div.makes', {}, h('b', {}, 'What to build?'), h('div.make-list', {}, one('🎲', 'Anything', !made.length, []),
      Object.keys(MAKES).map((k) => one(BUILDS[k].icon, BUILDS[k].label, made.includes(k), made.includes(k) ? made.filter((o) => o !== k) : [...made, k]))));
  };
  if (job.role === 'hero') return [hearts(10), flip('🕊️', 'Can fly', job.fly, (on) => set({ fly: on }), 'Press jump two times'), speed, slider('How high you jump', '⬇️', '⬆️', 0.6, 2.4, job.jump, (v) => set({ jump: v }))];
  if (job.role === 'bad') return [chips(HOWS), flip('⚔️', 'Hits up close', job.hit, (on) => set({ hit: on })), flip('🏹', 'Shoots or throws', job.shoot, (on) => set({ shoot: on })), flip('🕊️', 'Can fly', job.fly, (on) => set({ fly: on })), hearts(12), speed, slider('How strong', '🪶', '💪', 0.5, 3, job.power, (v) => set({ power: v }))];
  return [chips(FRIENDS), flip('⚔️', 'Helps you fight', job.help, (on) => set({ help: on })), flip('🔨', 'Builds and fixes stuff', job.build, (on) => { set({ build: on }); change('again'); }), ...(job.build ? [makes()] : []), flip('🐴', 'You can ride it', job.ride, (on) => set({ ride: on })), flip('🕊️', 'Can fly', job.fly, (on) => set({ fly: on })), speed];
}

export class Jobs {
  constructor(game, cast, { onBack, onDone, onHome }) {
    Object.assign(this, { game, cast });
    getRenderer();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    addLights(this.scene);
    this.scene.background = new THREE.Color(LOOKS.hero[0]);
    this.ground = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.5, 0.35, 48), new THREE.MeshStandardMaterial({ color: LOOKS.hero[1], roughness: 0.95 }));
    this.ground.position.y = -0.175; this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.time = 0; this.tall = 1.8; this.puppets = new Map();
    this.castBox = h('div.cast');
    this.panel = h('aside.panel.jobs-panel');
    this.plate = h('div.job-plate');
    const done = h('button.done', { title: 'Everyone has a job', 'aria-label': 'Everyone has a job', onclick: async () => {
      if (!cast.some((c) => jobOf(c).role === 'hero')) { nope(); toast('Somebody has to be the hero!'); return; }
      done.disabled = true;
      await this.save();
      tada(); onDone();
    } }, checkIcon());
    this.element = h('div.maker', {},
      h('header.maker-top', {}, h('button.round', { title: 'Back to my games', 'aria-label': 'Back to my games', onclick: async () => { await this.save(); onHome(); } }, '🏠'), this.castBox,
        h('button.btn.btn-soft', { onclick: async () => { pop(); await this.save(); onBack(); } }, '✏️ Change characters'), done),
      this.panel, h('footer.maker-bottom.jobs-bottom', {}, this.plate));
  }

  async start() {
    const fresh = giveJobs(this.cast);
    await Promise.all(fresh.map((c) => db.putCharacter(c)));
    setView(this);
    await this.choose(this.cast.find((c) => jobOf(c).role === 'hero') || this.cast[0]);
  }

  async choose(c) {
    this.data = c;
    if (this.puppet) this.scene.remove(this.puppet.object);
    let p = this.puppets.get(c.id);
    if (!p) {
      p = new Puppet(); p.show(c);
      p.script = { walk: 0, stride: 0, act: null, mouth: 0 };
      this.puppets.set(c.id, p);
      p.loadPaint().catch(() => {});
    }
    this.puppet = p; this.scene.add(p.object);
    this.high = Math.max(1.5, p.bounds().max.y);
    this.up = 0;
    this.show();
  }

  act(name, dur) { if (this.puppet) this.puppet.script.act = { name, t: 0, dur, rate: 1, side: 'R' }; }

  async save() { clearTimeout(this.timer); const list = [...(this.dirty || [])]; this.dirty = new Set(); await Promise.all(list.map((c) => db.putCharacter(c))); if (list.length) { this.game.updated = Date.now(); await db.putGame(this.game); } }
  touch(c) { (this.dirty ||= new Set()).add(c); clearTimeout(this.timer); this.timer = setTimeout(() => this.save(), 700); }

  setRole(role) {
    const c = this.data;
    pop();
    // There can be more than one hero: then you choose who to play.
    setJob(c, {}, role);
    this.touch(c);
    this.act(role === 'bad' ? 'punch' : role === 'hero' ? 'cheer' : 'wave', role === 'bad' ? 0.6 : 2.2);
    this.show();
  }

  show() {
    const c = this.data, job = jobOf(c), [sky, ground] = LOOKS[job.role];
    this.scene.background.set(sky); this.ground.material.color.set(ground);
    for (const u of this.urls || []) URL.revokeObjectURL(u);
    this.urls = [];
    this.castBox.replaceChildren(...this.cast.map((o) => {
      let pic = '🙂';
      if (o.picture) { const u = URL.createObjectURL(o.picture); this.urls.push(u); pic = h('img', { src: u, alt: '' }); }
      return h('button.cast-pic.with-job' + (o === c ? '.on' : ''), { title: o.name || 'No name yet', 'aria-label': `${o.name || 'No name yet'}, ${ROLES[jobOf(o).role].label}`, onclick: () => { if (o !== c) { pop(); this.choose(o); } } }, pic, h('span.job-badge', {}, ROLES[jobOf(o).role].icon));
    }));
    const top = this.panel.scrollTop;
    this.panel.replaceChildren(h('h2', {}, 'What is the job?'),
      h('div.tools.three.roles', {}, Object.entries(ROLES).map(([k, r]) => h('button.tool' + (job.role === k ? '.on' : ''), { 'aria-pressed': String(job.role === k), title: r.tip, onclick: () => this.setRole(k) }, h('span', {}, r.icon), r.label))),
      ...jobControls(c, (what) => { this.touch(c); if (what === 'again') this.show(); else if (what.jump) this.act('jump', 1.1); else if (what.hit || what.power) this.act('punch', 0.5); else if (what.shoot) this.act('punch', 0.55); else if (what.build) this.act('punch', 0.5); }));
    this.panel.scrollTop = top;
    const name = c.name || 'This one';
    this.plate.replaceChildren(h('b', {}, `${ROLES[job.role].icon} ${name}`), h('span', {}, job.role === 'hero' ? 'is the hero. You play this one!' : job.role === 'bad' ? 'is a bad guy.' : (job.how === 'pet' ? 'is your pet' : 'is a friend') + (job.build ? ' who builds and fixes stuff.' : '.')));
  }

  resize(w, hgt) { this.size = { w, h: hgt }; this.camera.aspect = w / hgt; this.camera.updateProjectionMatrix(); }

  update(dt) {
    this.time += dt;
    const p = this.puppet;
    if (!p) return;
    const job = jobOf(this.data), s = p.script;
    if (s.act && (s.act.t += dt) > s.act.dur) s.act = null;
    if (!s.act && Math.random() < dt * 0.25) this.act(job.role === 'bad' ? 'punch' : 'wave', job.role === 'bad' ? 0.6 : 2.2);
    this.up += ((job.fly ? 0.75 + Math.sin(this.time * 2) * 0.12 : 0) - this.up) * Math.min(1, dt * 4);
    s.stance = this.up > 0.25 ? 'soar' : null; s.soar = 0.3;
    p.object.position.y = this.up;
    p.object.rotation.y = Math.sin(this.time * 0.5) * 0.45;
    p.update(dt);
    // Leave room for the panel on the right.
    const { w, h: hgt } = this.size, side = w > 900 ? 300 : 244;
    this.tall += (this.high - this.tall) * Math.min(1, dt * 6);
    const d = Math.max((this.tall + 1.5) / 2 / Math.tan(this.camera.fov * Math.PI / 360), 5.4);
    this.camera.position.set(0, this.tall * 0.6 + 0.5, d);
    this.camera.lookAt(0, this.tall * 0.5, 0);
    this.camera.setViewOffset(w, hgt, side / 2, 0, w, hgt);
  }

  async close() { await this.save(); for (const u of this.urls || []) URL.revokeObjectURL(u); for (const p of this.puppets.values()) { p.object.removeFromParent(); p.free(); } this.puppets.clear(); emptyOut(this.scene); }
}
