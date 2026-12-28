// Isaac's Maker Game. Shows a screen for each address:
//   #/                    the front page
//   #/movies              the shelf of movies
//   #/movie/<id>/cast     making the characters
//   #/movie/<id>/stage    the stage (after the check mark)

import * as db from './db.js?v=2';
import { h } from './ui.js?v=2';
import { isLocked, lockScreen } from './lock.js?v=2';
import { homeScreen, shelfScreen } from './home.js?v=2';
import { Maker } from './maker.js?v=2';
import { Lineup } from './lineup.js?v=2';
import { setView, frame } from './studio.js?v=2';

const app = document.getElementById('app');
let current = null, turn = 0;

function go(hash, again = false) {
  if (location.hash === hash || again) { history.replaceState(null, '', hash); route(); } else location.hash = hash;
}

async function route() {
  const mine = ++turn;
  const last = current;
  current = null;
  await last?.close?.();
  if (mine !== turn) return;
  document.getElementById('dialog-root').replaceChildren();
  if (isLocked()) { show(lockScreen(route)); return; }
  const [, place, id, part] = location.hash.split('/');
  if (place === 'movies') { const el = await shelfScreen({ go }); if (mine === turn) { show(el); current = { close: el.cleanup }; } return; }
  if (place === 'movie' && id) {
    const movie = await db.getMovie(id);
    if (!movie) { go('#/movies'); return; }
    const cast = await db.getCast(id);
    if (mine !== turn) return;
    const screen = part === 'stage' && cast.length
      ? new Lineup(movie, cast, { onBack: () => go(`#/movie/${id}/cast`), onHome: () => go('#/movies') })
      : new Maker(movie, cast, { onDone: () => go(`#/movie/${id}/stage`), onBack: () => go('#/movies') });
    show(h('div.loading', {}, 'Getting ready…'), true);
    // Let "Getting ready" show before the 3D work starts.
    await new Promise((r) => setTimeout(r, 30));
    if (mine !== turn) { screen.close(); return; }
    current = screen;
    app.replaceChildren(screen.element);
    await screen.start();
    window.__maker.screen = screen;
    return;
  }
  show(homeScreen({ go, relock: route }));
}

function show(element) {
  setView(null);
  app.replaceChildren(element);
}

window.__maker = { frame, screen: null };      // for testing
window.addEventListener('hashchange', route);
document.fonts.load('700 40px Fredoka').catch(() => {}).finally(route);
