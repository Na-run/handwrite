const DB_NAME = 'hw-fonts';
const DB_VERSION = 1;
const STORE = 'fonts';
const UPLOAD_PREFIX = 'hw-upload-';
const LOAD_TIMEOUT_MS = 10000;

export const ALLOWED_EXTENSIONS = ['.ttf', '.otf', '.woff', '.woff2'];
export const MAX_FONT_SIZE = 5 * 1024 * 1024; // 5 MB

/* ---------- In-memory state ---------- */
let uploadedFonts = [];          // public records: { id, name, filename, uploadedAt }
let uploadedFontMap = new Map(); // id -> record (for O(1) lookup)
let faceMap = new Map();         // id -> FontFace (for O(1) delete)
let dbPromise = null;
let hasLoadedFromDB = false;

/* ---------- IndexedDB helpers ---------- */
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open font storage.'));
  });
  return dbPromise;
}

async function idbGetAll() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    try {
      tx.objectStore(STORE).put(record);
    } catch (err) {
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Could not store font.'));
    tx.onabort = () => reject(tx.error || new Error('Font storage transaction aborted.'));
  });
}

async function idbDelete(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Could not delete font.'));
    tx.onabort = () => reject(tx.error || new Error('Font deletion transaction aborted.'));
  });
}

/* ---------- FontFace registration ---------- */
function loadFaceWithTimeout(face, ms) {
  return Promise.race([
    face.load(),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Font load timed out.')), ms)
    ),
  ]);
}

function registerFace(id, face) {
  document.fonts.add(face);
  faceMap.set(id, face);
}

function unregisterFace(id) {
  const face = faceMap.get(id);
  if (!face) return;
  try {
    document.fonts.delete(face);
  } catch (err) {
    console.warn('Could not remove FontFace:', err);
  }
  faceMap.delete(id);
}

function fontsSupported() {
  return (
    typeof FontFace !== 'undefined' &&
    typeof document !== 'undefined' &&
    document.fonts &&
    typeof document.fonts.add === 'function'
  );
}

/* ---------- Public API ---------- */

export function isUploadedFontId(id) {
  return typeof id === 'string' && id.startsWith(UPLOAD_PREFIX);
}

export function getUploadedFonts() {
  return uploadedFonts.slice();
}

export function getUploadedFont(id) {
  return uploadedFontMap.get(id) || null;
}

/**
 * Load every uploaded font from IndexedDB in parallel, register each with
 * the FontFace API so the browser knows how to render it.
 * Safe to call multiple times: subsequent calls return the cached list.
 */
export async function loadAllUploadedFonts() {
  if (hasLoadedFromDB) return uploadedFonts.slice();
  if (!fontsSupported()) return [];

  let records;
  try {
    records = await idbGetAll();
  } catch (err) {
    console.warn('Could not read uploaded fonts from storage:', err);
    return [];   // don't set hasLoadedFromDB — allow retry
  }

  if (!records.length) {
    hasLoadedFromDB = true;
    return [];
  }

  // Parallel load — every font is buffer-backed so all loads finish quickly.
  const results = await Promise.allSettled(
    records.map(async (rec) => {
      try {
        const face = new FontFace(rec.id, rec.data);
        await loadFaceWithTimeout(face, LOAD_TIMEOUT_MS);
        registerFace(rec.id, face);
        return {
          id: rec.id,
          name: rec.name,
          filename: rec.filename,
          uploadedAt: rec.uploadedAt,
        };
      } catch (err) {
        console.warn('Could not load uploaded font:', rec.name, err);
        return null;
      }
    })
  );

  uploadedFonts = [];
  uploadedFontMap.clear();
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value) {
      uploadedFonts.push(r.value);
      uploadedFontMap.set(r.value.id, r.value);
    }
  }

  hasLoadedFromDB = true;
  return uploadedFonts.slice();
}

/**
 * Validate, load, register and persist a font file.
 * @param {File|Blob} file — must have `.arrayBuffer()` and `.name`
 */
export async function addUploadedFont(file) {
  if (!file || typeof file.arrayBuffer !== 'function') {
    throw new Error('No file provided.');
  }
  const filename = file.name || 'font';
  const lower = filename.toLowerCase();
  const ok = ALLOWED_EXTENSIONS.some(ext => lower.endsWith(ext));
  if (!ok) {
    throw new Error('Unsupported file type. Use .ttf, .otf, .woff or .woff2.');
  }
  if (file.size > MAX_FONT_SIZE) {
    throw new Error('Font file is too large (max 5 MB).');
  }
  if (file.size === 0) {
    throw new Error('Font file is empty.');
  }
  if (!fontsSupported()) {
    throw new Error('Your browser does not support custom fonts.');
  }

  let buffer;
  try {
    buffer = await file.arrayBuffer();
  } catch (err) {
    throw new Error('Could not read the file. Please try again.');
  }

  const timestamp = Date.now();
  const id = UPLOAD_PREFIX + timestamp.toString(36) + '-' +
             Math.random().toString(36).slice(2, 6);
  const name = filename.replace(/\.[^.]+$/, '');

  // Validate by loading before persisting.
  let face;
  try {
    face = new FontFace(id, buffer);
    await loadFaceWithTimeout(face, LOAD_TIMEOUT_MS);
  } catch (err) {
    throw new Error(
      'This font file could not be loaded. It may be corrupt or not a valid font.'
    );
  }

  // Persist to IndexedDB.
  try {
    await idbPut({
      id,
      name,
      filename,
      size: file.size,
      data: buffer,
      uploadedAt: timestamp,
    });
  } catch (err) {
    console.warn('Could not persist font:', err);
    throw new Error('Could not save the font — your browser storage may be full.');
  }

  // Register with document.fonts (only after persist succeeds).
  registerFace(id, face);

  const record = { id, name, filename, uploadedAt: timestamp };
  uploadedFonts.push(record);
  uploadedFontMap.set(id, record);
  return record;
}

export async function removeUploadedFont(id) {
  try {
    await idbDelete(id);
  } catch (err) {
    console.warn('Could not delete font from storage:', err);
    // Continue anyway — clean up in-memory state regardless.
  }

  unregisterFace(id);
  uploadedFonts = uploadedFonts.filter(f => f.id !== id);
  uploadedFontMap.delete(id);
}

/** Remove all uploaded fonts. Useful for a "reset app" button. */
export async function clearAllUploadedFonts() {
  const ids = uploadedFonts.map(f => f.id);
  for (const id of ids) {
    try { await idbDelete(id); } catch { /* ignore */ }
    unregisterFace(id);
  }
  uploadedFonts = [];
  uploadedFontMap.clear();
}