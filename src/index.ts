import { Hono } from 'hono';
import type { Env } from './env';
import { SITE_CONFIG } from './config/site';

const app = new Hono<{ Bindings: Env }>();

app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    service: 'jnanavahini-v2',
    environment: c.env.ENVIRONMENT,
    timezone: SITE_CONFIG.institution.timezone,
  });
});

app.get('/', (c) => {
  const acceptLang = c.req.header('Accept-Language') ?? '';
  const target = acceptLang.toLowerCase().includes('kn') ? '/kn/' : '/en/';
  return c.redirect(target, 302);
});

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, _env: Env, _ctx: ExecutionContext) {
    // Phase 4 & Phase 8 cron jobs will be wired here.
  },
} satisfies ExportedHandler<Env>;
