// What everybody does in a scene, and when.
//
// Each item in a scene can have acts: [{ id, kind, t, dur, ... }], t and dur in seconds:
//   go:  path = [[x, y, z], ...]      walks, drives or flies along a path
//   do:  move = a name from MOVES     (grab also has style: which weapon)
//   say: sound = the id of a recording, voice = a name from VOICES
// An action lasts as long as its block in the timeline: someone who falls down
// gets up again at the end of it. Only grabbing a weapon, and a rocket ship taking
// off or landing, are for good.
// poseAt() works out where someone is and what they are doing at any time, so the
// movie can be played, stopped and started anywhere.

const { min, max, sin, abs, PI, hypot, atan2, round } = Math;

export const MOVES = {
  launch: { icon: '🚀', label: 'Take off', dur: 5, who: 'rocket' },
  land: { icon: '🛬', label: 'Land', dur: 4, who: 'rocket' },
  wave: { icon: '👋', label: 'Wave', dur: 2.2, who: 'char' },
  jump: { icon: '🦘', label: 'Jump', dur: 1.5 },
  fight: { icon: '⚔️', label: 'Fight', dur: 1.3, who: 'fighter' },
  grab: { icon: '🫳', label: 'Grab', dur: 0.9, who: 'char' },
  dance: { icon: '🕺', label: 'Dance', dur: 3 },
  cheer: { icon: '🙌', label: 'Cheer', dur: 2.25, who: 'char' },
  spin: { icon: '🌀', label: 'Spin', dur: 1.4 },
  fall: { icon: '😵', label: 'Fall down', dur: 3 },
  shake: { icon: '😱', label: 'Shake', dur: 1.6 },
  fly: { icon: '🪽', label: 'Fly', dur: 3 },
  grow: { icon: '🐘', label: 'Grow', dur: 3 },
  shrink: { icon: '🐜', label: 'Shrink', dur: 3 },
  hide: { icon: '💨', label: 'Vanish', dur: 2.5 },
};

// What a recorded voice can sound like. rate: how fast it plays.
export const VOICES = {
  mine: { icon: '🙂', label: 'My voice', rate: 1 },
  high: { icon: '🐿️', label: 'Squeaky', rate: 1.42 },
  low: { icon: '👹', label: 'Deep', rate: 0.74 },
  robot: { icon: '🤖', label: 'Robot', rate: 1, robot: true },
};

export const ease = (u) => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
export const mixAngle = (a, b, k) => a + atan2(sin(b - a), Math.cos(b - a)) * k;
const byTime = (a, b) => a.t - b.t;
export const actsOf = (item, kind) => (item.acts || []).filter((a) => a.kind === kind).sort(byTime);
export const endOf = (act) => act.t + act.dur;

/** How many seconds a scene lasts: until everybody is done, or longer if it was made longer. */
export function lengthOf(scene) {
  let end = scene.length || 4;
  for (const i of scene.items) for (const a of i.acts || []) end = max(end, endOf(a) + 0.5);
  return end;
}

// ---------- paths ----------

const measured = new WeakMap();
function lengths(path) {
  if (!measured.has(path)) { let sum = 0; measured.set(path, path.map((p, i) => (sum += i ? hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) : 0))); }
  return measured.get(path);
}
export const pathLength = (path) => lengths(path).at(-1);

/** The point a part (0 to 1) of the way along a path. */
export function along(path, u) {
  const sums = lengths(path), at = max(0, min(1, u)) * sums.at(-1);
  let i = 1;
  while (i < path.length - 1 && sums[i] < at) i++;
  const a = path[i - 1], b = path[i] || a, gap = (sums[i] ?? 0) - sums[i - 1], k = gap > 0 ? (at - sums[i - 1]) / gap : 0;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Turns a wobbly finger line into a smooth path with evenly spaced points. */
export function smooth(points) {
  let p = points;
  for (let n = 0; n < 3; n++) p = p.map((q, i) => (i === 0 || i === p.length - 1 ? q : q.map((v, k) => (p[i - 1][k] + v * 2 + p[i + 1][k]) / 4)));
  const long = pathLength(p), n = max(2, min(60, round(long / 0.25) + 1));
  return Array.from({ length: n }, (_, i) => along(p, i / (n - 1)).map((v) => round(v * 100) / 100));
}

/** The first part of a path, up to u. */
export function cutPath(path, u) {
  const n = max(2, round(path.length * u) + 1);
  return Array.from({ length: n }, (_, i) => along(path, u * i / (n - 1)));
}

// ---------- putting acts in order ----------

/** Adds an act, making room for it. Two of the same kind never happen at once. */
export function insert(item, act) {
  item.acts = item.acts || [];
  for (const a of actsOf(item, act.kind)) {
    if (a === act || !(a.t <= act.t && act.t < endOf(a) - 0.05)) continue;
    if (act.kind === 'go' && act.t - a.t > 0.2) {   // change of plan: stop the old path here
      a.path = cutPath(a.path, pace(item, (act.t - a.t) / a.dur));
      a.dur = act.t - a.t;
    } else act.t = endOf(a);
  }
  if (!item.acts.includes(act)) item.acts.push(act);
  settle(item, act);
}

/** After an act was moved or made longer, pushes the ones it bumps into to later. */
export function settle(item, act) {
  const line = actsOf(item, act.kind).filter((a) => a !== act);
  for (const a of line) if (a.t < act.t && act.t < endOf(a)) act.t = endOf(a);
  let end = endOf(act);
  for (const a of line) if (a.t >= act.t) { if (a.t < end) a.t = end; end = endOf(a); }
}

// ---------- where everybody is ----------

export const isRocket = (item) => item.type === 'thing' && item.style === 'rocket';
/** How far along its path something is. A rocket ship starts and stops gently. */
const pace = (item, u) => (isRocket(item) ? u * 0.3 + ease(u) * 0.7 : u);
const TURNS = new Set(['car', 'boat', 'plane', 'bigcannon']);    // things that point where they are going
const FACE = 0.3;                                                // seconds it takes to turn around

export function poseAt(item, t) {
  const char = item.type === 'char', points = char || TURNS.has(item.style);
  const p = { x: item.x, y: item.y, z: item.z, turn: item.turn || 0, tip: item.tip || 0, size: item.size, flip: item.flip,
    walk: 0, far: 0, speed: 0, act: null, say: null, hidden: false, puff: null, grabbed: null, fight: null };
  const rocket = isRocket(item) ? rocketry(item, p) : null;
  let turn = p.turn;
  for (const g of actsOf(item, 'go')) {
    if (t < g.t) break;
    rocket?.before(g.t);
    const long = pathLength(g.path), u = pace(item, min(1, (t - g.t) / g.dur)), from = [p.x, p.y, p.z];
    // Always start from where they are, even if that changed after the path was made.
    const spot = (v) => { v = max(0, min(1, v)); const q = along(g.path, v); return q.map((n, i) => n + (from[i] - g.path[0][i]) * (1 - v)); };
    [p.x, p.y, p.z] = spot(u);
    p.far += long * u;
    if (u < 1) { p.walk = min(1, (t - g.t) * 7, (endOf(g) - t) * 7); p.speed = long / g.dur; }
    rocket?.along(g, t, spot, u, long);
    if (points && long > 0.05) {
      const step = 0.2 / max(0.4, long), a = spot(u - step), b = spot(u + step), dx = b[0] - a[0], dz = b[2] - a[2];
      if (hypot(dx, dz) > 0.02) turn = mixAngle(turn, atan2(dx, dz), ease((t - g.t) / FACE));
      if (char) turn = mixAngle(turn, item.turn || 0, ease((t - endOf(g)) / FACE));      // done walking: look back
    }
  }
  p.turn = turn;
  rocket?.lift(t);
  for (const a of actsOf(item, 'do')) {
    if (t < a.t) break;
    const s = t - a.t, left = a.dur - s, on = left > 0;
    if (a.move === 'grab') { if (s > 0.4) p.grabbed = [...(p.grabbed || []), a.style]; if (on) p.act = { name: 'grab', t: s, dur: a.dur }; continue; }
    if (a.move === 'hide') { if (on) p.hidden = true; if (s < 0.5) p.puff = s / 0.5; else if (left < 0.1 && left > -0.4) p.puff = (0.1 - left) / 0.5; continue; }
    if (!on) continue;
    const k = ease(min(s, left) / 0.4);
    switch (a.move) {
      case 'spin': p.turn += ease(s / a.dur) * PI * 2 * max(1, round(a.dur / 0.7)); break;
      case 'shake': p.x += sin(s * 47) * 0.045 * k * item.size; break;
      case 'fall': p.tip += 1.5 * ease(min(s / 0.45, left / 0.6)); break;
      case 'fly': p.y += (1.4 * ease(min(s, left) / 0.7) + sin(s * 3) * 0.1 * k) * max(0.6, item.size); if (rocket) p.burn = max(p.burn, 0.6 * k); break;
      case 'grow': p.size *= 1 + k; break;
      case 'shrink': p.size *= 1 - 0.7 * k; break;
      case 'jump': if (!char) { const n = max(1, round(a.dur / 0.75)); p.y += abs(sin(s / a.dur * n * PI)) * 0.55 * item.size; } break;
      case 'dance': if (!char) { p.tip += sin(s * 8) * 0.16 * k; p.y += abs(sin(s * 8)) * 0.1 * k; } break;
      default:
    }
    if (a.move === 'fight') p.fight = { s, dur: a.dur, k: ease(min(s, left) / FACE) };
    if (char) p.act = { name: a.move, t: s, dur: a.dur };
  }
  for (const a of actsOf(item, 'say')) if (t >= a.t && t < endOf(a)) p.say = { sound: a.sound, t: (t - a.t) * (VOICES[a.voice] || VOICES.mine).rate, dur: a.dur };
  return p;
}

// ---------- rocket ships ----------

const SKY = 26;                                     // how high a rocket ship is when it is gone
const wait = (dur) => min(1.4, dur * 0.3);          // seconds it stands shaking before it goes up
const unit = (v, least = 0.1) => { const n = hypot(...v); return n > least ? v.map((x) => x / n) : null; };

/**
 * The flying part of poseAt. It adds to the pose:
 *   burn: how hard the engine burns, 0 to 1
 *   nose: which way the nose points while it flies, if that is not straight ahead
 *   away: it took off and is gone
 */
function rocketry(item, p) {
  const lifts = actsOf(item, 'do').filter((a) => a.move === 'launch' || a.move === 'land'), up = [-sin(p.tip), abs(Math.cos(p.tip)), 0];
  let nose = up, landed = 0;
  p.burn = 0; p.away = false;
  const lean = (to, k) => { nose = unit(nose.map((n, i) => n + (to[i] - n) * k)) || to; };
  // It comes down on the ground, or back on the spot in the air where it was put.
  const floorNow = (away) => (away && p.y === item.y ? item.y : 0);
  let away = lifts[0]?.move === 'land';             // something that lands first has to come from somewhere
  /** Goes through the take-offs and landings that are over by time t. */
  const upTo = (t) => { while (lifts[landed] && endOf(lifts[landed]) <= t) { const a = lifts[landed++]; if (a.move === 'land') p.y = floorNow(away); away = a.move === 'launch'; } };
  return {
    before: upTo,

    /** Flies nose first along a path. A path that ends on the ground is a landing: then it comes down tail first. */
    along(g, t, spot, u, long) {
      const step = 0.4 / max(0.8, long), a = spot(u - step), b = spot(u + step), d = b.map((n, i) => n - a[i]);
      if (g.path.at(-1)[1] < 0.4) d[1] = abs(d[1]);
      const way = unit(d, 0.01) || up, straight = ease(p.y / 1.4);          // upright near the ground
      const to = unit(up.map((n, i) => n + (way[i] - n) * straight)) || way, over = t - endOf(g);
      lean(to, ease((t - g.t) / 0.5)); lean(up, ease(over / 0.7));
      // Afterwards it stops on the ground, or hangs in the air on a little flame.
      const rest = p.y > 0.3 ? 0.35 : 0;
      p.burn = over > 0 ? rest + (1 - rest) * (1 - ease(over / 0.5)) : ease((t - g.t) / 0.35);
      p.nose = ease(over / 0.7) < 1 ? nose : null;
    },

    lift(t) {
      upTo(t);
      const a = lifts[landed];
      if (a && t >= a.t) {
        const s = t - a.t;
        if (a.move === 'launch') {
          const hold = wait(a.dur), u = max(0, (s - hold) / (a.dur - hold)), h = SKY * u ** 2.6;
          p.x += up[0] * h + sin(s * 61) * 0.022 * item.size * ease(s / 0.5) * (1 - ease(h / 3)); p.y += up[1] * h;
          p.burn = max(p.burn, s < hold ? 0.55 * ease(s / 0.4) : 0.55 + 0.45 * ease((s - hold) / 0.4));
        } else {
          const floor = floorNow(away), u = min(1, s / (a.dur * 0.88)), h = away ? SKY * 0.62 * (1 - u) ** 2 : (p.y - floor) * (1 - ease(u));
          p.y = floor + (away ? up[1] : 1) * h; if (away) p.x += up[0] * h;
          p.burn = u < 1 ? max(0.45, 1 - u * 0.5) : 0.45 * max(0, 1 - (s / a.dur - 0.88) / 0.1);
        }
        return;
      }
      if (away) { p.away = p.hidden = true; p.burn = 0; }
    },
  };
}

// ---------- fighting ----------

export const ROUND = 1.3;                           // seconds from one swing or shot to the next
export const SHOTS = {
  bow: { color: '#a5713c', size: [0.022, 0.022, 0.3], speed: 11 },
  blaster: { color: '#ff4fd8', size: [0.06, 0.06, 0.2], speed: 11, glow: true },
  cannon: { color: '#3c454f', size: [0.1, 0.1, 0.16], speed: 9, boom: 1, smoke: true },
  bigcannon: { color: '#23272e', size: [0.13, 0.13, 0.13], speed: 9, boom: 1.1, smoke: true, arc: 0.35 },
  bomb: { color: '#23272e', size: [0.13, 0.13, 0.13], speed: 6, boom: 1.3, arc: 1 },
  wand: { color: '#ffe14d', size: [0.09, 0.09, 0.09], speed: 8, glow: true, boom: 0.5, stars: true },
};
export const canFight = (item, hold) => (item.type === 'char' ? !!(hold?.L || hold?.R) || (item.acts || []).some((a) => a.move === 'grab') : item.type === 'weapon' && !!SHOTS[item.style]);

/** The noises the acts make: [{ t, name }], in order. A rocket ship roars for a while: dur, and kind = launch, land or go. */
export function noisesOf(scene, holdOf) {
  const out = [];
  for (const i of scene.items) for (const a of i.acts || []) {
    if (isRocket(i) && (a.kind === 'go' || a.move === 'launch' || a.move === 'land' || a.move === 'fly')) out.push({ t: a.t, name: 'rocket', dur: a.dur, kind: a.move === 'launch' || a.move === 'land' ? a.move : 'go' });
    if (a.kind !== 'do') continue;
    if (a.move === 'jump' || a.move === 'cheer') for (let n = 0, all = max(1, round(a.dur / 0.75)); n < all; n++) out.push({ t: a.t + a.dur * (n + 0.15) / all, name: 'boing' });
    if (a.move === 'fight') {
      const hold = i.type === 'char' ? holdOf(i, a.t) : { R: { style: i.style } }, style = (hold.R || hold.L)?.style;
      for (let s = 0.4; s < a.dur; s += ROUND) out.push({ t: a.t + s, name: { bow: 'twang', blaster: 'zap', wand: 'magic', cannon: 'boom', bigcannon: 'boom', bomb: 'swing', shield: 'clang', laser: 'hum' }[style] || 'swing' });
    }
    const name = { spin: 'swing', fall: 'thud', hide: 'poof', grow: 'up', shrink: 'down', fly: 'up', grab: 'clang' }[a.move];
    if (name) out.push({ t: a.t + (a.move === 'fall' || a.move === 'grab' ? 0.4 : 0), name });
    if (a.move === 'hide') out.push({ t: endOf(a), name: 'poof' });
  }
  return out.sort(byTime);
}
