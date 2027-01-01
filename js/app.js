// Isaac's Maker Game. Shows a screen for each address:
//   #/                    the front page
//   #/movies              the shelf of movies
//   #/movie/<id>/cast     making the characters
//   #/movie/<id>/stage    the cast takes a bow (after the check mark)
//   #/movie/<id>/scenes   making the scenes
//   #/movie/<id>/show     watching the movie
//   #/games               the shelf of video games
//   #/game/<id>/cast      making the characters
//   #/game/<id>/jobs      who is the hero, who is a bad guy, who is a friend
//   #/game/<id>/build     building the levels, or the world
//   #/game/<id>/play      playing it (or #/game/<id>/play/<level> for just one level)

import * as db from './db.js?v=10';
import { h } from './ui.js?v=10';
import { isLocked, lockScreen } from './lock.js?v=10';
import { homeScreen, shelfScreen } from './home.js?v=10';
import { Maker } from './maker.js?v=10';
import { Lineup } from './lineup.js?v=10';
import { SceneMaker } from './scenes.js?v=10';
import { Show } from './show.js?v=10';
import { gamesScreen, bringCharacters } from './games.js?v=10';
import { Jobs } from './jobs.js?v=10';
import { Builder } from './builder.js?v=10';
import { Play } from './play.js?v=10';
import { setView, frame } from './studio.js?v=10';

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
  const [, place, id, part, more] = location.hash.split('/');
  if (place === 'movies') { const el = await shelfScreen({ go }); if (mine === turn) { show(el); current = { close: el.cleanup }; } return; }
  if (place === 'games') { const el = await gamesScreen({ go }); if (mine === turn) { show(el); current = { close: el.cleanup }; } else el.cleanup(); return; }
  if (place === 'game' && id) {
    const game = await db.getGame(id);
    if (!game) { go('#/games'); return; }
    const [cast, levels, saves] = await Promise.all([db.getCast(id), db.getLevels(id), db.getSaves(id)]);
    if (mine !== turn) return;
    const to = (where) => (last = '') => go(`#/game/${id}/${where}${typeof last === 'string' && last ? '/' + last : ''}`), onHome = () => go('#/games');
    await openScreen(mine, () => (part === 'jobs' && cast.length ? new Jobs(game, cast, { onBack: to('cast'), onDone: to('build'), onHome })
      : part === 'build' && cast.length ? new Builder(game, cast, levels, { at: more, onCast: to('cast'), onJobs: to('jobs'), onPlay: to('play'), onHome })
        : part === 'play' && cast.length && levels.length ? new Play(game, cast, levels, saves, { only: more, onBuild: to('build'), onHome })
          : new Maker(game, cast, { save: db.putGame, home: 'Back to my games', bring: bringCharacters, onDone: to('jobs'), onBack: onHome })));
    return;
  }
  if (place === 'movie' && id) {
    const movie = await db.getMovie(id);
    if (!movie) { go('#/movies'); return; }
    const [cast, scenes, photos, sounds] = await Promise.all([db.getCast(id), db.getScenes(id), db.getPhotos(id), db.getSounds(id)]);
    if (mine !== turn) return;
    const to = (where) => () => go(`#/movie/${id}/${where}`), onHome = () => go('#/movies');
    await openScreen(mine, () => (part === 'stage' && cast.length ? new Lineup(movie, cast, { onBack: to('cast'), onNext: to('scenes') })
      : part === 'scenes' && cast.length ? new SceneMaker(movie, cast, scenes, photos, sounds, { onCast: to('cast'), onHome, onDone: to('show') })
        : part === 'show' && scenes.length ? new Show(movie, cast, scenes, photos, sounds, { onBack: to('scenes'), onHome })
          : new Maker(movie, cast, { onDone: to(scenes.length ? 'scenes' : 'stage'), onBack: onHome })));
    return;
  }
  show(homeScreen({ go, relock: route }));
}

/** Makes a screen with 3D in it, and shows it. */
async function openScreen(mine, make) {
  show(h('div.loading', {}, 'Getting ready…'));
  // Let "Getting ready" show before the 3D work starts.
  await new Promise((r) => setTimeout(r, 30));
  if (mine !== turn) return;
  const screen = current = make();
  app.replaceChildren(screen.element);
  await screen.start();
  window.__maker.screen = screen;
}

function show(element) {
  setView(null);
  app.replaceChildren(element);
}

window.__maker = { frame, screen: null };      // for testing
window.addEventListener('hashchange', route);
document.fonts.load('700 40px Fredoka').catch(() => {}).finally(route);
