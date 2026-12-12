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
  html?: string;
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
  showBusOption?: boolean;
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

export interface LoginOtpInput {
  to: string;
  fullName: string;
  code: string;
  siteUrl: string;
  expiresMinutes?: number;
}

export interface NotificationMeta {
  kind: 'admission_enquiry' | 'contact_form' | 'photo_removal' | 'login_otp';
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

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateSixDigitOtp(): string {
  const buf = crypto.getRandomValues(new Uint32Array(1));
  const num = 100000 + ((buf[0] ?? 0) % 900000);
  return String(num);
}

export function maskEmailAddress(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  if (!domain) return email;
  if (local.length <= 2) return `${local[0] ?? '*'}*@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(5, Math.max(2, local.length - 2)))}@${domain}`;
}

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
  if (isPrintableAscii(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${utf8ToBase64(clean)}?=`;
}

function normalizeCrlf(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, '\r\n');
}

export function buildRfc5322Message(opts: {
  from: string;
  fromName?: string;
  to: string;
  replyTo?: string;
  subject: string;
  body: string;
  html?: string;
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
  ];

  if (opts.replyTo && opts.replyTo.trim()) {
    const cleanReplyTo = sanitizeHeaderValue(opts.replyTo);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanReplyTo)) {
      headers.push(`Reply-To: ${cleanReplyTo}`);
    }
  }

  const normalizedBody = normalizeCrlf(opts.body);

  if (!opts.html) {
    headers.push('Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit');
    return `${headers.join('\r\n')}\r\n\r\n${normalizedBody}\r\n`;
  }

  const boundary = `jnv_alt_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
  const normalizedHtml = normalizeCrlf(opts.html);

  return [
    headers.join('\r\n'),
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    normalizedBody,
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    normalizedHtml,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

function renderEmailShell(opts: {
  headerBg: string;
  badgeText: string;
  badgeBg: string;
  badgeColor: string;
  title: string;
  subtitle: string;
  contentHtml: string;
  footerNote?: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:16px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
    <tr>
      <td style="background:${opts.headerBg};padding:20px 24px;">
        <div style="display:inline-block;background:${opts.badgeBg};color:${opts.badgeColor};font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;padding:4px 10px;border-radius:999px;margin-bottom:10px;">
          ${escapeHtml(opts.badgeText)}
        </div>
        <h1 style="margin:0;color:#ffffff;font-size:20px;line-height:1.3;font-weight:700;">${escapeHtml(opts.title)}</h1>
        <p style="margin:6px 0 0;color:#d1fae5;font-size:13px;line-height:1.4;">${escapeHtml(opts.subtitle)}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px;">
        ${opts.contentHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;line-height:1.5;">
        ${escapeHtml(opts.footerNote ?? `Automated notification from ${SITE_CONFIG.institution.nameEn}`)}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderDetailRow(label: string, valueHtml: string): string {
  return `<tr>
    <td style="padding:8px 12px 8px 0;font-size:13px;color:#64748b;font-weight:600;width:38%;vertical-align:top;border-bottom:1px solid #f1f5f9;">${escapeHtml(label)}</td>
    <td style="padding:8px 0;font-size:13px;color:#0f172a;font-weight:500;vertical-align:top;border-bottom:1px solid #f1f5f9;">${valueHtml}</td>
  </tr>`;
}

export function buildAdmissionEmail(input: AdmissionNotificationInput): EmailDraft {
  const target = resolveAdmissionRecipient(input.wingSlug);
  const baseUrl = input.siteUrl.replace(/\/+$/, '');
  const crmUrl = `${baseUrl}/admin/leads`;
  const wingDisplay = target.wingLabel ?? input.wingSlug;
  const cleanDigits = input.phone.replace(/[^0-9]/g, '');
  const waPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
  const waGreeting = `Namaste ${input.parentName}, thank you for your admission enquiry (${input.refCode}) for ${input.studentName} (${wingDisplay}) at Jnanavahini Institutions, Koppa. How may we assist you?`;
  const waHref = `https://wa.me/${waPhone}?text=${encodeURIComponent(waGreeting)}`;
  const telHref = `tel:+91${cleanDigits.slice(-10)}`;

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
  ];
  if (input.showBusOption) {
    lines.push(`Bus Needed     : ${input.busNeeded}`);
  }
  lines.push(
    `Hostel Needed  : ${input.hostelNeeded}`,
    `Source         : ${input.source?.trim() || 'website'}`,
    '',
    `Open Admissions CRM in Admin Portal:`,
    crmUrl,
    '',
    `--`,
    `Automated notification from ${SITE_CONFIG.institution.nameEn}`,
  );

  const detailRows = [
    renderDetailRow('Reference Code', `<strong style="color:#b45309;">${escapeHtml(input.refCode)}</strong>`),
    renderDetailRow('Wing', `<span style="display:inline-block;background:#ecfdf5;color:#14532d;border:1px solid #a7f3d0;padding:2px 8px;border-radius:6px;font-weight:700;font-size:12px;">${escapeHtml(wingDisplay)}</span>`),
    renderDetailRow('Student Name', `<strong>${escapeHtml(input.studentName)}</strong>`),
    renderDetailRow('Parent / Guardian', escapeHtml(input.parentName)),
    renderDetailRow('Phone', `<a href="${escapeHtml(telHref)}" style="color:#14532d;font-weight:700;text-decoration:none;">+91 ${escapeHtml(input.phone)}</a>`),
    renderDetailRow('Email', input.email?.trim() ? `<a href="mailto:${escapeHtml(input.email.trim())}" style="color:#0369a1;text-decoration:none;">${escapeHtml(input.email.trim())}</a>` : '<span style="color:#94a3b8;">Not provided</span>'),
    renderDetailRow('Village / Town', escapeHtml(input.village)),
  ];
  if (input.showBusOption) {
    detailRows.push(renderDetailRow('School Bus Needed', escapeHtml(input.busNeeded)));
  }
  detailRows.push(
    renderDetailRow('PU Hostel Needed', escapeHtml(input.hostelNeeded)),
    renderDetailRow('Source', escapeHtml(input.source?.trim() || 'website')),
  );

  const contentHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:20px;">
      ${detailRows.join('')}
    </table>
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:4px;">
      <tr>
        <td style="padding:0 8px 8px 0;">
          <a href="${escapeHtml(telHref)}" style="display:inline-block;background:#14532d;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:10px 16px;border-radius:8px;">Call Parent</a>
        </td>
        <td style="padding:0 8px 8px 0;">
          <a href="${escapeHtml(waHref)}" style="display:inline-block;background:#15803d;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:10px 16px;border-radius:8px;">WhatsApp Parent</a>
        </td>
        <td style="padding:0 0 8px 0;">
          <a href="${escapeHtml(crmUrl)}" style="display:inline-block;background:#f8fafc;color:#14532d;border:1px solid #cbd5e1;font-size:13px;font-weight:700;text-decoration:none;padding:9px 15px;border-radius:8px;">Open Admissions CRM →</a>
        </td>
      </tr>
    </table>`;

  const html = renderEmailShell({
    headerBg: '#14532d',
    badgeText: `Admission Enquiry · ${input.refCode}`,
    badgeBg: '#f59e0b',
    badgeColor: '#14532d',
    title: `${input.studentName} — ${wingDisplay}`,
    subtitle: `Routed to ${target.officeLabel}`,
    contentHtml,
  });

  return {
    to: target.to,
    replyTo: input.email?.trim() || undefined,
    subject,
    body: lines.join('\n'),
    html,
  };
}

export function buildContactEmail(input: ContactNotificationInput): EmailDraft {
  const target = resolveContactRecipient(input.topic);
  const baseUrl = input.siteUrl.replace(/\/+$/, '');
  const inboxUrl = `${baseUrl}/admin/messages`;
  const prefix = target.urgent ? '[URGENT: Photo Removal]' : '[Website Contact]';
  const cleanDigits = input.phone.replace(/[^0-9]/g, '');
  const telHref = cleanDigits.length >= 7 ? `tel:${cleanDigits.length === 10 ? `+91${cleanDigits}` : cleanDigits}` : '';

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
    `Review in Admin Messages Inbox:`,
    inboxUrl,
    '',
    `--`,
    `Automated notification from ${SITE_CONFIG.institution.nameEn}`,
  ];

  const detailRows = [
    renderDetailRow('Reference Code', `<strong>${escapeHtml(input.refCode)}</strong>`),
    renderDetailRow('Topic', escapeHtml(input.topic)),
    renderDetailRow('Sender Name', `<strong>${escapeHtml(input.name)}</strong>`),
    renderDetailRow('Phone', telHref ? `<a href="${escapeHtml(telHref)}" style="color:#14532d;font-weight:700;text-decoration:none;">${escapeHtml(input.phone)}</a>` : escapeHtml(input.phone)),
    renderDetailRow('Email', input.email?.trim() ? `<a href="mailto:${escapeHtml(input.email.trim())}" style="color:#0369a1;text-decoration:none;">${escapeHtml(input.email.trim())}</a>` : '<span style="color:#94a3b8;">Not provided</span>'),
  ];

  const contentHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:16px;">
      ${detailRows.join('')}
    </table>
    <div style="background:#f8fafc;border-left:4px solid ${target.urgent ? '#dc2626' : '#14532d'};padding:12px 14px;border-radius:0 8px 8px 0;margin-bottom:20px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px;">Message</div>
      <div style="font-size:13px;color:#0f172a;line-height:1.6;white-space:pre-wrap;">${escapeHtml(input.message)}</div>
    </div>
    <table role="presentation" cellspacing="0" cellpadding="0">
      <tr>
        ${telHref ? `<td style="padding:0 8px 8px 0;"><a href="${escapeHtml(telHref)}" style="display:inline-block;background:#14532d;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:10px 16px;border-radius:8px;">Call Sender</a></td>` : ''}
        <td style="padding:0 0 8px 0;">
          <a href="${escapeHtml(inboxUrl)}" style="display:inline-block;background:${target.urgent ? '#991b1b' : '#f8fafc'};color:${target.urgent ? '#ffffff' : '#14532d'};border:1px solid ${target.urgent ? '#991b1b' : '#cbd5e1'};font-size:13px;font-weight:700;text-decoration:none;padding:9px 15px;border-radius:8px;">Open Messages Inbox →</a>
        </td>
      </tr>
    </table>`;

  const html = renderEmailShell({
    headerBg: target.urgent ? '#991b1b' : '#14532d',
    badgeText: target.urgent ? `URGENT · Photo Removal · ${input.refCode}` : `Website Contact · ${input.refCode}`,
    badgeBg: target.urgent ? '#fef2f2' : '#f59e0b',
    badgeColor: target.urgent ? '#991b1b' : '#14532d',
    title: target.urgent ? `DPDP Photo Removal Request — ${input.name}` : `New Message from ${input.name}`,
    subtitle: `Routed to ${target.officeLabel}`,
    contentHtml,
  });

  return {
    to: target.to,
    replyTo: input.email?.trim() || undefined,
    subject,
    body: lines.join('\n'),
    html,
  };
}

export function buildLoginOtpEmail(input: LoginOtpInput): EmailDraft {
  const mins = input.expiresMinutes ?? 10;
  const spacedCode = input.code.length === 6 ? `${input.code.slice(0, 3)} ${input.code.slice(3)}` : input.code;
  const subject = `[Jnanavahini Admin] Your 6-digit login code: ${input.code}`;
  const lines = [
    `Hello ${input.fullName || 'Staff Member'},`,
    '',
    `Use this 6-digit verification code to complete your Jnanavahini Staff Admin sign-in:`,
    '',
    `    ${spacedCode}`,
    '',
    `This code expires in ${mins} minutes and can only be used once.`,
    `Site: ${input.siteUrl}`,
    '',
    `If you did not try to sign in, you can safely ignore this email and consider updating your password.`,
    '',
    `--`,
    `${SITE_CONFIG.institution.nameEn}`,
  ];

  const contentHtml = `
    <p style="margin:0 0 14px;font-size:14px;color:#334155;line-height:1.5;">
      Hello <strong>${escapeHtml(input.fullName || 'Staff Member')}</strong>,<br />
      Enter this 6-digit verification code to complete your Staff Admin sign-in:
    </p>
    <div style="text-align:center;background:#f0fdf4;border:2px dashed #15803d;border-radius:12px;padding:18px 16px;margin:18px 0;">
      <div style="font-size:32px;font-weight:800;letter-spacing:0.22em;color:#14532d;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
        ${escapeHtml(spacedCode)}
      </div>
      <div style="margin-top:8px;font-size:12px;color:#166534;font-weight:600;">
        Expires in ${mins} minutes · Single-use code
      </div>
    </div>
    <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
      If you did not request this sign-in on <strong>${escapeHtml(input.siteUrl)}</strong>, you can ignore this email and change your staff password.
    </p>`;

  const html = renderEmailShell({
    headerBg: '#14532d',
    badgeText: 'Staff Admin Security',
    badgeBg: '#f59e0b',
    badgeColor: '#14532d',
    title: 'Your 6-Digit Sign-In Code',
    subtitle: 'Two-step verification for Jnanavahini Staff Admin',
    contentHtml,
  });

  return {
    to: input.to,
    subject,
    body: lines.join('\n'),
    html,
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
         VALUES (?, NULL, ?, ?, ?, ?)`,
      )
      .bind(
        `aud_${crypto.randomUUID().slice(0, 12)}`,
        action,
        meta.kind === 'login_otp' ? 'user' : 'lead',
        meta.targetId,
        JSON.stringify({ refCode: meta.refCode, kind: meta.kind, ...details }),
      )
      .run();
  } catch {
    // Non-fatal: audit log write failure must never fail request
  }
}

export async function sendStaffNotification(
  env: Partial<Env> | undefined,
  draft: EmailDraft,
  meta: NotificationMeta,
  deps?: NotificationDeps,
): Promise<NotificationResult> {
  const isOtp = meta.kind === 'login_otp';
  const enabled = isOtp
    ? env?.EMAIL_OTP_ENABLED === 'true'
    : env?.EMAIL_NOTIFICATIONS_ENABLED === 'true';

  if (!enabled) {
    return { status: 'skipped', reason: 'disabled', intendedTo: draft.to };
  }

  if (!env?.NOTIFY_EMAIL) {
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
    html: draft.html,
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
