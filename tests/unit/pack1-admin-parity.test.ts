import { describe, expect, it } from 'vitest';
import { app } from '../../src/index';
import { canManageTargetRole, hasPermission } from '../../src/lib/auth/rbac';

const mockEnv = { ENVIRONMENT: 'staging', SITE_URL: 'https://staging.jnanavahinikoppa.in' } as never;

describe('Pack 1: Full Staff Admin Parity, RBAC Hierarchy, Analytics & AI Copilot', () => {
  it('enforces owner > admin > editor/admissions user management hierarchy', () => {
    expect(hasPermission('owner', 'users:manage')).toBe(true);
    expect(hasPermission('owner', 'users:manage_editors')).toBe(true);
    expect(hasPermission('admin', 'users:manage_editors')).toBe(true);
    expect(hasPermission('editor', 'users:manage_editors')).toBe(false);

    expect(canManageTargetRole('owner', 'admin')).toBe(true);
    expect(canManageTargetRole('owner', 'editor')).toBe(true);
    expect(canManageTargetRole('owner', 'admissions')).toBe(true);
    expect(canManageTargetRole('owner', 'owner')).toBe(false);

    expect(canManageTargetRole('admin', 'editor')).toBe(true);
    expect(canManageTargetRole('admin', 'admissions')).toBe(true);
    expect(canManageTargetRole('admin', 'admin')).toBe(false);
    expect(canManageTargetRole('admin', 'owner')).toBe(false);

    expect(canManageTargetRole('editor', 'editor')).toBe(false);
  });

  it('protects all new Pack 1 admin routes from unauthenticated access', async () => {
    for (const path of [
      '/admin/analytics',
      '/admin/settings',
      '/admin/academics',
      '/admin/knowledge',
      '/admin/faculty',
      '/admin/events',
    ]) {
      const res = await app.request(path, {}, mockEnv);
      expect(res.status).toBe(401);
    }
    const usersRes = await app.request('/admin/users', {}, mockEnv);
    expect(usersRes.status).toBe(302);
    expect(usersRes.headers.get('Location')).toBe('/admin/login');
  });

  it('accepts cookie-free analytics hit cleanly even without D1 bound', async () => {
    const res = await app.request(
      'https://staging.jnanavahinikoppa.in/api/analytics/hit',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://staging.jnanavahinikoppa.in',
        },
        body: JSON.stringify({ page: 'home', lang: 'en', device: 'desktop' }),
      },
      mockEnv,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });
});
