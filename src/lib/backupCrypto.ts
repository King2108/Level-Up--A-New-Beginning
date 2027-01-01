// Zero-cost, client-side AES-256-GCM encrypted backup & restore using Web Crypto API.
// Passphrases are never stored, logged, or transmitted outside the device.

import type { LevelUpState } from '../types/levelup';

export const ENCRYPTED_BACKUP_FORMAT = 'levelup-encrypted-backup';
export const ENCRYPTED_BACKUP_VERSION = 1;
const PBKDF2_ITERATIONS = 120_000;

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  version: number;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveBackupKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Validates that a parsed JSON object genuinely resembles a LEVEL UP state backup
 * so accidental empty or unrelated JSON files never wipe user records.
 */
export function isLikelyLevelUpBackup(raw: unknown): raw is Partial<LevelUpState> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  const arrayKeys = ['tasks', 'goals', 'runs', 'gymSessions', 'studyRecords', 'books', 'journals', 'progressLogs'];
  const hasCoreArray = arrayKeys.some((k) => Array.isArray(obj[k]));
  const hasSettings = Boolean(obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings));
  const hasSchema = typeof obj.schemaVersion === 'number' || typeof obj.version === 'number';
  return hasCoreArray && (hasSettings || hasSchema);
}

export function isEncryptedLevelUpBackup(raw: unknown): raw is EncryptedBackupEnvelope {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Partial<EncryptedBackupEnvelope>;
  return (
    obj.format === ENCRYPTED_BACKUP_FORMAT &&
    obj.cipher === 'AES-256-GCM' &&
    typeof obj.salt === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string' &&
    typeof obj.iterations === 'number' &&
    obj.iterations >= 50_000
  );
}

export async function encryptLevelUpBackup(
  state: LevelUpState,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 6) {
    throw new Error('Use a backup passphrase with at least 6 characters.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(cleanPass, salt, PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(state));
  const encrypted = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext
  );
  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    version: ENCRYPTED_BACKUP_VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    createdAt: new Date().toISOString(),
  };
}

export async function decryptLevelUpBackup(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<Partial<LevelUpState>> {
  if (!isEncryptedLevelUpBackup(envelope)) {
    throw new Error('File is not a valid LEVEL UP encrypted backup.');
  }
  const cleanPass = passphrase.trim();
  if (!cleanPass) {
    throw new Error('Enter the passphrase used to encrypt this backup.');
  }
  let salt: Uint8Array;
  let iv: Uint8Array;
  let ciphertext: Uint8Array;
  try {
    salt = base64ToBytes(envelope.salt);
    iv = base64ToBytes(envelope.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup file.');
  }
  if (salt.byteLength !== 16 || iv.byteLength !== 12 || ciphertext.byteLength === 0) {
    throw new Error('Incorrect passphrase or corrupted encrypted backup file.');
  }
  const key = await deriveBackupKey(cleanPass, salt, envelope.iterations);
  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup file.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(plainBuf));
  } catch {
    throw new Error('Decrypted file does not contain valid LEVEL UP backup data.');
  }
  if (!isLikelyLevelUpBackup(parsed)) {
    throw new Error('Decrypted file does not contain valid LEVEL UP backup data.');
  }
  return parsed;
}
