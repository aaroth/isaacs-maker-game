// The shelf of video games, making a new one, and copying characters in from
// other movies and games.

import * as db from './db.js?v=15';
import { h, openDialog, confirmDialog, toast, checkIcon } from './ui.js?v=15';
import { POSTERS, askTitle } from './home.js?v=15';
import { pop, unpop, nope, tada } from './sound.js?v=15';

/** A button that is on or off, with words. */
export function flip(icon, label, on, fn, tip = '') {
  const b = h('button.flip' + (on ? '.on' : ''), { 'aria-pressed': String(!!on), onclick: () => { on = !on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); (on ? pop : unpop)(); fn(on); } },
    h('span.flip-icon', {}, icon), h('span.flip-words', {}, h('b', {}, label), tip && h('em', {}, tip)), h('i.flip-knob'));
  return b;
}

export async function gamesScreen({ go }) {
  const games = (await db.getGames()).sort((a, b) => b.updated - a.updated), urls = [];
  const cards = await Promise.all(games.map(async (g) => {
    const [all, levels] = await Promise.all([db.getCast(g.id), db.getLevels(g.id)]), cast = all.filter((c) => c.picture);
    const stars = cast.slice(0, 3).map((c) => { const u = URL.createObjectURL(c.picture); urls.push(u); return h('img', { src: u, alt: '' }); });
    return h('div.poster-slot', {},
      h('button.poster', { style: { '--c': g.color }, onclick: () => { pop(); go(`#/game/${g.id}/${levels.length ? 'build' : 'cast'}`); } },
        h('span.poster-stars.n' + stars.length, {}, stars.length ? stars : '🎮'),
        h('span.poster-title', {}, g.journey && '🥾 ', g.title)),
      h('div.poster-tools', {},
        levels.length > 0 && h('button.watch', { 'aria-label': `Play ${g.title}`, title: 'Play', onclick: () => { pop(); go(`#/game/${g.id}/play`); } }, '▶'),
        h('button', { 'aria-label': `Change the name of ${g.title}`, title: 'Change the name', onclick: async () => { const t = await askTitle(g.title, 'game'); if (t) { g.title = t; await db.putGame(g); go('#/games', true); } } }, '✏️'),
        h('button', { 'aria-label': `Throw away ${g.title}`, title: 'Throw away', onclick: async () => {
          if (!await confirmDialog({ icon: '🗑️', text: `Throw away “${g.title}”, with all its levels and everyone in it?`, yes: 'Throw away', no: 'Keep it', danger: true })) return;
          await db.deleteGame(g.id); unpop(); go('#/games', true);
        } }, '🗑️')));
  }));
  const el = h('div.shelf', {},
    h('header.shelf-top', {}, h('button.round', { title: 'Back', 'aria-label': 'Back', onclick: () => go('#/') }, '🏠'), h('h1', {}, 'My video games')),
    h('div.posters', {},
      h('div.poster-slot', {}, h('button.poster.new', { onclick: async () => {
        pop();
        const title = await askTitle('', 'game');
        if (!title) return;
        const kind = await askKind();
        if (!kind) return;
        const now = Date.now(), game = { id: db.uid(), title, color: POSTERS[(games.length + 4) % POSTERS.length], created: now, updated: now, ...kind };
        await db.putGame(game);
        db.keepForever();
        tada();
        go(`#/game/${game.id}/cast`);
      } }, h('span.poster-plus', {}, '+'), h('span.poster-title', {}, 'New game'))),
      cards));
  el.cleanup = () => urls.forEach((u) => URL.revokeObjectURL(u));
  return el;
}

/** Levels or an open world, and creative mode: { kind, land, creative }. */
function askKind() {
  let creative = false;
  return openDialog((close) => {
    const card = (icon, name, tip, out) => h('button.scene-card', { onclick: () => { pop(); close({ ...out, creative }); } }, h('span', {}, icon), h('b', {}, name), h('em', {}, tip));
    return h('div.form', {}, h('h2', {}, 'What kind of game is it?'),
      h('div.scene-cards', {},
        card('🏁', 'Levels', 'One after another, each with a way to win', { kind: 'levels' }),
        card('🏝️', 'Big island', 'An open world with hills, caves and a castle to find', { kind: 'world', land: 'island' }),
        card('🌱', 'Empty land', 'A flat open world to build yourself', { kind: 'world', land: 'flat' })),
      flip('🧱', 'Creative mode', creative, (on) => { creative = on; }, 'You get all the blocks, and they never run out'));
  }, { className: 'wide' });
}

/** Picks characters from other movies and games, and copies them into this one. Returns the copies. */
export async function bringCharacters(gameId) {
  const [movies, games] = await Promise.all([db.getMovies(), db.getGames()]), urls = [], picked = new Set();
  const homes = [...movies.map((m) => ['🎬', m]), ...games.filter((g) => g.id !== gameId).map((g) => ['🎮', g])].sort((a, b) => b[1].updated - a[1].updated);
  const groups = (await Promise.all(homes.map(async ([icon, m]) => [icon, m, await db.getCast(m.id)]))).filter(([, , cast]) => cast.length);
  if (!groups.length) { nope(); toast('There is nobody in your movies yet!'); return []; }
  const ok = await openDialog((close) => {
    const go = h('button.btn.btn-go', { disabled: true, onclick: () => close(true) }, checkIcon(), 'Bring them');
    return h('div.form.bring', {}, h('h2', {}, 'Who should come?'),
      h('div.bring-list', {}, groups.map(([icon, m, cast]) => h('section', {}, h('h3', {}, `${icon} ${m.title}`), h('div.tiles.grab', {}, cast.map((c) => {
        let pic = '🙂';
        if (c.picture) { const u = URL.createObjectURL(c.picture); urls.push(u); pic = h('img', { src: u, alt: '' }); }
        const b = h('button.tile', { 'aria-label': c.name || 'No name yet', 'aria-pressed': 'false', onclick: () => { const on = !picked.has(c); if (on) { picked.add(c); pop(); } else { picked.delete(c); unpop(); } b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); go.disabled = !picked.size; } }, pic, c.name && h('span.tile-name', {}, c.name));
        return b;
      }))))),
      h('div.confirm-buttons', {}, h('button.btn.btn-soft', { onclick: () => close(false) }, 'Go back'), go));
  }, { className: 'wide' });
  urls.forEach((u) => URL.revokeObjectURL(u));
  if (!ok) return [];
  const now = Date.now(), copies = [...picked].map((c, i) => ({ ...structuredClone(c), id: db.uid() + i, movieId: gameId, created: now + i }));
  await Promise.all(copies.map((c) => db.putCharacter(c)));
  return copies;
}
