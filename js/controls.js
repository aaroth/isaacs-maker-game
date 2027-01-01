// Buttons shared by the character maker and the scene maker: little pictures of
// things, sliders and colour swatches.

import * as THREE from 'three';
import { h } from './ui.js?v=13';
import { CATALOG, buildPart, dispose } from './parts.js?v=13';
import { buildWall } from './things.js?v=13';
import { MOUTHS, buildMouth } from './mouths.js?v=13';
import { Puppet, blankCharacter } from './puppet.js?v=13';
import { wearSuit } from './suits.js?v=13';
import { photograph } from './studio.js?v=13';
import { pop } from './sound.js?v=13';

export const COLORS = ['#e4312b', '#ff7a1a', '#ffc21a', '#8fd129', '#2fa84f', '#19b8b0', '#35b6f2', '#2a62d8', '#6a3fd0', '#b04fe0', '#ff4fa0', '#ffb3cf',
  '#f7d0ac', '#e2a171', '#a8683c', '#6b3f22', '#ffffff', '#c3c9d1', '#6d7580', '#17181d'];

// ---------- pictures for the buttons ----------

const pictures = new Map();
export function pictureOf(kind, style) {
  const key = kind + '/' + style;
  if (pictures.has(key)) return pictures.get(key);
  let object, view = { size: 132, yaw: 0.35 }, clean;
  if (kind === 'body') {
    const p = new Puppet();
    p.show({ ...blankCharacter('', ''), body: style });
    p.still = true; p.pose();
    object = p.object; clean = () => p.free();
  } else if (kind === 'suit') {
    const p = new Puppet(), d = blankCharacter('', '');
    p.show(d);
    for (const [k, s] of [['eye', 'round'], ['mouth', 'smile']]) { const spot = p.spotFor(k, s); d.items.push({ id: k, kind: k, style: s, color: null, size: 1, turn: 0, pair: !!spot.pair, part: spot.part, at: spot.at }); }
    wearSuit(d, { style });
    p.show(d);
    p.still = true; p.pose();
    object = p.object; view = { size: 180, yaw: 0.4 }; clean = () => p.free();
  } else if (kind === 'mouth') {
    const m = buildMouth(style);
    if (!MOUTHS[style].solid) m.place((x, y, lift, out = new THREE.Vector3()) => out.set(x, y, lift - x * x * 0.9), 1);
    m.setOpen(style === 'smile' || style === 'lips' || style === 'sad' || style === 'straight' ? 0 : 0.35);
    object = m.object; view = { size: 132, yaw: style === 'beak' ? 0.7 : 0.12, pitch: 0.05 }; clean = () => dispose(object);
  } else if (kind === 'wall') {
    object = buildWall(); view = { size: 160, yaw: 0.25, pitch: 0.08, margin: 0.9 }; clean = () => dispose(object);
  } else {
    object = buildPart(kind, style);
    if (kind === 'thing') view = { size: 132, yaw: 0.5, pitch: 0.2, margin: 1.02 };
    if (kind === 'shoes') view = { size: 132, yaw: 0.9, pitch: 0.3, margin: 0.86 };
    if (kind === 'eye' || kind === 'nose') view = { size: 132, yaw: 0.25 };
    if (kind === 'weapon' && CATALOG.weapon[style].hold === 'up') object.rotation.z = -0.6;
    if (kind === 'weapon' && CATALOG.weapon[style].hold === 'aim') view = { size: 132, yaw: 1.15, pitch: 0.15 };
    if (style === 'bow') view = { size: 132, yaw: 1.3 };
    if (style === 'bigcannon') view = { size: 132, yaw: 0.95, pitch: 0.2, margin: 0.92 };
    object.userData.bend?.((x, y, lift, out = new THREE.Vector3()) => out.set(x, y, lift - x * x * 1.6), 1);
    if (kind === 'deco' && CATALOG.deco[style].stand === 'back') view = { size: 132, yaw: style === 'tail' || style === 'spikes' ? 1.1 : 0.3, pitch: 0.1 };
    if (kind === 'deco' && CATALOG.deco[style].stand === 'top') view = { size: 132, yaw: 0.5, pitch: 0.28 };
    clean = () => dispose(object);
  }
  const url = photograph(object, view).toDataURL();
  clean();
  pictures.set(key, url);
  return url;
}

// ---------- sliders and swatches ----------

/** A slider with a small and a big picture at its ends. mid: the value it snaps to (0 for a slider that goes both ways). */
export function slider(label, small, big, lo, hi, value, oninput, mid = null) {
  // Sliders move evenly in "times bigger", so the middle feels like the middle.
  const input = h('input', { type: 'range', min: '0', max: '1000', step: '1', 'aria-label': label });
  const to = (v) => (mid === 0 ? (v - lo) / (hi - lo) : Math.log(v / lo) / Math.log(hi / lo)), from = (u) => (mid === 0 ? lo + (hi - lo) * u : lo * Math.pow(hi / lo, u));
  input.value = String(Math.round(to(value) * 1000));
  input.addEventListener('input', () => { let v = from(input.value / 1000); const home = mid ?? 1; if (Math.abs(to(v) - to(home)) < 0.022) v = home; oninput(v); });
  return h('label.slide', { title: label }, h('span.slide-name', {}, label), h('span.slide-row', {}, h('span', {}, small), input, h('span', {}, big)));
}

/** The colours to choose from. pick(color) changes the colour, done() runs after. */
export function swatches(current, pick, done, extra = []) {
  return h('div.swatches', {}, [...extra, ...COLORS].map((c) => h('button.swatch' + (c === current ? '.on' : ''), {
    style: { background: c === 'rainbow' ? 'conic-gradient(#f33,#fa0,#fe3,#3c4,#3bf,#63f,#f4a,#f33)' : c }, 'aria-label': c === 'rainbow' ? 'Rainbow' : `Color ${c}`, onclick: () => { pop(); pick(c); done(); } })),
  h('label.swatch.mix', { title: 'Mix your own color' }, '＋', h('input', { type: 'color', value: /^#/.test(current || '') ? current : '#ff8800', 'aria-label': 'Mix your own color', oninput: (e) => pick(e.target.value), onchange: () => done() })));
}
