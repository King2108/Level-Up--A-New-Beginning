import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AIConversation, ChatMessage, LevelUpState } from '../types/levelup';
import type { EncryptedEnvelope } from './crypto';
import { sanitizeMessagesForCloud } from './aiHistory';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase client appears offline — verify configuration.');
      return false;
    }
    // Permission denied on /test/connection simply confirms server connectivity with rules active.
    return true;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutGoogle() {
  return signOut(auth);
}

export interface CloudBackupDoc {
  ownerId: string;
  deviceId: string;
  version: number;
  clientUpdatedAt: string;
  summary?: string;
  payload: Record<string, unknown>;
}

const MEDIA_POINTER_PREFIX = '__cloud_media__:';
const BACKUP_CHUNK_SIZE = 450000;

async function uploadMediaBlob(userId: string, mediaId: string, dataUrl: string): Promise<void> {
  const safeId = mediaId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const docPath = `users/${userId}/media/${safeId}`;
  const ref = doc(db, 'users', userId, 'media', safeId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await setDoc(ref, { dataUrl: dataUrl.slice(0, 750000), updatedAt: serverTimestamp() }, { merge: true });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        mediaId: safeId,
        dataUrl: dataUrl.slice(0, 750000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

async function fetchMediaBlob(userId: string, mediaId: string): Promise<string | undefined> {
  const safeId = mediaId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'media', safeId));
    if (!snap.exists()) return undefined;
    const d = snap.data();
    return typeof d.dataUrl === 'string' ? d.dataUrl : undefined;
  } catch {
    return undefined;
  }
}

async function offloadMediaFromPayload(
  userId: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const cloned = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;

  if (Array.isArray(cloned.progressLogs)) {
    for (const item of cloned.progressLogs as Array<Record<string, unknown>>) {
      if (item && typeof item.photoDataUrl === 'string' && item.photoDataUrl.startsWith('data:')) {
        const mediaId = `prg_${String(item.id || Date.now()).slice(0, 96)}`;
        if (item.photoDataUrl.length <= 740000) {
          await uploadMediaBlob(userId, mediaId, item.photoDataUrl);
          item.photoDataUrl = `${MEDIA_POINTER_PREFIX}${mediaId}`;
        }
      }
    }
  }

  if (Array.isArray(cloned.savedCards)) {
    for (const item of cloned.savedCards as Array<Record<string, unknown>>) {
      if (item && typeof item.thumbnailDataUrl === 'string' && item.thumbnailDataUrl.startsWith('data:')) {
        const mediaId = `crd_${String(item.id || Date.now()).slice(0, 96)}`;
        if (item.thumbnailDataUrl.length <= 740000) {
          await uploadMediaBlob(userId, mediaId, item.thumbnailDataUrl);
          item.thumbnailDataUrl = `${MEDIA_POINTER_PREFIX}${mediaId}`;
        }
      }
    }
  }

  return cloned;
}

async function rehydrateMediaInPayload(
  userId: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (Array.isArray(payload.progressLogs)) {
    for (const item of payload.progressLogs as Array<Record<string, unknown>>) {
      if (
        item &&
        typeof item.photoDataUrl === 'string' &&
        item.photoDataUrl.startsWith(MEDIA_POINTER_PREFIX)
      ) {
        const mediaId = item.photoDataUrl.slice(MEDIA_POINTER_PREFIX.length);
        const restored = await fetchMediaBlob(userId, mediaId);
        if (restored) item.photoDataUrl = restored;
        else delete item.photoDataUrl;
      }
    }
  }

  if (Array.isArray(payload.savedCards)) {
    for (const item of payload.savedCards as Array<Record<string, unknown>>) {
      if (
        item &&
        typeof item.thumbnailDataUrl === 'string' &&
        item.thumbnailDataUrl.startsWith(MEDIA_POINTER_PREFIX)
      ) {
        const mediaId = item.thumbnailDataUrl.slice(MEDIA_POINTER_PREFIX.length);
        const restored = await fetchMediaBlob(userId, mediaId);
        if (restored) item.thumbnailDataUrl = restored;
        else delete item.thumbnailDataUrl;
      }
    }
  }

  return payload;
}

export async function fetchCloudBackup(userId: string): Promise<CloudBackupDoc | null> {
  const docPath = `users/${userId}/backups/latest`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'backups', 'latest'));
    if (!snap.exists()) return null;
    const raw = snap.data() as CloudBackupDoc;
    let resolvedPayload = raw.payload;

    // Automatically reassemble sharded backups when payload exceeds single-document size
    if (
      resolvedPayload &&
      resolvedPayload._chunked === true &&
      typeof resolvedPayload.chunkCount === 'number'
    ) {
      const count = Math.max(0, Math.floor(resolvedPayload.chunkCount));
      const parts: string[] = [];
      for (let i = 0; i < count; i++) {
        const cSnap = await getDoc(doc(db, 'users', userId, 'backupChunks', `chunk_${i}`));
        if (!cSnap.exists()) {
          throw new Error(`Missing backup chunk ${i + 1} of ${count}.`);
        }
        parts.push(String(cSnap.data().data || ''));
      }
      resolvedPayload = JSON.parse(parts.join('')) as Record<string, unknown>;
    }

    const hydrated = await rehydrateMediaInPayload(userId, resolvedPayload);
    return { ...raw, payload: hydrated };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function pushCloudBackup(userId: string, state: LevelUpState): Promise<void> {
  const docPath = `users/${userId}/backups/latest`;
  const stamped: LevelUpState = { ...state, ownerUid: userId };
  const rawPayload = JSON.parse(JSON.stringify(stamped)) as Record<string, unknown>;
  if (state.bodyScanSettings?.excludeScansFromCloudSync !== false) {
    delete rawPayload.postureScans;
    delete rawPayload.outfitScans;
    delete rawPayload.bodyMeasurements;
  }
  const safeVersion = Math.max(1, Math.floor(state.version || 1));

  try {
    // 1. Offload all photos/thumbnails into dedicated /media/{mediaId} documents
    const compactPayload = await offloadMediaFromPayload(userId, rawPayload);
    const serialized = JSON.stringify(compactPayload);

    // 2. If remaining JSON still exceeds 450 KB, automatically shard across /backupChunks/chunk_i
    let storedPayload: Record<string, unknown> = compactPayload;
    if (serialized.length > BACKUP_CHUNK_SIZE) {
      const chunks: string[] = [];
      for (let offset = 0; offset < serialized.length; offset += BACKUP_CHUNK_SIZE) {
        chunks.push(serialized.slice(offset, offset + BACKUP_CHUNK_SIZE));
      }
      for (let i = 0; i < chunks.length; i++) {
        const chunkId = `chunk_${i}`;
        const chunkRef = doc(db, 'users', userId, 'backupChunks', chunkId);
        const existingChunk = await getDoc(chunkRef);
        if (existingChunk.exists()) {
          await setDoc(
            chunkRef,
            { index: i, data: chunks[i], updatedAt: serverTimestamp() },
            { merge: true }
          );
        } else {
          await setDoc(chunkRef, {
            ownerId: userId,
            chunkId,
            index: i,
            data: chunks[i],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      storedPayload = { _chunked: true, chunkCount: chunks.length, totalBytes: serialized.length };
    }

    const existingSnap = await getDoc(doc(db, 'users', userId, 'backups', 'latest'));
    const summary = `${state.tasks.length} tasks · ${state.runs.length} runs · ${state.gymSessions.length} gym · ${state.books.length} books${storedPayload._chunked ? ` · ${storedPayload.chunkCount} chunks` : ''}`;
    if (existingSnap.exists()) {
      await setDoc(
        doc(db, 'users', userId, 'backups', 'latest'),
        {
          deviceId: state.deviceId.slice(0, 128),
          version: safeVersion,
          clientUpdatedAt: state.updatedAt.slice(0, 64),
          summary: summary.slice(0, 400),
          payload: storedPayload,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(doc(db, 'users', userId, 'backups', 'latest'), {
        ownerId: userId,
        deviceId: state.deviceId.slice(0, 128),
        version: safeVersion,
        clientUpdatedAt: state.updatedAt.slice(0, 64),
        summary: summary.slice(0, 400),
        payload: storedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function pushEncryptedVaultBackup(
  userId: string,
  profile: 'male' | 'female',
  envelope: EncryptedEnvelope
): Promise<void> {
  const docPath = `users/${userId}/privateVault/${profile}`;
  try {
    const existingSnap = await getDoc(doc(db, 'users', userId, 'privateVault', profile));
    if (existingSnap.exists()) {
      await setDoc(
        doc(db, 'users', userId, 'privateVault', profile),
        {
          ciphertext: envelope.ciphertext,
          iv: envelope.iv,
          salt: envelope.salt,
          version: envelope.version,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(doc(db, 'users', userId, 'privateVault', profile), {
        ownerId: userId,
        profile,
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        salt: envelope.salt,
        version: envelope.version,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchEncryptedVaultBackup(
  userId: string,
  profile: 'male' | 'female'
): Promise<EncryptedEnvelope | null> {
  const docPath = `users/${userId}/privateVault/${profile}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'privateVault', profile));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ciphertext: String(d.ciphertext),
      iv: String(d.iv),
      salt: String(d.salt),
      version: Number(d.version || 1),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function deleteEncryptedVaultBackup(
  userId: string,
  profile: 'male' | 'female'
): Promise<void> {
  const docPath = `users/${userId}/privateVault/${profile}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'privateVault', profile));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// --- LEVEL UP AI Permanent Conversations Cloud Sync ---

export async function fetchCloudConversations(userId: string): Promise<AIConversation[]> {
  const colPath = `users/${userId}/aiConversations`;
  try {
    const q = query(
      collection(db, 'users', userId, 'aiConversations'),
      where('ownerId', '==', userId),
      limit(100)
    );
    const snap = await getDocs(q);
    const results: AIConversation[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const msgs = Array.isArray(d.messages) ? (d.messages as ChatMessage[]) : [];
      results.push({
        id: String(d.conversationId || docSnap.id),
        ownerUid: userId,
        title: String(d.title || 'Saved Conversation'),
        titleAuto: Boolean(d.titleAuto),
        messages: msgs,
        messageCount: typeof d.messageCount === 'number' ? d.messageCount : msgs.length,
        preview: String(d.preview || ''),
        createdAt: String(d.clientCreatedAt || new Date().toISOString()),
        updatedAt: String(d.clientUpdatedAt || new Date().toISOString()),
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'synced',
      });
    });
    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function pushCloudConversation(
  userId: string,
  conv: AIConversation
): Promise<void> {
  const docPath = `users/${userId}/aiConversations/${conv.id}`;
  const cleanMessages = sanitizeMessagesForCloud(conv.messages || []);
  const safeTitle = String(conv.title || 'Saved Conversation').trim().slice(0, 160) || 'Saved Conversation';
  const safePreview = String(conv.preview || '').slice(0, 240);
  const safeCreatedAt = String(conv.createdAt || new Date().toISOString()).slice(0, 64);
  const safeUpdatedAt = String(conv.updatedAt || new Date().toISOString()).slice(0, 64);

  try {
    const ref = doc(db, 'users', userId, 'aiConversations', conv.id);
    if (conv.lastSyncedAt) {
      try {
        await setDoc(
          ref,
          {
            title: safeTitle,
            titleAuto: Boolean(conv.titleAuto),
            preview: safePreview,
            messageCount: cleanMessages.length,
            messages: cleanMessages,
            clientUpdatedAt: safeUpdatedAt,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        return;
      } catch {
        // Fall through to full create/verify if doc was removed server-side
      }
    }
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await setDoc(
        ref,
        {
          title: safeTitle,
          titleAuto: Boolean(conv.titleAuto),
          preview: safePreview,
          messageCount: cleanMessages.length,
          messages: cleanMessages,
          clientUpdatedAt: safeUpdatedAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(ref, {
        ownerId: userId,
        conversationId: conv.id,
        title: safeTitle,
        titleAuto: Boolean(conv.titleAuto),
        preview: safePreview,
        messageCount: cleanMessages.length,
        messages: cleanMessages,
        clientCreatedAt: safeCreatedAt,
        clientUpdatedAt: safeUpdatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCloudConversation(
  userId: string,
  conversationId: string
): Promise<void> {
  const docPath = `users/${userId}/aiConversations/${conversationId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'aiConversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
