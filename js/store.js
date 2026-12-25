// Photos live in IndexedDB. Progress lives in localStorage, because it can be saved in the instant the page closes.
// What the browser refuses to store is kept in "spare" until the page closes.
const spare = new Map();
const disk = {
  get(k) {
    if (spare.has(k)) return JSON.parse(spare.get(k));
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    const s = JSON.stringify(v);
    try {
      localStorage.setItem(k, s);
      spare.delete(k);
      return true;
    } catch {
      spare.set(k, s);
      return false;
    }
  },
  del(k) {
    spare.delete(k);
    try {
      localStorage.removeItem(k);
    } catch {}
  },
  keys() {
    try {
      return [...new Set([...Object.keys(localStorage), ...spare.keys()])];
    } catch {
      return [...spare.keys()];
    }
  },
};

const store = (() => {
  const memory = new Map(); // used when the browser refuses to store anything
  // Pictures are stored as plain bytes: some versions of Safari won't store them as files.
  const pics = ['photo', 'thumb'];
  const flat = async (p) => {
    const q = { ...p };
    for (const k of pics) q[k] = await p[k].arrayBuffer();
    return q;
  };
  const full = (q) => {
    const p = { ...q };
    for (const k of pics) p[k] = new Blob([q[k]], { type: 'image/jpeg' });
    return p;
  };
  let opening;
  const open = () =>
    (opening ||= new Promise((ok, no) => {
      const r = indexedDB.open('jigsaw', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('puzzles', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    }));
  const run = async (mode, job) => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction('puzzles', mode),
        r = job(t.objectStore('puzzles'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  return {
    async all() {
      const saved = await run('readonly', (s) => s.getAll()).catch(() => []);
      return [...new Map([...saved.map((q) => [q.id, full(q)]), ...memory]).values()];
    },
    async get(id) {
      const q = memory.has(id) ? null : await run('readonly', (s) => s.get(id)).catch(() => null);
      return q ? full(q) : memory.get(id);
    },
    // true when it is safely stored, false when it will only last until the page closes
    async put(p) {
      try {
        const q = await flat(p);
        await run('readwrite', (s) => s.put(q));
        memory.delete(p.id);
        return true;
      } catch {
        memory.set(p.id, p);
        return false;
      }
    },
    async del(id) {
      memory.delete(id);
      try {
        await run('readwrite', (s) => s.delete(id));
      } catch {}
    },
  };
})();
