import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env } from '../env';

export const edgeCache: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (c.req.method !== 'GET') return next();
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/admin') || path.startsWith('/api')) return next();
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
  cacheUrl.searchParams.set('__cv', version);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });

  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  await next();
  if (c.res.status === 200) {
    const toStore = c.res.clone();
    toStore.headers.set('Cache-Control', 'public, max-age=300, s-maxage=3600');
    c.executionCtx?.waitUntil(cache.put(cacheKey, toStore));
  }
};
