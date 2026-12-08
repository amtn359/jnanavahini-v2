import { SITE_CONFIG, type StaffRole } from '../../config/site';
import { timingSafeEqual } from './password';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function requiresMfa(role: StaffRole): boolean {
  return (SITE_CONFIG.mfaMandatoryRoles as readonly string[]).includes(role);
}

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid Base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.getRandomValues(new Uint8Array(20)));
}

export async function generateTotpCode(
  secretBytes: Uint8Array,
  timestampMs = Date.now(),
  periodSec = 30,
  digits = 6,
): Promise<string> {
  const counter = Math.floor(timestampMs / 1000 / periodSec);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const key = await crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', key, counterBuf));
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binary =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, '0');
}

export async function verifyTotpCode(
  secretBase32: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1,
): Promise<boolean> {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const secretBytes = base32Decode(secretBase32);
  const enc = new TextEncoder();
  const target = enc.encode(normalized);

  for (let step = -windowSteps; step <= windowSteps; step++) {
    const candidate = await generateTotpCode(secretBytes, timestampMs + step * 30_000);
    if (timingSafeEqual(enc.encode(candidate), target)) return true;
  }
  return false;
}

async function importAesKey(encKeyRaw: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(encKeyRaw));
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptTotpSecret(secretBase32: string, encKeyRaw: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await importAesKey(encKeyRaw);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(secretBase32)),
  );
  const toB64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
  return `${toB64(iv)}.${toB64(ct)}`;
}

export async function decryptTotpSecret(ciphertext: string, encKeyRaw: string): Promise<string> {
  const [ivB64, ctB64] = ciphertext.split('.');
  if (!ivB64 || !ctB64) throw new Error('Malformed encrypted TOTP secret');
  const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const key = await importAesKey(encKeyRaw);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) }, key, fromB64(ctB64));
  return new TextDecoder().decode(pt);
}

export async function generateRecoveryCodes(pepper: string, count = 10): Promise<{
  plain: string[];
  hashed: string[];
}> {
  const plain: string[] = [];
  const hashed: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    const code = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const formatted = `${code.slice(0, 5)}-${code.slice(5)}`;
    plain.push(formatted);
    hashed.push(await hashRecoveryCode(formatted, pepper));
  }
  return { plain, hashed };
}

export async function hashRecoveryCode(code: string, pepper: string): Promise<string> {
  const clean = code.toUpperCase().replace(/[^A-F0-9]/g, '');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${pepper}:${clean}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
