// IndexedDB Storage for Admin Custom Frames (supports large PNG overlays)
const DB_NAME = 'PuriPopBoothDB';
const DB_VERSION = 2;
const STORE_NAME = 'custom_frames';
const STICKER_STORE = 'custom_stickers';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STICKER_STORE)) {
        db.createObjectStore(STICKER_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllCustomFrames() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomFrame(frame) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(frame);
    req.onsuccess = () => resolve(frame);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomFrame(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function getAllCustomStickers() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STICKER_STORE, 'readonly');
    const store = tx.objectStore(STICKER_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomSticker(sticker) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STICKER_STORE, 'readwrite');
    const store = tx.objectStore(STICKER_STORE);
    const req = store.put(sticker);
    req.onsuccess = () => resolve(sticker);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomSticker(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STICKER_STORE, 'readwrite');
    const store = tx.objectStore(STICKER_STORE);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
