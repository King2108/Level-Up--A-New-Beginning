// Client-side AES-GCM encryption via Web Crypto API for the isolated Secret Chamber vaults.
// No plaintext sensitive health records are ever persisted to localStorage or Firestore.

const VAULT_PIN_META_KEY = 'lu_sc_pin_meta_v1';
const MALE_VAULT_KEY = 'lu_sc_vault_male_v1';
const FEMALE_VAULT_KEY = 'lu_sc_vault_female_v1';
const URGE_VAULT_KEY = 'lu_sc_vault_urge_v1';

export type VaultProfileId = 'male' | 'female' | 'urge';

function vaultKeyFor(profile: VaultProfileId): string {
  if (profile === 'male') return MALE_VAULT_KEY;
  if (profile === 'female') return FEMALE_VAULT_KEY;
  return URGE_VAULT_KEY;
}

interface PinMeta {
  salt: string;
  hash: string;
  createdAt: string;
  failedAttempts?: number;
  lockedUntil?: number;
  autoLockMs?: number;
}

export interface EncryptedEnvelope {
  ciphertext: string;
  iv: string;
  salt: string;
  version: number;
  updatedAt: string;
}

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function b64ToBuf(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Constant-time comparison to reduce timing side-channel risk on PIN checks
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function readPinMeta(): PinMeta | null {
  try {
    const raw = localStorage.getItem(VAULT_PIN_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PinMeta;
  } catch {
    return null;
  }
}

function writePinMeta(meta: PinMeta): void {
  localStorage.setItem(VAULT_PIN_META_KEY, JSON.stringify(meta));
}

// In-memory-only derived CryptoKey cache (never persisted; wiped on lock/background/delete/rotate)
const derivedKeyCache = new Map<string, CryptoKey>();
const MAX_CACHED_KEYS = 12;

export function clearVaultKeyCache(): void {
  derivedKeyCache.clear();
}

function cacheKeyId(pin: string, saltB64: string): string {
  return `${saltB64}:${pin}`;
}

async function deriveAesKey(pin: string, saltBytes: Uint8Array, saltB64?: string): Promise<CryptoKey> {
  const keyTag = saltB64 ? cacheKeyId(pin, saltB64) : '';
  if (keyTag) {
    const cached = derivedKeyCache.get(keyTag);
    if (cached) return cached;
  }
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const derived = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  if (keyTag) {
    if (derivedKeyCache.size >= MAX_CACHED_KEYS) {
      const oldest = derivedKeyCache.keys().next().value;
      if (oldest) derivedKeyCache.delete(oldest);
    }
    derivedKeyCache.set(keyTag, derived);
  }
  return derived;
}

async function hashPin(pin: string, saltB64: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: b64ToBuf(saltB64) as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bufToB64(bits);
}

export function hasPinConfigured(): boolean {
  return !!readPinMeta();
}

export function getPinLockoutRemainingMs(): number {
  const meta = readPinMeta();
  if (!meta?.lockedUntil) return 0;
  return Math.max(0, meta.lockedUntil - Date.now());
}

export function getAutoLockMs(): number {
  const meta = readPinMeta();
  const val = meta?.autoLockMs;
  if (val === 30000 || val === 60000 || val === 120000 || val === 300000) return val;
  return 120000;
}

export function setAutoLockMs(ms: number): void {
  const meta = readPinMeta();
  if (!meta) return;
  writePinMeta({ ...meta, autoLockMs: ms });
}

export async function setupVaultPin(pin: string): Promise<void> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = bufToB64(saltBytes);
  const hash = await hashPin(pin, salt);
  const meta: PinMeta = {
    salt,
    hash,
    createdAt: new Date().toISOString(),
    failedAttempts: 0,
    lockedUntil: 0,
    autoLockMs: 120000,
  };
  writePinMeta(meta);
}

export async function verifyVaultPin(
  pin: string
): Promise<{ ok: boolean; lockoutMs?: number; attemptsRemaining?: number }> {
  const meta = readPinMeta();
  if (!meta) return { ok: false };
  const remaining = getPinLockoutRemainingMs();
  if (remaining > 0) return { ok: false, lockoutMs: remaining };

  try {
    const computed = await hashPin(pin, meta.salt);
    if (safeEqual(computed, meta.hash)) {
      writePinMeta({ ...meta, failedAttempts: 0, lockedUntil: 0 });
      return { ok: true };
    }
    const nextAttempts = (meta.failedAttempts || 0) + 1;
    if (nextAttempts >= 5) {
      const cooldownSec = Math.min(300, 30 * Math.pow(2, Math.max(0, nextAttempts - 5)));
      const lockedUntil = Date.now() + cooldownSec * 1000;
      writePinMeta({ ...meta, failedAttempts: nextAttempts, lockedUntil });
      return { ok: false, lockoutMs: cooldownSec * 1000 };
    }
    writePinMeta({ ...meta, failedAttempts: nextAttempts });
    return { ok: false, attemptsRemaining: Math.max(0, 5 - nextAttempts) };
  } catch {
    return { ok: false };
  }
}

export async function encryptVaultPayload(
  profile: VaultProfileId,
  data: unknown,
  pin: string,
  prevVersion = 0
): Promise<EncryptedEnvelope> {
  // Reuse the profile's existing salt (cached key) with a fresh random 96-bit IV for instant saves
  // while maintaining full AES-256-GCM uniqueness and 120k-iteration PBKDF2 key strength.
  const existing = loadEncryptedEnvelope(profile);
  const saltB64 = existing?.salt || bufToB64(crypto.getRandomValues(new Uint8Array(16)));
  const saltBytes = existing?.salt ? b64ToBuf(existing.salt) : b64ToBuf(saltB64);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(pin, saltBytes, saltB64);
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const envelope: EncryptedEnvelope = {
    ciphertext: bufToB64(cipher),
    iv: bufToB64(iv),
    salt: saltB64,
    version: prevVersion + 1,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(vaultKeyFor(profile), JSON.stringify(envelope));
  return envelope;
}

export function saveExternalEnvelope(profile: VaultProfileId, envelope: EncryptedEnvelope): void {
  localStorage.setItem(vaultKeyFor(profile), JSON.stringify(envelope));
}

export function loadEncryptedEnvelope(profile: VaultProfileId): EncryptedEnvelope | null {
  try {
    const raw = localStorage.getItem(vaultKeyFor(profile));
    if (!raw) return null;
    return JSON.parse(raw) as EncryptedEnvelope;
  } catch {
    return null;
  }
}

export async function decryptVaultPayload<T>(
  profile: VaultProfileId,
  pin: string
): Promise<{ data: T | null; version: number }> {
  const envelope = loadEncryptedEnvelope(profile);
  if (!envelope) return { data: null, version: 0 };
  const key = await deriveAesKey(pin, b64ToBuf(envelope.salt), envelope.salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBuf(envelope.iv) as BufferSource },
    key,
    b64ToBuf(envelope.ciphertext) as BufferSource
  );
  const text = new TextDecoder().decode(plainBuf);
  return { data: JSON.parse(text) as T, version: envelope.version };
}

export async function decryptExternalEnvelope<T>(
  envelope: EncryptedEnvelope,
  pin: string
): Promise<T> {
  const key = await deriveAesKey(pin, b64ToBuf(envelope.salt));
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBuf(envelope.iv) as BufferSource },
    key,
    b64ToBuf(envelope.ciphertext) as BufferSource
  );
  return JSON.parse(new TextDecoder().decode(plainBuf)) as T;
}

// Re-encrypts all isolated vaults atomically when changing the private PIN
export async function rotateVaultPin(currentPin: string, newPin: string): Promise<void> {
  const maleRes = await decryptVaultPayload('male', currentPin);
  const femaleRes = await decryptVaultPayload('female', currentPin);
  const urgeRes = await decryptVaultPayload('urge', currentPin);
  const prevMeta = readPinMeta();

  // Stage all re-encrypted envelopes in memory before mutating localStorage
  const staged: Array<{ key: string; value: string }> = [];
  const stageEnvelope = async (profile: VaultProfileId, data: unknown, prevVersion: number) => {
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(newPin, saltBytes);
    const encoded = new TextEncoder().encode(JSON.stringify(data));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    const envelope: EncryptedEnvelope = {
      ciphertext: bufToB64(cipher),
      iv: bufToB64(iv),
      salt: bufToB64(saltBytes),
      version: prevVersion + 1,
      updatedAt: new Date().toISOString(),
    };
    staged.push({ key: vaultKeyFor(profile), value: JSON.stringify(envelope) });
  };

  if (maleRes.data) await stageEnvelope('male', maleRes.data, maleRes.version);
  if (femaleRes.data) await stageEnvelope('female', femaleRes.data, femaleRes.version);
  if (urgeRes.data) await stageEnvelope('urge', urgeRes.data, urgeRes.version);

  const nextSaltBytes = crypto.getRandomValues(new Uint8Array(16));
  const nextSalt = bufToB64(nextSaltBytes);
  const nextHash = await hashPin(newPin, nextSalt);
  const nextMeta: PinMeta = {
    salt: nextSalt,
    hash: nextHash,
    createdAt: new Date().toISOString(),
    failedAttempts: 0,
    lockedUntil: 0,
    autoLockMs: prevMeta?.autoLockMs ?? 120000,
  };

  // Snapshot existing values for rollback if storage write fails
  const previous = new Map<string, string | null>();
  for (const item of staged) {
    previous.set(item.key, localStorage.getItem(item.key));
  }
  previous.set(VAULT_PIN_META_KEY, localStorage.getItem(VAULT_PIN_META_KEY));

  try {
    for (const item of staged) {
      localStorage.setItem(item.key, item.value);
    }
    writePinMeta(nextMeta);
    clearVaultKeyCache();
  } catch (err) {
    for (const [k, prevVal] of previous.entries()) {
      try {
        if (prevVal === null) localStorage.removeItem(k);
        else localStorage.setItem(k, prevVal);
      } catch {
        // Best-effort rollback
      }
    }
    throw err;
  }
}

export function permanentlyDeleteVault(profile?: VaultProfileId) {
  if (!profile || profile === 'male') localStorage.removeItem(MALE_VAULT_KEY);
  if (!profile || profile === 'female') localStorage.removeItem(FEMALE_VAULT_KEY);
  if (!profile || profile === 'urge') localStorage.removeItem(URGE_VAULT_KEY);
  if (!profile) {
    localStorage.removeItem(VAULT_PIN_META_KEY);
    clearVaultKeyCache();
  }
}
