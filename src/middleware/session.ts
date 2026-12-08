import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env } from '../env';
import { loadActiveSession, type ActiveSession } from '../lib/auth/sessions';

export type AuthVariables = {
  cspNonce: string;
  session: ActiveSession | null;
};

export const attachSession: MiddlewareHandler<{ Bindings: Env; Variables: AuthVariables }> = async (
  c,
  next,
) => {
  const rawToken = getCookie(c, '__Host-sid') ?? getCookie(c, 'sid');
  if (rawToken) {
    const session = await loadActiveSession(c.env.DB, rawToken);
    c.set('session', session);
  } else {
    c.set('session', null);
  }
  await next();
};
