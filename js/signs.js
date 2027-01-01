// Signs to put in a level and write on: a small one on one post, and a big one
// on two. The writing is on both sides, and gets smaller until it all fits.

import * as THREE from 'three';
import { Pile, box, rod, ball, group, texture } from './build.js?v=15';
import { photograph } from './studio.js?v=15';
import { h, openDialog, checkIcon } from './ui.js?v=15';
import { pop } from './sound.js?v=15';

const { PI, sin, cos, min, max, abs, ceil, round } = Math;

export const SIGN_COLOR = '#d9a15f';
/** The most letters on one sign. */
export const LETTERS = 120;
// How wide and tall the board is, how high its middle is, where the posts are, and how sharp the writing is.
const SIZES = {
  small: { w: 1.3, h: 0.82, y: 1.06, posts: [0], r: 0.06, dots: 400 },
  big: { w: 3.4, h: 2, y: 2.1, posts: [-1.3, 1.3], r: 0.1, dots: 300 },
};
const sizeOfSign = (t) => SIZES[t.big ? 'big' : 'small'];
const FONT = (size) => `600 ${size}px Fredoka, ui-rounded, system-ui, sans-serif`;

/** Dark letters on a light board, and light ones on a dark board. */
export function inkOn(color) {
  const c = new THREE.Color(color || SIGN_COLOR).getHex(THREE.SRGBColorSpace);
  return (c >> 16) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11 > 125 ? '#3a2110' : '#ffffff';
}

/** Cuts a text into lines no wider than wide. A word that is too long by itself is cut too. */
function linesOf(x, text, wide, cut) {
  const out = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (let word of part.split(/\s+/).filter(Boolean)) {
      if (line && x.measureText(line + ' ' + word).width <= wide) { line += ' ' + word; continue; }
      if (line) out.push(line);
      if (cut) { let bits = [...word]; while (bits.length > 1 && x.measureText(bits.join('')).width > wide) { let n = bits.length - 1; while (n > 1 && x.measureText(bits.slice(0, n).join('')).width > wide) n--; out.push(bits.slice(0, n).join('')); bits = bits.slice(n); } word = bits.join(''); }
      line = word;
    }
    out.push(line);
  }
  return out;
}
/** Writes a text in the middle of a space, as big as it fits. */
export function writeText(x, text, w, hgt) {
  const wide = w * 0.88, tall = hgt * 0.84, fits = (lines, size) => lines.length * size * 1.12 <= tall && lines.every((l) => x.measureText(l).width <= wide);
  let size = round(hgt * 0.58), lines;
  const small = hgt * 0.1;
  for (;; size = max(1, round(size * 0.94 - 0.5))) { x.font = FONT(size); lines = linesOf(x, text, wide, size <= small); if (size <= 6 || fits(lines, size)) break; }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, w / 2, hgt / 2 + (i - (lines.length - 1) / 2) * size * 1.12 + size * 0.04));
  return { size, lines };
}

/** The front of the board: planks, and the writing. hint: an empty sign shows a pencil. */
function face(x, w, hgt, t, hint) {
  x.fillStyle = t.color || SIGN_COLOR; x.fillRect(0, 0, w, hgt);
  const planks = t.big ? 4 : 3;
  for (let i = 0; i < planks; i++) {
    const y = i * hgt / planks, tall = hgt / planks;
    x.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'; x.fillRect(0, y, w, tall);
    x.strokeStyle = 'rgba(60,30,8,.1)'; x.lineWidth = hgt / 170;
    for (let j = 1; j < 4; j++) { x.beginPath(); for (let k = 0; k <= 16; k++) x.lineTo(k / 16 * w, y + tall * j / 4 + sin(k * 0.8 + i * 2.3 + j * 1.7) * tall * 0.06); x.stroke(); }
    if (i) { x.fillStyle = 'rgba(45,22,5,.35)'; x.fillRect(0, y - hgt / 200, w, hgt / 100); }
  }
  x.fillStyle = inkOn(t.color);
  if (t.text) writeText(x, t.text, w, hgt); else if (hint) { x.globalAlpha = 0.6; writeText(x, '✏️', w, hgt); }
}

/** A sign, standing at the origin and facing z. */
export function buildSign(t, { hint = false } = {}) {
  const s = sizeOfSign(t), color = t.color || SIGN_COLOR, edge = new THREE.Color(color).multiplyScalar(0.55).getStyle(), p = new Pile(), top = s.y + s.h / 2;
  for (const x of s.posts) p.add(rod(s.r, s.r * 1.15, top + 0.06, 10), '#8a5a2e', [x, (top + 0.06) / 2, -0.005]).add(ball(s.r * 1.25, 10), '#a06a38', [x, top + 0.07, -0.005]);
  p.add(box(s.w, s.h, s.r * 2 + 0.06), edge, [0, s.y, 0]);
  const wide = s.w - 0.1, tall = s.h - 0.1, draw = (x, w, hgt) => face(x, w, hgt, t, hint), map = texture(round(wide * s.dots), round(tall * s.dots), draw);
  // The writing glows a little, so that it can be read at night.
  const board = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), new THREE.MeshStandardMaterial({ map, roughness: 0.85, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22 })), back = board.clone(), z = s.r + 0.034;
  back.geometry = board.geometry.clone(); back.material = board.material.clone();
  board.position.set(0, s.y, z); back.position.set(0, s.y, -z); back.rotation.y = PI;
  if (!document.fonts.check(FONT(20))) document.fonts.load(FONT(20)).then(() => { const c = map.image; draw(c.getContext('2d'), c.width, c.height); map.needsUpdate = true; }, () => {});
  const o = group(p.mesh({ cast: false, receive: false }), board, back);
  o.userData.map = map;
  return o;
}
/** A sign in its place in the level. */
export function placeSign(t) {
  const o = buildSign(t);
  o.position.set(t.x, t.y, t.z); o.rotation.y = t.turn || 0;
  o.updateMatrixWorld(true);
  return o;
}

/** What you bump into: a few boxes along the board, so that a sign that stands askew isn't a big square. Thick enough that fast shots don't skip over it. */
export function signBoxes(t) {
  const s = sizeOfSign(t), a = t.turn || 0, c = cos(a), d = -sin(a), thick = 0.22, straight = min(abs(c), abs(d)) < 0.01, n = straight ? 1 : ceil(s.w / 0.3), half = s.w / 2 / n;
  return Array.from({ length: n }, (_, i) => {
    const m = (i + 0.5) * 2 * half - s.w / 2, x = t.x + c * m, z = t.z + d * m, bx = max(thick, abs(c) * half), bz = max(thick, abs(d) * half);
    return { x0: x - bx, x1: x + bx, z0: z - bz, z1: z + bz, y0: t.y, y1: t.y + s.y + s.h / 2, vx: 0, vy: 0, vz: 0 };
  });
}
/** The middle of the writing, and from how far away it is shown on the screen. */
export const signSpot = (t) => ({ x: t.x, y: t.y + sizeOfSign(t).y, z: t.z, far: t.big ? 5.5 : 3.2 });

const pictures = {};
export const signPicture = (big) => (pictures[big] ||= photograph(buildSign({ big, text: big ? 'Hello!' : 'Hi!' }), { size: 132, yaw: 0.35, pitch: 0.1, margin: big ? 1.05 : 1.6 }).toDataURL());

/** Writing on a sign. Gives { text, big }. Whatever closes it, the writing is kept. */
export async function askSign({ text = '', big = false, color }) {
  const size = { small: null, big: null };
  const paper = h('textarea.sign-paper', {
    value: text, maxLength: LETTERS, placeholder: 'Write here!', 'aria-label': 'What the sign says', autocomplete: 'off', spellcheck: false, rows: 1,
    style: { background: color || SIGN_COLOR, color: inkOn(color) }, oninput: () => fit(),
    // The key that put the sign there may still be down.
    onkeydown: (e) => { if (e.repeat && !fresh) e.preventDefault(); else fresh = true; },
  });
  let fresh = false;
  paper.spellcheck = false;
  /** The letters in the box get smaller until they fit, like on the sign. */
  const fit = () => { let n = big ? 54 : 46; paper.style.paddingTop = '12px'; do { paper.style.fontSize = n + 'px'; n -= 2; } while (n > 16 && paper.scrollHeight > paper.clientHeight); paper.scrollTop = 0; };
  const choose = (on) => { big = on; size.small.classList.toggle('on', !on); size.big.classList.toggle('on', on); for (const k of ['small', 'big']) size[k].setAttribute('aria-pressed', String(size[k].classList.contains('on'))); paper.classList.toggle('big', on); fit(); };
  const chip = (k, label) => (size[k] = h('button.tile', { onclick: () => { pop(); choose(k === 'big'); paper.focus(); } }, h('img', { src: signPicture(k === 'big'), alt: '', draggable: false }), h('span', {}, label)));
  const done = openDialog((close) => h('div.form.sign-form', {}, h('h2', {}, 'What does the sign say?'), paper,
    h('div.sign-row', {}, chip('small', 'Small'), chip('big', 'Big'), h('button.done', { title: 'Done', 'aria-label': 'Done', onclick: () => { pop(); close(); } }, checkIcon()))));
  choose(big);
  setTimeout(() => { paper.focus(); paper.setSelectionRange(paper.value.length, paper.value.length); fit(); }, 60);
  const watch = new ResizeObserver(() => fit());                // an on-screen keyboard can make the box smaller
  watch.observe(paper);
  await done;
  watch.disconnect();
  return { text: paper.value.replace(/[ \t]+\n/g, '\n').trim(), big };
}
