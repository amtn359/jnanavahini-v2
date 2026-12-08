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
      <div class="max-w-md mx-auto bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 class="text-2xl font-bold text-forest-900 mb-4">Jnanavahini Staff Login</h1>
        {err ? <p class="bg-red-50 text-red-700 text-sm p-3 rounded mb-4">{err}</p> : null}
        <form method="post" action="/admin/login" class="space-y-4">
          <div>
            <label for="email" class="block text-sm font-medium mb-1">Email</label>
            <input id="email" name="email" type="email" required class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label for="password" class="block text-sm font-medium mb-1">Password</label>
            <input id="password" name="password" type="password" required minlength={12} class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label for="totp" class="block text-sm font-medium mb-1">Authenticator Code (Required for Owner/Admin)</label>
            <input id="totp" name="totp" inputmode="numeric" pattern="[0-9]{6}" placeholder="6-digit code" class="w-full border rounded px-3 py-2" />
          </div>
          <button type="submit" class="w-full bg-forest-900 text-white font-semibold py-2.5 rounded-lg">
            Sign In
          </button>
        </form>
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
  const pendingMedia = (await db.prepare("SELECT COUNT(*) AS n FROM media WHERE consent_status = 'pending'").first<{ n: number }>())?.n ?? 0;

  return c.html(
    <AdminLayout title="Dashboard" session={session}>
      <h1 class="text-2xl font-bold text-forest-900 mb-6">Welcome, {session.user.fullName}</h1>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div class="bg-white p-4 rounded-xl border border-slate-200">
          <p class="text-xs text-slate-600">Admission Leads</p>
          <p class="text-2xl font-bold text-forest-900">{leadsCount}</p>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200">
          <p class="text-xs text-slate-600">Alumni Registered</p>
          <p class="text-2xl font-bold text-forest-900">{alumniCount}</p>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200">
          <p class="text-xs text-slate-600">Published Notices</p>
          <p class="text-2xl font-bold text-forest-900">{noticesCount}</p>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200">
          <p class="text-xs text-slate-600">Photos Pending Consent</p>
          <p class="text-2xl font-bold text-saffron-700">{pendingMedia}</p>
        </div>
      </div>

      <form method="post" action="/admin/sessions/revoke-others">
        <input type="hidden" name="_csrf" value={session.csrfToken} />
        <button type="submit" class="border border-forest-800 text-forest-900 px-4 py-2 rounded text-sm font-semibold">
          Sign out other devices
        </button>
      </form>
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
    <AdminLayout title="Notices (EN / KN)" session={session}>
      <h1 class="text-2xl font-bold text-forest-900 mb-6">Side-by-Side Bilingual Notice Editor</h1>
      <form method="post" action="/admin/notices" class="bg-white p-6 rounded-xl border border-slate-200 space-y-4 mb-8">
        <input type="hidden" name="_csrf" value={session.csrfToken} />
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label for="title_en" class="block text-sm font-medium mb-1">English Title</label>
            <input id="title_en" name="title_en" required class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label for="title_kn" class="block text-sm font-medium mb-1">Kannada Title (ಕನ್ನಡ ಶೀರ್ಷಿಕೆ)</label>
            <input id="title_kn" name="title_kn" class="w-full border rounded px-3 py-2" />
          </div>
        </div>
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label for="body_en" class="block text-sm font-medium mb-1">English Body</label>
            <textarea id="body_en" name="body_en" rows={4} required class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label for="body_kn" class="block text-sm font-medium mb-1">Kannada Body (ಕನ್ನಡ ವಿವರ)</label>
            <textarea id="body_kn" name="body_kn" rows={4} class="w-full border rounded px-3 py-2" />
          </div>
        </div>
        <div class="grid md:grid-cols-3 gap-4">
          <div>
            <label for="publish_at" class="block text-sm font-medium mb-1">Schedule Publish (ISO / Optional)</label>
            <input id="publish_at" name="publish_at" placeholder="2026-12-10T09:00:00Z" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label for="expire_at" class="block text-sm font-medium mb-1">Auto-Expire (ISO / Optional)</label>
            <input id="expire_at" name="expire_at" placeholder="2026-12-31T18:00:00Z" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label for="action" class="block text-sm font-medium mb-1">Workflow</label>
            <select id="action" name="action" class="w-full border rounded px-3 py-2">
              <option value="publish">Publish Now (Simple Workflow)</option>
              <option value="draft">Save Draft / Schedule</option>
            </select>
          </div>
        </div>
        <button type="submit" class="bg-forest-900 text-white font-semibold px-6 py-2.5 rounded-lg">
          Save Notice
        </button>
      </form>

      <h2 class="text-xl font-bold text-forest-900 mb-3">Recent Notices</h2>
      <ul class="space-y-2">
        {posts.map((p) => (
          <li class="bg-white p-4 rounded-xl border border-slate-200 flex justify-between text-sm">
            <span class="font-semibold">{p.title ?? p.slug}</span>
            <span class="text-slate-600">{p.status}</span>
          </li>
        ))}
      </ul>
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
    <AdminLayout title="Media & Consent" session={session}>
      <h1 class="text-2xl font-bold text-forest-900 mb-4">Media Library &amp; Student Photo Consent</h1>
      <p class="text-sm text-slate-700 mb-6">Photos marked <strong>pending</strong> or <strong>withdrawn</strong> are blocked at the SQL query layer from appearing on any public page.</p>
      <div class="grid md:grid-cols-3 gap-4">
        {items.map((m) => (
          <div class="bg-white p-4 rounded-xl border border-slate-200 text-sm">
            <p class="font-semibold">{m.caption_en || m.id}</p>
            <p class="text-xs text-slate-600 mt-1">Consent: <strong>{m.consent_status}</strong></p>
          </div>
        ))}
      </div>
    </AdminLayout>,
  );
});

adminRoutes.get('/poster-studio', requirePermission('content:draft'), (c) => {
  const session = c.get('session')!;
  return c.html(
    <AdminLayout title="Poster Studio v2" session={session}>
      <h1 class="text-2xl font-bold text-forest-900 mb-4">Poster Studio v2 (1080×1080 · 1080×1920 · 1200×630)</h1>
      <div class="grid md:grid-cols-2 gap-6">
        <div class="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div>
            <label for="ps-size" class="block text-sm font-medium mb-1">Format</label>
            <select id="ps-size" class="w-full border rounded px-3 py-2">
              <option value="1080x1080">Square 1080×1080 (WhatsApp / Instagram)</option>
              <option value="1080x1920">Vertical 1080×1920 (Status / Reel)</option>
              <option value="1200x630">Share Card 1200×630 (Open Graph)</option>
            </select>
          </div>
          <div>
            <label for="ps-title" class="block text-sm font-medium mb-1">Headline (EN / ಕನ್ನಡ)</label>
            <input id="ps-title" value="Admissions Open 2026–27" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label for="ps-body" class="block text-sm font-medium mb-1">Details</label>
            <textarea id="ps-body" rows={4} class="w-full border rounded px-3 py-2">Nachiketha School &amp; Jnanavahini PU College (PCMB, PCMC, EBCA) · Kalidasa Road, Koppa</textarea>
          </div>
          <div class="flex gap-3">
            <button id="ps-render" type="button" class="bg-forest-900 text-white px-4 py-2 rounded font-semibold">Render Poster</button>
            <button id="ps-download" type="button" class="bg-saffron-500 text-forest-900 px-4 py-2 rounded font-semibold">Download PNG</button>
          </div>
        </div>
        <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-center">
          <canvas id="ps-canvas" width={540} height={540} class="max-w-full border rounded" />
        </div>
      </div>
      <script src="/assets/js/poster-studio.js" defer />
    </AdminLayout>,
  );
});
