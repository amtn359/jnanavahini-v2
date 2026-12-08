import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/lib/auth/password';
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  requiresMfa,
  verifyTotpCode,
} from '../../src/lib/auth/totp';
import { hasPermission } from '../../src/lib/auth/rbac';
import {
  ABSOLUTE_TIMEOUT_MS,
  IDLE_TIMEOUT_MS,
  buildSessionCookie,
  isSessionExpired,
} from '../../src/lib/auth/sessions';
import { validateUploadBytes } from '../../src/lib/upload';
import { redact } from '../../src/lib/log';
import { app } from '../../src/index';

describe('Phase 1.1: Password hashing (PBKDF2-SHA256 + pepper)', () => {
  const pepper = 'test-pepper-secret-value';

  it('rejects passwords shorter than 12 characters', async () => {
    await expect(hashPassword('short123', pepper)).rejects.toThrow(/12/);
  });

  it('hashes and verifies with constant-time check and rejects wrong password or pepper', async () => {
    const hash = await hashPassword('Jnanavahini#2026!', pepper);
    expect(hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(await verifyPassword('Jnanavahini#2026!', hash, pepper)).toBe(true);
    expect(await verifyPassword('WrongPassword#2026', hash, pepper)).toBe(false);
    expect(await verifyPassword('Jnanavahini#2026!', hash, 'other-pepper')).toBe(false);
  });
});

describe('Phase 1.2: TOTP RFC 6238, AES-GCM encryption, recovery codes & MFA policy', () => {
  it('matches official RFC 6238 SHA-1 test vector (t=59s -> 287082)', async () => {
    // RFC 6238 Appendix B ASCII secret "12345678901234567890"
    const secretBytes = new TextEncoder().encode('12345678901234567890');
    const code = await generateTotpCode(secretBytes, 59_000, 30, 8);
    expect(code).toBe('94287082');
  });

  it('encrypts/decrypts TOTP secret and verifies current code', async () => {
    const secret = generateTotpSecret();
    const enc = await encryptTotpSecret(secret, 'totp-enc-key-test');
    const dec = await decryptTotpSecret(enc, 'totp-enc-key-test');
    expect(dec).toBe(secret);

    const now = 1_700_000_000_000;
    const { base32Decode } = await import('../../src/lib/auth/totp');
    const code = await generateTotpCode(base32Decode(secret), now);
    expect(await verifyTotpCode(secret, code, now)).toBe(true);
    expect(await verifyTotpCode(secret, '000000', now)).toBe(false);
  });

  it('generates 10 hashed one-time recovery codes', async () => {
    const { plain, hashed } = await generateRecoveryCodes('pepper-123');
    expect(plain).toHaveLength(10);
    expect(hashed).toHaveLength(10);
    expect(await hashRecoveryCode(plain[0]!, 'pepper-123')).toBe(hashed[0]);
  });

  it('enforces MFA for owner/admin and keeps it optional for editor/admissions', () => {
    expect(requiresMfa('owner')).toBe(true);
    expect(requiresMfa('admin')).toBe(true);
    expect(requiresMfa('editor')).toBe(false);
    expect(requiresMfa('admissions')).toBe(false);
  });
});

describe('Phase 1.3: 4-Role RBAC matrix & Session expiry', () => {
  it('enforces 4-role permissions and simple_workflow toggle', () => {
    expect(hasPermission('owner', 'users:manage')).toBe(true);
    expect(hasPermission('admin', 'users:manage')).toBe(false);
    expect(hasPermission('admin', 'content:approve')).toBe(true);
    expect(hasPermission('editor', 'content:publish', true)).toBe(true);
    expect(hasPermission('editor', 'content:publish', false)).toBe(false);
    expect(hasPermission('admissions', 'crm:export')).toBe(true);
    expect(hasPermission('admissions', 'content:publish', true)).toBe(false);
  });

  it('enforces 60-min idle and 12-hour absolute session timeouts', () => {
    const base = 1_700_000_000_000;
    expect(
      isSessionExpired({ lastSeenAt: base, expiresAt: base + ABSOLUTE_TIMEOUT_MS }, base + IDLE_TIMEOUT_MS - 1),
    ).toBe(false);
    expect(
      isSessionExpired({ lastSeenAt: base, expiresAt: base + ABSOLUTE_TIMEOUT_MS }, base + IDLE_TIMEOUT_MS),
    ).toBe(true);
    expect(buildSessionCookie('abc', true)).toContain('__Host-sid=abc');
    expect(buildSessionCookie('abc', true)).toContain('HttpOnly');
    expect(buildSessionCookie('abc', true)).toContain('Secure');
  });
});

describe('Phase 1.4: Security headers, CSRF, upload magic-bytes & PII redaction', () => {
  it('sets strict nonce CSP and microphone=(self) Permissions-Policy', async () => {
    const res = await app.request('/api/health', {}, { ENVIRONMENT: 'staging' } as never);
    expect(res.status).toBe(200);
    const csp = res.headers.get('Content-Security-Policy') ?? '';
    expect(csp).toContain("script-src 'self' 'nonce-");
    expect(csp).not.toContain('unsafe-eval');
    expect(res.headers.get('Permissions-Policy')).toContain('microphone=(self)');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
  });

  it('blocks cross-origin POST to /admin/* with 403', async () => {
    const res = await app.request(
      'https://staging.jnanavahinikoppa.in/admin/notices',
      {
        method: 'POST',
        headers: { Origin: 'https://evil.example.com' },
      },
      { ENVIRONMENT: 'staging' } as never,
    );
    expect(res.status).toBe(403);
  });

  it('validates real magic bytes and rejects SVG and spoofed HTML-as-JPG', () => {
    const validJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    const validPdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n');
    const spoofedHtml = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

    expect(validateUploadBytes(validJpg, 'campus.jpg')).toEqual({ ok: true, mime: 'image/jpeg' });
    expect(validateUploadBytes(validPdf, 'prospectus.pdf')).toEqual({ ok: true, mime: 'application/pdf' });
    expect(validateUploadBytes(spoofedHtml, 'campus.jpg').ok).toBe(false);
    expect(validateUploadBytes(svg, 'logo.svg').ok).toBe(false);
  });

  it('redacts emails and phone numbers from logs', () => {
    const out = redact('Parent called 8762564754 and emailed parent@example.com');
    expect(out).not.toContain('8762564754');
    expect(out).not.toContain('parent@example.com');
    expect(out).toContain('[REDACTED_PHONE]');
    expect(out).toContain('[REDACTED_EMAIL]');
  });
});
