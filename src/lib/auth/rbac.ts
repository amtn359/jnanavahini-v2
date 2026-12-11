import { SITE_CONFIG, type StaffRole } from '../../config/site';

export type Permission =
  | 'users:manage'
  | 'users:manage_editors'
  | 'settings:manage'
  | 'backups:manage'
  | 'content:draft'
  | 'content:publish'
  | 'content:approve'
  | 'wings:manage'
  | 'faculty:manage'
  | 'results:manage'
  | 'ai_kb:manage'
  | 'crm:read'
  | 'crm:write'
  | 'crm:export';

const ROLE_PERMISSIONS: Record<StaffRole, ReadonlySet<Permission>> = {
  owner: new Set<Permission>([
    'users:manage',
    'users:manage_editors',
    'settings:manage',
    'backups:manage',
    'content:draft',
    'content:publish',
    'content:approve',
    'wings:manage',
    'faculty:manage',
    'results:manage',
    'ai_kb:manage',
    'crm:read',
    'crm:write',
    'crm:export',
  ]),
  admin: new Set<Permission>([
    'users:manage_editors',
    'settings:manage',
    'content:draft',
    'content:publish',
    'content:approve',
    'wings:manage',
    'faculty:manage',
    'results:manage',
    'ai_kb:manage',
    'crm:read',
    'crm:write',
    'crm:export',
  ]),
  editor: new Set<Permission>(['content:draft']),
  admissions: new Set<Permission>(['crm:read', 'crm:write', 'crm:export']),
};

export function hasPermission(
  role: StaffRole,
  permission: Permission,
  simpleWorkflow: boolean = SITE_CONFIG.workflow.simple_workflow,
): boolean {
  if (role === 'editor' && permission === 'content:publish' && simpleWorkflow) {
    return true;
  }
  return ROLE_PERMISSIONS[role].has(permission);
}

/**
 * Role management hierarchy:
 * - owner can add/remove admin, editor, admissions
 * - admin can add/remove editor, admissions
 * - nobody else can manage users
 */
export function canManageTargetRole(actorRole: StaffRole, targetRole: StaffRole): boolean {
  if (actorRole === 'owner') {
    return targetRole === 'admin' || targetRole === 'editor' || targetRole === 'admissions';
  }
  if (actorRole === 'admin') {
    return targetRole === 'editor' || targetRole === 'admissions';
  }
  return false;
}

const CRM_AUDIT_TARGETS = new Set(['lead', 'alumni', 'message']);
const CONTENT_AUDIT_TARGETS = new Set(['post', 'event', 'media', 'attention']);

function isCrmAuditEntry(targetType?: string | null, action?: string | null): boolean {
  const t = (targetType ?? '').trim().toLowerCase();
  if (CRM_AUDIT_TARGETS.has(t)) return true;
  const a = (action ?? '').trim().toLowerCase();
  return (
    a.startsWith('contact_') ||
    a.startsWith('lead_') ||
    a.startsWith('alumni_') ||
    a.startsWith('email_notification_')
  );
}

function isContentAuditEntry(targetType?: string | null, action?: string | null): boolean {
  const t = (targetType ?? '').trim().toLowerCase();
  if (CONTENT_AUDIT_TARGETS.has(t)) return true;
  const a = (action ?? '').trim().toLowerCase();
  return (
    a.includes('notice') ||
    a.includes('event') ||
    a.includes('media') ||
    a.includes('attention')
  );
}

/**
 * Whether the viewer role is authorized to see staff email identifiers in audit views.
 */
export function canViewAuditActorIdentity(viewerRole: StaffRole): boolean {
  return viewerRole === 'owner' || viewerRole === 'admin';
}

/**
 * Audit log visibility policy:
 * - Super Admin ('owner') can see all activity audit entries.
 * - Admin ('admin') sees all non-owner entries.
 * - Editor ('editor') sees non-owner content-scoped entries only (posts, events, media, attention).
 * - Admissions ('admissions') sees non-owner CRM-scoped entries only (leads, alumni, contact/messages).
 */
export function canViewAuditEntry(
  viewerRole: StaffRole,
  actorRole: string | null | undefined,
  targetType?: string | null,
  action?: string | null,
): boolean {
  if (viewerRole === 'owner') return true;
  if (actorRole === 'owner') return false;

  // Backward-compatible 2-argument check when no targetType/action is supplied
  if (targetType === undefined && action === undefined) {
    return true;
  }

  if (viewerRole === 'admin') return true;
  if (viewerRole === 'admissions') return isCrmAuditEntry(targetType, action);
  if (viewerRole === 'editor') return isContentAuditEntry(targetType, action);
  return false;
}
