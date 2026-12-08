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

const LEADERSHIP_ROSTER = [
  {
    nameEn: 'Sri S.V. Venkateshmurthy',
    nameKn: 'ಶ್ರೀ ಎಸ್.ವಿ. ವೆಂಕಟೇಶಮೂರ್ತಿ',
    roleEn: 'Honorary President (Retd. Teacher & Founding Secretary)',
    roleKn: 'ಗೌರವಾಧ್ಯಕ್ಷರು (ನಿವೃತ್ತ ಶಿಕ್ಷಕರು ಮತ್ತು ಸ್ಥಾಪಕ ಕಾರ್ಯದರ್ಶಿಗಳು)',
  },
  {
    nameEn: 'Dr. G.S. Mahabala',
    nameKn: 'ಡಾ. ಜಿ.ಎಸ್. ಮಹಾಬಲ',
    roleEn: 'President, Jnanavahini Education Society (R.)',
    roleKn: 'ಅಧ್ಯಕ್ಷರು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)',
  },
  {
    nameEn: 'Sri K.R. Gopala Gowda',
    nameKn: 'ಶ್ರೀ ಕೆ.ಆರ್. ಗೋಪಾಲ ಗೌಡ',
    roleEn: 'Vice President, Jnanavahini Education Society (R.)',
    roleKn: 'ಉಪಾಧ್ಯಕ್ಷರು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)',
  },
  {
    nameEn: 'Sri K.C. Asthik Hebbar',
    nameKn: 'ಶ್ರೀ ಕೆ.ಸಿ. ಆಸ್ತಿಕ ಹೆಬ್ಬಾರ್',
    roleEn: 'Secretary, Jnanavahini Education Society (R.)',
    roleKn: 'ಕಾರ್ಯದರ್ಶಿಗಳು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)',
  },
  {
    nameEn: 'Sri B.K. Ganesh Rao',
    nameKn: 'ಶ್ರೀ ಬಿ.ಕೆ. ಗಣೇಶ್ ರಾವ್',
    roleEn: 'President, Seva Vahini Trust (R.)',
    roleKn: 'ಅಧ್ಯಕ್ಷರು, ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.)',
  },
  {
    nameEn: 'Sri Pradeep K.R.',
    nameKn: 'ಶ್ರೀ ಪ್ರದೀಪ್ ಕೆ.ಆರ್.',
    roleEn: 'Principal, Jnanavahini PU College & High School',
    roleKn: 'ಪ್ರಾಂಶುಪಾಲರು, ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಮತ್ತು ಪ್ರೌಢಶಾಲೆ',
  },
  {
    nameEn: 'Smt. Asha T.V.',
    nameKn: 'ಶ್ರೀಮತಿ ಆಶಾ ಟಿ.ವಿ.',
    roleEn: 'Headmistress, Nachiketha Higher Primary School (Founding Teacher since 2002)',
    roleKn: 'ಮುಖ್ಯೋಪಾಧ್ಯಾಯಿನಿ, ನಚಿಕೇತ ಹಿರಿಯ ಪ್ರಾಥಮಿಕ ಶಾಲೆ (2002 ರಿಂದ ಸ್ಥಾಪಕ ಶಿಕ್ಷಕಿ)',
  },
  {
    nameEn: 'Sri T.K. Narayan',
    nameKn: 'ಶ್ರೀ ಟಿ.ಕೆ. ನಾರಾಯಣ್',
    roleEn: 'Convener, Rajatha Jnana Sambhrama (Silver Jubilee)',
    roleKn: 'ಸಂಚಾಲಕರು, ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ (ರಜತ ಮಹೋತ್ಸವ)',
  },
];

const SPORTS_GALLERY = [
  { img: 'sports_bharath.jpg', title: 'Bharath — State Level Tennis & Volleyball (2026–27)' },
  { img: 'sports_harshith.jpg', title: 'Harshith — 1st in District Chess, State Level (2026–27)' },
  { img: 'sports_shifal.jpg', title: 'Shifal — State Level Taekwondo 68–73 kg (2026–27)' },
  { img: 'sports_shreesha.jpg', title: 'Shreesha Navilekar — 1st in District Artistic Yoga, State Level' },
  { img: 'sports_athletics.jpg', title: 'Taluk Level Athletics & Yoga Champions 2026–27' },
  { img: 'sports_u17.jpg', title: 'U/17 Taluk Sports Meet Winners (High Jump & Shot Put)' },
];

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
            `SELECT p.slug, p.publish_at, pi.title, pi.excerpt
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

  const events = db
    ? (
        await db
          .prepare(
            `SELECT e.starts_at, e.location, ei.title, ei.description
             FROM events e
             JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
             WHERE e.status = 'published'
             ORDER BY e.starts_at ASC LIMIT 4`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={nonce}
      fullBleed={true}
      meta={{
        lang,
        title: t(lang, 'nav.home'),
        description: t(lang, 'site.tagline'),
        pathWithoutLang: '/',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      {/* Full-Bleed Crisp Campus Hero */}
      <section class="relative overflow-hidden bg-forest-900 text-white">
        <img
          src="/assets/images/campus_hero.jpg"
          alt="Jnanavahini Campus Koppa"
          class="absolute inset-0 w-full h-full object-cover object-center opacity-75"
        />
        <div class="absolute inset-0 bg-gradient-to-r from-forest-900/95 via-forest-900/75 to-forest-900/20" />
        <div class="absolute inset-0 bg-gradient-to-t from-forest-900/80 via-transparent to-transparent" />

        <div class="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 lg:pt-20 pb-20 sm:pb-24">
          <div class="max-w-2xl">
            <div class="inline-flex items-center gap-2 bg-saffron-500/20 border border-saffron-400/45 text-saffron-100 px-3.5 py-1 rounded-full text-xs sm:text-sm font-semibold mb-4 backdrop-blur-sm">
              <span>{t(lang, 'home.hero_badge')}</span>
            </div>
            <h1 class="font-heading text-3xl sm:text-4xl lg:text-[42px] font-bold text-white leading-tight mb-4 drop-shadow-sm">
              {t(lang, 'home.hero_title')}
            </h1>
            <p class="text-sm sm:text-base text-forest-50/95 leading-relaxed mb-7 max-w-xl">
              {t(lang, 'home.hero_sub')}
            </p>
            <div class="flex flex-wrap items-center gap-3">
              <a
                href={`/${lang}/admissions`}
                class="inline-flex items-center gap-2 bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all"
              >
                {t(lang, 'home.cta_admissions')}
              </a>
              <a
                href={`/${lang}/donate`}
                class="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white border border-white/30 backdrop-blur-md font-semibold text-sm px-6 py-3 rounded-xl transition-all"
              >
                {t(lang, 'home.cta_donate')}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Elevated 4 Impact Stat Cards cleanly overlapping the Hero base */}
      <div class="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 sm:-mt-12 mb-12">
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-forest-900">742+</div>
            <div class="text-xs sm:text-sm font-bold text-forest-800 mt-1">
              {lang === 'kn' ? 'ವಿದ್ಯಾರ್ಥಿಗಳು • 50 ಸಿಬ್ಬಂದಿ' : 'Students • 50 Staff'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">
              {lang === 'kn' ? '2002 ರಲ್ಲಿ 7 ವಿದ್ಯಾರ್ಥಿಗಳಿಂದ ಆರಂಭ' : 'Grown from 7 students in 2002'}
            </div>
          </div>
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-600">12 Yrs</div>
            <div class="text-xs sm:text-sm font-bold text-forest-900 mt-1">
              {lang === 'kn' ? 'ಸತತ 100% SSLC ಫಲಿತಾಂಶ' : '100% Consecutive SSLC Pass'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">
              {lang === 'kn' ? 'ಕೊಪ್ಪ ತಾಲೂಕಿಗೆ 1ನೇ • ರಾಜ್ಯಕ್ಕೆ 6ನೇ' : '1st in Koppa Taluk • 6th in State'}
            </div>
          </div>
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-forest-900">100%</div>
            <div class="text-xs sm:text-sm font-bold text-forest-800 mt-1">
              {lang === 'kn' ? 'II PUC ಪ್ರಥಮ ಬ್ಯಾಚ್ (2025–26)' : 'Maiden II PUC Pass (2025–26)'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">
              {lang === 'kn' ? 'ಕೊಪ್ಪ ತಾಲೂಕಿನ ಏಕಮಾತ್ರ 100% ಕಾಲೇಜು' : 'Only 100% PU College in Koppa Taluk'}
            </div>
          </div>
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-600">20+ Yrs</div>
            <div class="text-xs sm:text-sm font-bold text-forest-900 mt-1">
              {lang === 'kn' ? 'ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ' : 'Free Mid-Day Meals'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">Sharada Prasada • Sringeri Sri Matha</div>
          </div>
        </div>
      </div>

      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* 5 Campus Wings */}
        <section>
          <div class="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-saffron-700">Pre-KG to II PUC + Free Special Education</p>
              <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mt-1">{t(lang, 'home.wings_heading')}</h2>
            </div>
            <a href={`/${lang}/wings`} class="text-sm font-semibold text-forest-800 hover:text-saffron-700 underline">
              {lang === 'kn' ? 'ಎಲ್ಲಾ ವಿಭಾಗಗಳನ್ನು ನೋಡಿ →' : 'Explore all wings →'}
            </a>
          </div>
          <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {wings.map((w) => (
              <a
                href={`/${lang}/wings/${w.slug}`}
                class="group bg-white rounded-2xl p-6 border border-slate-200 hover:border-forest-600 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <span class="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-forest-50 text-forest-800 mb-3">
                    {w.slug}
                  </span>
                  <h3 class="font-heading font-bold text-lg text-forest-900 group-hover:text-forest-700 mb-2">{w.name}</h3>
                  <p class="text-sm text-slate-600 leading-relaxed">{w.short_desc}</p>
                </div>
                <span class="mt-4 text-xs font-bold text-saffron-700">Learn more →</span>
              </a>
            ))}
          </div>
        </section>

        {/* Silver Jubilee "Belli Bhavana" & ₹5 Crore Vision Spotlight */}
        <section class="bg-forest-900 text-white rounded-3xl overflow-hidden shadow-lg grid md:grid-cols-2">
          <div class="p-8 sm:p-10 flex flex-col justify-center">
            <span class="inline-block w-fit text-xs font-bold uppercase tracking-wider bg-saffron-500/20 text-saffron-400 border border-saffron-400/40 px-3 py-1 rounded-full mb-4">
              {lang === 'kn' ? 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ (2002–2026)' : 'Rajatha Jnana Sambhrama (2002–2026)'}
            </span>
            <h2 class="font-heading text-2xl sm:text-3xl font-bold mb-3">
              {lang === 'kn' ? 'ನೂತನ "ಬೆಳ್ಳಿ ಭವನ" (₹2.30 ಕೋಟಿ) ಮತ್ತು ₹5 ಕೋಟಿ ರಜತ ಅಭಿವೃದ್ಧಿ ನಿಧಿ' : 'New "Belli Bhavana" (₹2.30 Cr) & ₹5 Cr Silver Jubilee Vision'}
            </h2>
            <p class="text-sm sm:text-base text-forest-100/90 leading-relaxed mb-6">
              {lang === 'kn'
                ? 'ಡಿಸೆಂಬರ್ 5, 2026 ರಂದು ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಆಡಳಿತಾಧಿಕಾರಿ ಶ್ರೀ ಪಿ.ಎ. ಮುರಳಿ ಅವರಿಂದ ಲೋಕಾರ್ಪಣೆಗೊಂಡ ನೂತನ ಬೆಳ್ಳಿ ಭವನದ ಜೊತೆಗೆ ಮಲೆನಾಡು ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ವಸತಿ ನಿಲಯ, ಶಾಲಾ ವಾಹನಗಳು, ಗ್ರಂಥಾಲಯ, ಸಭಾಂಗಣ ಹಾಗೂ ಕನಿಷ್ಠ 100 ಆರ್ಥಿಕವಾಗಿ ಹಿಂದುಳಿದ ಮಕ್ಕಳಿಗೆ ಉಚಿತ ಶಿಕ್ಷಣ ನೀಡುವ ಗುರಿ.'
                : 'Inaugurated on December 5, 2026 by Sri P.A. Murali (Administrator, Sri Sharada Peetham, Sringeri). Join our ₹5 Crore Silver Jubilee mission to complete Belli Bhavana, expand Malnad student hostels & buses, build a spacious auditorium & library, and sponsor free education for 100+ deserving children.'}
            </p>
            <div class="flex flex-wrap gap-3">
              <a href={`/${lang}/donate`} class="bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-sm px-5 py-2.5 rounded-xl">
                {lang === 'kn' ? 'ರಜತ ನಿಧಿಗೆ ದೇಣಿಗೆ ನೀಡಿ' : 'Support Silver Jubilee Appeal'}
              </a>
              <a href={`/${lang}/events`} class="border border-white/35 text-white hover:bg-white/10 font-semibold text-sm px-5 py-2.5 rounded-xl">
                {lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮಗಳ ವೇಳಾಪಟ್ಟಿ' : 'Celebration Schedule'}
              </a>
            </div>
          </div>
          <div class="min-h-[260px] bg-forest-950 flex items-center justify-center">
            <img
              src="/assets/images/belli_bhavana.jpg"
              alt="Belli Bhavana — Jnanavahini Silver Jubilee Building"
              loading="lazy"
              class="w-full h-full object-cover"
            />
          </div>
        </section>

        {/* Live Notice Board & Upcoming Silver Jubilee Events */}
        <section class="grid lg:grid-cols-2 gap-8">
          <div class="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between mb-4">
              <h2 class="font-heading text-xl font-bold text-forest-900">{t(lang, 'home.notices_heading')}</h2>
              <a href={`/${lang}/notices`} class="text-xs font-bold text-saffron-700 underline">View all</a>
            </div>
            <ul class="space-y-3">
              {notices.map((n) => (
                <li class="p-4 rounded-xl bg-cream border border-slate-200/80">
                  <a href={`/${lang}/notices/${n.slug}`} class="font-bold text-forest-900 hover:underline block">
                    {n.title}
                  </a>
                  <p class="text-xs text-slate-600 mt-1">{n.excerpt}</p>
                </li>
              ))}
            </ul>
          </div>

          <div class="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between mb-4">
              <h2 class="font-heading text-xl font-bold text-forest-900">{t(lang, 'home.events_heading')}</h2>
              <a href={`/${lang}/events`} class="text-xs font-bold text-saffron-700 underline">Calendar &amp; .ics</a>
            </div>
            <ul class="space-y-3">
              {events.map((ev) => (
                <li class="p-4 rounded-xl bg-cream border border-slate-200/80">
                  <div class="text-[11px] font-bold text-saffron-700">{ev.starts_at}</div>
                  <div class="font-bold text-forest-900 mt-0.5">{ev.title}</div>
                  <p class="text-xs text-slate-600 mt-1">{ev.description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Academic & Sports Excellence Showcase (Crisp Official Media Only) */}
        <section class="space-y-6">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-saffron-700">100% Board Results &amp; State-Level Sports Champions</p>
              <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mt-1">
                {lang === 'kn' ? 'ಶೈಕ್ಷಣಿಕ ಮತ್ತು ಕ್ರೀಡಾ ಸಾಧನೆಗಳು (2025–27)' : 'Academic & Sports Excellence (2025–27)'}
              </h2>
            </div>
            <a href={`/${lang}/results`} class="text-sm font-semibold text-forest-800 underline">
              {lang === 'kn' ? 'ಎಲ್ಲಾ ಫಲಿತಾಂಶಗಳು →' : 'View all results →'}
            </a>
          </div>
          <div class="grid md:grid-cols-2 gap-6">
            <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
              <img
                src={lang === 'kn' ? '/assets/images/puc_results_2026_kn.jpg' : '/assets/images/puc_results_2026.jpg'}
                alt="Jnanavahini PU College 100% 2nd PUC Result 2025-26"
                loading="lazy"
                class="w-full h-72 object-contain bg-slate-50"
              />
              <figcaption class="p-4 border-t border-slate-100">
                <div class="font-bold text-forest-900 text-sm">
                  {lang === 'kn' ? '2025–26ರ II PUC ಶೇ.100 ಫಲಿತಾಂಶ — 8 ಅತ್ಯುನ್ನತ ಶ್ರೇಣಿ, 3 ಪ್ರಥಮ ಶ್ರೇಣಿ' : '100% II PUC Annual Result 2025–26 — 8 Distinctions, 3 First Class'}
                </div>
                <p class="text-xs text-slate-600 mt-1">
                  {lang === 'kn' ? 'ಕೊಪ್ಪ ತಾಲೂಕಿನಲ್ಲಿ ಶೇ.100 ಫಲಿತಾಂಶ ಪಡೆದ ಏಕಮಾತ್ರ ಪಿಯು ಕಾಲೇಜು.' : 'The only PU College in Koppa Taluk with a 100% pass rate.'}
                </p>
              </figcaption>
            </figure>
            <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
              <img
                src="/assets/images/puc_campus_banner.jpg"
                alt="Jnanavahini PU College Labs, Smart Classrooms and Campus"
                loading="lazy"
                class="w-full h-72 object-contain bg-slate-50"
              />
              <figcaption class="p-4 border-t border-slate-100">
                <div class="font-bold text-forest-900 text-sm">
                  {lang === 'kn' ? 'ಸುಸಜ್ಜಿತ ಪ್ರಯೋಗಾಲಯಗಳು, ಸ್ಮಾರ್ಟ್ ತರಗತಿಗಳು ಮತ್ತು 30 ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್' : 'Modern Science Labs, Smart Classrooms & 30-Computer Lab'}
                </div>
                <p class="text-xs text-slate-600 mt-1">
                  {lang === 'kn' ? 'PCMB, PCMC, EBAC ಜೊತೆಗೆ JEE / NEET / K-CET / CA & CS ತರಬೇತಿ.' : 'Integrated JEE, NEET, K-CET, CA & CS Foundation coaching with separate hostels.'}
                </p>
              </figcaption>
            </figure>
          </div>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {SPORTS_GALLERY.slice(0, 4).map((item) => (
              <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
                <img src={`/assets/images/${item.img}`} alt={item.title} loading="lazy" class="w-full h-64 object-contain bg-slate-50" />
                <figcaption class="p-3 text-xs font-semibold text-forest-900 border-t border-slate-100">{item.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Navachetana Free Special Education Spotlight */}
        <section class="bg-white rounded-3xl p-8 sm:p-10 border-2 border-forest-800/20 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div class="max-w-3xl">
            <span class="inline-block text-xs font-bold uppercase tracking-wider bg-forest-50 text-forest-800 border border-forest-200 px-3 py-1 rounded-full mb-3">
              100% Free Seva Since Feb 26, 2006 • Seva Vahini Trust (80G / 12A / CSR)
            </span>
            <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mb-2">{t(lang, 'wing.navachetana')}</h2>
            <p class="text-sm sm:text-base text-slate-700 leading-relaxed">
              {lang === 'kn'
                ? 'ಬೆಂಗಳೂರಿನ ಅರುಣಚೇತನ ಸಂಸ್ಥೆಯ ಮಾರ್ಗದರ್ಶನದಲ್ಲಿ 2006 ರಲ್ಲಿ ಆರಂಭಗೊಂಡ ನವಚೇತನ ಕೇಂದ್ರವು ವಿಶೇಷ ಅಗತ್ಯವಿರುವ ಮಕ್ಕಳಿಗೆ ಸಂಪೂರ್ಣ ಉಚಿತ IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ, ವೃತ್ತಿಪರ ಮಾರ್ಗದರ್ಶನ ಮತ್ತು ಪೋಷಕರ ಸಮಾಲೋಚನೆ ನೀಡುತ್ತಿದೆ.'
                : 'Established on February 26, 2006 with guidance from Sri Arunachetana (Bengaluru) and classroom support from Karnataka Bank, Navachetana provides 100% free Individualized Education Plans (IEP), Speech Therapy, Physiotherapy, Occupational Guidance, and Parent Counseling across Malnad.'}
            </p>
          </div>
          <div class="flex flex-wrap gap-3 shrink-0">
            <a href={`/${lang}/wings/navachetana`} class="bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm px-5 py-2.5 rounded-xl">
              {lang === 'kn' ? 'ನವಚೇತನ ವಿವರ' : 'Explore Navachetana'}
            </a>
            <a href={`/${lang}/donate`} class="bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-sm px-5 py-2.5 rounded-xl">
              {t(lang, 'home.cta_donate')}
            </a>
          </div>
        </section>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/about', (c) => {
  const lang = parseLang(c.req.param('lang'));
  const milestones = [
    { year: '1998', en: 'Prabodhini Shishu Mandira founded on a 2-gunta site in Koppa (inspired by Prabodhini Gurukula, Hariharapura).', kn: 'ಹರಿಹರಪುರ ಪ್ರಬೋಧಿನಿ ಗುರುಕುಲದ ಪ್ರೇರಣೆಯಿಂದ ಕೊಪ್ಪದಲ್ಲಿ ಪ್ರಬೋಧಿನಿ ಶಿಶು ಮಂದಿರ ಆರಂಭ.' },
    { year: 'May 23, 2002', en: 'Nachiketha Higher Primary School inaugurated by Sri Sri Sri Swayam Prakasha Sachidananda Saraswati Swamiji with 7 students.', kn: 'ಶ್ರೀ ಸ್ವಯಂಪ್ರಕಾಶ ಸಚ್ಚಿದಾನಂದ ಸರಸ್ವತಿ ಸ್ವಾಮೀಜಿ ಅವರಿಂದ 7 ವಿದ್ಯಾರ್ಥಿಗಳೊಂದಿಗೆ ನಚಿಕೇತ ಹಿರಿಯ ಪ್ರಾಥಮಿಕ ಶಾಲೆ ಉದ್ಘಾಟನೆ.' },
    { year: '2005', en: 'Seva Vahini Trust (R.) established; own Kalidasa Road building ("Arooru Ravi Smaraka") inaugurated Nov 11, 2005 on land donated by Smt. Uma Krishnamurthy.', kn: 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಸ್ಥಾಪನೆ; ಶ್ರೀಮತಿ ಉಮಾ ಕೃಷ್ಣಮೂರ್ತಿ ದಾನ ನೀಡಿದ ನಿವೇಶನದಲ್ಲಿ ನವೆಂಬರ್ 11, 2005 ರಂದು ಸ್ವಂತ ಶಾಲಾ ಕಟ್ಟಡ ಉದ್ಘಾಟನೆ.' },
    { year: 'Feb 26, 2006', en: 'Navachetana Free Special Children School launched with guidance from Sri Arunachetana, Bengaluru.', kn: 'ವಿಶೇಷ ಅಗತ್ಯವಿರುವ ಮಕ್ಕಳಿಗಾಗಿ ಸಂಪೂರ್ಣ ಉಚಿತ "ನವಚೇತನ" ಶಾಲೆ ಆರಂಭ.' },
    { year: 'July 18, 2011', en: 'Jnanavahini English Medium High School inaugurated by Education Minister Sri Vishveshwara Hegde Kageri; 12 consecutive years of 100% SSLC results since 2013–14.', kn: 'ಜ್ಞಾನವಾಹಿನೀ ಆಂಗ್ಲ ಮಾಧ್ಯಮ ಪ್ರೌಢಶಾಲೆ ಉದ್ಘಾಟನೆ; 2013–14 ರಿಂದ ಸತತ 12 ವರ್ಷಗಳ 100% SSLC ಫಲಿತಾಂಶ.' },
    { year: '2023–24', en: 'Poorva Chhatra Parishat (Alumni Association) launched; Jnanavahini PU College inaugurated May 2024 (100% maiden II PUC result in 2025–26).', kn: 'ಪೂರ್ವ ಛಾತ್ರ ಪರಿಷತ್ ಸ್ಥಾಪನೆ ಹಾಗೂ ಮೇ 2024 ರಲ್ಲಿ ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಆರಂಭ (ಪ್ರಥಮ ಬ್ಯಾಚ್ 100% ಫಲಿತಾಂಶ).' },
    { year: 'Dec 2026', en: 'Silver Jubilee "Rajatha Jnana Sambhrama": 742+ students, 50 staff, and ₹2.30 Cr "Belli Bhavana" inaugurated Dec 5, 2026.', kn: 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ: 742+ ವಿದ್ಯಾರ್ಥಿಗಳು, 50 ಸಿಬ್ಬಂದಿ ಹಾಗೂ ₹2.30 ಕೋಟಿ ವೆಚ್ಚದ "ಬೆಳ್ಳಿ ಭವನ" ಲೋಕಾರ್ಪಣೆ.' },
  ];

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
      <div class="space-y-8">
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-saffron-700">Founded May 23, 2002 • Silver Jubilee (2002–2026)</p>
          <h1 class="font-heading text-3xl sm:text-4xl font-bold text-forest-900 mt-1">{t(lang, 'nav.about')}</h1>
        </div>

        <div class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
          <img src="/assets/images/silver_jubilee_banner.jpg" alt="Rajatha Jnana Sambhrama 2026-27" class="w-full max-h-72 object-cover" />
          <div class="p-6 sm:p-8 space-y-4">
            <blockquote class="border-l-4 border-saffron-500 pl-4 italic text-forest-900 font-semibold text-base sm:text-lg">
              "Ancient roots with modern fruits — Children are not scoring machines; they are the embodiment of intellect and spirituality."
            </blockquote>
            <p class="text-slate-700 leading-relaxed">{t(lang, 'home.hero_sub')}</p>
            <p class="text-sm text-slate-600">{SITE_CONFIG.institution.address} · Guided by {SITE_CONFIG.institution.guidance}.</p>
          </div>
        </div>

        <section>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
            {lang === 'kn' ? '25 ವರ್ಷಗಳ ಸಾರ್ಥಕ ಪಯಣ (1998–2026)' : '25-Year Journey & Milestones (1998–2026)'}
          </h2>
          <ol class="space-y-3">
            {milestones.map((m) => (
              <li class="bg-white p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-start gap-3">
                <span class="inline-block w-32 shrink-0 text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-forest-50 text-forest-900 border border-forest-200">
                  {m.year}
                </span>
                <p class="text-sm text-slate-700 leading-relaxed">{lang === 'kn' ? m.kn : m.en}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-6">{t(lang, 'home.wings_heading')}</h1>
      <div class="grid md:grid-cols-2 gap-6">
        {wings.map((w) => (
          <a href={`/${lang}/wings/${w.slug}`} class="bg-white p-6 rounded-2xl border border-slate-200 hover:border-forest-600 shadow-sm">
            <h2 class="font-heading text-xl font-bold text-forest-900 mb-2">{w.name}</h2>
            <p class="text-slate-700 text-sm leading-relaxed">{w.short_desc}</p>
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
        ogImage: `${siteUrl}/assets/images/og_share_campus.jpg`,
        jsonLd: slug === 'puc' ? [pucCourseJsonLd(siteUrl)] : [],
      }}
    >
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-3">{title}</h1>
      <p class="text-slate-800 mb-6 leading-relaxed">{wing?.short_desc ?? ''}</p>
      {slug === 'puc' ? (
        <div class="grid md:grid-cols-2 gap-5 mb-8">
          <img
            src="/assets/images/puc_campus_banner.jpg"
            alt="Jnanavahini PU College Campus and Labs"
            class="w-full rounded-2xl border border-slate-200 shadow-sm object-contain bg-white"
          />
          <img
            src={lang === 'kn' ? '/assets/images/puc_results_2026_kn.jpg' : '/assets/images/puc_results_2026.jpg'}
            alt="Jnanavahini PU College 100% 2nd PUC Result 2025-26"
            class="w-full rounded-2xl border border-slate-200 shadow-sm object-contain bg-white"
          />
        </div>
      ) : null}
      {programs.length > 0 ? (
        <div class="grid md:grid-cols-2 gap-4">
          {programs.map((pr) => (
            <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-2">{t(lang, 'admissions.title')}</h1>
      <p class="text-slate-700 mb-3">{t(lang, 'admissions.subtitle')}</p>
      <p class="bg-saffron-50 border border-saffron-500 text-saffron-700 font-medium p-3 rounded-lg mb-6">
        {t(lang, 'admissions.concession')}
      </p>

      <div class="mb-6 flex flex-wrap gap-3">
        <a href={waHref} rel="noopener noreferrer" class="inline-block bg-forest-800 hover:bg-forest-900 text-white font-semibold px-5 py-2.5 rounded-lg">
          {t(lang, 'admissions.whatsapp_cta')}
        </a>
      </div>

      <div class="grid lg:grid-cols-5 gap-8 items-start">
        <form method="post" action="/api/forms/admissions" class="lg:col-span-3 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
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
          <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white font-semibold px-6 py-2.5 rounded-lg">
            {t(lang, 'admissions.submit')}
          </button>
        </form>

        <figure class="lg:col-span-2 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
          <img
            src={lang === 'kn' ? '/assets/images/puc_admission_kn.jpg' : '/assets/images/puc_admission_en.jpg'}
            alt="Jnanavahini PU College Admissions Poster"
            loading="lazy"
            class="w-full object-contain"
          />
        </figure>
      </div>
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-2">{t(lang, 'alumni.title')}</h1>
      <p class="text-slate-700 mb-6">{t(lang, 'alumni.subtitle')}</p>

      <div class="bg-forest-50 border border-forest-200 rounded-2xl p-5 mb-6 max-w-2xl">
        <h2 class="font-heading font-bold text-forest-900 text-base mb-1">
          {lang === 'kn' ? 'ಪೂರ್ವ ಛಾತ್ರ ಪರಿಷತ್ (ಸ್ಥಾಪನೆ: 2023–24)' : 'Poorva Chhatra Parishat (Founded 2023–24)'}
        </h2>
        <p class="text-xs sm:text-sm text-slate-700 leading-relaxed">
          {lang === 'kn'
            ? 'ನಮ್ಮ ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳು ಇಂದು ಬಾಹ್ಯಾಕಾಶ ವಿಜ್ಞಾನ (ಅಕ್ಷಯ್ ಶಾಸ್ತ್ರಿ — ವಿಜ್ಞಾನಿ-ಸಿ, ಬೆಲ್ಲಾಟ್ರಿಕ್ಸ್ ಏರೋಸ್ಪೇಸ್), NITK ಸುರತ್ಕಲ್ (ಶ್ಯಾಮ್ ಪ್ರಮೋದ್ — ರಾಷ್ಟ್ರೋತ್ಥಾನ ತಪಸ್ ವಿದ್ಯಾರ್ಥಿ), ವೈದ್ಯಕೀಯ, ಎಂಜಿನಿಯರಿಂಗ್ ಮತ್ತು ಸಾರ್ವಜನಿಕ ಸೇವೆಯಲ್ಲಿ ಮಿಂಚುತ್ತಿದ್ದಾರೆ.'
            : 'Our graduates shine across aerospace engineering (Akshay Shastry — Scientist-C, Space Mechanisms Division, Bellatrix Aerospace), premier institutes (Shyam Pramod — Rashtrotthana Tapas scholar, NITK Surathkal), medicine, technology, and public service.'}
        </p>
      </div>

      <form method="post" action="/api/forms/alumni" class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 max-w-2xl">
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
          <span>Receive Silver Jubilee &amp; alumni updates on WhatsApp</span>
        </label>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" name="privacy_consent" value="1" required />
          <span>I agree to the Jnanavahini Alumni Privacy Policy.</span>
        </label>
        <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white font-semibold px-6 py-2.5 rounded-lg">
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-2">{t(lang, 'donate.title')}</h1>
      <p class="text-slate-700 mb-6">{t(lang, 'donate.subtitle')}</p>

      <div class="grid md:grid-cols-3 gap-5 mb-8">
        {causes.map((cs) => (
          <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span class="text-xs font-bold text-saffron-700">{cs.tax_benefit}</span>
            <h2 class="font-heading text-lg font-bold text-forest-900 mt-1">{cs.title}</h2>
            <p class="text-sm text-slate-700 mt-2">{cs.summary}</p>
            <p class="text-xs text-forest-700 font-medium mt-3">{cs.impact_note}</p>
          </div>
        ))}
      </div>

      {/* Two Official Bank Accounts + Official Silver Jubilee Appeal Poster with QR */}
      <div class="grid lg:grid-cols-5 gap-6 items-start">
        <div class="lg:col-span-3 space-y-5">
          <div class="bg-white p-6 rounded-2xl border-2 border-forest-800/25 shadow-sm">
            <span class="inline-block text-xs font-bold uppercase tracking-wider bg-forest-50 text-forest-800 px-2.5 py-1 rounded-full mb-2">
              80G • 12A • CSR Eligible
            </span>
            <h2 class="font-heading text-xl font-bold text-forest-900 mb-3">
              {lang === 'kn' ? '1. ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) — ನಿಯಮಿತ ದೇಣಿಗೆ ಖಾತೆ' : '1. Seva Vahini Trust (R.) — Regular 80G / CSR Account'}
            </h2>
            <dl class="grid sm:grid-cols-2 gap-3 text-sm">
              <div><dt class="text-xs text-slate-500">Account Name</dt><dd class="font-bold text-forest-900">Seva Vahini Trust (R.), Koppa</dd></div>
              <div><dt class="text-xs text-slate-500">Bank &amp; Branch</dt><dd class="font-semibold">Karnataka Bank, Koppa Branch</dd></div>
              <div><dt class="text-xs text-slate-500">SB Account Number</dt><dd class="font-mono font-bold text-forest-900">4102500101084001</dd></div>
              <div><dt class="text-xs text-slate-500">IFSC Code</dt><dd class="font-mono font-bold text-forest-900">KARB0000410</dd></div>
            </dl>
            <p class="text-xs text-slate-600 mt-4">
              For 80G tax receipts &amp; CSR partnerships, email <a class="underline font-semibold text-forest-900" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a>.
            </p>
          </div>

          <div class="bg-white p-6 rounded-2xl border-2 border-saffron-500/40 shadow-sm">
            <span class="inline-block text-xs font-bold uppercase tracking-wider bg-saffron-50 text-saffron-700 px-2.5 py-1 rounded-full mb-2">
              Silver Jubilee Appeal • ₹5 Crore Vision
            </span>
            <h2 class="font-heading text-xl font-bold text-forest-900 mb-3">
              {lang === 'kn' ? '2. ರಜತ ಮಹೋತ್ಸವ ಸಮಿತಿ — ಬೆಳ್ಳಿ ಭವನ ಮತ್ತು ಅಭಿವೃದ್ಧಿ ನಿಧಿ' : '2. Silver Jubilee Building & Development Fund (Belli Bhavana)'}
            </h2>
            <dl class="grid sm:grid-cols-2 gap-3 text-sm">
              <div class="sm:col-span-2"><dt class="text-xs text-slate-500">Account Name</dt><dd class="font-bold text-forest-900">Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi</dd></div>
              <div><dt class="text-xs text-slate-500">Bank &amp; Branch</dt><dd class="font-semibold">Indian Bank, Koppa Branch</dd></div>
              <div><dt class="text-xs text-slate-500">SB Account Number</dt><dd class="font-mono font-bold text-forest-900">8399328620</dd></div>
              <div><dt class="text-xs text-slate-500">IFSC Code</dt><dd class="font-mono font-bold text-forest-900">IDIB000K047</dd></div>
            </dl>
            <p class="text-xs text-slate-600 mt-4">
              Supports completing Belli Bhavana (₹2.30 Cr), Malnad Student Hostel (₹80L), School Vehicles (₹40L), Auditorium &amp; Library, and Free Education for 100 disadvantaged children.
            </p>
          </div>
        </div>

        <figure class="lg:col-span-2 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
          <img
            src="/assets/images/silver_jubilee_appeal.jpg"
            alt="Silver Jubilee Appeal & Official UPI QR Code"
            loading="lazy"
            class="w-full object-contain"
          />
          <figcaption class="p-3 text-xs text-slate-600 border-t border-slate-100">
            Official Rajatha Mahothsava Samithi Appeal &amp; UPI QR Code
          </figcaption>
        </figure>
      </div>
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-6">{t(lang, 'nav.notices')}</h1>
      <ul class="space-y-4">
        {items.map((n) => (
          <li class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-3">{post.title}</h1>
      <p class="text-slate-800 leading-relaxed">{post.excerpt}</p>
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
        <h1 class="font-heading text-3xl font-bold text-forest-900">{t(lang, 'nav.events')}</h1>
        <a href={`/${lang}/calendar.ics`} class="text-sm font-semibold text-forest-800 underline">Download .ics</a>
      </div>
      <div class="mb-6 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
        <img src="/assets/images/silver_jubilee_banner.jpg" alt="Rajatha Jnana Sambhrama 2026-27" class="w-full max-h-60 object-cover" />
      </div>
      <div class="space-y-4">
        {events.map((ev) => (
          <article class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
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
    const dt = (r.starts_at ?? '2026-12-08').replace(/[-:]/g, '').slice(0, 15);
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-6">{t(lang, 'nav.results')}</h1>
      <div class="grid md:grid-cols-2 gap-6 mb-8">
        <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
          <img
            src={lang === 'kn' ? '/assets/images/puc_results_2026_kn.jpg' : '/assets/images/puc_results_2026.jpg'}
            alt="Jnanavahini PU College 100% 2nd PUC Results 2025-26"
            class="w-full object-contain bg-slate-50"
          />
        </figure>
        <div class="space-y-4">
          {rows.map((r) => (
            <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-xs font-bold text-saffron-700">{r.academic_year}</div>
              <h2 class="font-bold text-forest-900 text-lg mt-0.5">{r.exam_name}</h2>
              <p class="text-sm text-slate-700 mt-1">{lang === 'kn' && r.highlight_kn ? r.highlight_kn : r.highlight_en}</p>
            </div>
          ))}
        </div>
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
      <div class="space-y-8">
        <div>
          <h1 class="font-heading text-3xl font-bold text-forest-900 mb-3">{t(lang, 'nav.campus_life')}</h1>
          <p class="text-slate-700 leading-relaxed max-w-3xl">
            {lang === 'kn'
              ? 'ಪ್ರತಿದಿನ ಬೆಳಿಗ್ಗೆ 9:30ಕ್ಕೆ ಸಾಮೂಹಿಕ ಪ್ರಾರ್ಥನೆ (ಸರಸ್ವತಿ ವಂದನೆ, ಯೋಗ, ಪ್ರಾಣಾಯಾಮ, ಭಗವದ್ಗೀತೆ, ಚಿಂತನೆ), 20+ ವರ್ಷಗಳಿಂದ ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ, 30 ಕಂಪ್ಯೂಟರ್‌ಗಳ ಲ್ಯಾಬ್, ವಿಜ್ಞಾನ ಪ್ರಯೋಗಾಲಯಗಳು, ಸ್ಮಾರ್ಟ್ ಕ್ಲಾಸ್ ಹಾಗೂ ಪ್ರತಿ ವಾರ "ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ" ವೇದಿಕೆ ಕಾರ್ಯಕ್ರಮ.'
              : 'Daily 9:30 AM start with a 30-minute morning prayer assembly (Saraswati Vandana, Yoga, Pranayama, Bhagavad Gita, Chintana), 20+ years of free Sharada Prasada mid-day meals by Sri Sharada Peetham (Sringeri), 30-computer lab, Science Labs, DigiLab/Smart Classrooms, weekly Prathibha Pradarshini stage-confidence programme (Wed High School, Thu Primary with parents as judges), Karate, Yoga, Ghosh, Bandset, Trekking, Balagokula, and Samarpana Nidhi.'}
          </p>
        </div>

        <section>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
            {lang === 'kn' ? 'ಜಿಲ್ಲಾ ಮತ್ತು ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡಾ ಸಾಧಕರು (2026–27)' : 'District & State-Level Sports Champions (2026–27)'}
          </h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {SPORTS_GALLERY.map((item) => (
              <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
                <img src={`/assets/images/${item.img}`} alt={item.title} loading="lazy" class="w-full h-72 object-contain bg-slate-50" />
                <figcaption class="p-3 text-xs font-semibold text-forest-900 border-t border-slate-100">{item.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        {media.length > 0 ? (
          <section>
            <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">Campus Media Archive</h2>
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
          </section>
        ) : null}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/faculty', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.faculty'), description: t(lang, 'nav.faculty'), pathWithoutLang: '/faculty', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-2">{t(lang, 'nav.faculty')}</h1>
      <p class="text-slate-700 mb-6">
        {lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.), ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ನಾಯಕತ್ವ ಹಾಗೂ 50 ಮಂದಿ ಸಮರ್ಪಿತ ಬೋಧಕ ಮತ್ತು ಬೋಧಕೇತರ ಸಿಬ್ಬಂದಿ (12 ಪಿಯು ಉಪನ್ಯಾಸಕರು ಸೇರಿದಂತೆ).'
          : 'Leadership of Jnanavahini Education Society (R.) & Seva Vahini Trust (R.), supported by 50 dedicated teaching and non-teaching staff (including 12 PU College lecturers).'}
      </p>
      <div class="grid md:grid-cols-2 gap-4">
        {LEADERSHIP_ROSTER.map((p) => (
          <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h2 class="font-heading font-bold text-forest-900 text-lg">{lang === 'kn' ? p.nameKn : p.nameEn}</h2>
            <p class="text-sm text-slate-700 mt-1">{lang === 'kn' ? p.roleKn : p.roleEn}</p>
          </div>
        ))}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/downloads', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.downloads'), description: t(lang, 'nav.downloads'), pathWithoutLang: '/downloads', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.downloads')}</h1>
      <p class="text-slate-700 mb-6">Official admission brochures, Silver Jubilee appeal, and circulars.</p>
      <div class="grid sm:grid-cols-3 gap-4">
        <a href="/assets/images/puc_admission_en.jpg" class="bg-white p-5 rounded-xl border border-slate-200 hover:border-forest-600 shadow-sm block">
          <div class="font-bold text-forest-900">PU College Admissions Brochure (EN)</div>
          <p class="text-xs text-slate-600 mt-1">PCMB, PCMC, EBAC &amp; Integrated Coaching</p>
        </a>
        <a href="/assets/images/puc_admission_kn.jpg" class="bg-white p-5 rounded-xl border border-slate-200 hover:border-forest-600 shadow-sm block">
          <div class="font-bold text-forest-900">ಪಿಯು ಕಾಲೇಜು ಪ್ರವೇಶಾತಿ ಕೈಪಿಡಿ (KN)</div>
          <p class="text-xs text-slate-600 mt-1">ವಿಜ್ಞಾನ, ವಾಣಿಜ್ಯ ಮತ್ತು ಸಂಯೋಜಿತ ತರಬೇತಿ</p>
        </a>
        <a href="/assets/images/silver_jubilee_appeal.jpg" class="bg-white p-5 rounded-xl border border-slate-200 hover:border-forest-600 shadow-sm block">
          <div class="font-bold text-forest-900">Silver Jubilee Appeal &amp; Bank Details</div>
          <p class="text-xs text-slate-600 mt-1">Belli Bhavana &amp; ₹5 Crore Vision</p>
        </a>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/contact', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'contact.title'), description: SITE_CONFIG.institution.address, pathWithoutLang: '/contact', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-6">{t(lang, 'contact.title')}</h1>
      <div class="grid md:grid-cols-3 gap-5">
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 class="font-bold text-forest-900 mb-2">{t(lang, 'contact.school_office')}</h2>
          <p class="text-sm"><a class="underline" href={`mailto:${SITE_CONFIG.contacts.school.email}`}>{SITE_CONFIG.contacts.school.email}</a></p>
          <p class="text-xs text-slate-600 mt-2">Daily Timings: 9:30 AM (Morning Prayer &amp; 8 Periods)</p>
        </div>
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 class="font-bold text-forest-900 mb-2">{t(lang, 'contact.puc_office')}</h2>
          <p class="text-sm mb-2"><a class="underline" href={`mailto:${SITE_CONFIG.contacts.puc.email}`}>{SITE_CONFIG.contacts.puc.email}</a></p>
          <ul class="text-sm space-y-1">
            {SITE_CONFIG.contacts.puc.staff.map((s) => (
              <li>{s.name}: <a class="underline" href={`tel:${s.phone}`}>{s.phone}</a></li>
            ))}
          </ul>
        </div>
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 class="font-bold text-forest-900 mb-2">{t(lang, 'contact.trust_office')}</h2>
          <p class="text-sm"><a class="underline" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a></p>
          <p class="text-xs text-slate-600 mt-2">80G • 12A • CSR · Navachetana &amp; Silver Jubilee Seva</p>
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.search')}</h1>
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
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-4">{t(lang, 'footer.privacy')}</h1>
      <p class="text-slate-700">We collect only data submitted voluntarily via Admissions, Alumni, or Contact forms, with zero third-party ad/tracking cookies. For data export, correction, or photo removal under India DPDP Act 2023, contact Seva Vahini Trust at {SITE_CONFIG.contacts.trust.email}.</p>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/accessibility', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'footer.accessibility'), description: t(lang, 'footer.accessibility'), pathWithoutLang: '/accessibility', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-4">{t(lang, 'footer.accessibility')}</h1>
      <p class="text-slate-700">Jnanavahini Koppa Platform v2 targets WCAG 2.2 AA compliance across English and Kannada, including full keyboard navigation, skip-to-content links, high-contrast palettes, and no-JavaScript form fallbacks.</p>
    </PublicLayout>,
  );
});
