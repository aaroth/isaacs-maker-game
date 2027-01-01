// The game machine: an arcade cabinet to put in a game. Walk up to it, and it
// makes new games, or plays one you made before. What it shows on the screen is
// in arcade.js, and how it makes games is in newgame.js.

import * as THREE from 'three';
import { Pile, box, rod, ball, group, texture } from './build.js?v=15';
import { photograph } from './studio.js?v=15';

const { floor, sin } = Math;
export const MACHINE_COLOR = '#6a3fd0';
/** How close you have to stand to play it. */
export const REACH = 2.3;

const FRAMES = 4;
let pictures = null;
/** What is on the little screen and the sign on top. All machines share them. */
function screens() {
  if (pictures) return pictures;
  const show = texture(128 * FRAMES, 96, (x, w, hgt) => {
    for (let f = 0; f < FRAMES; f++) {
      const o = f * 128, dot = (px, py, a, b, c) => { x.fillStyle = c; x.fillRect(o + px, py, a, b); };
      dot(0, 0, 128, 96, '#0d1440');
      for (let i = 0; i < 14; i++) dot((i * 37) % 124, (i * 23) % 56, 2, 2, (i + f) % 3 ? '#8fa3ff' : '#ffffff');
      for (let i = -1; i < 9; i++) { dot(i * 16 + f * 4, 78, 15, 18, '#2fa84f'); dot(i * 16 + f * 4, 78, 15, 4, '#8fd129'); }
      // A hero who jumps over a green blob to a coin.
      const up = [0, 14, 20, 10][f];
      dot(28, 56 - up, 14, 12, '#ffcf9a'); dot(26, 52 - up, 18, 5, '#e4312b'); dot(28, 68 - up, 14, 10, '#2a62d8'); dot(38, 60 - up, 3, 3, '#111111');
      dot(70 - f * 5, 66, 16, 12, '#7be04a'); dot(73 - f * 5, 69, 3, 3, '#111111'); dot(80 - f * 5, 69, 3, 3, '#111111');
      dot(102, 44 + (f % 2) * 3, 10, 12, '#ffc93c'); dot(105, 47 + (f % 2) * 3, 4, 6, '#fff3b0');
    }
  });
  show.repeat.set(1 / FRAMES, 1); show.wrapS = THREE.RepeatWrapping; show.magFilter = THREE.NearestFilter; show.generateMipmaps = false; show.minFilter = THREE.LinearFilter;
  const name = texture(256, 72, (x, w, hgt) => {
    x.fillStyle = '#ffc93c'; x.fillRect(0, 0, w, hgt); x.fillStyle = '#e4312b'; x.fillRect(7, 7, w - 14, hgt - 14);
    x.fillStyle = '#ffffff'; x.font = "400 50px 'Luckiest Guy', Fredoka, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GAMES', w / 2, hgt / 2 + 5);
  });
  return (pictures = { show, name });
}

/** The machine, standing at the origin and facing z. It is about 2 tall. */
export function buildMachine({ color } = {}) {
  const main = color || MACHINE_COLOR, dark = '#242a4d', p = new Pile(), { show, name } = screens();
  p.add(box(0.98, 0.9, 0.78), main, [0, 0.45, 0]).add(box(0.98, 1.12, 0.5), main, [0, 1.42, -0.14]);
  for (const s of [-1, 1]) {
    p.add(box(0.06, 1.98, 0.62), dark, [s * 0.52, 0.99, -0.1]).add(box(0.06, 0.94, 0.84), dark, [s * 0.52, 0.47, 0]).add(box(0.06, 0.34, 0.8), dark, [s * 0.52, 1.84, 0.02]);
    p.add(box(0.012, 0.5, 0.3), '#ffc93c', [s * 0.556, 0.55, 0.05], [0.5, 0, 0]);
  }
  p.add(box(1.0, 0.3, 0.72), dark, [0, 1.85, 0.02]);                                             // the top, with the sign on it
  p.add(box(0.86, 0.66, 0.04), '#10142e', [0, 1.34, 0.125], [-0.16, 0, 0]);                       // around the screen
  p.add(box(0.98, 0.07, 0.42), dark, [0, 0.95, 0.26], [0.2, 0, 0]);                               // where the buttons are
  p.add(rod(0.022, 0.022, 0.17, 8), '#c9d2dc', [-0.25, 1.05, 0.27]).add(ball(0.062, 12), '#e4312b', [-0.25, 1.15, 0.27]);
  for (const [x, z, c] of [[0.08, 0.3, '#ffc93c'], [0.22, 0.22, '#35b6f2'], [0.36, 0.3, '#8fd129']]) p.add(rod(0.05, 0.05, 0.05, 14), c, [x, 1.0 - (z - 0.26) * 0.2, z], [0.2, 0, 0]);
  p.add(box(0.34, 0.3, 0.03), dark, [0, 0.42, 0.395]).add(box(0.05, 0.1, 0.02), '#ffc93c', [-0.07, 0.45, 0.415]).add(box(0.05, 0.1, 0.02), '#ffc93c', [0.07, 0.45, 0.415]);
  const lit = (map, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  const screen = lit(show, 0.76, 0.56), top = lit(name, 0.94, 0.25);
  screen.position.set(0, 1.343, 0.15); screen.rotation.x = -0.16; top.position.set(0, 1.85, 0.386);
  const o = group(p.mesh({ rough: 0.45, cast: false, receive: false }), screen, top);
  o.userData.tick = (t) => { show.offset.x = floor(t * 4) % FRAMES / FRAMES; top.material.color.setScalar(0.88 + sin(t * 5) * 0.12); };
  return o;
}
/** The machine in its place in the level. */
export function placeMachine(t) {
  const o = buildMachine(t);
  o.position.set(t.x, t.y, t.z); o.rotation.y = t.turn || 0;
  o.updateMatrixWorld(true);
  return o;
}
let picture = null;
export const machinePicture = () => (picture ||= photograph(buildMachine(), { size: 200, yaw: 0.45, pitch: 0.14 }).toDataURL());
