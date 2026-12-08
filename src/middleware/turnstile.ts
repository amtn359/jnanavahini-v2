export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000; // 15 minutes

export async function verifyTurnstileToken(
  token: string | undefined | null,
  secret: string,
  remoteIp?: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (!token || !secret) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set('remoteip', remoteIp);

  const res = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export async function checkLoginLock(db: D1Database, key: string, now = Date.now()): Promise<{
  locked: boolean;
  retryAfterSec: number;
}> {
  const row = await db
    .prepare('SELECT failures, locked_until FROM login_attempts WHERE key = ?')
    .bind(key)
    .first<{ failures: number; locked_until: number }>();

  if (!row || row.locked_until <= now) {
    return { locked: false, retryAfterSec: 0 };
  }
  return { locked: true, retryAfterSec: Math.ceil((row.locked_until - now) / 1000) };
}

export async function recordLoginFailure(db: D1Database, key: string, now = Date.now()): Promise<number> {
  const row = await db
    .prepare('SELECT failures FROM login_attempts WHERE key = ?')
    .bind(key)
    .first<{ failures: number }>();

  const nextFailures = (row?.failures ?? 0) + 1;
  const lockedUntil = nextFailures >= LOGIN_MAX_FAILURES ? now + LOGIN_LOCK_MS : 0;

  await db
    .prepare(
      `INSERT INTO login_attempts (key, failures, locked_until, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET failures = excluded.failures, locked_until = excluded.locked_until, updated_at = excluded.updated_at`,
    )
    .bind(key, nextFailures, lockedUntil, now)
    .run();

  return nextFailures;
}

export async function clearLoginFailures(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key).run();
}
