// The rules of the games: what each job can do, how strong every weapon is, and
// the settings a new game, level, hero, bad guy or friend starts with.

import { SHOTS } from './acting.js?v=15';

// ---------- jobs ----------

export const ROLES = {
  hero: { icon: '🦸', label: 'Hero', tip: 'You play this one' },
  bad: { icon: '😈', label: 'Bad guy', tip: 'Fights you' },
  pal: { icon: '🐶', label: 'Friend', tip: 'Never fights you' },
};
export const HOWS = { chase: ['🏃', 'Chase me'], guard: ['🛡️', 'Guard a spot'], wander: ['🚶', 'Walk around'] };
export const FRIENDS = { wander: ['🚶', 'Walk around'], pet: ['💛', 'Be my pet'] };

const START = {
  hero: { hearts: 5, speed: 1, jump: 1, fly: false },
  bad: { how: 'chase', hit: true, shoot: false, fly: false, hearts: 3, speed: 1, power: 1 },
  pal: { how: 'wander', help: true, build: false, make: [], ride: false, fly: false, hearts: 5, speed: 1 },
};
const SHOOTERS = Object.keys(SHOTS);

/** The job of a character, with every setting filled in. Characters without one get a sensible job. */
export function jobOf(c) {
  const role = c.job?.role || 'bad', job = { role, ...START[role], ...(c.job?.[role] || {}) };
  // Somebody holding a bow or a cannon knows how to use it, unless told otherwise.
  if (role === 'bad' && c.job?.bad?.shoot === undefined) job.shoot = ['L', 'R'].some((s) => SHOOTERS.includes(c.weapons?.[s]?.style));
  return job;
}
/** Gives a character a job, or changes one of its settings. Each role keeps its own settings. */
export function setJob(c, change, role = c.job?.role || 'bad') {
  c.job = { ...(c.job || {}), role, [role]: { ...(c.job?.[role] || {}), ...change } };
}
/** Who does what to begin with: the first one is the hero, animals are friends, and everybody else is a bad guy. */
export function giveJobs(cast) {
  let changed = [];
  for (const [i, c] of cast.entries()) if (!c.job?.role) { setJob(c, {}, i === 0 && !cast.some((o) => o.job?.role === 'hero') ? 'hero' : c.body === 'animal' ? 'pal' : 'bad'); changed.push(c); }
  return changed;
}

// ---------- weapons ----------

// hurt: hearts it takes, reach: how far it gets, rate: seconds from one go to the next, smash: how fast it breaks blocks.
// speed: how fast its shots fly, drop: how much they fall, boom: how big it blows up.
export const ARMS = {
  fist: { hurt: 1, reach: 1.5, rate: 0.36, smash: 1 },
  sword: { hurt: 2, reach: 2.4, rate: 0.46, smash: 1 },
  laser: { hurt: 3, reach: 2.4, rate: 0.46, smash: 2 },
  axe: { hurt: 2.5, reach: 2.2, rate: 0.55, smash: 3 },
  hammer: { hurt: 3, reach: 2.2, rate: 0.7, smash: 4, shove: 2.2 },
  spear: { hurt: 2, reach: 3.3, rate: 0.55, smash: 1 },
  trident: { hurt: 2.5, reach: 3.1, rate: 0.55, smash: 1 },
  shield: { hurt: 1, reach: 1.7, rate: 0.5, smash: 1, shove: 1.8 },
  bow: { hurt: 2, rate: 0.6, speed: 27, drop: 5 },
  blaster: { hurt: 1.5, rate: 0.27, speed: 32, drop: 0 },
  wand: { hurt: 2, rate: 0.5, speed: 19, drop: 0, boom: 1.4, soft: true },
  cannon: { hurt: 3, rate: 0.9, speed: 25, drop: 5, boom: 2.3 },
  bigcannon: { hurt: 4, rate: 1.15, speed: 24, drop: 8, boom: 3 },
  bomb: { hurt: 4, rate: 0.85, speed: 13, drop: 17, boom: 2.8 },
};
export const isShooter = (style) => !!ARMS[style]?.speed;
export const ARM_NAMES = { bigcannon: 'Big cannon', laser: 'Laser sword', fist: 'Hands' };
export const armName = (style) => ARM_NAMES[style] || style[0].toUpperCase() + style.slice(1);

// What somebody throws who has no weapon that shoots, by body.
export const THROWS = {
  person: { color: '#8d949d', size: [0.13, 0.13, 0.13], drop: 6 }, monster: { color: '#ff7a1a', size: [0.17, 0.17, 0.17], glow: true }, robot: { color: '#39e2ff', size: [0.07, 0.07, 0.28], glow: true },
  animal: { color: '#ff9a3c', size: [0.15, 0.15, 0.15], glow: true }, blob: { color: '#7be04a', size: [0.17, 0.17, 0.17], drop: 5 },
};

// ---------- things to pick up ----------

export const POWERS = { wings: { secs: 25, say: 'You can fly!' }, boots: { secs: 25, say: 'Super jump!' }, shoes: { secs: 20, say: 'Super speed!' }, star: { secs: 12, say: 'Nothing can hurt you!' } };

// ---------- games and levels ----------

export const SKY_NAMES = { day: ['☀️', 'Day'], sunset: ['🌇', 'Sunset'], night: ['🌙', 'Night'], snow: ['❄️', 'Snowy'], spooky: ['👻', 'Spooky'], volcano: ['🌋', 'Volcano'], space: ['🪐', 'Space'], candy: ['🍭', 'Candy'] };
export const SIZES = { small: ['🐜', 'Small', 40, 32], medium: ['🐕', 'Medium', 64, 36], big: ['🐘', 'Big', 96, 40] };
export const blankWin = () => ({ flag: false, boss: false, all: false });
export const WINS = { flag: ['🚩', 'Reach the flag'], boss: ['👑', 'Beat the boss'], all: ['🪙', 'Collect everything'] };
