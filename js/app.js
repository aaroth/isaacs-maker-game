// Isaac's Maker Game. Shows a screen for each address:
//   #/                    the front page
//   #/movies              the shelf of movies
//   #/movie/<id>/cast     making the characters
//   #/movie/<id>/stage    the cast takes a bow (after the check mark)
//   #/movie/<id>/scenes   making the scenes
//   #/movie/<id>/show     watching the movie

import * as db from './db.js?v=5';
import { h } from './ui.js?v=5';
import { isLocked, lockScreen } from './lock.js?v=5';
import { homeScreen, shelfScreen } from './home.js?v=5';
import { Maker } from './maker.js?v=5';
import { Lineup } from './lineup.js?v=5';
import { SceneMaker } from './scenes.js?v=5';
import { Show } from './show.js?v=5';
import { setView, frame } from './studio.js?v=5';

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
    const [cast, scenes, photos, sounds] = await Promise.all([db.getCast(id), db.getScenes(id), db.getPhotos(id), db.getSounds(id)]);
    if (mine !== turn) return;
    const to = (where) => () => go(`#/movie/${id}/${where}`), onHome = () => go('#/movies');
    show(h('div.loading', {}, 'Getting ready…'), true);
    // Let "Getting ready" show before the 3D work starts.
    await new Promise((r) => setTimeout(r, 30));
    if (mine !== turn) return;
    const screen = part === 'stage' && cast.length ? new Lineup(movie, cast, { onBack: to('cast'), onNext: to('scenes') })
      : part === 'scenes' && cast.length ? new SceneMaker(movie, cast, scenes, photos, sounds, { onCast: to('cast'), onHome, onDone: to('show') })
        : part === 'show' && scenes.length ? new Show(movie, cast, scenes, photos, sounds, { onBack: to('scenes'), onHome })
          : new Maker(movie, cast, { onDone: to(scenes.length ? 'scenes' : 'stage'), onBack: onHome });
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
