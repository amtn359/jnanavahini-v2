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

/**
 * Audit log visibility policy:
 * - Super Admin ('owner') can see all activity audit entries.
 * - Non-owner roles ('admin', 'editor', 'admissions') MUST NOT see Super Admin ('owner') activities.
 */
export function canViewAuditEntry(
  viewerRole: StaffRole,
  actorRole: string | null | undefined,
): boolean {
  if (viewerRole === 'owner') return true;
  return actorRole !== 'owner';
}
