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
import { adminRoutes } from './routes/admin';
import { adminCrmRoutes } from './routes/admin-crm';
import { formRoutes } from './routes/forms';
import { chatRoutes } from './routes/chat';
import { runScheduledPublishExpire } from './lib/content';
import { anonymizeOldLeads } from './lib/crm';

const app = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

app.use('*', securityHeaders);
app.use('*', csrfOriginGuard);
app.use('*', edgeCache);
app.use('/admin/*', attachSession);

app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    service: 'jnanavahini-v2',
    environment: c.env?.ENVIRONMENT ?? 'development',
    timezone: SITE_CONFIG.institution.timezone,
  });
});

app.get('/', (c) => {
  const acceptLang = c.req.header('Accept-Language') ?? '';
  const target = acceptLang.toLowerCase().includes('kn') ? '/kn/' : '/en/';
  return c.redirect(target, 302);
});

app.get('/admin/', (c) => c.redirect(c.get('session') ? '/admin' : '/admin/login', 302));
app.route('/admin', adminRoutes);
app.route('/admin', adminCrmRoutes);
app.route('/', formRoutes);
app.route('/', chatRoutes);
app.route('/', seoRoutes);
app.route('/', mediaRoutes);
app.route('/', publicRoutes);

export { app };

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
    if (!env.DB) return;
    if (controller.cron === '*/15 * * * *') {
      await runScheduledPublishExpire(env.DB);
    } else if (controller.cron === '30 18 * * *') {
      await anonymizeOldLeads(env.DB, 24);
    }
  },
} satisfies ExportedHandler<Env>;
