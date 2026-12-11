import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import {
  canViewAuditActorIdentity,
  canViewAuditEntry,
  hasPermission,
} from '../../src/lib/auth/rbac';
import { requirePermission } from '../../src/middleware/require-role';
import { computeAttentionQueue } from '../../src/lib/visibility';
import { adminRoutes } from '../../src/routes/admin';
import { adminExtendedRoutes } from '../../src/routes/admin-extended';
import type { Env } from '../../src/env';
import type { ActiveSession } from '../../src/lib/auth/sessions';
import type { AuthVariables } from '../../src/middleware/session';

function makeSession(role: ActiveSession['user']['role']): ActiveSession {
  const now = Date.now();
  return {
    tokenHash: `hash_${role}`,
    userId: `usr_${role}`,
    csrfToken: 'csrf_test_token',
    mfaVerified: true,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + 3600_000,
    user: {
      id: `usr_${role}`,
      email: `${role}@jnanavahinikoppa.in`,
      fullName: `Test ${role}`,
      role,
      uiLang: 'en',
      totpEnabled: false,
      isActive: true,
    },
  };
}

describe('Staff Admin Usability, Permissions & Audit Log Privacy', () => {
  it('hides Super Admin (owner) audit entries from non-owners and scopes Admissions audit strictly to CRM', () => {
    // Super Admin ('owner') sees everything + actor emails
    expect(canViewAuditEntry('owner', 'owner', 'post', 'WITHDRAW_NOTICE')).toBe(true);
    expect(canViewAuditActorIdentity('owner')).toBe(true);

    // Admin sees non-owner content & CRM entries + actor emails, but NEVER owner entries
    expect(canViewAuditEntry('admin', 'owner', 'post', 'PUBLISH_NOTICE')).toBe(false);
    expect(canViewAuditEntry('admin', 'admin', 'post', 'WITHDRAW_NOTICE')).toBe(true);
    expect(canViewAuditEntry('admin', 'admissions', 'lead', 'contact_form_submitted')).toBe(true);
    expect(canViewAuditActorIdentity('admin')).toBe(true);

    // Admissions MUST NOT see content audit actions (notices, events, media, settings) OR staff email identities
    expect(canViewAuditEntry('admissions', 'admin', 'post', 'WITHDRAW_NOTICE')).toBe(false);
    expect(canViewAuditEntry('admissions', 'admin', 'post', 'RECONFIRM_NOTICE')).toBe(false);
    expect(canViewAuditEntry('admissions', 'admin', 'event', 'WITHDRAW_EVENT')).toBe(false);
    expect(canViewAuditEntry('admissions', 'owner', 'lead', 'contact_form_submitted')).toBe(false);
    expect(canViewAuditEntry('admissions', null, 'lead', 'contact_form_submitted')).toBe(true);
    expect(canViewAuditEntry('admissions', 'admissions', 'lead', 'LEAD_STAGE_UPDATED')).toBe(true);
    expect(canViewAuditActorIdentity('admissions')).toBe(false);

    // Editor sees content entries only, never CRM or owner entries, and never staff emails
    expect(canViewAuditEntry('editor', 'owner', 'post', 'PUBLISH_NOTICE')).toBe(false);
    expect(canViewAuditEntry('editor', 'admin', 'post', 'PUBLISH_NOTICE')).toBe(true);
    expect(canViewAuditEntry('editor', 'admissions', 'lead', 'contact_form_submitted')).toBe(false);
    expect(canViewAuditActorIdentity('editor')).toBe(false);
  });

  it('enforces draft-only permissions for Editor by default while Admin/Owner can publish', () => {
    // Editor is draft-only by default (SITE_CONFIG.workflow.simple_workflow === false)
    expect(hasPermission('editor', 'content:draft')).toBe(true);
    expect(hasPermission('editor', 'content:publish')).toBe(false);
    expect(hasPermission('editor', 'crm:read')).toBe(false);
    expect(hasPermission('editor', 'backups:manage')).toBe(false);

    // Admin & Owner can publish
    expect(hasPermission('admin', 'content:publish')).toBe(true);
    expect(hasPermission('owner', 'content:publish')).toBe(true);

    // Admissions has CRM only
    expect(hasPermission('admissions', 'crm:read')).toBe(true);
    expect(hasPermission('admissions', 'content:draft')).toBe(false);
    expect(hasPermission('admissions', 'content:publish')).toBe(false);
  });

  it('denies Editor server-side notice publish/schedule and withdrawn-notice edits with 403 without mutating DB', async () => {
    let dbWriteCalled = false;
    const mockDb = {
      prepare: (sql: string) => ({
        bind: () => ({
          first: async () => {
            if (sql.includes('FROM posts WHERE id = ?')) {
              return { slug: 'qa-notice', status: 'published', publish_at: '2026-12-10', withdrawn_at: '2026-12-11T00:00:00Z' };
            }
            return null;
          },
          run: async () => {
            dbWriteCalled = true;
            return { success: true };
          },
        }),
      }),
      batch: async () => {
        dbWriteCalled = true;
        return [];
      },
    } as unknown as D1Database;

    const app = new Hono<{ Bindings: Env; Variables: AuthVariables }>();
    app.use('*', async (c, next) => {
      c.set('session', makeSession('editor'));
      await next();
    });
    app.route('/admin', adminRoutes);
    app.route('/admin', adminExtendedRoutes);

    // 1. Editor attempts to publish a new notice
    const pubForm = new URLSearchParams({
      csrf_token: 'csrf_test_token',
      en_title: 'Unauthorized Publish',
      status: 'published',
    });
    const r1 = await app.request(
      '/admin/notices',
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: pubForm.toString() },
      { DB: mockDb } as unknown as Env,
    );
    expect(r1.status).toBe(403);

    // 2. Editor attempts to set a future publish_at schedule on a new draft
    const schedForm = new URLSearchParams({
      csrf_token: 'csrf_test_token',
      en_title: 'Unauthorized Schedule',
      status: 'draft',
      publish_at: '2026-12-20',
    });
    const r2 = await app.request(
      '/admin/notices',
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: schedForm.toString() },
      { DB: mockDb } as unknown as Env,
    );
    expect(r2.status).toBe(403);

    // 3. Editor attempts to edit a withdrawn notice and inject a future publish_at
    const editWithdrawnForm = new URLSearchParams({
      csrf_token: 'csrf_test_token',
      en_title: 'Attempted Edit on Withdrawn',
      status: 'draft',
      publish_at: '2026-12-25',
    });
    const r3 = await app.request(
      '/admin/notices/post_withdrawn_1/edit',
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: editWithdrawnForm.toString() },
      { DB: mockDb } as unknown as Env,
    );
    expect(r3.status).toBe(403);

    // 4. Editor attempts to publish a new event
    const evForm = new URLSearchParams({
      csrf_token: 'csrf_test_token',
      en_title: 'Unauthorized Event',
      start_date: '2026-12-22',
      status: 'published',
    });
    const r4 = await app.request(
      '/admin/events',
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: evForm.toString() },
      { DB: mockDb } as unknown as Env,
    );
    expect(r4.status).toBe(403);

    expect(dbWriteCalled).toBe(false);
  });

  it('returns 403 HTML Access Denied with Back to Workbench link for unauthorized browser page requests', async () => {
    const app = new Hono<{ Bindings: Env; Variables: AuthVariables }>();
    app.use('*', async (c, next) => {
      c.set('session', makeSession('admissions'));
      await next();
    });
    app.get('/admin/notices', requirePermission('content:draft'), (c) => c.text('SECRET NOTICE DATA'));

    const res = await app.request('/admin/notices?focus=post_1', {
      headers: { Accept: 'text/html' },
    });
    expect(res.status).toBe(403);
    const html = await res.text();
    expect(html).toContain('Back to Workbench');
    expect(html).toContain('href="/admin"');
    expect(html).not.toContain('SECRET NOTICE DATA');
  });

  it('deep-links Needs Attention items directly to focused Notice/Event editors with plain-language reasons', () => {
    const queue = computeAttentionQueue({
      posts: [
        {
          id: 'post_rev_1',
          slug: 'fee-circular',
          status: 'published',
          publish_at: '2026-12-01',
          review_at: '2026-12-10',
          en_title: 'Annual Fee Circular',
          kn_title: 'ವಾರ್ಷಿಕ ಶುಲ್ಕ ಸುತ್ತೋಲೆ',
          kn_tr_status: 'reviewed',
          owner_label: 'Principal Office',
        },
      ],
      events: [],
      lastCronAt: '2026-12-11T08:00:00Z',
      snoozes: {},
      nowIso: '2026-12-11T09:00:00Z',
    });

    const reviewItem = queue.find((item) => item.occurrenceKey === 'post:post_rev_1:review_due:2026-12-10');
    expect(reviewItem).toBeDefined();
    expect(reviewItem?.actionHref).toBe('/admin/notices?focus=post_rev_1#notice-post_rev_1');
    expect(reviewItem?.reason).toContain('Review overdue');
  });
});
