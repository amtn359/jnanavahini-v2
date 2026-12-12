import { Hono, type Context } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { SITE_CONFIG } from '../config/site';
import { parseLang } from '../lib/i18n/t';
import { verifyTurnstileToken } from '../middleware/turnstile';
import { AdmissionEnquirySchema, AlumniRegistrationSchema, generateRefCode } from '../lib/crm';
import { buildAdmissionEmail, buildContactEmail, sendStaffNotification } from '../lib/notify-email';
import { PublicLayout } from '../views/PublicLayout';

export const formRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

function toStringRecord(body: Record<string, string | File | (string | File)[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(body)) {
    out[k] = typeof v === 'string' ? v : '';
  }
  return out;
}

function scheduleBackground(
  c: Context<{ Bindings: Env; Variables: AuthVariables }>,
  task: Promise<unknown>,
): void {
  try {
    c.executionCtx.waitUntil(task);
  } catch {
    // In unit tests or runtimes without ExecutionContext, avoid unhandled rejection
    void task.catch(() => undefined);
  }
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
  const siteUrl = c.env?.SITE_URL || 'https://jnanavahinikoppa.in';

  let showBusOption = false;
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

    try {
      const busSetting = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'show_school_bus_option'")
        .first<{ value: string }>();
      showBusOption = busSetting?.value === '1' || busSetting?.value === 'true';
    } catch {
      showBusOption = false;
    }
  }

  const emailDraft = buildAdmissionEmail({
    refCode,
    studentName: d.student_name,
    parentName: d.parent_name,
    phone: d.phone,
    email: d.email || undefined,
    wingSlug: d.wing_slug,
    village: d.village,
    busNeeded: d.bus_needed,
    hostelNeeded: d.hostel_needed,
    showBusOption,
    source: d.source || 'website',
    siteUrl,
  });
  scheduleBackground(
    c,
    sendStaffNotification(c.env, emailDraft, {
      kind: 'admission_enquiry',
      refCode,
      targetId: id,
    }),
  );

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
        siteUrl,
      }}
    >
      <div class="bg-white p-8 rounded-2xl border border-forest-600 max-w-xl mx-auto shadow-sm">
        <span class="inline-block text-xs font-bold uppercase tracking-wider bg-emerald-50 text-forest-800 px-3 py-1 rounded-full mb-3">
          {lang === 'kn' ? 'ದೃಢೀಕರಣ' : 'Confirmation'} · {refCode}
        </span>
        <h1 class="font-heading text-2xl font-bold text-forest-900 mb-3">
          {lang === 'kn' ? 'ನಿಮ್ಮ ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆ ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಕೆಯಾಗಿದೆ!' : 'Admission Enquiry Received!'}
        </h1>
        <p class="mb-2 text-sm text-slate-800">
          {lang === 'kn' ? 'ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ:' : 'Reference Code:'}{' '}
          <strong class="text-saffron-700">{refCode}</strong>
        </p>
        <p class="text-sm text-slate-700 mb-6 leading-relaxed">
          {lang === 'kn'
            ? 'ನಮ್ಮ ಕೊಪ್ಪ ಪ್ರವೇಶಾತಿ ಕಚೇರಿಯು 1 ಕೆಲಸದ ದಿನದೊಳಗೆ ನಿಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ. ತ್ವರಿತ ಸಹಾಯಕ್ಕಾಗಿ ನೇರವಾಗಿ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಸಂದೇಶ ಕಳುಹಿಸಿ:'
            : 'Our Koppa admissions desk will contact you within 1 working day. For faster assistance, message us directly on WhatsApp:'}
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <a href={waHref} rel="noopener noreferrer" class="inline-flex items-center justify-center bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors">
            {lang === 'kn' ? `ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಮುಂದುವರಿಸಿ (${refCode})` : `Continue on WhatsApp (${refCode})`}
          </a>
          <a href={`/${lang}/admissions`} class="inline-flex items-center gap-1.5 border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors">
            ← {lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ' : 'Back to Admissions'}
          </a>
        </div>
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
      <div class="bg-white p-8 rounded-2xl border border-forest-600 max-w-xl mx-auto shadow-sm space-y-4">
        <span class="inline-block text-xs font-bold uppercase tracking-wider bg-emerald-50 text-forest-800 px-3 py-1 rounded-full">
          {lang === 'kn' ? 'ನೋಂದಣಿ ದೃಢೀಕರಣ' : 'Registration Confirmed'} · {d.batch_year}
        </span>
        <h1 class="font-heading text-2xl font-bold text-forest-900">
          {lang === 'kn' ? 'ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್ ಬಳಗಕ್ಕೆ ಸ್ವಾಗತ!' : 'Welcome to Poorvachatra Parishat!'}
        </h1>
        <p class="text-sm text-slate-700 leading-relaxed">
          {lang === 'kn' ? (
            <>
              ಧನ್ಯವಾದಗಳು, <strong>{d.full_name}</strong> (ಬ್ಯಾಚ್ {d.batch_year}). ರಜತ ಮಹೋತ್ಸವದ ಮಾಹಿತಿಗಾಗಿ ನಿಮ್ಮ ವಿವರವನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ.
            </>
          ) : (
            <>
              Thank you, <strong>{d.full_name}</strong> (Batch {d.batch_year}). Your record has been saved for Silver Jubilee updates.
            </>
          )}
        </p>
        <div class="pt-2 flex flex-wrap items-center gap-3">
          <a href={`/${lang}/alumni`} class="inline-flex items-center gap-1.5 bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors">
            ← {lang === 'kn' ? 'ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳ ಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ' : 'Back to Alumni'}
          </a>
          <a href={`/${lang}`} class="inline-flex items-center gap-1.5 border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors">
            {lang === 'kn' ? 'ಮುಖಪುಟ' : 'Home'}
          </a>
        </div>
      </div>
    </PublicLayout>,
    201,
  );
});

formRoutes.post('/api/forms/contact', async (c) => {
  const raw = toStringRecord(await c.req.parseBody());
  if (raw.website_hp) return c.text('Rejected', 400);

  const name = (raw.name ?? '').trim().slice(0, 120);
  const phone = (raw.phone ?? '').trim().slice(0, 30);
  const email = (raw.email ?? '').trim().slice(0, 160);
  const topic = (raw.topic ?? 'general').trim().slice(0, 40) || 'general';
  const message = (raw.message ?? '').trim().slice(0, 2000);
  const lang = parseLang(raw.lang);

  if (name.length < 2 || phone.length < 7 || message.length < 5) {
    return c.text('Validation failed: Please provide your name, valid phone number, and a brief message.', 400);
  }

  const secret = c.env?.TURNSTILE_SECRET;
  if (secret && !secret.startsWith('1x00000000000000000000')) {
    const ok = await verifyTurnstileToken(raw['cf-turnstile-response'], secret, c.req.header('CF-Connecting-IP'));
    if (!ok) return c.text('Turnstile verification failed. Please retry.', 400);
  }

  const refCode = generateRefCode();
  const id = `msg_${crypto.randomUUID().slice(0, 12)}`;
  const siteUrl = c.env?.SITE_URL || 'https://jnanavahinikoppa.in';

  if (c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO leads (id, ref_code, kind, student_name, parent_name, phone, email, wing_slug, village, source, message, guardian_consent, stage)
       VALUES (?, ?, 'contact', NULL, ?, ?, ?, NULL, NULL, ?, ?, 1, 'new')`,
    )
      .bind(id, refCode, name, phone, email || null, `contact:${topic}`, message)
      .run();

    try {
      await c.env.DB.prepare(
        `INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json)
         VALUES (?, NULL, 'contact_form_submitted', 'lead', ?, ?)`,
      )
        .bind(`aud_${crypto.randomUUID().slice(0, 12)}`, id, JSON.stringify({ refCode, topic }))
        .run();
    } catch {
      // Non-fatal audit log fallback
    }
  }

  const isPhotoRemoval = topic === 'photo-removal';
  const contactEmailDraft = buildContactEmail({
    refCode,
    name,
    phone,
    email: email || undefined,
    topic,
    message,
    siteUrl,
  });
  scheduleBackground(
    c,
    sendStaffNotification(c.env, contactEmailDraft, {
      kind: isPhotoRemoval ? 'photo_removal' : 'contact_form',
      refCode,
      targetId: id,
    }),
  );

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: lang === 'kn' ? 'ನಿಮ್ಮ ಸಂದೇಶ ಸ್ವೀಕರಿಸಲಾಗಿದೆ' : 'Message Received',
        description: refCode,
        pathWithoutLang: '/contact',
        siteUrl,
      }}
    >
      <div class="bg-white p-8 rounded-2xl border border-forest-600 max-w-xl mx-auto space-y-4 shadow-sm">
        <span class="inline-block text-xs font-bold uppercase tracking-wider bg-forest-50 text-forest-800 px-3 py-1 rounded-full">
          {lang === 'kn' ? 'ದೃಢೀಕರಣ' : 'Confirmation'} · {refCode}
        </span>
        <h1 class="font-heading text-2xl font-bold text-forest-900">
          {isPhotoRemoval
            ? lang === 'kn'
              ? 'ಫೋಟೋ / ಮಾಹಿತಿ ತೆಗೆದುಹಾಕುವ ವಿನಂತಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ'
              : 'Photo / Data Removal Request Received'
            : lang === 'kn'
              ? 'ನಿಮ್ಮ ಸಂದೇಶ ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಕೆಯಾಗಿದೆ!'
              : 'Your Message Has Been Received!'}
        </h1>
        <p class="text-sm text-slate-700 leading-relaxed">
          {lang === 'kn'
            ? `ಧನ್ಯವಾದಗಳು, ${name}. ನಿಮ್ಮ ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ ${refCode}. ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ / ಕ್ಯಾಂಪಸ್ ಕಚೇರಿಯು 1–2 ಕೆಲಸದ ದಿನಗಳಲ್ಲಿ ನಿಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ.`
            : `Thank you, ${name}. Your reference code is ${refCode}. Our Koppa campus office / Seva Vahini Trust Grievance Desk will respond within 1–2 working days.`}
        </p>
        <div class="pt-2">
          <a href={`/${lang}/contact`} class="inline-flex items-center gap-1.5 bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold px-5 py-2.5 rounded-xl">
            ← {lang === 'kn' ? 'ಸಂಪರ್ಕ ಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ' : 'Back to Contact Page'}
          </a>
        </div>
      </div>
    </PublicLayout>,
    201,
  );
});
