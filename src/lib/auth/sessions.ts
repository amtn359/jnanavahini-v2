import type { StaffRole } from '../../config/site';

export const IDLE_TIMEOUT_MS = 60 * 60 * 1000; // 60 minutes
export const ABSOLUTE_TIMEOUT_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  uiLang: 'en' | 'kn';
  totpEnabled: boolean;
  isActive: boolean;
}

export interface ActiveSession {
  tokenHash: string;
  userId: string;
  csrfToken: string;
  mfaVerified: boolean;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  user: SessionUser;
}

export function randomHex(bytes = 32): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isSessionExpired(session: { lastSeenAt: number; expiresAt: number }, now = Date.now()): boolean {
  if (now >= session.expiresAt) return true;
  if (now - session.lastSeenAt >= IDLE_TIMEOUT_MS) return true;
  return false;
}

export function buildSessionCookie(token: string, isHttps: boolean, clear = false): string {
  const name = isHttps ? '__Host-sid' : 'sid';
  const parts = [
    `${name}=${clear ? '' : token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    clear ? 'Max-Age=0' : `Max-Age=${ABSOLUTE_TIMEOUT_MS / 1000}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export async function createSession(
  db: D1Database,
  userId: string,
  opts: { mfaVerified: boolean; ipHash?: string; userAgent?: string; now?: number },
): Promise<{ rawToken: string; tokenHash: string; csrfToken: string }> {
  const rawToken = randomHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const csrfToken = randomHex(24);
  const now = opts.now ?? Date.now();
  const expiresAt = now + ABSOLUTE_TIMEOUT_MS;

  await db
    .prepare(
      `INSERT INTO sessions (token_hash, user_id, csrf_token, mfa_verified, ip_hash, user_agent, created_at, last_seen_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      tokenHash,
      userId,
      csrfToken,
      opts.mfaVerified ? 1 : 0,
      opts.ipHash ?? null,
      opts.userAgent ?? null,
      now,
      now,
      expiresAt,
    )
    .run();

  return { rawToken, tokenHash, csrfToken };
}

export async function loadActiveSession(
  db: D1Database,
  rawToken: string,
  now = Date.now(),
): Promise<ActiveSession | null> {
  const tokenHash = await sha256Hex(rawToken);
  const row = await db
    .prepare(
      `SELECT s.token_hash, s.user_id, s.csrf_token, s.mfa_verified, s.created_at, s.last_seen_at, s.expires_at,
              u.email, u.full_name, u.role, u.ui_lang, u.totp_enabled, u.is_active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .bind(tokenHash)
    .first<Record<string, unknown>>();

  if (!row) return null;

  const isActive = Number(row.is_active) === 1;
  const lastSeenAt = Number(row.last_seen_at);
  const expiresAt = Number(row.expires_at);

  if (!isActive || isSessionExpired({ lastSeenAt, expiresAt }, now)) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }

  await db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').bind(now, tokenHash).run();

  return {
    tokenHash,
    userId: String(row.user_id),
    csrfToken: String(row.csrf_token),
    mfaVerified: Number(row.mfa_verified) === 1,
    createdAt: Number(row.created_at),
    lastSeenAt: now,
    expiresAt,
    user: {
      id: String(row.user_id),
      email: String(row.email),
      fullName: String(row.full_name),
      role: row.role as StaffRole,
      uiLang: (row.ui_lang === 'kn' ? 'kn' : 'en'),
      totpEnabled: Number(row.totp_enabled) === 1,
      isActive,
    },
  };
}

export async function revokeSession(db: D1Database, tokenHash: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
}

export async function revokeAllUserSessions(db: D1Database, userId: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
}

export async function revokeOtherUserSessions(
  db: D1Database,
  userId: string,
  keepTokenHash: string,
): Promise<void> {
  await db
    .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
    .bind(userId, keepTokenHash)
    .run();
}
