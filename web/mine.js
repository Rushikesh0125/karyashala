// The actor's own scenes. They live in this browser only: script, recording and the cast's voices.
const open = new Promise((ok, no) => {
  const r = indexedDB.open('prompter', 1); // the app's first name, kept so saved scenes are still found
  r.onupgradeneeded = () => { r.result.createObjectStore('scenes', { keyPath: 'id' }); r.result.createObjectStore('clips'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(new Error('This browser will not store scenes. Private windows often block it.'));
});
open.catch(() => {});
const run = async (store, mode, act) => {
  const db = await open;
  return new Promise((ok, no) => { const t = db.transaction(store, mode), r = act(t.objectStore(store)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(new Error('There is no room left in this browser to store that.')); });
};
export const allMine = async () => { try { return (await run('scenes', 'readonly', (s) => s.getAll())).sort((a, b) => b.at - a.at); } catch { return []; } };
export const saveMine = (scene) => run('scenes', 'readwrite', (s) => s.put(scene));
const within = (id) => IDBKeyRange.bound(`${id}|`, `${id}|\uffff`);
export const dropMine = async (id) => { await run('scenes', 'readwrite', (s) => s.delete(id)); await run('clips', 'readwrite', (s) => s.delete(within(id))); };
export const getClip = (key) => run('clips', 'readonly', (s) => s.get(key));
export const putClip = (key, bytes) => run('clips', 'readwrite', (s) => s.put(bytes, key));
