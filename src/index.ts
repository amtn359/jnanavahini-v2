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

app.post('/admin/*', (c) => {
  const session = c.get('session');
  if (!session) return c.text('Unauthorized', 401);
  return c.json({ ok: true });
});

app.get('/', (c) => {
  const acceptLang = c.req.header('Accept-Language') ?? '';
  const target = acceptLang.toLowerCase().includes('kn') ? '/kn/' : '/en/';
  return c.redirect(target, 302);
});

app.route('/', seoRoutes);
app.route('/', mediaRoutes);
app.route('/', publicRoutes);

export { app };

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, _env: Env, _ctx: ExecutionContext) {
    // Phase 4 & Phase 8 cron jobs will be wired here.
  },
} satisfies ExportedHandler<Env>;
