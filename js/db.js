// Saving movies in the browser (IndexedDB). Nothing is ever sent anywhere.
// Two stores: "movies", and "characters" (each one belongs to a movie).

const DB_NAME = 'isaacs-maker-game';
const DB_VERSION = 1;
let dbPromise = null;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('movies')) db.createObjectStore('movies', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('characters')) {
          db.createObjectStore('characters', { keyPath: 'id' }).createIndex('movieId', 'movieId');
        }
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
  return run(['movies', 'characters'], 'readwrite', (t) => {
    t.objectStore('movies').delete(id);
    const chars = t.objectStore('characters');
    const req = chars.index('movieId').getAllKeys(id);
    req.onsuccess = () => { for (const key of req.result) chars.delete(key); };
  });
}

/** The characters of a movie, in the order they were made. */
export async function getCast(movieId) {
  const list = await run('characters', 'readonly', (t) => t.objectStore('characters').index('movieId').getAll(movieId));
  return list.sort((a, b) => a.created - b.created);
}
export const putCharacter = (c) => run('characters', 'readwrite', (t) => { t.objectStore('characters').put(c); });
export const deleteCharacter = (id) => run('characters', 'readwrite', (t) => { t.objectStore('characters').delete(id); });

/** Asks the browser not to clear the movies when the disk gets full. */
export async function keepForever() {
  try { return !!(navigator.storage && navigator.storage.persist && await navigator.storage.persist()); } catch { return false; }
}
