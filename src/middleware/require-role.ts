import type { MiddlewareHandler } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from './session';
import { hasPermission, type Permission } from '../lib/auth/rbac';
import { requiresMfa } from '../lib/auth/totp';

export function requirePermission(
  permission: Permission,
): MiddlewareHandler<{ Bindings: Env; Variables: AuthVariables }> {
  return async (c, next) => {
    const session = c.get('session');
    if (!session) {
      return c.text('Unauthorized', 401);
    }
    if (requiresMfa(session.user.role) && !session.mfaVerified) {
      return c.text('Forbidden: MFA verification required for this role.', 403);
    }
    if (!hasPermission(session.user.role, permission)) {
      return c.text('Forbidden: insufficient role permissions.', 403);
    }
    return next();
  };
}
