// Tiny IndexedDB store for uploaded asset blobs. Uploads are held as blob: URLs
// which the browser revokes on unload, so they can't be persisted as strings —
// the bytes go here (keyed by the asset id) and a fresh object URL is rebuilt on
// the next load. All calls reject softly; callers treat failures as non-fatal
// (a missed blob just means that one upload doesn't restore).

const DB_NAME = 'motion-assets';
const STORE = 'blobs';
const META_STORE = 'meta';
const CURRENT_DB_VERSION = 2;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexeddb')); return; }
    const req = indexedDB.open(DB_NAME, CURRENT_DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion;
      
      if (oldVersion < 1) {
        db.createObjectStore(STORE);
      }
      if (oldVersion < 2) {
        // Version 2: add metadata store for asset metadata (size, type, createdAt, etc.)
        if (!db.objectStoreNames.contains(META_STORE)) {
          const metaStore = db.createObjectStore(META_STORE);
          metaStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      }
      // Future migrations would go here:
      // if (oldVersion < 3) { ... }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const closeDb = () => {
          try { db.close(); } catch {}
        };
        const tx = db.transaction(STORE, mode);
        const req = op(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
        tx.oncomplete = closeDb;
        tx.onerror = closeDb;
        tx.onabort = closeDb;
      }),
  );
}

export const idbPut = (id: string, blob: Blob) => run<void>('readwrite', (s) => s.put(blob, id));
export const idbGet = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id));
export const idbDelete = (id: string) => run<void>('readwrite', (s) => s.delete(id));

// Version 2: metadata operations
export interface AssetMeta {
  id: string;
  size: number;
  type: string;
  createdAt: number;
  // future: lastAccessedAt, accessCount, etc.
}

function runMeta<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const closeDb = () => { try { db.close(); } catch {} };
        const tx = db.transaction(META_STORE, mode);
        const req = op(tx.objectStore(META_STORE));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
        tx.oncomplete = closeDb;
        tx.onerror = closeDb;
        tx.onabort = closeDb;
      }),
  );
}

export const idbPutMeta = (meta: AssetMeta) => runMeta<void>('readwrite', (s) => s.put(meta));
export const idbGetMeta = (id: string) => runMeta<AssetMeta | undefined>('readonly', (s) => s.get(id));
export const idbDeleteMeta = (id: string) => runMeta<void>('readwrite', (s) => s.delete(id));
export const idbGetAllMeta = () => runMeta<AssetMeta[]>('readonly', (s) => s.getAll());
