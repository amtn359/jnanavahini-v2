import { Hono } from 'hono';
import type { Env } from '../env';
import { sha256Hex } from '../lib/auth/sessions';

export const analyticsRoutes = new Hono<{ Bindings: Env }>();

export function getIstDateString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

async function incMetric(db: D1Database, day: string, type: string, key: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO analytics_daily (day, metric_type, metric_key, count)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(day, metric_type, metric_key) DO UPDATE SET count = count + 1`,
    )
    .bind(day, type, key)
    .run();
}

export async function recordAiUsage(
  db: D1Database | undefined,
  opts: {
    modelId: string;
    neuronsEst: number;
    wasShortcut?: boolean;
    lang?: string;
    redactedQuery?: string;
  },
): Promise<void> {
  if (!db) return;
  try {
    const id = `ai_${crypto.randomUUID()}`;
    const dayIst = getIstDateString();
    await db
      .prepare(
        `INSERT INTO ai_usage (id, day_ist, model_id, neurons_est, was_shortcut, lang, redacted_query)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        dayIst,
        opts.modelId.slice(0, 120),
        Math.max(0, Math.round(opts.neuronsEst)),
        opts.wasShortcut ? 1 : 0,
        opts.lang === 'kn' ? 'kn' : 'en',
        (opts.redactedQuery ?? '').slice(0, 240),
      )
      .run();
  } catch {
    // Non-fatal telemetry write
  }
}

analyticsRoutes.post('/api/analytics/hit', async (c) => {
  const db = c.env?.DB;
  if (!db) return c.json({ ok: true, skipped: true });

  const body: { page?: string; wing?: string; lang?: string; device?: string } = await c.req.json<{ page?: string; wing?: string; lang?: string; device?: string }>().catch(() => ({}));
  const day = getIstDateString();

  const rawPage = String(body.page || 'home').toLowerCase().replace(/[^a-z0-9/_-]/g, '').slice(0, 48) || 'home';
  const pageKey = rawPage.replace(/^\/?(en|kn)\/?/, '') || 'home';
  const langKey = body.lang === 'kn' ? 'kn' : 'en';
  const ua = c.req.header('User-Agent') ?? '';
  const deviceKey =
    body.device === 'mobile' || /mobile|android|iphone|ipad/i.test(ua) ? 'mobile' : 'desktop';
  const wingKey = body.wing ? String(body.wing).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) : '';

  const ip = c.req.header('CF-Connecting-IP') ?? '0.0.0.0';
  const salt = c.env?.SESSION_PEPPER ?? 'jnv-analytics-v2';
  const visitorHash = (await sha256Hex(`${day}|${ip}|${ua.slice(0, 80)}|${salt}`)).slice(0, 32);

  try {
    await Promise.all([
      incMetric(db, day, 'total', 'views'),
      incMetric(db, day, 'page', pageKey),
      incMetric(db, day, 'lang', langKey),
      incMetric(db, day, 'device', deviceKey),
      wingKey ? incMetric(db, day, 'wing', wingKey) : Promise.resolve(),
      db
        .prepare('INSERT OR IGNORE INTO analytics_visitors (day, visitor_hash) VALUES (?, ?)')
        .bind(day, visitorHash)
        .run(),
    ]);
  } catch {
    // Graceful no-op if migration 0003 is not yet applied
  }

  return c.json({ ok: true });
});
