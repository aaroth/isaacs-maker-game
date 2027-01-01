// Makes a journey: one long hike. First a winding trail is laid out, and then a
// world is built around it, with tricky places to cross, camps to rest at, things
// to spot, and something special at the end. What happens while you walk is in trek.js.
//
// A journey is a level with one more field:
//   journey: { end, long, trail: [x, y, z, x, y, z, ...] (a spot every three steps), camps: [{ x, y, z, turn, at }] }
// at: how far along the trail it is, from 0 to 1. Things to spot have type 'critter' (see critters.js) or 'sight'.

import * as THREE from 'three';
import { Land, noise } from './lands.js?v=15';
import { ID, SOLID, LIQUID } from './blocks.js?v=15';
import { stamp, sizeOf } from './builds.js?v=15';
import { CRITTERS } from './critters.js?v=15';
import { COLORS } from './controls.js?v=15';
import { walks } from './newgame.js?v=15';
import { uid } from './db.js?v=15';

const { floor, ceil, round, abs, min, max, hypot, sin, cos, atan2, sqrt, PI } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), soft = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };

/** What can be at the end of the trail. */
export const ENDS = {
  peak: { icon: '⛰️', label: 'Mountain top', tip: 'Up, up, up!', goal: 'Hike to the top!', sign: 'You made it\nto the top!' },
  cave: { icon: '💎', label: 'Treasure cave', tip: 'Gold and gems', goal: 'Find the treasure!', sign: 'You found\nthe treasure!' },
  lake: { icon: '🏕️', label: 'Lake camp', tip: 'Sleep by the water', goal: 'Hike to the lake!', sign: 'Welcome to\nLake Camp!' },
  temple: { icon: '🗿', label: 'Secret temple', tip: 'Very, very old', goal: 'Find the temple!', sign: 'The Secret\nTemple' },
};
/** How long a journey can be. rows: how often the trail goes across. The rest is how many there are of each thing. */
export const LONGS = {
  short: { icon: '🥾', label: 'Short', tip: 'About 3 minutes', w: 112, d: 112, rows: 5, tricky: 4, camps: 2, spots: 6, lands: 2, bads: 6 },
  medium: { icon: '🥾🥾', label: 'Medium', tip: 'About 5 minutes', w: 144, d: 144, rows: 7, tricky: 6, camps: 3, spots: 9, lands: 3, bads: 10 },
  long: { icon: '🥾🥾🥾', label: 'Long', tip: 'About 10 minutes', w: 176, d: 208, rows: 10, tricky: 9, camps: 5, spots: 14, lands: 5, bads: 17 },
};
/** Special places to spot, besides the animals. */
export const SIGHTS = {
  waterfall: { name: 'a waterfall', label: 'Waterfall', size: 9 }, crystals: { name: 'shiny crystals', label: 'Crystals', size: 4 },
  giantmushroom: { name: 'a giant mushroom', label: 'Giant mushroom', size: 8, lands: ['forest', 'mushroom', 'blossom'] }, bones: { name: 'dinosaur bones', label: 'Dinosaur bones', size: 10, lands: ['desert', 'pines'] },
  arch: { name: 'a stone arch', label: 'Stone arch', size: 10, lands: ['blossom', 'pines', 'desert', 'snow', 'forest'] }, hugetree: { name: 'a huge old tree', label: 'Huge old tree', size: 15, lands: ['forest', 'pines', 'autumn'] },
  ruin: { name: 'old ruins', label: 'Old ruins', size: 9, lands: ['forest', 'desert', 'blossom', 'mushroom'] }, oasis: { name: 'an oasis', label: 'Oasis', size: 9, lands: ['desert'] },
  icespikes: { name: 'ice towers', label: 'Ice towers', size: 10, lands: ['snow'] }, snowman: { name: 'a snowman', label: 'Snowman', size: 4, lands: ['snow'] },
  stones: { name: 'a stone circle', label: 'Stone circle', size: 9, lands: ['blossom', 'autumn', 'snow'] }, scarecrow: { name: 'a scarecrow', label: 'Scarecrow', size: 6, lands: ['autumn'] },
};

const SEA = 10, MARGIN = 14, FLOWERS = ['redflower', 'yellowflower', 'blueflower', 'tallgrass', 'tallgrass', 'tallgrass'];
// What the ground is made of in each land, what the trail is made of, how many trees there are (out of 1000 spots), and which plants.
const GROUNDS = {
  forest: { top: 'grass', path: 'dirt', trees: ['tree', 'tree', 'pinetree'], many: 70, plants: [...FLOWERS, 'mushroom'] },
  blossom: { top: 'grass', path: 'dirt', trees: ['pinktree', 'pinktree', 'tree'], many: 52, plants: FLOWERS },
  pines: { top: 'grass', path: 'dirt', trees: ['pinetree'], many: 74, plants: ['tallgrass', 'tallgrass', 'mushroom', 'blueflower'] },
  autumn: { top: 'grass', path: 'dirt', trees: ['tree'], many: 62, leaves: ['orange', 'yellow', 'red', 'orange'], plants: ['tallgrass', 'tallgrass', 'yellowflower', 'redflower'] },
  desert: { top: 'sand', under: 'sand', path: 'cobble', trees: ['cactus'], many: 15, plants: [] },
  snow: { top: 'snow', path: 'cobble', trees: ['pinetree'], many: 44, plants: [] },
  mushroom: { top: 'grass', path: 'sand', trees: ['toadstool'], many: 42, plants: ['mushroom', 'mushroom', 'mushroom', 'tallgrass', 'redflower'] },
};
// What a spot is taken up by.
const FREE = 0, TRAIL = 1, RIVER = 2, CANYON = 3, TUNNEL = 4, CLEAR = 5, PAD = 6, FALL = 7, CLIFF = 8, END = 9;
// How far each kind of stop reaches along the trail, to both sides of its middle.
const REACH = { river: 7, bridge: 11, cave: 15, cliff: 8, camp: 8, sight: 5, critter: 4 };

/** The trail: a spot for every step, going back and forth through the world from the front to the back. */
function layTrail(rnd, { w, d, rows }) {
  const at = [], gap = (d - 2 * MARGIN) / (rows - 1), wide = w - 2 * MARGIN, inset = gap * 0.42, n = max(4, round(wide / 15));
  for (let r = 0; r < rows; r++) {
    const z = d - MARGIN - r * gap, x0 = r ? inset : 0, x1 = r < rows - 1 ? wide - inset : wide;
    for (let i = 0; i <= n; i++) {
      // Straight where it starts and where it ends.
      const still = i === 0 || i === n || (r === 0 && i < 2) || (r === rows - 1 && i > n - 3), x = x0 + (x1 - x0) * i / n;
      at.push([MARGIN + (r % 2 ? wide - x : x), z + (still ? 0 : rnd.of(-0.17, 0.17) * gap)]);
    }
    if (r < rows - 1) at.push([MARGIN + (r % 2 ? 0 : wide), z - gap / 2]);
  }
  const line = new THREE.CatmullRomCurve3(at.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  line.arcLengthDivisions = at.length * 30;
  const many = floor(line.getLength()), flip = rnd() < 0.5;
  return line.getSpacedPoints(many).map((p) => ({ x: flip ? w - p.x : p.x, z: p.z }));
}

/** What there is on the way, in order: [{ kind, style }], with camps spread out and the other things mixed in between. */
function planStops(rnd, { tricky, camps, spots }) {
  const mix = (list) => { for (let i = list.length - 1; i > 0; i--) { const k = floor(rnd() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; } return list; };
  // All four kinds of tricky places before any comes again.
  const hard = []; while (hard.length < tricky) hard.push(...mix(['river', 'bridge', 'cave', 'cliff'])); hard.length = tricky;
  // The first river has a waterfall and the first cave has crystals: that makes two things to spot already.
  const look = spots - (hard.includes('river') ? 1 : 0) - (hard.includes('cave') ? 1 : 0), sights = max(1, round(look * 0.4)), eyes = mix([...Array(look - sights).fill('critter'), ...Array(sights).fill('sight')]);
  const stops = [], legs = camps + 1;
  for (let leg = 0, h = 0, e = 0; leg < legs; leg++) {
    const hs = hard.slice(h, h = round(tricky * (leg + 1) / legs)), es = eyes.slice(e, e = round(look * (leg + 1) / legs));
    // Something to see first, then something to do.
    while (hs.length || es.length) { if (es.length >= hs.length || !hs.length) stops.push({ kind: es.shift() }); if (hs.length) stops.push({ kind: hs.shift() }); }
    if (leg < camps) stops.push({ kind: 'camp' });
  }
  // Always something easy right before the end.
  const last = stops.findLastIndex((s) => s.kind === 'critter' || s.kind === 'sight');
  stops.push(...stops.splice(last, 1));
  return stops;
}

/**
 * Makes the level of a journey. end: from ENDS. long: from LONGS. body: how big the hero is, { tall, r }.
 * Gives null when it did not come out well. Then try again with another seed (see makeJourney).
 */
function tryJourney({ end, long, cast, movieId, body, title, goal, seed }) {
  const size = LONGS[long], high = end === 'peak' ? 64 : 54, l = new Land(size.w, high, size.d, cast, seed), { rnd, w, d, world } = l, P = layTrail(rnd, size), L = P.length - 1;
  const hills = noise(seed % 9973), bumps = noise(seed % 7919 + 3), wave = noise(seed % 6007 + 11), room = clamp(ceil(body.tall) + 1, 4, 7), half = max(1.6, body.r + 0.9);
  const way = P.map((_, i) => { const a = P[max(0, i - 2)], b = P[min(L, i + 2)], far = hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / far, z: (b.z - a.z) / far }; });
  const turnAt = (i) => atan2(way[i].x, way[i].z), beside = (i, out) => ({ x: P[i].x - way[i].z * out, z: P[i].z + way[i].x * out });

  // ---------- where everything goes along the trail ----------

  const START = 15, FINISH = L - 24, stops = planStops(rnd, size), each = (FINISH - START) / stops.length;
  stops.forEach((s, n) => {
    const a = START + n * each, r = REACH[s.kind];
    // In the straightest part of its stretch.
    let best = 1e9;
    for (let c = ceil(a + r + 1); c <= a + each - r - 1; c++) { const p = way[max(0, c - r)], q = way[min(L, c + r)], bend = 1 - (p.x * q.x + p.z * q.z) + abs(c - a - each / 2) * 0.004; if (bend < best) { best = bend; s.c = c; } }
    s.c ??= round(a + each / 2); s.r = r;
  });
  const near = (i, more = 0) => stops.find((s) => abs(i - s.c) <= s.r + more);
  // The lands, one after another.
  const pool = ['forest', 'blossom', 'pines', 'autumn', 'desert', 'mushroom', ...(end === 'peak' ? [] : ['snow'])], lands = [];
  const first = ['forest', 'blossom', 'pines', 'autumn'], last = { peak: 'snow', lake: rnd.pick(['pines', 'forest']), temple: rnd.pick(['forest', 'mushroom']), cave: rnd.pick(['pines', 'desert', 'autumn']) }[end];
  lands.push(rnd.pick(first.filter((k) => k !== last)));
  while (lands.length < size.lands - 1) lands.push(rnd.pick(pool.filter((k) => !lands.includes(k) && k !== last)));
  lands.push(last);
  const landAt = (i) => lands[clamp(floor((i - START / 2) / (L - START / 2) * lands.length), 0, lands.length - 1)];

  // ---------- how high the trail is ----------

  const top = high - 16, H = new Int16Array(L + 1), want = (i) => {
    const u = i / L, hill = wave(i / 42, 3, 2) * 4 * min(1, i / 30);
    return end === 'peak' ? 13 + 5 * u + 29 * soft((u - 0.3) / 0.7) + hill * (1 - u) : 14 + sin(u * PI) * 7 + hill;
  };
  const flats = stops.filter((s) => !['critter', 'sight', 'cliff'].includes(s.kind)), cliffs = stops.filter((s) => s.kind === 'cliff');
  for (let i = 0, y = 14, extra = 0; i <= L; i++) {
    const c = cliffs.find((s) => abs(i - s.c) <= s.r);
    extra = max(0, extra - 0.05);
    if (c) { if (i === c.c - c.r) { y = round(y); c.up = min(10, max(0, top - 2 - y)); } const k = i - (c.c - 5); if (k > 0 && k <= c.up) { y++; extra = max(extra, y - want(i)); } } else if (!flats.some((s) => abs(i - s.c) <= s.r) && i > 13 && i < L - 20) {
      // The lake is as low as the sea.
      const goal = end === 'lake' ? min(want(i) + extra, SEA + 1 + max(0, L - 24 - i) * 0.3) : want(i) + extra;
      y += clamp(goal - y, end === 'lake' && i > L - 90 ? -0.5 : -0.34, 0.34);
    } else if (i <= 13 || i >= L - 20) y = round(y); else if (flats.some((s) => i === s.c - s.r)) y = round(y);
    y = clamp(y, end === 'lake' && i > L - 60 ? SEA + 1 : SEA + 2, top);
    H[i] = round(y);
  }

  // ---------- which step of the trail each spot of the world is closest to ----------

  const N = w * d, near1 = new Int16Array(N).fill(-1), D = new Float32Array(N).fill(99), sumW = new Float32Array(N), sumH = new Float32Array(N), G = new Int16Array(N), W = new Int16Array(N), K = new Uint8Array(N), R = 15;
  for (let i = 0; i <= L; i++) for (let z = max(0, floor(P[i].z - R)); z <= min(d - 1, P[i].z + R); z++) for (let x = max(0, floor(P[i].x - R)); x <= min(w - 1, P[i].x + R); x++) {
    const far = hypot(x + 0.5 - P[i].x, z + 0.5 - P[i].z), n = x + z * w, k = 1 / (far * far + 0.5) ** 2;
    if (far > R) continue;
    if (far < D[n]) { D[n] = far; near1[n] = i; }
    sumW[n] += k; sumH[n] += k * H[i];
  }
  const cell = (x, z) => floor(x) + floor(z) * w, inside = (x, z) => x >= 0 && z >= 0 && x < w && z < d;
  /** Which side of the trail a spot is on, and how far out. */
  const out = (x, z, i) => (x + 0.5 - P[i].x) * -way[i].z + (z + 0.5 - P[i].z) * way[i].x;
  const E = P[L], finish = H[L];

  // Level ground for the things to see: on the side with the most room.
  const pads = [], taken = (x, z, r) => pads.some((p) => hypot(p.x - x, p.z - z) < p.r + r);
  for (const s of stops) {
    s.land = landAt(s.c);
    if (s.kind !== 'sight') continue;
    s.style = null;
  }
  const used = new Set(), pick = (list) => { const free = list.filter((k) => !used.has(k)), k = rnd.pick(free); if (k) used.add(k); return k; };
  const sightsIn = (land) => Object.keys(SIGHTS).filter((k) => SIGHTS[k].lands?.includes(land)), crittersIn = (land) => Object.keys(CRITTERS).filter((k) => CRITTERS[k].lands.includes(land));
  for (const s of stops) if (s.kind === 'sight') {
    s.style = pick(sightsIn(s.land));
    if (!s.style) { s.kind = 'critter'; continue; }
    if (s.style === 'arch') { s.pad = { ...P[s.c], r: 0 }; continue; }
    const r = s.style === 'snowman' || s.style === 'scarecrow' ? 2.5 : s.style === 'bones' ? 4.6 : 4;
    let best = -1;
    for (let c = s.c - 7; c <= s.c + 7; c++) for (const side of [1, -1]) for (const far of [half + r + 1.2, half + r + 2.6]) {
      const p = beside(c, side * far);
      if (p.x < r + 4 || p.z < r + 4 || p.x > w - r - 4 || p.z > d - r - 4 || taken(p.x, p.z, r + 2)) continue;
      let clear = 99; for (let x = floor(p.x - r); x <= p.x + r; x++) for (let z = floor(p.z - r); z <= p.z + r; z++) if (hypot(x + 0.5 - p.x, z + 0.5 - p.z) <= r) clear = min(clear, D[cell(x, z)]);
      const score = min(clear, half + 1.6) - abs(c - s.c) * 0.03 - far * 0.02;
      if (score > best) { best = score; s.pad = { ...p, r, y: H[c], side, i: c }; }
    }
    if (best < half + 0.6) { used.delete(s.style); s.style = null; s.kind = 'critter'; s.pad = null; continue; }
    pads.push(s.pad);
  }

  // ---------- how high the ground is everywhere ----------

  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const n = x + z * w, i = near1[n], far = D[n], edge = clamp((min(x, z, w - 1 - x, d - 1 - z) - 1) / 6, 0, 1), beach = SEA - 5;
    if (i < 0) { G[n] = beach; continue; }
    const mid = sumH[n] / sumW[n], ramp = soft((far - 2) / 5), lift = (2.2 + hills(x / 15, z / 15) * 5.5 + bumps(x / 6, z / 6, 2) * 1.4) * ramp;
    let y = mid + lift;
    y = beach + (y - beach) * soft(edge);
    G[n] = far <= half + 1 ? H[i] : clamp(round(y), 3, high - 8);
    if (far <= half) K[n] = TRAIL;
    const s = stops.find((o) => abs(i - o.c) <= (o.kind === 'river' ? 5 : o.kind === 'bridge' ? 6 : o.kind === 'cave' ? 12 : o.kind === 'camp' ? 7 : o.kind === 'cliff' ? 11 : -1)), o = s && i - s.c, side = s && out(x, z, i);
    if (s?.kind === 'camp' && far <= 9) { const k = soft((far - 7) / 2); G[n] = round(H[s.c] * (1 - k) + G[n] * k); if (far <= 8) K[n] = CLEAR; } else if (s?.kind === 'cliff') {
      // Low in front of the cliff, high behind it. The stairs go right through.
      if (far > half) { const k = soft((far - 9) / 4); G[n] = round(H[clamp(o < 0 ? s.c - 6 : s.c + 6, 0, L)] * (1 - k) + G[n] * k); }
      if (far <= 9) K[n] = far <= half ? CLIFF : K[n] || PAD;
    } else if (s?.kind === 'river') {
      s.side ??= 1;
      const wide = 4.3 * sqrt(max(0, 1 - (far / 10) ** 4));
      if (abs(o) <= wide) { K[n] = RIVER; G[n] = H[s.c] - 2; W[n] = H[s.c]; } else if (far > half && far < 9) G[n] = max(G[n], H[s.c]);
    } else if (s?.kind === 'bridge') { if (abs(o) <= 5.5 && far <= 11) { K[n] = CANYON; G[n] = max(2, H[s.c] - 13); W[n] = G[n] + 2; } } else if (s?.kind === 'cave') {
      if (far <= 10) { const roof = H[s.c] + room + 5 + round(bumps(x / 7, z / 7, 2) * 1.5) - round(max(0, far - 5) * 0.9); if (far > 3 || abs(o) < 12) G[n] = min(high - 3, max(G[n], roof)); K[n] = far <= max(2.4, body.r + 1.3) + (bumps(x / 3, z / 3, 1) > 0.25 ? 0.7 : 0) ? TUNNEL : PAD; }
    }
  }
  for (const p of pads) for (let z = max(0, floor(p.z - p.r - 3)); z <= min(d - 1, p.z + p.r + 3); z++) for (let x = max(0, floor(p.x - p.r - 3)); x <= min(w - 1, p.x + p.r + 3); x++) {
    const n = x + z * w, far = hypot(x + 0.5 - p.x, z + 0.5 - p.z);
    if (K[n] || far > p.r + 3) continue;
    G[n] = round(p.y + (G[n] - p.y) * soft((far - p.r) / 3)); if (far <= p.r + 1) K[n] = PAD;
  }
  // The start, and the end.
  const wideEnd = end === 'peak' ? 6.5 : end === 'lake' ? 12 : 10.5;
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const n = x + z * w, i = near1[n], far = hypot(x + 0.5 - E.x, z + 0.5 - E.z), ahead = (x + 0.5 - E.x) * way[L].x + (z + 0.5 - E.z) * way[L].z;
    if (i >= 0 && i <= 12 && D[n] <= 8.5) { const k = soft((D[n] - 6.5) / 2); G[n] = round(H[i] * (1 - k) + G[n] * k); if (D[n] <= 7.5) K[n] = CLEAR; }
    // Nothing near the top of the mountain is higher than the top.
    if (end === 'peak' && far < 34 && !K[n]) G[n] = min(G[n], max(i < 0 ? 3 : H[i], finish - round(max(0, far - wideEnd) * 0.5)));
    if (end === 'lake') {
      if (far <= wideEnd && ahead < 3) { G[n] = finish; K[n] = END; } else if (ahead >= 3 && abs(out(x, z, L)) < 24 && far < 26) { G[n] = ahead < 5 ? SEA - 1 : SEA - 4; K[n] = END; }
    } else if (end === 'cave') {
      const roof = finish + room + 6 + round(bumps(x / 7, z / 7, 2) * 1.5) - round(max(0, min(far, i > L - 22 ? D[n] + 4 : 99) - 8) * 1.3);
      if (far <= 13 || (i > L - 18 && D[n] <= 8)) { G[n] = min(high - 3, max(G[n], roof)); K[n] = far <= 6.3 || (i > L - 18 && D[n] <= max(1.9, body.r + 1)) ? TUNNEL : PAD; }
    } else if (far <= wideEnd + 3) { G[n] = round(finish + (G[n] - finish) * soft((far - wideEnd) / 3)); if (far <= wideEnd + 0.5) K[n] = END; if (end === 'peak' && far > wideEnd) G[n] = min(G[n], finish); }
  }

  // A waterfall comes down beside the first river.
  const river = stops.find((s) => s.kind === 'river'), falls = [];
  if (river) {
    const y = H[river.c], room2 = [1, -1].map((side) => { let many = 0; for (let o = -4; o <= 4; o++) for (let q = 7; q <= 11; q++) { const p = beside(river.c + o, side * q); if (inside(p.x, p.z) && !pads.some((a) => hypot(a.x - p.x, a.z - p.z) < a.r + 1) && D[cell(p.x, p.z)] > q - 2.5) many++; } return [many, side]; }).sort((a, b) => b[0] - a[0])[0], side = room2[1], tall = min(8, high - 6 - y);
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      const n = x + z * w, i = near1[n], far = D[n], o = i - river.c;
      if (i < 0 || abs(o) > 7 || far < 6 || far > 12 || out(x, z, i) * side < 0) continue;
      if (abs(o) <= 1.6 && far <= 7.4) { if (far > 6.2) { K[n] = FALL; G[n] = y - 2; W[n] = y + tall; falls.push([x, z]); } } else if (far > 7.4 && far <= 11.5) { const rock = y + tall + 1 - max(0, round((abs(o) - 3) * 1.6)) + round(bumps(x / 4, z / 4, 1)); if (abs(o) <= 1.6) { G[n] = y + tall - 1; W[n] = y + tall; K[n] = FALL; } else { G[n] = max(G[n], rock); K[n] = PAD; W[n] = 0; } } else if (far > 6.2 && abs(o) > 1.6 && abs(o) < 4) { G[n] = max(G[n], y + tall - round(abs(o))); K[n] = PAD; W[n] = 0; }
    }
    river.fall = falls.length ? { x: falls.reduce((a, p) => a + p[0], 0) / falls.length + 0.5, z: falls.reduce((a, p) => a + p[1], 0) / falls.length + 0.5, y, tall } : null;
  }
  // No step of the trail is higher than one block.
  for (let t = 0, more = true; more && t < 30; t++) { more = false; for (let n = w; n < N - w; n++) if (K[n] === TRAIL || K[n] === CLIFF) for (const m of [n - 1, n + 1, n - w, n + w]) if ((K[m] === TRAIL || K[m] === CLIFF) && G[n] > G[m] + 1) { G[n] = G[m] + 1; more = true; } }
  // Rivers are shallow at the sides, so you can walk out without jumping.
  for (let n = w; n < N - w; n++) if (K[n] === RIVER && [n - 1, n + 1, n - w, n + w].some((m) => K[m] !== RIVER && K[m] !== FALL)) G[n] = W[n] - 1;
  // Water stays where it is: the ground next to it is high enough.
  for (let n = 0; n < N; n++) if (!W[n] && G[n] < SEA) W[n] = SEA;
  for (let t = 0; t < 2; t++) for (let z = 1; z < d - 1; z++) for (let x = 1; x < w - 1; x++) {
    const n = x + z * w;
    if (!W[n] || (K[n] === FALL && G[n] < W[n] - 2)) continue;
    for (const m of [n - 1, n + 1, n - w, n + w]) {
      if (max(G[m], W[m]) >= W[n]) continue;
      if (K[m] === CANYON || K[m] === RIVER || (K[m] === FALL && G[m] < W[m] - 2)) { if (K[n] === FREE || K[n] === PAD) { G[n] = W[n] + 1; W[n] = 0; break; } } else { G[m] = W[n]; W[m] = 0; }
    }
  }

  // ---------- blocks ----------

  const B = world.blocks, landOf = (x, z, i) => (i < 0 ? lands[0] : landAt(i + bumps(x / 9, z / 9, 2) * 11));
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const n = x + z * w, i = near1[n], g = clamp(G[n], 1, high - 2), kind = K[n], land = landOf(x, z, i), look = GROUNDS[land], snowy = end === 'peak' && g > 37 + bumps(x / 5, z / 5, 1) * 2;
    const sandy = g <= SEA + 1 && (W[n] || land !== 'snow') && kind !== TRAIL, face = W[n] || sandy ? ID.sand : snowy ? ID.snow : ID[look.top], under = W[n] || sandy || look.under ? ID.sand : ID.dirt, rock = kind === CANYON || kind === TUNNEL || kind === FALL || (kind === PAD && i >= 0 && near(i)?.kind === 'cave');
    for (let y = 0, k = n; y < g; y++, k += N) B[k] = y === 0 ? ID.metal : y < g - 4 || rock ? ID.stone : y < g - 1 ? under : face;
    if (rock && (kind === PAD || kind === TUNNEL)) B[n + (g - 1) * N] = face;
    for (let y = g; y < W[n]; y++) B[n + y * N] = ID.water;
    if (kind === TRAIL || kind === CLIFF || ((kind === CLEAR || kind === END) && D[n] <= half)) B[n + (g - 1) * N] = kind === CLIFF ? (g % 2 ? ID.cobble : ID.castle) : ID[look.path];
  }
  const set = (x, y, z, k) => l.set(floor(x), floor(y), floor(z), ID[k]), solid = (x, y, z) => SOLID[world.at(floor(x), floor(y), floor(z))], ground = (x, z) => G[cell(x, z)];

  // Tunnels, with torches.
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const n = x + z * w, i = near1[n];
    if (K[n] !== TUNNEL) continue;
    const y = H[i], far = hypot(x + 0.5 - E.x, z + 0.5 - E.z), cave = end === 'cave' && far < 6.5, tall = cave ? max(room, round((room + 2.5) * sqrt(max(0, 1 - (far / 7.2) ** 2)) + 1)) : D[n] > 1.6 ? room - 1 : room;
    for (let a = y; a < y + tall; a++) B[n + a * N] = 0;
    B[n + (y - 1) * N] = D[n] <= 1 ? ID.cobble : ID.stone;
  }
  const post = (i, side, far) => { const p = beside(i, side * far), n = cell(p.x, p.z); if (!inside(p.x, p.z) || W[n] || (K[n] !== FREE && K[n] !== PAD && K[n] !== CLEAR) || abs(G[n] - H[i]) > 1) return; set(p.x, G[n], p.z, 'log'); set(p.x, G[n] + 1, p.z, 'torch'); K[n] = PAD; };
  for (let i = 20, side = 1; i < L - 20; i += 15, side = -side) if (!near(i) || ['critter', 'sight'].includes(near(i).kind)) post(i, side, half + 1);
  for (const s of stops) {
    const y = H[s.c], { c } = s;
    if (s.kind === 'cave') {
      for (let o = -9, side = 1; o <= 9; o += 6, side = -side) { const p = [2.9, 2.3, 1.8].map((q) => beside(c + o, side * q)).find((q) => K[cell(q.x, q.z)] === TUNNEL); if (p) set(p.x, y, p.z, 'torch'); }
      for (let i = 0; i < 26; i++) { const p = beside(c + round(rnd.of(-11, 11)), rnd.of(2.4, 4.4) * (rnd() < 0.5 ? 1 : -1)), b = y + floor(rnd() * room); if (world.at(floor(p.x), b, floor(p.z)) === ID.stone) set(p.x, b, p.z, rnd.pick(['goldore', 'goldore', 'rubyore', 'diamondore'])); }
    } else if (s.kind === 'river') {
      // Stepping stones, or a tree trunk that fell over.
      if (rnd() < 0.3 && s !== river) for (let o = -6; o <= 6; o += 0.25) { const a = c + floor(o), b = P[a], q = P[a + 1], k = o - floor(o); set(b.x + (q.x - b.x) * k, y - 1, b.z + (q.z - b.z) * k, 'log'); } else for (const [n, o] of [-3.4, 0, 3.4].entries()) { const p = beside(c + round(o), n % 2 ? 0.7 : -0.7); for (const a of [0, 1]) for (const b of [0, 1]) { const x = floor(p.x - 0.5) + a, z = floor(p.z - 0.5) + b; if (W[x + z * w]) l.t.box(x, G[x + z * w], z, x, y - 1, z, 'cobble'); } }
      const g = beside(c + 6, half + 1.5); if (!W[cell(g.x, g.z)]) set(g.x, ground(g.x, g.z), g.z, 'tallgrass');
    } else if (s.kind === 'bridge') {
      const gaps = new Set([rnd.pick([-3, -2]), rnd.pick([2, 3])]);
      for (let z = floor(P[c].z - 13); z <= P[c].z + 13; z++) for (let x = floor(P[c].x - 13); x <= P[c].x + 13; x++) {
        if (!inside(x, z)) continue;
        const n = x + z * w, o = near1[n] - c, far = D[n];
        if (K[n] !== CANYON || near1[n] < 0 || abs(o) > 6) continue;
        const side = out(x, z, near1[n]);
        const deck = abs(o) >= 4 ? y - 1 : y - 2;
        // A plank is missing here and there, but never the whole way across.
        if (far <= max(1.5, body.r + 0.9)) { if (!(gaps.has(o) && side > 0.5 === o > 0 && far > 0.6 && far < 1.5)) set(x, deck, z, 'planks'); } else if (far <= max(1.5, body.r + 0.9) + 1 && o % 3 === 0) { set(x, deck, z, 'log'); set(x, deck + 1, z, 'log'); if (o % 2 === 0) set(x, deck + 2, z, 'torch'); }
      }
      // Ladders up the sides, for whoever falls in.
      for (const bank of [-1, 1]) {
        const spots = [];
        for (let z = floor(P[c].z - 13); z <= P[c].z + 13; z++) for (let x = floor(P[c].x - 13); x <= P[c].x + 13; x++) {
          const n = x + z * w;
          if (!inside(x, z) || K[n] !== CANYON || (near1[n] - c) * bank < 3 || D[n] < half + 1.6 || D[n] > 8) continue;
          const wall = [n - 1, n + 1, n - w, n + w].find((m) => K[m] !== CANYON && abs(G[m] - y) <= 2 && !W[m]);
          if (wall != null) spots.push([D[n], x, z, G[wall]]);
        }
        for (const [, x, z, up] of spots.sort((a, b) => a[0] - b[0]).slice(0, 3)) for (let b = G[x + z * w]; b < up; b++) set(x, b, z, 'ladder');
      }
    }
  }

  // ---------- things to see ----------

  const spot = (style, x, y, z) => l.things.push({ id: uid() + l.things.length, type: 'sight', style, x, y, z, turn: 0 });
  if (river?.fall) spot('waterfall', river.fall.x, river.fall.y, river.fall.z);
  const cave = stops.find((s) => s.kind === 'cave');
  if (cave) {
    const y = H[cave.c], side = rnd() < 0.5 ? 1 : -1, m = beside(cave.c + 1, side * 4.4), kinds = ['diamond', 'sky', 'purple', 'diamond', 'pink'];
    for (let i = 0; i < 70; i++) { const o = rnd.of(-2.6, 3.6), far = rnd.of(2.2, 6), p = beside(cave.c + round(o), side * far), b = floor(rnd() * 5), n = cell(p.x, p.z); if (K[n] === TUNNEL && far < 3) { if (b < 2 && i % 3 === 0) continue; } if (far < 4.6 && D[n] < 4.8) { for (let a = y; a < y + 4; a++) if (D[n] > half + 0.5) set(p.x, a, p.z, 'air'); } }
    for (let i = 0; i < 16; i++) { const p = beside(cave.c + round(rnd.of(-2.4, 3.4)), side * rnd.of(3.6, 5.4)), up = 1 + floor(rnd() * 3); if (D[cell(p.x, p.z)] > half + 1.2) for (let a = y; a < y + up; a++) set(p.x, a, p.z, i % 5 === 0 && a === y + up - 1 ? 'lamp' : rnd.pick(kinds)); }
    spot('crystals', m.x, y, m.z);
  }
  for (const s of stops) if (s.kind === 'sight') {
    const p = s.pad, y = p.y ?? H[s.c], cx = floor(p.x), cz = floor(p.z), { t } = l;
    let over = 0;   // a river or a hill from farther along the trail may have covered this place
    for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) if (solid(cx + i, y, cz + k) || LIQUID[world.at(cx + i, y, cz + k)]) over++;
    if (over > 8) return null;
    if (s.style === 'giantmushroom') {
      t.box(cx, y, cz, cx + 1, y + 4, cz + 1, 'white');
      for (let b = 0; b < 3; b++) for (let z = -4; z <= 5; z++) for (let x = -4; x <= 5; x++) { const far = hypot(x - 0.5, z - 0.5), r = [4.2, 3.6, 2.2][b]; if (far <= r && !(b === 0 && far < 3)) set(cx + x, y + 4 + b, cz + z, (b === 2 ? (x === 0 && z === 0) || (x === 1 && z === 1) : (x * 3 + z * 5 + b) % 7 === 0) ? 'white' : 'red'); }
      for (const [a, b] of [[-3, 1], [3, -2], [0, 4]]) if (!solid(cx + a, y, cz + b)) set(cx + a, y, cz + b, 'mushroom');
    } else if (s.style === 'bones') {
      // Lying along the trail: a long back, ribs, a tail and a head.
      const along = abs(way[p.i].x) > abs(way[p.i].z), at = (a, b, c, k) => set(cx + (along ? a : b), y + c, cz + (along ? b : a), k);
      for (let a = -4; a <= 3; a++) at(a, 0, a < -2 ? 1 : 3, 'white');
      at(-5, 0, 0, 'white'); at(-4, 0, 0, 'white');
      for (const a of [-2, 0, 2]) for (const b of [-2, 2]) { at(a, b, 0, 'white'); at(a, b, 1, 'white'); at(a, b, 2, 'white'); at(a, b / 2, 3, 'white'); }
      t.box(cx + (along ? 4 : -1), y + 2, cz + (along ? -1 : 4), cx + (along ? 5 : 1), y + 4, cz + (along ? 1 : 5), 'white'); at(6, 0, 2, 'white'); at(5, -1, 3, 'black'); at(5, 1, 3, 'black'); at(4, 0, 1, 'white'); at(4, 0, 0, 'white');
    } else if (s.style === 'arch') {
      const c = s.c, legs = half + 1.5;
      for (let z = floor(P[c].z - 9); z <= P[c].z + 9; z++) for (let x = floor(P[c].x - 9); x <= P[c].x + 9; x++) {
        if (!inside(x, z)) continue;
        const n = x + z * w, i = near1[n], far = D[n], h2 = y + room + 2;
        if (i < 0 || abs(i - c) > 1 || far > legs + 2.2) continue;
        if (far > legs - 0.4) { for (let b = min(G[n], y); b < h2; b++) set(x, b, z, 'stone'); K[n] = PAD; }
        for (let b = far > legs - 1.4 ? h2 - 1 : h2; b <= h2 + (far < 2 ? 1 : 0); b++) set(x, b, z, 'stone');
      }
      s.size = 1;
    } else if (s.style === 'hugetree') {
      const tall = min(13, high - y - 7);
      for (let b = 0; b < tall; b++) t.disc(cx, y + b, cz, b < 2 ? 2.1 : 1.3, 'log');
      for (const [a, b, c, r] of [[0, 0, 0, 4.4], [3, 2, -1, 2.8], [-3, -1, -1, 3], [1, -3, 0, 2.6], [-1, 3, -1, 2.8]]) t.ball(cx + a, y + tall + c, cz + b, r, s.land === 'autumn' ? 'orange' : s.land === 'pines' ? 'pineleaves' : 'leaves', 0.75);
      for (let b = 0; b < tall; b++) t.disc(cx, y + b, cz, b < 2 ? 2.1 : 1.3, 'log');
    } else if (s.style === 'ruin') {
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (rnd() < 0.72) set(cx + a, y - 1, cz + b, rnd() < 0.6 ? 'cobble' : 'castle');
      for (const [a, b, tall] of [[-3, -3, 5], [0, -3, 3], [3, -3, 5], [-3, 0, 2], [3, 0, 4], [-3, 3, 4], [3, 3, 1]]) { t.box(cx + a, y, cz + b, cx + a, y + tall - 1, cz + b, 'castle'); if (rnd() < 0.5) set(cx + a, y + tall, cz + b, 'leaves'); }
      t.box(cx - 3, y + 5, cz - 3, cx + 3, y + 5, cz - 3, 'castle'); t.box(cx, y + 3, cz - 3, cx, y + 4, cz - 3, 'castle'); set(cx, y, cz, 'goldore'); l.things.push({ id: uid() + 'g', type: 'goodie', style: 'gem', x: cx + 0.5, y: y + 1, z: cz + 0.5, turn: 0 });
    } else if (s.style === 'oasis') {
      for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const far = hypot(a, b); if (far <= 2.6) { set(cx + a, y - 1, cz + b, 'water'); set(cx + a, y - 2, cz + b, 'sand'); } else if (far <= 4) { set(cx + a, y - 1, cz + b, 'grass'); if (rnd() < 0.3) set(cx + a, y, cz + b, rnd.pick(FLOWERS)); } }
      for (const [a, b, q] of [[-3, -1.5, 2.1], [2.6, 2.4, 1.7], [1.5, -3, 2.4]]) l.things.push({ id: uid() + q, type: 'thing', style: 'palm', size: q, x: cx + a + 0.5, y, z: cz + b + 0.5, turn: q * 3 });
    } else if (s.style === 'icespikes') {
      for (const [a, b, tall, r] of [[0, 0, 9, 1.7], [-3, 1, 5, 1.1], [2, 3, 6, 1.1], [3, -2, 4, 0.9], [-1, -3, 6, 1]]) for (let c = 0; c < tall; c++) t.disc(cx + a, y + c, cz + b, r * (1 - c / tall), c % 3 === 2 ? 'sky' : 'ice');
    } else if (s.style === 'snowman') l.things.push({ id: uid() + 's', type: 'thing', style: 'snowman', size: 1.7, x: p.x, y, z: p.z, turn: atan2(P[p.i].x - p.x, P[p.i].z - p.z) });
    else if (s.style === 'stones') { for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI, x = floor(p.x + cos(a) * 3.3), z = floor(p.z + sin(a) * 3.3); t.box(x, y, z, x, y + (i % 2 ? 2 : 3), z, 'stone'); } t.box(cx - 1, y, cz, cx + 1, y, cz, 'cobble'); set(cx, y + 1, cz, 'torch'); } else if (s.style === 'scarecrow') {
      t.box(cx, y, cz, cx, y + 1, cz, 'log'); set(cx, y + 2, cz, 'hay'); set(cx - 1, y + 2, cz, 'hay'); set(cx + 1, y + 2, cz, 'hay'); set(cx, y + 3, cz, 'pumpkin'); set(cx, y + 4, cz, 'hay');
      for (const [a, b] of [[-2, 1], [2, 1], [-1, -2], [1, 2], [2, -1], [-2, -1]]) set(cx + a, y, cz + b, 'pumpkin');
    }
    spot(s.style, p.x, y, p.z);
  }

  // ---------- camps, the start and the end ----------

  const camps = [], thing = (style, x, z, more = {}) => l.things.push({ id: uid() + l.things.length, type: 'thing', style, turn: 0, ...more, x, y: more.y ?? ground(x, z), z }), say = (text, x, z, turn, more = {}) => l.things.push({ id: uid() + l.things.length, type: 'sign', big: false, text, x, y: ground(x, z), z, turn, ...more });
  const fire = (x, z, y = ground(x, z)) => { const a = floor(x), b = floor(z); set(a, y - 1, b, 'lamp'); thing('campfire', a + 0.5, b + 0.5, { size: 1.25, y }); };
  for (const s of stops) if (s.kind === 'camp') {
    const { c } = s, side = [1, -1].map((q) => { let many = 0; for (let o = -4; o <= 4; o++) { const p = beside(c + o, q * 8); if (inside(p.x, p.z) && D[cell(p.x, p.z)] > 7 && p.x > 5 && p.z > 5 && p.x < w - 5 && p.z < d - 5) many++; } return [many, q]; }).sort((a, b) => b[0] - a[0])[0][1];
    const f = beside(c, side * (half + 2.6)), tent = beside(c - 2, side * (half + 5)), sign = beside(c - 4, side * (half + 1.2)), n = camps.length + 1;
    fire(f.x, f.z);
    thing('tent', tent.x, tent.z, { size: 1.35, turn: atan2(f.x - tent.x, f.z - tent.z), color: rnd.pick(['#ff8a2a', '#2a62d8', '#2fa84f', '#e4312b', '#6a3fd0']) });
    for (const [o, q] of [[2.6, 2.6], [1.4, 4.8]]) { const a = beside(c + round(o), side * (half + q)); if (hypot(a.x - f.x, a.z - f.z) > 1.5) set(a.x, ground(a.x, a.z), a.z, 'log'); }
    say(`Camp ${n}\nRest here!`, sign.x, sign.z, atan2(P[max(0, c - 8)].x - sign.x, P[max(0, c - 8)].z - sign.z));
    camps.push({ x: P[c].x, y: H[c], z: P[c].z, turn: turnAt(c), at: c / L });
  }
  const begin = { x: P[2].x, y: H[2], z: P[2].z, turn: turnAt(2) }, hand = rnd() < 0.5 ? 1 : -1, arcade = beside(6, hand * 4.6), board = beside(7, -hand * 3.4), facing = (p) => atan2(begin.x - p.x, begin.z - p.z);
  l.things.push({ id: uid() + 'm', type: 'machine', x: floor(arcade.x) + 0.5, y: ground(arcade.x, arcade.z), z: floor(arcade.z) + 0.5, turn: facing(arcade), color: rnd.pick(COLORS.slice(0, 11)) });
  say(`${title}\n${goal}`, board.x, board.z, facing(board));
  for (const [i, c] of l.pals.entries()) {
    // Three friends can come along. The others wait at the camps.
    const at = i < 3 ? beside(3 + i, [-2, 2, -2.6][i]) : beside(stops.filter((s) => s.kind === 'camp')[(i - 3) % camps.length].c + 3, (i % 2 ? -1 : 1) * 3);
    l.things.push({ id: uid() + 'p' + i, type: 'char', char: c.id, x: at.x, y: ground(at.x, at.z), z: at.z, turn: begin.turn + PI, ...(i < 3 ? { how: 'pet' } : {}) });
  }
  const ex = floor(E.x), ez = floor(E.z), y = finish, { t } = l, back = beside(L - 7, 3.2 * hand), mind = { x: E.x - way[L].x * 9, z: E.z - way[L].z * 9 };
  let flag = { x: ex + 0.5, z: ez + 0.5 };
  if (end === 'peak') {
    t.disc(ex, y - 1, ez, 3, 'cobble');
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI + 0.3; const x = floor(E.x + cos(a) * 5.2), z = floor(E.z + sin(a) * 5.2); if (D[x + z * w] > half + 0.5) { t.box(x, y, z, x, y + (i % 2), z, 'stone'); set(x, y + 1 + (i % 2), z, 'torch'); } }
    const f = beside(L - 2, -hand * 3.4); fire(f.x, f.z, y); flag = { x: E.x + way[L].x * 1.5, z: E.z + way[L].z * 1.5 };
  } else if (end === 'cave') {
    for (let i = 0; i < 110; i++) { const a = rnd() * 2 * PI, r = rnd.of(5.2, 8.2), x = E.x + cos(a) * r, z = E.z + sin(a) * r, b = y + floor(rnd() * 5); if (world.at(floor(x), b, floor(z)) === ID.stone) set(x, b, z, rnd.pick(['goldore', 'diamondore', 'rubyore', 'goldore', 'gold'])); }
    const heap = (a, b, n) => { const x = floor(E.x + way[L].x * a - way[L].z * b), z = floor(E.z + way[L].z * a + way[L].x * b); for (const [p, q, up] of [[0, 0, 2], [1, 0, 1], [0, 1, 1], [-1, 0, 1], [0, -1, 1]]) for (let c = 0; c < up && c < n; c++) if (!solid(x + p, y + c, z + q)) set(x + p, y + c, z + q, 'gold'); };
    heap(3.6, 2.8, 2); heap(3.6, -2.8, 2); heap(0, 4.4, 1); heap(0, -4.4, 1);
    for (const [a, b] of [[4.4, 0], [1.6, 3.6], [1.6, -3.6]]) { const x = E.x + way[L].x * a - way[L].z * b, z = E.z + way[L].z * a + way[L].x * b; if (!solid(x, y, z)) thing('chest', x, z, { y, size: 1.2, turn: atan2(E.x - x, E.z - z) }); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI, x = E.x + cos(a) * 2.6, z = E.z + sin(a) * 2.6; if (!solid(x, y, z)) l.things.push({ id: uid() + 'j' + i, type: 'goodie', style: 'gem', x, y, z, turn: 0 }); }
    for (const a of [0.8, 2.3, 3.9, 5.4]) { const x = E.x + cos(a) * 4.9, z = E.z + sin(a) * 4.9; if (!solid(x, y, z) && solid(x, y - 1, z)) set(x, y, z, 'torch'); }
    for (const o of [L - 14, L - 9]) { const p = beside(o, 1.5); if (!solid(p.x, y, p.z)) set(p.x, y, p.z, 'torch'); }
  } else if (end === 'lake') {
    for (let a = 2; a < 10; a++) for (const b of [-0.9, 0.1, 1]) set(E.x + way[L].x * a - way[L].z * b, y - 1, E.z + way[L].z * a + way[L].x * b, 'planks');
    for (const a of [3, 6, 9]) for (const b of [-1.9, 2]) { const x = E.x + way[L].x * a - way[L].z * b, z = E.z + way[L].z * a + way[L].x * b; if (!solid(x, y - 1, z)) { set(x, y - 1, z, 'log'); set(x, y, z, a === 6 ? 'log' : 'torch'); if (a === 6) set(x, y + 1, z, 'torch'); } }
    const f = beside(L - 5, hand * 4); fire(f.x, f.z, y);
    for (const [o, q, c] of [[-9, 6.4, '#2a62d8'], [-3, 7, '#ff8a2a'], [-6, -6, '#2fa84f']]) { const p = beside(L + o, hand * q); thing('tent', p.x, p.z, { y, size: 1.4, turn: atan2(f.x - p.x, f.z - p.z), color: c }); }
    for (const [o, q] of [[-7, 4.6], [-4, 2.4]]) { const p = beside(L + o, hand * q); if (hypot(p.x - f.x, p.z - f.z) > 1.4) set(p.x, y, p.z, 'log'); }
    const b = { x: E.x + way[L].x * 8 - way[L].z * 5, z: E.z + way[L].z * 8 + way[L].x * 5 }; l.things.push({ id: uid() + 'b', type: 'thing', style: 'boat', x: b.x, y: SEA - 0.2, z: b.z, turn: turnAt(L) });
    flag = { x: E.x + way[L].x * 8, z: E.z + way[L].z * 8 };
  } else {
    // An old temple on steps, with pillars, and big stone faces beside the door. a goes on the way you came, b to the side.
    const at = (a, b) => [floor(E.x + way[L].x * a - way[L].z * b), floor(E.z + way[L].z * a + way[L].x * b)], put = (a, b, c, k) => { const [x, z] = at(a, b); set(x, c, z, k); }, old = () => (rnd() < 0.14 ? 'leaves' : rnd() < 0.5 ? 'castle' : 'cobble');
    for (let s = 0; s < 3; s++) for (let a = -5 + s; a <= 7; a++) for (let b = -6 + s; b <= 6 - s; b++) put(a, b, y + s, s === 2 && abs(b) < 2 ? 'gold' : old());
    for (const a of [-2, 1, 4, 7]) for (const b of [-4, 4]) { for (let c = 3; c < 3 + max(5, room); c++) put(a, b, y + c, 'castle'); }
    const roof = y + 3 + max(5, room);
    for (let a = -3; a <= 8; a++) for (let b = -5; b <= 5; b++) { put(a, b, roof, abs(b) === 5 || a === -3 ? 'castle' : old()); if (abs(b) <= 3 && a >= -1 && a <= 6) put(a, b, roof + 1, old()); if (abs(b) <= 1 && a >= 1 && a <= 4) put(a, b, roof + 2, 'gold'); }
    for (let b = -3; b <= 3; b++) for (let c = 3; c < roof - y; c++) put(7, b, y + c, abs(b) === 1 && c === 5 ? 'lamp' : b === 0 && c === 4 ? 'red' : 'cobble');
    for (const b of [-7.6, 7.6]) { for (let a = -5; a <= -3; a++) for (const q of [-1, 0, 1]) for (let c = 0; c < 5; c++) put(a, b + q, y + c, 'cobble'); for (const q of [-1, 1]) put(-5, b + q, y + 3, 'lamp'); put(-5, b, y + 1, 'black'); }
    for (const a of [-1, 2, 5]) for (const b of [-3, 3]) put(a, b, y + 3, 'torch');
    const [fx, fz] = at(4, 0); flag = { x: fx + 0.5, z: fz + 0.5, y: y + 3 };
    for (const b of [-2, 2]) { const [x, z] = at(5, b); l.things.push({ id: uid() + 'q' + b, type: 'goodie', style: 'gem', x: x + 0.5, y: y + 3, z: z + 0.5, turn: 0 }); }
  }
  l.things.push({ id: uid() + 'f', type: 'flag', turn: 0, x: flag.x, y: flag.y ?? y, z: flag.z });
  l.win.flag = true;
  if (!solid(back.x, y, back.z) && (K[cell(back.x, back.z)] !== TUNNEL)) say(ENDS[end].sign, back.x, back.z, atan2(mind.x - way[L].x * 4 - back.x, mind.z - way[L].z * 4 - back.z));

  // ---------- animals, trees and plants ----------

  const shut = (x, z, r) => l.things.some((o) => hypot(o.x - x - 0.5, o.z - z - 0.5) < r);
  const openAt = (x, z) => { const n = x + z * w, g = G[n]; return K[n] === FREE && !W[n] && world.top(x, z) === g && [1, -1, w, -w].every((m) => abs(G[n + m] - g) <= 1 && !W[n + m]); };
  /** Can you see a spot from the trail, a bit before it, beside it and a bit after it? */
  const seenFrom = (c, x, y, z) => [-4, 0, 4].every((o) => { const p = P[clamp(c + o, 0, L)], from = new THREE.Vector3(p.x, H[clamp(c + o, 0, L)] + 1.3, p.z), to = new THREE.Vector3(x, y, z).sub(from), far = to.length(); return !world.ray(from, to.normalize(), far); });
  for (const s of stops) {
    if (s.kind !== 'critter' && !(s.kind === 'river' && !used.has('duck'))) continue;
    const wet = s.kind === 'river';
    let style = wet ? 'duck' : pick(crittersIn(s.land)) || pick(crittersIn(landAt(max(0, s.c - 20)))) || pick(Object.keys(CRITTERS).filter((k) => CRITTERS[k].lands.length && !(CRITTERS[k].lands.length === 1)));
    if (!style) continue;
    used.add(style);
    let at = null;
    for (let i = 0; i < 240 && !at; i++) {
      const c = s.c + round(rnd.of(-4, 4)), far = wet ? rnd.of(2.6, 5) : rnd.of(half + 1.4, half + 4 + i / 60), p = beside(c, far * (rnd() < 0.5 ? 1 : -1)), x = floor(p.x), z = floor(p.z), n = x + z * w;
      if (x < 4 || z < 4 || x > w - 5 || z > d - 5 || abs(near1[n] - c) > 5) continue;
      if (wet ? K[n] === RIVER && !solid(x, W[n] - 1, z) && [1, -1, w, -w].every((m) => K[n + m] === RIVER) : openAt(x, z) && abs(G[n] - H[c]) <= 2 && !shut(x, z, 3) && seenFrom(c, x + 0.5, G[n] + CRITTERS[style].tall * (CRITTERS[style].perch ? 0.5 : 0.75) + (CRITTERS[style].perch ? 2 : 0), z + 0.5)) at = { x, z, y: wet ? W[n] - 0.1 : G[n], c };
    }
    if (!at) { used.delete(style); s.missed = true; continue; }
    if (CRITTERS[style].perch) { const tall = 2; t.box(at.x, at.y, at.z, at.x, at.y + tall - 1, at.z, 'log'); at.y += tall; }
    l.things.push({ id: uid() + l.things.length, type: 'critter', style, x: at.x + 0.5, y: at.y, z: at.z + 0.5, turn: atan2(P[at.c].x - at.x, P[at.c].z - at.z) });
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const n = at.x + a + (at.z + b) * w; if (K[n] === FREE) K[n] = PAD; }
  }
  const keep = half + 1.5;
  for (let z = 4; z < d - 4; z++) for (let x = 4; x < w - 4; x++) {
    const n = x + z * w, i = near1[n];
    if (K[n] !== FREE || W[n] || i < 0) continue;
    const land = landOf(x, z, i), look = GROUNDS[land], g = G[n], under = world.at(x, g - 1, z), style = rnd.pick(look.trees), thick = look.many * (0.55 + max(0, wave(x / 14 + 60, z / 14, 2)) * 1.6);
    if (world.top(x, z) !== g) continue;
    if (rnd() * 1000 < thick && ![ID.stone, ID.cobble].includes(under)) {
      const r = { tree: 2, pinetree: 3, pinktree: 3, cactus: 0, toadstool: 1 }[style];
      let fits = D[n] > keep + r && !shut(x, z, r + 2.2);
      for (let a = -r; a <= r && fits; a++) for (let b = -r; b <= r && fits; b++) { const m = n + a + b * w; if ((K[m] && K[m] !== PAD) || (K[m] === PAD && hypot(a, b) < 2.5) || solid(x + a, g + 1, z + b) || G[m] > g + 3) fits = false; }
      if (!fits || (under === ID.sand && style !== 'cactus')) { /* no room */ } else if (style === 'cactus') { const tall = 2 + floor(rnd() * 2); for (let b = 0; b < tall; b++) set(x, g + b, z, 'cactus'); K[n] = PAD; } else if (style === 'toadstool') {
        const tall = 2 + floor(rnd() * 3), color = rnd.pick(['red', 'purple', 'orange', 'pink', 'sky']); for (let b = 0; b < tall; b++) set(x, g + b, z, 'white');
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) set(x + a, g + tall, z + b, color); set(x, g + tall + 1, z, color); K[n] = PAD;
      } else {
        const [a, b] = sizeOf(style, 0), paint = look.leaves && ID[rnd.pick(look.leaves)];
        stamp(style, x - (a >> 1), g, z - (b >> 1), 0, (p, q, c, id) => { if (id !== 0 && world.inside(p, q, c) && (world.at(p, q, c) === 0 || id === ID.log)) l.set(p, q, c, paint && id !== ID.log ? paint : id); }, rnd);
        for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) if (K[n + p + q * w] === FREE) K[n + p + q * w] = PAD;
      }
    } else if (look.plants.length && rnd() < 0.15 && [ID.grass, ID.snow].includes(under) && world.at(x, g, z) === 0) set(x, g, z, rnd.pick(look.plants));
  }

  // ---------- coins, hearts, weapons and bad guys ----------

  const goodie = (style, i, o = 0) => { const p = beside(i, o), yy = world.top(p.x, p.z, H[i] + 1); if (yy >= H[i] - 2) l.things.push({ id: uid() + l.things.length, type: 'goodie', style, x: floor(p.x) + 0.5, y: yy, z: floor(p.z) + 0.5, turn: 0 }); };
  for (let i = 18, n = 0; i < L - 12; i += 9, n++) { const s = near(i); if (s?.kind === 'river' && LIQUID[world.at(floor(P[i].x), H[i] - 1, floor(P[i].z))]) continue; goodie('coin', i); }
  if (l.bad.length) {
    for (const [style, i, o] of [['sword', 10, 1.6], ['bow', 12, -1.6]]) { const p = beside(i, o); l.things.push({ id: uid() + style, type: 'weapon', style, x: p.x, y: H[i], z: p.z, turn: 0 }); }
    // Between the stops, hiding beside the trail. Never close to a camp or to the start.
    const camp = (i) => stops.some((s) => s.kind === 'camp' && abs(s.c - i) < 17), hide = [];
    for (let i = 34; i < L - 22; i++) if (!camp(i) && !stops.some((s) => ['river', 'bridge', 'cave', 'cliff'].includes(s.kind) && abs(s.c - i) < s.r + 3)) hide.push(i);
    for (let n = 0; n < size.bads && hide.length; n++) {
      const from = floor(n / size.bads * hide.length), to = max(from + 1, floor((n + 1) / size.bads * hide.length));
      for (let k = 0; k < 40; k++) { const i = hide[min(hide.length - 1, from + floor(rnd() * (to - from)))], p = beside(i, rnd.of(half + 1.5, half + 5) * (rnd() < 0.5 ? 1 : -1)), x = floor(p.x), z = floor(p.z), m = x + z * w; if (x < 4 || z < 4 || x > w - 5 || z > d - 5 || W[m] || abs(G[m] - H[i]) > 2 || world.top(x, z) !== G[m] || shut(x, z, 2)) continue; l.foe(x, z, { how: n % 3 === 2 ? 'guard' : 'chase' }, G[m]); break; }
    }
    for (let k = 1; k <= size.camps; k++) { const i = round(START + (FINISH - START) * (k - 0.35) / (size.camps + 1)); if (!near(i, 1) || ['critter', 'sight'].includes(near(i, 1).kind)) goodie('heart', i, 1); }
  }

  // ---------- is it any good? ----------

  const walk = walks(world, begin, { tall: body.tall, r: body.r, things: l.things });
  if (walk.reaches({ x: flag.x, y: flag.y ?? y, z: flag.z }) < 0 || camps.some((c) => walk.reaches(c) < 0)) return null;
  const trail = [];
  for (let i = 0; i <= L; i += 3) trail.push(round(P[i].x * 10) / 10, H[i], round(P[i].z * 10) / 10);
  return { id: uid(), movieId, order: 0, name: '', land: 'journey', sea: SEA, created: Date.now(), ...l.done({ start: begin }), sky: 'journey', journey: { end, long, lands, trail, camps, stops: stops.map((s) => [s.kind, s.style || '', s.c]), far: L } };
}

/** Makes the level of a journey that can be walked to the end. */
export function makeJourney(plan, rnd) {
  const end = plan.end === 'surprise' ? rnd.pick(Object.keys(ENDS)) : plan.end;
  for (let i = 0; i < 12; i++) { const level = tryJourney({ ...plan, end, seed: floor(rnd() * 1e9) }); if (level) return level; }
  throw new Error('No journey came out');
}
