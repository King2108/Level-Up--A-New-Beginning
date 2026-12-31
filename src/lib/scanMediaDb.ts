// Isolated local IndexedDB store for optional Body/Posture/Outfit scan photos.
// Kept strictly separate from LevelUpState & Firestore cloud sync so scan photos
// never bloat localStorage, never leak to public stats, and can be deleted cleanly.

const SCAN_DB_NAME = 'levelup_scan_media_v1';
const SCAN_DB_VERSION = 1;
const STORE_PHOTOS = 'scan_photos';

export interface StoredScanPhotoRecord {
  id: string; // matches PostureScanRecord.id or OutfitScanRecord.id
  kind: 'posture' | 'outfit';
  dataUrl: string;
  createdAt: string;
}

function openScanDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(SCAN_DB_NAME, SCAN_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open scan media database'));
  });
}

export async function saveScanPhoto(record: StoredScanPhotoRecord): Promise<boolean> {
  try {
    const db = await openScanDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      const req = tx.objectStore(STORE_PHOTOS).put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadScanPhoto(id: string): Promise<string | null> {
  try {
    const db = await openScanDb();
    const rec = await new Promise<StoredScanPhotoRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readonly');
      const req = tx.objectStore(STORE_PHOTOS).get(id);
      req.onsuccess = () => resolve(req.result as StoredScanPhotoRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rec?.dataUrl || null;
  } catch {
    return null;
  }
}

export async function deleteScanPhoto(id: string): Promise<void> {
  try {
    const db = await openScanDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      const req = tx.objectStore(STORE_PHOTOS).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Ignore storage cleanup errors
  }
}

export async function clearAllScanPhotos(): Promise<void> {
  try {
    const db = await openScanDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      const req = tx.objectStore(STORE_PHOTOS).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
