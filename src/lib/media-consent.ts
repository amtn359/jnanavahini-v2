export type ConsentStatus = 'not_required' | 'obtained' | 'pending' | 'withdrawn';

export const PUBLIC_CONSENT_SQL = "consent_status IN ('not_required', 'obtained')";

export function isPubliclyDisplayable(status: ConsentStatus): boolean {
  return status === 'not_required' || status === 'obtained';
}
