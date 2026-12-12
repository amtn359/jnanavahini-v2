import { describe, expect, it, vi } from 'vitest';
import {
  buildAdmissionEmail,
  buildContactEmail,
  buildLoginOtpEmail,
  buildRfc5322Message,
  encodeMimeSubject,
  generateSixDigitOtp,
  maskEmailAddress,
  resolveAdmissionRecipient,
  resolveContactRecipient,
  sendStaffNotification,
} from '../../src/lib/notify-email';

function decodeMimeSubject(raw: string): string {
  const match = raw.match(/^Subject:\s*(.+)$/m);
  const value = (match?.[1] ?? '').trim();
  const b64 = value.match(/^=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=$/);
  if (!b64?.[1]) return value;
  const binary = atob(b64[1]);
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

describe('Native Cloudflare send_email Staff Notifications & Login OTP', () => {
  it('routes PU College wings to PU email and all School wings to School email', () => {
    expect(resolveAdmissionRecipient('puc').to).toBe('jnanavahinipu@gmail.com');
    expect(resolveAdmissionRecipient('puc-science').to).toBe('jnanavahinipu@gmail.com');
    expect(resolveAdmissionRecipient('puc-commerce').to).toBe('jnanavahinipu@gmail.com');

    expect(resolveAdmissionRecipient('shishu').to).toBe('jnanavahinihighschool@gmail.com');
    expect(resolveAdmissionRecipient('shishu-mandira').to).toBe('jnanavahinihighschool@gmail.com');
    expect(resolveAdmissionRecipient('primary').to).toBe('jnanavahinihighschool@gmail.com');
    expect(resolveAdmissionRecipient('highschool').to).toBe('jnanavahinihighschool@gmail.com');
    expect(resolveAdmissionRecipient('high-school').to).toBe('jnanavahinihighschool@gmail.com');
    expect(resolveAdmissionRecipient('navachetana').to).toBe('jnanavahinihighschool@gmail.com');
  });

  it('builds branded HTML + plain-text Admission emails with /admin/leads CTA, Call/WhatsApp links, and optional Bus Needed row', () => {
    const hiddenBusDraft = buildAdmissionEmail({
      refCode: 'JNV-2026-418702',
      studentName: 'Aarav',
      parentName: 'Prakash',
      phone: '9876543210',
      wingSlug: 'primary',
      village: 'Koppa',
      busNeeded: 'No',
      hostelNeeded: 'No',
      showBusOption: false,
      siteUrl: 'https://staging.jnanavahinikoppa.in',
    });

    expect(hiddenBusDraft.body).toContain('https://staging.jnanavahinikoppa.in/admin/leads');
    expect(hiddenBusDraft.body).not.toContain('Bus Needed');
    expect(hiddenBusDraft.html).toContain('https://staging.jnanavahinikoppa.in/admin/leads');
    expect(hiddenBusDraft.html).toContain('tel:+919876543210');
    expect(hiddenBusDraft.html).toContain('https://wa.me/919876543210');
    expect(hiddenBusDraft.html).not.toContain('School Bus Needed');

    const shownBusDraft = buildAdmissionEmail({
      refCode: 'JNV-2026-418703',
      studentName: 'Aarav',
      parentName: 'Prakash',
      phone: '9876543210',
      wingSlug: 'primary',
      village: 'Koppa',
      busNeeded: 'Yes',
      hostelNeeded: 'No',
      showBusOption: true,
      siteUrl: 'https://staging.jnanavahinikoppa.in',
    });

    expect(shownBusDraft.body).toContain('Bus Needed     : Yes');
    expect(shownBusDraft.html).toContain('School Bus Needed');
  });

  it('routes contact & photo-removal requests to Seva Vahini Trust email with /admin/messages CTA and crimson urgent styling', () => {
    const urgentTarget = resolveContactRecipient('photo-removal');
    expect(urgentTarget.to).toBe('sevavahinitrust@gmail.com');
    expect(urgentTarget.urgent).toBe(true);

    const urgentEmail = buildContactEmail({
      refCode: 'JNV-2026-000123',
      name: 'Ramesh Rao',
      phone: '9876543210',
      email: 'ramesh@example.com',
      topic: 'photo-removal',
      message: 'Please remove the annual day photo from gallery.',
      siteUrl: 'https://staging.jnanavahinikoppa.in',
    });
    expect(urgentEmail.to).toBe('sevavahinitrust@gmail.com');
    expect(urgentEmail.subject).toContain('[URGENT: Photo Removal]');
    expect(urgentEmail.replyTo).toBe('ramesh@example.com');
    expect(urgentEmail.body).toContain('https://staging.jnanavahinikoppa.in/admin/messages');
    expect(urgentEmail.html).toContain('#991b1b');
    expect(urgentEmail.html).toContain('Open Messages Inbox');

    const generalEmail = buildContactEmail({
      refCode: 'JNV-2026-000124',
      name: 'Suresh',
      phone: '9876543211',
      topic: 'general',
      message: 'What are the campus visiting hours?',
      siteUrl: 'https://jnanavahinikoppa.in',
    });
    expect(generalEmail.to).toBe('sevavahinitrust@gmail.com');
    expect(generalEmail.subject).toContain('[Website Contact]');
    expect(generalEmail.html).toContain('#14532d');
  });

  it('builds multipart/alternative MIME when HTML is provided and sanitizes CRLF header injection', () => {
    const rawPlain = buildRfc5322Message({
      from: 'noreply@jnanavahinikoppa.in',
      fromName: 'Jnanavahini Koppa',
      to: 'jnanavahinipu@gmail.com',
      replyTo: 'parent@example.com\r\nBcc: attacker@evil.com',
      subject: 'Enquiry\r\nBcc: attacker@evil.com',
      body: 'Line 1\nLine 2',
      now: new Date('2026-12-11T10:00:00Z'),
    });

    const headerBlock = rawPlain.split('\r\n\r\n')[0] ?? '';
    expect(headerBlock).not.toContain('\nBcc:');
    expect(headerBlock).toContain('Subject: Enquiry Bcc: attacker@evil.com');
    expect(headerBlock).not.toContain('Reply-To:');
    expect(rawPlain).toContain('\r\n\r\nLine 1\r\nLine 2\r\n');

    const rawMultipart = buildRfc5322Message({
      from: 'noreply@jnanavahinikoppa.in',
      fromName: 'Jnanavahini Koppa',
      to: 'jnanavahinipu@gmail.com',
      subject: 'Branded Test',
      body: 'Plain fallback',
      html: '<html><body><h1>Hello</h1></body></html>',
      now: new Date('2026-12-11T10:00:00Z'),
    });
    expect(rawMultipart).toContain('Content-Type: multipart/alternative;');
    expect(rawMultipart).toContain('Content-Type: text/plain; charset=UTF-8');
    expect(rawMultipart).toContain('Content-Type: text/html; charset=UTF-8');
    expect(rawMultipart).toContain('<h1>Hello</h1>');

    const kannadaSubject = encodeMimeSubject('ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆ — ರವಿ');
    expect(kannadaSubject.startsWith('=?UTF-8?B?')).toBe(true);
    expect(kannadaSubject.endsWith('?=')).toBe(true);
  });

  it('generates 6-digit OTP codes, masks emails, and gates login_otp on EMAIL_OTP_ENABLED', async () => {
    const code = generateSixDigitOtp();
    expect(code).toMatch(/^\d{6}$/);
    expect(maskEmailAddress('narayana@gmail.com')).toBe('na*****@gmail.com');
    expect(maskEmailAddress('ab@example.com')).toBe('a*@example.com');

    const otpDraft = buildLoginOtpEmail({
      to: 'admin@jnanavahinikoppa.in',
      fullName: 'Principal',
      code: '482913',
      siteUrl: 'https://staging.jnanavahinikoppa.in',
      expiresMinutes: 10,
    });
    expect(otpDraft.subject).toContain('482913');
    expect(otpDraft.body).toContain('482 913');
    expect(otpDraft.html).toContain('482 913');

    const sendSpy = vi.fn().mockResolvedValue(undefined);
    const skipped = await sendStaffNotification(
      { EMAIL_NOTIFICATIONS_ENABLED: 'true', EMAIL_OTP_ENABLED: 'false', NOTIFY_EMAIL: { send: sendSpy } },
      otpDraft,
      { kind: 'login_otp', refCode: 'LOGIN-OTP', targetId: 'usr_1' },
      { createMessage: (from, to, raw) => ({ from, to, raw }) },
    );
    expect(skipped.status).toBe('skipped');
    expect(sendSpy).not.toHaveBeenCalled();

    const sent = await sendStaffNotification(
      { EMAIL_OTP_ENABLED: 'true', NOTIFY_EMAIL: { send: sendSpy } },
      otpDraft,
      { kind: 'login_otp', refCode: 'LOGIN-OTP', targetId: 'usr_1' },
      { createMessage: (from, to, raw) => ({ from, to, raw }) },
    );
    expect(sent.status).toBe('sent');
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it('skips admission/contact notifications when EMAIL_NOTIFICATIONS_ENABLED is not true', async () => {
    const sendSpy = vi.fn().mockResolvedValue(undefined);
    const draft = buildAdmissionEmail({
      refCode: 'JNV-2026-000200',
      studentName: 'Aarav',
      parentName: 'Prakash',
      phone: '9876543210',
      wingSlug: 'puc-science',
      village: 'Koppa',
      busNeeded: 'Yes',
      hostelNeeded: 'No',
      siteUrl: 'https://staging.jnanavahinikoppa.in',
    });

    const res = await sendStaffNotification(
      { EMAIL_NOTIFICATIONS_ENABLED: 'false', NOTIFY_EMAIL: { send: sendSpy } },
      draft,
      { kind: 'admission_enquiry', refCode: 'JNV-2026-000200', targetId: 'lead_1' },
      { createMessage: (from, to, raw) => ({ from, to, raw }) },
    );

    expect(res.status).toBe('skipped');
    expect(res.reason).toBe('disabled');
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('redirects to EMAIL_TEST_OVERRIDE on staging without emailing real school/PU inboxes', async () => {
    const sentPayloads: Array<{ from: string; to: string; raw: string }> = [];
    const sendSpy = vi.fn(async (msg: unknown) => {
      sentPayloads.push(msg as { from: string; to: string; raw: string });
    });

    const draft = buildAdmissionEmail({
      refCode: 'JNV-2026-000201',
      studentName: 'Ananya',
      parentName: 'Meera',
      phone: '9876543210',
      wingSlug: 'puc',
      village: 'Hariharapura',
      busNeeded: 'No',
      hostelNeeded: 'Yes',
      siteUrl: 'https://staging.jnanavahinikoppa.in',
    });

    const res = await sendStaffNotification(
      {
        EMAIL_NOTIFICATIONS_ENABLED: 'true',
        EMAIL_FROM: 'noreply@jnanavahinikoppa.in',
        EMAIL_TEST_OVERRIDE: 'qa-tester@example.com',
        NOTIFY_EMAIL: { send: sendSpy },
      },
      draft,
      { kind: 'admission_enquiry', refCode: 'JNV-2026-000201', targetId: 'lead_2' },
      { createMessage: (from, to, raw) => ({ from, to, raw }) },
    );

    expect(res.status).toBe('sent');
    expect(res.to).toBe('qa-tester@example.com');
    expect(res.intendedTo).toBe('jnanavahinipu@gmail.com');
    expect(res.overridden).toBe(true);
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0]?.to).toBe('qa-tester@example.com');
    expect(decodeMimeSubject(sentPayloads[0]?.raw ?? '')).toContain('[TEST -> jnanavahinipu@gmail.com]');
  });

  it('handles send_email errors gracefully without throwing so form submissions never fail', async () => {
    const sendSpy = vi.fn().mockRejectedValue(new Error('Destination address not verified'));
    const auditInserts: unknown[][] = [];
    const mockDb = {
      prepare: () => ({
        bind: (...args: unknown[]) => ({
          run: async () => {
            auditInserts.push(args);
            return { success: true };
          },
        }),
      }),
    } as unknown as D1Database;

    const draft = buildAdmissionEmail({
      refCode: 'JNV-2026-000202',
      studentName: 'Kiran',
      parentName: 'Mohan',
      phone: '9876543210',
      wingSlug: 'highschool',
      village: 'Koppa',
      busNeeded: 'Yes',
      hostelNeeded: 'No',
      siteUrl: 'https://jnanavahinikoppa.in',
    });

    const res = await sendStaffNotification(
      {
        DB: mockDb,
        EMAIL_NOTIFICATIONS_ENABLED: 'true',
        NOTIFY_EMAIL: { send: sendSpy },
      },
      draft,
      { kind: 'admission_enquiry', refCode: 'JNV-2026-000202', targetId: 'lead_3' },
      { createMessage: (from, to, raw) => ({ from, to, raw }) },
    );

    expect(res.status).toBe('failed');
    expect(res.error).toContain('Destination address not verified');
    expect(auditInserts).toHaveLength(1);
    expect(auditInserts[0]?.[1]).toBe('EMAIL_NOTIFICATION_FAILED');
  });
});
