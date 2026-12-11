import type { MiddlewareHandler } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from './session';
import { hasPermission, type Permission } from '../lib/auth/rbac';
import { requiresMfa } from '../lib/auth/totp';

function renderForbiddenHtml(reason: string): string {
  const safeReason = reason
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Access Denied — Jnanavahini Staff Admin</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 1rem; }
    .card { max-width: 28rem; width: 100%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 1rem; padding: 1.75rem; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06); }
    .badge { display: inline-block; font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; padding: 0.25rem 0.65rem; border-radius: 9999px; margin-bottom: 0.75rem; }
    h1 { font-size: 1.25rem; margin: 0 0 0.5rem; color: #0f172a; }
    p { font-size: 0.875rem; line-height: 1.5; color: #475569; margin: 0 0 1.25rem; }
    a.btn { display: inline-flex; align-items: center; gap: 0.4rem; background: #14532d; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 0.875rem; padding: 0.6rem 1.1rem; border-radius: 0.75rem; }
    a.btn:hover, a.btn:focus-visible { background: #166534; outline: 2px solid #14532d; outline-offset: 2px; }
  </style>
</head>
<body>
  <main class="card" role="main">
    <span class="badge">403 · Access Denied</span>
    <h1>You don’t have access to this page</h1>
    <p>${safeReason}</p>
    <a class="btn" href="/admin">← Back to Workbench</a>
  </main>
</body>
</html>`;
}

function wantsHtmlResponse(acceptHeader: string | undefined, path: string, method: string): boolean {
  if (method !== 'GET') return false;
  if (path.includes('/api/') || path.endsWith('.json') || path.endsWith('.csv')) return false;
  return Boolean(acceptHeader && acceptHeader.includes('text/html'));
}

export function requirePermission(
  permission: Permission,
): MiddlewareHandler<{ Bindings: Env; Variables: AuthVariables }> {
  return async (c, next) => {
    const session = c.get('session');
    if (!session) {
      return c.text('Unauthorized', 401);
    }
    if (requiresMfa(session.user.role) && !session.mfaVerified) {
      const msg = 'Forbidden: MFA verification required for this role.';
      if (wantsHtmlResponse(c.req.header('Accept'), c.req.path, c.req.method)) {
        return c.html(renderForbiddenHtml(msg), 403);
      }
      return c.text(msg, 403);
    }
    if (!hasPermission(session.user.role, permission)) {
      const msg = 'Your staff role does not include permission to open this section.';
      if (wantsHtmlResponse(c.req.header('Accept'), c.req.path, c.req.method)) {
        return c.html(renderForbiddenHtml(msg), 403);
      }
      return c.text('Forbidden: insufficient role permissions.', 403);
    }
    return next();
  };
}
