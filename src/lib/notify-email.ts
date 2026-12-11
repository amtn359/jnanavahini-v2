import { SITE_CONFIG } from '../config/site';
import type { Env } from '../env';

export interface NotificationTarget {
  to: string;
  officeLabel: string;
  wingLabel?: string;
  urgent?: boolean;
}

export interface EmailDraft {
  to: string;
  replyTo?: string;
  subject: string;
  body: string;
}

export interface AdmissionNotificationInput {
  refCode: string;
  studentName: string;
  parentName: string;
  phone: string;
  email?: string;
  wingSlug: string;
  village: string;
  busNeeded: string;
  hostelNeeded: string;
  source?: string;
  siteUrl: string;
}

export interface ContactNotificationInput {
  refCode: string;
  name: string;
  phone: string;
  email?: string;
  topic: string;
  message: string;
  siteUrl: string;
}

export interface NotificationMeta {
  kind: 'admission_enquiry' | 'contact_form' | 'photo_removal';
  refCode: string;
  targetId: string;
}

export interface NotificationResult {
  status: 'sent' | 'skipped' | 'failed';
  reason?: string;
  to?: string;
  intendedTo?: string;
  overridden?: boolean;
  error?: string;
}

export type EmailMessageFactory = (from: string, to: string, raw: string) => unknown | Promise<unknown>;

export interface NotificationDeps {
  createMessage?: EmailMessageFactory;
  now?: Date;
}

const WING_LABELS: Record<string, string> = {
  shishu: 'Shishu Mandira (Pre-Primary)',
  'shishu-mandira': 'Shishu Mandira (Pre-Primary)',
  primary: 'Nachiketha Primary School',
  highschool: 'Nachiketha High School',
  'high-school': 'Nachiketha High School',
  puc: 'Jnanavahini PU College',
  'puc-science': 'Jnanavahini PU College (Science)',
  'puc-commerce': 'Jnanavahini PU College (Commerce)',
  navachetana: 'Navachetana Special School',
};

const DEFAULT_FROM_EMAIL = 'noreply@jnanavahinikoppa.in';

export function resolveAdmissionRecipient(wingSlug: string): NotificationTarget {
  const normalized = wingSlug.trim().toLowerCase();
  const wingLabel = WING_LABELS[normalized] ?? wingSlug;

  if (normalized === 'puc' || normalized.startsWith('puc-')) {
    return {
      to: SITE_CONFIG.contacts.puc.email,
      officeLabel: 'Jnanavahini PU College Admissions Desk',
      wingLabel,
    };
  }

  return {
    to: SITE_CONFIG.contacts.school.email,
    officeLabel: 'Nachiketha School & Shishu Mandira Office',
    wingLabel,
  };
}

export function resolveContactRecipient(topic: string): NotificationTarget {
  const normalized = topic.trim().toLowerCase();
  if (normalized === 'photo-removal') {
    return {
      to: SITE_CONFIG.contacts.trust.email,
      officeLabel: 'Seva Vahini Trust Privacy & Grievance Desk',
      urgent: true,
    };
  }

  return {
    to: SITE_CONFIG.contacts.trust.email,
    officeLabel: 'Jnanavahini Campus & Seva Vahini Trust Office',
    urgent: false,
  };
}

export function sanitizeHeaderValue(value: string): string {
  let out = '';
  let prevSpace = false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      if (!prevSpace) {
        out += ' ';
        prevSpace = true;
      }
    } else {
      out += value[i] ?? '';
      prevSpace = code === 32;
    }
  }
  return out.trim();
}

function isPrintableAscii(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) return false;
  }
  return true;
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

export function encodeMimeSubject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  // Use RFC 2047 UTF-8 Base64 encoding only when non-ASCII characters (e.g. Kannada) appear.
  if (isPrintableAscii(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${utf8ToBase64(clean)}?=`;
}

export function buildRfc5322Message(opts: {
  from: string;
  fromName?: string;
  to: string;
  replyTo?: string;
  subject: string;
  body: string;
  now?: Date;
}): string {
  const fromAddr = sanitizeHeaderValue(opts.from);
  const toAddr = sanitizeHeaderValue(opts.to);
  const fromHeader = opts.fromName
    ? `"${sanitizeHeaderValue(opts.fromName).replace(/"/g, '')}" <${fromAddr}>`
    : fromAddr;
  const dateHeader = (opts.now ?? new Date()).toUTCString();
  const domain = fromAddr.split('@')[1] || 'jnanavahinikoppa.in';
  const messageId = `<${crypto.randomUUID()}@${domain}>`;

  const headers: string[] = [
    `From: ${fromHeader}`,
    `To: ${toAddr}`,
    `Subject: ${encodeMimeSubject(opts.subject)}`,
    `Date: ${dateHeader}`,
    `Message-ID: ${messageId}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
  ];

  if (opts.replyTo && opts.replyTo.trim()) {
    const cleanReplyTo = sanitizeHeaderValue(opts.replyTo);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanReplyTo)) {
      headers.push(`Reply-To: ${cleanReplyTo}`);
    }
  }

  const normalizedBody = opts.body.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, '\r\n');
  return `${headers.join('\r\n')}\r\n\r\n${normalizedBody}\r\n`;
}

export function buildAdmissionEmail(input: AdmissionNotificationInput): EmailDraft {
  const target = resolveAdmissionRecipient(input.wingSlug);
  const baseUrl = input.siteUrl.replace(/\/+$/, '');
  const wingDisplay = target.wingLabel ?? input.wingSlug;

  const subject = `[Admission Enquiry · ${input.refCode}] ${wingDisplay} — ${input.studentName}`;
  const lines = [
    `New Admission Enquiry received on Jnanavahini Koppa website`,
    `Routed to: ${target.officeLabel}`,
    '',
    `Reference Code : ${input.refCode}`,
    `Wing           : ${wingDisplay}`,
    `Student Name   : ${input.studentName}`,
    `Parent/Guardian: ${input.parentName}`,
    `Phone          : +91 ${input.phone}`,
    `Email          : ${input.email?.trim() || 'Not provided'}`,
    `Village / Town : ${input.village}`,
    `Bus Needed     : ${input.busNeeded}`,
    `Hostel Needed  : ${input.hostelNeeded}`,
    `Source         : ${input.source?.trim() || 'website'}`,
    '',
    `Open Admissions CRM in Admin Portal:`,
    `${baseUrl}/admin/admissions`,
    '',
    `--`,
    `Automated notification from ${SITE_CONFIG.institution.nameEn}`,
  ];

  return {
    to: target.to,
    replyTo: input.email?.trim() || undefined,
    subject,
    body: lines.join('\n'),
  };
}

export function buildContactEmail(input: ContactNotificationInput): EmailDraft {
  const target = resolveContactRecipient(input.topic);
  const baseUrl = input.siteUrl.replace(/\/+$/, '');
  const prefix = target.urgent ? '[URGENT: Photo Removal]' : '[Website Contact]';

  const subject = `${prefix} ${input.refCode} — ${input.name}`;
  const lines = [
    target.urgent
      ? `URGENT Photo / Data Removal Request (DPDP Privacy Desk)`
      : `New Contact Form Message received on Jnanavahini Koppa website`,
    `Routed to: ${target.officeLabel}`,
    '',
    `Reference Code : ${input.refCode}`,
    `Topic          : ${input.topic}`,
    `Sender Name    : ${input.name}`,
    `Phone          : ${input.phone}`,
    `Email          : ${input.email?.trim() || 'Not provided'}`,
    '',
    `Message:`,
    input.message,
    '',
    `Review in Admin Portal:`,
    `${baseUrl}/admin/admissions`,
    '',
    `--`,
    `Automated notification from ${SITE_CONFIG.institution.nameEn}`,
  ];

  return {
    to: target.to,
    replyTo: input.email?.trim() || undefined,
    subject,
    body: lines.join('\n'),
  };
}

async function defaultCreateEmailMessage(from: string, to: string, raw: string): Promise<unknown> {
  const { EmailMessage } = await import(/* @vite-ignore */ 'cloudflare:email');
  return new EmailMessage(from, to, raw);
}

async function recordEmailAudit(
  db: D1Database | undefined,
  action: 'EMAIL_NOTIFICATION_SENT' | 'EMAIL_NOTIFICATION_FAILED',
  meta: NotificationMeta,
  details: Record<string, unknown>,
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare(
        `INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json)
         VALUES (?, NULL, ?, 'lead', ?, ?)`,
      )
      .bind(
        `aud_${crypto.randomUUID().slice(0, 12)}`,
        action,
        meta.targetId,
        JSON.stringify({ refCode: meta.refCode, kind: meta.kind, ...details }),
      )
      .run();
  } catch {
    // Non-fatal: audit log write failure must never fail form submission
  }
}

export async function sendStaffNotification(
  env: Partial<Env> | undefined,
  draft: EmailDraft,
  meta: NotificationMeta,
  deps?: NotificationDeps,
): Promise<NotificationResult> {
  if (env?.EMAIL_NOTIFICATIONS_ENABLED !== 'true') {
    return { status: 'skipped', reason: 'disabled', intendedTo: draft.to };
  }

  if (!env.NOTIFY_EMAIL) {
    return { status: 'skipped', reason: 'missing_binding', intendedTo: draft.to };
  }

  const from = sanitizeHeaderValue(env.EMAIL_FROM?.trim() || DEFAULT_FROM_EMAIL);
  const override = env.EMAIL_TEST_OVERRIDE?.trim();
  const actualTo = override ? sanitizeHeaderValue(override) : sanitizeHeaderValue(draft.to);
  const overridden = Boolean(override && actualTo.toLowerCase() !== draft.to.toLowerCase());
  const effectiveSubject = overridden ? `[TEST -> ${draft.to}] ${draft.subject}` : draft.subject;

  const raw = buildRfc5322Message({
    from,
    fromName: 'Jnanavahini Koppa Website',
    to: actualTo,
    replyTo: draft.replyTo,
    subject: effectiveSubject,
    body: draft.body,
    now: deps?.now,
  });

  try {
    const createMessage = deps?.createMessage ?? defaultCreateEmailMessage;
    const message = await createMessage(from, actualTo, raw);
    await env.NOTIFY_EMAIL.send(message);

    await recordEmailAudit(env.DB, 'EMAIL_NOTIFICATION_SENT', meta, {
      to: actualTo,
      intendedTo: draft.to,
      overridden,
    });

    return {
      status: 'sent',
      to: actualTo,
      intendedTo: draft.to,
      overridden,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await recordEmailAudit(env.DB, 'EMAIL_NOTIFICATION_FAILED', meta, {
      to: actualTo,
      intendedTo: draft.to,
      overridden,
      error: errorMsg.slice(0, 300),
    });

    return {
      status: 'failed',
      to: actualTo,
      intendedTo: draft.to,
      overridden,
      error: errorMsg,
    };
  }
}
