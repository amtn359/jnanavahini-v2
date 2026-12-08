import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env } from '../env';

// Bump on every UI/code release so Cloudflare Edge Cache invalidates automatically in production
const BUILD_VERSION = '2026.12.08-p2.1';

export const edgeCache: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (c.req.method !== 'GET') return next();
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/admin') || path.startsWith('/api')) return next();

  // Never serve stale edge-cached HTML on staging — every deploy must reflect immediately in EN & KN
  if (c.env?.ENVIRONMENT === 'staging' || c.env?.ENVIRONMENT === 'development') {
    await next();
    if (c.res.status === 200) {
      c.res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    return;
  }

  if (getCookie(c, '__Host-sid') || getCookie(c, 'sid')) return next();

  // Safely skip Cloudflare Cache API when running in unit tests without caches.default
  const cacheStorage = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
  const cache = cacheStorage?.default;
  if (!cache || !c.env?.DB) {
    await next();
    return;
  }

  let version = '1';
  try {
    const row = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'content_version'").first<{
      value: string;
    }>();
    if (row?.value) version = row.value;
  } catch {
    // Use default version if settings table not ready
  }

  const cacheUrl = new URL(c.req.url);
  cacheUrl.searchParams.set('__cv', `${BUILD_VERSION}.${version}`);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });

  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  await next();
  if (c.res.status === 200) {
    const toStore = c.res.clone();
    toStore.headers.set('Cache-Control', 'public, max-age=60, s-maxage=600, stale-while-revalidate=60');
    c.executionCtx?.waitUntil(cache.put(cacheKey, toStore));
  }
};
