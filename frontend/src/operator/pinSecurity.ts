/**
 * Supervisor PIN Security Helper (PBKDF2-SHA256)
 * Used by Operator Station kiosk exit & settings guard (WS6).
 */

const PIN_STORAGE_KEY = 'anlabel_supervisor_pin_v1';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

export interface StoredPinRecord {
  saltHex: string;
  hashHex: string;
  iterations: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function derivePinHash(pin: string, salt: Uint8Array, iterations = 100_000): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable for PIN derivation.');
  }
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

export async function createPinRecord(pin: string): Promise<StoredPinRecord> {
  if (!/^\d{4,12}$/.test(pin)) {
    throw new Error('Supervisor PIN must be 4 to 12 digits.');
  }
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const iterations = 100_000;
  const hashHex = await derivePinHash(pin, salt, iterations);
  return { saltHex: bytesToHex(salt), hashHex, iterations };
}

export async function verifyPinRecord(pin: string, record: StoredPinRecord): Promise<boolean> {
  const salt = hexToBytes(record.saltHex);
  const candidate = await derivePinHash(pin, salt, record.iterations);
  if (candidate.length !== record.hashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ record.hashHex.charCodeAt(i);
  }
  return diff === 0;
}

export function loadStoredPinRecord(): StoredPinRecord | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(PIN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredPinRecord) : null;
  } catch {
    return null;
  }
}

export function saveStoredPinRecord(record: StoredPinRecord | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!record) {
    window.localStorage.removeItem(PIN_STORAGE_KEY);
  } else {
    window.localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(record));
  }
}

export const PIN_POLICY = {
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_MS,
};
