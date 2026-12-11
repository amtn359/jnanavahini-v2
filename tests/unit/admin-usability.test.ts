import { describe, expect, it } from 'vitest';
import { canViewAuditEntry, hasPermission } from '../../src/lib/auth/rbac';
import { computeAttentionQueue } from '../../src/lib/visibility';

describe('Staff Admin Usability & Audit Log Visibility', () => {
  it('hides Super Admin (owner) audit log entries from Admin, Editor, and Admissions roles', () => {
    // Super Admin ('owner') sees everything
    expect(canViewAuditEntry('owner', 'owner')).toBe(true);
    expect(canViewAuditEntry('owner', 'admin')).toBe(true);
    expect(canViewAuditEntry('owner', 'editor')).toBe(true);
    expect(canViewAuditEntry('owner', 'admissions')).toBe(true);
    expect(canViewAuditEntry('owner', null)).toBe(true);

    // Admin MUST NOT see Super Admin ('owner') activity, but CAN see admin/editor/admissions/system
    expect(canViewAuditEntry('admin', 'owner')).toBe(false);
    expect(canViewAuditEntry('admin', 'admin')).toBe(true);
    expect(canViewAuditEntry('admin', 'editor')).toBe(true);
    expect(canViewAuditEntry('admin', 'admissions')).toBe(true);
    expect(canViewAuditEntry('admin', null)).toBe(true);

    // Editor and Admissions MUST NOT see Super Admin ('owner') activity
    expect(canViewAuditEntry('editor', 'owner')).toBe(false);
    expect(canViewAuditEntry('admissions', 'owner')).toBe(false);
  });

  it('aligns role-based navigation capabilities with server RBAC', () => {
    // Admissions sees CRM, NOT Notices/Events/Settings/Backups
    expect(hasPermission('admissions', 'crm:read')).toBe(true);
    expect(hasPermission('admissions', 'content:draft')).toBe(false);
    expect(hasPermission('admissions', 'settings:manage')).toBe(false);
    expect(hasPermission('admissions', 'backups:manage')).toBe(false);

    // Editor sees Content drafting, NOT CRM, Users, Settings, or Backups
    expect(hasPermission('editor', 'content:draft')).toBe(true);
    expect(hasPermission('editor', 'crm:read')).toBe(false);
    expect(hasPermission('editor', 'users:manage_editors')).toBe(false);
    expect(hasPermission('editor', 'backups:manage')).toBe(false);

    // Admin sees Content + CRM + Settings + Editor management, NOT R2 Backups
    expect(hasPermission('admin', 'content:publish')).toBe(true);
    expect(hasPermission('admin', 'crm:read')).toBe(true);
    expect(hasPermission('admin', 'settings:manage')).toBe(true);
    expect(hasPermission('admin', 'users:manage_editors')).toBe(true);
    expect(hasPermission('admin', 'backups:manage')).toBe(false);

    // Super Admin ('owner') retains full access including R2 Backups
    expect(hasPermission('owner', 'backups:manage')).toBe(true);
    expect(hasPermission('owner', 'users:manage')).toBe(true);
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
          kn_title: '',
          kn_tr_status: 'missing',
          version: 1,
        },
      ],
      events: [],
      lastCronAt: null,
      snoozes: {},
      nowIso: '2026-12-11T10:00:00Z',
    });

    const reviewTask = queue.find((i) => i.category === 'review');
    const knTask = queue.find((i) => i.category === 'translation');

    expect(reviewTask?.actionHref).toBe('/admin/notices?focus=post_rev_1#notice-post_rev_1');
    expect(reviewTask?.reason).toContain('Review overdue');
    expect(knTask?.actionHref).toBe('/admin/notices?focus=post_rev_1#notice-post_rev_1');
    expect(knTask?.reason).toBe('Kannada translation needs review');
  });
});
