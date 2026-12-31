// Persistent, version-controlled IndexedDB database for LEVEL UP.
// Replaces localStorage as the primary durable store while keeping automatic
// backward-compatible migration from legacy v1 localStorage records.

import type {
  AIConversation,
  AIConversationTombstone,
  LevelUpState,
  LocalAIJobRecord,
  RecoverySnapshot,
} from '../types/levelup';
import {
  CURRENT_SCHEMA_VERSION,
  SNAPSHOTS_KEY,
  STORAGE_KEY,
  createInitialState,
  migrateAndNormalizeState,
} from './storage';

const DB_NAME = 'levelup_persistent_db';
const DB_VERSION = 4;
const STORE_STATE = 'app_state';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_AI_CONVS = 'ai_conversations';
const STORE_AI_TOMBSTONES = 'ai_tombstones';
const STORE_AI_JOBS = 'ai_jobs';
const STATE_RECORD_KEY = 'primary';
const MAX_SNAPSHOTS = 12;
const LS_AI_CONVS_FALLBACK = 'levelup_ai_conversations_fallback_v1';
const LS_AI_TOMBSTONES_FALLBACK = 'levelup_ai_tombstones_fallback_v1';
const LS_AI_JOBS_FALLBACK = 'levelup_ai_jobs_fallback_v1';

export interface BootLoadResult {
  state: LevelUpState;
  snapshots: RecoverySnapshot[];
  migratedFrom?: string;
  recoveryWarning?: string;
  storageEngine: 'indexeddb' | 'localstorage-fallback';
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AI_CONVS)) {
        db.createObjectStore(STORE_AI_CONVS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AI_TOMBSTONES)) {
        db.createObjectStore(STORE_AI_TOMBSTONES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AI_JOBS)) {
        db.createObjectStore(STORE_AI_JOBS, { keyPath: 'jobId' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedDbPromise = null;
      };
      db.onversionchange = () => {
        cachedDbPromise = null;
        try {
          db.close();
        } catch {
          // ignore close errors
        }
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB.'));
    };
  });
  return cachedDbPromise;
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut<T>(
  db: IDBDatabase,
  storeName: string,
  value: T,
  key?: IDBValidKey
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = key !== undefined ? store.put(value, key) : store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

function idbDelete(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function readLegacyLocalStorage(): { raw: Partial<LevelUpState> | null; snapshots: RecoverySnapshot[] } {
  let raw: Partial<LevelUpState> | null = null;
  let snapshots: RecoverySnapshot[] = [];
  try {
    const rawStr = localStorage.getItem(STORAGE_KEY);
    if (rawStr) {
      raw = JSON.parse(rawStr) as Partial<LevelUpState>;
    }
  } catch (err) {
    console.error('Failed parsing legacy localStorage state:', err);
  }
  try {
    const snapStr = localStorage.getItem(SNAPSHOTS_KEY);
    if (snapStr) {
      const parsed = JSON.parse(snapStr);
      if (Array.isArray(parsed)) snapshots = parsed as RecoverySnapshot[];
    }
  } catch {
    snapshots = [];
  }
  return { raw, snapshots };
}

export async function saveSnapshotToDb(
  state: LevelUpState,
  label: string
): Promise<RecoverySnapshot[]> {
  const snap: RecoverySnapshot = {
    id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label,
    createdAt: new Date().toISOString(),
    version: state.version,
    taskCount: state.tasks.length,
    payload: JSON.stringify(state),
  };

  try {
    const db = await openDatabase();
    await idbPut(db, STORE_SNAPSHOTS, snap);
    const all = await idbGetAll<RecoverySnapshot>(db, STORE_SNAPSHOTS);
    all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    // Prune older snapshots beyond MAX_SNAPSHOTS while keeping latest safe backups
    const overflow = all.slice(MAX_SNAPSHOTS);
    for (const old of overflow) {
      await idbDelete(db, STORE_SNAPSHOTS, old.id);
    }
    const kept = all.slice(0, MAX_SNAPSHOTS);
    return kept;
  } catch {
    // Fallback snapshot persistence inside localStorage
    try {
      const existingRaw = localStorage.getItem(SNAPSHOTS_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as RecoverySnapshot[]) : [];
      const next = [snap, ...(Array.isArray(existing) ? existing : [])].slice(0, 6);
      localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(next));
      return next;
    } catch {
      return [snap];
    }
  }
}

let cancelPendingMirror: (() => void) | null = null;
let latestMirrorState: LevelUpState | null = null;
let lastMirroredVersion: number | null = null;

function writeMirrorSync(stamped: LevelUpState): boolean {
  if (lastMirroredVersion === stamped.version && stamped.version > 0) {
    return true;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
    lastMirroredVersion = stamped.version;
    return true;
  } catch {
    return false;
  }
}

export function flushLocalMirrorNow(state?: LevelUpState): void {
  const target = state
    ? { ...state, schemaVersion: CURRENT_SCHEMA_VERSION }
    : latestMirrorState;
  if (!target) return;
  if (cancelPendingMirror) {
    cancelPendingMirror();
    cancelPendingMirror = null;
  }
  latestMirrorState = null;
  writeMirrorSync(target);
}

function scheduleMirrorWrite(stamped: LevelUpState): void {
  latestMirrorState = stamped;
  if (cancelPendingMirror) return;
  const run = () => {
    cancelPendingMirror = null;
    const toWrite = latestMirrorState;
    latestMirrorState = null;
    if (toWrite) writeMirrorSync(toWrite);
  };
  const win = typeof window !== 'undefined'
    ? (window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      })
    : undefined;
  if (win?.requestIdleCallback && win?.cancelIdleCallback) {
    const reqIdle = win.requestIdleCallback;
    const cancelIdle = win.cancelIdleCallback;
    const id = reqIdle(run, { timeout: 4000 });
    cancelPendingMirror = () => cancelIdle(id);
  } else {
    const id = globalThis.setTimeout(run, 2500);
    cancelPendingMirror = () => globalThis.clearTimeout(id);
  }
}

export async function saveStateToDb(state: LevelUpState): Promise<boolean> {
  const stamped: LevelUpState = {
    ...state,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
  let savedIdb = false;
  try {
    const db = await openDatabase();
    await idbPut(db, STORE_STATE, stamped, STATE_RECORD_KEY);
    savedIdb = true;
  } catch (err) {
    console.error('IndexedDB write failed; keeping localStorage mirror:', err);
  }
  // Keep lightweight mirror updated off the critical interaction path
  if (savedIdb) {
    scheduleMirrorWrite(stamped);
    return true;
  }
  return writeMirrorSync(stamped);
}

export async function bootLoadDatabase(): Promise<BootLoadResult> {
  try {
    const db = await openDatabase();
    const idbRecord = await idbGet<Partial<LevelUpState>>(db, STORE_STATE, STATE_RECORD_KEY);
    const idbSnaps = await idbGetAll<RecoverySnapshot>(db, STORE_SNAPSHOTS);
    idbSnaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const legacy = readLegacyLocalStorage();

    // Case 1: IndexedDB already has user data — run sequential schema check / migration
    if (idbRecord && typeof idbRecord === 'object') {
      const prevSchema = typeof idbRecord.schemaVersion === 'number' ? idbRecord.schemaVersion : 1;
      try {
        // Save automatic pre-migration snapshot before upgrading schema
        if (prevSchema < CURRENT_SCHEMA_VERSION) {
          const preMigSnap: RecoverySnapshot = {
            id: `snap_mig_${prevSchema}_to_${CURRENT_SCHEMA_VERSION}_${Date.now()}`,
            label: `Pre-migration backup (schema v${prevSchema} → v${CURRENT_SCHEMA_VERSION})`,
            createdAt: new Date().toISOString(),
            version: typeof idbRecord.version === 'number' ? idbRecord.version : 1,
            taskCount: Array.isArray(idbRecord.tasks) ? idbRecord.tasks.length : 0,
            payload: JSON.stringify(idbRecord),
          };
          await idbPut(db, STORE_SNAPSHOTS, preMigSnap);
        }

        const migrated = migrateAndNormalizeState(idbRecord);
        if (prevSchema < CURRENT_SCHEMA_VERSION) {
          await idbPut(db, STORE_STATE, migrated, STATE_RECORD_KEY);
        }
        const finalSnaps = await idbGetAll<RecoverySnapshot>(db, STORE_SNAPSHOTS);
        finalSnaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            return {
          state: migrated,
          snapshots: finalSnaps,
          migratedFrom: prevSchema < CURRENT_SCHEMA_VERSION ? `schema v${prevSchema}` : undefined,
          storageEngine: 'indexeddb',
        };
      } catch (err) {
        // Never wipe data if migration fails — preserve raw payload as a recovery snapshot!
        console.error('Migration error; preserving original data:', err);
        const failSnap: RecoverySnapshot = {
          id: `snap_recovery_${Date.now()}`,
          label: `Preserved data after failed migration (schema v${prevSchema})`,
          createdAt: new Date().toISOString(),
          version: typeof idbRecord.version === 'number' ? idbRecord.version : 1,
          taskCount: Array.isArray(idbRecord.tasks) ? idbRecord.tasks.length : 0,
          payload: JSON.stringify(idbRecord),
        };
        await idbPut(db, STORE_SNAPSHOTS, failSnap);
        const finalSnaps = await idbGetAll<RecoverySnapshot>(db, STORE_SNAPSHOTS);
        finalSnaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            return {
          state: createInitialState(),
          snapshots: finalSnaps,
          recoveryWarning:
            'A database migration issue was detected. Your original data was preserved in Local Recovery Snapshots — open Account Centre to inspect or restore.',
          storageEngine: 'indexeddb',
        };
      }
    }

    // Case 2: First upgrade from legacy localStorage → IndexedDB (never lose existing records!)
    if (legacy.raw) {
      const migrated = migrateAndNormalizeState(legacy.raw);
      const migSnap: RecoverySnapshot = {
        id: `snap_idb_upgrade_${Date.now()}`,
        label: 'Auto-backup before IndexedDB upgrade (v1 → v2)',
        createdAt: new Date().toISOString(),
        version: migrated.version,
        taskCount: migrated.tasks.length,
        payload: JSON.stringify(legacy.raw),
      };
      await idbPut(db, STORE_SNAPSHOTS, migSnap);
      for (const s of legacy.snapshots) {
        await idbPut(db, STORE_SNAPSHOTS, s);
      }
      await idbPut(db, STORE_STATE, migrated, STATE_RECORD_KEY);
      const finalSnaps = await idbGetAll<RecoverySnapshot>(db, STORE_SNAPSHOTS);
      finalSnaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return {
        state: migrated,
        snapshots: finalSnaps,
        migratedFrom: 'localStorage (v1)',
        storageEngine: 'indexeddb',
      };
    }

    // Case 3: Truly fresh install
    const initial = createInitialState();
    initial.schemaVersion = CURRENT_SCHEMA_VERSION;
    await idbPut(db, STORE_STATE, initial, STATE_RECORD_KEY);
    return {
      state: initial,
      snapshots: [],
      storageEngine: 'indexeddb',
    };
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to localStorage:', err);
    const legacy = readLegacyLocalStorage();
    return {
      state: legacy.raw ? migrateAndNormalizeState(legacy.raw) : createInitialState(),
      snapshots: legacy.snapshots,
      storageEngine: 'localstorage-fallback',
    };
  }
}

export async function clearPersistentSnapshots(): Promise<void> {
  try {
    const db = await openDatabase();
    const all = await idbGetAll<RecoverySnapshot>(db, STORE_SNAPSHOTS);
    for (const s of all) {
      await idbDelete(db, STORE_SNAPSHOTS, s.id);
    }
  } catch {
    // ignore
  }
}

// --- Permanent LEVEL UP AI Conversation History Store (IndexedDB + fallback) ---

function readFallbackList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackList<T>(key: string, list: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore quota fallback error
  }
}

export async function loadAllAIConversations(ownerUid?: string): Promise<AIConversation[]> {
  let all: AIConversation[] = [];
  try {
    const db = await openDatabase();
    all = await idbGetAll<AIConversation>(db, STORE_AI_CONVS);
  } catch {
    all = readFallbackList<AIConversation>(LS_AI_CONVS_FALLBACK);
  }
  const filtered = ownerUid
    ? all.filter((c) => !c.ownerUid || c.ownerUid === ownerUid)
    : all.filter((c) => !c.ownerUid);
  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveAIConversationToDb(conv: AIConversation): Promise<boolean> {
  try {
    const db = await openDatabase();
    await idbPut(db, STORE_AI_CONVS, conv);
    return true;
  } catch {
    const list = readFallbackList<AIConversation>(LS_AI_CONVS_FALLBACK);
    const next = [conv, ...list.filter((c) => c.id !== conv.id)];
    writeFallbackList(LS_AI_CONVS_FALLBACK, next);
    return true;
  }
}

export async function deleteAIConversationFromDb(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    await idbDelete(db, STORE_AI_CONVS, id);
  } catch {
    const list = readFallbackList<AIConversation>(LS_AI_CONVS_FALLBACK);
    writeFallbackList(
      LS_AI_CONVS_FALLBACK,
      list.filter((c) => c.id !== id)
    );
  }
}

export async function saveAITombstoneToDb(id: string, ownerUid?: string): Promise<void> {
  const rec: AIConversationTombstone = {
    id,
    ownerUid,
    deletedAt: new Date().toISOString(),
  };
  try {
    const db = await openDatabase();
    await idbPut(db, STORE_AI_TOMBSTONES, rec);
  } catch {
    const list = readFallbackList<AIConversationTombstone>(LS_AI_TOMBSTONES_FALLBACK);
    writeFallbackList(LS_AI_TOMBSTONES_FALLBACK, [rec, ...list.filter((t) => t.id !== id)]);
  }
}

export async function loadAITombstones(ownerUid?: string): Promise<AIConversationTombstone[]> {
  let all: AIConversationTombstone[] = [];
  try {
    const db = await openDatabase();
    all = await idbGetAll<AIConversationTombstone>(db, STORE_AI_TOMBSTONES);
  } catch {
    all = readFallbackList<AIConversationTombstone>(LS_AI_TOMBSTONES_FALLBACK);
  }
  return ownerUid ? all.filter((t) => !t.ownerUid || t.ownerUid === ownerUid) : all;
}

export async function clearAITombstoneFromDb(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    await idbDelete(db, STORE_AI_TOMBSTONES, id);
  } catch {
    const list = readFallbackList<AIConversationTombstone>(LS_AI_TOMBSTONES_FALLBACK);
    writeFallbackList(
      LS_AI_TOMBSTONES_FALLBACK,
      list.filter((t) => t.id !== id)
    );
  }
}

// --- Persistent LEVEL UP AI Background Job Store (IndexedDB + fallback) ---

export async function loadAllLocalAIJobs(ownerUid?: string): Promise<LocalAIJobRecord[]> {
  let all: LocalAIJobRecord[] = [];
  try {
    const db = await openDatabase();
    all = await idbGetAll<LocalAIJobRecord>(db, STORE_AI_JOBS);
  } catch {
    all = readFallbackList<LocalAIJobRecord>(LS_AI_JOBS_FALLBACK);
  }
  const filtered = ownerUid
    ? all.filter((j) => !j.ownerUid || j.ownerUid === ownerUid)
    : all.filter((j) => !j.ownerUid);
  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveLocalAIJobToDb(job: LocalAIJobRecord): Promise<void> {
  try {
    const db = await openDatabase();
    await idbPut(db, STORE_AI_JOBS, job);
  } catch {
    const list = readFallbackList<LocalAIJobRecord>(LS_AI_JOBS_FALLBACK);
    writeFallbackList(LS_AI_JOBS_FALLBACK, [job, ...list.filter((j) => j.jobId !== job.jobId)]);
  }
}

export async function deleteLocalAIJobFromDb(jobId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await idbDelete(db, STORE_AI_JOBS, jobId);
  } catch {
    const list = readFallbackList<LocalAIJobRecord>(LS_AI_JOBS_FALLBACK);
    writeFallbackList(
      LS_AI_JOBS_FALLBACK,
      list.filter((j) => j.jobId !== jobId)
    );
  }
}

export async function loadSingleAIConversation(id: string): Promise<AIConversation | null> {
  try {
    const db = await openDatabase();
    const rec = await idbGet<AIConversation>(db, STORE_AI_CONVS, id);
    return rec || null;
  } catch {
    const list = readFallbackList<AIConversation>(LS_AI_CONVS_FALLBACK);
    return list.find((c) => c.id === id) || null;
  }
}
