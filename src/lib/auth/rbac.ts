import { SITE_CONFIG, type StaffRole } from '../../config/site';

export type Permission =
  | 'users:manage'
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
