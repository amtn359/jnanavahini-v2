import type { MiddlewareHandler } from 'hono';
import { timingSafeEqual } from '../lib/auth/password';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const csrfOriginGuard: MiddlewareHandler = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) {
    return next();
  }

  const reqUrl = new URL(c.req.url);
  const origin = c.req.header('Origin');
  const secFetchSite = c.req.header('Sec-Fetch-Site');

  if (origin && origin !== reqUrl.origin) {
    return c.text('Forbidden: cross-origin request blocked.', 403);
  }
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return c.text('Forbidden: cross-site request blocked.', 403);
  }

  return next();
};

export function verifyCsrfToken(expected: string, provided: string | undefined | null): boolean {
  if (!expected || !provided) return false;
  const enc = new TextEncoder();
  return timingSafeEqual(enc.encode(expected), enc.encode(provided));
}
