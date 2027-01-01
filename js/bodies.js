// The bodies Isaac can start from: person, monster, robot, animal and blob.
//
// A body is a list of parts. Each part hangs from a joint, and joints hang from
// other joints, so moving an arm's joint moves the arm, its hand and whatever
// the hand is holding. Characters face +z, so their own left is +x.
//
// Joints with the same name do the same job on every body ("handL" is a front
// paw on an animal), which is why gloves, paint and walking work on all of them.

import { outline, pill, spin, ball, roundBox, foot } from './shapes.js?v=11';

const mix = (a, b, t) => a + (b - a) * t;

// part(name, joint it hangs from, joint position, shape name, scale, more)
//   more: at = where the shape sits inside its joint, rest = the joint's resting angles,
//         paint = paint square size, n = smoothness, group = colour it shares to begin with
const part = (name, parent, joint, shape, scale, more = {}) => ({
  name, parent, joint, shape, scale, at: [0, 0, 0], rest: [0, 0, 0], paint: 128, n: 9, ...more,
});

/** Both sides at once: makes nameL and nameR, the second one mirrored. */
const pair = (name, parent, joint, shape, scale, more = {}) => ['L', 'R'].map((side) => {
  const m = side === 'L' ? 1 : -1;
  const flip = ([x, y, z]) => [x * m, y, z];
  const rest = more.rest || [0, 0, 0];
  return part(name + side, parent.replace('*', side), flip(joint), shape, scale,
    { ...more, at: flip(more.at || [0, 0, 0]), rest: [rest[0], rest[1] * m, rest[2] * m] });
});

export const BODIES = {
  person: {
    label: 'Person', material: 'clay',
    colors: { head: '#f2b98f', torso: '#e4483b', arm: '#e4483b', hand: '#f2b98f', leg: '#2f5fc4', foot: '#4a3728' },
    face: { part: 'head', scale: 1, eyes: [0.36, 0.1], nose: [0, -0.12], mouth: [0, -0.5] },
    hat: { part: 'head', scale: 1 }, back: { part: 'torso', at: [0, 0.35, -1], scale: 1 },
    shapes: {
      head: () => spin(outline([[0, 0.37], [0.185, 0.332], [0.315, 0.205], [0.365, 0.02], [0.33, -0.17], [0.205, -0.31], [0, -0.36]]), { square: 2.08 }),
      torso: () => spin(outline([[0, 0.68], [0.15, 0.665], [0.25, 0.57], [0.272, 0.4], [0.252, 0.2], [0.262, 0.03], [0.225, -0.022], [0, -0.03]]), { square: 2.3 }),
      arm: () => spin(pill(0.092, 0.08, 0.36)),
      hand: () => ball(0.105, 0.115, 0.1),
      leg: () => spin(pill(0.13, 0.11, 0.4)),
      foot: () => foot(0.125, 0.15, 0.2),
    },
    build({ tall, wide, head }) {
      const leg = 0.4 * tall, up = mix(1, tall, 0.8), arm = 0.36 * mix(1, tall, 0.7), w = mix(1, wide, 0.45);
      const hip = leg + 0.1;
      return { hip, hold: 1, parts: [
        part('torso', 'hips', [0, 0, 0], 'torso', [wide, up, 0.8 * wide], { paint: 288, n: 14 }),
        part('head', 'torso', [0, 0.64 * up, 0], 'head', [head, head, head * 0.96], { at: [0, 0.3 * head, 0], paint: 352, n: 18 }),
        ...pair('arm', 'torso', [0.235 * wide, 0.545 * up, 0], 'arm', [w, arm / 0.36, w], { rest: [0, 0, 0.42] }),
        ...pair('hand', 'arm*', [0, -arm - 0.075, 0], 'hand', [w, w, w]),
        ...pair('leg', 'hips', [0.135 * wide, 0, 0], 'leg', [w, leg / 0.4, w]),
        ...pair('foot', 'leg*', [0, -leg - 0.05, 0.055], 'foot', [w, 1, w]),
      ] };
    },
  },

  monster: {
    label: 'Monster', material: 'fur', headless: true,
    colors: { torso: '#7d4fc9', arm: '#7d4fc9', hand: '#9a72dc', leg: '#7d4fc9', foot: '#9a72dc' },
    face: { part: 'torso', scale: 1.35, eyes: [0.36, 0.72], nose: [0, 0.42], mouth: [0, 0.02] },
    hat: { part: 'torso', scale: 1.32 }, back: { part: 'torso', at: [0, 0.35, -1], scale: 1.5 },
    shapes: {
      torso: () => spin(outline([[0, 1.36], [0.24, 1.31], [0.42, 1.12], [0.475, 0.86], [0.53, 0.58], [0.575, 0.3], [0.5, 0.07], [0.28, -0.05], [0, -0.08]]), { square: 2.2 }),
      arm: () => spin(pill(0.125, 0.14, 0.5)),
      hand: () => ball(0.185, 0.19, 0.17),
      leg: () => spin(pill(0.19, 0.17, 0.14)),
      foot: () => foot(0.21, 0.22, 0.29),
    },
    build({ tall, wide }) {
      const leg = 0.14 * tall, arm = 0.5 * mix(1, tall, 0.8), w = mix(1, wide, 0.4);
      return { hip: leg + 0.135, hold: 1.35, parts: [
        part('torso', 'hips', [0, 0, 0], 'torso', [wide, tall, 0.88 * wide], { paint: 416, n: 20 }),
        ...pair('arm', 'torso', [0.46 * wide, 0.82 * tall, 0], 'arm', [w, arm / 0.5, w], { rest: [0, 0, 0.36] }),
        ...pair('hand', 'arm*', [0, -arm - 0.12, 0], 'hand', [w, w, w]),
        ...pair('leg', 'hips', [0.27 * wide, 0.02, 0], 'leg', [w, leg / 0.14, w]),
        ...pair('foot', 'leg*', [0, -leg - 0.077, 0.09], 'foot', [w, 1, w]),
      ] };
    },
  },

  robot: {
    label: 'Robot', material: 'metal',
    colors: { head: '#8fa6b8', torso: '#6f8799', arm: '#56697a', hand: '#d9a02c', leg: '#56697a', foot: '#d9a02c' },
    face: { part: 'head', scale: 0.95, eyes: [0.45, 0.18], nose: [0, -0.12], mouth: [0, -0.52] },
    hat: { part: 'head', scale: 1.02, lift: 0.085 }, back: { part: 'torso', at: [0, 0.2, -1], scale: 1 },
    shapes: {
      head: () => roundBox(0.34, 0.265, 0.27, 0.085),
      torso: () => roundBox(0.34, 0.33, 0.235, 0.075),
      arm: () => spin(pill(0.07, 0.07, 0.36)),
      hand: () => roundBox(0.1, 0.105, 0.095, 0.04),
      leg: () => spin(pill(0.085, 0.085, 0.34)),
      foot: () => roundBox(0.135, 0.075, 0.2, 0.045),
    },
    build({ tall, wide, head }) {
      const leg = 0.34 * tall, up = mix(1, tall, 0.8), arm = 0.36 * mix(1, tall, 0.7), w = mix(1, wide, 0.45);
      return { hip: leg + 0.17, hold: 1, parts: [
        part('torso', 'hips', [0, 0, 0], 'torso', [wide, up, wide], { at: [0, 0.33 * up, 0], paint: 288, n: 12 }),
        part('head', 'torso', [0, 0.72 * up, 0], 'head', [head, head, head], { at: [0, 0.255 * head, 0], paint: 320, n: 12 }),
        ...pair('arm', 'torso', [0.41 * wide, 0.54 * up, 0], 'arm', [w, arm / 0.36, w], { rest: [0, 0, 0.16] }),
        ...pair('hand', 'arm*', [0, -arm - 0.12, 0], 'hand', [w, w, w]),
        ...pair('leg', 'hips', [0.17 * wide, 0.01, 0], 'leg', [w, leg / 0.34, w]),
        ...pair('foot', 'leg*', [0, -leg - 0.105, 0.05], 'foot', [w, 1, w]),
      ],
      trims: [
        { on: 'torso', kind: 'neck', pos: [0, 0.68 * up, 0], size: 0.1 },
        { on: 'torso', kind: 'joint', pos: [0.37 * wide, 0.54 * up, 0], size: 0.095 },
        { on: 'torso', kind: 'joint', pos: [-0.37 * wide, 0.54 * up, 0], size: 0.095 },
        { on: 'head', kind: 'bolt', pos: [0.34 * head, 0.255 * head, 0], size: 0.075, side: 1 },
        { on: 'head', kind: 'bolt', pos: [-0.34 * head, 0.255 * head, 0], size: 0.075, side: -1 },
      ] };
    },
  },

  animal: {
    label: 'Animal', material: 'fur', fourLegs: true,
    colors: { torso: '#c98a4b', head: '#c98a4b', snout: '#f1d9b8', ear: '#8c5a2e', arm: '#c98a4b', hand: '#f1d9b8', leg: '#c98a4b', foot: '#f1d9b8', tail: '#c98a4b' },
    face: { part: 'head', scale: 0.88, eyes: [0.42, 0.34], nose: [0, 0.35], mouth: [0, -0.42], muzzle: 'snout' },
    hat: { part: 'head', scale: 0.85, lift: 0.03 }, back: { part: 'torso', at: [0, 1, 0.15], scale: 1 },
    shapes: {
      torso: () => ball(0.29, 0.275, 0.45, (p, d) => { const k = 1 + 0.1 * d.z; p.x *= k; p.y *= k; }),
      head: () => spin(outline([[0, 0.29], [0.17, 0.265], [0.285, 0.13], [0.305, -0.03], [0.25, -0.19], [0.13, -0.265], [0, -0.28]]), { square: 2.2 }),
      snout: () => ball(0.165, 0.125, 0.175),
      ear: () => ball(0.085, 0.16, 0.045, (p) => { p.x *= 1 - p.y * 2.2; }),
      arm: () => spin(pill(0.105, 0.085, 0.26)),
      hand: () => foot(0.105, 0.14, 0.14),
      leg: () => spin(pill(0.125, 0.085, 0.26)),
      foot: () => foot(0.105, 0.14, 0.14),
      tail: () => spin(pill(0.05, 0.075, 0.3)),
    },
    build({ tall, wide, head }) {
      const leg = 0.26 * tall, w = mix(1, wide, 0.5), body = mix(1, tall, 0.25);
      return { hip: leg + 0.05, hold: 1, parts: [
        part('torso', 'hips', [0, 0.13, 0], 'torso', [wide, mix(1, wide, 0.7), body], { paint: 288, n: 14 }),
        part('head', 'torso', [0, 0.17, 0.38 * body], 'head', [head, head, head * 0.95], { at: [0, 0.2 * head, 0.06 * head], paint: 320, n: 16 }),
        part('snout', 'head', [0, 0, 0], 'snout', [head, head, head], { at: [0, 0.11 * head, 0.31 * head], paint: 160, n: 10 }),
        ...pair('ear', 'head', [0.2 * head, 0.4 * head, 0.02], 'ear', [head, head, head], { at: [0, 0.09 * head, 0], rest: [0, 0, -0.5], paint: 96, n: 8 }),
        ...pair('arm', 'hips', [0.15 * wide, 0.03, 0.26 * body], 'arm', [w, leg / 0.26, w]),
        ...pair('hand', 'arm*', [0, -leg - 0.03, 0.03], 'hand', [w, 1, w]),
        ...pair('leg', 'hips', [0.155 * wide, 0.03, -0.27 * body], 'leg', [w, leg / 0.26, w]),
        ...pair('foot', 'leg*', [0, -leg - 0.03, 0.03], 'foot', [w, 1, w]),
        part('tail', 'torso', [0, 0.12, -0.42 * body], 'tail', [w, w, w], { rest: [2.35, 0, 0] }),
      ],
      mounts: { L: { on: 'torso', pos: [0.31 * wide, 0.1, 0.05] }, R: { on: 'torso', pos: [-0.31 * wide, 0.1, 0.05] } } };
    },
  },

  blob: {
    label: 'Blob', material: 'jelly', headless: true,
    colors: { torso: '#5fc34a', arm: '#5fc34a', hand: '#5fc34a', foot: '#3f9d35' },
    face: { part: 'torso', scale: 1.25, eyes: [0.36, 0.5], nose: [0, 0.2], mouth: [0, -0.12] },
    hat: { part: 'torso', scale: 1.24 }, back: { part: 'torso', at: [0, 0.2, -1], scale: 1.4 },
    shapes: {
      torso: () => spin(outline([[0, 1.12], [0.2, 1.08], [0.37, 0.9], [0.46, 0.62], [0.55, 0.33], [0.62, 0.13], [0.52, 0.0], [0.28, -0.03], [0, -0.03]])),
      arm: () => spin(pill(0.1, 0.105, 0.17)),
      hand: () => ball(0.13, 0.13, 0.125),
      foot: () => foot(0.17, 0.2, 0.2),
    },
    build({ tall, wide }) {
      const w = mix(1, wide, 0.4);
      return { hip: 0.09, hold: 1.1, parts: [
        part('torso', 'hips', [0, 0, 0], 'torso', [wide, tall, 0.92 * wide], { paint: 416, n: 20 }),
        ...pair('arm', 'torso', [0.45 * wide, 0.55 * tall, 0.03], 'arm', [w, 1, w], { rest: [0, 0, 0.75] }),
        ...pair('hand', 'arm*', [0, -0.25, 0], 'hand', [w, w, w]),
        ...pair('foot', 'hips', [0.28 * wide, -0.02, 0.26 * wide], 'foot', [w, 1, w]),
      ] };
    },
  },
};

export const BODY_ORDER = ['person', 'monster', 'robot', 'animal', 'blob'];

/** The part's name without L or R, which is how colours and shapes are listed. */
export const kindOf = (name) => name.replace(/[LR]$/, '');
export const otherSide = (name) => (/L$/.test(name) ? name.slice(0, -1) + 'R' : /R$/.test(name) ? name.slice(0, -1) + 'L' : name);
