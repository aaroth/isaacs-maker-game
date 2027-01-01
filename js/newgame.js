// What the game machine does inside: it makes up characters, and makes whole new
// journeys (see journey.js) and games out of a hero, bad guys, places and a way to win. Every game it makes can
// be won: what you need to reach is always somewhere you can walk to.

import * as db from './db.js?v=15';
import { Puppet, blankCharacter } from './puppet.js?v=15';
import { kindOf } from './bodies.js?v=15';
import { COLORS } from './controls.js?v=15';
import { POSTERS } from './home.js?v=15';
import { photograph } from './studio.js?v=15';
import { LANDS, makeLevel, makeIsland } from './lands.js?v=15';
import { ENDS, LONGS, makeJourney } from './journey.js?v=15';
import { World } from './world.js?v=15';
import { BLOCKS, ID, SOLID, LIQUID } from './blocks.js?v=15';
import { GOODIES } from './goodies.js?v=15';
import { jobOf, setJob } from './rules.js?v=15';
import { dice } from './build.js?v=15';
import { bodyOf } from './mobs.js?v=15';

const { floor, ceil, max, min, abs, hypot, atan2, round, PI } = Math;
export const luck = () => dice(floor(Math.random() * 2 ** 31));

// ---------- making up somebody new ----------

const NAMES = {
  monster: ['Grumble', 'Snarl', 'Gromp', 'Mungo', 'Furball', 'Grizzle', 'Zogg', 'Rumble', 'Snaggle', 'Growler', 'Morg', 'Thud'],
  robot: ['Zapper', 'Boltz', 'Clank', 'Beepo', 'Gizmo', 'Sprocket', 'Rusty', 'Tinbot', 'Buzzer', 'Gearz', 'Whirr', 'Robo'],
  blob: ['Gloop', 'Squish', 'Wobble', 'Jello', 'Splat', 'Slurpy', 'Bubbles', 'Oozy', 'Blurp', 'Slimo', 'Plop', 'Goo'],
  person: ['Zara', 'Max', 'Jinx', 'Rocky', 'Ziggy', 'Ruby', 'Ace', 'Pip', 'Milo', 'Nova', 'Dash', 'Skye'],
  animal: ['Patches', 'Biscuit', 'Pepper', 'Scout', 'Noodle', 'Waffles', 'Mittens', 'Coco', 'Peanut', 'Pickles', 'Muffin', 'Tiger'],
};
const FIRST = { hero: ['Super', 'Captain', 'Mighty', 'Brave', 'Turbo'], bad: ['King', 'Doctor', 'Evil', 'Mega', 'Sneaky', 'Big', 'Angry'], pal: ['Little', 'Happy', 'Fluffy', 'Sunny', 'Lucky'] };
const SKINS = ['#f2b98f', '#ffd9b8', '#c98a5b', '#8d5a34', '#5f3a22', '#e0a273'], HAIR = ['#2a2320', '#6b3a1c', '#f0c419', '#d9682b', '#ff4fa0', '#35b6f2', '#8fd129'];
const LOOKS = {
  hero: { body: ['person', 'person', 'person', 'robot', 'animal', 'monster', 'blob'], eye: ['round', 'cute', 'realblue', 'realbrown', 'realgreen', 'star', 'lashes'], mouth: ['smile', 'grin', 'laugh', 'smile'], hat: ['cap', 'cowboy', 'knight', 'viking', 'spikyhair', 'curlyhair', 'longhair', 'crown'], more: ['cape', 'cape', 'medal', 'badge', 'shades', 'wings', 'jetpack', 'bowtie', 'mask'], arm: ['sword', 'sword', 'spear', 'axe', 'laser', 'hammer', 'bow'] },
  bad: { body: ['monster', 'monster', 'robot', 'robot', 'blob', 'person', 'animal'], eye: ['angry', 'angry', 'fire', 'cat', 'alien', 'realdragon', 'realserious', 'sleepy', 'googly', 'x'], mouth: ['fangs', 'fangs', 'monster', 'grin', 'buck', 'straight'], hat: ['horns', 'horns', 'mohawk', 'spikyhair', 'antennae', 'viking', 'tophat', 'wizard', 'crown', 'knight'], more: ['batwings', 'spikes', 'cape', 'tail', 'mask', 'goatee', 'moustache', 'shades', 'longbeard'], arm: ['sword', 'axe', 'hammer', 'spear', 'trident', 'wand', 'bow', 'blaster'] },
  pal: { body: ['animal', 'animal', 'animal', 'blob', 'robot'], eye: ['cute', 'cute', 'round', 'googly', 'lashes', 'realbrown', 'star'], mouth: ['smile', 'laugh', 'grin', 'oh'], hat: ['party', 'cap', 'santa', 'halo', 'bunnyears', 'cowboy', 'crown', 'curlyhair'], more: ['bowtie', 'glasses', 'wings', 'cape', 'badge', 'medal'], arm: ['shield'] },
};
const NOSE = { person: ['button', 'person', 'person', 'clown', 'witch'], monster: ['button', 'pig', 'triangle', 'witch', 'carrot'], robot: ['bolt', 'triangle', 'button'], animal: ['dog', 'dog', 'pig', 'button'], blob: ['button', 'clown', 'carrot', 'long'] };

/** Mixes two colours. */
const mix = (a, b, k) => '#' + [1, 3, 5].map((i) => round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

/** Makes up a whole new character for a job: hero, bad or pal. taken: names that are used already. */
export async function invent(role, { rnd = luck(), taken = [] } = {}) {
  const look = LOOKS[role], c = blankCharacter('', db.uid()), body = c.body = rnd.pick(look.body);
  const bright = COLORS.slice(0, 11), main = rnd.pick(bright), other = rnd.pick(bright.filter((k) => k !== main)), skin = body !== 'person' ? null : role === 'bad' && rnd() < 0.5 ? rnd.pick(['#8fd129', '#b04fe0', '#35b6f2', '#9aa3ad']) : rnd.pick(SKINS);
  c.invented = true;
  c.shape = { size: role === 'pal' ? rnd.of(0.7, 1) : rnd.of(0.85, 1.2), tall: rnd.of(0.8, 1.3), wide: rnd.of(0.8, 1.3), head: rnd.of(0.9, 1.3) };
  const light = mix(main, '#ffffff', 0.45), dark = mix(main, '#000000', 0.4);
  const paint = {
    person: { head: skin, hand: skin, torso: main, arm: rnd() < 0.3 ? skin : main, leg: other, foot: dark },
    monster: { torso: main, arm: main, leg: main, hand: light, foot: light },
    robot: { head: mix(main, '#cfd8e2', 0.55), torso: main, arm: '#56697a', leg: '#56697a', hand: other, foot: other },
    animal: { torso: main, head: main, arm: main, leg: main, tail: main, snout: light, hand: light, foot: light, ear: dark },
    blob: { torso: main, arm: main, hand: main, foot: dark },
  }[body];
  const p = new Puppet();
  p.show(c);
  for (const name of p.parts.keys()) if (paint[kindOf(name)]) c.colors[name] = paint[kindOf(name)];
  const put = (kind, style, color = null) => { const s = p.spotFor(kind, style); c.items.push({ id: db.uid() + c.items.length, kind, style, color, size: 1, turn: 0, pair: !!s.pair, part: s.part, at: s.at }); };
  put('eye', body === 'robot' && rnd() < 0.5 ? 'robot' : rnd.pick(look.eye));
  if (rnd() < 0.7) put('nose', rnd.pick(NOSE[body]));
  put('mouth', body === 'robot' && rnd() < 0.5 ? 'robot' : rnd.pick(look.mouth));
  // Animals have ears already, so nothing with hair or more ears for them.
  const hats = body === 'animal' ? look.hat.filter((k) => !/hair|ears/.test(k)) : look.hat;
  if (rnd() < 0.8) { const hat = rnd.pick(hats); put('deco', hat, /hair|mohawk/.test(hat) ? rnd.pick(HAIR) : null); }
  if (rnd() < 0.65) put('deco', rnd.pick(look.more));
  if (body !== 'animal' && body !== 'blob') { if (rnd() < 0.55) c.shoes = { style: rnd.pick(['sneakers', 'boots', 'clown', 'moonboots']), color: null }; if (rnd() < 0.3) c.gloves = { style: rnd.pick(role === 'bad' ? ['claws', 'boxing', 'robot'] : ['cartoon', 'mittens', 'super']), color: null }; }
  if (role !== 'pal' && rnd() < (role === 'hero' ? 0.7 : 0.45)) c.weapons.R = { style: rnd.pick(look.arm), color: null };
  setJob(c, role === 'bad' ? { hearts: rnd() < 0.5 ? 2 : 3, how: 'chase', fly: rnd() < 0.12 } : role === 'pal' ? { how: 'pet', help: true } : {}, role);
  for (let i = 0; i < 12 && (!c.name || taken.includes(c.name)); i++) { const name = rnd.pick(NAMES[body]); c.name = rnd() < 0.6 ? `${rnd.pick(FIRST[role])} ${name}` : name; }
  p.show(c);
  // Heroes have to fit through doors and under trees.
  const { tall, r } = bodyOf(p, 1), fit = min(1.9 / tall, 0.45 / r);
  if (role === 'hero' && fit < 1) { c.shape.size *= fit; p.show(c); }
  p.still = true; p.pose();
  const pic = photograph(p.object, { size: 256, yaw: 0.3, pitch: 0.06, margin: 1.04 });
  p.free();
  c.picture = await new Promise((done) => pic.toBlob(done, 'image/png'));
  return c;
}

/** What a character looks like, to find copies of the same one in other games. */
const looks = (c) => JSON.stringify([c.name, c.body, c.shape, c.colors, c.items.map((i) => [i.kind, i.style, i.color, i.at]), c.shoes, c.gloves, c.weapons, c.suit, Object.entries(c.paint || {}).map(([k, b]) => k + b.size)]);
/** Everybody from all the movies and games, each one once: first the ones from this game, last the ones the machine made up. */
export async function everybody(first = []) {
  const homes = [...await db.getMovies(), ...await db.getGames()].sort((a, b) => b.updated - a.updated), all = [...first], seen = new Set();
  for (const cast of await Promise.all(homes.map((m) => db.getCast(m.id)))) all.push(...cast);
  const list = all.filter((c) => { const k = looks(c); if (!c.picture || seen.has(k)) return false; seen.add(k); return true; });
  return [...list.filter((c) => !c.invented || first.includes(c)), ...list.filter((c) => c.invented && !first.includes(c)).slice(0, 24)];
}

// ---------- names for games ----------

const PLACES = { battle: 'Arena', castle: 'Castle', jumps: 'Sky', forest: 'Forest', snow: 'Ice World', volcano: 'Volcano', space: 'Moon', town: 'Town', island: 'Island' };
/** Thinks up a name for a game. not: names that are used already. */
export function titleFor({ hero, bads = [], lands = [], win }, not = [], rnd = luck()) {
  const land = rnd.pick(lands), who = hero?.name, foe = (win === 'boss' ? bads.at(-1) : rnd.pick(bads))?.name, place = PLACES[land] || 'World', own = (n) => n + (/s$/.test(n) ? '’' : '’s');
  const list = [`The Big ${place}`, `Secret of the ${place}`, `Run to the ${place}!`, `${place} Party`];
  if (who) list.push(`${own(who)} ${place}`, `${who} and the ${place}`, `Go, ${who}, Go!`);
  if (foe) list.push(`${own(foe)} ${place}`, `Attack of ${foe}`, `Stop ${foe}!`, `Look Out for ${foe}!`);
  if (who && foe) list.push(`${who} vs ${foe}`, `${who} vs ${foe}`);
  if (win === 'all') list.push('The Coin Hunt', `Coins ${['space', 'island', 'volcano'].includes(land) ? 'on' : 'in'} the ${place}`);
  return newTitle(list, not, rnd);
}
/** One of the names from the list that isn't used yet, or else one with a number. */
function newTitle(list, not, rnd) {
  const free = list.filter((t) => !not.includes(t) && t.length <= 40), t = rnd.pick(free.length ? free : list);
  if (!not.includes(t)) return t;
  for (let n = 2; ; n++) if (!not.includes(`${t} ${n}`)) return `${t} ${n}`;
}
const TRAILS = {
  peak: ['The Trail to the Top', 'The Big Mountain Hike', 'Up, Up, Up!', 'To the Top of the World'], cave: ['The Treasure Trail', 'The Trail to the Treasure Cave', 'The Gold at the End', 'Hike to the Treasure'],
  lake: ['The Trail to Lake Camp', 'The Long Walk to the Lake', 'Over the Hills to the Lake', 'The Lake Camp Hike'], temple: ['The Trail to the Secret Temple', 'The Lost Temple', 'Secret of the Old Temple', 'The Temple Hike'],
  surprise: ['The Mystery Trail', 'Where Does It Go?', 'The Trail of Surprises', 'Nobody Knows the Way'],
};
/** Thinks up a name for a journey. */
export function trailTitle({ hero, pals = [], bads = [], end }, not = [], rnd = luck()) {
  const who = hero?.name, pal = pals[0]?.name, foe = rnd.pick(bads)?.name, own = (n) => n + (/s$/.test(n) ? '’' : '’s');
  const list = [...TRAILS[end] || TRAILS.surprise];
  if (who) list.push(`${own(who)} Big Hike`, `${who} Goes Hiking`);
  if (who && pal) list.push(`${who} and ${pal} Go Hiking`);
  if (foe) list.push(`Hike Past ${foe}!`);
  return newTitle(list, not, rnd);
}

// ---------- where you can walk ----------

const GROUND = new Set(['grass', 'dirt', 'sand', 'snow', 'moon', 'dark', 'gray', 'cobble', 'stone', 'planks', 'castle', 'ice'].map((k) => ID[k]));
/**
 * Everywhere you can get to on foot from a spot: steps(x, y, z) is how many steps away, or -1. list: all the spots, the near ones first.
 * tall, r: how big the walker is. things: what stands in the way besides the blocks.
 */
export function walks(world, start, { tall = 1.8, r = 0.35, things = [] } = {}) {
  const { w, d, h } = world, n = w * d, B = world.blocks, steps = new Int32Array(n * h).fill(-1), from = new Int32Array(n * h), list = [];
  const at = (x, y, z) => B[x + (z + y * d) * w], hurts = (id) => BLOCKS[id].hurts || BLOCKS[id].touch;
  const free = (x, y, z) => y >= h || (!SOLID[at(x, y, z)] && !hurts(at(x, y, z)));
  const high = max(2, min(4, ceil(tall))), shut = new Set(), around = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const t of things) if (['thing', 'machine', 'sign'].includes(t.type) && !['flower', 'campfire', 'ball', 'boat'].includes(t.style)) { const far = 0.5 + r + (['car', 'plane', 'rocket'].includes(t.style) ? 1.3 : 0.55) * (t.size || 1); for (let x = floor(t.x - far); x <= t.x + far; x++) for (let z = floor(t.z - far); z <= t.z + far; z++) if (hypot(x + 0.5 - t.x, z + 0.5 - t.z) < far) shut.add(x + z * w); }
  const head = (x, y, z, from) => { for (let i = from; i < high; i++) if (!free(x, y + i, z)) return false; return true; };
  const go = (x, y, z, was, i) => { const k = x + (z + y * d) * w; if (steps[k] >= 0) return; steps[k] = was; from[k] = i; list.push(k); };
  // Somewhere to stand: room for the whole body, and ground or the top of the water underneath.
  const stand = (x, y, z) => y > 0 && y < h && !shut.has(x + z * w) && head(x, y, z, 0) && (r < 0.48 || around.every(([a, b]) => x + a < 0 || z + b < 0 || x + a >= w || z + b >= d || head(x + a, y, z + b, 1))) && (LIQUID[at(x, y, z)] ? !(y + 1 < h && LIQUID[at(x, y + 1, z)]) : SOLID[at(x, y - 1, z)] && !hurts(at(x, y - 1, z)));
  const sx = floor(start.x), sz = floor(start.z);
  let sy = round(start.y);
  for (let i = 0; i < 4 && !stand(sx, sy, sz); i++) sy += i % 2 ? i + 1 : -i - 1;
  go(sx, max(1, min(h - 1, sy)), sz, 0, -1);
  for (let q = 0; q < list.length; q++) {
    const k = list[q], x = k % w, y = floor(k / n), z = floor(k / w) % d, far = steps[k] + 1;
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      if (nx < 1 || nz < 1 || nx >= w - 1 || nz >= d - 1) continue;
      for (let ny = y; ny <= y + 2; ny++) { if (ny > y && !free(x, ny + high - 1, z)) break; if (stand(nx, ny, nz)) { go(nx, ny, nz, far, k); break; } }
      // Off an edge: down to whatever is there.
      if (head(nx, y, nz, 0)) for (let ny = y - 1; ny > 0 && ny > y - 14 && free(nx, ny, nz); ny--) if (stand(nx, ny, nz)) { go(nx, ny, nz, far, k); break; }
    }
  }
  const where = (k) => ({ x: k % w, y: floor(k / n), z: floor(k / w) % d, far: steps[k] });
  return {
    list, where,
    steps: (x, y, z) => (world.inside(floor(x), floor(y), floor(z)) ? steps[floor(x) + (floor(z) + floor(y) * d) * w] : -1),
    /** Can you get to a thing? It may float or lie a little beside where you stand. */
    reaches(t) { let best = -1; for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) for (let y = 1; y >= -2; y--) { const s = this.steps(t.x + a, round(t.y) + y, t.z + b); if (s >= 0 && (best < 0 || s < best)) best = s; } return best; },
    /** The way there from the start. */
    path(k) { const out = []; for (; k >= 0; k = from[k]) out.push(where(k)); return out.reverse(); },
  };
}
/** Is the ground level and open all around a spot, r blocks far? */
function roomy(world, x, y, z, r) {
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (!GROUND.has(world.at(x + a, y - 1, z + b))) return false; for (let c = 0; c < 4; c++) { const id = world.at(x + a, y + c, z + b); if (SOLID[id] || LIQUID[id] || BLOCKS[id].hurts) return false; } }
  return true;
}

// ---------- making a game ----------

const counts = (t) => t.type === 'goodie' && GOODIES[t.style]?.count;

/** Makes a ready-made level into one that is won one way: win is 'boss', 'flag' or 'all'. */
function aim(level, { win, title, goal, hero, bads, rnd }) {
  const { land, start } = level, world = World.unpack(level.blocks, level.w, level.h, level.d), things = level.things, walk = walks(world, start, { ...hero, things }), big = land === 'island';
  const near = (x, z, r) => things.some((t) => hypot(t.x - x, t.z - z) < r), add = (t) => things.push({ id: db.uid() + things.length, turn: 0, ...t });
  const drop = (test) => things.splice(0, things.length, ...things.filter((t) => !test(t)));
  const face = (x, z) => round(atan2(start.x - x, start.z - z) / (PI / 4)) * (PI / 4);
  /** A good spot for something important: far from the start, in the open, with room around it. */
  const away = (r) => {
    const reach = walk.list.map(walk.where), far = big ? 70 : reach.at(-1).far, ok = (p, k, room) => p.far >= far * k && p.far <= far && p.x > 3 && p.z > 3 && p.x < level.w - 4 && p.z < level.d - 4 && world.top(p.x, p.z) === p.y && roomy(world, p.x, p.y, p.z, room) && !near(p.x + 0.5, p.z + 0.5, 2.5);
    for (const [k, room] of [[0.75, r], [0.5, r], [0.5, 1], [0.25, 1], [0.1, 0]]) { const list = reach.filter((p) => ok(p, k, room)); if (list.length) return rnd.pick(list); }
    return reach[floor(reach.length * 0.8)];
  };
  let trail = null;
  const boss = () => things.find((t) => t.boss);
  if (win === 'boss') {
    const last = bads.at(-1).id, old = things.find((t) => t.type === 'flag'), there = boss();
    if (!there || walk.reaches(there) < 0) {
      const p = land === 'jumps' && old ? { x: old.x - 0.5, y: old.y, z: old.z - 0.5 } : away(2), spot = { x: p.x + 0.5, y: p.y, z: p.z + 0.5 };
      if (there) Object.assign(there, spot); else add({ type: 'char', char: last, boss: true, how: 'guard', ...spot });
      if (land !== 'jumps') trail = p;
    } else if (big) { const b = boss(); trail = { x: floor(b.x), y: round(b.y), z: floor(b.z) }; }
  } else for (const t of things) if (t.boss) t.boss = false;
  if (win === 'flag') { if (!things.some((t) => t.type === 'flag' && (land === 'jumps' || walk.reaches(t) >= 0))) { drop((t) => t.type === 'flag'); const p = away(1); add({ type: 'flag', x: p.x + 0.5, y: p.y, z: p.z + 0.5 }); trail = p; } } else drop((t) => t.type === 'flag');
  if (win === 'all') {
    // Only coins you can get to, and not too many on a big island.
    if (land !== 'jumps') { const far = new Map(things.filter(counts).map((t) => [t, walk.reaches(t)])), keep = [...far].filter(([, s]) => s >= 0).sort((a, b) => a[1] - b[1]).slice(0, big ? 15 : 99).map(([t]) => t); drop((t) => counts(t) && !keep.includes(t)); }
    const spots = walk.list.map(walk.where).filter((p) => p.far > 5 && p.far < 60 && world.top(p.x, p.z) === p.y && GROUND.has(world.at(p.x, p.y - 1, p.z)));
    for (let i = 0, have = things.filter(counts).length; i < 300 && have < 8 && spots.length; i++) { const p = rnd.pick(spots); if (near(p.x + 0.5, p.z + 0.5, 3)) continue; add({ type: 'goodie', style: 'coin', x: p.x + 0.5, y: p.y, z: p.z + 0.5 }); have++; }
  } else if (trail) {
    // A trail of coins shows the way.
    let k = -1, close = 1e9;
    for (const i of walk.list) { const p = walk.where(i), gap = hypot(p.x - trail.x, p.z - trail.z) + abs(p.y - trail.y) * 2; if (gap < close) { close = gap; k = i; } }
    const way = walk.path(k);
    for (let i = 7, n = 0; i < way.length - 2 && n < 26; i += 5) { const p = way[i]; if (LIQUID[world.at(p.x, p.y, p.z)] || near(p.x + 0.5, p.z + 0.5, 1.2)) continue; add({ type: 'goodie', style: 'coin', x: p.x + 0.5, y: p.y, z: p.z + 0.5 }); n++; }
  }
  level.win = { flag: win === 'flag', boss: win === 'boss', all: win === 'all' };
  // Beside the start: what this game is, and a game machine too, so games can go inside games inside games.
  const ahead = { x: Math.sin(start.turn || 0), z: Math.cos(start.turn || 0) }, side = { x: ahead.z, z: -ahead.x };
  const beside = (s, room = 1.5) => {
    let best = null, score = 1e9;
    // With room to walk around it, if there is such a spot, and not in front of the hero on the title card.
    for (let f = -1; f <= 7; f += 0.5) for (let a = 2; a <= 7; a += 0.5) {
      const x = floor(start.x + ahead.x * f + side.x * a * s) + 0.5, z = floor(start.z + ahead.z * f + side.z * a * s) + 0.5, y = world.top(x, z), cost = abs(f - 1) + abs(a - 3) * 1.5 + (atan2(a, f) < 1.1 ? 4 : 0) + abs(y - start.y) * 2 + (roomy(world, floor(x), round(y), floor(z), 1) ? 0 : 6);
      if (cost < score && y >= 1 && abs(y - start.y) < 2.5 && walk.steps(x, y, z) >= 0 && roomy(world, floor(x), round(y), floor(z), 0) && !near(x, z, room)) { score = cost; best = { x, y, z }; }
    }
    return best;
  };
  const one = rnd() < 0.5 ? 1 : -1, arcade = beside(one, 1.9) || beside(-one, 1.9);
  if (arcade) add({ type: 'machine', ...arcade, turn: face(arcade.x, arcade.z), color: rnd.pick(COLORS.slice(0, 11)) });
  const post = beside(-one) || beside(one);
  if (post) add({ type: 'sign', big: false, text: `${title}\n${goal}`, ...post, turn: face(post.x, post.z) });
  // Something to fight with, where the land has nothing.
  if (bads.length && !things.some((t) => t.type === 'weapon')) for (const [style, s] of [['sword', 1], ['bow', -1]]) { const p = beside(s) || beside(-s); if (p) add({ type: 'weapon', style, ...p }); }
  return level;
}

const GOALS = { boss: 'Beat the boss!', flag: 'Get to the flag!', all: 'Find all the coins!' };
/** How many places a game can have. */
export const MOST_LANDS = 5;
const breathe = () => new Promise((r) => setTimeout(r, 0));

/** Copies of the characters for a new game, each with its job. size: how big the hero is. */
function gather(id, { hero, pals, bads }, now) {
  const cast = [[hero, 'hero'], ...pals.map((c) => [c, 'pal']), ...bads.map((c) => [c, 'bad'])].map(([c, role], i) => {
    const copy = { ...structuredClone(c), id: db.uid() + i, movieId: id, created: now + i };
    setJob(copy, role === 'pal' && !c.job?.pal ? { how: 'pet' } : {}, role);
    return copy;
  });
  const p = new Puppet();
  p.show(cast[0]);
  const size = bodyOf(p, 1);
  p.free();
  return { cast, size };
}

/**
 * Makes a whole game: { game, cast, levels, saves }, ready to play. Nothing is saved yet.
 * hero, bads, pals: characters, which are copied. lands: keys of LANDS, or just 'island'.
 * win: one way for all levels, or a list with one for each. The last of the bads is the boss.
 */
export async function buildGame({ title, hero, bads = [], pals = [], lands, win, skies = [], color, rnd = luck() }) {
  const now = Date.now(), id = db.uid(), world = lands[0] === 'island';
  const { cast, size } = gather(id, { hero, pals, bads }, now), levels = [];
  for (const [i, land] of lands.entries()) {
    await breathe();
    const seed = floor(rnd() * 1e9), level = land === 'island' ? makeIsland({ cast, movieId: id, seed }) : makeLevel(land, { size: lands.length > 1 ? 'small' : 'medium', cast, movieId: id, order: i, seed }), way = [].concat(win)[i] || [].concat(win)[0];
    if (skies[i]) level.sky = skies[i];
    levels.push(aim(level, { win: way, title, goal: GOALS[way], hero: size, bads: cast.filter((c) => jobOf(c).role === 'bad'), rnd }));
  }
  const game = { id, title, color: color || rnd.pick(POSTERS), created: now, updated: now, kind: world ? 'world' : 'levels', ...(world ? { land: 'island' } : {}), creative: false, heroId: cast[0].id, made: true };
  return { game, cast, levels, saves: [] };
}
/**
 * Makes a journey, like buildGame makes a game. end: a key of ENDS, or 'surprise'. long: a key of LONGS.
 */
export async function buildJourney({ title, hero, bads = [], pals = [], end, long, color, rnd = luck() }) {
  const now = Date.now(), id = db.uid(), { cast, size } = gather(id, { hero, pals, bads }, now), secret = end === 'surprise';
  await breathe();
  const level = makeJourney({ end, long, cast, movieId: id, body: size, title, goal: secret ? 'Where does it go?' : 'Follow the trail!' }, rnd);
  if (secret) level.journey.secret = true;
  const game = { id, title, color: color || rnd.pick(POSTERS), created: now, updated: now, kind: 'levels', journey: true, creative: false, heroId: cast[0].id, made: true };
  return { game, cast, levels: [level], saves: [] };
}
/** Puts a new game on the shelf. */
export async function keepGame({ game, cast, levels }) {
  try { await Promise.all([...cast.map(db.putCharacter), ...levels.map(db.putLevel)]); await db.putGame(game); } catch (e) { await db.deleteGame(game.id).catch(() => {}); throw e; }
  db.keepForever();
}

/** A game or a journey nobody thought of: a plan for buildGame or buildJourney (then it has an end). mine: characters to choose from. */
export async function surprise({ mine = [], titles = [], rnd = luck() } = {}) {
  const role = (r) => mine.filter((c) => c.job?.role === r), taken = mine.map((c) => c.name), make = async (r) => { const c = await invent(r, { rnd, taken }); taken.push(c.name); return c; };
  const heroes = role('hero').length && rnd() < 0.75 ? role('hero') : mine, hero = heroes.length && rnd() < 0.75 ? rnd.pick(heroes) : await make('hero');
  const hike = rnd() < 0.3, bads = [], foes = role('bad').filter((c) => c !== hero);
  for (let i = 1 + floor(rnd() * 3); i > 1; i--) { const c = foes.length && rnd() < 0.6 ? foes.splice(floor(rnd() * foes.length), 1)[0] : await make('bad'); bads.push(c); }
  bads.splice(floor(rnd() * (bads.length + 1)), 0, await make('bad'));
  const friends = role('pal').filter((c) => c !== hero), pals = rnd() < 0.85 ? [friends.length && rnd() < 0.5 ? rnd.pick(friends) : await make('pal')] : [];
  if (hike) {
    const ends = Object.keys(ENDS), trail = { hero, bads: rnd() < 0.5 ? bads : [], pals, end: rnd.pick([...ends, ...ends, 'surprise']), long: rnd.pick(Object.keys(LONGS).slice(0, 2)), rnd };
    return { ...trail, title: trailTitle(trail, titles, rnd) };
  }
  const all = Object.keys(LANDS).filter((k) => k !== 'field' && k !== 'sky'), lands = [];
  if (rnd() < 0.08) lands.push('island'); else for (let n = 1 + floor(rnd() * 3); n > 0; n--) lands.push(...all.splice(floor(rnd() * all.length), 1));
  const win = lands.map(() => { const q = rnd(); return q < 0.45 ? 'boss' : q < 0.75 ? 'flag' : 'all'; });
  const skies = lands.map((k) => (!['volcano', 'space', 'snow'].includes(k) && rnd() < 0.35 ? rnd.pick(['sunset', 'night', 'spooky', 'candy']) : null));
  const plan = { hero, bads, pals, lands, win, skies, rnd };
  return { ...plan, title: titleFor({ ...plan, win: win.at(-1) }, titles, rnd) };
}
