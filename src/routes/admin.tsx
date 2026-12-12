import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { requirePermission } from '../middleware/require-role';
import { canViewAuditActorIdentity, canViewAuditEntry, hasPermission } from '../lib/auth/rbac';
import {
  type AttentionItem,
  type CanonicalEvent,
  type CanonicalNotice,
  computeAttentionQueue,
  getEventTemporalStatus,
  getNoticeEffectiveStatus,
  isEventUpcomingNow,
  isNoticeActiveNow,
  syncEntityToFts5,
} from '../lib/visibility';
import { verifyPassword } from '../lib/auth/password';
import {
  buildSessionCookie,
  createSession,
  revokeOtherUserSessions,
  revokeSession,
  sha256Hex,
} from '../lib/auth/sessions';
import { verifyCsrfToken } from '../middleware/csrf';
import { sanitizeHtml } from '../lib/sanitize';
import { bumpContentVersion, savePostRevision } from '../lib/content';
import { AdminLayout } from '../views/AdminLayout';
import { validateUploadBytes } from '../lib/upload';
import {
  buildLoginOtpEmail,
  generateSixDigitOtp,
  maskEmailAddress,
  sendStaffNotification,
} from '../lib/notify-email';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const OTP_COOKIE_NAME = 'jnv_otp_ch';
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

interface OtpChallengeRecord {
  userId: string;
  email: string;
  fullName: string;
  role: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

function buildOtpChallengeCookie(token: string, isHttps: boolean, clear = false): string {
  const parts = [
    `${OTP_COOKIE_NAME}=${clear ? '' : token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/admin',
    clear ? 'Max-Age=0' : 'Max-Age=600',
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}
const R2_FREE_QUOTA_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

function parseYouTubeId(url: string): string | null {
  const m = String(url || '').match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  return m ? m[1]! : null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// Login / Logout
// ---------------------------------------------------------------------------
function formatIstTimestamp(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    const d = new Date(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso.replace(' ', 'T')}Z`);
    if (Number.isNaN(d.getTime())) return iso.replace('T', ' ').slice(0, 16);
    const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
    return `${ist.toISOString().replace('T', ' ').slice(0, 16)} IST`;
  } catch {
    return (iso || '').replace('T', ' ').slice(0, 16);
  }
}

function formatConsentBadge(status: string): string {
  if (status === 'obtained') return 'Guardian consent obtained ✓';
  if (status === 'pending') return 'Pending — hidden';
  if (status === 'withdrawn') return 'Withdrawn — hidden';
  return 'Not required (crowd/official)';
}

function formatAuditAction(action: string): string {
  const map: Record<string, string> = {
    UPDATE_SETTINGS: 'Updated School Stats',
    ADD_YOUTUBE_VIDEO: 'Added YouTube Video',
    UPLOAD_MEDIA: 'Uploaded Campus Photo',
    DELETE_MEDIA: 'Deleted Media',
    UPDATE_MEDIA_CONSENT: 'Updated Photo Consent',
    CREATE_NOTICE: 'Created Notice',
    EDIT_NOTICE: 'Edited Notice',
    DELETE_NOTICE: 'Deleted Notice',
    contact_form_submitted: 'New Contact Message',
    'privacy.data_exported': 'DPDP Data Exported',
    'privacy.data_erased': 'DPDP Records Erased',
    MESSAGE_UPDATED: 'Updated Contact Message',
  };
  if (map[action]) return map[action];
  return action.replace(/[._]/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

adminRoutes.get('/login', (c) => {
  const session = c.get('session');
  if (session) return c.redirect('/admin', 302);
  const err = c.req.query('error');
  return c.html(
    <AdminLayout title="Jnanavahini Staff Login" session={null}>
      <div class="w-full max-w-md bg-white p-8 rounded-2xl border border-slate-200 shadow-lg">
        <div class="text-center mb-6">
          <div class="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-forest-800 flex items-center justify-center mx-auto mb-3">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Jnanavahini Staff Login</h1>
          <p class="text-xs text-slate-500 mt-1">Authorized Staff Sign In · Seva Vahini Trust (R.)</p>
        </div>

        {err && (
          <div class="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {err}
          </div>
        )}

        <form method="post" action="/admin/login" class="space-y-4">
          <div>
            <label for="email" class="block text-xs font-semibold text-slate-700 mb-1">Staff Email</label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autocomplete="username"
              placeholder="staff@example.com"
              class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
          </div>
          <div>
            <label for="password" class="block text-xs font-semibold text-slate-700 mb-1">Password</label>
            <div class="relative">
              <input
                id="password"
                name="password"
                type="password"
                required
                autocomplete="current-password"
                class="w-full border border-slate-300 rounded-xl pl-3.5 pr-16 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-forest-700"
              />
              <button
                type="button"
                data-toggle-password="password"
                aria-label="Show password"
                class="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Show
              </button>
            </div>
          </div>
          <button
            type="submit"
            class="w-full bg-forest-900 hover:bg-forest-800 text-white py-2.5 rounded-xl font-semibold text-sm transition-colors cursor-pointer"
          >
            Sign In to Staff Panel
          </button>
        </form>

        <div class="mt-5 pt-4 border-t border-slate-100 text-[11px] text-slate-500 text-center leading-relaxed">
          {c.env?.EMAIL_OTP_ENABLED === 'true'
            ? 'Two-step email OTP verification · PBKDF2-SHA256 · 5-attempt lockout'
            : 'PBKDF2-SHA256 verification · 5-attempt 15-min lockout · D1 audit trail'}
        </div>
      </div>
    </AdminLayout>,
  );
});

adminRoutes.post('/login', async (c) => {
  const form = await c.req.parseBody();
  const email = String(form.email ?? '').trim().toLowerCase();
  const password = String(form.password ?? '');
  const db = c.env?.DB;
  if (!db) return c.redirect('/admin/login?error=Database+unavailable', 302);

  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  const lockKey = await sha256Hex(`${email}|${ip}`);
  const now = Date.now();

  const attempt = await db
    .prepare('SELECT failures, locked_until FROM login_attempts WHERE key = ?')
    .bind(lockKey)
    .first<{ failures: number; locked_until: number }>();

  if (attempt && attempt.locked_until > now) {
    return c.redirect('/admin/login?error=Too+many+attempts.+Try+again+in+15+minutes.', 302);
  }

  const user = await db
    .prepare('SELECT id, email, full_name, role, password_hash, is_active FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; email: string; full_name: string; role: string; password_hash: string; is_active: number }>();

  const pepper = c.env?.SESSION_PEPPER ?? '';
  const valid = user && user.is_active === 1 && (await verifyPassword(password, user.password_hash, pepper));

  if (!valid) {
    const failures = (attempt?.failures ?? 0) + 1;
    const lockedUntil = failures >= LOCKOUT_THRESHOLD ? now + LOCKOUT_MS : 0;
    await db
      .prepare('INSERT OR REPLACE INTO login_attempts (key, failures, locked_until, updated_at) VALUES (?, ?, ?, ?)')
      .bind(lockKey, failures, lockedUntil, now)
      .run();
    return c.redirect('/admin/login?error=Invalid+email+or+password', 302);
  }

  await db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(lockKey).run();
  const isHttps = new URL(c.req.url).protocol === 'https:';

  if (c.env?.EMAIL_OTP_ENABLED === 'true' && c.env?.NOTIFY_EMAIL) {
    const code = generateSixDigitOtp();
    const challengeToken = crypto.randomUUID().replace(/-/g, '');
    const codeHash = await sha256Hex(`${code}|${pepper}`);
    const challengeKey = `login_otp:${challengeToken}`;
    const record: OtpChallengeRecord = {
      userId: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      codeHash,
      expiresAt: now + OTP_EXPIRY_MS,
      attempts: 0,
    };

    await db
      .prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
      .bind(challengeKey, JSON.stringify(record), new Date(now).toISOString())
      .run();

    const siteUrl = c.env?.SITE_URL ?? new URL(c.req.url).origin;
    const mailResult = await sendStaffNotification(
      c.env,
      buildLoginOtpEmail({
        to: user.email,
        fullName: user.full_name,
        code,
        siteUrl,
        expiresMinutes: 10,
      }),
      { kind: 'login_otp', refCode: 'LOGIN-OTP', targetId: user.id },
    );

    if (mailResult.status !== 'sent') {
      await db.prepare('DELETE FROM settings WHERE key = ?').bind(challengeKey).run();
      return c.redirect(
        '/admin/login?error=Could+not+send+verification+code.+Ensure+your+email+is+verified+in+Cloudflare.',
        302,
      );
    }

    c.header('Set-Cookie', buildOtpChallengeCookie(challengeToken, isHttps));
    return c.redirect('/admin/login/verify', 302);
  }

  const ipHash = await sha256Hex(ip);
  const { rawToken } = await createSession(db, user.id, {
    mfaVerified: true,
    ipHash,
    userAgent: c.req.header('User-Agent') ?? '',
  });
  await db
    .prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(`aud_${crypto.randomUUID()}`, user.id, 'LOGIN_SUCCESS', 'user', user.id, JSON.stringify({ email: user.email, role: user.role }))
    .run();

  c.header('Set-Cookie', buildSessionCookie(rawToken, isHttps));
  return c.redirect('/admin', 302);
});

adminRoutes.get('/login/verify', async (c) => {
  const session = c.get('session');
  if (session) return c.redirect('/admin', 302);
  const db = c.env?.DB;
  const challengeToken = getCookie(c, OTP_COOKIE_NAME);
  if (!db || !challengeToken) {
    return c.redirect('/admin/login?error=Verification+session+expired.+Please+sign+in+again.', 302);
  }

  const challengeKey = `login_otp:${challengeToken}`;
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(challengeKey).first<{ value: string }>();
  if (!row) {
    const isHttps = new URL(c.req.url).protocol === 'https:';
    c.header('Set-Cookie', buildOtpChallengeCookie('', isHttps, true));
    return c.redirect('/admin/login?error=Verification+code+expired.+Please+sign+in+again.', 302);
  }

  let record: OtpChallengeRecord | null = null;
  try {
    record = JSON.parse(row.value) as OtpChallengeRecord;
  } catch {
    record = null;
  }

  if (!record || record.expiresAt < Date.now()) {
    await db.prepare('DELETE FROM settings WHERE key = ?').bind(challengeKey).run();
    const isHttps = new URL(c.req.url).protocol === 'https:';
    c.header('Set-Cookie', buildOtpChallengeCookie('', isHttps, true));
    return c.redirect('/admin/login?error=Verification+code+expired.+Please+sign+in+again.', 302);
  }

  const err = c.req.query('error');
  const maskedEmail = maskEmailAddress(record.email);
  const remainingAttempts = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);

  return c.html(
    <AdminLayout title="Verify Login Code · Jnanavahini Staff" session={null}>
      <div class="w-full max-w-md bg-white p-8 rounded-2xl border border-slate-200 shadow-lg">
        <div class="text-center mb-6">
          <div class="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-forest-800 flex items-center justify-center mx-auto mb-3">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Enter Verification Code</h1>
          <p class="text-xs text-slate-600 mt-1.5 leading-relaxed">
            We sent a 6-digit sign-in code to <strong class="text-forest-900">{maskedEmail}</strong>.
          </p>
        </div>

        {err && (
          <div class="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {err}
          </div>
        )}

        <form method="post" action="/admin/login/verify" class="space-y-4">
          <div>
            <label for="otp_code" class="block text-xs font-semibold text-slate-700 mb-1">6-Digit Code</label>
            <input
              id="otp_code"
              name="code"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              pattern="[0-9\s]{6,7}"
              maxlength={7}
              required
              autofocus
              placeholder="123456"
              class="w-full border border-slate-300 rounded-xl px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.3em] text-forest-900 focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
          </div>
          <button
            type="submit"
            class="w-full bg-forest-900 hover:bg-forest-800 text-white py-2.5 rounded-xl font-semibold text-sm transition-colors cursor-pointer"
          >
            Verify &amp; Sign In
          </button>
        </form>

        <div class="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <a href="/admin/login" class="font-semibold text-forest-800 hover:text-forest-950 hover:underline">
            ← Back to Login
          </a>
          <span class="text-[11px] text-slate-500">
            Valid 10 min · {remainingAttempts} attempts left
          </span>
        </div>
      </div>
    </AdminLayout>,
  );
});

adminRoutes.post('/login/verify', async (c) => {
  const db = c.env?.DB;
  const isHttps = new URL(c.req.url).protocol === 'https:';
  const challengeToken = getCookie(c, OTP_COOKIE_NAME);
  if (!db || !challengeToken) {
    return c.redirect('/admin/login?error=Verification+session+expired.+Please+sign+in+again.', 302);
  }

  const challengeKey = `login_otp:${challengeToken}`;
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(challengeKey).first<{ value: string }>();
  if (!row) {
    c.header('Set-Cookie', buildOtpChallengeCookie('', isHttps, true));
    return c.redirect('/admin/login?error=Verification+code+expired.+Please+sign+in+again.', 302);
  }

  let record: OtpChallengeRecord | null = null;
  try {
    record = JSON.parse(row.value) as OtpChallengeRecord;
  } catch {
    record = null;
  }

  const now = Date.now();
  if (!record || record.expiresAt < now) {
    await db.prepare('DELETE FROM settings WHERE key = ?').bind(challengeKey).run();
    c.header('Set-Cookie', buildOtpChallengeCookie('', isHttps, true));
    return c.redirect('/admin/login?error=Verification+code+expired.+Please+sign+in+again.', 302);
  }

  const form = await c.req.parseBody();
  const submittedCode = String(form.code ?? '').replace(/\s+/g, '').trim();
  const pepper = c.env?.SESSION_PEPPER ?? '';
  const submittedHash = await sha256Hex(`${submittedCode}|${pepper}`);

  if (!/^\d{6}$/.test(submittedCode) || submittedHash !== record.codeHash) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      await db.prepare('DELETE FROM settings WHERE key = ?').bind(challengeKey).run();
      c.header('Set-Cookie', buildOtpChallengeCookie('', isHttps, true));
      return c.redirect('/admin/login?error=Too+many+incorrect+codes.+Please+sign+in+again.', 302);
    }
    const updated: OtpChallengeRecord = { ...record, attempts: nextAttempts };
    await db
      .prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
      .bind(challengeKey, JSON.stringify(updated), new Date(now).toISOString())
      .run();
    const left = OTP_MAX_ATTEMPTS - nextAttempts;
    return c.redirect(
      `/admin/login/verify?error=Invalid+verification+code.+${left}+${left === 1 ? 'attempt' : 'attempts'}+remaining.`,
      302,
    );
  }

  await db.prepare('DELETE FROM settings WHERE key = ?').bind(challengeKey).run();
  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  const ipHash = await sha256Hex(ip);
  const { rawToken } = await createSession(db, record.userId, {
    mfaVerified: true,
    ipHash,
    userAgent: c.req.header('User-Agent') ?? '',
  });
  await db
    .prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(
      `aud_${crypto.randomUUID()}`,
      record.userId,
      'LOGIN_SUCCESS',
      'user',
      record.userId,
      JSON.stringify({ email: record.email, role: record.role, otpVerified: true }),
    )
    .run();

  c.header('Set-Cookie', buildSessionCookie(rawToken, isHttps));
  c.header('Set-Cookie', buildOtpChallengeCookie('', isHttps, true), { append: true });
  return c.redirect('/admin', 302);
});

adminRoutes.post('/logout', async (c) => {
  const session = c.get('session');
  if (session && c.env?.DB) {
    const form = await c.req.parseBody();
    if (verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
      await revokeSession(c.env.DB, session.tokenHash);
    }
  }
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('', isHttps, true));
  return c.redirect('/admin/login', 302);
});

adminRoutes.post('/sessions/revoke-others', async (c) => {
  const session = c.get('session');
  if (!session) return c.redirect('/admin/login', 302);
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  await revokeOtherUserSessions(c.env.DB, session.userId, session.tokenHash);
  return c.redirect('/admin/users?msg=Other+sessions+revoked', 302);
});

// ---------------------------------------------------------------------------
// 1. Overview & Audit Dashboard
// ---------------------------------------------------------------------------
adminRoutes.get('/', async (c) => {
  const session = c.get('session');
  if (!session) return c.redirect('/admin/login', 302);

  const db = c.env?.DB;
  const [postsRow, eventsRow, leadsRow, newLeadsRow, openMsgsRow, photoRemovalRow, pendingMediaRow, alumniRow, mediaRow, settingsRows, auditRows] = db
    ? await Promise.all([
        db.prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'published'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM events WHERE status = 'published'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM leads WHERE kind IS NULL OR kind != 'contact'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM leads WHERE (kind IS NULL OR kind != 'contact') AND stage = 'new'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM leads WHERE kind = 'contact' AND stage != 'closed'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM leads WHERE kind = 'contact' AND source = 'contact:photo-removal' AND stage != 'closed'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM media WHERE consent_status = 'pending' AND (legacy_r2_key IS NULL OR legacy_r2_key NOT LIKE 'faculty/%') AND id NOT LIKE 'med_fac_%'").first<{ c: number }>(),
        db.prepare('SELECT COUNT(*) as c FROM alumni_records').first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM media WHERE (legacy_r2_key IS NULL OR legacy_r2_key NOT LIKE 'faculty/%') AND id NOT LIKE 'med_fac_%'").first<{ c: number }>(),
        db.prepare("SELECT key, value FROM settings WHERE key IN ('stat_students', 'stat_teaching_staff', 'stat_support_staff')").all<{ key: string; value: string }>(),
        db
          .prepare(
            session.user.role === 'owner'
              ? `SELECT a.action, a.target_type, a.target_id, a.meta_json, a.created_at, u.email, u.role AS actor_role
                 FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
                 ORDER BY a.created_at DESC LIMIT 12`
              : session.user.role === 'admin'
                ? `SELECT a.action, a.target_type, a.target_id, a.meta_json, a.created_at, u.email, u.role AS actor_role
                   FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
                   WHERE (u.role IS NULL OR u.role != 'owner')
                   ORDER BY a.created_at DESC LIMIT 12`
                : session.user.role === 'admissions'
                  ? `SELECT a.action, a.target_type, a.target_id, a.meta_json, a.created_at, NULL AS email, u.role AS actor_role
                     FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
                     WHERE (u.role IS NULL OR u.role != 'owner')
                       AND (a.target_type IN ('lead', 'alumni', 'message')
                            OR a.action LIKE 'contact_%'
                            OR a.action LIKE 'LEAD_%'
                            OR a.action LIKE 'ALUMNI_%'
                            OR a.action LIKE 'EMAIL_NOTIFICATION_%')
                     ORDER BY a.created_at DESC LIMIT 12`
                  : `SELECT a.action, a.target_type, a.target_id, a.meta_json, a.created_at, NULL AS email, u.role AS actor_role
                     FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
                     WHERE (u.role IS NULL OR u.role != 'owner')
                       AND (a.target_type IN ('post', 'event', 'media', 'attention')
                            OR a.action LIKE '%NOTICE%'
                            OR a.action LIKE '%EVENT%'
                            OR a.action LIKE '%MEDIA%')
                     ORDER BY a.created_at DESC LIMIT 12`,
          )
          .all<Record<string, string>>(),
      ])
    : [null, null, null, null, null, null, null, null, null, { results: [] }, { results: [] }];

  const settingsMap = new Map((settingsRows?.results ?? []).map((r) => [r.key, r.value]));
  const studentCount = settingsMap.get('stat_students') ?? '742+';
  const staffSummary = `${settingsMap.get('stat_teaching_staff') ?? '42'} + ${settingsMap.get('stat_support_staff') ?? '14'}`;

  const canDraft = hasPermission(session.user.role, 'content:draft');
  const canPublish = hasPermission(session.user.role, 'content:publish');
  const canCrm = hasPermission(session.user.role, 'crm:read');
  const canSettings = hasPermission(session.user.role, 'settings:manage');
  const canUsers = hasPermission(session.user.role, 'users:manage_editors');
  const nowIsoOv = new Date().toISOString();

  let attentionItems: AttentionItem[] = [];
  let attentionError = false;
  let activeNoticesCount: number | null = null;
  let scheduledNotices: Array<CanonicalNotice & { updated_at?: string }> = [];
  let upcomingEvents: Array<CanonicalEvent & { updated_at?: string }> = [];
  let recentItems: Array<{
    kind: 'notice' | 'event';
    id: string;
    title: string;
    status: string;
    updatedAt: string;
    editHref: string;
    publicHref: string | null;
  }> = [];

  if (db && canDraft) {
    try {
      const [attPosts, attEvents, snoozeRows, cronRow] = await Promise.all([
        db
          .prepare(
            `SELECT p.id, p.slug, p.type, p.status, p.publish_at, p.expire_at, p.deadline_at,
                    p.review_at, p.linked_event_id, p.audience, p.owner_label, p.withdrawn_at, p.version, p.updated_at,
                    en.title AS en_title, kn.title AS kn_title, kn.tr_status AS kn_tr_status
             FROM posts p
             LEFT JOIN posts_i18n en ON en.post_id = p.id AND en.lang = 'en'
             LEFT JOIN posts_i18n kn ON kn.post_id = p.id AND kn.lang = 'kn'
             ORDER BY p.updated_at DESC`,
          )
          .all<CanonicalNotice & { updated_at?: string }>(),
        db
          .prepare(
            `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status, e.publish_at,
                    e.audience, e.owner_label, e.cancelled_at, e.cancel_until, e.withdrawn_at, e.version, e.updated_at,
                    en.title AS en_title, kn.title AS kn_title, kn.tr_status AS kn_tr_status
             FROM events e
             LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
             LEFT JOIN events_i18n kn ON kn.event_id = e.id AND kn.lang = 'kn'
             ORDER BY e.starts_at ASC`,
          )
          .all<CanonicalEvent & { updated_at?: string }>(),
        db.prepare('SELECT occurrence_key, snoozed_until FROM attention_snoozes').all<{ occurrence_key: string; snoozed_until: string }>(),
        db.prepare("SELECT value FROM settings WHERE key = 'last_cron_at'").first<{ value: string }>(),
      ]);
      const snoozes: Record<string, string> = {};
      for (const s of snoozeRows.results ?? []) {
        snoozes[s.occurrence_key] = s.snoozed_until;
      }
      const loadedPosts = attPosts.results ?? [];
      const loadedEvents = attEvents.results ?? [];
      activeNoticesCount = loadedPosts.filter((p) => isNoticeActiveNow(p, nowIsoOv)).length;
      scheduledNotices = loadedPosts
        .filter((p) => getNoticeEffectiveStatus(p, nowIsoOv) === 'scheduled')
        .sort((a, b) => String(a.publish_at ?? '').localeCompare(String(b.publish_at ?? '')))
        .slice(0, 5);
      upcomingEvents = loadedEvents
        .filter((e) => isEventUpcomingNow(e, nowIsoOv))
        .slice(0, 5);

      const mergedRecent = [
        ...loadedPosts.slice(0, 6).map((p) => {
          const eff = getNoticeEffectiveStatus(p, nowIsoOv);
          const isPublic = eff === 'published' || eff === 'expired';
          return {
            kind: 'notice' as const,
            id: p.id,
            title: p.en_title || p.slug,
            status: eff,
            updatedAt: p.updated_at || p.publish_at || '',
            editHref: `/admin/notices?focus=${encodeURIComponent(p.id)}#notice-${encodeURIComponent(p.id)}`,
            publicHref: isPublic ? `/en/notices/${p.slug}` : null,
          };
        }),
        ...loadedEvents.slice(0, 6).map((e) => {
          const st = getEventTemporalStatus(e, nowIsoOv);
          const isPublic = st === 'upcoming' || st === 'in_progress' || st === 'completed' || st === 'cancelled';
          return {
            kind: 'event' as const,
            id: e.id,
            title: e.en_title || e.slug,
            status: st,
            updatedAt: e.updated_at || e.starts_at || '',
            editHref: `/admin/events?focus=${encodeURIComponent(e.id)}#event-${encodeURIComponent(e.id)}`,
            publicHref: isPublic ? `/en/events/${e.id}` : null,
          };
        }),
      ];
      recentItems = mergedRecent.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6);

      attentionItems = computeAttentionQueue({
        posts: loadedPosts,
        events: loadedEvents,
        lastCronAt: cronRow?.value ?? null,
        snoozes,
        nowIso: nowIsoOv,
      });
    } catch {
      attentionError = true;
      attentionItems = [];
    }
  }

  const visibleAuditRows = (auditRows?.results ?? []).filter((r) =>
    canViewAuditEntry(session.user.role, r.actor_role, r.target_type, r.action),
  );
  const showAuditActorEmails = canViewAuditActorIdentity(session.user.role);
  const crmAlertsCount = canCrm
    ? (openMsgsRow?.c ?? 0) + (photoRemovalRow?.c ?? 0) + (newLeadsRow?.c ?? 0)
    : 0;
  const mediaAlertsCount = canDraft ? (pendingMediaRow?.c ?? 0) : 0;
  const totalAttentionCount = attentionItems.length + crmAlertsCount + mediaAlertsCount;

  return c.html(
    <AdminLayout title="Overview Workbench" session={session} activeNav="overview">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Daily Staff Workbench</h1>
          <p class="text-xs text-slate-500 mt-0.5">What needs attention today, what is going live next, and quick actions for your role</p>
        </div>
        {canSettings && (
          <a
            href="/admin/analytics"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-forest-900 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors"
          >
            Usage &amp; AI Analytics →
          </a>
        )}
      </div>

      {/* 1. Needs Attention (Always First — Distinct Error, Empty, and Active States) */}
      <section aria-labelledby="needs-attention-heading" class="mb-6">
        {attentionError ? (
          <div class="p-4 rounded-2xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="needs-attention-heading" class="text-xs font-bold text-red-900 uppercase tracking-wider">
                Couldn’t load Needs Attention
              </h2>
              <p class="text-xs text-red-800 mt-0.5">The freshness queue could not be loaded right now. Retry to check for overdue tasks.</p>
            </div>
            <a href="/admin" class="px-3.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold">
              Retry
            </a>
          </div>
        ) : totalAttentionCount === 0 ? (
          <div class="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">✓</span>
              <div>
                <h2 id="needs-attention-heading" class="text-sm font-bold text-emerald-950">You’re caught up</h2>
                <p class="text-xs text-emerald-800">No overdue reviews, missing translations, or urgent alerts in your scope right now.</p>
              </div>
            </div>
          </div>
        ) : (
          <div class="p-4 rounded-2xl bg-white border border-amber-200 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 id="needs-attention-heading" class="text-xs font-bold text-amber-950 uppercase tracking-wider">
                Needs Attention ({attentionItems.length + (canCrm ? (photoRemovalRow?.c ? 1 : 0) + (openMsgsRow?.c ? 1 : 0) + (newLeadsRow?.c ? 1 : 0) : 0) + (mediaAlertsCount > 0 ? 1 : 0)})
              </h2>
              <span class="text-[11px] text-slate-500">Urgent items first · Deduplicated</span>
            </div>

            {(crmAlertsCount > 0 || mediaAlertsCount > 0) && (
              <div class="flex flex-wrap items-center gap-2 text-xs pb-2 border-b border-slate-100">
                {canCrm && (photoRemovalRow?.c ?? 0) > 0 && (
                  <a href="/admin/messages" class="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700">
                    ⚠ {photoRemovalRow?.c} Photo-Removal Request{(photoRemovalRow?.c ?? 0) === 1 ? '' : 's'}
                  </a>
                )}
                {canCrm && (openMsgsRow?.c ?? 0) > 0 && (
                  <a href="/admin/messages" class="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-semibold hover:bg-amber-100">
                    {openMsgsRow?.c} Open Contact Message{(openMsgsRow?.c ?? 0) === 1 ? '' : 's'}
                  </a>
                )}
                {canCrm && (newLeadsRow?.c ?? 0) > 0 && (
                  <a href="/admin/leads?stage=new" class="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-semibold hover:bg-amber-100">
                    {newLeadsRow?.c} New Admission Enquir{(newLeadsRow?.c ?? 0) === 1 ? 'y' : 'ies'}
                  </a>
                )}
                {canDraft && (pendingMediaRow?.c ?? 0) > 0 && (
                  <a href="/admin/media" class="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-semibold hover:bg-amber-100">
                    {pendingMediaRow?.c} Photo{(pendingMediaRow?.c ?? 0) === 1 ? '' : 's'} Pending Consent
                  </a>
                )}
              </div>
            )}

            {attentionItems.length > 0 && (
              <div class="divide-y divide-slate-100">
                {attentionItems.slice(0, 8).map((item) => (
                  <div class="py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span
                          class={
                            item.severity === 'urgent'
                              ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white uppercase'
                              : item.severity === 'operational'
                                ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-forest-950 uppercase'
                                : 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 uppercase'
                          }
                        >
                          {item.severity}
                        </span>
                        <span class="text-xs font-bold text-slate-900">{item.title}</span>
                        <span class="text-[11px] text-slate-500">· {item.owner}</span>
                        {item.dueDate && <span class="text-[11px] font-semibold text-amber-800">· Due {item.dueDate.slice(0, 10)}</span>}
                      </div>
                      <p class="text-xs text-slate-600 mt-0.5">{item.reason}</p>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                      <a
                        href={item.actionHref}
                        class="px-3 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-[11px] font-semibold"
                      >
                        {item.actionLabel}
                      </a>
                      {item.canSnooze && (
                        <form method="post" action="/admin/attention/snooze" class="m-0">
                          <input type="hidden" name="csrf_token" value={session.csrfToken} />
                          <input type="hidden" name="occurrence_key" value={item.occurrenceKey} />
                          <button
                            type="submit"
                            class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer"
                          >
                            Snooze 7d
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Quick Create Actions (Permission-Scoped) */}
      <div class="flex flex-wrap gap-2.5 mb-6">
        {canDraft && (
          <a href="/admin/notices#create-notice" class="px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold transition-colors">
            {canPublish ? '+ New Notice' : '+ New Notice Draft'}
          </a>
        )}
        {canDraft && (
          <a href="/admin/events#create-event" class="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-forest-900 border border-emerald-200 text-xs font-semibold transition-colors">
            {canPublish ? '+ New Event' : '+ New Event Draft'}
          </a>
        )}
        {canDraft && (
          <a href="/admin/media" class="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-forest-950 text-xs font-bold transition-colors">
            + Upload Photos &amp; Videos
          </a>
        )}
        {canCrm && (
          <a href="/admin/leads" class="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold transition-colors">
            Open Admissions CRM
          </a>
        )}
        {canCrm && (
          <a href="/admin/messages" class="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold transition-colors">
            Open Messages
          </a>
        )}
        {canUsers && (
          <a href="/admin/users" class="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold transition-colors">
            Manage Staff Users
          </a>
        )}
      </div>

      {/* 3. Upcoming Publications & Upcoming Events (Content Staff Workbench) */}
      {canDraft && (
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <div class="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div class="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 class="text-xs font-bold uppercase tracking-wider text-slate-700">Upcoming Scheduled Notices</h2>
              <a href="/admin/notices" class="text-[11px] font-semibold text-forest-800 hover:underline">All Notices →</a>
            </div>
            {scheduledNotices.length === 0 ? (
              <div class="p-5 text-xs text-slate-500">No scheduled notices.</div>
            ) : (
              <div class="divide-y divide-slate-100">
                {scheduledNotices.map((n) => (
                  <div class="px-4 py-3 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <div class="text-xs font-bold text-slate-900 truncate">{n.en_title || n.slug}</div>
                      <div class="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                        <span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-900">Scheduled</span>
                        <span>Goes live {(n.publish_at || '').slice(0, 10)} (IST)</span>
                      </div>
                    </div>
                    <a
                      href={`/admin/notices?focus=${encodeURIComponent(n.id)}#notice-${encodeURIComponent(n.id)}`}
                      class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-forest-900 shrink-0"
                    >
                      Edit
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div class="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 class="text-xs font-bold uppercase tracking-wider text-slate-700">Upcoming Campus Events</h2>
              <a href="/admin/events" class="text-[11px] font-semibold text-forest-800 hover:underline">All Events →</a>
            </div>
            {upcomingEvents.length === 0 ? (
              <div class="p-5 text-xs text-slate-500">No upcoming events.</div>
            ) : (
              <div class="divide-y divide-slate-100">
                {upcomingEvents.map((ev) => {
                  const st = getEventTemporalStatus(ev, nowIsoOv);
                  return (
                    <div class="px-4 py-3 flex items-center justify-between gap-3">
                      <div class="min-w-0">
                        <div class="text-xs font-bold text-slate-900 truncate">{ev.en_title || ev.slug}</div>
                        <div class="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span class={st === 'in_progress' ? 'px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900' : 'px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800'}>
                            {st === 'in_progress' ? 'IN PROGRESS' : 'UPCOMING'}
                          </span>
                          <span>{(ev.starts_at || '').slice(0, 10)}{(ev.starts_at || '').slice(11, 16) ? ` · ${(ev.starts_at || '').slice(11, 16)} IST` : ''}</span>
                          {ev.location && <span>· {ev.location}</span>}
                        </div>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`/admin/events?focus=${encodeURIComponent(ev.id)}#event-${encodeURIComponent(ev.id)}`}
                          class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-forest-900"
                        >
                          Edit
                        </a>
                        <a
                          href={`/en/events/${ev.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
                        >
                          Public ↗
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Recently Updated Items in Scope */}
      {canDraft && recentItems.length > 0 && (
        <div class="rounded-2xl border border-slate-200 bg-white overflow-hidden mb-6">
          <div class="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-700">Recently Updated</h2>
            <span class="text-[11px] text-slate-400">Latest 6 notices &amp; events</span>
          </div>
          <div class="divide-y divide-slate-100">
            {recentItems.map((item) => (
              <div class="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-600">{item.kind}</span>
                  <span class="font-semibold text-slate-900 truncate">{item.title}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800">{item.status}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <a href={item.editHref} class="text-forest-900 font-semibold hover:underline">Edit</a>
                  {item.publicHref && (
                    <a href={item.publicHref} target="_blank" rel="noopener noreferrer" class="text-slate-600 hover:underline">
                      Open public page ↗
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Secondary Campus Metrics (Scoped KPI Strip) */}
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <div class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
          <div class="text-[11px] font-semibold text-emerald-800">Students</div>
          <div class="text-2xl font-extrabold text-forest-900 mt-1">{studentCount}</div>
          <div class="text-[10px] text-emerald-700/80 mt-0.5">Pre-KG to PUC</div>
        </div>
        <div class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
          <div class="text-[11px] font-semibold text-emerald-800">Staff (T + S)</div>
          <div class="text-2xl font-extrabold text-forest-900 mt-1">{staffSummary}</div>
          <div class="text-[10px] text-emerald-700/80 mt-0.5">Teaching &amp; Support</div>
        </div>
        {canDraft && (
          <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div class="text-[11px] font-semibold text-slate-600">Active Notices</div>
            <div class="text-2xl font-extrabold text-slate-900 mt-1">{activeNoticesCount ?? postsRow?.c ?? 0}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">Published live</div>
          </div>
        )}
        {canDraft && (
          <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div class="text-[11px] font-semibold text-slate-600">Events</div>
            <div class="text-2xl font-extrabold text-slate-900 mt-1">{eventsRow?.c ?? 0}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">Calendar items</div>
          </div>
        )}
        {canCrm && (
          <div class="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/70">
            <div class="text-[11px] font-semibold text-amber-800">Admissions</div>
            <div class="text-2xl font-extrabold text-amber-900 mt-1">{leadsRow?.c ?? 0}</div>
            <div class="text-[10px] text-amber-700/80 mt-0.5">Inquiries CRM</div>
          </div>
        )}
        {(canCrm || canDraft) && (
          <div class="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/70">
            <div class="text-[11px] font-semibold text-amber-800">Alumni / Media</div>
            <div class="text-2xl font-extrabold text-amber-900 mt-1">
              {alumniRow?.c ?? 0} <span class="text-sm font-semibold text-amber-700">/ {mediaRow?.c ?? 0}</span>
            </div>
            <div class="text-[10px] text-amber-700/80 mt-0.5">Records / Gallery</div>
          </div>
        )}
      </div>

      {/* 6. Recent Activity Audit Log (Role-scoped; Super Admin & unauthorized domains hidden) */}
      {(showAuditActorEmails || visibleAuditRows.length > 0) && (
        <div class="rounded-2xl border border-slate-200 overflow-hidden">
          <div class="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 class="text-[11px] font-bold tracking-wider uppercase text-slate-500">
              {session.user.role === 'admissions' ? 'RECENT ADMISSIONS ACTIVITY' : 'RECENT ADMIN ACTIVITY AUDIT LOG'}
            </h2>
            <span class="text-[11px] text-slate-400">Cloudflare D1</span>
          </div>
          <div class="divide-y divide-slate-100">
            {visibleAuditRows.length === 0 ? (
              <div class="p-6 text-center text-xs text-slate-500">No audit entries recorded yet.</div>
            ) : (
              visibleAuditRows.map((row) => (
                <div class="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50/70">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                      {formatAuditAction(String(row.action || ''))}
                    </span>
                    <span class="font-medium text-slate-800 truncate">
                      {showAuditActorEmails
                        ? row.email || 'Public Visitor / System'
                        : row.actor_role
                          ? 'Authorized Staff'
                          : 'Public Visitor / System'}
                    </span>
                    {row.target_type && (
                      <span class="text-slate-400 truncate">
                        · {row.target_type}
                      </span>
                    )}
                  </div>
                  <span class="text-[11px] text-slate-500 shrink-0">{formatIstTimestamp(row.created_at)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </AdminLayout>,
  );
});

adminRoutes.post('/attention/snooze', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const key = String(form.occurrence_key ?? '').trim().slice(0, 180);
  if (!key) return c.redirect('/admin', 302);
  const untilIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO attention_snoozes (occurrence_key, snoozed_until, actor_user_id, updated_at)
         VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
         ON CONFLICT(occurrence_key) DO UPDATE SET snoozed_until = excluded.snoozed_until, actor_user_id = excluded.actor_user_id, updated_at = excluded.updated_at`,
      ).bind(key, untilIso, session.userId),
      c.env.DB.prepare(
        'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'SNOOZE_ATTENTION', 'attention', key, JSON.stringify({ snoozed_until: untilIso })),
    ]);
  } catch {
    // Ignore if 0005 migration not yet applied
  }
  return c.redirect('/admin', 302);
});

// ---------------------------------------------------------------------------
// 2. Notice Board + AI Circular Drafter + Auto-Translate + Content Freshness
// ---------------------------------------------------------------------------
adminRoutes.get('/notices', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const canPublish = hasPermission(session.user.role, 'content:publish');
  const msg = c.req.query('msg');
  const focusId = (c.req.query('focus') ?? '').trim();
  const nowIso = new Date().toISOString();

  let rows: Record<string, string>[] = [];
  try {
    rows =
      (
        await c.env.DB.prepare(
          `SELECT p.id, p.slug, p.type, p.status, p.publish_at, p.expire_at, p.deadline_at,
                  p.review_at, p.linked_event_id, p.audience, p.owner_label, p.withdrawn_at, p.version, p.created_at,
                  en.title AS en_title, en.excerpt AS en_body,
                  kn.title AS kn_title, kn.excerpt AS kn_body, kn.tr_status AS kn_tr_status
           FROM posts p
           LEFT JOIN posts_i18n en ON en.post_id = p.id AND en.lang = 'en'
           LEFT JOIN posts_i18n kn ON kn.post_id = p.id AND kn.lang = 'kn'
           ORDER BY p.created_at DESC LIMIT 40`,
        ).all<Record<string, string>>()
      ).results ?? [];
  } catch {
    rows =
      (
        await c.env.DB.prepare(
          `SELECT p.id, p.type, p.status, p.publish_at, p.created_at,
                  en.title AS en_title, en.excerpt AS en_body,
                  kn.title AS kn_title, kn.excerpt AS kn_body
           FROM posts p
           LEFT JOIN posts_i18n en ON en.post_id = p.id AND en.lang = 'en'
           LEFT JOIN posts_i18n kn ON kn.post_id = p.id AND kn.lang = 'kn'
           ORDER BY p.created_at DESC LIMIT 40`,
        ).all<Record<string, string>>()
      ).results ?? [];
  }

  let linkableEvents: { id: string; starts_at: string; title: string }[] = [];
  try {
    linkableEvents =
      (
        await c.env.DB.prepare(
          `SELECT e.id, e.starts_at, COALESCE(en.title, e.slug) AS title
           FROM events e
           LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
           WHERE e.status = 'published'
           ORDER BY e.starts_at DESC LIMIT 25`,
        ).all<{ id: string; starts_at: string; title: string }>()
      ).results ?? [];
  } catch {
    linkableEvents = [];
  }

  return c.html(
    <AdminLayout title="Notice Board" session={session} activeNav="notices">
      {msg && (
        <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* AI Circular Drafter Banner (v1 Signature) */}
      <div class="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 mb-6">
        <div class="flex items-center gap-2.5 mb-3">
          <span class="w-7 h-7 rounded-lg bg-forest-900 text-saffron-400 flex items-center justify-center text-sm font-bold">✦</span>
          <h2 class="text-sm font-bold text-forest-900">
            AI Circular Drafter — Type 1 Rough Line → Auto-Fill EN + ಕನ್ನಡ Notice &amp; WhatsApp Message
          </h2>
        </div>
        <div class="flex flex-col sm:flex-row gap-2.5">
          <input
            id="ai-circular-prompt"
            type="text"
            placeholder="e.g., School holiday tomorrow due to heavy rain in Koppa; PU test moved to Monday"
            class="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-forest-700"
          />
          <button
            id="ai-circular-btn"
            type="button"
            class="px-4 py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-xs shrink-0 transition-colors cursor-pointer"
          >
            ✨ Draft Notice + WhatsApp
          </button>
        </div>
        <div id="ai-circular-status" class="text-xs text-forest-800 mt-2 hidden" />
        <div id="ai-whatsapp-box" class="mt-3 hidden bg-white rounded-xl border border-emerald-200 p-3">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-[11px] font-bold text-emerald-800 uppercase">Ready-to-Send WhatsApp Parent Broadcast</span>
            <button
              id="ai-whatsapp-copy"
              type="button"
              class="px-2.5 py-1 rounded-lg bg-forest-900 text-white text-[11px] font-semibold cursor-pointer"
            >
              Copy Message
            </button>
          </div>
          <pre id="ai-whatsapp-text" class="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed" />
        </div>
      </div>

      <div class="mb-4 flex items-center justify-between">
        <a href="/admin" class="inline-flex items-center gap-1 text-xs font-semibold text-forest-800 hover:underline">
          ← Back to Overview Workbench
        </a>
      </div>

      {/* Create / Publish Campus Notice (Bilingual + Live Preview) */}
      <form id="create-notice" data-notice-form="1" data-async-save="1" method="post" action="/admin/notices" class="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white mb-7 space-y-4 overflow-hidden">
        <input type="hidden" name="csrf_token" value={session.csrfToken} />
        <input type="hidden" name="idempotency_key" value={`idem_${crypto.randomUUID().slice(0, 12)}`} />
        <div data-save-error="1" role="alert" class="hidden p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold" />
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h1 class="font-heading text-lg font-bold text-forest-900">
            {canPublish ? 'Create / Publish Campus Notice (Bilingual)' : 'Create Notice Draft (Bilingual)'}
          </h1>
          <button
            type="button"
            data-ai-translate="notice"
            class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold transition-colors cursor-pointer"
          >
            ✨ Auto-Translate EN → ಕನ್ನಡ (AI)
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="min-w-0">
            <label for="notice-en-title" class="block text-xs font-semibold text-slate-700 mb-1">English Title *</label>
            <input
              id="notice-en-title"
              name="en_title"
              required
              placeholder="e.g., PUC Science Admissions Open"
              class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
          <div class="min-w-0">
            <label for="notice-kn-title" class="block text-xs font-semibold text-slate-700 mb-1">Kannada Title (optional)</label>
            <input
              id="notice-kn-title"
              name="kn_title"
              placeholder="e.g., ಪಿಯುಸಿ ವಿಜ್ಞಾನ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭ"
              class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
          <div class="min-w-0">
            <label for="notice-en-body" class="block text-xs font-semibold text-slate-700 mb-1">English Details</label>
            <textarea
              id="notice-en-body"
              name="en_body"
              rows={3}
              placeholder="Short English details"
              class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
          <div class="min-w-0">
            <label for="notice-kn-body" class="block text-xs font-semibold text-slate-700 mb-1">Kannada Details (optional)</label>
            <textarea
              id="notice-kn-body"
              name="kn_body"
              rows={3}
              placeholder="Short Kannada details"
              class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        {/* Essentials: Audience, Category, Publishing & Schedule (Mobile-safe width) */}
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div class="min-w-0">
            <label for="notice-audience" class="block text-xs font-semibold text-slate-700 mb-1">Audience</label>
            <select id="notice-audience" name="audience" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white">
              <option value="all">All (Campus-wide)</option>
              <option value="puc">PUC Students &amp; Parents</option>
              <option value="high_school">High School (8–10)</option>
              <option value="primary">Primary / Nachiketha</option>
              <option value="parents">Parents</option>
              <option value="admissions">Admissions</option>
            </select>
          </div>
          <div class="min-w-0">
            <label for="notice-type" class="block text-xs font-semibold text-slate-700 mb-1">Category</label>
            <select id="notice-type" name="type" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white">
              <option value="notice">Notice / Circular</option>
              <option value="achievement">Achievement</option>
              <option value="news">Campus News</option>
            </select>
          </div>
          {canPublish ? (
            <div class="min-w-0">
              <label for="notice-publish-at" class="block text-xs font-semibold text-slate-700 mb-1">Publish On (IST, optional)</label>
              <input id="notice-publish-at" name="publish_at" type="date" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white" />
            </div>
          ) : null}
          <div class="min-w-0">
            <label for="notice-expire-at" class="block text-xs font-semibold text-slate-700 mb-1">Expires On (IST, optional)</label>
            <input id="notice-expire-at" name="expire_at" type="date" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white" />
          </div>
        </div>

        {/* Optional Review, Deadline & Linked Event */}
        <details class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <summary class="text-xs font-semibold text-slate-700 cursor-pointer select-none">
            Optional: Review date, deadline, linked event &amp; owner
          </summary>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-3">
            <div class="min-w-0">
              <label for="notice-deadline-at" class="block text-[11px] font-semibold text-slate-600 mb-1">Deadline Date (optional)</label>
              <input id="notice-deadline-at" name="deadline_at" type="date" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white" />
            </div>
            <div class="min-w-0">
              <label for="notice-review-at" class="block text-[11px] font-semibold text-slate-600 mb-1">Review Date (optional)</label>
              <input id="notice-review-at" name="review_at" type="date" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white" />
            </div>
            <div class="min-w-0">
              <label for="notice-linked-event" class="block text-[11px] font-semibold text-slate-600 mb-1">Linked Event (optional)</label>
              <select id="notice-linked-event" name="linked_event_id" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
                <option value="">None</option>
                {linkableEvents.map((ev) => (
                  <option value={ev.id}>{ev.starts_at.slice(0, 10)} — {ev.title}</option>
                ))}
              </select>
            </div>
            <div class="min-w-0">
              <label for="notice-owner" class="block text-[11px] font-semibold text-slate-600 mb-1">Owner</label>
              <input id="notice-owner" name="owner_label" placeholder="e.g., Principal Office" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white" />
            </div>
          </div>
        </details>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          {canPublish ? (
            <div class="min-w-0">
              <label for="notice-status" class="block text-xs font-semibold text-slate-700 mb-1">Publish Status</label>
              <select id="notice-status" name="status" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white">
                <option value="draft" selected>Draft (Not public)</option>
                <option value="published">Publish / Schedule</option>
              </select>
            </div>
          ) : (
            <div class="min-w-0">
              <input id="notice-status" type="hidden" name="status" value="draft" />
              <p class="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                Editor accounts save notices as <strong>Draft</strong> for a Publisher or Admin to review and publish.
              </p>
            </div>
          )}
          <div class="min-w-0 sm:justify-self-end w-full sm:w-auto">
            <button
              id="notice-submit-btn"
              type="submit"
              class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Save Draft
            </button>
          </div>
        </div>

        {/* Live Bilingual Draft / Scheduled Preview (Admin-only, never public) */}
        <div id="notice-live-preview" class="mt-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span id="notice-preview-badge" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-900">
                Draft Preview
              </span>
              <span class="text-xs font-bold text-slate-700">What families will see (EN &amp; ಕನ್ನಡ)</span>
            </div>
            <div class="flex md:hidden items-center gap-1 text-[11px]">
              <button type="button" data-preview-lang="en" class="px-2.5 py-1 rounded-lg bg-forest-900 text-white font-semibold cursor-pointer">English</button>
              <button type="button" data-preview-lang="kn" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer">ಕನ್ನಡ</button>
            </div>
          </div>
          <p id="notice-result-summary" class="text-xs text-forest-900 bg-emerald-50/80 border border-emerald-200 rounded-xl px-3 py-2 font-medium">
            Saved as Draft — not visible on the public site until published.
          </p>
          <div id="notice-kn-warning" class="hidden text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-medium">
            ⚠ Kannada title is empty — if published now, Kannada readers will see a labelled English fallback and a review task will be added.
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div data-preview-pane="en" class="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
              <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">English Public View</div>
              <div id="preview-en-meta" class="text-[11px] font-medium text-forest-800 flex flex-wrap gap-1.5" />
              <div id="preview-en-title" class="text-sm font-bold text-forest-900">(Enter English title)</div>
              <p id="preview-en-body" class="text-xs text-slate-600 leading-relaxed">(Enter English details)</p>
            </div>
            <div data-preview-pane="kn" class="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
              <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">ಕನ್ನಡ ಸಾರ್ವಜನಿಕ ನೋಟ</div>
              <div id="preview-kn-meta" class="text-[11px] font-medium text-forest-800 flex flex-wrap gap-1.5" />
              <div id="preview-kn-title" class="text-sm font-bold text-forest-900">(ಕನ್ನಡ ಶೀರ್ಷಿಕೆ)</div>
              <p id="preview-kn-body" class="text-xs text-slate-600 leading-relaxed">(ಕನ್ನಡ ವಿವರ)</p>
            </div>
          </div>
        </div>
      </form>

      {/* Current Active Notices + Search & Filter Toolbar */}
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 class="font-bold text-sm text-slate-800">
          Notices &amp; Circulars (<span data-list-count="notices">{rows.length}</span>)
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="search"
            data-list-search="notices"
            placeholder="Search notices..."
            class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white w-48"
          />
          <select data-list-filter="notices" data-filter-key="status" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="scheduled">Scheduled</option>
            <option value="draft">Draft</option>
            <option value="expired">Expired</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
          <a href="/admin/notices/export.json" class="text-xs font-semibold text-forest-800 hover:underline pl-1">
            Download JSON
          </a>
        </div>
      </div>
      <div class="space-y-2.5" data-list-container="notices">
        {rows.map((n) => {
          const canonical = n as unknown as CanonicalNotice;
          const effectiveStatus = getNoticeEffectiveStatus(canonical, nowIso);
          const withdrawn = effectiveStatus === 'withdrawn';
          const isScheduled = effectiveStatus === 'scheduled';
          const missingKn = n.kn_tr_status === 'missing' || !n.kn_title;
          const badgeLabel =
            effectiveStatus === 'withdrawn'
              ? 'Withdrawn (410)'
              : effectiveStatus === 'scheduled'
                ? 'Scheduled'
                : effectiveStatus === 'expired'
                  ? 'Expired'
                  : effectiveStatus === 'published'
                    ? 'Published'
                    : 'Draft';
          const badgeClass =
            effectiveStatus === 'withdrawn'
              ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800'
              : effectiveStatus === 'scheduled'
                ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-900'
                : effectiveStatus === 'expired'
                  ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700'
                  : effectiveStatus === 'published'
                    ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800'
                    : 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800';
          return (
            <div
              id={`notice-${n.id}`}
              data-list-item="notices"
              data-search-text={`${n.en_title || ''} ${n.kn_title || ''} ${n.en_body || ''} ${n.type || ''}`.toLowerCase()}
              data-status={effectiveStatus}
              class={focusId === n.id ? 'p-4 rounded-2xl border-2 border-forest-700 bg-emerald-50/20 space-y-3' : 'p-4 rounded-2xl border border-slate-200 bg-white space-y-3'}
            >
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="font-semibold text-sm text-slate-900">
                    {n.en_title || '(Untitled)'}
                    {!missingKn ? (
                      <span class="text-slate-500 font-normal"> / {n.kn_title}</span>
                    ) : (
                      <span class="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold align-middle">
                        ⚠ KN missing
                      </span>
                    )}
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span class="uppercase font-semibold text-forest-800">{n.type}</span>
                    <span>·</span>
                    <span class={badgeClass}>{badgeLabel}</span>
                    <span>
                      · {isScheduled && n.publish_at ? `Scheduled for ${n.publish_at.slice(0, 10)} (IST)` : (n.created_at || '').slice(0, 10)}
                    </span>
                    {n.expire_at && <span class="text-slate-600">· Exp: {n.expire_at.slice(0, 10)}</span>}
                    {n.deadline_at && <span class="text-amber-800 font-medium">· Deadline: {n.deadline_at.slice(0, 10)}</span>}
                    {n.review_at && <span class="text-slate-600">· Review: {n.review_at.slice(0, 10)}</span>}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  {canPublish && !withdrawn && n.review_at && (
                    <form method="post" action={`/admin/notices/${n.id}/reconfirm`} class="m-0">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <button
                        type="submit"
                        data-focus-target={focusId === n.id ? 'review' : undefined}
                        class="px-2.5 py-1.5 rounded-lg border border-emerald-200 hover:bg-emerald-50 text-emerald-800 text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-forest-700"
                      >
                        ✓ Reconfirm +90d
                      </button>
                    </form>
                  )}
                  {canPublish && !withdrawn && (
                    <form method="post" action={`/admin/notices/${n.id}/withdraw`} class="m-0">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <button
                        type="submit"
                        data-confirm={`Withdraw notice "${n.en_title || 'Untitled'}"? Public URL will return 410 Gone while keeping audit history.`}
                        class="px-2.5 py-1.5 rounded-lg border border-amber-300 hover:bg-amber-50 text-amber-900 text-xs font-medium cursor-pointer"
                      >
                        Withdraw
                      </button>
                    </form>
                  )}
                  {canPublish && (
                    <form method="post" action={`/admin/notices/${n.id}/delete`} class="m-0">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <button
                        type="submit"
                        data-confirm={`Delete notice "${n.en_title || 'Untitled'}"?`}
                        class="px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 text-xs font-medium transition-colors cursor-pointer"
                      >
                        Delete
                      </button>
                    </form>
                  )}
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                {(effectiveStatus === 'published' || effectiveStatus === 'expired') && n.slug && (
                  <a
                    href={`/en/notices/${n.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                  >
                    Open public page ↗
                  </a>
                )}
              </div>
              {!canPublish && (n.status === 'published' || withdrawn) ? (
                <p class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  Published, scheduled, or withdrawn notices require Publisher / Admin permission to edit.
                </p>
              ) : (
                <details class="text-xs" open={focusId === n.id}>
                  <summary class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-forest-50 hover:bg-forest-100 border border-forest-200 cursor-pointer font-semibold text-forest-900 select-none">
                    ✎ Edit Notice
                  </summary>
                  <form method="post" action={`/admin/notices/${n.id}/edit`} data-notice-edit-form="1" data-async-save="1" class="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                    <input type="hidden" name="csrf_token" value={session.csrfToken} />
                    <div data-save-error="1" role="alert" class="hidden p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold" />
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div class="min-w-0">
                        <label class="block text-[11px] font-semibold text-slate-600 mb-1">English Title *</label>
                        <input name="en_title" required value={n.en_title || ''} class="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs" />
                      </div>
                      <div class="min-w-0">
                        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Kannada Title</label>
                        <input name="kn_title" value={n.kn_tr_status === 'missing' ? '' : (n.kn_title || '')} class="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs" />
                      </div>
                      <div class="min-w-0">
                        <label class="block text-[11px] font-semibold text-slate-600 mb-1">English Details</label>
                        <textarea name="en_body" rows={3} class="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs">{n.en_body || ''}</textarea>
                      </div>
                      <div class="min-w-0">
                        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Kannada Details</label>
                        <textarea name="kn_body" rows={3} class="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs">{n.kn_tr_status === 'missing' ? '' : (n.kn_body || '')}</textarea>
                      </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
                      <div class="min-w-0">
                        <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">Audience</label>
                        <select name="audience" class="w-full max-w-full border border-slate-200 rounded-lg px-2 py-1 text-xs bg-white">
                          <option value="all" selected={!n.audience || n.audience === 'all'}>All (Campus-wide)</option>
                          <option value="puc" selected={n.audience === 'puc'}>PUC Students &amp; Parents</option>
                          <option value="high_school" selected={n.audience === 'high_school'}>High School (8–10)</option>
                          <option value="primary" selected={n.audience === 'primary'}>Primary / Nachiketha</option>
                          <option value="parents" selected={n.audience === 'parents'}>Parents</option>
                          <option value="admissions" selected={n.audience === 'admissions'}>Admissions</option>
                        </select>
                      </div>
                      {canPublish ? (
                        <div class="min-w-0">
                          <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">Publish On (IST)</label>
                          <input name="publish_at" type="date" value={(n.publish_at || '').slice(0, 10)} class="w-full max-w-full border border-slate-200 rounded-lg px-2 py-1 text-xs" />
                        </div>
                      ) : null}
                      <div class="min-w-0">
                        <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">Expires On</label>
                        <input name="expire_at" type="date" value={(n.expire_at || '').slice(0, 10)} class="w-full max-w-full border border-slate-200 rounded-lg px-2 py-1 text-xs" />
                      </div>
                      <div class="min-w-0">
                        <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">Deadline</label>
                        <input name="deadline_at" type="date" value={(n.deadline_at || '').slice(0, 10)} class="w-full max-w-full border border-slate-200 rounded-lg px-2 py-1 text-xs" />
                      </div>
                      <div class="min-w-0">
                        <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">Review Date</label>
                        <input
                          name="review_at"
                          type="date"
                          data-focus-target={focusId === n.id && !(canPublish && !withdrawn && n.review_at) ? 'review' : undefined}
                          value={(n.review_at || '').slice(0, 10)}
                          class="w-full max-w-full border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-forest-700"
                        />
                      </div>
                      <div class="min-w-0">
                        <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">Owner</label>
                        <input name="owner_label" value={n.owner_label || ''} class="w-full max-w-full border border-slate-200 rounded-lg px-2 py-1 text-xs" />
                      </div>
                    </div>
                    <p data-edit-result-summary="1" class="text-[11px] text-forest-900 bg-emerald-50/70 border border-emerald-200 rounded-lg px-2.5 py-1.5 font-medium">
                      {n.status === 'draft' ? 'Saved as Draft — not visible publicly until published.' : 'Published notice.'}
                    </p>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                      <select name="type" class="w-full max-w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                        <option value="notice" selected={n.type === 'notice'}>Notice / Circular</option>
                        <option value="achievement" selected={n.type === 'achievement'}>Achievement</option>
                        <option value="news" selected={n.type === 'news'}>Campus News</option>
                      </select>
                      <select name="linked_event_id" class="w-full max-w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                        <option value="">No Linked Event</option>
                        {linkableEvents.map((ev) => (
                          <option value={ev.id} selected={n.linked_event_id === ev.id}>{ev.starts_at.slice(0, 10)} — {ev.title}</option>
                        ))}
                      </select>
                      {canPublish ? (
                        <select name="status" class="w-full max-w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                          <option value="draft" selected={n.status === 'draft'}>Draft (Not public)</option>
                          <option value="published" selected={n.status === 'published'}>Publish / Schedule</option>
                        </select>
                      ) : (
                        <input type="hidden" name="status" value="draft" />
                      )}
                    </div>
                    <div class="flex flex-wrap items-center gap-2 pt-0.5">
                      <button type="submit" data-edit-submit-btn="1" class="px-3.5 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
                        {n.status === 'draft' ? 'Save Draft' : 'Publish Now'}
                      </button>
                      <button type="button" data-close-details="1" class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer">
                        Cancel
                      </button>
                    </div>
                  </form>
                </details>
              )}
            </div>
          );
        })}
      </div>
    </AdminLayout>,
  );
});

adminRoutes.post('/notices', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const wantsJson = c.req.header('X-Requested-With') === 'fetch' || (c.req.header('Accept') ?? '').includes('application/json');
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return wantsJson ? c.json({ ok: false, error: 'Invalid CSRF token. Please refresh and retry.' }, 403) : c.text('Invalid CSRF token', 403);
  }
  const enTitle = String(form.en_title ?? '').trim();
  if (!enTitle) {
    return wantsJson ? c.json({ ok: false, error: 'English title is required.' }, 400) : c.redirect('/admin/notices?msg=English+title+is+required', 302);
  }
  const rawKnTitle = String(form.kn_title ?? '').trim();
  const knTitle = rawKnTitle || enTitle;
  const knTrStatus = rawKnTitle ? 'reviewed' : 'missing';
  const enBody = sanitizeHtml(String(form.en_body ?? '').trim());
  const knBody = sanitizeHtml(String(form.kn_body ?? '').trim() || enBody);
  const type = ['notice', 'circular', 'achievement', 'news'].includes(String(form.type)) ? String(form.type) : 'notice';
  const canPublish = hasPermission(session.user.role, 'content:publish');
  const requestedStatus = String(form.status) === 'published' ? 'published' : 'draft';
  const rawPublishAt = String(form.publish_at ?? '').trim();
  if (!canPublish && (requestedStatus === 'published' || rawPublishAt)) {
    const errMsg = 'Forbidden: content:publish permission required to publish or schedule notices';
    return wantsJson ? c.json({ ok: false, error: errMsg }, 403) : c.text(errMsg, 403);
  }
  const status = requestedStatus;

  const nowIso = new Date().toISOString();
  const publishAt = rawPublishAt || (status === 'published' ? nowIso : null);
  const expireAt = String(form.expire_at ?? '').trim() || null;
  const deadlineAt = String(form.deadline_at ?? '').trim() || null;
  const reviewAt = String(form.review_at ?? '').trim() || null;
  const linkedEventId = String(form.linked_event_id ?? '').trim() || null;
  const audience = String(form.audience ?? 'all').trim() || 'all';
  const ownerLabel = String(form.owner_label ?? '').trim() || null;

  const rawIdem = String(form.idempotency_key ?? '').trim();
  const safeIdem = /^[a-zA-Z0-9_-]{8,48}$/.test(rawIdem) ? rawIdem : '';
  const id = safeIdem ? `post_${safeIdem}` : `post_${crypto.randomUUID()}`;
  if (safeIdem) {
    const dup = await c.env.DB.prepare('SELECT id FROM posts WHERE id = ?').bind(id).first<{ id: string }>().catch(() => null);
    if (dup) {
      const redirectUrl = status === 'published' ? '/admin/notices?msg=Notice+published+successfully' : '/admin/notices?msg=Notice+saved+as+draft';
      return wantsJson ? c.json({ ok: true, id, duplicate: true, redirectUrl }) : c.redirect(redirectUrl, 302);
    }
  }
  const slug = `${enTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${id.slice(-6)}`;

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO posts
          (id, type, slug, status, publish_at, expire_at, deadline_at, review_at, linked_event_id, audience, owner_label, version, author_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      ).bind(
        id,
        type,
        slug,
        status,
        publishAt,
        expireAt,
        deadlineAt,
        reviewAt,
        linkedEventId,
        audience,
        ownerLabel,
        session.userId || null,
        nowIso,
        nowIso,
      ),
      c.env.DB.prepare(
        'INSERT INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(id, 'en', enTitle, enBody.slice(0, 220), `<p>${enBody}</p>`, 'original'),
      c.env.DB.prepare(
        'INSERT INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(id, 'kn', knTitle, knBody.slice(0, 220), `<p>${knBody}</p>`, knTrStatus),
      c.env.DB.prepare(
        'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(
        `aud_${crypto.randomUUID()}`,
        session.userId,
        status === 'published' ? 'PUBLISH_NOTICE' : 'SAVE_NOTICE_DRAFT',
        'post',
        id,
        JSON.stringify({ title: enTitle, status, expireAt, deadlineAt, reviewAt }),
      ),
    ]);
  } catch {
    // Fallback if 0005 columns are not yet present in minimal test DB
    try {
      await c.env.DB.batch([
        c.env.DB.prepare(
          'INSERT INTO posts (id, type, slug, status, publish_at, author_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(id, type, slug, status, publishAt, session.userId || null, nowIso, nowIso),
        c.env.DB.prepare(
          'INSERT INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
        ).bind(id, 'en', enTitle, enBody.slice(0, 220), `<p>${enBody}</p>`, 'original'),
        c.env.DB.prepare(
          'INSERT INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
        ).bind(id, 'kn', knTitle, knBody.slice(0, 220), `<p>${knBody}</p>`, knTrStatus),
        c.env.DB.prepare(
          'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
        ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'PUBLISH_NOTICE', 'post', id, JSON.stringify({ title: enTitle })),
      ]);
    } catch (err) {
      console.error('POST /admin/notices D1 error:', err);
      return wantsJson
        ? c.json({ ok: false, error: 'Could not save notice right now. Your text is preserved — please retry.' }, 500)
        : c.redirect('/admin/notices?msg=Error+saving+notice.+Please+try+again', 302);
    }
  }

  const eligible = isNoticeActiveNow({ id, slug, status, publish_at: publishAt, expire_at: expireAt }, nowIso);
  await syncEntityToFts5(c.env.DB, {
    entityType: 'post',
    entityId: id,
    slug,
    eligible,
    enTitle,
    enBody,
    knTitle,
    knBody,
  });

  try {
    await savePostRevision(c.env.DB, id, { enTitle, knTitle, enBody, knBody, status }, session.userId);
  } catch (err) {
    console.warn('savePostRevision skipped:', err);
  }
  try {
    await bumpContentVersion(c.env.DB);
  } catch (err) {
    console.warn('bumpContentVersion skipped:', err);
  }
  const effectiveAfter = getNoticeEffectiveStatus({ id, slug, status, publish_at: publishAt, expire_at: expireAt }, nowIso);
  const redirectUrl =
    effectiveAfter === 'scheduled'
      ? `/admin/notices?msg=${encodeURIComponent(`Notice scheduled for ${(publishAt || '').slice(0, 10)} (IST)`)}`
      : status === 'published'
        ? '/admin/notices?msg=Notice+published+successfully'
        : '/admin/notices?msg=Notice+saved+as+draft';
  return wantsJson ? c.json({ ok: true, id, status: effectiveAfter, redirectUrl }) : c.redirect(redirectUrl, 302);
});

adminRoutes.post('/notices/:id/edit', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const wantsJson = c.req.header('X-Requested-With') === 'fetch' || (c.req.header('Accept') ?? '').includes('application/json');
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return wantsJson ? c.json({ ok: false, error: 'Invalid CSRF token. Please refresh and retry.' }, 403) : c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT slug, status, publish_at, withdrawn_at FROM posts WHERE id = ?')
    .bind(id)
    .first<{ slug?: string; status?: string; publish_at?: string | null; withdrawn_at?: string | null }>()
    .catch(() => null);

  const canPublish = hasPermission(session.user.role, 'content:publish');
  const requestedStatus = String(form.status) === 'published' ? 'published' : 'draft';
  const rawPublishAt = String(form.publish_at ?? '').trim();
  const existingPublishDate = (existing?.publish_at ?? '').slice(0, 10);

  if (!canPublish) {
    if (requestedStatus === 'published') {
      const errMsg = 'Forbidden: content:publish permission required to publish or schedule notices';
      return wantsJson ? c.json({ ok: false, error: errMsg }, 403) : c.text(errMsg, 403);
    }
    if (existing?.status === 'published' || existing?.withdrawn_at) {
      const errMsg = 'Forbidden: content:publish permission required to modify published, scheduled, or withdrawn notices';
      return wantsJson ? c.json({ ok: false, error: errMsg }, 403) : c.text(errMsg, 403);
    }
    if (rawPublishAt && rawPublishAt !== existingPublishDate) {
      const errMsg = 'Forbidden: content:publish permission required to set or change publish schedule';
      return wantsJson ? c.json({ ok: false, error: errMsg }, 403) : c.text(errMsg, 403);
    }
  }

  const enTitle = String(form.en_title ?? '').trim();
  if (!enTitle) {
    return wantsJson ? c.json({ ok: false, error: 'English title is required.' }, 400) : c.redirect('/admin/notices?msg=English+title+is+required', 302);
  }
  const rawKnTitle = String(form.kn_title ?? '').trim();
  const knTitle = rawKnTitle || enTitle;
  const knTrStatus = rawKnTitle ? 'reviewed' : 'missing';
  const enBody = sanitizeHtml(String(form.en_body ?? '').trim());
  const knBody = sanitizeHtml(String(form.kn_body ?? '').trim() || enBody);
  const type = ['notice', 'circular', 'achievement', 'news'].includes(String(form.type)) ? String(form.type) : 'notice';
  const status = requestedStatus;
  const nowIso = new Date().toISOString();
  const publishAt = rawPublishAt || (status === 'published' ? nowIso : null);
  const expireAt = String(form.expire_at ?? '').trim() || null;
  const deadlineAt = String(form.deadline_at ?? '').trim() || null;
  const reviewAt = String(form.review_at ?? '').trim() || null;
  const linkedEventId = String(form.linked_event_id ?? '').trim() || null;
  const audience = String(form.audience ?? 'all').trim() || 'all';
  const ownerLabel = String(form.owner_label ?? '').trim() || null;
  const slug = existing?.slug || id;

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE posts
         SET type = ?, status = ?, publish_at = ?, expire_at = ?, deadline_at = ?, review_at = ?,
             linked_event_id = ?, audience = ?, owner_label = ?, version = COALESCE(version, 1) + 1, updated_at = ?
         WHERE id = ?`,
      ).bind(type, status, publishAt, expireAt, deadlineAt, reviewAt, linkedEventId, audience, ownerLabel, nowIso, id),
      c.env.DB.prepare(
        'INSERT OR REPLACE INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(id, 'en', enTitle, enBody.slice(0, 220), `<p>${enBody}</p>`, 'original'),
      c.env.DB.prepare(
        'INSERT OR REPLACE INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(id, 'kn', knTitle, knBody.slice(0, 220), `<p>${knBody}</p>`, knTrStatus),
      c.env.DB.prepare(
        'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'EDIT_NOTICE', 'post', id, JSON.stringify({ title: enTitle, status })),
    ]);
  } catch {
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE posts SET type = ?, status = ?, updated_at = ? WHERE id = ?').bind(type, status, nowIso, id),
      c.env.DB.prepare(
        'INSERT OR REPLACE INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(id, 'en', enTitle, enBody.slice(0, 220), `<p>${enBody}</p>`, 'original'),
      c.env.DB.prepare(
        'INSERT OR REPLACE INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(id, 'kn', knTitle, knBody.slice(0, 220), `<p>${knBody}</p>`, knTrStatus),
      c.env.DB.prepare(
        'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'EDIT_NOTICE', 'post', id, JSON.stringify({ title: enTitle })),
    ]);
  }

  const eligible = isNoticeActiveNow(
    { id, slug, status, publish_at: publishAt, expire_at: expireAt, withdrawn_at: existing?.withdrawn_at ?? null },
    nowIso,
  );
  await syncEntityToFts5(c.env.DB, {
    entityType: 'post',
    entityId: id,
    slug,
    eligible,
    enTitle,
    enBody,
    knTitle,
    knBody,
  });
  await bumpContentVersion(c.env.DB);
  const effectiveAfter = getNoticeEffectiveStatus(
    { id, slug, status, publish_at: publishAt, expire_at: expireAt, withdrawn_at: existing?.withdrawn_at ?? null },
    nowIso,
  );
  const redirectUrl =
    effectiveAfter === 'scheduled'
      ? `/admin/notices?msg=${encodeURIComponent(`Notice scheduled for ${(publishAt || '').slice(0, 10)} (IST)`)}`
      : '/admin/notices?msg=Notice+updated+successfully';
  return wantsJson ? c.json({ ok: true, id, status: effectiveAfter, redirectUrl }) : c.redirect(redirectUrl, 302);
});

adminRoutes.post('/notices/:id/withdraw', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  const nowIso = new Date().toISOString();
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE posts SET withdrawn_at = ?, version = COALESCE(version, 1) + 1, updated_at = ? WHERE id = ?',
      ).bind(nowIso, nowIso, id),
      c.env.DB.prepare(
        'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'WITHDRAW_NOTICE', 'post', id, JSON.stringify({ withdrawn_at: nowIso })),
    ]);
  } catch {
    await c.env.DB.prepare("UPDATE posts SET status = 'archived', updated_at = ? WHERE id = ?").bind(nowIso, id).run();
  }
  await syncEntityToFts5(c.env.DB, {
    entityType: 'post',
    entityId: id,
    slug: id,
    eligible: false,
    enTitle: '',
    enBody: '',
    knTitle: '',
    knBody: '',
  });
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/notices?msg=Notice+withdrawn+(public+URL+now+returns+410)', 302);
});

adminRoutes.post('/notices/:id/reconfirm', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  const nowIso = new Date().toISOString();
  const nextReview = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE posts SET review_at = ?, version = COALESCE(version, 1) + 1, updated_at = ? WHERE id = ?',
      ).bind(nextReview, nowIso, id),
      c.env.DB.prepare(
        'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'RECONFIRM_NOTICE', 'post', id, JSON.stringify({ review_at: nextReview })),
    ]);
  } catch {
    // Non-fatal if 0005 not applied
  }
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/notices?msg=Notice+reconfirmed+for+90+days', 302);
});

adminRoutes.post('/notices/:id/delete', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM search_index WHERE entity_id = ?').bind(id),
    c.env.DB.prepare(
      'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'DELETE_NOTICE', 'post', id, '{}'),
  ]);
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/notices?msg=Notice+deleted', 302);
});

adminRoutes.get('/notices/export.json', requirePermission('content:draft'), async (c) => {
  const rows = (
    await c.env.DB.prepare(
      `SELECT p.id, p.type, p.status, p.created_at, en.title AS en_title, en.excerpt AS en_desc, kn.title AS kn_title, kn.excerpt AS kn_desc
       FROM posts p
       LEFT JOIN posts_i18n en ON en.post_id = p.id AND en.lang = 'en'
       LEFT JOIN posts_i18n kn ON kn.post_id = p.id AND kn.lang = 'kn'
       ORDER BY p.created_at DESC`,
    ).all()
  ).results ?? [];
  c.header('Content-Disposition', 'attachment; filename="notices.json"');
  return c.json({ notices: rows });
});

// Keep legacy /admin/api/translate endpoint working for backwards compatibility
adminRoutes.post('/api/translate', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const body: { text?: string; csrf_token?: string } = await c.req.json<{ text?: string; csrf_token?: string }>().catch(() => ({}));
  if (!verifyCsrfToken(session.csrfToken, body.csrf_token ?? c.req.header('X-CSRF-Token'))) {
    return c.json({ error: 'Invalid CSRF token' }, 403);
  }
  const text = String(body.text ?? '').trim();
  if (!text) return c.json({ translated: '' });
  if (!c.env?.AI) return c.json({ translated: text, fallback: true });

  try {
    const out = (await c.env.AI.run('@cf/ai4bharat/indictrans2-en-indic-1B' as keyof AiModels, {
      text: text.slice(0, 1500),
      source_lang: 'eng_Latn',
      target_lang: 'kan_Knda',
    } as never)) as { translated_text?: string; response?: string };
    return c.json({ translated: (out?.translated_text ?? out?.response ?? text).trim() });
  } catch {
    return c.json({ translated: text, fallback: true });
  }
});

// ---------------------------------------------------------------------------
// 3. Photos & Videos (R2 Storage Meter + Bulk Upload + Vision AI + YouTube/MP4 + Consent)
// ---------------------------------------------------------------------------
adminRoutes.get('/media', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg');

  const albums = (
    await c.env.DB.prepare('SELECT id, slug, title_en FROM albums ORDER BY sort_order ASC, created_at DESC').all<{
      id: string;
      slug: string;
      title_en: string;
    }>()
  ).results ?? [];

  let items: Array<Record<string, unknown>> = [];
  let totalBytes = 0;
  try {
    items = (
      await c.env.DB.prepare(
        `SELECT m.id, m.kind, m.legacy_r2_key, m.youtube_id, m.mime_type, m.caption_en, m.caption_kn,
                m.consent_status, m.size_bytes, m.academic_year, m.created_at, a.title_en AS album_title
         FROM media m LEFT JOIN albums a ON a.id = m.album_id
         WHERE (m.legacy_r2_key IS NULL OR m.legacy_r2_key NOT LIKE 'faculty/%') AND m.id NOT LIKE 'med_fac_%'
         ORDER BY m.created_at DESC LIMIT 80`,
      ).all<Record<string, unknown>>()
    ).results ?? [];
    totalBytes = items.reduce((acc, r) => acc + Number(r.size_bytes ?? 0), 0);
  } catch {
    // Fallback if migration 0003 columns are not yet applied
    items = (
      await c.env.DB.prepare(
        `SELECT m.id, m.kind, m.legacy_r2_key, m.youtube_id, m.mime_type, m.caption_en, m.caption_kn,
                m.consent_status, m.created_at, a.title_en AS album_title
         FROM media m LEFT JOIN albums a ON a.id = m.album_id
         WHERE (m.legacy_r2_key IS NULL OR m.legacy_r2_key NOT LIKE 'faculty/%') AND m.id NOT LIKE 'med_fac_%'
         ORDER BY m.created_at DESC LIMIT 80`,
      ).all<Record<string, unknown>>()
    ).results ?? [];
  }

  // Also check live R2 bucket size if available
  let r2Count = items.filter((i) => Boolean(i.legacy_r2_key)).length;
  if (c.env?.MEDIA_BUCKET) {
    try {
      const listed = await c.env.MEDIA_BUCKET.list({ limit: 500 });
      r2Count = listed.objects.length;
      totalBytes = listed.objects.reduce((s, o) => s + o.size, 0);
    } catch {
      // Keep D1 estimate
    }
  }

  const pct = Math.min(100, Number(((totalBytes / R2_FREE_QUOTA_BYTES) * 100).toFixed(2)));
  const remainingPhotos = Math.max(0, Math.floor((R2_FREE_QUOTA_BYTES - totalBytes) / (200 * 1024)));

  return c.html(
    <AdminLayout title="Photos & Videos" session={session} activeNav="media">
      {msg && (
        <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* Cloudflare R2 Free-Tier Storage Meter (v1 Signature) */}
      <div class="p-4 sm:p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 mb-6">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div class="text-sm font-bold text-forest-900">Cloudflare R2 Free-Tier Storage (10 GB Free)</div>
          <div class="text-xs font-bold text-forest-800">
            {formatBytes(totalBytes)} / 10,240 MB ({pct}%)
          </div>
        </div>
        <svg viewBox="0 0 100 10" preserveAspectRatio="none" class="w-full h-2.5 rounded-full overflow-hidden border border-emerald-200 bg-white block" aria-hidden="true">
          <rect x="0" y="0" width="100" height="10" fill="#ffffff" />
          <rect x="0" y="0" width={Math.max(2, pct)} height="10" rx="5" fill="#14532d" />
        </svg>
        <div class="text-[11px] text-slate-600 mt-2">
          {r2Count} file(s) stored in Cloudflare R2 · ~{remainingPhotos.toLocaleString('en-IN')} compressed photos capacity remaining in free tier.
        </div>
      </div>

      {/* Dual Upload Cards: Bulk Photos (Left) + Video / YouTube (Right) */}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-8">
        {/* Bulk Upload Photos */}
        <form id="media-photo-form" class="p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="font-bold text-sm text-forest-900">Bulk Upload Photos (Auto-Compressed)</h2>
              <p class="text-[11px] text-slate-500 mt-0.5">JPEG / PNG / WebP · auto-compressed in browser before R2 upload</p>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold shrink-0">
              ~200 KB/photo
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              id="photo-album"
              name="album"
              list="album-suggestions"
              value={albums[0]?.title_en ?? 'Rajatha Jnana Sambhrama (2026)'}
              placeholder="Album Name"
              class="border border-slate-200 rounded-xl px-3 py-2 text-xs"
            />
            <datalist id="album-suggestions">
              {albums.map((a) => (
                <option value={a.title_en} />
              ))}
              <option value="Rajatha Jnana Sambhrama (2026)" />
              <option value="Campus Life & Sports" />
              <option value="PU College & Labs" />
            </datalist>
            <select id="photo-year" name="academic_year" class="border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
              <option value="2026-27">2026-27</option>
              <option value="2025-26">2025-26</option>
              <option value="2024-25">2024-25</option>
            </select>
          </div>

          <input
            id="photo-files"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            class="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-forest-900 hover:file:bg-emerald-100"
          />

          <div class="flex items-center justify-between gap-2 pt-1">
            <span class="text-xs font-semibold text-slate-700">Captions (EN &amp; ಕನ್ನಡ)</span>
            <button
              id="ai-vision-caption-btn"
              type="button"
              class="px-3 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-semibold cursor-pointer"
            >
              ✨ Suggest Bilingual Caption (Vision AI)
            </button>
          </div>

          <input
            id="photo-caption-en"
            name="caption_en"
            placeholder="Caption or Event Prefix (optional for bulk — auto-numbers)"
            class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
          />
          <input
            id="photo-caption-kn"
            name="caption_kn"
            placeholder="Kannada Caption (optional)"
            class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
          />

          <div>
            <label for="photo-consent" class="block text-[11px] font-semibold text-slate-700 mb-1">Student Minor Consent Status *</label>
            <select id="photo-consent" name="consent_status" required class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
              <option value="" selected disabled>— Select consent status (required) —</option>
              <option value="not_required">Not required (campus / crowd / official event)</option>
              <option value="obtained">Guardian consent obtained ✓ (signed form on file)</option>
              <option value="pending">Pending consent (hidden from public gallery)</option>
            </select>
            <p class="text-[10px] text-slate-500 mt-1">Choose "Guardian consent obtained" only when a signed consent form is on file.</p>
          </div>

          <button
            id="photo-upload-btn"
            type="submit"
            class="w-full py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Compress &amp; Publish Photo(s)
          </button>
          <div id="photo-upload-status" class="text-xs text-forest-800 hidden" />
        </form>

        {/* Add Video (YouTube Recommended or MP4/WebM) */}
        <form id="media-video-form" class="p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="font-bold text-sm text-forest-900">Add Video / Livestream (YouTube Recommended)</h2>
              <p class="text-[11px] text-slate-500 mt-0.5">Paste a YouTube video or livestream link, or upload a short clip</p>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 text-[10px] font-bold shrink-0">
              0 MB R2
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              id="video-album"
              name="album"
              list="album-suggestions"
              value={albums[0]?.title_en ?? 'Rajatha Jnana Sambhrama (2026)'}
              placeholder="Album Name"
              class="border border-slate-200 rounded-xl px-3 py-2 text-xs"
            />
            <select id="video-year" name="academic_year" class="border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
              <option value="2026-27">2026-27</option>
              <option value="2025-26">2025-26</option>
              <option value="2024-25">2024-25</option>
            </select>
          </div>

          <input
            id="video-youtube-url"
            name="youtube_url"
            type="url"
            placeholder="YouTube URL (best for free tier: https://youtu.be/... or /live/...)"
            class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
          />

          <div class="text-center text-[11px] text-slate-400">— or upload a short MP4/WebM clip (max 50 MB) —</div>

          <input
            id="video-file"
            type="file"
            accept="video/mp4,video/webm"
            class="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-900 hover:file:bg-amber-100"
          />

          <input
            id="video-caption-en"
            name="caption_en"
            placeholder="English Video Title"
            class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
          />
          <input
            id="video-caption-kn"
            name="caption_kn"
            placeholder="Kannada Video Title (optional)"
            class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
          />

          <button
            id="video-upload-btn"
            type="submit"
            class="w-full py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-forest-950 text-xs font-bold transition-colors cursor-pointer"
          >
            Publish Video to Gallery
          </button>
          <div id="video-upload-status" class="text-xs text-forest-800 hidden" />
        </form>
      </div>

      {/* Published Gallery Items + Search & Filter Toolbar */}
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 class="font-bold text-sm text-slate-800">
          Gallery Items (<span data-list-count="media">{items.length}</span>)
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="search"
            data-list-search="media"
            placeholder="Search captions or albums..."
            class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white w-48"
          />
          <select data-list-filter="media" data-filter-key="kind" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Types</option>
            <option value="photo">Photos</option>
            <option value="video">Videos / YouTube</option>
          </select>
          <select data-list-filter="media" data-filter-key="consent" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Consent</option>
            <option value="not_required">Not required</option>
            <option value="obtained">Consent obtained ✓</option>
            <option value="pending">Pending (hidden)</option>
            <option value="withdrawn">Withdrawn (hidden)</option>
          </select>
          <a href="/admin/media/export.json" class="text-xs font-semibold text-forest-800 hover:underline pl-1">
            Download JSON
          </a>
        </div>
      </div>

      {items.length === 0 ? (
        <div class="p-8 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
          No gallery items uploaded yet. Upload compressed photos or paste a YouTube event/livestream link above.
        </div>
      ) : (
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" data-list-container="media">
          {items.map((item) => {
            const id = String(item.id);
            const kind = String(item.kind ?? 'image');
            const mime = String(item.mime_type ?? '');
            const r2Key = String(item.legacy_r2_key ?? '');
            const ytId = String(item.youtube_id ?? '');
            const consent = String(item.consent_status ?? 'not_required');
            const isVideo = kind === 'youtube' || mime.startsWith('video/');
            return (
              <div
                data-list-item="media"
                data-search-text={`${item.caption_en || ''} ${item.caption_kn || ''} ${item.album_title || ''} ${item.academic_year || ''}`.toLowerCase()}
                data-kind={isVideo ? 'video' : 'photo'}
                data-consent={consent}
                class="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div class="aspect-video bg-slate-100 relative overflow-hidden flex items-center justify-center">
                  {kind === 'youtube' && ytId ? (
                    <img
                      src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`}
                      alt={String(item.caption_en || 'YouTube Video')}
                      loading="lazy"
                      class="w-full h-full object-cover"
                    />
                  ) : r2Key && !isVideo ? (
                    <img
                      src={`/api/media/${r2Key}`}
                      alt={String(item.caption_en || 'Campus Photo')}
                      loading="lazy"
                      class="w-full h-full object-cover"
                    />
                  ) : (
                    <span class="text-xs font-semibold text-slate-500">🎬 Video Clip ({mime || 'MP4'})</span>
                  )}
                  <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/70 text-white uppercase">
                    {kind === 'youtube' ? 'YouTube' : isVideo ? 'Video' : 'Photo'}
                  </span>
                  <span
                    class={
                      consent === 'pending' || consent === 'withdrawn'
                        ? 'absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white'
                        : 'absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-700 text-white'
                    }
                  >
                    {formatConsentBadge(consent)}
                  </span>
                </div>
                <div class="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div>
                    <div class="text-xs font-semibold text-slate-900 line-clamp-2">
                      {String(item.caption_en || 'Untitled Media')}
                    </div>
                    {item.caption_kn ? (
                      <div class="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{String(item.caption_kn)}</div>
                    ) : (
                      <span class="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                        ⚠ KN caption missing
                      </span>
                    )}
                    <div class="text-[10px] text-slate-400 mt-1">
                      {String(item.album_title || 'General')} · {String(item.academic_year || '2026-27')}
                    </div>
                  </div>
                  <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <form method="post" action={`/admin/media/${id}/consent`} class="flex items-center gap-1.5 m-0">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <select name="consent_status" aria-label="Consent status" class="border border-slate-200 rounded-lg px-2 py-1 text-[11px] bg-white">
                        <option value="not_required" selected={consent === 'not_required'}>Not required</option>
                        <option value="obtained" selected={consent === 'obtained'}>Consent obtained ✓</option>
                        <option value="pending" selected={consent === 'pending'}>Pending (hidden)</option>
                        <option value="withdrawn" selected={consent === 'withdrawn'}>Withdrawn (hidden)</option>
                      </select>
                      <button type="submit" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer">
                        Save
                      </button>
                    </form>
                    <form method="post" action={`/admin/media/${id}/delete`} class="m-0">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <button
                        type="submit"
                        data-confirm="Permanently delete this media item from R2 and gallery?"
                        class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    </form>
                  </div>
                  <details class="text-[11px] pt-1">
                    <summary class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-forest-50 hover:bg-forest-100 border border-forest-200 cursor-pointer font-semibold text-forest-900 select-none">
                      ✎ Edit Captions
                    </summary>
                    <form method="post" action={`/admin/media/${id}/edit`} class="mt-2 space-y-1.5">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <input name="caption_en" aria-label="English caption" value={String(item.caption_en || '')} placeholder="English caption" class="w-full border border-slate-200 rounded-lg px-2.5 py-1 text-[11px]" />
                      <input name="caption_kn" aria-label="Kannada caption" value={String(item.caption_kn || '')} placeholder="Kannada caption" class="w-full border border-slate-200 rounded-lg px-2.5 py-1 text-[11px]" />
                      <div class="flex items-center gap-1.5">
                        <button type="submit" class="px-2.5 py-1 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-[11px] font-semibold cursor-pointer">
                          Save Captions
                        </button>
                        <button type="button" data-close-details="1" class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer">
                          Cancel
                        </button>
                      </div>
                    </form>
                  </details>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AdminLayout>,
  );
});

async function ensureAlbum(db: D1Database, albumTitle: string): Promise<string> {
  const cleanTitle = albumTitle.trim() || 'Campus Gallery';
  const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'campus-gallery';
  const existing = await db.prepare('SELECT id FROM albums WHERE slug = ?').bind(slug).first<{ id: string }>();
  if (existing) return existing.id;
  const id = `alb_${crypto.randomUUID().slice(0, 12)}`;
  await db
    .prepare('INSERT INTO albums (id, slug, title_en, title_kn) VALUES (?, ?, ?, ?)')
    .bind(id, slug, cleanTitle, cleanTitle)
    .run();
  return id;
}

adminRoutes.post('/api/media/upload', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  const csrf = String(form.csrf_token ?? c.req.header('X-CSRF-Token') ?? '');
  if (!verifyCsrfToken(session.csrfToken, csrf)) {
    return c.json({ error: 'Invalid CSRF token' }, 403);
  }
  const file = form.file;
  if (!(file instanceof File)) {
    return c.json({ error: 'No file provided.' }, 400);
  }
  if (!c.env?.MEDIA_BUCKET) {
    return c.json({ error: 'R2 MEDIA_BUCKET is not bound in this environment.' }, 503);
  }

  const isVideo = file.type === 'video/mp4' || file.type === 'video/webm';
  const bytes = new Uint8Array(await file.arrayBuffer());

  let mimeType = file.type;
  let ext = 'jpg';
  if (isVideo) {
    if (bytes.byteLength > MAX_VIDEO_BYTES) {
      return c.json({ error: 'Video exceeds 50 MB limit. Use a YouTube link for longer videos.' }, 413);
    }
    ext = file.type === 'video/webm' ? 'webm' : 'mp4';
  } else {
    const check = validateUploadBytes(bytes, file.name);
    if (!check.ok || !check.mime || check.mime === 'application/pdf') {
      return c.json({ error: check.reason ?? 'Invalid image file.' }, 400);
    }
    mimeType = check.mime;
    ext = check.mime === 'image/png' ? 'png' : check.mime === 'image/webp' ? 'webp' : 'jpg';
  }

  const year = String(form.academic_year ?? '2026-27').replace(/[^0-9-]/g, '') || '2026-27';
  const albumTitle = String(form.album ?? 'Campus Gallery');
  const captionEn = String(form.caption_en ?? '').trim() || file.name.replace(/\.[^.]+$/, '');
  const captionKn = String(form.caption_kn ?? '').trim() || captionEn;
  const consent = ['not_required', 'obtained', 'pending', 'withdrawn'].includes(String(form.consent_status))
    ? String(form.consent_status)
    : 'not_required';

  const id = `med_${crypto.randomUUID().slice(0, 14)}`;
  const r2Key = `${isVideo ? 'videos' : 'photos'}/${year}/${id}.${ext}`;
  await c.env.MEDIA_BUCKET.put(r2Key, bytes, { httpMetadata: { contentType: mimeType } });

  const albumId = await ensureAlbum(c.env.DB, albumTitle);
  const kind = isVideo ? 'document' : 'image';

  try {
    await c.env.DB.prepare(
      `INSERT INTO media (id, album_id, kind, legacy_r2_key, mime_type, alt_en, alt_kn, caption_en, caption_kn, consent_status, size_bytes, academic_year)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, albumId, kind, r2Key, mimeType, captionEn, captionKn, captionEn, captionKn, consent, bytes.byteLength, year)
      .run();
  } catch {
    await c.env.DB.prepare(
      `INSERT INTO media (id, album_id, kind, legacy_r2_key, mime_type, alt_en, alt_kn, caption_en, caption_kn, consent_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, albumId, kind, r2Key, mimeType, captionEn, captionKn, captionEn, captionKn, consent)
      .run();
  }

  await c.env.DB.prepare(
    'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(`aud_${crypto.randomUUID()}`, session.userId, isVideo ? 'UPLOAD_VIDEO' : 'UPLOAD_PHOTO', 'media', id, JSON.stringify({ r2Key, size: bytes.byteLength }))
    .run();
  await bumpContentVersion(c.env.DB);

  return c.json({ ok: true, id, r2Key, url: `/api/media/${r2Key}`, sizeBytes: bytes.byteLength }, 201);
});

adminRoutes.post('/api/media/youtube', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const body: Record<string, string> = await c.req.json<Record<string, string>>().catch(() => ({} as Record<string, string>));
  if (!verifyCsrfToken(session.csrfToken, body.csrf_token ?? c.req.header('X-CSRF-Token'))) {
    return c.json({ error: 'Invalid CSRF token' }, 403);
  }
  const ytId = parseYouTubeId(body.youtube_url ?? '');
  if (!ytId) {
    return c.json({ error: 'Please paste a valid YouTube video or livestream URL (youtu.be or youtube.com).' }, 400);
  }

  const year = String(body.academic_year ?? '2026-27').replace(/[^0-9-]/g, '') || '2026-27';
  const albumId = await ensureAlbum(c.env.DB, body.album ?? 'Event Videos & Livestreams');
  const captionEn = String(body.caption_en ?? '').trim() || 'Campus Event Video';
  const captionKn = String(body.caption_kn ?? '').trim() || captionEn;
  const id = `med_${crypto.randomUUID().slice(0, 14)}`;

  try {
    await c.env.DB.prepare(
      `INSERT INTO media (id, album_id, kind, youtube_id, alt_en, alt_kn, caption_en, caption_kn, consent_status, size_bytes, academic_year)
       VALUES (?, ?, 'youtube', ?, ?, ?, ?, ?, 'not_required', 0, ?)`,
    )
      .bind(id, albumId, ytId, captionEn, captionKn, captionEn, captionKn, year)
      .run();
  } catch {
    await c.env.DB.prepare(
      `INSERT INTO media (id, album_id, kind, youtube_id, alt_en, alt_kn, caption_en, caption_kn, consent_status)
       VALUES (?, ?, 'youtube', ?, ?, ?, ?, ?, 'not_required')`,
    )
      .bind(id, albumId, ytId, captionEn, captionKn, captionEn, captionKn)
      .run();
  }

  await c.env.DB.prepare(
    'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(`aud_${crypto.randomUUID()}`, session.userId, 'ADD_YOUTUBE_VIDEO', 'media', id, JSON.stringify({ ytId }))
    .run();
  await bumpContentVersion(c.env.DB);

  return c.json({ ok: true, id, youtubeId: ytId }, 201);
});

adminRoutes.post('/media/:id/edit', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = c.req.param('id');
  const captionEn = String(form.caption_en ?? '').trim();
  const captionKn = String(form.caption_kn ?? '').trim() || captionEn;
  await c.env.DB.prepare('UPDATE media SET caption_en = ?, caption_kn = ? WHERE id = ?')
    .bind(captionEn, captionKn, id)
    .run();
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/media?msg=Media+captions+updated', 302);
});

adminRoutes.post('/media/:id/consent', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  const status = String(form.consent_status ?? 'not_required');
  if (!['not_required', 'obtained', 'pending', 'withdrawn'].includes(status)) {
    return c.text('Invalid consent status', 400);
  }
  await c.env.DB.prepare('UPDATE media SET consent_status = ? WHERE id = ?').bind(status, id).run();
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/media?msg=Consent+status+updated', 302);
});

adminRoutes.post('/media/:id/delete', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT legacy_r2_key FROM media WHERE id = ?')
    .bind(id)
    .first<{ legacy_r2_key: string | null }>();
  if (existing?.legacy_r2_key && c.env?.MEDIA_BUCKET) {
    await c.env.MEDIA_BUCKET.delete(existing.legacy_r2_key).catch(() => {});
  }
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id),
    c.env.DB.prepare(
      'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'DELETE_MEDIA', 'media', id, '{}'),
  ]);
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/media?msg=Media+item+deleted', 302);
});

adminRoutes.get('/media/export.json', requirePermission('content:draft'), async (c) => {
  const rows = (await c.env.DB.prepare("SELECT * FROM media WHERE (legacy_r2_key IS NULL OR legacy_r2_key NOT LIKE 'faculty/%') AND id NOT LIKE 'med_fac_%' ORDER BY created_at DESC").all()).results ?? [];
  c.header('Content-Disposition', 'attachment; filename="gallery.json"');
  return c.json({ gallery: rows });
});

// ---------------------------------------------------------------------------
// 4. Poster Studio
// ---------------------------------------------------------------------------
adminRoutes.get('/poster-studio', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  let r2Photos: Array<{ id: string; key: string; caption: string }> = [];
  try {
    const res = await c.env.DB.prepare(
      `SELECT id, legacy_r2_key, caption_en FROM media
       WHERE kind = 'image' AND legacy_r2_key IS NOT NULL AND legacy_r2_key NOT LIKE 'faculty/%' AND id NOT LIKE 'med_fac_%' AND consent_status IN ('not_required', 'obtained')
       ORDER BY created_at DESC LIMIT 12`,
    ).all<{ id: string; legacy_r2_key: string; caption_en: string }>();
    r2Photos = (res.results ?? [])
      .filter((r) => Boolean(r.legacy_r2_key))
      .map((r) => ({
        id: r.id,
        key: r.legacy_r2_key,
        caption: (r.caption_en || 'Gallery Photo').slice(0, 48),
      }));
  } catch {
    // Optional in local tests
  }

  return c.html(
    <AdminLayout title="Poster Studio" session={session} activeNav="poster">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Bilingual Poster Studio 2.0</h1>
          <p class="text-xs text-slate-600 mt-0.5">
            Design share-ready WhatsApp &amp; Instagram posters with real campus photos, school crest lockup, highlight cards, and 1-click AI Kannada translation.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="ps-preset" class="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white text-forest-900">
            <option value="">Load Quick Preset…</option>
            <option value="admissions_en">Admissions 2026–27 (English)</option>
            <option value="admissions_kn">ಪ್ರವೇಶಾತಿ 2026–27 (ಕನ್ನಡ)</option>
            <option value="silver_jubilee">Silver Jubilee / Event Invitation</option>
            <option value="results_pride">100% SSLC &amp; II PUC Results Pride</option>
            <option value="navachetana">Navachetana Free Special Education</option>
          </select>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div class="lg:col-span-5 p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5 shadow-sm">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="ps-template" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Design Template</label>
              <select id="ps-template" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-white">
                <option value="admissions">Photo Hero (Admissions / Campaign)</option>
                <option value="event">Ceremonial Invitation (Events)</option>
                <option value="achievement">Gold Sunburst (Results / Awards)</option>
                <option value="notice">Clean Ivory Card (WhatsApp Circular)</option>
              </select>
            </div>
            <div>
              <label for="ps-format" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Format Size</label>
              <select id="ps-format" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-white">
                <option value="square">Instagram / WhatsApp (1080×1080)</option>
                <option value="story">Status / Story (1080×1920)</option>
                <option value="landscape">Banner / Facebook (1200×630)</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="ps-photo" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Background Photo</label>
              <select id="ps-photo" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
                <option value="/assets/images/campus_hero.jpg" selected>Campus Building (Default)</option>
                <option value="/assets/images/puc_campus_banner.jpg">PU College Campus</option>
                <option value="/assets/images/silver_jubilee_banner.jpg">Silver Jubilee Celebration</option>
                <option value="/assets/images/navachetana_group.jpg">Navachetana Special School</option>
                <option value="">None (Pure Forest Gradient)</option>
                {r2Photos.map((ph) => (
                  <option value={`/media/${ph.key}`}>Gallery: {ph.caption}</option>
                ))}
              </select>
            </div>
            <div>
              <label for="ps-photo-upload" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Or Upload Photo</label>
              <input id="ps-photo-upload" type="file" accept="image/*" class="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-forest-900 hover:file:bg-emerald-100" />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              <label for="ps-scrim">Photo Overlay Darkness</label>
              <span id="ps-scrim-val">55%</span>
            </div>
            <input id="ps-scrim" type="range" min="20" max="85" value="55" class="w-full accent-forest-800" />
          </div>

          <div>
            <label for="ps-subtitle" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Top Badge / Kicker</label>
            <input id="ps-subtitle" type="text" value="Pre-KG to PUC · Koppa" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>

          <div>
            <label for="ps-title" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Main Headline</label>
            <input id="ps-title" type="text" value="Admissions Open 2026–27" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm font-semibold" />
          </div>

          <div>
            <label for="ps-body" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Description</label>
            <textarea id="ps-body" rows={3} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm">Guided by Vidya Bharati Panchamukhi Shikshana. Integrated NEET, JEE, K-CET &amp; CA/CS coaching in Science (PCMB/PCMC) &amp; Commerce (EBCA).</textarea>
          </div>

          <div>
            <label for="ps-highlights" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">3 Highlight Pills (comma-separated)</label>
            <input id="ps-highlights" type="text" value="12-Yr 100% SSLC, 100% II PUC Pass, Free Mid-Day Meals" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs" />
          </div>

          <div>
            <label for="ps-cta" class="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Bottom Call-to-Action Pill</label>
            <input id="ps-cta" type="text" value="Apply Now · Visit Campus" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs" />
          </div>

          <div class="pt-1 flex flex-wrap gap-2">
            <button
              id="ps-download"
              type="button"
              class="px-4 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              ⬇ Download High-Res PNG
            </button>
            <button
              id="ps-ai-translate"
              type="button"
              class="px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
            >
              ✨ Translate to ಕನ್ನಡ (AI)
            </button>
            <button
              id="ps-copy-caption"
              type="button"
              class="px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-forest-900 text-xs font-bold cursor-pointer"
            >
              📋 Copy WhatsApp Caption
            </button>
          </div>
          <p id="ps-ai-status" class="hidden text-xs text-forest-800 font-medium" />
        </div>

        <div class="lg:col-span-7 p-4 sm:p-6 rounded-2xl border border-slate-200 bg-slate-100/80 flex flex-col items-center justify-center">
          <canvas id="ps-canvas" width={1080} height={1080} class="w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 bg-forest-950" />
          <p class="text-[11px] text-slate-500 mt-3 text-center">
            Rendered at full native resolution (1080×1080 / 1080×1920 / 1200×630) directly in your browser — crisp for WhatsApp &amp; Instagram.
          </p>
        </div>
      </div>
      <script src="/assets/js/poster-studio.js" defer />
    </AdminLayout>,
  );
});
