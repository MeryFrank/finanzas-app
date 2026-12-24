// Almacenamiento en el dispositivo: IndexedDB guarda solo el archivo ya cifrado (nunca datos en claro).
const DB = 'finanzas';
const STORE = 'kv';
const KEY = 'datos-cifrados';

const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/** Abre, hace la operación y cierra. Falla también si el navegador aborta (por ejemplo, sin espacio): si no, se quedaría esperando siempre. */
const run = async (mode, fn) => {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const out = { value: undefined };
      tx.oncomplete = () => resolve(out.value);
      tx.onabort = () => reject(new Error('No se ha podido guardar en este dispositivo. Comprueba que queda espacio libre.', { cause: tx.error }));
      fn(tx.objectStore(STORE), out);
    });
  } finally { db.close(); }
};

/** Cada guardado lleva un IV nuevo, así que sirve para saber si dos copias son la misma. */
const same = (a, b) => (a ? a.iv : null) === (b ? b.iv : null);

/**
 * save(envelope, expected): guarda solo si en el disco sigue estando `expected` (null = nada). Si otra pestaña ha guardado antes,
 * no toca nada y devuelve false. Leer y escribir van en la misma transacción, así que nadie puede colarse en medio.
 */
export const browserStorage = {
  load: async () => (await run('readonly', (s, out) => { const q = s.get(KEY); q.onsuccess = () => { out.value = q.result; }; })) ?? null,
  save: (envelope, expected) => run('readwrite', (s, out) => {
    const q = s.get(KEY);
    q.onsuccess = () => { out.value = same(q.result, expected); if (out.value) s.put(envelope, KEY); };
  })
};

/** Almacenamiento en memoria (pruebas). */
export const memoryStorage = () => {
  let v = null;
  return { load: async () => v, save: async (e, expected) => { if (!same(v, expected)) return false; v = JSON.parse(JSON.stringify(e)); return true; } };
};
