// What a game machine shows when you play it: make a game or a journey, get a surprise, or
// play one of yours. It opens over a game that is being played (see play.js), and
// the new game runs inside that one: leave it, and you are back at the machine.

import * as db from './db.js?v=15';
import { h, checkIcon, arrow, toast } from './ui.js?v=15';
import { LANDS } from './lands.js?v=15';
import { WINS } from './rules.js?v=15';
import { buildMachine } from './machine.js?v=15';
import { goodiePicture } from './goodies.js?v=15';
import { photograph } from './studio.js?v=15';
import { ENDS, LONGS } from './journey.js?v=15';
import { invent, everybody, titleFor, trailTitle, buildGame, buildJourney, keepGame, surprise, MOST_LANDS } from './newgame.js?v=15';
import { pop, unpop, nope, tada, makeNoise } from './sound.js?v=15';

/** How many games deep you can go. Every game on the way stays in the computer's memory. */
export const DEEPEST = 5;
const PLACES = [...Object.entries(LANDS).filter(([k]) => k !== 'field' && k !== 'sky').map(([k, l]) => [k, l.icon, l.label]), ['island', '🏝️', 'Big island']];
// The questions for a game and for a journey.
const GAME = ['hero', 'bads', 'pals', 'lands', 'win', 'name'], HIKE = ['hero', 'pals', 'end', 'long', 'foes', 'bads', 'name'];
const stepsOf = (plan) => (!plan.hike ? GAME : plan.calm ? HIKE.filter((k) => k !== 'bads') : HIKE);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let big = null;
const bigPicture = () => (big ||= photograph(buildMachine(), { size: 300, yaw: 0.35, pitch: 0.1 }).toDataURL());

/** Who is in the picture of a game. */
const starsOf = (cast) => cast.filter((c) => c.picture).slice(0, 3);

export class Arcade {
  /** play: the game being played, where the machine stands. */
  constructor(play) { this.play = play; this.urls = new Map(); this.menu(); }

  // ---------- pieces of the cards ----------

  put(...inside) { this.play.put('of-bag of-machine', h('div.bag.arcade', {}, ...inside)); }
  round(icon, label, fn) { return h('button.round', { title: label, 'aria-label': label, onclick: fn }, icon); }
  closer() { return this.round('✕', 'Close', () => this.close()); }
  /** The picture of a character. */
  face(c) {
    if (!c.picture) return '🙂';
    if (!this.urls.has(c)) this.urls.set(c, URL.createObjectURL(c.picture));
    return h('img', { src: this.urls.get(c), alt: '', draggable: false });
  }
  free() { for (const u of this.urls.values()) URL.revokeObjectURL(u); this.urls.clear(); this.gone = true; }
  /** Away from the machine, and on with the game. */
  close() { if (this.busy) return; this.free(); this.play.resume(); }
  /** Escape: one step back, or away from the machine. */
  back() { if (this.busy) return; if (this.undo) { unpop(); this.undo(); } else this.close(); }

  // ---------- what do you want to do? ----------

  menu() {
    this.undo = null;
    const { play } = this;
    if (play.depth >= DEEPEST) {
      this.put(h('header', {}, h('h2', {}, 'Game machine'), this.closer()), h('p.arcade-words', {}, h('span', {}, '😵‍💫'), `Wow! You are ${play.depth} games deep. This machine needs a rest. Go back out to play more.`));
      return;
    }
    const card = (icon, name, tip, fn) => h('button.scene-card', { onclick: () => { if (this.busy) return; pop(); fn(); } }, h('span', {}, icon), h('b', {}, name), h('em', {}, tip));
    this.put(h('header', {}, h('h2', {}, 'Game machine'), this.closer()),
      h('div.scene-cards.four', {},
        card('🛠️', 'Make a game', 'You choose what is in it', () => this.make()),
        card('🥾', 'Make a journey', 'Go on a big hike', () => this.make(true)),
        card('🎲', 'Surprise me!', 'The machine makes it all up', () => this.surprise()),
        card('🎮', 'Play one of mine', 'All your video games', () => this.mine())));
  }

  // ---------- make a game or a journey: one question after another ----------

  async make(hike = false) {
    this.busy = true;
    const all = await everybody(this.play.cast), games = await db.getGames();
    this.busy = false;
    if (this.gone) return;
    this.people = all; this.titles = games.map((g) => g.title);
    this.plan = { hero: null, bads: [], pals: [], lands: [], win: null, title: '', ...(hike ? { hike, end: null, long: null, calm: null } : {}) };
    this.ask(0);
  }

  ask(n) {
    this.step = n;
    this.undo = n ? () => this.ask(n - 1) : () => this.menu();
    const { plan } = this, { hike } = plan, steps = stepsOf(plan), what = steps[n], next = () => this.ask(n + 1);
    const ok = h('button.btn.btn-go', { onclick: () => { pop(); next(); } }, checkIcon(), 'Next');
    const top = (title) => h('header', {}, this.round(arrow('back'), 'Back', () => this.back()), h('h2', {}, title), h('div.arcade-dots', { 'aria-hidden': 'true' }, steps.map((_, i) => h('i' + (i === n ? '.on' : i < n ? '.past' : '')))), this.closer());
    const tile = (face, label, on, fn, extra) => h('button.tile' + (on ? '.on' : ''), { 'aria-label': label, 'aria-pressed': String(!!on), title: label, onclick: fn }, face, h('span.tile-name', {}, label), extra);
    /** The pictures of everybody, and a way to get somebody new. */
    const people = (role, left, isOn, pick, isNew) => h('div.bag-list', {}, h('div.tiles.grab', {},
      tile(h('span.tile-face', {}, '🎲'), 'Somebody new', false, async () => {
        if (this.busy) return;
        this.busy = true; makeNoise('take');
        const c = await invent(role, { taken: this.people.map((o) => o.name) });
        this.busy = false;
        if (this.gone) return;
        this.people.unshift(c); isNew(c); this.ask(n);
      }),
      left.map((c) => tile(this.face(c), c.name || 'No name yet', isOn(c), () => pick(c)))));
    const toggle = (list) => (c) => { const i = list.indexOf(c); if (i >= 0) { list.splice(i, 1); unpop(); } else { list.push(c); pop(); } const was = this.list?.scrollTop; this.ask(n); this.list.scrollTop = was; };
    if (what === 'hero') {
      ok.disabled = !plan.hero;
      const choose = (c) => { plan.hero = c; plan.bads = plan.bads.filter((o) => o !== c); plan.pals = plan.pals.filter((o) => o !== c); };
      this.put(top(hike ? 'Who goes hiking?' : 'Who is the hero?'), people('hero', this.people, (c) => plan.hero === c, (c) => { choose(c); pop(); next(); }, choose), ok);
    } else if (what === 'bads') {
      const choose = (c) => { toggle(plan.bads)(c); };
      this.put(top('Who are the bad guys?'), people('bad', this.people.filter((c) => c !== plan.hero && !plan.pals.includes(c)), (c) => plan.bads.includes(c), choose, (c) => plan.bads.push(c)), h('p.tip', {}, plan.bads.length ? 'You can pick more than one.' : hike ? 'Who is hiding beside the trail?' : 'Pick some, or nobody for a game without bad guys.'), ok);
      ok.disabled = hike && !plan.bads.length;
    } else if (what === 'pals') {
      this.put(top(hike ? 'Who comes along?' : 'Who are your friends?'), people('pal', this.people.filter((c) => c !== plan.hero && !plan.bads.includes(c)), (c) => plan.pals.includes(c), toggle(plan.pals), (c) => plan.pals.push(c)), h('p.tip', {}, 'They come along and help. Or pick nobody.'), ok);
    } else if (what === 'lands') {
      ok.disabled = !plan.lands.length;
      const choose = (k) => {
        const i = plan.lands.indexOf(k);
        if (i >= 0) { plan.lands.splice(i, 1); unpop(); } else if (k === 'island' || plan.lands[0] === 'island') { plan.lands = [k]; pop(); } else if (plan.lands.length >= MOST_LANDS) { nope(); return; } else { plan.lands.push(k); pop(); }
        this.ask(n);
      };
      const many = plan.lands.length;
      this.put(top('Where is it?'), h('div.bag-list', {}, h('div.land-cards', {}, PLACES.map(([k, icon, label]) => { const i = plan.lands.indexOf(k); return h('button.scene-card' + (i >= 0 ? '.on' : ''), { 'aria-pressed': String(i >= 0), onclick: () => choose(k) }, h('span', {}, icon), h('b', {}, label), i >= 0 && k !== 'island' && h('strong.land-n', {}, i + 1)); }))),
        h('p.tip', {}, plan.lands[0] === 'island' ? 'One big world to walk around in.' : many >= MOST_LANDS ? `Your game has ${many} levels. That is the most!` : many > 1 ? `Your game has ${many} levels.` : 'Pick more places to get more levels.'), ok);
    } else if (['end', 'long', 'foes'].includes(what)) {
      // A card for each answer. A touch goes on to the next question.
      const [title, now, list] = {
        end: ['What is at the end?', plan.end, [...Object.entries(ENDS).map(([k, e]) => [k, e.icon, e.label, e.tip]), ['surprise', '🎲', 'Surprise!', 'Nobody knows']]],
        long: ['How long is the hike?', plan.long, Object.entries(LONGS).map(([k, l]) => [k, l.icon, l.label, l.tip])],
        foes: ['Are there bad guys?', plan.calm === null ? null : plan.calm ? 'no' : 'yes', [['no', '🦋', 'Peaceful hike', 'Just walk and look around'], ['yes', '👹', 'Watch out!', 'Bad guys beside the trail']]],
      }[what];
      const pick = (k) => { if (what === 'foes') { plan.calm = k === 'no'; if (plan.calm) plan.bads = []; } else plan[what] = k; if (what === 'end') plan.title = ''; pop(); next(); };
      this.put(top(title), h('div.bag-list', {}, h('div.scene-cards' + (list.length === 2 ? '.two' : list.length === 5 ? '.five' : ''), {}, list.map(([k, icon, label, tip]) => h('button.scene-card' + (now === k ? '.on' : ''), { onclick: () => pick(k) }, h('span', {}, icon), h('b', {}, label), h('em', {}, tip))))));
    } else if (what === 'win') {
      const list = (plan.bads.length ? ['boss', 'flag', 'all'] : ['flag', 'all']).map((k) => [k, WINS[k]]), last = plan.bads.at(-1);
      this.put(top('How do you win?'), h('div.scene-cards' + (list.length < 3 ? '.two' : ''), {}, list.map(([k, [, label]]) => h('button.scene-card', { onclick: () => { plan.win = k; plan.title = ''; pop(); next(); } }, k === 'boss' ? h('span.win-face', {}, this.face(last), h('i', {}, '👑')) : h('span.win-face', {}, h('img', { src: goodiePicture(k === 'flag' ? 'flag' : 'coin'), alt: '' })), h('b', {}, label), h('em', {}, { boss: last?.name || '', flag: 'It is far away', all: 'All the coins' }[k])))));
    } else {
      const think = (not = this.titles) => (hike ? trailTitle(plan, not) : titleFor(plan, not));
      plan.title ||= think();
      const box = h('input.title-input', { type: 'text', maxLength: 40, value: plan.title, 'aria-label': hike ? 'The name of your journey' : 'The name of your game', autocomplete: 'off', spellcheck: false, oninput: () => { plan.title = box.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.back(); } } });
      const done = () => { if (this.busy) return; plan.title = box.value.trim() || think(); pop(); this.build(plan, 'make'); };
      this.put(top('What is it called?'), h('div.arcade-name', {}, box, h('button.round', { title: 'Another name', 'aria-label': 'Another name', onclick: () => { makeNoise('take'); plan.title = box.value = think([...this.titles, box.value]); } }, '🎲')),
        h('button.btn.btn-go.btn-big', { onclick: done }, checkIcon(), hike ? 'Make my journey!' : 'Make my game!'));
    }
    this.list = this.play.card.querySelector('.bag-list');
  }

  // ---------- the other two ----------

  async surprise() {
    this.working('The machine is thinking…');
    try {
      const [mine, games] = await Promise.all([everybody(this.play.cast), db.getGames()]);
      const plan = await surprise({ mine, titles: games.map((g) => g.title) });
      if (!this.gone) await this.build(plan, 'surprise');
    } catch (e) { this.failed(e); }
  }

  async mine() {
    this.busy = true;
    const games = (await db.getGames()).sort((a, b) => b.updated - a.updated), stack = this.play.stack;
    const list = (await Promise.all(games.map(async (g) => ({ g, cast: await db.getCast(g.id), levels: await db.getLevels(g.id) })))).filter((o) => o.levels.length && o.cast.length);
    this.busy = false;
    if (this.gone) return;
    this.undo = () => this.menu();
    this.put(h('header', {}, this.round(arrow('back'), 'Back', () => this.back()), h('h2', {}, 'Play one of mine'), this.closer()),
      h('div.bag-list', {}, h('div.posters.small', {}, list.map(({ g, cast, levels }) => {
        // An open world and a journey remember everything, so they can't be played inside themselves.
        const here = (g.kind === 'world' || levels.some((l) => l.journey)) && stack.includes(g.id), stars = starsOf(cast);
        return h('button.poster', { style: { '--c': g.color }, disabled: here, onclick: async () => { if (this.busy) return; pop(); this.busy = true; await this.enter({ game: g, cast, levels, saves: await db.getSaves(g.id) }, 'mine'); } },
          h('span.poster-stars.n' + stars.length, {}, stars.length ? stars.map((c) => this.face(c)) : '🎮'), h('span.poster-title', {}, g.journey && '🥾 ', g.title, here && h('em', {}, 'You are in it now')));
      }))));
  }

  // ---------- making it ----------

  working(words) {
    this.busy = true; this.undo = null;
    this.put(h('div.arcade-work', {}, h('img', { src: bigPicture(), alt: '' }), h('h2', {}, words), h('div.arcade-bar', {}, h('i'))));
  }
  async build(plan, how) {
    this.working(plan.end ? 'Making your journey…' : 'Making your game…');
    makeNoise('magic');
    try {
      await wait(60);
      const [made] = await Promise.all([plan.end ? buildJourney(plan) : buildGame(plan), wait(1100)]);
      // Gone home in the meantime: nobody has seen this game, so don't keep it.
      if (this.gone) return;
      await keepGame(made);
      if (this.gone) { await db.deleteGame(made.game.id); return; }
      tada();
      await this.enter(made, how);
    } catch (e) { this.failed(e); }
  }
  failed(e) {
    console.error(e);
    if (this.gone) return;
    this.busy = false; nope(); toast('Oh no, the machine got stuck. Is this computer full?'); this.menu();
  }
  async enter(pieces, how) { const { play } = this; this.free(); await play.enter(pieces, how); }
}

/** After a surprise: is it a keeper? Back at the machine afterwards. */
export function askKeep(play, { game, cast }) {
  const arcade = new Arcade(play), stars = starsOf(cast);
  const after = (words) => { toast(words); arcade.menu(); };
  arcade.undo = () => arcade.menu();
  arcade.put(h('header', {}, h('h2', {}, `Do you want to keep this ${game.journey ? 'journey' : 'game'}?`)),
    h('div.arcade-keep', {}, h('div.poster', { style: { '--c': game.color } }, h('span.poster-stars.n' + stars.length, {}, stars.map((c) => arcade.face(c))), h('span.poster-title', {}, game.title)),
      h('div.play-buttons', {},
        h('button.btn.btn-go.btn-big', { onclick: () => { tada(); after('It is in My video games now!'); } }, checkIcon(), 'Keep it'),
        h('button.btn.btn-soft', { onclick: async () => { unpop(); arcade.busy = true; await db.deleteGame(game.id); arcade.busy = false; if (!arcade.gone) after('It is gone.'); } }, '🗑️ Throw it away'))));
  return arcade;
}
