// The front page (movies, TV shows, video games, books) and the shelf of movies.
// The shelf of games is in games.js. Books are made in Isaac's Books, which has
// its own page next to this one (bookmaker/ in the project).

import * as db from './db.js?v=12';
import { h, openDialog, confirmDialog, toast, checkIcon } from './ui.js?v=12';
import { hasPassword, passwordSettings, isLocked } from './lock.js?v=12';
import { soundOn, setSoundOn, pop, unpop, nope, tada } from './sound.js?v=12';

export const POSTERS = ['#e4312b', '#2a62d8', '#2fa84f', '#ff7a1a', '#6a3fd0', '#19b8b0', '#ff4fa0', '#24304a'];

/** Goes to the book maker. It is on the same site, so it finds the books that were made there before. */
function openBooks() {
  try { sessionStorage.setItem('isaacs-books.home', location.pathname); } catch { /* then it has no button to come back */ }
  location.href = new URL('../isaac-books/', location.href.split('#')[0]).href;
}

/** The sign with light bulbs around it. */
function sign(text) {
  return h('div.sign', {}, h('div.bulbs', { 'aria-hidden': 'true' }), h('h1', {}, text));
}

export function homeScreen({ go, relock }) {
  const sound = h('button.corner-btn', { onclick: () => { setSoundOn(!soundOn()); label(); pop(); } });
  const label = () => { sound.textContent = soundOn() ? '🔊 Sound on' : '🔇 Sound off'; };
  label();
  const lock = h('button.corner-btn', { onclick: async () => { await passwordSettings(); if (isLocked()) relock(); else name(); } });
  const name = () => { lock.textContent = hasPassword() ? '🔒 Password' : '🔓 Make a password'; };
  name();
  const door = (kind, icon, title, open) => h('button.door.' + kind + (open ? '' : '.soon'), {
    onclick: () => { if (open) { pop(); open(); } else { nope(); toast(`${title} are coming later!`); } },
  }, h('span.door-icon', {}, icon), h('span.door-title', {}, title), !open && h('span.door-soon', {}, 'Coming soon'));
  return h('div.home', {},
    h('div.corner', {}, lock, sound),
    sign("Isaac's Maker Game"),
    h('p.home-ask', {}, 'What do you want to make?'),
    h('div.doors', {}, door('movie', '🎬', 'Movies', () => go('#/movies')), door('tv', '📺', 'TV shows'), door('game', '🎮', 'Video games', () => go('#/games')), door('book', '📚', 'Books', openBooks)));
}

export async function shelfScreen({ go }) {
  const movies = (await db.getMovies()).sort((a, b) => b.updated - a.updated);
  const urls = [];
  const cards = await Promise.all(movies.map(async (m) => {
    const [all, scenes] = await Promise.all([db.getCast(m.id), db.getScenes(m.id)]), cast = all.filter((c) => c.picture);
    const stars = cast.slice(0, 3).map((c) => { const u = URL.createObjectURL(c.picture); urls.push(u); return h('img', { src: u, alt: '' }); });
    return h('div.poster-slot', {},
      h('button.poster', { style: { '--c': m.color }, onclick: () => { pop(); go(`#/movie/${m.id}/${scenes.length ? 'scenes' : 'cast'}`); } },
        h('span.poster-stars.n' + stars.length, {}, stars.length ? stars : '🎬'),
        h('span.poster-title', {}, m.title)),
      h('div.poster-tools', {},
        scenes.length > 0 && h('button.watch', { 'aria-label': `Watch ${m.title}`, title: 'Watch', onclick: () => { pop(); go(`#/movie/${m.id}/show`); } }, '▶'),
        h('button', { 'aria-label': `Change the name of ${m.title}`, title: 'Change the name', onclick: async () => { const t = await askTitle(m.title); if (t) { m.title = t; await db.putMovie(m); go('#/movies', true); } } }, '✏️'),
        h('button', { 'aria-label': `Throw away ${m.title}`, title: 'Throw away', onclick: async () => {
          if (!await confirmDialog({ icon: '🗑️', text: `Throw away “${m.title}” and everyone in it?`, yes: 'Throw away', no: 'Keep it', danger: true })) return;
          await db.deleteMovie(m.id); unpop(); go('#/movies', true);
        } }, '🗑️')));
  }));
  const el = h('div.shelf', {},
    h('header.shelf-top', {}, h('button.round', { title: 'Back', 'aria-label': 'Back', onclick: () => go('#/') }, '🏠'), h('h1', {}, 'My movies')),
    h('div.posters', {},
      h('div.poster-slot', {}, h('button.poster.new', { onclick: async () => {
        pop();
        const title = await askTitle();
        if (!title) return;
        const now = Date.now();
        const movie = { id: db.uid(), title, color: POSTERS[movies.length % POSTERS.length], created: now, updated: now };
        await db.putMovie(movie);
        db.keepForever();
        tada();
        go(`#/movie/${movie.id}/cast`);
      } }, h('span.poster-plus', {}, '+'), h('span.poster-title', {}, 'New movie'))),
      cards));
  el.cleanup = () => urls.forEach((u) => URL.revokeObjectURL(u));
  return el;
}

/** Asks for a name. what: 'movie' or 'game'. */
export function askTitle(old = '', what = 'movie') {
  return openDialog((close) => {
    const input = h('input.big-input', { value: old, maxLength: 40, placeholder: `My ${what}`, 'aria-label': `Name of the ${what}`, autocomplete: 'off', spellcheck: false, onkeydown: (e) => { if (e.key === 'Enter') ok(); } });
    const ok = () => close(input.value.trim() || old || `My ${what}`);
    setTimeout(() => input.select(), 80);
    return h('div.form', {}, h('h2', {}, old ? 'Change the name' : `What is your ${what} called?`), input,
      h('div.confirm-buttons', {}, h('button.btn.btn-soft', { onclick: () => close(null) }, 'Go back'), h('button.btn.btn-go', { onclick: ok }, checkIcon(), 'OK')));
  });
}
