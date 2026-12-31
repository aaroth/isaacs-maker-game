// Saving movies and games in the browser (IndexedDB). Nothing is ever sent anywhere.
// "movies", and the things that belong to a movie: "characters", "scenes", "photos"
// (backgrounds from the camera) and "sounds" (recorded voices).
// "games", and the things that belong to a game: "characters", "levels" (or the one
// world of an open world game) and "saves" (how far you got in an open world).
// The pieces of a game say which game they belong to in movieId, just like a movie's.

const DB_NAME = 'isaacs-maker-game';
const DB_VERSION = 3;
const PIECES = ['characters', 'scenes', 'photos', 'sounds', 'levels', 'saves'];
let dbPromise = null;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of ['movies', 'games']) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        for (const name of PIECES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' }).createIndex('movieId', 'movieId');
      };
      req.onsuccess = () => {
        // If a newer version of the game opens in another tab, let it upgrade.
        req.result.onversionchange = () => { req.result.close(); dbPromise = null; };
        resolve(req.result);
      };
      req.onerror = () => { dbPromise = null; reject(req.error); };
    });
  }
  return dbPromise;
}

// Runs fn(transaction) and resolves when the transaction completes. fn may
// return an IDBRequest, in which case its result is returned.
async function run(stores, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const out = fn(t);
    t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Save was cancelled'));
  });
}

export const getMovies = () => run('movies', 'readonly', (t) => t.objectStore('movies').getAll());
export const getMovie = (id) => run('movies', 'readonly', (t) => t.objectStore('movies').get(id));
export const putMovie = (movie) => run('movies', 'readwrite', (t) => { t.objectStore('movies').put(movie); });

export const getGames = () => run('games', 'readonly', (t) => t.objectStore('games').getAll());
export const getGame = (id) => run('games', 'readonly', (t) => t.objectStore('games').get(id));
export const putGame = (game) => run('games', 'readwrite', (t) => { t.objectStore('games').put(game); });

export const deleteMovie = (id) => deleteAll('movies', id);
export const deleteGame = (id) => deleteAll('games', id);

/** Throws away a movie or a game, with everything that belongs to it. */
function deleteAll(shelf, id) {
  return run([shelf, ...PIECES], 'readwrite', (t) => {
    t.objectStore(shelf).delete(id);
    for (const name of PIECES) {
      const store = t.objectStore(name), req = store.index('movieId').getAllKeys(id);
      req.onsuccess = () => { for (const key of req.result) store.delete(key); };
    }
  });
}

const piecesOf = (store, movieId) => run(store, 'readonly', (t) => t.objectStore(store).index('movieId').getAll(movieId));
const put = (store, thing) => run(store, 'readwrite', (t) => { t.objectStore(store).put(thing); });
const remove = (store, id) => run(store, 'readwrite', (t) => { t.objectStore(store).delete(id); });

/** The characters of a movie, in the order they were made. */
export const getCast = async (movieId) => (await piecesOf('characters', movieId)).sort((a, b) => a.created - b.created);
export const putCharacter = (c) => put('characters', c);
export const deleteCharacter = (id) => remove('characters', id);

/** The scenes of a movie, in the order they play. */
export const getScenes = async (movieId) => (await piecesOf('scenes', movieId)).sort((a, b) => a.order - b.order);
export const putScene = (s) => put('scenes', s);
export const deleteScene = (id) => remove('scenes', id);

export const getPhotos = async (movieId) => (await piecesOf('photos', movieId)).sort((a, b) => a.created - b.created);
export const putPhoto = (p) => put('photos', p);
export const deletePhoto = (id) => remove('photos', id);

export const getSounds = (movieId) => piecesOf('sounds', movieId);
export const putSound = (s) => put('sounds', s);
export const deleteSound = (id) => remove('sounds', id);

/** The levels of a game, in the order you play them. */
export const getLevels = async (gameId) => (await piecesOf('levels', gameId)).sort((a, b) => a.order - b.order);
export const putLevel = (l) => put('levels', l);
export const deleteLevel = (id) => remove('levels', id);

/** How far you got in an open world: { id (of the level), movieId, ... }. */
export const getSaves = (gameId) => piecesOf('saves', gameId);
export const putSave = (s) => put('saves', s);
export const deleteSave = (id) => remove('saves', id);

/** Asks the browser not to clear the movies and games when the disk gets full. */
export async function keepForever() {
  try { return !!(navigator.storage && navigator.storage.persist && await navigator.storage.persist()); } catch { return false; }
}
