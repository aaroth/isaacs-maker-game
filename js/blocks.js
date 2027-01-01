// The blocks that worlds in the game maker are built from: what each one is
// called, what it does, and what its sides look like. All the sides are painted
// on one big picture (the atlas), so a whole world can be drawn in a few goes.

import * as THREE from 'three';
import { dice, canvas } from './build.js?v=10';

const T = 32, CELL = 64, COLS = 16, ROWS = 8;       // a side is 32 dots wide, with 16 spare all around so far-away blocks don't smudge

// ---------- painting the sides ----------

const rnd = dice(77);
const dots = (x, colors, grain = 2, y0 = 0, y1 = T) => { for (let j = y0; j < y1; j += grain) for (let i = 0; i < T; i += grain) { x.fillStyle = colors[Math.floor(rnd() * colors.length)]; x.fillRect(i, j, grain, grain); } };
const px = (x, color, ...rects) => { x.fillStyle = color; for (const r of rects) x.fillRect(...r); };
const edge = (x, light, dark, w = 1) => { px(x, light, [0, 0, T, w], [0, 0, w, T]); px(x, dark, [0, T - w, T, w], [T - w, 0, w, T]); };
const GRASS = ['#6cc04a', '#67ba46', '#72c650', '#62b441'], DIRT = ['#9a6a42', '#92633d', '#a17047', '#8a5c38'], STONE = ['#9aa0a8', '#8f959d', '#a5abb2', '#878d95'];
const SAND = ['#f0dba0', '#ead394', '#f5e3ae', '#e4cb88'], SNOW = ['#ffffff', '#f3f8fd', '#fafdff', '#e9f1f9'], WOOD = ['#c1894f', '#b97f46', '#c99259'];

const bricks = (x, color, mortar, w = 16, hgt = 8) => {
  dots(x, color);
  for (let j = 0; j < T; j += hgt) { px(x, mortar, [0, j + hgt - 2, T, 2]); const off = (j / hgt) % 2 ? w / 2 : 0; for (let i = off; i <= T; i += w) px(x, mortar, [i - 2, j, 2, hgt]); }
};
const gem = (color, light, spots) => (x) => { dots(x, STONE); for (const [a, b] of spots) { px(x, color, [a, b + 2, 8, 4], [a + 2, b, 4, 8]); px(x, light, [a + 2, b + 2, 2, 2]); } };
const SPOTS = [[4, 4], [20, 6], [10, 16], [22, 22], [2, 24]];
const shiny = (main, light, dark) => (x) => {
  px(x, main, [0, 0, T, T]); edge(x, light, dark, 2);
  px(x, light, [6, 6, 10, 2], [6, 6, 2, 10], [20, 22, 6, 2]); px(x, dark, [24, 12, 2, 14], [12, 26, 14, 2]);
};
const plant = (stem, draw) => (x) => { px(x, stem, [15, 14, 2, 18], [11, 22, 4, 2], [17, 25, 4, 2]); draw(x); };

const TILES = {
  grassTop: (x) => { dots(x, GRASS); edge(x, 'rgba(255,255,255,.13)', 'rgba(20,70,10,.13)'); },
  grassSide: (x) => { dots(x, DIRT); dots(x, GRASS, 2, 0, 8); for (let i = 0; i < T; i += 2) px(x, GRASS[Math.floor(rnd() * 4)], [i, 8, 2, Math.floor(rnd() * 3) * 2]); },
  dirt: (x) => { dots(x, DIRT); edge(x, 'rgba(255,255,255,.1)', 'rgba(50,20,0,.13)'); },
  sand: (x) => { dots(x, SAND); edge(x, 'rgba(255,255,255,.2)', 'rgba(120,80,10,.12)'); },
  stone: (x) => { dots(x, STONE, 4); px(x, '#7d838b', [4, 10, 8, 2], [20, 20, 8, 2], [14, 28, 6, 2], [22, 6, 6, 2]); },
  snow: (x) => { dots(x, SNOW, 4); edge(x, 'rgba(255,255,255,.6)', 'rgba(90,120,170,.14)'); },
  snowSide: (x) => { dots(x, DIRT); dots(x, SNOW, 2, 0, 10); for (let i = 0; i < T; i += 4) px(x, '#ffffff', [i, 10, 4, Math.floor(rnd() * 3) * 2]); },
  ice: (x) => { dots(x, ['#a9def5', '#b6e5f8', '#9fd6f0'], 4); px(x, '#e2f6ff', [4, 6, 10, 2], [8, 8, 2, 6], [18, 18, 10, 2], [24, 12, 2, 6]); },
  water: (x) => { dots(x, ['#3f8fe0', '#3a88da', '#4597e6'], 4); px(x, '#7cbcf5', [4, 6, 8, 2], [18, 14, 10, 2], [8, 24, 8, 2]); },
  lava: (x) => { dots(x, ['#ff7a1a', '#ff8f1f', '#f2600f'], 4); px(x, '#ffd23f', [4, 4, 8, 4], [18, 10, 6, 6], [6, 20, 10, 4], [22, 24, 6, 4]); px(x, '#c93a08', [14, 2, 6, 2], [2, 14, 8, 2], [18, 20, 6, 2]); },
  bark: (x) => { dots(x, ['#7a5230', '#70492a', '#835a37']); for (let i = 0; i < T; i += 6) px(x, '#5b3a20', [i + (i % 4), 0, 2, T]); },
  logTop: (x) => { px(x, '#6d4728', [0, 0, T, T]); for (const [r, c] of [[2, '#d9ab6c'], [6, '#c4925a'], [8, '#d9ab6c'], [12, '#c4925a'], [14, '#d9ab6c']]) px(x, c, [r, r, T - r * 2, T - r * 2]); },
  leaves: (x) => { dots(x, ['#4aa843', '#43a03c', '#52b14a', '#3b9436']); for (let i = 0; i < 14; i++) px(x, i % 2 ? '#69c75d' : '#318530', [Math.floor(rnd() * 15) * 2, Math.floor(rnd() * 15) * 2, 4, 2]); },
  pineLeaves: (x) => { dots(x, ['#2f8058', '#2a7650', '#358a60', '#256b48']); for (let i = 0; i < 12; i++) px(x, i % 2 ? '#47a074' : '#1d5a3b', [Math.floor(rnd() * 15) * 2, Math.floor(rnd() * 15) * 2, 2, 4]); },
  pinkLeaves: (x) => { dots(x, ['#f7a6c8', '#f394bb', '#fbb8d4', '#ea84ae']); for (let i = 0; i < 12; i++) px(x, '#ffe0ec', [Math.floor(rnd() * 15) * 2, Math.floor(rnd() * 15) * 2, 4, 2]); },
  planks: (x) => { dots(x, WOOD); for (let j = 0; j < T; j += 8) { px(x, '#8c5a2c', [0, j + 7, T, 1], [(j * 5) % 24 + 4, j, 1, 8]); px(x, '#d9a56c', [0, j, T, 1]); } },
  brick: (x) => bricks(x, ['#c1503f', '#b64838', '#cc5b48'], '#e6d9cb'),
  castle: (x) => { bricks(x, ['#a9afb8', '#a0a6af', '#b2b8c0'], '#6f757f', 16, 16); px(x, '#c6ccd3', [0, 0, 14, 1], [16, 0, 14, 1], [0, 16, 6, 1], [8, 16, 14, 1]); },
  cobble: (x) => { px(x, '#666c75', [0, 0, T, T]); for (const [a, b, w, hh] of [[1, 1, 12, 8], [15, 1, 9, 10], [26, 2, 5, 8], [1, 11, 8, 9], [11, 11, 12, 8], [25, 12, 6, 10], [1, 22, 12, 9], [15, 21, 9, 10], [26, 24, 5, 7]]) { px(x, STONE[(a + b) % 4], [a, b, w, hh]); px(x, '#b7bdc4', [a, b, w, 1]); } },
  dark: (x) => { dots(x, ['#4a4358', '#423b50', '#534b62'], 4); px(x, '#332d40', [6, 8, 8, 2], [18, 22, 8, 2]); px(x, '#6a6080', [20, 6, 4, 2], [6, 24, 4, 2]); },
  moon: (x) => { dots(x, ['#c9c6cf', '#c1bec7', '#d1ced6'], 4); for (const [a, b, r] of [[6, 6, 8], [20, 18, 6], [8, 22, 4]]) { px(x, '#a5a2ad', [a, b, r, r]); px(x, '#dedce2', [a, b + r, r, 1]); } },
  glass: (x) => { x.clearRect(0, 0, T, T); px(x, 'rgba(190,232,250,.32)', [0, 0, T, T]); edge(x, 'rgba(255,255,255,.95)', 'rgba(150,200,225,.95)', 2); px(x, 'rgba(255,255,255,.75)', [6, 6, 2, 8], [10, 6, 2, 4], [22, 18, 2, 8]); },
  roof: (x) => { px(x, '#b5402f', [0, 0, T, T]); for (let j = 0; j < T; j += 8) for (let i = -4; i < T; i += 8) { const a = i + (j / 8 % 2 ? 4 : 0); px(x, '#cc5240', [a + 1, j, 6, 6]); px(x, '#e0705c', [a + 1, j, 6, 1]); px(x, '#8a2c1f', [a, j + 6, 8, 2]); } },
  hay: (x) => { dots(x, ['#e8c14a', '#dfb63e', '#f0cd5c'], 2); for (let i = 1; i < T; i += 5) px(x, '#c79a2b', [i, 0, 1, T]); px(x, '#b5402f', [0, 8, T, 2], [0, 22, T, 2]); },
  books: (x) => { px(x, '#a8713c', [0, 0, T, T]); ['#e4312b', '#2a62d8', '#2fa84f', '#ffc21a', '#6a3fd0', '#ff7a1a', '#19b8b0', '#f4f0e4'].forEach((c, i) => { px(x, c, [i * 4, 3 + (i % 3), 3, 11 - (i % 3)], [i * 4, 18 + ((i + 1) % 3), 3, 12 - ((i + 1) % 3)]); }); px(x, '#6e4520', [0, 14, T, 3], [0, 30, T, 2], [0, 0, T, 2]); },
  metal: (x) => { dots(x, ['#737b87', '#6d7581', '#79818d'], 4); edge(x, '#a4acb8', '#4a515b', 2); px(x, '#c4ccd6', [5, 5, 3, 3], [24, 5, 3, 3], [5, 24, 3, 3], [24, 24, 3, 3]); },
  check: (x) => { px(x, '#f6f6f2', [0, 0, T, T]); px(x, '#2b2f3a', [0, 0, 16, 16], [16, 16, 16, 16]); },
  goldOre: gem('#ffcf33', '#fff2a8', SPOTS), diamondOre: gem('#4fe0ea', '#d8fcff', SPOTS), rubyOre: gem('#f0385a', '#ffb3c2', SPOTS),
  gold: shiny('#f7c22e', '#fff0a0', '#c98d12'), diamond: shiny('#59dfe6', '#d6fbff', '#2a9fb0'),
  plain: (x) => { dots(x, ['#f4f4f4', '#ececec', '#fbfbfb'], 2); edge(x, '#ffffff', '#cfcfcf', 1); },
  lamp: (x) => { px(x, '#8a5a2a', [0, 0, T, T]); px(x, '#ffe9a0', [3, 3, 26, 26]); px(x, '#fffbe0', [7, 7, 18, 18]); px(x, '#8a5a2a', [15, 0, 2, T], [0, 15, T, 2]); },
  bounceTop: (x) => { px(x, '#23262f', [0, 0, T, T]); px(x, '#ff4fa0', [2, 2, 28, 28]); px(x, '#ff86c0', [6, 6, 20, 20]); px(x, '#ffd3e7', [11, 11, 10, 10]); },
  bounceSide: (x) => { px(x, '#ff4fa0', [0, 0, T, 9]); px(x, '#c92f78', [0, 7, T, 2]); px(x, '#3b4050', [0, 9, T, 23]); for (let i = 3; i < T; i += 8) for (let j = 10; j < T; j += 5) px(x, '#cdd4de', [i, j, 5, 2], [i + (j % 2 ? 0 : 4), j + 2, 1, 3]); },
  boost: (x) => { px(x, '#24304a', [0, 0, T, T]); for (const y of [3, 13, 23]) for (let i = 0; i < 7; i++) px(x, '#ffc93c', [15 - i * 2, y + i, 4, 2], [13 + i * 2, y + i, 4, 2]); },
  spikes: (x) => { x.clearRect(0, 0, T, T); for (let i = 0; i < 4; i++) for (let j = 0; j < 16; j++) { const w = 1 + j / 2.4; px(x, j < 5 ? '#ffffff' : '#b4bcc8', [i * 8 + 4 - w / 2, 14 + j, w, 1]); px(x, '#7e8794', [i * 8 + 4 + w / 2 - 1, 14 + j, 1, 1]); } px(x, '#5d6570', [0, 30, T, 2]); },
  tnt: (x) => { px(x, '#d8322a', [0, 0, T, T]); for (let i = 0; i < T; i += 8) { px(x, '#f05a48', [i, 0, 2, T]); px(x, '#a81f1a', [i + 6, 0, 2, T]); } px(x, '#fff6e4', [0, 10, T, 12]); px(x, '#24232b', [3, 12, 7, 2], [5, 12, 3, 8], [13, 12, 2, 8], [19, 12, 2, 8], [15, 14, 2, 3], [17, 16, 2, 3], [23, 12, 7, 2], [25, 12, 3, 8]); },
  tntTop: (x) => { px(x, '#d8322a', [0, 0, T, T]); for (let i = 4; i < T; i += 12) for (let j = 4; j < T; j += 12) { px(x, '#f6e6c8', [i - 2, j - 2, 8, 8]); px(x, '#4b3a30', [i, j, 4, 4]); } },
  surprise: (x) => { px(x, '#ffb81f', [0, 0, T, T]); edge(x, '#ffe08a', '#b97508', 2); px(x, '#b97508', [4, 4, 2, 2], [26, 4, 2, 2], [4, 26, 2, 2], [26, 26, 2, 2]); px(x, '#fff', [11, 7, 10, 3], [9, 9, 4, 4], [19, 9, 4, 5], [16, 13, 5, 3], [14, 15, 4, 5], [14, 23, 4, 4]); },
  usedBox: (x) => { px(x, '#a87a4a', [0, 0, T, T]); edge(x, '#c79a68', '#77522c', 2); px(x, '#77522c', [4, 4, 2, 2], [26, 4, 2, 2], [4, 26, 2, 2], [26, 26, 2, 2]); },
  cloud: (x) => { dots(x, ['#ffffff', '#f6faff', '#eef5fd'], 4); },
  ladder: (x) => { x.clearRect(0, 0, T, T); px(x, '#a56a35', [4, 0, 4, T], [24, 0, 4, T]); for (let j = 2; j < T; j += 8) { px(x, '#c98d52', [4, j, 24, 4]); px(x, '#7d4e24', [4, j + 4, 24, 1]); } },
  cactus: (x) => { px(x, '#4aa651', [0, 0, T, T]); for (let i = 2; i < T; i += 6) { px(x, '#388a41', [i, 0, 2, T]); for (let j = (i % 4) + 1; j < T; j += 7) px(x, '#f4f0d0', [i + 3, j, 1, 3]); } },
  redFlower: plant('#3d8f35', (x) => { px(x, '#e8352e', [10, 6, 12, 8], [12, 4, 8, 12]); px(x, '#ffd23f', [14, 8, 4, 4]); }),
  yellowFlower: plant('#3d8f35', (x) => { px(x, '#ffcf33', [10, 6, 12, 8], [12, 4, 8, 12]); px(x, '#a5622a', [14, 8, 4, 4]); }),
  blueFlower: plant('#3d8f35', (x) => { px(x, '#4f7df0', [10, 6, 12, 8], [12, 4, 8, 12]); px(x, '#ffffff', [14, 8, 4, 4]); }),
  tallGrass: (x) => { x.clearRect(0, 0, T, T); for (let i = 2; i < T - 2; i += 3) { const tall = 10 + Math.floor(rnd() * 16); px(x, GRASS[i % 4], [i, T - tall, 2, tall], [i + (i % 2 ? 1 : -1), T - tall - 3, 2, 4]); } },
  mushroom: (x) => { px(x, '#f6ead2', [13, 18, 6, 14]); px(x, '#d8322a', [6, 10, 20, 8], [9, 6, 14, 6]); px(x, '#ffffff', [9, 11, 4, 3], [17, 8, 4, 3], [20, 14, 3, 3]); },
  torch: (x) => { px(x, '#8a5a2a', [14, 14, 4, 18]); px(x, '#ff7a1a', [12, 5, 8, 9]); px(x, '#ffd23f', [13, 7, 6, 7]); px(x, '#fffbe0', [15, 9, 2, 5]); },
  candy: (x) => { px(x, '#ffffff', [0, 0, T, T]); for (let i = -T; i < T; i += 12) for (let j = 0; j < T; j++) px(x, '#f0385a', [i + j, j, 6, 1], [i + j + T, j, 6, 1]); },
  pumpkin: (x) => { px(x, '#f08a24', [0, 0, T, T]); for (let i = 0; i < T; i += 8) px(x, '#cf6d12', [i, 0, 2, T]); px(x, '#3b2210', [7, 9, 5, 5], [20, 9, 5, 5], [7, 19, 18, 3], [9, 22, 4, 3], [18, 22, 4, 3]); },
  web: (x) => { x.clearRect(0, 0, T, T); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; x.beginPath(); x.moveTo(16, 16); x.lineTo(16 + Math.cos(a) * 22, 16 + Math.sin(a) * 22); x.stroke(); } for (const r of [4, 8, 12, 16]) { x.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * 6.283; x.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); } x.stroke(); } },
};
const TILE_NAMES = Object.keys(TILES), tileAt = Object.fromEntries(TILE_NAMES.map((n, i) => [n, i]));

// ---------- the blocks ----------

// shape: cube (the usual), slab (half as tall), plant (two crossed pictures), water, ladder, spikes
// see: you can see through it (glass, leaves)   pass: you can walk through it
// hits: how many hits it takes to smash (0: it never breaks)   light: how much it shines (0 to 15)
const B = [];
const add = (key, label, group, tiles, more = {}) => {
  const [top, side = top, bottom = top] = [].concat(tiles);
  B.push({ id: B.length, key, label, group, shape: 'cube', hits: 2, light: 0, tint: null, see: false, pass: false, tiles: [side, side, top, bottom, side, side].map((n) => tileAt[n]), ...more });
};
add('air', 'Air', null, 'plain', { see: true, pass: true, shape: 'none' });
add('grass', 'Grass', 'nature', ['grassTop', 'grassSide', 'dirt'], { hits: 1 });
add('dirt', 'Dirt', 'nature', 'dirt', { hits: 1 });
add('sand', 'Sand', 'nature', 'sand', { hits: 1 });
add('stone', 'Stone', 'nature', 'stone', { hits: 3 });
add('snow', 'Snow', 'nature', ['snow', 'snowSide', 'dirt'], { hits: 1 });
add('ice', 'Slippery ice', 'nature', 'ice', { slippery: true });
add('water', 'Water', 'nature', 'water', { shape: 'water', see: true, pass: true, liquid: true, hits: 0 });
add('lava', 'Lava (hot!)', 'special', 'lava', { shape: 'water', see: true, pass: true, liquid: true, hurts: 1, hits: 0, light: 13 });
add('log', 'Tree trunk', 'nature', ['logTop', 'bark']);
add('leaves', 'Leaves', 'nature', 'leaves', { hits: 1 });
add('pinkleaves', 'Pink leaves', 'nature', 'pinkLeaves', { hits: 1 });
add('cactus', 'Cactus (ouch!)', 'nature', 'cactus', { touch: 0.5, hits: 1 });
add('dark', 'Dark rock', 'nature', 'dark', { hits: 3 });
add('moon', 'Moon rock', 'nature', 'moon', { hits: 3 });
add('planks', 'Wood', 'build', 'planks');
add('brick', 'Bricks', 'build', 'brick', { hits: 3 });
add('castle', 'Castle stone', 'build', 'castle', { hits: 3 });
add('cobble', 'Round stones', 'build', 'cobble', { hits: 3 });
add('roof', 'Roof', 'build', 'roof');
add('glass', 'Glass', 'build', 'glass', { see: true, glass: true, hits: 1 });
add('hay', 'Hay', 'build', 'hay', { hits: 1 });
add('books', 'Books', 'build', ['planks', 'books', 'planks']);
add('check', 'Checkers', 'build', 'check');
add('metal', 'Metal (never breaks)', 'build', 'metal', { hits: 0 });
add('goldore', 'Gold in rock', 'nature', 'goldOre', { hits: 4 });
add('rubyore', 'Rubies in rock', 'nature', 'rubyOre', { hits: 4 });
add('diamondore', 'Diamonds in rock', 'nature', 'diamondOre', { hits: 5 });
add('gold', 'Gold', 'build', 'gold', { hits: 4 });
add('diamond', 'Diamond', 'build', 'diamond', { hits: 5 });
add('candy', 'Candy', 'build', 'candy', { hits: 1 });
for (const [key, label, tint] of [['red', 'Red', '#e23a33'], ['orange', 'Orange', '#ff8a2a'], ['yellow', 'Yellow', '#ffd02e'], ['lime', 'Light green', '#8fd63a'], ['green', 'Green', '#2f9d4a'], ['sky', 'Light blue', '#4fbdf5'],
  ['blue', 'Blue', '#2c5fd6'], ['purple', 'Purple', '#8345d6'], ['pink', 'Pink', '#ff7fb8'], ['brown', 'Brown', '#84522e'], ['white', 'White', '#ffffff'], ['gray', 'Gray', '#8b929d'], ['black', 'Black', '#2a2d36']]) add(key, label, 'color', 'plain', { tint });
add('lamp', 'Lamp', 'special', 'lamp', { light: 15, hits: 1 });
add('torch', 'Torch', 'special', 'torch', { shape: 'plant', see: true, pass: true, light: 13, hits: 1 });
add('bounce', 'Bouncy', 'special', ['bounceTop', 'bounceSide', 'bounceSide'], { bounce: true });
add('boost', 'Speedy', 'special', 'boost', { boost: true });
add('spikes', 'Spikes (ouch!)', 'special', 'spikes', { shape: 'spikes', see: true, pass: true, hurts: 1, hits: 1 });
add('tnt', 'TNT', 'special', ['tntTop', 'tnt', 'tntTop'], { tnt: true, hits: 1 });
add('surprise', 'Surprise box', 'special', 'surprise', { surprise: true, hits: 1 });
add('usedbox', 'Empty box', null, 'usedBox');
add('cloud', 'Cloud', 'special', 'cloud', { hits: 1 });
add('ladder', 'Ladder', 'special', 'ladder', { shape: 'ladder', see: true, pass: true, climb: true, hits: 1 });
add('web', 'Sticky web', 'special', 'web', { shape: 'plant', see: true, pass: true, sticky: true, hits: 1 });
add('pineleaves', 'Pine leaves', 'nature', 'pineLeaves', { hits: 1 });
add('woodslab', 'Half wood', 'build', 'planks', { shape: 'slab', see: true });
add('stoneslab', 'Half stone', 'build', 'castle', { shape: 'slab', see: true, hits: 3 });
add('redflower', 'Red flower', 'nature', 'redFlower', { shape: 'plant', see: true, pass: true, hits: 1 });
add('yellowflower', 'Yellow flower', 'nature', 'yellowFlower', { shape: 'plant', see: true, pass: true, hits: 1 });
add('blueflower', 'Blue flower', 'nature', 'blueFlower', { shape: 'plant', see: true, pass: true, hits: 1 });
add('tallgrass', 'Tall grass', 'nature', 'tallGrass', { shape: 'plant', see: true, pass: true, hits: 1 });
add('mushroom', 'Mushroom', 'nature', 'mushroom', { shape: 'plant', see: true, pass: true, hits: 1 });
add('pumpkin', 'Pumpkin', 'nature', 'pumpkin', { hits: 1 });

export const BLOCKS = B;
/** Block numbers by name: ID.grass */
export const ID = Object.fromEntries(B.map((b) => [b.key, b.id]));
export const GROUPS = [['nature', '🌳', 'Nature'], ['build', '🧱', 'Building'], ['color', '🎨', 'Colors'], ['special', '✨', 'Special']];
export const blocksIn = (group) => B.filter((b) => b.group === group);

// Quick lookups by number, for the parts that look at thousands of blocks.
const table = (Kind, fn) => Kind.from({ length: 256 }, (_, i) => (B[i] ? fn(B[i]) : 0));
export const SOLID = table(Uint8Array, (b) => (b.pass ? 0 : 1));                                          // you bump into it
export const OPAQUE = table(Uint8Array, (b) => (b.see || b.shape !== 'cube' ? 0 : 1));                    // it hides what is behind it
export const TALL = table(Float32Array, (b) => (b.pass ? 0 : b.shape === 'slab' ? 0.5 : 1));
export const LIGHT = table(Uint8Array, (b) => b.light);
export const LIQUID = table(Uint8Array, (b) => (b.liquid ? 1 : 0));

// ---------- the atlas ----------

let sheet = null, atlas = null;
function paintSheet() {
  if (sheet) return sheet;
  sheet = canvas(COLS * CELL, ROWS * CELL, (x) => {
    TILE_NAMES.forEach((name, i) => {
      const tile = canvas(T, T, (c) => TILES[name](c)), cx = (i % COLS) * CELL, cy = Math.floor(i / COLS) * CELL, pad = (CELL - T) / 2;
      x.save();
      x.beginPath(); x.rect(cx, cy, CELL, CELL); x.clip();
      for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) x.drawImage(tile, cx + pad + dx, cy + pad + dy);
      x.restore();
    });
  });
  return sheet;
}

/** One little picture by itself. */
export const tilePicture = (name) => canvas(T, T, (c) => TILES[name](c));

export function blockAtlas() {
  if (atlas) return atlas;
  atlas = new THREE.CanvasTexture(paintSheet());
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.anisotropy = 4;
  atlas.flipY = false;
  return atlas;
}
/** Where a side is on the atlas: [u0, v0, u1, v1]. */
export const uvOf = (tile) => {
  const cx = (tile % COLS) * CELL + (CELL - T) / 2, cy = Math.floor(tile / COLS) * CELL + (CELL - T) / 2, w = COLS * CELL, hh = ROWS * CELL, in_ = 0.02;
  return [(cx + in_) / w, (cy + in_) / hh, (cx + T - in_) / w, (cy + T - in_) / hh];
};

// ---------- little pictures for the buttons ----------

const icons = new Map();
/** A picture of a block, as if standing in front of you. */
export function blockIcon(id) {
  if (icons.has(id)) return icons.get(id);
  const b = B[id], s = 96, from = paintSheet();
  const c = canvas(s, s, (x) => {
    x.imageSmoothingEnabled = false;
    const side = (tile, a, bb, cc, d, e, f, dark, part = 1) => {
      const sx = (tile % COLS) * CELL + (CELL - T) / 2, sy = Math.floor(tile / COLS) * CELL + (CELL - T) / 2;
      const one = canvas(T, T, (y) => {
        y.drawImage(from, sx, sy + T * (1 - part), T, T * part, 0, 0, T, T * part);
        if (b.tint) { y.globalCompositeOperation = 'multiply'; y.fillStyle = b.tint; y.fillRect(0, 0, T, T); }
        y.globalCompositeOperation = 'source-atop'; y.fillStyle = `rgba(20,20,50,${dark})`; y.fillRect(0, 0, T, T);
      });
      x.setTransform(a, bb, cc, d, e, f);
      x.drawImage(one, 0, 0);
    };
    if (['plant', 'ladder', 'spikes'].includes(b.shape)) { side(b.tiles[0], 2.7, 0, 0, 2.7, 5, 5, 0); return; }
    const k = 1.36, low = b.shape === 'slab' ? 22 : 0, part = low ? 0.5 : 1;      // 32 dots wide becomes 43
    side(b.tiles[0], k, k * 0.5, 0, k, 4.5, 26 + low, 0.12, part);
    side(b.tiles[4], k, -k * 0.5, 0, k, 48, 47.7 + low, 0.3, part);
    side(b.tiles[2], k, k * 0.5, -k, k * 0.5, 48, 4.3 + low, 0);
  }).toDataURL();
  icons.set(id, c);
  return c;
}
