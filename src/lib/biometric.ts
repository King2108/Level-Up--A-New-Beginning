// Real device biometric unlock:
// - On Android APK (Capacitor): uses native AndroidX BiometricPrompt + hardware-backed
//   Android Keystore AES-256-GCM encryption via LevelUpBiometricPlugin.
// - On Web / Chrome / PWA: uses WebAuthn platform authenticator + non-extractable Web Crypto key.
// Never stores the vault PIN in plaintext.

import { Capacitor, registerPlugin } from '@capacitor/core';

const BIO_META_KEY = 'lu_sc_bio_meta_v1';
const BIO_NATIVE_FLAG_KEY = 'lu_sc_bio_native_flag_v1';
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

interface NativeBiometricPlugin {
  checkSupport(): Promise<{
    supported: boolean;
    enrolled: boolean;
    strength: string;
    reason?: string;
  }>;
  isEnabled(): Promise<{ enabled: boolean }>;
  enable(opts: {
    pin: string;
    title?: string;
    subtitle?: string;
  }): Promise<{ ok: boolean; canceled?: boolean; error?: string }>;
  unlock(opts?: {
    title?: string;
    subtitle?: string;
  }): Promise<{
    ok: boolean;
    pin?: string;
    canceled?: boolean;
    invalidated?: boolean;
    error?: string;
  }>;
  rewrap(opts: { pin: string }): Promise<{ ok: boolean; needsReenroll?: boolean }>;
  disable(): Promise<{ ok: boolean }>;
}

const LevelUpBiometric = registerPlugin<NativeBiometricPlugin>('LevelUpBiometric');

export function isNativeBiometricAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpBiometric')
    );
  } catch {
    return false;
  }
}

function setNativeEnabledFlag(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(BIO_NATIVE_FLAG_KEY, '1');
    else localStorage.removeItem(BIO_NATIVE_FLAG_KEY);
  } catch {
    // ignore storage errors
  }
}

function getNativeEnabledFlag(): boolean {
  try {
    return localStorage.getItem(BIO_NATIVE_FLAG_KEY) === '1';
  } catch {
    return false;
  }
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

function toArrayBuffer(arr: Uint8Array): ArrayBuffer {
  return arr.buffer.slice(arr.byteOffset, arr.byteOffset + arr.byteLength) as ArrayBuffer;
}

export function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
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
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore
        }
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error || new Error('Failed opening biometric key store'));
  });
}

async function storeWrapKey(key: CryptoKey): Promise<void> {
  const db = await openBioDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BIO_KEY_STORE, 'readwrite');
      const req = tx.objectStore(BIO_KEY_STORE).put(key, BIO_KEY_ID);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function loadWrapKey(): Promise<CryptoKey | null> {
  const db = await openBioDb();
  try {
    return await new Promise<CryptoKey | null>((resolve, reject) => {
      const tx = db.transaction(BIO_KEY_STORE, 'readonly');
      const req = tx.objectStore(BIO_KEY_STORE).get(BIO_KEY_ID);
      req.onsuccess = () => resolve((req.result as CryptoKey) || null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function deleteWrapKey(): Promise<void> {
  try {
    const db = await openBioDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BIO_KEY_STORE, 'readwrite');
        const req = tx.objectStore(BIO_KEY_STORE).delete(BIO_KEY_ID);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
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
  if (isNativeBiometricAvailable()) {
    return getNativeEnabledFlag();
  }
  return Boolean(readBioMeta()?.credentialId);
}

/**
 * Reconciles the synchronous enabled cache with native Android SharedPreferences
 * (used on mount so stale flags never linger after an OS keystore reset).
 */
export async function syncBiometricEnabledState(): Promise<boolean> {
  if (isNativeBiometricAvailable()) {
    try {
      const res = await LevelUpBiometric.isEnabled();
      const enabled = Boolean(res?.enabled);
      setNativeEnabledFlag(enabled);
      return enabled;
    } catch {
      return getNativeEnabledFlag();
    }
  }
  return Boolean(readBioMeta()?.credentialId);
}

export async function checkBiometricSupport(): Promise<{
  supported: boolean;
  reason?: string;
  isIframe?: boolean;
  native?: boolean;
}> {
  if (isNativeBiometricAvailable()) {
    try {
      const res = await LevelUpBiometric.checkSupport();
      return {
        supported: Boolean(res?.supported),
        reason: res?.reason,
        isIframe: false,
        native: true,
      };
    } catch {
      return {
        supported: false,
        reason: 'Could not check fingerprint sensor status on this device.',
        isIframe: false,
        native: true,
      };
    }
  }

  const inIframe = isEmbeddedFrame();

  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return {
      supported: false,
      reason: 'This browser or device does not support WebAuthn biometric sensors.',
      isIframe: inIframe,
    };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: 'Biometric unlock requires a secure HTTPS connection.',
      isIframe: inIframe,
    };
  }
  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        reason: 'No device fingerprint or screen-lock sensor was detected on this device.',
        isIframe: inIframe,
      };
    }
    return { supported: true, isIframe: inIframe };
  } catch {
    return {
      supported: false,
      reason: 'Could not query biometric availability on this browser.',
      isIframe: inIframe,
    };
  }
}

export async function enableBiometricUnlock(currentPin: string): Promise<{
  ok: boolean;
  canceled?: boolean;
  error?: string;
}> {
  if (isNativeBiometricAvailable()) {
    try {
      const res = await LevelUpBiometric.enable({
        pin: currentPin,
        title: 'Link Fingerprint Unlock',
        subtitle: 'Touch sensor to enable instant Secret Chamber entry',
      });
      if (res?.ok) {
        setNativeEnabledFlag(true);
        return { ok: true };
      }
      return {
        ok: false,
        canceled: Boolean(res?.canceled),
        error: res?.error || 'Could not link fingerprint unlock.',
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to register fingerprint unlock.',
      };
    }
  }

  const support = await checkBiometricSupport();
  if (!support.supported) {
    return { ok: false, error: support.reason };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        rp: {
          name: 'LEVEL UP Secret Chamber',
        },
        user: {
          id: toArrayBuffer(userId),
          name: 'secret-chamber-local',
          displayName: 'LEVEL UP Vault Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256 (Android/iOS standard)
          { type: 'public-key', alg: -257 }, // RS256
          { type: 'public-key', alg: -8 }, // EdDSA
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
      return { ok: false, canceled: true, error: 'Fingerprint setup was canceled.' };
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
      if (isEmbeddedFrame()) {
        return {
          ok: false,
          error:
            'Fingerprint sensor access is restricted inside this preview frame. Open LEVEL UP directly in Chrome or as an installed app on your phone to register your fingerprint.',
        };
      }
      return {
        ok: false,
        canceled: true,
        error: 'Fingerprint prompt was canceled or timed out.',
      };
    }
    if (name === 'AbortError') {
      return { ok: false, canceled: true, error: 'Fingerprint prompt was dismissed.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to register fingerprint unlock.',
    };
  }
}

export async function rewrapBiometricPin(newPin: string): Promise<{
  ok: boolean;
  needsReenroll?: boolean;
}> {
  if (isNativeBiometricAvailable()) {
    if (!getNativeEnabledFlag()) return { ok: false, needsReenroll: false };
    try {
      const res = await LevelUpBiometric.rewrap({ pin: newPin });
      if (res?.ok) return { ok: true };
      if (res?.needsReenroll) {
        return { ok: false, needsReenroll: true };
      }
      await disableBiometricUnlock();
      return { ok: false, needsReenroll: false };
    } catch {
      await disableBiometricUnlock();
      return { ok: false, needsReenroll: false };
    }
  }

  const meta = readBioMeta();
  if (!meta) return { ok: false, needsReenroll: false };
  try {
    const wrapKey = await loadWrapKey();
    if (!wrapKey) {
      await disableBiometricUnlock();
      return { ok: false, needsReenroll: false };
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
    return { ok: true };
  } catch {
    await disableBiometricUnlock();
    return { ok: false, needsReenroll: false };
  }
}

export async function unlockWithBiometric(opts?: {
  title?: string;
  subtitle?: string;
}): Promise<{
  ok: boolean;
  pin?: string;
  canceled?: boolean;
  invalidated?: boolean;
  error?: string;
}> {
  if (isNativeBiometricAvailable()) {
    try {
      const res = await LevelUpBiometric.unlock({
        title: opts?.title || 'Unlock Secret Chamber',
        subtitle: opts?.subtitle || 'Touch fingerprint sensor to enter',
      });
      if (res?.invalidated) {
        setNativeEnabledFlag(false);
      }
      if (res?.ok && res?.pin) {
        setNativeEnabledFlag(true);
        return { ok: true, pin: res.pin };
      }
      return {
        ok: false,
        canceled: Boolean(res?.canceled),
        invalidated: Boolean(res?.invalidated),
        error: res?.error || 'Fingerprint verification was canceled.',
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Fingerprint verification failed.',
      };
    }
  }

  const meta = readBioMeta();
  if (!meta) {
    return { ok: false, error: 'Fingerprint unlock is not set up on this device.' };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const credentialBuffer = toArrayBuffer(b64UrlToBytes(meta.credentialId));

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        allowCredentials: [
          {
            id: credentialBuffer,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (!assertion) {
      return { ok: false, canceled: true, error: 'Fingerprint verification was canceled.' };
    }

    const wrapKey = await loadWrapKey();
    if (!wrapKey) {
      return {
        ok: false,
        error: 'Device unlock key missing. Unlock once with your PIN and re-enable fingerprint.',
      };
    }

    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(b64ToBytes(meta.iv)) },
      wrapKey,
      toArrayBuffer(b64ToBytes(meta.ciphertext))
    );
    return { ok: true, pin: new TextDecoder().decode(plainBuf) };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'SecurityError' || name === 'NotAllowedError') {
      if (isEmbeddedFrame()) {
        return {
          ok: false,
          error:
            'Fingerprint sensor access is restricted inside this preview frame. Enter your PIN below or open LEVEL UP directly in Chrome.',
        };
      }
      return {
        ok: false,
        canceled: true,
        error: 'Fingerprint scan was canceled. Touch the sensor to try again or enter your PIN.',
      };
    }
    if (name === 'AbortError') {
      return {
        ok: false,
        canceled: true,
        error: 'Fingerprint prompt was dismissed. Tap button to try again.',
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Fingerprint verification failed.',
    };
  }
}

export async function disableBiometricUnlock(): Promise<void> {
  setNativeEnabledFlag(false);
  if (isNativeBiometricAvailable()) {
    try {
      await LevelUpBiometric.disable();
    } catch {
      // ignore
    }
    return;
  }
  localStorage.removeItem(BIO_META_KEY);
  await deleteWrapKey();
}
