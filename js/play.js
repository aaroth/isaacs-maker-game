// Playing a game: the title card (first or third person?), hearts and coins on
// the screen, the bag, pausing, winning and losing, and going on to the next level.
// At a game machine another game can be played inside this one, which waits.

import * as THREE from 'three';
import * as db from './db.js?v=14';
import { h, toast } from './ui.js?v=14';
import { setView } from './studio.js?v=14';
import { Game, loadPaints, freePaints, IDLE } from './game.js?v=14';
import { Pad } from './pad.js?v=14';
import { SIGN_COLOR, inkOn } from './signs.js?v=14';
import { BLOCKS, GROUPS, blocksIn, blockIcon } from './blocks.js?v=14';
import { SKIES } from './skies.js?v=14';
import { GOODIES, goodiePicture } from './goodies.js?v=14';
import { WEAPONS } from './parts.js?v=14';
import { pictureOf } from './controls.js?v=14';
import { flip } from './games.js?v=14';
import { Arcade, askKeep } from './arcade.js?v=14';
import { jobOf, POWERS, WINS, armName, isShooter } from './rules.js?v=14';
import { pop, tada, applause, startTune, soundOn, setSoundOn, makeNoise } from './sound.js?v=14';

const { min, max, hypot, sin, cos, ceil } = Math;
const KEYS = [['⬆️⬇️⬅️➡️', 'walk and turn'], ['W A S D', 'walk'], ['Space', 'jump'], ['F', 'hit or smash'], ['G', 'put a block'], ['E', 'get on, get off'], ['1 – 9', 'pick what to hold'], ['B', 'bag'], ['V', 'change the view'], ['P', 'pause']];
const itemPicture = (item) => (item.kind === 'block' ? blockIcon(item.id) : pictureOf('weapon', item.style));

export class Play {
  /**
   * only: the level to start with (its id), or nothing to start with the first.
   * inside: for a game started at a game machine in another game: { depth, stack, name (of the other game), touch, leave() }.
   */
  constructor(game, cast, levels, saves, { only, onBuild, onHome, inside = null }) {
    Object.assign(this, { game, cast, levels, onBuild, onHome, inside });
    this.depth = inside?.depth || 1; this.stack = [...(inside?.stack || []), game.id];
    this.open = game.kind === 'world';
    this.saves = saves;
    this.at = max(0, levels.findIndex((l) => l.id === only));
    this.heroes = cast.filter((c) => jobOf(c).role === 'hero');
    this.heroId = (this.heroes.find((c) => c.id === game.heroId) || this.heroes[0] || cast[0]).id;
    this.mode = 'title'; this.time = 0; this.dirty = true; this.carry = null;
    this.pad = new Pad({ onLock: (on) => { if (!on && this.mode === 'play' && !this.letting) this.pause(); this.letting = false; } });
    if (inside) this.pad.useTouch(inside.touch);
    this.element = this.buildScreen();
    this.onKey = (e) => {
      if (e.repeat || e.target.closest?.('input')) return;
      if (this.mode === 'paused' && ['KeyP', 'Escape'].includes(e.code) && performance.now() - this.pausedAt > 250) { e.preventDefault(); this.resume(); } else if (this.mode === 'bag' && ['KeyB', 'KeyP', 'Escape'].includes(e.code)) { e.preventDefault(); this.resume(); } else if (this.mode === 'machine' && e.code === 'Escape') { e.preventDefault(); this.arcade?.back(); }
    };
    this.onHide = () => { if (document.hidden && this.mode === 'play') this.pause(); };
    window.addEventListener('keydown', this.onKey);
    document.addEventListener('visibilitychange', this.onHide);
  }

  get level() { return this.levels[this.at]; }

  async start() {
    this.paints = await loadPaints(this.cast);
    if (this.closed) { freePaints(this.paints); return; }
    this.load();
    setView({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), update() {} });
    this.show();
    this.titleCard();
  }

  /** Makes the world of this level, ready to play. */
  load() {
    this.g?.free();
    const save = this.open && !this.fresh ? this.saves.find((s) => s.id === this.level.id) : null;
    this.g = new Game({ level: this.level, cast: this.cast, paints: this.paints, hero: this.heroId, creative: !!this.game.creative, open: this.open, save, carry: this.carry, view: this.game.view || 'third', tell: (what, more) => this.told(what, more) });
    this.g.prepare();
    this.dirty = true;
  }
  show() {
    const { g } = this;
    setView({ scene: g.scene, camera: g.camera, update: (dt) => this.update(dt), resize: (w, hgt) => { this.size = { w, h: hgt }; this.g.resize(w, hgt); this.frame(); } });
  }
  /** On the title card the hero stands above the buttons, so the picture moves up. */
  frame() { const cam = this.g.camera, { w, h: hgt } = this.size; if (this.mode === 'title') cam.setViewOffset(w, hgt, 0, hgt * 0.17, w, hgt); else cam.clearViewOffset(); }

  // ---------- every moment ----------

  update(dt) {
    const { g } = this;
    this.time += dt;
    if (this.mode === 'title') this.showOff(dt);
    else if (this.mode === 'play') {
      const inp = this.pad.read();
      if (inp.taps.has('pause')) { this.pause(); return; }
      if (inp.taps.has('bag')) { this.openBag(); return; }
      if (inp.taps.has('use') && g.state === 'on' && g.machineNear()) { this.playMachine(); return; }
      g.update(dt, inp);
      if (this.open && (this.sinceSave = (this.sinceSave || 0) + dt) > 20) this.save();
    } else if (this.mode === 'over') g.update(dt, IDLE);
    if (this.mode === 'over' && this.party && Math.random() < dt * 3.5) { const a = Math.random() * 6.28, r = 2 + Math.random() * 5; g.fx.confetti(g.hero.x + sin(a) * r, g.hero.y + 3 + Math.random() * 3, g.hero.z + cos(a) * r, 34, 4); }
    this.music(dt);
    this.showHud(dt);
  }

  /** Behind the title: the camera goes slowly around the hero. */
  showOff(dt) {
    const { g } = this, hero = g.hero, w = hero.walker, a = hero.yaw + sin(this.time * 0.16) * 0.9, far = 5.6 * max(0.8, hero.scale);
    hero.object.visible = true; hero.hand.visible = false;
    hero.puppet.script.act = null; hero.puppet.update(dt);
    const at = { x: w.x + sin(a) * far, y: w.y + w.tall * 1.1 + 0.7, z: w.z + cos(a) * far };
    const eye = new THREE.Vector3(w.x, w.y + w.tall * 0.8, w.z), back = new THREE.Vector3(at.x, at.y, at.z).sub(eye), long = back.length(), hit = g.world.ray(eye, back.normalize(), long + 0.3);
    g.camera.position.copy(eye).addScaledVector(back, hit ? max(1, hit.far - 0.3) : long);
    g.camera.lookAt(eye);
    g.world.refresh(3, hero);
    g.fx.update(dt);
    g.sky.update(dt, g.camera);
  }

  music(dt) {
    const fight = this.g.bosses.some((b) => b.alive && b.angry > 0), want = this.mode === 'play' && soundOn() ? (fight ? 'battle' : SKIES[this.level.sky]?.tune || 'happy') : null;
    if (want !== this.tuneName) { this.tune?.stop(); this.tuneName = want; this.tuneTime = 0; this.tune = want ? startTune(want, 0) : null; }
    this.tuneTime += dt;
    this.tune?.more(this.tuneTime);
  }

  // ---------- what the game tells us ----------

  told(what, more) {
    if (what === 'changed') this.dirty = true;
    else if (what === 'say') this.say(more);
    else if (what === 'hurt') { this.flash.classList.remove('go'); void this.flash.offsetWidth; this.flash.classList.add('go'); } else if (what === 'back') this.say('Back to the start!');
    else if (what === 'lost') this.lost();
    else if (what === 'win') this.won();
  }
  say(text, big = false) {
    clearTimeout(this.sayTimer);
    this.words.textContent = text; this.words.classList.toggle('big', big); this.words.hidden = false;
    this.words.style.animation = 'none'; void this.words.offsetWidth; this.words.style.animation = '';
    this.sayTimer = setTimeout(() => { this.words.hidden = true; }, big ? 2600 : 2200);
  }

  // ---------- on the screen ----------

  buildScreen() {
    const tool = (icon, label, fn) => h('button.round', { title: label, 'aria-label': label, onclick: (e) => { e.currentTarget.blur(); fn(); } }, icon);
    this.hearts = h('div.hearts', { role: 'img' });
    this.coins = h('div.hud-coins', {}, h('img', { alt: 'Coins' }), h('b', {}, '0'));
    this.goals = h('div.hud-goals');
    this.powers = h('div.hud-powers');
    this.bossName = h('b'); this.bossFill = h('i');
    this.boss = h('div.boss', { hidden: true }, this.bossName, h('div.boss-bar', {}, this.bossFill));
    this.words = h('div.words-big', { hidden: true, role: 'status' });
    this.hint = h('div.hud-hint', { hidden: true });
    this.reads = h('div.hud-sign', { hidden: true, role: 'status' });
    this.cross = h('div.cross', { 'aria-hidden': 'true' });
    this.bar = h('div.hotbar');
    this.flash = h('div.ouch-flash');
    this.viewBtn = tool('👁️', 'Change the view', () => { pop(); this.g.hero.setView(this.g.view === 'first' ? 'third' : 'first'); });
    this.hud = h('div.hud', { hidden: true },
      h('div.hud-left', {}, this.hearts, h('div.hud-row', {}, this.coins, this.goals), this.powers),
      h('div.hud-mid', {}, this.boss, this.reads, this.words),
      h('div.hud-right', {}, tool('🎒', 'Bag', () => this.openBag()), this.viewBtn, tool('⏸️', 'Pause', () => this.pause())),
      this.cross, this.hint, this.bar);
    this.card = h('div.play-card', { hidden: true });
    return h('div.play', {}, this.flash, this.hud, this.pad.element, this.card);
  }

  showHud(dt) {
    const { g } = this, hero = g.hero;
    if (this.hud.hidden) return;
    if (this.dirty) {
      this.dirty = false;
      this.hearts.setAttribute('aria-label', `${hero.hearts} hearts of ${hero.most}`);
      this.hearts.replaceChildren(...Array.from({ length: ceil(hero.most) }, (_, i) => h('i.heart' + (hero.hearts >= i + 1 ? '.full' : hero.hearts > i ? '.half' : ''))));
      if (!this.coins.firstChild.src) this.coins.firstChild.src = goodiePicture('coin');
      this.coins.lastChild.textContent = hero.coins;
      this.goals.replaceChildren(...g.goals.map((o) => h('span.goal' + (o.done ? '.reached' : ''), { title: WINS[o.what][1] }, WINS[o.what][0], o.words && h('b', {}, o.words), o.done && h('em', {}, '✓'))));
      this.bar.replaceChildren(...hero.slots.slice(0, 9).map((s, i) => h('button.slot' + (i === hero.slot ? '.on' : ''), { 'aria-label': s ? (s.kind === 'block' ? BLOCKS[s.id].label : armName(s.style)) : `Empty ${i + 1}`, onclick: (e) => { e.currentTarget.blur(); hero.pick(i); } }, s && h('img', { src: itemPicture(s), alt: '', draggable: false }), s?.kind === 'block' && !g.creative && h('b', {}, s.n), h('small', {}, i + 1))));
      this.viewBtn.textContent = g.view === 'first' ? '🧍' : '👁️';
    }
    if ((this.slowly = (this.slowly || 0) - dt) > 0) return;
    this.slowly = 0.2;
    this.cross.hidden = !(g.view === 'first' || isShooter(hero.style) || hero.held?.kind === 'block') || !!hero.ride || this.mode !== 'play';
    const list = Object.entries(hero.power);
    if (list.length || this.powers.childElementCount) this.powers.replaceChildren(...list.map(([k, left]) => h('span.power', { title: POWERS[k].say }, h('img', { src: goodiePicture(k), alt: GOODIES[k].label }), h('i', { style: { width: min(100, left / POWERS[k].secs * 100) + '%' } }))));
    const boss = g.bosses.filter((b) => b.alive && (b.angry > 0 || b.hearts < b.most) && hypot(b.x - hero.x, b.z - hero.z) < 40)[0];
    this.boss.hidden = !boss;
    if (boss) { this.bossName.textContent = `👑 ${boss.data.name || 'The boss'}`; this.bossFill.style.width = max(0, boss.hearts / boss.most * 100) + '%'; }
    const sign = this.mode === 'play' && g.state === 'on' ? g.signNear() : null;
    if (sign !== this.signWas) {
      this.signWas = sign; this.reads.hidden = !sign;
      if (sign) { this.reads.textContent = sign.text; this.reads.classList.toggle('long', sign.text.length > 45); Object.assign(this.reads.style, { background: sign.color || SIGN_COLOR, color: inkOn(sign.color) }); }
    }
    let hint = '';
    if (this.mode === 'play' && g.state === 'on') {
      if (hero.ride) hint = this.touchy ? '' : hero.ride.def?.flies && hero.ride.walker.ground ? (hero.ride.def.hides ? 'Space: take off   E: get off' : 'Go fast, then Space to fly   E: get off') : 'E: get off';
      else if (g.machineNear()) hint = this.touchy ? '✋ Play the machine' : 'E: play the machine';
      else { const r = g.ridesNear(hero).find((o) => hypot(o.x - hero.x, o.z - hero.z) - (o.walker?.r || 0.5) < 2.2 && Math.abs(o.y - hero.y) < 3); if (r && (!r.mob || (r.mob.hinted = (r.mob.hinted || 0) + 0.2) < 7)) hint = this.touchy ? '✋ Get on' : 'E: get on'; }
    }
    if (hint !== this.hintWas) { this.hintWas = hint; this.hint.textContent = hint; this.hint.hidden = !hint; }
  }
  get touchy() { return !this.pad.element.hidden; }

  // ---------- cards over the game ----------

  put(card, ...inside) { this.card.className = 'play-card ' + card; this.card.hidden = false; this.card.replaceChildren(...inside); }

  titleCard() {
    const many = this.levels.length > 1 && !this.open, save = this.open && this.saves.find((s) => s.id === this.level.id);
    this.mode = 'title';
    const card = (view, icon, name, tip) => h('button.scene-card', { onclick: (e) => this.begin(view, e) }, h('span', {}, icon), h('b', {}, name), h('em', {}, tip));
    const urls = [];
    this.put('title',
      this.inside ? h('div.play-back', {}, h('button.round', { title: 'Back to the machine', 'aria-label': 'Back to the machine', onclick: () => { pop(); this.inside.leave(); } }, '🚪'))
        : h('div.play-back', {}, h('button.round', { title: 'Back to building', 'aria-label': 'Back to building', onclick: () => { pop(); this.onBuild(this.level.id); } }, '🔨'), h('button.round', { title: 'All my games', 'aria-label': 'All my games', onclick: () => { pop(); this.onHome(); } }, '🏠')),
      h('div.play-title', {}, h('h1', {}, this.game.title), many && h('p', {}, this.levelName()), this.inside && h('p.play-inside', {}, `Inside ${this.inside.name}`)),
      h('div.play-choose', {},
        this.heroes.length > 1 && h('div.play-heroes', {}, h('b', {}, 'Who do you want to be?'), h('div.cast', {}, this.heroes.map((c) => {
          let pic = '🙂';
          if (c.picture) { const u = URL.createObjectURL(c.picture); urls.push(u); pic = h('img', { src: u, alt: '', onload: () => URL.revokeObjectURL(u) }); }
          return h('button.cast-pic' + (c.id === this.heroId ? '.on' : ''), { title: c.name, 'aria-label': c.name || 'No name yet', onclick: () => { if (c.id === this.heroId) return; pop(); this.heroId = this.game.heroId = c.id; this.load(); this.show(); this.titleCard(); } }, pic);
        }))),
        h('div.scene-cards.two', {}, card('first', '👁️', 'First person', 'See with your own eyes'), card('third', '🧍', 'Third person', 'See your hero')),
        flip('🧱', 'Creative mode', this.game.creative, (on) => { this.game.creative = on; this.load(); this.show(); db.putGame(this.game); }, 'All the blocks, and they never run out'),
        save && h('button.link', { onclick: () => { pop(); this.saves = this.saves.filter((s) => s !== save); db.deleteSave(save.id); this.load(); this.show(); this.titleCard(); } }, 'Start again from the beginning'),
        !this.touchy && h('div.keys', {}, KEYS.map(([k, what]) => h('span', {}, h('kbd', {}, k), what)))));
    this.hud.hidden = true;
    this.frame();
  }
  levelName() { const l = this.level; return `Level ${this.at + 1}${l.name ? ': ' + l.name : ''}`; }

  begin(view, e) {
    this.game.view = view;
    db.putGame(this.game);
    this.byMouse = e?.pointerType === 'mouse' && matchMedia('(pointer: fine)').matches;
    if (e?.pointerType === 'touch') this.pad.useTouch(true); else if (e?.pointerType) this.pad.useTouch(false);
    tada();
    // The pictures of the weapons, so they are ready when somebody picks one up.
    for (const t of this.level.things) if (t.type === 'weapon') pictureOf('weapon', t.style);
    this.g.hero.setView(view);
    this.g.hero.pitch = view === 'first' ? -0.05 : -0.32;
    this.go();
    this.say(this.levels.length > 1 && !this.open ? this.levelName() : this.goalWords(), true);
  }
  goalWords() { const w = this.g.wants; return w.boss ? 'Find the boss and win!' : w.flag ? 'Get to the flag!' : w.all ? 'Find all the coins!' : 'Have fun!'; }

  /** The game goes on. */
  go() {
    this.mode = 'play'; this.frame(); this.card.hidden = true; this.hud.hidden = false; this.dirty = true; this.slowly = 0;
    document.activeElement?.blur?.();
    this.pad.on = true; this.pad.letGo(); this.pad.read();
    if (this.byMouse) this.pad.grab();
  }
  stop() { this.pad.on = false; this.pad.letGo(); this.letting = !!document.pointerLockElement; this.pad.release(); }
  resume() { pop(); this.go(); }

  pause() {
    if (this.mode !== 'play') return;
    this.mode = 'paused'; this.pausedAt = performance.now(); this.stop();
    if (this.open) this.save();
    const sound = h('button.btn.btn-soft', { onclick: () => { setSoundOn(!soundOn()); sound.textContent = soundOn() ? '🔊 Sound on' : '🔇 Sound off'; pop(); } }, soundOn() ? '🔊 Sound on' : '🔇 Sound off');
    this.put('paused', h('h1', {}, 'Paused'),
      h('div.play-buttons', {},
        h('button.btn.btn-go.btn-big', { onclick: (e) => { this.byMouse = e.pointerType === 'mouse'; if (e.pointerType === 'touch') this.pad.useTouch(true); this.resume(); } }, '▶ Keep playing'),
        !this.open && h('button.btn.btn-soft', { onclick: () => { pop(); this.again(); } }, '🔄 Start the level again'),
        this.wayOut(),
        sound),
      !this.touchy && h('div.keys', {}, KEYS.map(([k, what]) => h('span', {}, h('kbd', {}, k), what))));
  }

  /** The way out: back to the machine this game was started at, or to building it. */
  wayOut(big = false) {
    return this.inside ? h('button.btn' + (big ? '.btn-go.btn-big' : '.btn-soft'), { onclick: () => { pop(); this.inside.leave(); } }, '🚪 Back to the machine') : h('button.btn.btn-soft', { onclick: () => { pop(); this.onBuild(this.level.id); } }, '🔨 Back to building');
  }

  again() { this.load(); this.show(); this.g.hero.setView(this.game.view); this.go(); }

  lost() {
    this.mode = 'over'; this.stop();
    const b = h('button.btn.btn-go.btn-big', { onclick: () => { pop(); this.again(); } }, '🔄 Try again');
    this.put('lost', h('h1', {}, 'Oh no!'), h('p', {}, 'You ran out of hearts.'), h('div.play-buttons', {}, b, this.wayOut()));
    setTimeout(() => b.focus(), 400);
  }

  won() {
    const last = this.open || this.at >= this.levels.length - 1, hero = this.g.hero;
    this.mode = 'over'; this.stop(); this.party = true;
    tada(); if (last) applause();
    if (this.open) this.save();
    const home = !!this.inside && last && !this.open, next = home ? this.wayOut(true) : h('button.btn.btn-go.btn-big', { onclick: () => {
      pop(); this.party = false;
      if (this.open) { this.go(); return; }
      if (last) { this.at = 0; this.carry = null; this.load(); this.show(); this.titleCard(); return; }
      // What you carry comes with you to the next level.
      this.carry = { slots: hero.slots.map((s) => (s ? { ...s } : null)), coins: hero.coins };
      this.at++; this.again(); this.say(this.levelName(), true);
    } }, this.open ? '▶ Keep playing' : last ? '🏠 Back to the title' : '▶ Next level');
    this.put('won', h('h1', {}, last && !this.open && this.levels.length > 1 ? 'You finished the game!' : 'You win!'),
      h('p.won-coins', {}, h('img', { src: goodiePicture('coin'), alt: 'Coins' }), h('b', {}, hero.coins)),
      h('div.play-buttons', {}, next, !this.open && h('button.btn.btn-soft', { onclick: () => { pop(); this.party = false; this.again(); } }, '🔄 Play it again'), !home && this.wayOut()));
    setTimeout(() => next.focus(), 900);
  }

  // ---------- the game machine ----------

  /** Up to the machine: what shall it do? */
  playMachine() {
    if (this.mode !== 'play') return;
    this.mode = 'machine'; this.stop(); pop();
    if (this.open) this.save();
    this.arcade = new Arcade(this);
  }
  /** Plays another game inside this one. This one waits, just as it is. how: 'make', 'surprise' or 'mine'. */
  async enter(pieces, how) {
    this.mode = 'away';
    this.tune?.stop(); this.tune = null; this.tuneName = null;
    const { game, cast, levels, saves } = pieces;
    const inner = this.inner = new this.constructor(game, cast, levels, saves, { inside: { depth: this.depth + 1, stack: this.stack, name: this.game.title, touch: this.touchy, leave: () => this.comeBack(how, pieces) } });
    this.element.after(inner.element); this.element.hidden = true;
    try { await inner.start(); } catch (e) { console.error(e); toast('Oh no, that game does not work.'); await this.comeBack('mine', pieces); }
  }
  /** Out of the other game, and on with this one where it was. */
  async comeBack(how, pieces) {
    const { inner } = this;
    if (!inner || this.coming) return;
    this.coming = true;
    const touchy = inner.touchy;
    try { await inner.close(); } catch (e) { console.error(e); }
    inner.element.remove(); this.inner = null; this.coming = false;
    if (this.closed) return;
    const { g } = this;
    this.element.hidden = false; this.pad.useTouch(touchy); this.byMouse = inner.byMouse ?? this.byMouse;
    g.sky.relight(); g.hero.sore = max(g.hero.sore, 1.6);        // nobody can hurt you in the first moment
    this.show();
    if (how === 'surprise') { this.mode = 'machine'; this.arcade = askKeep(this, pieces); return; }
    this.go();
    this.say(how === 'make' ? 'Your game is in My video games now!' : `Back in ${this.game.title}!`);
  }

  // ---------- the bag ----------

  openBag() {
    if (this.mode !== 'play') return;
    this.mode = 'bag'; this.stop(); pop();
    const { g } = this, hero = g.hero;
    const hold = (fn) => () => { fn(); makeNoise('take'); this.dirty = true; this.go(); };
    const tile = (src, label, fn, n) => h('button.tile', { 'aria-label': label, title: label, onclick: fn }, h('img', { src, alt: '', draggable: false }), n && h('b.tile-n', {}, n));
    const inside = h('div.bag-list');
    const close = h('button.round', { title: 'Close', 'aria-label': 'Close', onclick: () => this.resume() }, '✕');
    const mine = () => {
      const list = hero.slots.map((s, i) => [s, i]).filter(([s]) => s);
      return list.length ? h('div.tiles.grab', {}, list.map(([s, i]) => tile(itemPicture(s), s.kind === 'block' ? BLOCKS[s.id].label : armName(s.style), hold(() => hero.holdSlot(i)), s.kind === 'block' && !g.creative ? s.n : null))) : h('p.tip', {}, 'Your bag is empty. Smash some blocks, or find a weapon!');
    };
    if (!g.creative) { this.put('of-bag', h('div.bag', {}, h('header', {}, h('h2', {}, 'What do you want to hold?'), close), inside)); inside.append(mine()); return; }
    const groups = [...GROUPS, ['weapon', '⚔️', 'Weapons']], tabs = h('div.pick-row.wrap');
    const showGroup = (id) => {
      this.bagGroup = id;
      tabs.replaceChildren(...groups.map(([k, icon, label]) => h('button.chip' + (k === id ? '.on' : ''), { onclick: () => { pop(); showGroup(k); } }, `${icon} ${label}`)));
      inside.replaceChildren(h('div.tiles.grab', {}, id === 'weapon' ? Object.keys(WEAPONS).map((style) => tile(pictureOf('weapon', style), armName(style), hold(() => hero.grab({ kind: 'weapon', style, color: null }))))
        : blocksIn(id).map((b) => tile(blockIcon(b.id), b.label, hold(() => hero.grab({ kind: 'block', id: b.id, n: 1 }))))));
      inside.scrollTop = 0;
    };
    this.put('of-bag', h('div.bag', {}, h('header', {}, h('h2', {}, 'Pick anything!'), close), tabs, inside));
    showGroup(this.bagGroup || 'nature');
  }

  // ---------- open worlds: remembering ----------

  /** Saves how far you got, and the blocks that changed. */
  save() {
    this.sinceSave = 0;
    if (!this.open || this.mode === 'title') return this.saving;
    const { g, level } = this, now = { id: level.id, movieId: this.game.id, ...g.snapshot() };
    this.saves = [...this.saves.filter((s) => s.id !== level.id), now];
    const blocks = g.world.changed ? g.world.pack() : null;
    g.world.changed = false;
    if (blocks) level.blocks = blocks;
    this.saving = (this.saving || Promise.resolve()).then(async () => { await db.putSave(now); if (blocks) await db.putLevel(level); }).catch((e) => { console.error(e); this.say('This computer is full, so it did not save.'); });
    return this.saving;
  }

  async close() {
    this.closed = true;
    this.arcade?.free();
    if (this.inner) { const { inner } = this; try { await inner.close(); } catch (e) { console.error(e); } inner.element.remove(); }
    this.stop(); this.pad.close(); this.tune?.stop(); this.tune = null; clearTimeout(this.sayTimer);
    window.removeEventListener('keydown', this.onKey); document.removeEventListener('visibilitychange', this.onHide);
    const saved = this.open && this.g ? this.save() : null;
    setView(null);
    this.g?.free(); this.g = null;
    freePaints(this.paints);
    await saved;
  }
}
