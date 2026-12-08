import { Hono } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { SITE_CONFIG } from '../config/site';
import { parseLang, t } from '../lib/i18n/t';
import { pucCourseJsonLd } from '../lib/seo';
import { searchContent } from '../lib/search';
import { PublicLayout } from '../views/PublicLayout';

export const publicRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

function getSiteUrl(env: Env | undefined): string {
  return env?.SITE_URL || 'https://jnanavahinikoppa.in';
}

publicRoutes.get('/:lang{(en|kn)}/', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const nonce = c.get('cspNonce') ?? '';
  const db = c.env?.DB;

  const wings = db
    ? (
        await db
          .prepare(
            `SELECT d.slug, di.name, di.short_desc
             FROM departments d
             JOIN departments_i18n di ON di.department_id = d.id AND di.lang = ?
             WHERE d.is_active = 1
             ORDER BY d.sort_order`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  const notices = db
    ? (
        await db
          .prepare(
            `SELECT p.slug, pi.title, pi.excerpt
             FROM posts p
             JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
             WHERE p.status = 'published'
             ORDER BY p.is_pinned DESC, p.publish_at DESC
             LIMIT 5`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={nonce}
      meta={{
        lang,
        title: t(lang, 'nav.home'),
        description: t(lang, 'site.tagline'),
        pathWithoutLang: '/',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <section class="bg-forest-900 text-white rounded-2xl p-8 mb-8 border-b-4 border-saffron-500">
        <p class="text-saffron-500 font-semibold text-sm mb-2">{t(lang, 'home.hero_badge')}</p>
        <h1 class="text-3xl md:text-4xl font-bold mb-3">{t(lang, 'home.hero_title')}</h1>
        <p class="text-forest-50 max-w-3xl mb-6">{t(lang, 'home.hero_sub')}</p>
        <div class="flex flex-wrap gap-3">
          <a href={`/${lang}/admissions`} class="bg-saffron-500 text-forest-900 font-bold px-5 py-2.5 rounded-lg">
            {t(lang, 'home.cta_admissions')}
          </a>
          <a href={`/${lang}/donate`} class="border border-white text-white font-semibold px-5 py-2.5 rounded-lg">
            {t(lang, 'home.cta_donate')}
          </a>
        </div>
      </section>

      <section class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        {(['home.stat_years', 'home.stat_sslc', 'home.stat_meals', 'home.stat_seva'] as const).map((k) => (
          <div class="bg-white border border-forest-50 rounded-xl p-4 shadow-sm text-center font-semibold text-forest-900">
            {t(lang, k)}
          </div>
        ))}
      </section>

      <section class="mb-10">
        <h2 class="text-2xl font-bold text-forest-900 mb-4">{t(lang, 'home.wings_heading')}</h2>
        <div class="grid md:grid-cols-3 gap-5">
          {wings.map((w) => (
            <a href={`/${lang}/wings/${w.slug}`} class="block bg-white p-5 rounded-xl border border-slate-200 hover:border-forest-600 shadow-sm">
              <h3 class="font-bold text-lg text-forest-900 mb-1">{w.name}</h3>
              <p class="text-sm text-slate-700">{w.short_desc}</p>
            </a>
          ))}
        </div>
      </section>

      <section>
        <h2 class="text-2xl font-bold text-forest-900 mb-4">{t(lang, 'home.notices_heading')}</h2>
        <ul class="space-y-3">
          {notices.map((n) => (
            <li class="bg-white p-4 rounded-xl border border-slate-200">
              <a href={`/${lang}/notices/${n.slug}`} class="font-semibold text-forest-800 hover:underline">
                {n.title}
              </a>
              <p class="text-sm text-slate-700 mt-1">{n.excerpt}</p>
            </li>
          ))}
        </ul>
      </section>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/about', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'nav.about'),
        description: SITE_CONFIG.institution.guidance,
        pathWithoutLang: '/about',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.about')}</h1>
      <p class="mb-4">{t(lang, 'home.hero_sub')}</p>
      <p class="text-slate-700">{SITE_CONFIG.institution.address} · Founded {SITE_CONFIG.institution.founded}.</p>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/wings', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const wings = db
    ? (
        await db
          .prepare(
            `SELECT d.slug, di.name, di.short_desc
             FROM departments d
             JOIN departments_i18n di ON di.department_id = d.id AND di.lang = ?
             ORDER BY d.sort_order`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'nav.wings'),
        description: t(lang, 'home.wings_heading'),
        pathWithoutLang: '/wings',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-6">{t(lang, 'home.wings_heading')}</h1>
      <div class="grid md:grid-cols-2 gap-6">
        {wings.map((w) => (
          <a href={`/${lang}/wings/${w.slug}`} class="bg-white p-6 rounded-xl border border-slate-200 hover:border-forest-600">
            <h2 class="text-xl font-bold text-forest-900 mb-2">{w.name}</h2>
            <p class="text-slate-700">{w.short_desc}</p>
          </a>
        ))}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/wings/:slug', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const slug = c.req.param('slug');
  const db = c.env?.DB;
  const wing = db
    ? await db
        .prepare(
          `SELECT d.id, d.slug, di.name, di.short_desc
           FROM departments d
           JOIN departments_i18n di ON di.department_id = d.id AND di.lang = ?
           WHERE d.slug = ?`,
        )
        .bind(lang, slug)
        .first<Record<string, string>>()
    : null;

  const programs =
    db && wing
      ? (
          await db
            .prepare(
              `SELECT p.code, pi.title, pi.summary, pi.eligibility
               FROM programs p
               JOIN programs_i18n pi ON pi.program_id = p.id AND pi.lang = ?
               WHERE p.department_id = ?
               ORDER BY p.sort_order`,
            )
            .bind(lang, wing.id)
            .all<Record<string, string>>()
        ).results ?? []
      : [];

  const title = wing?.name ?? slug.toUpperCase();
  const siteUrl = getSiteUrl(c.env);

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title,
        description: wing?.short_desc ?? t(lang, 'site.tagline'),
        pathWithoutLang: `/wings/${slug}`,
        siteUrl,
        ogImage: slug === 'navachetana' ? `${siteUrl}/assets/og_share_navachetana.jpg` : undefined,
        jsonLd: slug === 'puc' ? [pucCourseJsonLd(siteUrl)] : [],
      }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-3">{title}</h1>
      <p class="text-slate-800 mb-6">{wing?.short_desc ?? ''}</p>
      {programs.length > 0 ? (
        <div class="grid md:grid-cols-2 gap-4">
          {programs.map((pr) => (
            <div class="bg-white p-5 rounded-xl border border-slate-200">
              <h2 class="font-bold text-forest-900 text-lg">{pr.title}</h2>
              <p class="text-sm text-slate-700 mt-1">{pr.summary}</p>
              <p class="text-xs text-saffron-700 font-medium mt-2">{pr.eligibility}</p>
            </div>
          ))}
        </div>
      ) : null}
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/admissions', (c) => {
  const lang = parseLang(c.req.param('lang'));
  const waNum = SITE_CONFIG.contacts.puc.whatsappNumber;
  const waHref = `https://wa.me/${waNum}?text=${encodeURIComponent('Hello Jnanavahini Koppa, I would like admission details for 2026-27.')}`;

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'admissions.title'),
        description: t(lang, 'admissions.subtitle'),
        pathWithoutLang: '/admissions',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-2">{t(lang, 'admissions.title')}</h1>
      <p class="text-slate-700 mb-3">{t(lang, 'admissions.subtitle')}</p>
      <p class="bg-saffron-50 border border-saffron-500 text-saffron-700 font-medium p-3 rounded-lg mb-6">
        {t(lang, 'admissions.concession')}
      </p>

      <div class="mb-6">
        <a href={waHref} rel="noopener noreferrer" class="inline-block bg-forest-800 text-white font-semibold px-5 py-2.5 rounded-lg">
          {t(lang, 'admissions.whatsapp_cta')}
        </a>
      </div>

      <form method="post" action="/api/forms/admissions" class="bg-white p-6 rounded-xl border border-slate-200 space-y-4 max-w-2xl">
        <input type="hidden" name="lang" value={lang} />
        <input type="text" name="website_hp" tabindex={-1} autocomplete="off" class="hidden" aria-hidden="true" />
        <div>
          <label class="block text-sm font-medium mb-1" for="student_name">Student Name</label>
          <input id="student_name" name="student_name" required class="w-full border rounded px-3 py-2" />
        </div>
        <div>
          <label class="block text-sm font-medium mb-1" for="parent_name">Parent / Guardian Name</label>
          <input id="parent_name" name="parent_name" required class="w-full border rounded px-3 py-2" />
        </div>
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium mb-1" for="phone">Phone Number</label>
            <input id="phone" name="phone" type="tel" required class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="village">Village / Town</label>
            <input id="village" name="village" required class="w-full border rounded px-3 py-2" />
          </div>
        </div>
        <div class="grid md:grid-cols-3 gap-4">
          <div>
            <label class="block text-sm font-medium mb-1" for="wing_slug">Wing</label>
            <select id="wing_slug" name="wing_slug" required class="w-full border rounded px-3 py-2">
              <option value="shishu">{t(lang, 'wing.shishu')}</option>
              <option value="primary">{t(lang, 'wing.primary')}</option>
              <option value="highschool">{t(lang, 'wing.highschool')}</option>
              <option value="puc">{t(lang, 'wing.puc')}</option>
              <option value="navachetana">{t(lang, 'wing.navachetana')}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="bus_needed">School Bus Needed?</label>
            <select id="bus_needed" name="bus_needed" class="w-full border rounded px-3 py-2">
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="hostel_needed">PU Hostel Needed?</label>
            <select id="hostel_needed" name="hostel_needed" class="w-full border rounded px-3 py-2">
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
        </div>
        <label class="flex items-start gap-2 text-sm">
          <input type="checkbox" name="guardian_consent" value="1" required class="mt-1" />
          <span>I am the parent/guardian and consent to Jnanavahini contacting me regarding this enquiry.</span>
        </label>
        <button type="submit" class="bg-forest-900 text-white font-semibold px-6 py-2.5 rounded-lg">
          {t(lang, 'admissions.submit')}
        </button>
      </form>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/alumni', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'alumni.title'),
        description: t(lang, 'alumni.subtitle'),
        pathWithoutLang: '/alumni',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-2">{t(lang, 'alumni.title')}</h1>
      <p class="text-slate-700 mb-6">{t(lang, 'alumni.subtitle')}</p>

      <form method="post" action="/api/forms/alumni" class="bg-white p-6 rounded-xl border border-slate-200 space-y-4 max-w-2xl">
        <input type="hidden" name="lang" value={lang} />
        <input type="text" name="website_hp" tabindex={-1} autocomplete="off" class="hidden" aria-hidden="true" />
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium mb-1" for="full_name">Full Name</label>
            <input id="full_name" name="full_name" required class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="father_name">Father's Name</label>
            <input id="father_name" name="father_name" required class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="batch_year">Batch (Year Passed Out)</label>
            <input id="batch_year" name="batch_year" required placeholder="e.g. 2016" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="wing_studied">Wing Studied</label>
            <select id="wing_studied" name="wing_studied" required class="w-full border rounded px-3 py-2">
              <option value="primary">{t(lang, 'wing.primary')}</option>
              <option value="highschool">{t(lang, 'wing.highschool')}</option>
              <option value="puc">{t(lang, 'wing.puc')}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="education">Education</label>
            <input id="education" name="education" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="occupation">Current Occupation</label>
            <input id="occupation" name="occupation" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="organization">Organization</label>
            <input id="organization" name="organization" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="city">City</label>
            <input id="city" name="city" class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="phone">Phone</label>
            <input id="phone" name="phone" type="tel" required class="w-full border rounded px-3 py-2" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="email">Email</label>
            <input id="email" name="email" type="email" class="w-full border rounded px-3 py-2" />
          </div>
        </div>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" name="whatsapp_opt_in" value="1" />
          <span>Receive Silver Jubilee & alumni updates on WhatsApp</span>
        </label>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" name="privacy_consent" value="1" required />
          <span>I agree to the Jnanavahini Alumni Privacy Policy.</span>
        </label>
        <button type="submit" class="bg-forest-900 text-white font-semibold px-6 py-2.5 rounded-lg">
          {t(lang, 'alumni.submit')}
        </button>
      </form>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/donate', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const causes = db
    ? (
        await db
          .prepare(
            `SELECT dc.tax_benefit, dci.title, dci.summary, dci.impact_note
             FROM donation_causes dc
             JOIN donation_causes_i18n dci ON dci.cause_id = dc.id AND dci.lang = ?
             WHERE dc.is_active = 1
             ORDER BY dc.sort_order`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'donate.title'),
        description: t(lang, 'donate.subtitle'),
        pathWithoutLang: '/donate',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-2">{t(lang, 'donate.title')}</h1>
      <p class="text-slate-700 mb-6">{t(lang, 'donate.subtitle')}</p>
      <div class="grid md:grid-cols-3 gap-5 mb-6">
        {causes.map((cs) => (
          <div class="bg-white p-5 rounded-xl border border-slate-200">
            <span class="text-xs font-bold text-saffron-700">{cs.tax_benefit}</span>
            <h2 class="text-lg font-bold text-forest-900 mt-1">{cs.title}</h2>
            <p class="text-sm text-slate-700 mt-2">{cs.summary}</p>
            <p class="text-xs text-forest-700 mt-3">{cs.impact_note}</p>
          </div>
        ))}
      </div>
      <p class="text-sm">
        Seva Vahini Trust (R.) Contact: <a class="underline font-semibold" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a>
      </p>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/notices', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const items = db
    ? (
        await db
          .prepare(
            `SELECT p.slug, p.publish_at, pi.title, pi.excerpt
             FROM posts p
             JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
             WHERE p.status = 'published'
             ORDER BY p.is_pinned DESC, p.publish_at DESC`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.notices'), description: t(lang, 'home.notices_heading'), pathWithoutLang: '/notices', siteUrl: getSiteUrl(c.env) }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-6">{t(lang, 'nav.notices')}</h1>
      <ul class="space-y-4">
        {items.map((n) => (
          <li class="bg-white p-5 rounded-xl border border-slate-200">
            <a href={`/${lang}/notices/${n.slug}`} class="text-lg font-bold text-forest-900 hover:underline">{n.title}</a>
            <p class="text-sm text-slate-700 mt-1">{n.excerpt}</p>
          </li>
        ))}
      </ul>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/notices/:slug', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const slug = c.req.param('slug');
  const db = c.env?.DB;
  const post = db
    ? await db
        .prepare(
          `SELECT pi.title, pi.excerpt, p.publish_at
           FROM posts p
           JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
           WHERE p.slug = ? AND p.status = 'published'`,
        )
        .bind(lang, slug)
        .first<Record<string, string>>()
    : null;

  if (!post) return c.text('Notice not found', 404);
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: post.title ?? slug, description: post.excerpt ?? '', pathWithoutLang: `/notices/${slug}`, siteUrl: getSiteUrl(c.env) }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-3">{post.title}</h1>
      <p class="text-slate-800">{post.excerpt}</p>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/events', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const events = db
    ? (
        await db
          .prepare(
            `SELECT e.starts_at, e.location, ei.title, ei.description
             FROM events e
             JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
             WHERE e.status = 'published'
             ORDER BY e.starts_at ASC`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.events'), description: t(lang, 'home.events_heading'), pathWithoutLang: '/events', siteUrl: getSiteUrl(c.env) }}
    >
      <div class="flex items-center justify-between mb-6">
        <h1 class="text-3xl font-bold text-forest-900">{t(lang, 'nav.events')}</h1>
        <a href={`/${lang}/calendar.ics`} class="text-sm font-semibold text-forest-800 underline">Download .ics</a>
      </div>
      <div class="space-y-4">
        {events.map((ev) => (
          <article class="bg-white p-5 rounded-xl border border-slate-200">
            <h2 class="text-lg font-bold text-forest-900">{ev.title}</h2>
            <p class="text-xs text-saffron-700 font-semibold mt-1">{ev.starts_at} · {ev.location}</p>
            <p class="text-sm text-slate-700 mt-2">{ev.description}</p>
          </article>
        ))}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/calendar.ics', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const rows = db
    ? (
        await db
          .prepare(
            `SELECT e.id, e.starts_at, e.location, ei.title
             FROM events e
             JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
             WHERE e.status = 'published'`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  const vevents = rows.map((r) => {
    const dt = (r.starts_at ?? '2026-12-20').replace(/[-:]/g, '').slice(0, 15);
    return [
      'BEGIN:VEVENT',
      `UID:${r.id}@jnanavahinikoppa.in`,
      `DTSTART:${dt}`,
      `SUMMARY:${r.title}`,
      `LOCATION:${r.location}`,
      'END:VEVENT',
    ].join('\r\n');
  });
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jnanavahini Koppa//v2//EN',
    ...vevents,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
  return c.body(ics, 200, { 'Content-Type': 'text/calendar; charset=utf-8' });
});

publicRoutes.get('/:lang{(en|kn)}/results', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const rows = db
    ? (await db.prepare('SELECT academic_year, exam_name, pass_percentage, highlight_en, highlight_kn FROM results ORDER BY sort_order').all<Record<string, string>>()).results ?? []
    : [];
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.results'), description: t(lang, 'home.stat_sslc'), pathWithoutLang: '/results', siteUrl: getSiteUrl(c.env) }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-6">{t(lang, 'nav.results')}</h1>
      <div class="space-y-4">
        {rows.map((r) => (
          <div class="bg-white p-5 rounded-xl border border-slate-200">
            <h2 class="font-bold text-forest-900">{r.exam_name} ({r.academic_year})</h2>
            <p class="text-slate-700 mt-1">{lang === 'kn' && r.highlight_kn ? r.highlight_kn : r.highlight_en}</p>
          </div>
        ))}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/campus-life', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  // Strictly enforce photo consent at the SQL layer!
  const media = db
    ? (
        await db
          .prepare(
            `SELECT id, kind, legacy_r2_key, youtube_id, caption_en, caption_kn
             FROM media
             WHERE consent_status IN ('not_required', 'obtained')
             ORDER BY created_at DESC LIMIT 24`,
          )
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.campus_life'), description: t(lang, 'home.stat_meals'), pathWithoutLang: '/campus-life', siteUrl: getSiteUrl(c.env) }}
    >
      <h1 class="text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.campus_life')}</h1>
      <p class="text-slate-700 mb-6">Separate PU Boys & Girls Hostels · Sharada Prasada Free Mid-Day Meals · Upgraded Library · Science & Computer Labs · Rural School Bus Routes.</p>
      <div class="grid md:grid-cols-3 gap-4">
        {media.map((m) => (
          <figure class="bg-white p-3 rounded-xl border border-slate-200">
            {m.kind === 'youtube' && m.youtube_id ? (
              <a href={`https://www.youtube-nocookie.com/embed/${m.youtube_id}`} rel="noopener noreferrer" class="block bg-forest-900 text-white p-6 rounded text-center font-semibold">
                ▶ Watch Video
              </a>
            ) : m.legacy_r2_key ? (
              <img src={`/api/media/${m.legacy_r2_key}`} alt={lang === 'kn' ? m.caption_kn : m.caption_en} loading="lazy" class="w-full h-44 object-cover rounded" />
            ) : null}
            <figcaption class="text-xs text-slate-700 mt-2">{lang === 'kn' && m.caption_kn ? m.caption_kn : m.caption_en}</figcaption>
          </figure>
        ))}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/faculty', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.faculty'), description: t(lang, 'nav.faculty'), pathWithoutLang: '/faculty', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.faculty')}</h1>
      <p class="text-slate-700">Teaching, Support & Seva Vahini Trust leadership directory.</p>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/downloads', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.downloads'), description: t(lang, 'nav.downloads'), pathWithoutLang: '/downloads', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.downloads')}</h1>
      <p class="text-slate-700">Prospectus, admission forms, and official circulars.</p>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/contact', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'contact.title'), description: SITE_CONFIG.institution.address, pathWithoutLang: '/contact', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="text-3xl font-bold text-forest-900 mb-6">{t(lang, 'contact.title')}</h1>
      <div class="grid md:grid-cols-3 gap-5">
        <div class="bg-white p-5 rounded-xl border border-slate-200">
          <h2 class="font-bold text-forest-900 mb-2">{t(lang, 'contact.school_office')}</h2>
          <p class="text-sm"><a class="underline" href={`mailto:${SITE_CONFIG.contacts.school.email}`}>{SITE_CONFIG.contacts.school.email}</a></p>
        </div>
        <div class="bg-white p-5 rounded-xl border border-slate-200">
          <h2 class="font-bold text-forest-900 mb-2">{t(lang, 'contact.puc_office')}</h2>
          <p class="text-sm mb-2"><a class="underline" href={`mailto:${SITE_CONFIG.contacts.puc.email}`}>{SITE_CONFIG.contacts.puc.email}</a></p>
          <ul class="text-sm space-y-1">
            {SITE_CONFIG.contacts.puc.staff.map((s) => (
              <li>{s.name}: <a class="underline" href={`tel:${s.phone}`}>{s.phone}</a></li>
            ))}
          </ul>
        </div>
        <div class="bg-white p-5 rounded-xl border border-slate-200">
          <h2 class="font-bold text-forest-900 mb-2">{t(lang, 'contact.trust_office')}</h2>
          <p class="text-sm"><a class="underline" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a></p>
        </div>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/search', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const q = c.req.query('q') ?? '';
  const hits = q && c.env?.DB ? await searchContent(c.env.DB, q, lang) : [];
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.search'), description: t(lang, 'nav.search'), pathWithoutLang: '/search', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.search')}</h1>
      <form method="get" action={`/${lang}/search`} class="flex gap-2 mb-6 max-w-xl">
        <input type="search" name="q" value={q} placeholder={t(lang, 'search.placeholder')} class="flex-1 border rounded px-3 py-2 bg-white" />
        <button type="submit" class="bg-forest-900 text-white px-5 py-2 rounded font-semibold">{t(lang, 'search.button')}</button>
      </form>
      <ul class="space-y-3">
        {hits.map((h) => (
          <li class="bg-white p-4 rounded-xl border border-slate-200">
            <a href={h.url} class="font-bold text-forest-900 hover:underline">{h.title}</a>
            <p class="text-sm text-slate-700 mt-1">{h.snippet}</p>
          </li>
        ))}
      </ul>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/privacy', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'footer.privacy'), description: t(lang, 'footer.privacy'), pathWithoutLang: '/privacy', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="text-3xl font-bold text-forest-900 mb-4">{t(lang, 'footer.privacy')}</h1>
      <p class="text-slate-700">We collect only data submitted voluntarily via Admissions, Alumni, or Contact forms, with zero third-party ad/tracking cookies. For data export, correction, or photo removal under India DPDP Act 2023, contact Seva Vahini Trust at {SITE_CONFIG.contacts.trust.email}.</p>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/accessibility', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'footer.accessibility'), description: t(lang, 'footer.accessibility'), pathWithoutLang: '/accessibility', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="text-3xl font-bold text-forest-900 mb-4">{t(lang, 'footer.accessibility')}</h1>
      <p class="text-slate-700">Jnanavahini Koppa Platform v2 targets WCAG 2.2 AA compliance across English and Kannada, including full keyboard navigation, skip-to-content links, high-contrast palettes, and no-JavaScript form fallbacks.</p>
    </PublicLayout>,
  );
});
