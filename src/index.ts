import { Hono } from 'hono';
import type { Env } from './env';
import { SITE_CONFIG } from './config/site';
import { securityHeaders } from './middleware/security-headers';
import { csrfOriginGuard } from './middleware/csrf';
import { attachSession, type AuthVariables } from './middleware/session';
import { edgeCache } from './middleware/edge-cache';
import { seoRoutes } from './routes/seo';
import { mediaRoutes } from './routes/media';
import { publicRoutes } from './routes/public';
import { studentHubRoutes } from './routes/student-hub';
import { adminRoutes } from './routes/admin';
import { adminExtendedRoutes } from './routes/admin-extended';
import { adminAiRoutes } from './routes/admin-ai';
import { adminCrmRoutes } from './routes/admin-crm';
import { adminOpsRoutes } from './routes/admin-privacy';
import { analyticsRoutes } from './routes/analytics';
import { formRoutes } from './routes/forms';
import { chatRoutes } from './routes/chat';
import { runScheduledPublishExpire } from './lib/content';
import { anonymizeOldLeads } from './lib/crm';
import { runNightlyBackupToR2 } from './jobs/backup-r2';

const app = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

app.use('*', securityHeaders);
app.use('*', csrfOriginGuard);
app.use('*', edgeCache);
app.use('/admin/*', attachSession);

app.get('/api/health', async (c) => {
  let dbOk = false;
  let lastCronAt: string | null = null;
  let lastBackupAt: string | null = null;

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('SELECT 1').first();
      dbOk = true;
      const rows = (
        await c.env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('last_cron_at', 'last_backup_at')").all<{
          key: string;
          value: string;
        }>()
      ).results ?? [];
      for (const r of rows) {
        if (r.key === 'last_cron_at') lastCronAt = r.value;
        if (r.key === 'last_backup_at') lastBackupAt = r.value;
      }
    } catch {
      dbOk = false;
    }
  }

  return c.json({
    status: 'ok',
    service: 'jnanavahini-v2',
    environment: c.env?.ENVIRONMENT ?? 'development',
    timezone: SITE_CONFIG.institution.timezone,
    checks: {
      d1: dbOk,
      r2: Boolean(c.env?.MEDIA_BUCKET),
      ai: Boolean(c.env?.AI),
      lastCronAt,
      lastBackupAt,
    },
  });
});

app.get('/', (c) => {
  const acceptLang = c.req.header('Accept-Language') ?? '';
  const target = acceptLang.toLowerCase().includes('kn') ? '/kn/' : '/en/';
  return c.redirect(target, 302);
});

app.get('/admin/', (c) => c.redirect(c.get('session') ? '/admin' : '/admin/login', 302));
app.route('/admin', adminRoutes);
app.route('/admin', adminExtendedRoutes);
app.route('/admin', adminAiRoutes);
app.route('/admin', adminCrmRoutes);
app.route('/admin', adminOpsRoutes);
app.route('/', analyticsRoutes);
app.route('/', formRoutes);
app.route('/', chatRoutes);
app.route('/', seoRoutes);
app.route('/', mediaRoutes);
app.route('/', studentHubRoutes);
app.route('/', publicRoutes);

export { app };

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
    if (!env.DB) return;
    const nowIso = new Date().toISOString();
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('last_cron_at', ?, ?)")
      .bind(nowIso, nowIso)
      .run();

    if (controller.cron === '*/15 * * * *') {
      await runScheduledPublishExpire(env.DB, nowIso);
    } else if (controller.cron === '30 18 * * *') {
      await runNightlyBackupToR2(env.DB, env.MEDIA_BUCKET);
      await anonymizeOldLeads(env.DB, 24);
    }
  },
} satisfies ExportedHandler<Env>;
