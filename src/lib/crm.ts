import { z } from 'zod';

export const LEAD_STAGES = ['new', 'contacted', 'visited', 'applied', 'admitted', 'enrolled', 'lost'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const AdmissionEnquirySchema = z.object({
  lang: z.enum(['en', 'kn']).default('en'),
  student_name: z.string().trim().min(2).max(120),
  parent_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'Enter a valid 10-digit phone number'),
  email: z.string().trim().email().optional().or(z.literal('')),
  wing_slug: z.enum(['shishu', 'shishu-mandira', 'primary', 'highschool', 'high-school', 'puc', 'puc-science', 'puc-commerce', 'navachetana']),
  village: z.string().trim().min(2).max(120),
  bus_needed: z.enum(['Yes', 'No']).default('No'),
  hostel_needed: z.enum(['Yes', 'No']).default('No'),
  source: z.string().trim().max(80).optional().or(z.literal('')),
  guardian_consent: z.literal('1'),
  website_hp: z.string().max(0).optional().or(z.literal('')),
  'cf-turnstile-response': z.string().optional(),
});

export const AlumniRegistrationSchema = z.object({
  lang: z.enum(['en', 'kn']).default('en'),
  full_name: z.string().trim().min(2).max(120),
  father_name: z.string().trim().min(2).max(120),
  batch_year: z.string().trim().regex(/^(19|20)\d{2}$/, 'Enter a 4-digit year (e.g. 2016)'),
  wing_studied: z.enum(['shishu', 'primary', 'highschool', 'puc', 'navachetana']),
  education: z.string().trim().max(160).optional().or(z.literal('')),
  occupation: z.string().trim().max(160).optional().or(z.literal('')),
  organization: z.string().trim().max(160).optional().or(z.literal('')),
  city: z.string().trim().max(120).optional().or(z.literal('')),
  phone: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'Enter a valid 10-digit phone number'),
  email: z.string().trim().email().optional().or(z.literal('')),
  whatsapp_opt_in: z.enum(['1', '0']).optional().default('0'),
  privacy_consent: z.literal('1'),
  website_hp: z.string().max(0).optional().or(z.literal('')),
  'cf-turnstile-response': z.string().optional(),
});

export function generateRefCode(year = new Date().getFullYear()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  const num = (((bytes[0] ?? 0) << 16) | ((bytes[1] ?? 0) << 8) | (bytes[2] ?? 0)) % 1_000_000;
  return `JNV-${year}-${String(num).padStart(6, '0')}`;
}

export function toSafeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(toSafeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(r.map(toSafeCsvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

export async function anonymizeOldLeads(db: D1Database, months = 24): Promise<number> {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  const cutoffIso = cutoff.toISOString();
  const res = await db
    .prepare(
      `UPDATE leads
       SET student_name = '[ANONYMIZED]', parent_name = '[ANONYMIZED]', phone = '[ANONYMIZED]',
           email = NULL, village = NULL, message = NULL, anonymized_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
       WHERE stage NOT IN ('admitted', 'enrolled') AND anonymized_at IS NULL AND created_at < ?`,
    )
    .bind(cutoffIso)
    .run();
  return res.meta?.changes ?? 0;
}
