// Real device biometric unlock (WebAuthn platform authenticator + non-extractable Web Crypto key).
// Requires the user's real fingerprint/face/screen-lock verification via the OS prompt on every unlock.
// Never stores the PIN in plaintext.

const BIO_META_KEY = 'lu_sc_bio_meta_v1';
const BIO_DB_NAME = 'levelup_sc_bio_db';
const BIO_DB_VERSION = 1;
const BIO_KEY_STORE = 'device_keys';
const BIO_KEY_ID = 'vault_wrap_key';

interface BiometricMeta {
  credentialId: string; // base64url
  ciphertext: string; // base64
  iv: string; // base64
  enabledAt: string;
}

function bytesToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToB64Url(buf: ArrayBuffer | Uint8Array): string {
  return bytesToB64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64UrlToBytes(b64url: string): Uint8Array {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  return b64ToBytes(b64url.replace(/-/g, '+').replace(/_/g, '/') + pad);
}

function openBioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(BIO_DB_NAME, BIO_DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(BIO_KEY_STORE)) {
        req.result.createObjectStore(BIO_KEY_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed opening biometric key store'));
  });
}

async function storeWrapKey(key: CryptoKey): Promise<void> {
  const db = await openBioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BIO_KEY_STORE, 'readwrite');
    const req = tx.objectStore(BIO_KEY_STORE).put(key, BIO_KEY_ID);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  db.close();
}

async function loadWrapKey(): Promise<CryptoKey | null> {
  const db = await openBioDb();
  const key = await new Promise<CryptoKey | null>((resolve, reject) => {
    const tx = db.transaction(BIO_KEY_STORE, 'readonly');
    const req = tx.objectStore(BIO_KEY_STORE).get(BIO_KEY_ID);
    req.onsuccess = () => resolve((req.result as CryptoKey) || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return key;
}

async function deleteWrapKey(): Promise<void> {
  try {
    const db = await openBioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BIO_KEY_STORE, 'readwrite');
      const req = tx.objectStore(BIO_KEY_STORE).delete(BIO_KEY_ID);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

function readBioMeta(): BiometricMeta | null {
  try {
    const raw = localStorage.getItem(BIO_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BiometricMeta;
  } catch {
    return null;
  }
}

export function hasBiometricEnabled(): boolean {
  return Boolean(readBioMeta()?.credentialId);
}

export async function checkBiometricSupport(): Promise<{
  supported: boolean;
  reason?: string;
}> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return {
      supported: false,
      reason: 'This browser does not support WebAuthn fingerprint/biometric unlock.',
    };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: 'Biometric unlock requires a secure HTTPS connection.',
    };
  }
  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        reason: 'No device fingerprint or screen-lock authenticator was detected.',
      };
    }
    return { supported: true };
  } catch {
    return {
      supported: false,
      reason: 'Could not verify biometric availability in this browser context.',
    };
  }
}

export async function enableBiometricUnlock(currentPin: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const support = await checkBiometricSupport();
  if (!support.supported) {
    return { ok: false, error: support.reason };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge as BufferSource,
        rp: {
          name: 'LEVEL UP Secret Chamber',
        },
        user: {
          id: userId as BufferSource,
          name: 'secret-chamber-local',
          displayName: 'LEVEL UP Vault Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'Fingerprint setup was canceled.' };
    }

    // Create a non-extractable device AES-GCM key in IndexedDB to wrap the vault PIN
    const wrapKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    await storeWrapKey(wrapKey);

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const enc = new TextEncoder().encode(currentPin);
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, enc);

    const meta: BiometricMeta = {
      credentialId: bytesToB64Url(credential.rawId),
      ciphertext: bytesToB64(cipher),
      iv: bytesToB64(iv),
      enabledAt: new Date().toISOString(),
    };
    localStorage.setItem(BIO_META_KEY, JSON.stringify(meta));
    return { ok: true };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'SecurityError' || name === 'NotAllowedError') {
      return {
        ok: false,
        error:
          'Fingerprint prompt was blocked or canceled. If you are inside an embedded preview frame, open the app directly in Chrome on your phone (or installed PWA) to register your fingerprint.',
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to register fingerprint unlock.',
    };
  }
}

export async function rewrapBiometricPin(newPin: string): Promise<void> {
  const meta = readBioMeta();
  if (!meta) return;
  try {
    const wrapKey = await loadWrapKey();
    if (!wrapKey) {
      await disableBiometricUnlock();
      return;
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const enc = new TextEncoder().encode(newPin);
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, enc);
    const updated: BiometricMeta = {
      ...meta,
      ciphertext: bytesToB64(cipher),
      iv: bytesToB64(iv),
    };
    localStorage.setItem(BIO_META_KEY, JSON.stringify(updated));
  } catch {
    await disableBiometricUnlock();
  }
}

export async function unlockWithBiometric(): Promise<{
  ok: boolean;
  pin?: string;
  error?: string;
}> {
  const meta = readBioMeta();
  if (!meta) {
    return { ok: false, error: 'Fingerprint unlock is not set up on this device.' };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge as BufferSource,
        allowCredentials: [
          {
            id: b64UrlToBytes(meta.credentialId) as BufferSource,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (!assertion) {
      return { ok: false, error: 'Fingerprint verification was canceled.' };
    }

    const wrapKey = await loadWrapKey();
    if (!wrapKey) {
      return {
        ok: false,
        error: 'Device unlock key missing. Unlock once with your PIN and re-enable fingerprint.',
      };
    }

    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64ToBytes(meta.iv) as BufferSource },
      wrapKey,
      b64ToBytes(meta.ciphertext) as BufferSource
    );
    return { ok: true, pin: new TextDecoder().decode(plainBuf) };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'SecurityError' || name === 'NotAllowedError') {
      return {
        ok: false,
        error:
          'Fingerprint unlock was canceled or blocked in this preview frame. Enter your PIN or open the installed PWA directly in Chrome.',
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Fingerprint verification failed.',
    };
  }
}

export async function disableBiometricUnlock(): Promise<void> {
  localStorage.removeItem(BIO_META_KEY);
  await deleteWrapKey();
}
