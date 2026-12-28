// Saving movies in the browser (IndexedDB). Nothing is ever sent anywhere.
// "movies", and the things that belong to a movie: "characters", "scenes", "photos"
// (backgrounds from the camera) and "sounds" (recorded voices).

const DB_NAME = 'isaacs-maker-game';
const DB_VERSION = 2;
const PIECES = ['characters', 'scenes', 'photos', 'sounds'];
let dbPromise = null;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('movies')) db.createObjectStore('movies', { keyPath: 'id' });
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

export function deleteMovie(id) {
  return run(['movies', ...PIECES], 'readwrite', (t) => {
    t.objectStore('movies').delete(id);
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

/** Asks the browser not to clear the movies when the disk gets full. */
export async function keepForever() {
  try { return !!(navigator.storage && navigator.storage.persist && await navigator.storage.persist()); } catch { return false; }
}
