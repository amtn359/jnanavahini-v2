import type { MiddlewareHandler } from 'hono';

export function buildCspHeader(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com https://static.cloudflareinsights.com`,
    "style-src 'self' https://fonts.googleapis.com",
    "img-src 'self' data: https://i.ytimg.com",
    "font-src 'self' https://fonts.gstatic.com",
    "frame-src https://www.youtube-nocookie.com https://challenges.cloudflare.com https://www.google.com",
    "connect-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; ');
}

export const securityHeaders: MiddlewareHandler = async (c, next) => {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...nonceBytes));
  c.set('cspNonce', nonce);

  await next();

  c.header('Content-Security-Policy', buildCspHeader(nonce));
  // Critical v1 fix: microphone=(self) enables JnanaMitra Voice Input on HTTPS
  c.header('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), payment=()');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Prevent search engines from indexing staging deployments
  const envName = (c.env as { ENVIRONMENT?: string } | undefined)?.ENVIRONMENT;
  if (envName === 'staging') {
    c.header('X-Robots-Tag', 'noindex, nofollow');
  }
};
