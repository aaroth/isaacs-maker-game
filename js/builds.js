// Ready-made buildings to stamp into a world: houses, castles, bridges, trees...
// Each one knows how big it is, and builds itself with put(x, y, z, block).
// y = 0 is the first layer on top of the ground. `rnd` is a dice, for trees that are all a bit different.

import { ID } from './blocks.js?v=10';

const { floor, abs, hypot, min, round } = Math;

/** Handy ways to put many blocks at once. */
export function tools(put) {
  const t = {
    put: (x, y, z, k) => put(x, y, z, typeof k === 'string' ? ID[k] : k),
    box(x0, y0, z0, x1, y1, z1, k) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) t.put(x, y, z, k); },
    /** Four walls, with nothing inside. */
    walls(x0, y0, z0, x1, y1, z1, k) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) t.put(x, y, z, k); },
    /** The up-and-down top of a castle wall. */
    teeth(x0, y, z0, x1, z1, k) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if ((x === x0 || x === x1 || z === z0 || z === z1) && (x + z) % 2 === 0) t.put(x, y, z, k); },
    disc(cx, y, cz, r, k) { for (let z = floor(cz - r); z <= cz + r; z++) for (let x = floor(cx - r); x <= cx + r; x++) if (hypot(x - cx, z - cz) <= r + 0.25) t.put(x, y, z, k); },
    ball(cx, cy, cz, r, k, squash = 1) { for (let y = floor(cy - r); y <= cy + r; y++) for (let z = floor(cz - r); z <= cz + r; z++) for (let x = floor(cx - r); x <= cx + r; x++) if (hypot(x - cx, (y - cy) / squash, z - cz) <= r + 0.2) t.put(x, y, z, k); },
  };
  return t;
}

export const BUILDS = {
  house: { icon: '🏠', label: 'House', w: 9, d: 9, h: 9, build(t) {
    t.box(1, -1, 1, 7, -1, 7, 'planks');
    t.box(1, 0, 1, 7, 3, 7, 'air');
    t.walls(1, 0, 1, 7, 3, 7, 'white');
    for (const x of [1, 7]) for (const z of [1, 7]) t.box(x, 0, z, x, 3, z, 'log');
    t.box(4, 0, 7, 4, 1, 7, 'air');
    for (const [x, z] of [[2, 7], [6, 7], [3, 1], [5, 1]]) t.put(x, 1, z, 'glass');
    for (const z of [3, 5]) for (const x of [1, 7]) t.box(x, 1, z, x, 2, z, 'glass');
    for (let i = 0; i < 5; i++) { t.box(i, 4 + i, 0, i, 4 + i, 8, 'roof'); t.box(8 - i, 4 + i, 0, 8 - i, 4 + i, 8, 'roof'); if (i > 0) { t.box(i, 4, 1, 8 - i, 3 + i, 1, 'white'); t.box(i, 4, 7, 8 - i, 3 + i, 7, 'white'); } }
    t.put(4, 5, 7, 'glass'); t.put(4, 5, 1, 'glass');
    t.box(2, 4, 2, 6, 4, 6, 'air');
    t.put(2, 0, 2, 'lamp'); t.put(6, 0, 2, 'books'); t.put(6, 1, 2, 'books');
  } },
  tower: { icon: '🗼', label: 'Tower', w: 7, d: 7, h: 13, build(t) {
    t.box(1, 0, 1, 5, 9, 5, 'air');
    t.walls(1, 0, 1, 5, 9, 5, 'castle');
    t.box(1, 5, 1, 5, 5, 5, 'planks'); t.box(0, 10, 0, 6, 10, 6, 'castle'); t.teeth(0, 11, 0, 6, 6, 'castle');
    t.box(3, 0, 5, 3, 1, 5, 'air');
    for (let y = 0; y <= 10; y++) t.put(3, y, 2, 'ladder');
    for (const y of [3, 7]) for (const [x, z] of [[3, 5], [1, 3], [5, 3]]) t.put(x, y, z, 'glass');
    t.put(2, 0, 2, 'torch'); t.put(2, 6, 4, 'torch'); t.put(1, 11, 1, 'castle');
  } },
  castle: { icon: '🏰', label: 'Castle', w: 23, d: 23, h: 14, build(t) {
    t.box(2, 0, 2, 20, 7, 20, 'air'); t.box(2, -1, 2, 20, -1, 20, 'cobble');
    t.walls(2, 0, 2, 20, 5, 20, 'castle'); t.teeth(2, 6, 2, 20, 20, 'castle');
    for (const x of [1, 18]) for (const z of [1, 18]) {
      t.box(x, 0, z, x + 3, 8, z + 3, 'castle'); t.teeth(x - 1, 10, z - 1, x + 4, z + 4, 'castle'); t.box(x - 1, 9, z - 1, x + 4, 9, z + 4, 'castle');
      t.box(x + 1, 10, z + 1, x + 2, 11, z + 2, 'red'); t.put(x + 1, 12, z + 1, 'torch');
    }
    t.box(9, 0, 20, 13, 3, 20, 'air'); t.box(8, 0, 20, 8, 7, 20, 'cobble'); t.box(14, 0, 20, 14, 7, 20, 'cobble'); t.box(9, 4, 20, 13, 7, 20, 'cobble');
    // The keep, at the back, with a throne.
    t.box(6, 0, 3, 16, 8, 10, 'air'); t.walls(6, 0, 3, 16, 7, 10, 'cobble'); t.box(6, 8, 3, 16, 8, 10, 'castle'); t.teeth(6, 9, 3, 16, 10, 'castle');
    t.box(9, 0, 10, 13, 4, 10, 'air');
    t.box(10, -1, 4, 12, -1, 20, 'red');
    t.box(10, 0, 4, 12, 0, 5, 'gold'); t.put(11, 1, 4, 'gold'); t.put(11, 2, 4, 'red'); t.put(10, 1, 4, 'gold'); t.put(12, 1, 4, 'gold');
    for (const x of [7, 15]) for (const z of [4, 9]) { t.box(x, 0, z, x, 1, z, 'cobble'); t.put(x, 2, z, 'torch'); }
    for (const z of [6]) for (const x of [6, 16]) t.box(x, 3, z, x, 5, z + 1, 'glass');
    // Stairs up to the wall.
    for (let i = 0; i < 6; i++) t.box(3, 0, 16 - i, 4, i, 16 - i, 'cobble');
    t.box(3, 5, 5, 4, 5, 11, 'planks');
  } },
  fort: { icon: '🛖', label: 'Fort', w: 11, d: 11, h: 7, build(t) {
    t.box(0, 0, 0, 10, 3, 10, 'air');
    t.walls(0, 0, 0, 10, 2, 10, 'log'); t.teeth(0, 3, 0, 10, 10, 'log');
    t.box(4, 0, 10, 6, 2, 10, 'air');
    t.box(1, 0, 1, 3, 2, 3, 'planks'); t.teeth(1, 3, 1, 3, 3, 'planks'); t.put(2, 3, 2, 'torch');
    for (let i = 0; i < 3; i++) t.put(4 + i, 2 - i, 2, 'planks');
    for (let i = 0; i < 2; i++) t.box(4, 0, 2, 4 + i, 1 - i, 2, 'planks');
  } },
  wall: { icon: '🧱', label: 'Wall', w: 9, d: 2, h: 5, build(t) { t.box(0, 0, 0, 8, 3, 1, 'castle'); for (let x = 0; x < 9; x += 2) t.put(x, 4, 1, 'castle'); } },
  gate: { icon: '🚪', label: 'Gate', w: 7, d: 2, h: 7, build(t) { t.box(0, 0, 0, 6, 5, 1, 'castle'); t.box(2, 0, 0, 4, 2, 1, 'air'); t.box(3, 3, 0, 3, 3, 1, 'air'); for (let x = 0; x < 7; x += 2) t.box(x, 6, 0, x, 6, 1, 'castle'); t.put(1, 3, 1, 'red'); t.put(5, 3, 1, 'red'); } },
  bridge: { icon: '🌉', label: 'Bridge', w: 3, d: 12, h: 5, build(t) {
    for (let z = 0; z < 12; z++) { const y = [0, 1, 2, 2, 3, 3, 3, 3, 2, 2, 1, 0][z]; t.box(0, y, z, 2, y, z, 'planks'); if (z > 0 && z < 11 && z % 2) { t.put(0, y + 1, z, 'log'); t.put(2, y + 1, z, 'log'); } }
  } },
  stairs: { icon: '🪜', label: 'Stairs', w: 3, d: 8, h: 8, build(t) { for (let i = 0; i < 8; i++) t.box(0, 0, i, 2, i, i, i % 2 ? 'cobble' : 'castle'); } },
  jumps: { icon: '🦘', label: 'Jumps', w: 5, d: 15, h: 8, build(t) { [[1, 0, 0], [3, 1, 3], [1, 2, 6], [3, 3, 9], [1, 4, 12]].forEach(([x, y, z], i) => t.box(x, y, z, x + 1, y, z + 1, ['red', 'orange', 'yellow', 'lime', 'sky'][i])); } },
  pyramid: { icon: '🔺', label: 'Pyramid', w: 15, d: 15, h: 9, build(t) {
    for (let i = 0; i < 8; i++) t.box(i, i, i, 14 - i, i, 14 - i, i === 7 ? 'gold' : 'sand');
    t.box(5, 0, 5, 9, 2, 9, 'air'); t.box(7, 0, 9, 7, 1, 14, 'air'); t.put(5, 0, 5, 'torch'); t.put(9, 0, 5, 'torch'); t.put(7, 0, 5, 'gold');
  } },
  igloo: { icon: '🧊', label: 'Igloo', w: 9, d: 10, h: 5, build(t) { t.ball(4, 0, 4, 4, 'white'); t.ball(4, 0, 4, 3, 'air'); t.box(3, 0, 7, 5, 1, 9, 'white'); t.box(3, 2, 8, 5, 2, 8, 'white'); t.box(4, 0, 6, 4, 1, 9, 'air'); t.box(1, -1, 1, 7, -1, 7, 'ice'); t.put(4, 0, 2, 'lamp'); } },
  maze: { icon: '🌀', label: 'Maze', w: 17, d: 17, h: 3, build(t, rnd) {
    t.box(0, 0, 0, 16, 1, 16, 'leaves');
    const seen = new Set(['1,1']), stack = [[1, 1]];
    t.box(1, 0, 1, 1, 1, 1, 'air');
    while (stack.length) {                                   // wander about, always leaving a way through
      const [x, z] = stack.at(-1), ways = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => x + a > 0 && z + b > 0 && x + a < 16 && z + b < 16 && !seen.has(`${x + a},${z + b}`));
      if (!ways.length) { stack.pop(); continue; }
      const [a, b] = ways[floor(rnd() * ways.length)];
      t.box(x + a / 2, 0, z + b / 2, x + a / 2, 1, z + b / 2, 'air'); t.box(x + a, 0, z + b, x + a, 1, z + b, 'air');
      seen.add(`${x + a},${z + b}`); stack.push([x + a, z + b]);
    }
    t.box(1, 0, 16, 1, 1, 16, 'air'); t.box(15, 0, 0, 15, 1, 0, 'air');
  } },
  volcano: { icon: '🌋', label: 'Volcano', w: 21, d: 21, h: 13, build(t) {
    for (let y = 0; y < 12; y++) { const r = 10 - y * 0.62; t.disc(10, y, 10, r, 'dark'); }
    for (let y = 6; y < 12; y++) t.disc(10, y, 10, 1.6, y < 11 ? 'lava' : 'air');
    for (let y = 0; y < 11; y++) { const r = round(10 - y * 0.62); t.put(10, y, 10 + r, 'lava'); t.put(11, y, 10 + r, 'lava'); }
    for (let y = 0; y < 12; y++) { const r = round(10 - y * 0.62); t.box(10 - r, y, 9, 11 - r, y, 11, 'cobble'); if (y < 11) t.box(10 - r, y + 1, 9, 10 - r, y + 1, 11, 'air'); }
  } },
  pool: { icon: '🏊', label: 'Pool', w: 8, d: 10, h: 2, build(t) { t.box(0, -3, 0, 7, -1, 9, 'white'); t.box(1, -2, 1, 6, -1, 8, 'water'); t.put(3, 0, 0, 'planks'); t.box(3, 1, 0, 4, 1, 2, 'sky'); t.put(4, 0, 0, 'planks'); } },
  lavapit: { icon: '🔥', label: 'Lava pit', w: 8, d: 8, h: 1, build(t) { t.box(0, -3, 0, 7, -1, 7, 'dark'); t.box(1, -1, 1, 6, -1, 6, 'lava'); t.box(1, -2, 1, 6, -2, 6, 'lava'); for (const [x, z] of [[2, 2], [5, 3], [3, 5]]) t.box(x, -2, z, x, -1, z, 'dark'); } },
  hill: { icon: '⛰️', label: 'Hill', w: 15, d: 15, h: 7, build(t) { for (let y = 0; y < 6; y++) { const r = 7 * Math.sqrt(1 - (y / 6.4) ** 2); t.disc(7, y, 7, r, 'dirt'); } for (let z = 0; z < 15; z++) for (let x = 0; x < 15; x++) { const q = hypot(x - 7, z - 7); let top = -1; for (let y = 0; y < 6; y++) if (q <= 7 * Math.sqrt(1 - (y / 6.4) ** 2) + 0.25) top = y; if (top >= 0) t.put(x, top, z, 'grass'); } } },
  cave: { icon: '🕳️', label: 'Cave', w: 15, d: 17, h: 8, build(t) { t.ball(7, 0, 7, 7, 'stone', 0.95); t.ball(7, 0, 7, 5, 'air', 0.9); for (let y = -7; y < 0; y++) t.disc(7, y, 7, 6, 'stone'); t.box(6, 0, 11, 8, 2, 16, 'air'); t.put(3, 0, 6, 'torch'); t.put(11, 0, 8, 'torch'); t.put(7, 0, 2, 'diamondore'); t.put(8, 0, 2, 'goldore'); t.put(4, 0, 3, 'rubyore'); t.put(4, 1, 3, 'diamondore'); } },
  ship: { icon: '🏴‍☠️', label: 'Pirate ship', w: 9, d: 23, h: 15, build(t) {
    for (let y = 0; y < 4; y++) for (let z = 0; z < 23; z++) { const wide = min(3 + y * 0.4, 1 + (22 - z) * 0.6 + y * 0.3, 2.2 + z * 0.5 + y * 0.3); for (let x = 0; x < 9; x++) { const q = abs(x - 4); if (q <= wide) t.put(x, y, z, y === 3 && q > wide - 1 ? 'log' : y === 0 || q > wide - 1 || z < 1 ? 'planks' : y === 2 ? 'planks' : 'air'); } }
    t.box(1, 3, 1, 7, 5, 4, 'planks'); t.walls(1, 6, 1, 7, 6, 4, 'log'); t.box(3, 3, 5, 3, 3, 5, 'planks'); t.box(3, 3, 5, 5, 4, 5, 'planks'); t.box(3, 3, 6, 5, 3, 6, 'planks');
    for (const [z, top] of [[8, 13], [15, 11]]) { t.box(4, 3, z, 4, top, z, 'log'); for (let y = 5; y < top - 1; y++) t.box(1, y, z + 1, 7, y, z + 1, y === 8 ? 'black' : 'white'); }
    t.put(4, 14, 8, 'black');
  } },
  tnttower: { icon: '🧨', label: 'TNT tower', w: 3, d: 3, h: 7, build(t) { for (let y = 0; y < 6; y++) t.box(0, y, 0, 2, y, 2, y % 2 ? 'white' : 'tnt'); t.put(1, 6, 1, 'tnt'); } },
  // Only friends who build make this one, where there is no room for more.
  hut: { icon: '🛖', label: 'Hut', friends: true, w: 5, d: 5, h: 6, build(t) {
    t.box(0, 0, 0, 4, 3, 4, 'air'); t.walls(0, 0, 0, 4, 2, 4, 'planks'); t.box(0, -1, 0, 4, -1, 4, 'cobble');
    for (const x of [0, 4]) for (const z of [0, 4]) t.box(x, 0, z, x, 2, z, 'log');
    t.box(2, 0, 4, 2, 1, 4, 'air'); for (const [x, z] of [[0, 2], [4, 2], [2, 0]]) t.put(x, 1, z, 'glass');
    t.box(0, 3, 0, 4, 3, 4, 'hay'); t.box(1, 4, 1, 3, 4, 3, 'hay'); t.put(1, 0, 1, 'torch');
  } },
  tree: { icon: '🌳', label: 'Tree', grows: true, w: 5, d: 5, h: 8, build(t, rnd) { const h = 3 + floor(rnd() * 3); t.box(0, h - 1, 0, 4, h, 4, 'leaves'); for (const x of [0, 4]) for (const z of [0, 4]) if (rnd() < 0.7) t.put(x, h, z, 'air'); t.box(1, h + 1, 1, 3, h + 1, 3, 'leaves'); t.put(2, h + 2, 2, 'leaves'); t.put(1, h + 2, 2, 'leaves'); t.put(3, h + 2, 2, 'leaves'); t.put(2, h + 2, 1, 'leaves'); t.put(2, h + 2, 3, 'leaves'); t.box(2, 0, 2, 2, h, 2, 'log'); } },
  pinetree: { icon: '🌲', label: 'Pine', grows: true, w: 7, d: 7, h: 11, build(t, rnd) { const h = 7 + floor(rnd() * 3); for (let y = 2; y <= h; y++) { const r = y === h ? 0 : [0.4, 1, 1.6][(h - y) % 3] + (h - y) * 0.2; t.disc(3, y, 3, r, 'pineleaves'); } t.box(3, 0, 3, 3, h - 1, 3, 'log'); } },
  pinktree: { icon: '🌸', label: 'Blossom', grows: true, w: 7, d: 7, h: 8, build(t, rnd) { const h = 4 + floor(rnd() * 2); t.ball(3, h + 0.5, 3, 2.6, 'pinkleaves', 0.7); t.box(3, 0, 3, 3, h, 3, 'log'); } },
};
/** How many blocks a building covers when it is turned (0 to 3 quarter turns): [wide, deep]. */
export const sizeOf = (kind, turn) => (turn % 2 ? [BUILDS[kind].d, BUILDS[kind].w] : [BUILDS[kind].w, BUILDS[kind].d]);
/** Builds one with its corner at x, y, z, turned. */
export function stamp(kind, x, y, z, turn, put, rnd = Math.random) {
  const { w, d, build } = BUILDS[kind];
  build(tools((a, b, c, id) => { const [i, k] = turn === 0 ? [a, c] : turn === 1 ? [c, w - 1 - a] : turn === 2 ? [w - 1 - a, d - 1 - c] : [d - 1 - c, a]; put(x + i, y + b, z + k, id); }), rnd);
}
