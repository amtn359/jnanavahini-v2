import { Hono } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { SITE_CONFIG } from '../config/site';
import { parseLang } from '../lib/i18n/t';
import { verifyTurnstileToken } from '../middleware/turnstile';
import { AdmissionEnquirySchema, AlumniRegistrationSchema, generateRefCode } from '../lib/crm';
import { PublicLayout } from '../views/PublicLayout';

export const formRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

function toStringRecord(body: Record<string, string | File | (string | File)[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(body)) {
    out[k] = typeof v === 'string' ? v : '';
  }
  return out;
}

formRoutes.post('/api/forms/admissions', async (c) => {
  const raw = toStringRecord(await c.req.parseBody());
  if (raw.website_hp) return c.text('Rejected', 400);

  const parsed = AdmissionEnquirySchema.safeParse(raw);
  if (!parsed.success) {
    return c.text(`Validation failed: ${parsed.error.issues[0]?.message ?? 'Invalid input'}`, 400);
  }

  const secret = c.env?.TURNSTILE_SECRET;
  if (secret && !secret.startsWith('1x00000000000000000000')) {
    const ok = await verifyTurnstileToken(parsed.data['cf-turnstile-response'], secret, c.req.header('CF-Connecting-IP'));
    if (!ok) return c.text('Turnstile verification failed. Please retry.', 400);
  }

  const refCode = generateRefCode();
  const id = `lead_${crypto.randomUUID().slice(0, 12)}`;
  const d = parsed.data;

  if (c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO leads (id, ref_code, kind, student_name, parent_name, phone, email, wing_slug, village, bus_needed, hostel_needed, source, guardian_consent, stage)
       VALUES (?, ?, 'enquiry', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'new')`,
    )
      .bind(
        id,
        refCode,
        d.student_name,
        d.parent_name,
        d.phone,
        d.email || null,
        d.wing_slug,
        d.village,
        d.bus_needed,
        d.hostel_needed,
        d.source || 'website',
      )
      .run();
  }

  const lang = parseLang(d.lang);
  const waText = `Hello Jnanavahini Koppa, my Admission Enquiry Ref is ${refCode} (${d.student_name}, Wing: ${d.wing_slug}, Village: ${d.village}).`;
  const waHref = `https://wa.me/${SITE_CONFIG.contacts.puc.whatsappNumber}?text=${encodeURIComponent(waText)}`;

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆ ಸ್ವೀಕರಿಸಲಾಗಿದೆ' : 'Admission Enquiry Received',
        description: refCode,
        pathWithoutLang: '/admissions',
        siteUrl: c.env?.SITE_URL || 'https://jnanavahinikoppa.in',
      }}
    >
      <div class="bg-white p-8 rounded-xl border border-forest-600 max-w-xl mx-auto">
        <h1 class="text-2xl font-bold text-forest-900 mb-3">
          {lang === 'kn' ? 'ನಿಮ್ಮ ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆ ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಕೆಯಾಗಿದೆ!' : 'Admission Enquiry Received!'}
        </h1>
        <p class="mb-2">
          Reference Code: <strong class="text-saffron-700">{refCode}</strong>
        </p>
        <p class="text-sm text-slate-700 mb-6">
          Our Koppa admissions desk will contact you within 1 working day. For faster assistance, message us directly on WhatsApp:
        </p>
        <a href={waHref} rel="noopener noreferrer" class="inline-block bg-forest-900 text-white font-semibold px-5 py-2.5 rounded-lg">
          Continue on WhatsApp ({refCode})
        </a>
      </div>
    </PublicLayout>,
    201,
  );
});

formRoutes.post('/api/forms/alumni', async (c) => {
  const raw = toStringRecord(await c.req.parseBody());
  if (raw.website_hp) return c.text('Rejected', 400);

  const parsed = AlumniRegistrationSchema.safeParse(raw);
  if (!parsed.success) {
    return c.text(`Validation failed: ${parsed.error.issues[0]?.message ?? 'Invalid input'}`, 400);
  }

  const secret = c.env?.TURNSTILE_SECRET;
  if (secret && !secret.startsWith('1x00000000000000000000')) {
    const ok = await verifyTurnstileToken(parsed.data['cf-turnstile-response'], secret, c.req.header('CF-Connecting-IP'));
    if (!ok) return c.text('Turnstile verification failed. Please retry.', 400);
  }

  const id = `alum_${crypto.randomUUID().slice(0, 12)}`;
  const d = parsed.data;

  if (c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO alumni_records (id, full_name, father_name, batch_year, wing_studied, education, occupation, organization, city, phone, email, whatsapp_opt_in)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        d.full_name,
        d.father_name,
        d.batch_year,
        d.wing_studied,
        d.education || '',
        d.occupation || '',
        d.organization || '',
        d.city || '',
        d.phone,
        d.email || '',
        d.whatsapp_opt_in === '1' ? 1 : 0,
      )
      .run();
  }

  const lang = parseLang(d.lang);
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: lang === 'kn' ? 'ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿ ನೋಂದಣಿ ಯಶಸ್ವಿ' : 'Alumni Registration Confirmed',
        description: d.full_name,
        pathWithoutLang: '/alumni',
        siteUrl: c.env?.SITE_URL || 'https://jnanavahinikoppa.in',
      }}
    >
      <div class="bg-white p-8 rounded-xl border border-forest-600 max-w-xl mx-auto">
        <h1 class="text-2xl font-bold text-forest-900 mb-3">
          {lang === 'kn' ? 'ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳ ಬಳಗಕ್ಕೆ ಸ್ವಾಗತ!' : 'Welcome to the Jnanavahini Alumni Network!'}
        </h1>
        <p class="text-slate-700">
          Thank you, <strong>{d.full_name}</strong> (Batch {d.batch_year}). Your record has been saved for Silver Jubilee updates.
        </p>
      </div>
    </PublicLayout>,
    201,
  );
});
