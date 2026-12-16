// Tiny IndexedDB store for uploaded asset blobs. Uploads are held as blob: URLs
// which the browser revokes on unload, so they can't be persisted as strings —
// the bytes go here (keyed by the asset id) and a fresh object URL is rebuilt on
// the next load. All calls reject softly; callers treat failures as non-fatal
// (a missed blob just means that one upload doesn't restore).

const DB_NAME = 'motion-assets';
const STORE = 'blobs';
const META_STORE = 'meta';
const CURRENT_DB_VERSION = 3;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexeddb')); return; }
    const req = indexedDB.open(DB_NAME, CURRENT_DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction;
      const oldVersion = event.oldVersion;

      if (oldVersion < 1 && !db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
      if (oldVersion < 3) {
        // Version 2 created META_STORE without keyPath: 'id' and did not
        // backfill existing blobs. Recreate with keyPath: 'id' if needed and
        // migrate all existing blob entries into META_STORE.
        let metaStore: IDBObjectStore;
        if (db.objectStoreNames.contains(META_STORE)) {
          const existing = tx?.objectStore(META_STORE);
          if (existing && existing.keyPath === 'id') {
            metaStore = existing;
          } else {
            db.deleteObjectStore(META_STORE);
            metaStore = db.createObjectStore(META_STORE, { keyPath: 'id' });
            metaStore.createIndex('createdAt', 'createdAt', { unique: false });
          }
        } else {
          metaStore = db.createObjectStore(META_STORE, { keyPath: 'id' });
          metaStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        if (tx && db.objectStoreNames.contains(STORE)) {
          const blobStore = tx.objectStore(STORE);
          const now = Date.now();
          const cursorReq = blobStore.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            const id = String(cursor.key);
            const value = cursor.value as Blob | undefined;
            const size = value && typeof value.size === 'number' ? value.size : 0;
            const type = value && typeof value.type === 'string' && value.type
              ? value.type
              : 'application/octet-stream';
            // Only insert if missing so existing metadata timestamps are preserved
            const getReq = metaStore.get(id);
            getReq.onsuccess = () => {
              if (!getReq.result) {
                metaStore.put({ id, size, type, createdAt: now });
              }
            };
            cursor.continue();
          };
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try { db.close(); } catch {}
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab'));
  });
}

function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const closeDb = () => {
          try { db.close(); } catch {}
        };
        try {
          const tx = db.transaction(STORE, mode);
          const req = op(tx.objectStore(STORE));
          let result: T;
          req.onsuccess = () => { result = req.result as T; };
          req.onerror = () => { const err = req.error; closeDb(); reject(err); };
          tx.oncomplete = () => { closeDb(); resolve(result); };
          tx.onerror = () => { const err = tx.error; closeDb(); reject(err); };
          tx.onabort = () => { const err = tx.error ?? new Error('Transaction aborted'); closeDb(); reject(err); };
        } catch (err) {
          closeDb();
          reject(err);
        }
      }),
  );
}

export const idbPut = (id: string, blob: Blob): Promise<void> =>
  openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const closeDb = () => { try { db.close(); } catch {} };
        try {
          const tx = db.transaction([STORE, META_STORE], 'readwrite');
          tx.objectStore(STORE).put(blob, id);
          tx.objectStore(META_STORE).put({
            id,
            size: blob.size,
            type: blob.type || 'application/octet-stream',
            createdAt: Date.now(),
          });
          tx.oncomplete = () => { closeDb(); resolve(); };
          tx.onerror = () => { const err = tx.error; closeDb(); reject(err); };
          tx.onabort = () => { const err = tx.error ?? new Error('Transaction aborted'); closeDb(); reject(err); };
        } catch (err) {
          closeDb();
          reject(err);
        }
      }),
  );
export const idbGet = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id));
export const idbDelete = (id: string): Promise<void> =>
  openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const closeDb = () => { try { db.close(); } catch {} };
        try {
          const tx = db.transaction([STORE, META_STORE], 'readwrite');
          tx.objectStore(STORE).delete(id);
          tx.objectStore(META_STORE).delete(id);
          tx.oncomplete = () => { closeDb(); resolve(); };
          tx.onerror = () => { const err = tx.error; closeDb(); reject(err); };
          tx.onabort = () => { const err = tx.error ?? new Error('Transaction aborted'); closeDb(); reject(err); };
        } catch (err) {
          closeDb();
          reject(err);
        }
      }),
  );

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
        try {
          const tx = db.transaction(META_STORE, mode);
          const req = op(tx.objectStore(META_STORE));
          let result: T;
          req.onsuccess = () => { result = req.result as T; };
          req.onerror = () => { const err = req.error; closeDb(); reject(err); };
          tx.oncomplete = () => { closeDb(); resolve(result); };
          tx.onerror = () => { const err = tx.error; closeDb(); reject(err); };
          tx.onabort = () => { const err = tx.error ?? new Error('Transaction aborted'); closeDb(); reject(err); };
        } catch (err) {
          closeDb();
          reject(err);
        }
      }),
  );
}

export const idbPutMeta = (meta: AssetMeta) => runMeta<void>('readwrite', (s) => s.put(meta));
export const idbGetMeta = (id: string) => runMeta<AssetMeta | undefined>('readonly', (s) => s.get(id));
export const idbDeleteMeta = (id: string) => runMeta<void>('readwrite', (s) => s.delete(id));
export const idbGetAllMeta = () => runMeta<AssetMeta[]>('readonly', (s) => s.getAll());
