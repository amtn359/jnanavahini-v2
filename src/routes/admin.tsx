import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { requirePermission } from '../middleware/require-role';
import { verifyPassword } from '../lib/auth/password';
import { decryptTotpSecret, requiresMfa, verifyTotpCode } from '../lib/auth/totp';
import {
  buildSessionCookie,
  createSession,
  revokeOtherUserSessions,
  revokeSession,
} from '../lib/auth/sessions';
import { checkLoginLock, clearLoginFailures, recordLoginFailure } from '../middleware/turnstile';
import { verifyCsrfToken } from '../middleware/csrf';
import { hasPermission } from '../lib/auth/rbac';
import { sanitizeHtml } from '../lib/sanitize';
import { bumpContentVersion, savePostRevision } from '../lib/content';
import { normalizeKannadaGlossary } from '../config/glossary';
import { AI_MODELS } from '../config/models';
import { SITE_CONFIG, type StaffRole } from '../config/site';
import { AdminLayout } from '../views/AdminLayout';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

adminRoutes.get('/login', (c) => {
  const err = c.req.query('error') ?? '';
  return c.html(
    <AdminLayout title="Staff Sign In" session={null}>
      <div class="w-full max-w-md bg-white p-7 sm:p-8 rounded-2xl border border-slate-200 shadow-lg">
        <div class="flex flex-col items-center text-center mb-6">
          <div class="w-12 h-12 rounded-2xl bg-forest-50 border border-forest-200 text-forest-800 flex items-center justify-center mb-3">
            <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Jnanavahini Staff Login</h1>
          <p class="text-xs text-slate-500 mt-1">Authorized Staff Sign In • Jnanavahini Institutions, Koppa</p>
        </div>

        {err ? <p class="bg-red-50 border border-red-200 text-red-700 text-xs font-medium p-3 rounded-xl mb-4">{err}</p> : null}

        <form method="post" action="/admin/login" class="space-y-4">
          <div>
            <label for="email" class="block text-xs font-semibold text-slate-700 mb-1">Staff Email</label>
            <input id="email" name="email" type="email" required placeholder="name@jnanavahinikoppa.in" class="w-full border border-slate-300 focus:border-forest-700 rounded-xl px-3.5 py-2.5 text-sm" />
          </div>
          <div>
            <label for="password" class="block text-xs font-semibold text-slate-700 mb-1">Password</label>
            <input id="password" name="password" type="password" required minlength={12} class="w-full border border-slate-300 focus:border-forest-700 rounded-xl px-3.5 py-2.5 text-sm" />
          </div>
          <div>
            <label for="totp" class="block text-xs font-semibold text-slate-700 mb-1">Authenticator Code (Required for Owner/Admin)</label>
            <input id="totp" name="totp" inputmode="numeric" pattern="[0-9]{6}" placeholder="6-digit code" class="w-full border border-slate-300 focus:border-forest-700 rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-widest" />
          </div>
          <button type="submit" class="w-full bg-forest-900 hover:bg-forest-800 text-white font-bold py-2.5 rounded-xl text-sm shadow-sm transition-colors cursor-pointer">
            Sign In to Staff Panel
          </button>
        </form>

        <div class="mt-5 pt-4 border-t border-slate-100 text-[11px] text-slate-500 text-center">
          Protected by PBKDF2-SHA256 verification, 5-attempt rate lockout &amp; TOTP MFA.
        </div>
      </div>
    </AdminLayout>,
  );
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12),
  totp: z.string().optional(),
});

adminRoutes.post('/login', async (c) => {
  const db = c.env?.DB;
  if (!db) return c.text('Database unavailable', 503);

  const form = await c.req.parseBody();
  const parsed = LoginSchema.safeParse({
    email: String(form.email ?? '').trim().toLowerCase(),
    password: String(form.password ?? ''),
    totp: form.totp ? String(form.totp).trim() : undefined,
  });
  if (!parsed.success) {
    return c.redirect('/admin/login?error=Invalid+credentials+format', 302);
  }

  const lockKey = `login:${parsed.data.email}`;
  const lock = await checkLoginLock(db, lockKey);
  if (lock.locked) {
    return c.redirect(`/admin/login?error=Account+locked.+Try+again+in+${lock.retryAfterSec}s`, 302);
  }

  const user = await db
    .prepare('SELECT id, email, role, password_hash, totp_secret_enc, totp_enabled, is_active FROM users WHERE email = ?')
    .bind(parsed.data.email)
    .first<Record<string, unknown>>();

  if (!user || Number(user.is_active) !== 1) {
    await recordLoginFailure(db, lockKey);
    return c.redirect('/admin/login?error=Invalid+email+or+password', 302);
  }

  const ok = await verifyPassword(parsed.data.password, String(user.password_hash), c.env.SESSION_PEPPER);
  if (!ok) {
    await recordLoginFailure(db, lockKey);
    return c.redirect('/admin/login?error=Invalid+email+or+password', 302);
  }

  const role = user.role as StaffRole;
  const totpEnabled = Number(user.totp_enabled) === 1;
  let mfaVerified = false;

  if (requiresMfa(role) || totpEnabled) {
    if (!user.totp_secret_enc || !parsed.data.totp) {
      return c.redirect('/admin/login?error=6-digit+TOTP+code+required+for+this+account', 302);
    }
    const secret = await decryptTotpSecret(String(user.totp_secret_enc), c.env.TOTP_ENC_KEY);
    const validTotp = await verifyTotpCode(secret, parsed.data.totp);
    if (!validTotp) {
      await recordLoginFailure(db, lockKey);
      return c.redirect('/admin/login?error=Invalid+TOTP+code', 302);
    }
    mfaVerified = true;
  }

  await clearLoginFailures(db, lockKey);
  const { rawToken } = await createSession(db, String(user.id), {
    mfaVerified,
    userAgent: c.req.header('User-Agent') ?? undefined,
  });

  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie(rawToken, isHttps));
  return c.redirect('/admin/', 302);
});

adminRoutes.post('/logout', async (c) => {
  const session = c.get('session');
  const form = await c.req.parseBody();
  if (session && verifyCsrfToken(session.csrfToken, String(form._csrf ?? ''))) {
    await revokeSession(c.env.DB, session.tokenHash);
  }
  const isHttps = new URL(c.req.url).protocol === 'https:';
  c.header('Set-Cookie', buildSessionCookie('', isHttps, true));
  return c.redirect('/admin/login', 302);
});

adminRoutes.post('/sessions/revoke-others', async (c) => {
  const session = c.get('session');
  if (!session) return c.redirect('/admin/login', 302);
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form._csrf ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  await revokeOtherUserSessions(c.env.DB, session.userId, session.tokenHash);
  return c.redirect('/admin/?msg=Other+devices+signed+out', 302);
});

adminRoutes.get('/', async (c) => {
  const session = c.get('session');
  if (!session) return c.redirect('/admin/login', 302);

  const db = c.env.DB;
  const leadsCount = (await db.prepare('SELECT COUNT(*) AS n FROM leads').first<{ n: number }>())?.n ?? 0;
  const alumniCount = (await db.prepare('SELECT COUNT(*) AS n FROM alumni_records').first<{ n: number }>())?.n ?? 0;
  const noticesCount = (await db.prepare("SELECT COUNT(*) AS n FROM posts WHERE status = 'published'").first<{ n: number }>())?.n ?? 0;
  const eventsCount = (await db.prepare("SELECT COUNT(*) AS n FROM events WHERE status = 'published'").first<{ n: number }>())?.n ?? 0;
  const pendingMedia = (await db.prepare("SELECT COUNT(*) AS n FROM media WHERE consent_status = 'pending'").first<{ n: number }>())?.n ?? 0;

  let recentLogs: Array<Record<string, string>> = [];
  try {
    recentLogs =
      (
        await db
          .prepare('SELECT action, actor_id, entity_type, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 8')
          .all<Record<string, string>>()
      ).results ?? [];
  } catch {
    recentLogs = [];
  }

  const msg = c.req.query('msg') ?? '';

  return c.html(
    <AdminLayout title="Campus Overview" session={session} activePath="/admin/">
      <div class="space-y-7">
        <div>
          <h1 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900">Campus Overview</h1>
          <p class="text-xs sm:text-sm text-slate-500 mt-1">
            Welcome, {session.user.fullName} — Live figures from Cloudflare D1. Use any shortcut below to manage website content.
          </p>
        </div>

        {msg ? <div class="bg-forest-50 border border-forest-200 text-forest-900 text-xs font-semibold px-4 py-2.5 rounded-xl">{msg}</div> : null}

        {/* 6-Card Color-Tinted KPI Strip matching v1 */}
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <div class="bg-forest-50 rounded-2xl p-4 border border-forest-200/80">
            <div class="text-[11px] font-semibold text-forest-800">Students</div>
            <div class="font-heading text-2xl font-extrabold text-forest-900 mt-1">742+</div>
          </div>
          <div class="bg-forest-50 rounded-2xl p-4 border border-forest-200/80">
            <div class="text-[11px] font-semibold text-forest-800">Staff</div>
            <div class="font-heading text-2xl font-extrabold text-forest-900 mt-1">50</div>
          </div>
          <div class="bg-white rounded-2xl p-4 border border-slate-200">
            <div class="text-[11px] font-semibold text-slate-500">Active Notices</div>
            <div class="font-heading text-2xl font-extrabold text-slate-900 mt-1">{noticesCount}</div>
          </div>
          <div class="bg-white rounded-2xl p-4 border border-slate-200">
            <div class="text-[11px] font-semibold text-slate-500">Events</div>
            <div class="font-heading text-2xl font-extrabold text-slate-900 mt-1">{eventsCount}</div>
          </div>
          <div class="bg-saffron-50 rounded-2xl p-4 border border-saffron-200">
            <div class="text-[11px] font-semibold text-saffron-700">Admissions</div>
            <div class="font-heading text-2xl font-extrabold text-saffron-700 mt-1">{leadsCount}</div>
          </div>
          <div class="bg-white rounded-2xl p-4 border border-slate-200">
            <div class="text-[11px] font-semibold text-slate-500">Alumni</div>
            <div class="font-heading text-2xl font-extrabold text-slate-900 mt-1">{alumniCount}</div>
          </div>
        </div>

        {/* Colored Quick Actions Bar matching v1 */}
        <div class="flex flex-wrap items-center gap-2.5">
          <a href="/admin/notices" class="inline-flex items-center gap-1.5 bg-forest-900 hover:bg-forest-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs transition-colors">
            Publish Notice (EN/KN)
          </a>
          <a href="/admin/leads" class="inline-flex items-center gap-1.5 bg-saffron-500 hover:bg-saffron-600 text-forest-950 text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs transition-colors">
            Review Admission Leads ({leadsCount})
          </a>
          <a href="/admin/alumni" class="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors">
            Alumni Directory ({alumniCount})
          </a>
          <a href="/admin/poster-studio" class="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors">
            Poster Studio v2
          </a>
          <a href="/admin/media" class="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors">
            Photo Consent ({pendingMedia} pending)
          </a>
        </div>

        {/* Recent Admin Activity Audit Log matching v1 */}
        <section>
          <h2 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-3">
            RECENT ADMIN ACTIVITY AUDIT LOG
          </h2>
          <div class="bg-slate-50/70 rounded-2xl border border-slate-200 p-4 space-y-2">
            {recentLogs.length > 0 ? (
              recentLogs.map((log) => (
                <div class="bg-white rounded-xl border border-slate-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-2.5">
                    <span class="px-2.5 py-0.5 rounded-md bg-forest-50 text-forest-800 font-bold uppercase tracking-wide text-[10px] border border-forest-200">
                      {log.action}
                    </span>
                    <span class="font-medium text-slate-800">{log.actor_id || session.user.email}</span>
                    {log.entity_type ? <span class="text-slate-400">· {log.entity_type}</span> : null}
                  </div>
                  <span class="font-mono text-[11px] text-slate-400">{log.created_at}</span>
                </div>
              ))
            ) : (
              <div class="bg-white rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs">
                <div class="flex items-center gap-2.5">
                  <span class="px-2.5 py-0.5 rounded-md bg-forest-50 text-forest-800 font-bold uppercase tracking-wide text-[10px] border border-forest-200">
                    SESSION_ACTIVE
                  </span>
                  <span class="font-medium text-slate-800">{session.user.email} — Role: {session.user.role}</span>
                </div>
                <span class="text-[11px] text-slate-400">Active now</span>
              </div>
            )}
          </div>
        </section>

        <div class="pt-2 border-t border-slate-100 flex items-center justify-between">
          <form method="post" action="/admin/sessions/revoke-others">
            <input type="hidden" name="_csrf" value={session.csrfToken} />
            <button type="submit" class="border border-slate-300 hover:border-red-300 hover:bg-red-50 hover:text-red-700 text-slate-700 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer">
              Sign out other devices
            </button>
          </form>
        </div>
      </div>
    </AdminLayout>,
  );
});

adminRoutes.get('/notices', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const posts =
    (
      await c.env.DB.prepare(
        `SELECT p.id, p.slug, p.status, p.publish_at, p.expire_at, pi.title
         FROM posts p
         LEFT JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = 'en'
         ORDER BY p.created_at DESC LIMIT 25`,
      ).all<Record<string, string>>()
    ).results ?? [];

  return c.html(
    <AdminLayout title="Notices (EN / KN)" session={session} activePath="/admin/notices">
      <div class="space-y-6">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Notice Board (Bilingual EN / ಕನ್ನಡ)</h1>
          <p class="text-xs text-slate-500 mt-1">Create and publish school circulars side-by-side in English and Kannada.</p>
        </div>

        <form method="post" action="/admin/notices" class="bg-slate-50/70 p-6 rounded-2xl border border-slate-200 space-y-4">
          <input type="hidden" name="_csrf" value={session.csrfToken} />
          <div class="grid md:grid-cols-2 gap-4">
            <div>
              <label for="title_en" class="block text-xs font-semibold text-slate-700 mb-1">English Title</label>
              <input id="title_en" name="title_en" required class="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label for="title_kn" class="block text-xs font-semibold text-slate-700 mb-1">Kannada Title (ಕನ್ನಡ ಶೀರ್ಷಿಕೆ)</label>
              <input id="title_kn" name="title_kn" class="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm" />
            </div>
          </div>
          <div class="grid md:grid-cols-2 gap-4">
            <div>
              <label for="body_en" class="block text-xs font-semibold text-slate-700 mb-1">English Body</label>
              <textarea id="body_en" name="body_en" rows={4} required class="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label for="body_kn" class="block text-xs font-semibold text-slate-700 mb-1">Kannada Body (ಕನ್ನಡ ವಿವರ)</label>
              <textarea id="body_kn" name="body_kn" rows={4} class="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm" />
            </div>
          </div>
          <div class="grid md:grid-cols-3 gap-4">
            <div>
              <label for="publish_at" class="block text-xs font-semibold text-slate-700 mb-1">Schedule Publish (ISO / Optional)</label>
              <input id="publish_at" name="publish_at" placeholder="2026-12-10T09:00:00Z" class="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label for="expire_at" class="block text-xs font-semibold text-slate-700 mb-1">Auto-Expire (ISO / Optional)</label>
              <input id="expire_at" name="expire_at" placeholder="2026-12-31T18:00:00Z" class="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label for="action" class="block text-xs font-semibold text-slate-700 mb-1">Workflow</label>
              <select id="action" name="action" class="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm">
                <option value="publish">Publish Now (Simple Workflow)</option>
                <option value="draft">Save Draft / Schedule</option>
              </select>
            </div>
          </div>
          <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white font-bold px-6 py-2.5 rounded-xl text-sm shadow-xs cursor-pointer">
            Save &amp; Publish Notice
          </button>
        </form>

        <div>
          <h2 class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">Published &amp; Draft Notices</h2>
          <ul class="space-y-2.5">
            {posts.map((p) => (
              <li class="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-sm">
                <div>
                  <div class="font-bold text-forest-900">{p.title ?? p.slug}</div>
                  <div class="text-[11px] text-slate-500 mt-0.5">/{p.slug}</div>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-forest-50 text-forest-800 border border-forest-200 uppercase">
                  {p.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </AdminLayout>,
  );
});

const NoticeSchema = z.object({
  title_en: z.string().min(3).max(200),
  title_kn: z.string().max(240).optional(),
  body_en: z.string().min(3),
  body_kn: z.string().optional(),
  publish_at: z.string().optional(),
  expire_at: z.string().optional(),
  action: z.enum(['publish', 'draft']).default('publish'),
  _csrf: z.string(),
});

adminRoutes.post('/notices', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  const parsed = NoticeSchema.safeParse({
    title_en: String(form.title_en ?? '').trim(),
    title_kn: String(form.title_kn ?? '').trim(),
    body_en: String(form.body_en ?? ''),
    body_kn: String(form.body_kn ?? ''),
    publish_at: String(form.publish_at ?? '').trim() || undefined,
    expire_at: String(form.expire_at ?? '').trim() || undefined,
    action: form.action === 'draft' ? 'draft' : 'publish',
    _csrf: String(form._csrf ?? ''),
  });
  if (!parsed.success) return c.text('Invalid notice payload', 400);
  if (!verifyCsrfToken(session.csrfToken, parsed.data._csrf)) return c.text('Invalid CSRF token', 403);

  const canPublish = hasPermission(session.user.role, 'content:publish', SITE_CONFIG.workflow.simple_workflow);
  const status = parsed.data.action === 'publish' ? (canPublish ? 'published' : 'in_review') : 'draft';
  const postId = `post_${crypto.randomUUID().slice(0, 8)}`;
  const slug = `${parsed.data.title_en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50)}-${postId.slice(-4)}`;
  const cleanEn = sanitizeHtml(parsed.data.body_en);
  const cleanKn = sanitizeHtml(parsed.data.body_kn ?? '');
  const nowIso = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO posts (id, type, slug, status, publish_at, expire_at, author_id)
       VALUES (?, 'notice', ?, ?, ?, ?, ?)`,
    ).bind(postId, slug, status, parsed.data.publish_at ?? nowIso, parsed.data.expire_at ?? null, session.userId),
    c.env.DB.prepare(
      `INSERT INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status)
       VALUES (?, 'en', ?, ?, ?, 'original')`,
    ).bind(postId, parsed.data.title_en, cleanEn.slice(0, 180), cleanEn),
    c.env.DB.prepare(
      `INSERT INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status)
       VALUES (?, 'kn', ?, ?, ?, ?)`,
    ).bind(
      postId,
      parsed.data.title_kn || parsed.data.title_en,
      (cleanKn || cleanEn).slice(0, 180),
      cleanKn || cleanEn,
      parsed.data.title_kn ? 'reviewed' : 'machine',
    ),
    c.env.DB.prepare(
      `INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body)
       VALUES ('post', ?, 'en', ?, ?, ?, ?)`,
    ).bind(postId, slug, `/en/notices/${slug}`, parsed.data.title_en, cleanEn),
  ]);

  await savePostRevision(c.env.DB, postId, parsed.data, session.userId);
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/notices', 302);
});

adminRoutes.post('/api/translate', requirePermission('content:draft'), async (c) => {
  const body = (await c.req.json()) as { text?: string };
  const text = (body.text ?? '').trim();
  if (!text) return c.json({ error: 'Empty text' }, 400);
  if (!c.env.AI) return c.json({ translated: text, tr_status: 'machine' });

  const out = (await c.env.AI.run(AI_MODELS.translation as keyof AiModels, {
    text,
    source_lang: 'eng_Latn',
    target_lang: 'kan_Knda',
  } as never)) as { translated_text?: string };

  const normalized = normalizeKannadaGlossary(out?.translated_text ?? text);
  return c.json({ translated: normalized, tr_status: 'machine' });
});

adminRoutes.get('/media', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const items =
    (
      await c.env.DB.prepare(
        'SELECT id, kind, legacy_r2_key, caption_en, consent_status FROM media ORDER BY created_at DESC LIMIT 30',
      ).all<Record<string, string>>()
    ).results ?? [];

  return c.html(
    <AdminLayout title="Photos & Consent" session={session} activePath="/admin/media">
      <div class="space-y-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Media Library &amp; Student Photo Consent</h1>
          <p class="text-xs sm:text-sm text-slate-600 mt-1">
            Photos marked <strong>pending</strong> or <strong>withdrawn</strong> are blocked at the SQL query layer from appearing on any public page.
          </p>
        </div>
        <div class="grid md:grid-cols-3 gap-4">
          {items.map((m) => (
            <div class="bg-slate-50/70 p-4 rounded-xl border border-slate-200 text-sm">
              <p class="font-bold text-forest-900">{m.caption_en || m.id}</p>
              <p class="text-xs text-slate-600 mt-1.5">
                Consent:{' '}
                <span class="inline-block px-2 py-0.5 rounded-full bg-forest-50 text-forest-800 font-bold border border-forest-200">
                  {m.consent_status}
                </span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>,
  );
});

adminRoutes.get('/poster-studio', requirePermission('content:draft'), (c) => {
  const session = c.get('session')!;
  return c.html(
    <AdminLayout title="Poster Studio v2" session={session} activePath="/admin/poster-studio">
      <div class="space-y-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Poster Studio v2</h1>
          <p class="text-xs text-slate-500 mt-1">Generate crisp bilingual WhatsApp, Instagram, and Open Graph posters (1080×1080 · 1080×1920 · 1200×630).</p>
        </div>
        <div class="grid md:grid-cols-2 gap-6">
          <div class="bg-slate-50/70 p-5 rounded-2xl border border-slate-200 space-y-4">
            <div>
              <label for="ps-size" class="block text-xs font-semibold text-slate-700 mb-1">Format</label>
              <select id="ps-size" class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <option value="1080x1080">Square 1080×1080 (WhatsApp / Instagram)</option>
                <option value="1080x1920">Vertical 1080×1920 (Status / Reel)</option>
                <option value="1200x630">Share Card 1200×630 (Open Graph)</option>
              </select>
            </div>
            <div>
              <label for="ps-title" class="block text-xs font-semibold text-slate-700 mb-1">Headline (EN / ಕನ್ನಡ)</label>
              <input id="ps-title" value="Admissions Open 2026–27" class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label for="ps-body" class="block text-xs font-semibold text-slate-700 mb-1">Details</label>
              <textarea id="ps-body" rows={4} class="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm">Nachiketha School &amp; Jnanavahini PU College (PCMB, PCMC, EBCA) · Kalidasa Road, Koppa</textarea>
            </div>
            <div class="flex gap-3">
              <button id="ps-render" type="button" class="bg-forest-900 hover:bg-forest-800 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">Render Poster</button>
              <button id="ps-download" type="button" class="bg-saffron-500 hover:bg-saffron-600 text-forest-950 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">Download PNG</button>
            </div>
          </div>
          <div class="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 flex items-center justify-center">
            <canvas id="ps-canvas" width={540} height={540} class="max-w-full border rounded-xl bg-white" />
          </div>
        </div>
      </div>
      <script src="/assets/js/poster-studio.js" defer />
    </AdminLayout>,
  );
});
