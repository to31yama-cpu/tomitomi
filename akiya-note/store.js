// 端末の中（IndexedDB）に保存する
const Store = (() => {
  const ready = new Promise((ok, ng) => {
    const r = indexedDB.open('akiya-note', 1);
    r.onupgradeneeded = () => ['houses', 'photos', 'tracks'].forEach(n => r.result.createObjectStore(n));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ng(r.error);
  });
  const run = async (name, mode, fn) => {
    const db = await ready;
    return new Promise((ok, ng) => {
      const t = db.transaction(name, mode), q = fn(t.objectStore(name));
      t.oncomplete = () => ok(q.result);
      t.onerror = t.onabort = () => ng(t.error);
    });
  };
  return {
    get: (n, id) => run(n, 'readonly', s => s.get(id)),
    put: (n, id, v) => run(n, 'readwrite', s => s.put(v, id)),
    del: (n, id) => run(n, 'readwrite', s => s.delete(id)),
    keys: n => run(n, 'readonly', s => s.getAllKeys()),
    async all(n) {
      const db = await ready;
      return new Promise((ok, ng) => {
        const o = {}, q = db.transaction(n).objectStore(n).openCursor();
        q.onsuccess = () => { const c = q.result; if (!c) return ok(o); o[c.key] = c.value; c.continue(); };
        q.onerror = () => ng(q.error);
      });
    }
  };
})();
