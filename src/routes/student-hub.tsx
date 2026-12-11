import { Hono } from 'hono';
import { raw } from 'hono/html';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { PublicLayout } from '../views/PublicLayout';
import {
  EXAM_CHECKLISTS,
  EXAM_RESOURCES,
  getPackById,
  PATHWAY_ROUTES,
  STUDENT_HUB_BUNDLE,
  type HubLocale,
} from '../data/student-hub-packs';

export const studentHubRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

function getLang(rawLang: string | undefined): HubLocale {
  return rawLang === 'kn' ? 'kn' : 'en';
}

function getSiteUrl(env?: Env): string {
  return (env?.SITE_URL || 'https://jnanavahinikoppa.in').replace(/\/$/, '');
}

/** Shared persistent Student Hub header bar: Pilot badge, Grade picker, Guest/Save toggle, Clear progress */
function HubControlsBar(props: { lang: HubLocale; activeSection: 'home' | 'study' | 'exams' | 'what-next' }) {
  const { lang, activeSection } = props;
  const kn = lang === 'kn';
  const navTabs = [
    { id: 'home', href: `/${lang}/students`, label: kn ? 'ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ' : 'Hub Home' },
    { id: 'study', href: `/${lang}/students/study`, label: kn ? 'ಇಂದಿನ ಅಭ್ಯಾಸ' : 'Study Today' },
    { id: 'exams', href: `/${lang}/students/exams`, label: kn ? 'ಪರೀಕ್ಷಾ ಸಿದ್ಧತೆ' : 'Exam Ready' },
    { id: 'what-next', href: `/${lang}/students/what-next`, label: kn ? 'ಮುಂದೇನು?' : 'What Next?' },
  ];

  return (
    <div class="mb-6 space-y-3 print:hidden" data-hub-controls="1">
      {/* Pilot Disclosure Banner */}
      <div class="bg-saffron-50 border border-saffron-400/50 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-forest-900">
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center px-2 py-0.5 rounded-full bg-forest-900 text-saffron-400 font-bold text-[11px]">
            {kn ? 'ಪ್ರಾಯೋಗಿಕ ಆವೃತ್ತಿ' : 'PILOT'}
          </span>
          <span class="font-medium">
            {kn
              ? STUDENT_HUB_BUNDLE.studentInstructions.label.kn
              : STUDENT_HUB_BUNDLE.studentInstructions.label.en}
          </span>
        </div>
        <span class="text-slate-600">
          {kn ? 'ಖಾತೆ ಅಗತ್ಯವಿಲ್ಲ · ಸ್ವಯಂ ಅಧ್ಯಯನ' : 'No account needed · Self-directed study'}
        </span>
      </div>

      {/* Sub-navigation + Grade + Shared-Device Progress Controls */}
      <div class="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <nav aria-label={kn ? 'ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ ನ್ಯಾವಿಗೇಷನ್' : 'Student Hub navigation'} class="flex flex-wrap gap-1.5">
          {navTabs.map((tab) => (
            <a
              href={tab.href}
              aria-current={activeSection === tab.id ? 'page' : undefined}
              class={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                activeSection === tab.id
                  ? 'bg-forest-900 text-saffron-400'
                  : 'bg-slate-50 text-slate-700 hover:bg-forest-50 border border-slate-200'
              }`}
            >
              {tab.label}
            </a>
          ))}
        </nav>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <label class="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
            <span class="font-semibold text-slate-600">{kn ? 'ತರಗತಿ:' : 'Grade:'}</span>
            <select
              id="hub-grade-select"
              aria-label={kn ? 'ತರಗತಿ ಆಯ್ಕೆಮಾಡಿ' : 'Select grade'}
              class="bg-transparent font-bold text-forest-900 focus:outline-none cursor-pointer"
            >
              <option value="all">{kn ? 'ಎಲ್ಲಾ (10 & II PUC)' : 'All (Class 10 & II PUC)'}</option>
              <option value="class_10">{kn ? '10ನೇ ತರಗತಿ (SSLC)' : 'Class 10 (SSLC)'}</option>
              <option value="ii_puc">{kn ? 'ದ್ವಿತೀಯ ಪಿಯುಸಿ (II PUC)' : 'II PUC (Science / Commerce)'}</option>
              <option value="other">{kn ? '8–9 & ಪ್ರಥಮ ಪಿಯುಸಿ (ಮುಂದೆ)' : 'Grades 8–9 & I PUC (Upcoming)'}</option>
            </select>
          </label>

          <label class="inline-flex items-center gap-1.5 bg-forest-50 border border-forest-200 rounded-xl px-2.5 py-1.5 cursor-pointer select-none">
            <input
              id="hub-save-toggle"
              type="checkbox"
              class="w-3.5 h-3.5 accent-forest-900 cursor-pointer"
            />
            <span class="font-semibold text-forest-900">
              {kn ? 'ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಿ' : 'Remember on this device'}
            </span>
          </label>

          <button
            id="hub-clear-progress"
            type="button"
            class="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold cursor-pointer transition-colors"
          >
            {kn ? 'ಪ್ರಗತಿ ಅಳಿಸಿ' : 'Clear my progress'}
          </button>
        </div>
      </div>

      {/* Shared-device privacy note (live status announced by JS) */}
      <p id="hub-storage-status" class="text-[11px] text-slate-600 px-1" aria-live="polite">
        {kn
          ? 'ಅತಿಥಿ ಮೋಡ್ ಸಕ್ರಿಯ: ನಿಮ್ಮ ಉತ್ತರಗಳು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಯುವುದಿಲ್ಲ. ಪ್ರಗತಿ ಉಳಿಸಲು ಮೇಲಿನ ಆಯ್ಕೆಯನ್ನು ಆನ್ ಮಾಡಿ.'
          : 'Guest mode active: your answers are not saved on this device. Turn on "Remember on this device" to resume later.'}
      </p>
    </div>
  );
}

// =============================================================================
// 1. HUB HOME: /:lang/students
// =============================================================================
studentHubRoutes.get('/:lang{(en|kn)}/students', (c) => {
  const lang = getLang(c.req.param('lang'));
  const kn = lang === 'kn';
  const siteUrl = getSiteUrl(c.env);
  const nonce = c.get('cspNonce') ?? '';

  return c.html(
    <PublicLayout
      nonce={nonce}
      meta={{
        lang,
        title: kn ? 'ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ (Student Hub)' : 'Jnanavahini Student Hub',
        description: kn
          ? '10ನೇ ತರಗತಿ ಮತ್ತು ದ್ವಿತೀಯ ಪಿಯುಸಿ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಸ್ವಯಂ ಅಧ್ಯಯನ, KSEAB ಅಧಿಕೃತ ಪರೀಕ್ಷಾ ಸಂಪನ್ಮೂಲಗಳು ಮತ್ತು ಮುಂದಿನ ಶೈಕ್ಷಣಿಕ ಮಾರ್ಗದರ್ಶನ.'
          : 'Self-directed study practice, official KSEAB exam resources, revision planner, and SSLC/PUC pathway guides for Jnanavahini students.',
        pathWithoutLang: '/students',
        siteUrl,
      }}
    >
      <div id="student-hub-root" data-hub-page="home" data-lang={lang}>
        <HubControlsBar lang={lang} activeSection="home" />

        {/* Hero */}
        <section class="bg-gradient-to-br from-forest-950 via-forest-900 to-forest-800 text-white rounded-3xl p-6 sm:p-8 mb-6 shadow-md">
          <p class="text-xs font-bold uppercase tracking-wider text-saffron-400 mb-2">
            {kn ? 'ಜ್ಞಾನವಾಹಿನಿ ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ · 10ನೇ ತರಗತಿ & ದ್ವಿತೀಯ ಪಿಯುಸಿ' : 'Jnanavahini Student Hub · Class 10 & II PUC Pilot'}
          </p>
          <h1 class="font-heading text-2xl sm:text-4xl font-bold mb-3">
            {kn ? '15 ನಿಮಿಷಗಳಲ್ಲಿ ಸ್ಮಾರ್ಟ್ ಅಭ್ಯಾಸ, ಪರೀಕ್ಷಾ ಸಿದ್ಧತೆ ಮತ್ತು ಮುಂದಿನ ದಾರಿ' : 'Practice in 15 Minutes, Get Exam Ready, and Plan What’s Next'}
          </h1>
          <p class="text-forest-100 text-sm sm:text-base max-w-2xl leading-relaxed">
            {kn
              ? 'ಲಾಗಿನ್ ಅಥವಾ ಖಾತೆಯ ಅಗತ್ಯವಿಲ್ಲ. ಪ್ರಶ್ನೆಗಳನ್ನು ಪ್ರಯತ್ನಿಸಿ, ಸುಳಿವುಗಳನ್ನು ಪಡೆಯಿರಿ, ತಪ್ಪುಗಳನ್ನು ತಿದ್ದಿಕೊಳ್ಳಿ ಮತ್ತು ಅಧಿಕೃತ KSEAB ಪ್ರಶ್ನೆಪತ್ರಿಕೆಗಳನ್ನು ಬಳಸಿ.'
              : 'No login or student account required. Attempt short chapter exercises, check worked solutions, use official KSEAB links, and print a 1-page plan.'}
          </p>

          {/* Continue Practice Banner (shown by JS only when opted-in local progress exists) */}
          <div id="hub-continue-card" class="hidden mt-5 bg-white/10 border border-saffron-400/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-xs font-bold text-saffron-300 uppercase">{kn ? 'ಅಭ್ಯಾಸ ಮುಂದುವರಿಸಿ' : 'Continue Practice'}</p>
              <p id="hub-continue-summary" class="text-sm text-white font-medium mt-0.5" />
            </div>
            <a
              id="hub-continue-link"
              href={`/${lang}/students/study`}
              class="inline-flex items-center gap-1.5 bg-saffron-500 hover:bg-saffron-400 text-forest-950 font-bold text-xs sm:text-sm px-4 py-2 rounded-xl transition-colors"
            >
              {kn ? 'ಮುಂದುವರಿಸಿ →' : 'Resume Session →'}
            </a>
          </div>
        </section>

        {/* Three Destinations */}
        <div class="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
          <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
            <div>
              <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-forest-50 text-forest-900 text-xs font-bold mb-3">
                1 · {kn ? 'ಇಂದಿನ ಅಭ್ಯಾಸ' : 'Study Today'}
              </span>
              <h2 class="font-heading text-xl font-bold text-forest-900 mb-2">
                {kn ? '“ನನ್ನ ಬಳಿ 15 ನಿಮಿಷ ಇದೆ. ಏನು ಓದಲಿ?”' : '“I have 15 minutes. What should I work on?”'}
              </h2>
              <p class="text-sm text-slate-600 leading-relaxed mb-4">
                {kn
                  ? 'ನೆನಪಿನಿಂದ ಪ್ರಯತ್ನಿಸಿ, ಹಂತವಾರು ಸುಳಿವು ಪಡೆಯಿರಿ, ಸಾಮಾನ್ಯ ತಪ್ಪುಗಳನ್ನು ತಿಳಿಯಿರಿ ಮತ್ತು 1/3/7 ದಿನಗಳ ಪುನರಾವರ್ತನೆ ವೇಳಾಪಟ್ಟಿ ಪಡೆಯಿರಿ.'
                  : 'Recall first, use graduated hints, review worked solutions and common errors, and schedule 1-, 3-, or 7-day spaced retries.'}
              </p>
            </div>
            <a
              href={`/${lang}/students/study`}
              class="inline-flex items-center justify-center w-full bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm px-4 py-2.5 rounded-xl transition-colors"
            >
              {kn ? 'ಅಭ್ಯಾಸ ಪ್ರಾರಂಭಿಸಿ →' : 'Start Study Today →'}
            </a>
          </article>

          <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
            <div>
              <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-saffron-50 text-saffron-700 text-xs font-bold mb-3">
                2 · {kn ? 'ಪರೀಕ್ಷಾ ಸಿದ್ಧತೆ' : 'Exam Ready'}
              </span>
              <h2 class="font-heading text-xl font-bold text-forest-900 mb-2">
                {kn ? '“ಅಧಿಕೃತ ಪತ್ರಿಕೆಗಳು ಎಲ್ಲಿವೆ? ಹೇಗೆ ಸಿದ್ಧವಾಗಲಿ?”' : '“Where are official papers & how do I prepare?”'}
              </h2>
              <p class="text-sm text-slate-600 leading-relaxed mb-4">
                {kn
                  ? 'ಪರಿಶೀಲಿಸಿದ KSEAB/DPUE/KEA ಲಿಂಕ್‌ಗಳು, 10 ಅಂಕಗಳ ಕಿರು ಮಾದರಿ ಪರೀಕ್ಷೆ, ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ, ಪುನರಾವರ್ತನೆ ಯೋಜನೆ ಮತ್ತು ಪರೀಕ್ಷಾ ಪಟ್ಟಿ.'
                  : 'Verified KSEAB/DPUE/KEA links, 10-mark timed or untimed short mocks with rubric self-check, adaptive revision planner, and printable checklists.'}
              </p>
            </div>
            <a
              href={`/${lang}/students/exams`}
              class="inline-flex items-center justify-center w-full bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm px-4 py-2.5 rounded-xl transition-colors"
            >
              {kn ? 'ಪರೀಕ್ಷಾ ಡೆಸ್ಕ್ ತೆರೆಯಿರಿ →' : 'Open Exam Ready →'}
            </a>
          </article>

          <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
            <div>
              <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold mb-3">
                3 · {kn ? 'ಮುಂದೇನು?' : 'What Next?'}
              </span>
              <h2 class="font-heading text-xl font-bold text-forest-900 mb-2">
                {kn ? '“SSLC ಅಥವಾ PUC ನಂತರ ಯಾವ ದಾರಿ?”' : '“What should I explore after SSLC or PUC?”'}
              </h2>
              <p class="text-sm text-slate-600 leading-relaxed mb-4">
                {kn
                  ? 'PCMB, PCMC, EBCA ಮತ್ತು ಡಿಪ್ಲೊಮಾ/ಪದವಿ ದಾರಿಗಳನ್ನು ಹೋಲಿಸಿ, ಕೊಪ್ಪ ಮಳೆನೀರು ಸವಾಲನ್ನು ಪ್ರಯತ್ನಿಸಿ ಮತ್ತು ಕುಟುಂಬ ಚರ್ಚಾ ಹಾಳೆ ಮುದ್ರಿಸಿ.'
                  : 'Compare two pathways side by side, try the 20-minute Koppa rainwater challenge, and print or share a 1-page Family Discussion Sheet.'}
              </p>
            </div>
            <a
              href={`/${lang}/students/what-next`}
              class="inline-flex items-center justify-center w-full bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm px-4 py-2.5 rounded-xl transition-colors"
            >
              {kn ? 'ಮಾರ್ಗಗಳನ್ನು ಹೋಲಿಸಿ →' : 'Explore What Next? →'}
            </a>
          </article>
        </div>

        {/* Uncovered grades note */}
        <div id="hub-upcoming-grades-note" class="bg-white border border-slate-200 rounded-2xl p-5 text-sm text-slate-700">
          <h3 class="font-heading font-bold text-forest-900 mb-1">
            {kn ? '8–9ನೇ ತರಗತಿ ಮತ್ತು ಪ್ರಥಮ ಪಿಯುಸಿ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ' : 'For Grades 8–9 and I PUC Students'}
          </h3>
          <p class="leading-relaxed">
            {kn
              ? 'ಪ್ರಸ್ತುತ ಪ್ರಾಯೋಗಿಕ ಹಂತದಲ್ಲಿ 10ನೇ ತರಗತಿ ಗಣಿತ ಮತ್ತು ದ್ವಿತೀಯ ಪಿಯುಸಿ ಲೆಕ್ಕಶಾಸ್ತ್ರದ ಮಾದರಿ ಅಭ್ಯಾಸ ಸಂಕಲನಗಳು ಲಭ್ಯವಿವೆ. 8–9ನೇ ತರಗತಿ ಮತ್ತು ಪ್ರಥಮ ಪಿಯುಸಿ ಅಧ್ಯಾಯಗಳನ್ನು ಮುಂದಿನ ಹಂತದಲ್ಲಿ ಸೇರಿಸಲಾಗುವುದು. ಅಲ್ಲಿಯವರೆಗೆ ಅಧಿಕೃತ KTBS ಮತ್ತು DPUE ಪಠ್ಯಪುಸ್ತಕಗಳಿಗಾಗಿ ಪರೀಕ್ಷಾ ಸಿದ್ಧತೆ ವಿಭಾಗವನ್ನು ಬಳಸಿ.'
              : 'This pilot prioritizes Class 10 and II PUC sample packs. Grades 8–9 and I PUC chapters will follow after pilot review. Meanwhile, use Exam Ready for verified KTBS and DPUE textbook links.'}
          </p>
        </div>
      </div>

      <script src="/assets/js/student-hub.js" defer />
    </PublicLayout>,
  );
});

// =============================================================================
// 2. STUDY TODAY INDEX: /:lang/students/study
// =============================================================================
studentHubRoutes.get('/:lang{(en|kn)}/students/study', (c) => {
  const lang = getLang(c.req.param('lang'));
  const kn = lang === 'kn';
  const siteUrl = getSiteUrl(c.env);
  const nonce = c.get('cspNonce') ?? '';

  return c.html(
    <PublicLayout
      nonce={nonce}
      meta={{
        lang,
        title: kn ? 'ಇಂದಿನ ಅಭ್ಯಾಸ · ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ' : 'Study Today · Student Hub',
        description: kn
          ? '10ನೇ ತರಗತಿ ಮತ್ತು ದ್ವಿತೀಯ ಪಿಯುಸಿ ಅಧ್ಯಾಯವಾರು ಅಭ್ಯಾಸ, ಹಂತವಾರು ಸುಳಿವುಗಳು ಮತ್ತು ಪುನರಾವರ್ತನೆ.'
          : 'Short bilingual chapter practice packs with graduated hints, worked solutions, and spaced review.',
        pathWithoutLang: '/students/study',
        siteUrl,
      }}
    >
      <div id="student-hub-root" data-hub-page="study-index" data-lang={lang}>
        <HubControlsBar lang={lang} activeSection="study" />

        <div class="mb-6">
          <h1 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mb-2">
            {kn ? 'ಇಂದಿನ ಅಭ್ಯಾಸ (Study Today)' : 'Study Today'}
          </h1>
          <p class="text-sm text-slate-600 max-w-2xl">
            {kn
              ? STUDENT_HUB_BUNDLE.studentInstructions.practice.kn
              : STUDENT_HUB_BUNDLE.studentInstructions.practice.en}
          </p>
        </div>

        {/* Review Due Summary (populated by JS if local progress saved) */}
        <div id="hub-due-banner" class="hidden mb-6 bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-xs font-bold text-emerald-900 uppercase">{kn ? 'ಪುನರಾವರ್ತನೆಗೆ ಸಿದ್ಧ' : 'Review What I Missed'}</p>
            <p id="hub-due-text" class="text-sm text-emerald-950 font-medium mt-0.5" />
          </div>
          <a
            id="hub-due-link"
            href={`/${lang}/students/study/JH-SAMPLE-M10-AP`}
            class="bg-forest-900 text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-forest-800"
          >
            {kn ? 'ಪುನರಾವರ್ತನೆ ಪ್ರಾರಂಭಿಸಿ →' : 'Start Review →'}
          </a>
        </div>

        {/* Pack Size Selector */}
        <div class="mb-6 flex flex-wrap items-center gap-2 text-xs">
          <span class="font-bold text-slate-700">{kn ? 'ಅಭ್ಯಾಸದ ಅವಧಿ (ಅಂದಾಜು):' : 'Suggested pack size:'}</span>
          {[
            { mins: 5, items: 2, labelEn: '5 min (2 items)', labelKn: '5 ನಿಮಿಷ (2 ಪ್ರಶ್ನೆ)' },
            { mins: 15, items: 5, labelEn: '15 min (Full 5 items)', labelKn: '15 ನಿಮಿಷ (ಪೂರ್ಣ 5 ಪ್ರಶ್ನೆ)' },
            { mins: 25, items: 9, labelEn: '25 min (Practice + Mock)', labelKn: '25 ನಿಮಿಷ (ಅಭ್ಯಾಸ + ಮಾದರಿ)' },
          ].map((opt, idx) => (
            <button
              type="button"
              data-pack-size={String(opt.items)}
              class={`px-3 py-1.5 rounded-xl font-semibold border cursor-pointer transition-colors ${
                idx === 1
                  ? 'bg-forest-900 text-saffron-400 border-forest-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-forest-50'
              }`}
            >
              {kn ? opt.labelKn : opt.labelEn}
            </button>
          ))}
        </div>

        {/* Available Pilot Packs */}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
          {STUDENT_HUB_BUNDLE.packs.map((pack) => (
            <article
              data-grade-card={pack.grade}
              class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div class="flex flex-wrap items-center gap-2 mb-3">
                  <span class="px-2.5 py-0.5 rounded-full bg-forest-50 text-forest-900 text-xs font-bold">
                    {pack.grade === 'class_10'
                      ? kn
                        ? '10ನೇ ತರಗತಿ · SSLC'
                        : 'Class 10 · SSLC'
                      : kn
                        ? 'ದ್ವಿತೀಯ ಪಿಯುಸಿ · ವಾಣಿಜ್ಯ'
                        : 'II PUC · Commerce'}
                  </span>
                  <span class="px-2.5 py-0.5 rounded-full bg-saffron-50 text-saffron-700 text-[11px] font-semibold">
                    {kn ? 'ಅಭಿವೃದ್ಧಿ ಮಾದರಿ · ~15 ನಿಮಿಷ' : 'Development sample · ~15 min'}
                  </span>
                </div>
                <h2 class="font-heading text-xl font-bold text-forest-900 mb-1">
                  {pack.subject[lang]} — {pack.topic[lang]}
                </h2>
                <p class="text-xs text-slate-500 mb-3">
                  {kn
                    ? `${pack.practice.itemIds.length} ಅಭ್ಯಾಸ ಪ್ರಶ್ನೆಗಳು · ${pack.mock.itemIds.length} ಮಾದರಿ ಪರೀಕ್ಷಾ ಪ್ರಶ್ನೆಗಳು`
                    : `${pack.practice.itemIds.length} practice items · ${pack.mock.itemIds.length} short mock items`}
                </p>
                <ul class="text-xs text-slate-700 space-y-1 mb-5 list-disc pl-4">
                  {pack.objectives.map((obj) => (
                    <li>{obj.label[lang]}</li>
                  ))}
                </ul>
              </div>
              <div class="flex flex-wrap gap-2">
                <a
                  href={`/${lang}/students/study/${pack.id}`}
                  data-study-link={pack.id}
                  class="flex-1 inline-flex items-center justify-center bg-forest-900 hover:bg-forest-800 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
                >
                  {kn ? 'ಅಭ್ಯಾಸ ಪ್ರಾರಂಭಿಸಿ →' : 'Start Practice →'}
                </a>
                <a
                  href={`/${lang}/students/exams/mock/${pack.id}`}
                  class="inline-flex items-center justify-center bg-saffron-50 hover:bg-saffron-100 text-forest-900 border border-saffron-400/50 font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors"
                >
                  {kn ? 'ಕಿರು ಮಾದರಿ (10 ಅಂಕ)' : '10-Mark Mock'}
                </a>
              </div>
            </article>
          ))}
        </div>

        {/* Upcoming Subjects / Chapters */}
        <section class="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 class="font-heading text-base font-bold text-forest-900 mb-2">
            {kn ? 'ಮುಂದಿನ ಹಂತದಲ್ಲಿ ಬರಲಿರುವ ಅಧ್ಯಾಯಗಳು' : 'Chapters Coming After Educator Review'}
          </h2>
          <p class="text-xs sm:text-sm text-slate-600 mb-3">
            {kn
              ? '10ನೇ ತರಗತಿ ವಿಜ್ಞಾನ (ವಿದ್ಯುತ್ ಮಂಡಲಗಳು, ಆಮ್ಲಗಳು ಮತ್ತು ಪ್ರತ್ಯಾಮ್ಲಗಳು), ದ್ವಿತೀಯ ಪಿಯುಸಿ ಭೌತಶಾಸ್ತ್ರ ಮತ್ತು ರಸಾಯನಶಾಸ್ತ್ರದ ಅಭ್ಯಾಸ ಸಂಕಲನಗಳು ಶಿಕ್ಷಕರ ಪರಿಶೀಲನೆಯ ನಂತರ ಸೇರಿಸಲ್ಪಡುತ್ತವೆ. ಅಲ್ಲಿಯವರೆಗೆ ಅಧಿಕೃತ KTBS / KSEAB ಸಂಪನ್ಮೂಲಗಳನ್ನು ಬಳಸಿ:'
              : 'Class 10 Science (Circuits, Acids & Bases) and II PUC Physics/Chemistry packs will be added once educator-reviewed. Until then, use verified official textbooks and papers:'}
          </p>
          <a
            href={`/${lang}/students/exams`}
            class="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest-900 underline hover:text-saffron-700"
          >
            {kn ? 'ಅಧಿಕೃತ KSEAB / KTBS ಸಂಪನ್ಮೂಲಗಳನ್ನು ನೋಡಿ →' : 'Browse Verified KSEAB & KTBS Resources →'}
          </a>
        </section>
      </div>

      <script src="/assets/js/student-hub.js" defer />
    </PublicLayout>,
  );
});

// =============================================================================
// 3. INTERACTIVE DAILY PRACTICE RUNNER: /:lang/students/study/:packId
// =============================================================================
studentHubRoutes.get('/:lang{(en|kn)}/students/study/:packId', (c) => {
  const lang = getLang(c.req.param('lang'));
  const kn = lang === 'kn';
  const packId = c.req.param('packId');
  const pack = getPackById(packId);
  if (!pack) {
    return c.redirect(`/${lang}/students/study`, 302);
  }
  const siteUrl = getSiteUrl(c.env);
  const nonce = c.get('cspNonce') ?? '';
  const practiceItems = pack.practice.itemIds
    .map((id) => pack.items.find((it) => it.id === id))
    .filter((it): it is NonNullable<typeof it> => Boolean(it));

  return c.html(
    <PublicLayout
      nonce={nonce}
      meta={{
        lang,
        title: `${pack.subject[lang]} · ${pack.topic[lang]}`,
        description: STUDENT_HUB_BUNDLE.studentInstructions.practice[lang],
        pathWithoutLang: `/students/study/${pack.id}`,
        siteUrl,
      }}
    >
      <div id="student-hub-root" data-hub-page="practice" data-pack-id={pack.id} data-lang={lang}>
        <HubControlsBar lang={lang} activeSection="study" />

        <div class="flex flex-wrap items-center justify-between gap-3 mb-4 print:hidden">
          <div>
            <a href={`/${lang}/students/study`} class="text-xs font-bold text-forest-800 hover:underline">
              ← {kn ? 'ಎಲ್ಲಾ ಅಭ್ಯಾಸ ಸಂಕಲನಗಳಿಗೆ ಹಿಂತಿರುಗಿ' : 'Back to Study Today'}
            </a>
            <h1 class="font-heading text-xl sm:text-2xl font-bold text-forest-900 mt-1">
              {pack.subject[lang]} — {pack.topic[lang]}
            </h1>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              id="hub-print-worksheet"
              type="button"
              class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-forest-900 cursor-pointer"
            >
              🖨️ {kn ? 'ಅಭ್ಯಾಸ ಹಾಳೆ ಮುದ್ರಿಸಿ' : 'Print Worksheet'}
            </button>
            <a
              href={`/${lang}/students/exams/mock/${pack.id}`}
              class="px-3.5 py-2 rounded-xl bg-saffron-50 hover:bg-saffron-100 border border-saffron-400/50 text-xs font-bold text-forest-900"
            >
              {kn ? '10 ಅಂಕಗಳ ಕಿರು ಮಾದರಿ →' : 'Try 10-Mark Mock →'}
            </a>
          </div>
        </div>

        {/* Interactive Runner Container (hydrated by student-hub.js) */}
        <div id="hub-practice-runner" class="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-sm print:hidden" aria-live="polite">
          <p class="text-sm text-slate-600">{kn ? 'ಅಭ್ಯಾಸ ಲೋಡ್ ಆಗುತ್ತಿದೆ…' : 'Loading practice session…'}</p>
        </div>

        {/* Printable Student Worksheet (NO answer keys — strictly questions + hints only!) */}
        <section class="hidden print:block bg-white text-black p-4">
          <h2 class="text-lg font-bold mb-1">
            Jnanavahini Student Hub · {pack.subject[lang]} — {pack.topic[lang]}
          </h2>
          <p class="text-xs mb-3">{STUDENT_HUB_BUNDLE.studentInstructions.label[lang]}</p>
          <p class="text-xs mb-4">{STUDENT_HUB_BUNDLE.studentInstructions.practice[lang]}</p>
          <ol class="space-y-4 list-decimal pl-5 text-sm">
            {practiceItems.map((item) => (
              <li class="break-inside-avoid">
                <p class="font-semibold">
                  [{item.id} · {item.marks} {kn ? 'ಅಂಕ' : item.marks === 1 ? 'mark' : 'marks'}] {item.prompt[lang]}
                </p>
                {item.assessment.type === 'single_choice' && (
                  <ul class="mt-1 grid grid-cols-2 gap-1 text-xs pl-2">
                    {item.assessment.choices.map((ch) => (
                      <li>
                        <strong>{ch.id}.</strong> {ch.label[lang]}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </section>

        {/* CSP-safe embedded pack JSON */}
        <script id="hub-pack-data" type="application/json" nonce={nonce}>
          {raw(JSON.stringify(pack))}
        </script>
      </div>

      <script src="/assets/js/student-hub.js" defer />
    </PublicLayout>,
  );
});

// =============================================================================
// 4. EXAM READY DESK: /:lang/students/exams
// =============================================================================
studentHubRoutes.get('/:lang{(en|kn)}/students/exams', (c) => {
  const lang = getLang(c.req.param('lang'));
  const kn = lang === 'kn';
  const siteUrl = getSiteUrl(c.env);
  const nonce = c.get('cspNonce') ?? '';

  return c.html(
    <PublicLayout
      nonce={nonce}
      meta={{
        lang,
        title: kn ? 'ಪರೀಕ್ಷಾ ಸಿದ್ಧತೆ · ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ' : 'Exam Ready · Student Hub',
        description: kn
          ? 'ಅಧಿಕೃತ KSEAB/DPUE/KEA ಪ್ರಶ್ನೆಪತ್ರಿಕೆ ಲಿಂಕ್‌ಗಳು, 10 ಅಂಕಗಳ ಕಿರು ಮಾದರಿ ಪರೀಕ್ಷೆ, ಪುನರಾವರ್ತನೆ ಯೋಜನೆ ಮತ್ತು ಪರೀಕ್ಷಾ ಪರಿಶೀಲನಾ ಪಟ್ಟಿ.'
          : 'Verified official KSEAB/DPUE/KEA links, 10-mark short mocks, adaptive revision planner, and printable exam checklists.',
        pathWithoutLang: '/students/exams',
        siteUrl,
      }}
    >
      <div id="student-hub-root" data-hub-page="exams" data-lang={lang}>
        <HubControlsBar lang={lang} activeSection="exams" />

        <div class="mb-6">
          <h1 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mb-2">
            {kn ? 'ಪರೀಕ್ಷಾ ಸಿದ್ಧತೆ (Exam Ready)' : 'Exam Ready'}
          </h1>
          <p class="text-sm text-slate-600 max-w-2xl">
            {kn
              ? 'ಅಧಿಕೃತ KSEAB / DPUE / KEA ಸಂಪನ್ಮೂಲಗಳು, ಅಭ್ಯಾಸಕ್ಕಾಗಿ ಮಾತ್ರ ಇರುವ ಕಿರು ಮಾದರಿ ಪರೀಕ್ಷೆಗಳು ಮತ್ತು ವೈಯಕ್ತಿಕ ಪುನರಾವರ್ತನೆ ಯೋಜನೆ.'
              : 'Verified official KSEAB / DPUE / KEA links, Practice-only short mocks, paper practice timer, adaptive revision planner, and printable checklists.'}
          </p>
        </div>

        {/* Official Notice Warning Banner */}
        <div class="bg-amber-50 border border-amber-300 rounded-2xl p-4 mb-6 text-xs sm:text-sm text-amber-950 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span>
            <strong>{kn ? 'ಅಧಿಕೃತ ಸೂಚನೆ ಪರಿಶೀಲಿಸಿ:' : 'Check the latest official notice:'}</strong>{' '}
            {kn
              ? 'ಪರೀಕ್ಷಾ ದಿನಾಂಕಗಳು ಮತ್ತು ವೇಳಾಪಟ್ಟಿಗಳಿಗೆ ಯಾವಾಗಲೂ KSEAB ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್ ಮತ್ತು ಶಾಲೆಯ ಸೂಚನಾ ಫಲಕವನ್ನು ಮಾತ್ರ ನಂಬಿ.'
              : 'Always verify exam dates, timetables, and circulars directly on KSEAB and your school notice board.'}
          </span>
          <a
            href="https://kseab.karnataka.gov.in/en"
            target="_blank"
            rel="noopener noreferrer"
            class="font-bold text-forest-900 underline shrink-0"
          >
            kseab.karnataka.gov.in ↗
          </a>
        </div>

        {/* Section A: Short Practice Mocks (Practice Only) */}
        <section class="mb-8 print:hidden">
          <h2 class="font-heading text-xl font-bold text-forest-900 mb-3">
            {kn ? '1. ಕಿರು ಮಾದರಿ ಪರೀಕ್ಷೆಗಳು (ಅಭ್ಯಾಸಕ್ಕೆ ಮಾತ್ರ)' : '1. Short Practice Mocks (Practice Only)'}
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            {STUDENT_HUB_BUNDLE.packs.map((pack) => (
              <article data-grade-card={pack.grade} class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div class="flex flex-wrap items-center gap-2 mb-2">
                  <span class="px-2 py-0.5 rounded-full bg-forest-50 text-forest-900 text-xs font-bold">
                    {pack.grade === 'class_10' ? 'SSLC · Class 10' : 'II PUC · Commerce'}
                  </span>
                  <span class="px-2 py-0.5 rounded-full bg-saffron-100 text-saffron-800 text-[11px] font-bold">
                    {kn ? 'ಅಭ್ಯಾಸಕ್ಕೆ ಮಾತ್ರ · 10 ಅಂಕ' : 'Practice only · 10 marks'}
                  </span>
                </div>
                <h3 class="font-heading text-lg font-bold text-forest-900 mb-1">
                  {pack.subject[lang]} — {pack.topic[lang]}
                </h3>
                <p class="text-xs text-slate-600 mb-4">
                  {kn
                    ? '4 ಪ್ರಶ್ನೆಗಳು · 3 ಸ್ವಯಂಚಾಲಿತ + 7 ಸ್ವಯಂ ಮೌಲ್ಯಮಾಪನ ಅಂಕಗಳು · ಐಚ್ಛಿಕ 15 ನಿಮಿಷ ಟೈಮರ್'
                    : '4 questions · 3 auto-scored + 7 self-assessed marks · Optional 15-min timer'}
                </p>
                <a
                  href={`/${lang}/students/exams/mock/${pack.id}`}
                  class="inline-flex items-center justify-center bg-forest-900 hover:bg-forest-800 text-white font-bold text-xs sm:text-sm px-4 py-2 rounded-xl"
                >
                  {kn ? 'ಮಾದರಿ ಪರೀಕ್ಷೆ ತೆರೆಯಿರಿ →' : 'Open Short Mock →'}
                </a>
              </article>
            ))}
          </div>
        </section>

        {/* Section B: Official Resource Directory with Filters */}
        <section class="mb-8 print:hidden">
          <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 class="font-heading text-xl font-bold text-forest-900">
              {kn ? '2. ಅಧಿಕೃತ ಪರೀಕ್ಷಾ ಸಂಪನ್ಮೂಲಗಳ ಪಟ್ಟಿ' : '2. Official Resource Directory'}
            </h2>
            <div class="flex flex-wrap gap-2 text-xs">
              <select id="exam-filter-exam" aria-label="Filter by exam" class="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-semibold">
                <option value="all">{kn ? 'ಎಲ್ಲಾ ಪರೀಕ್ಷೆಗಳು' : 'All Exams'}</option>
                <option value="sslc">SSLC (Class 10)</option>
                <option value="ii_puc">II PUC</option>
              </select>
              <select id="exam-filter-status" aria-label="Filter by status" class="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-semibold">
                <option value="all">{kn ? 'ಪ್ರಸ್ತುತ ಮತ್ತು ಸಂಗ್ರಹ' : 'Current & Archived'}</option>
                <option value="current">{kn ? 'ಪ್ರಸ್ತುತ (2026–27)' : 'Current (2026–27)'}</option>
                <option value="archived">{kn ? 'ಹಿಂದಿನ ಸಂಗ್ರಹ' : 'Archived'}</option>
              </select>
            </div>
          </div>

          <div id="exam-resources-grid" class="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EXAM_RESOURCES.map((res) => (
              <article
                data-exam-card="1"
                data-exam-type={res.exam}
                data-exam-status={res.status}
                class={`rounded-2xl border p-5 ${
                  res.status === 'archived' ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200 shadow-xs'
                }`}
              >
                <div class="flex flex-wrap items-center gap-1.5 mb-2 text-[11px] font-bold">
                  <span class="px-2 py-0.5 rounded-full bg-forest-900 text-saffron-400">
                    {res.exam === 'sslc' ? 'SSLC' : 'II PUC'} · {res.academicYear}
                  </span>
                  <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 uppercase">
                    {res.resourceType.replace('_', ' ')}
                  </span>
                  <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800">
                    {res.language === 'bilingual' ? 'EN / ಕನ್ನಡ' : res.language.toUpperCase()}
                  </span>
                  {res.status === 'archived' && (
                    <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                      {kn ? 'ಸಂಗ್ರಹ (Archived)' : 'Archived'}
                    </span>
                  )}
                </div>
                <h3 class="font-bold text-forest-900 text-sm sm:text-base mb-1">{res.title[lang]}</h3>
                <p class="text-xs text-slate-600 mb-1">
                  {res.authority[lang]} · {res.session[lang]}
                </p>
                <p class="text-[11px] text-slate-500 mb-3">
                  {kn ? `ಪರಿಶೀಲಿಸಿದ ದಿನಾಂಕ: ${res.verifiedOn}` : `Verified on: ${res.verifiedOn}`}
                </p>
                {res.supersededNote && (
                  <p class="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2 mb-3">
                    {res.supersededNote[lang]}
                  </p>
                )}
                <a
                  href={res.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 text-xs font-bold text-forest-900 hover:text-saffron-700 underline"
                >
                  {kn ? 'ಅಧಿಕೃತ ಮೂಲ ಪುಟ ತೆರೆಯಿರಿ ↗' : 'Open Official Original ↗'}
                </a>
              </article>
            ))}
          </div>
        </section>

        {/* Section C: Paper Practice Standalone Timer */}
        <section class="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 mb-8 print:hidden">
          <h2 class="font-heading text-lg font-bold text-forest-900 mb-1">
            {kn ? '3. ಕಾಗದದ ಪತ್ರಿಕೆ ಅಭ್ಯಾಸ ಟೈಮರ್ (Paper Practice)' : '3. Paper Practice Timer (For Official PDFs)'}
          </h2>
          <p class="text-xs text-slate-600 mb-4">
            {kn
              ? 'ಅಧಿಕೃತ KSEAB ಪ್ರಶ್ನೆಪತ್ರಿಕೆಯನ್ನು ತೆರೆದು ಕಾಗದದಲ್ಲಿ ಬರೆಯುವಾಗ ಈ ಐಚ್ಛಿಕ ಟೈಮರ್ ಬಳಸಿ.'
              : 'Open an official KSEAB paper in a new tab and use this optional pauseable timer while writing on paper.'}
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <select id="paper-timer-mins" aria-label="Paper timer minutes" class="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold">
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="60">60 min</option>
              <option value="180">180 min (3 hr)</option>
            </select>
            <span id="paper-timer-display" class="font-mono text-2xl font-bold text-forest-900 px-3">15:00</span>
            <button id="paper-timer-start" type="button" class="px-4 py-2 rounded-xl bg-forest-900 text-white text-xs font-bold cursor-pointer">
              {kn ? 'ಪ್ರಾರಂಭಿಸಿ / ವಿರಾಮ' : 'Start / Pause'}
            </button>
            <button id="paper-timer-reset" type="button" class="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
              {kn ? 'ಮರುಹೊಂದಿಸಿ' : 'Reset'}
            </button>
          </div>
        </section>

        {/* Section D: Adaptive Revision Planner */}
        <section class="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 mb-8">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="font-heading text-lg font-bold text-forest-900">
              {kn ? '4. ವೈಯಕ್ತಿಕ ಪುನರಾವರ್ತನೆ ಯೋಜನೆ (Revision Planner)' : '4. Personal Revision Planner'}
            </h2>
            <div class="flex gap-2 print:hidden">
              <button id="planner-missed-day" type="button" class="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer">
                {kn ? 'ಒಂದು ದಿನ ತಪ್ಪಿದೆ (ಮರುಹೊಂದಿಸಿ)' : 'I missed a day (Rebalance)'}
              </button>
              <button id="planner-copy-wa" type="button" class="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-forest-900 text-xs font-bold cursor-pointer">
                📋 {kn ? 'WhatsApp ಗೆ ನಕಲಿಸಿ' : 'Copy for WhatsApp'}
              </button>
              <button id="planner-print" type="button" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-forest-900 cursor-pointer">
                🖨️ {kn ? 'ಮುದ್ರಿಸಿ' : 'Print'}
              </button>
            </div>
          </div>
          <p class="text-xs text-slate-600 mb-4 print:hidden">
            {kn
              ? 'ನಿಮ್ಮ ಖಾಸಗಿ ಗುರಿ ದಿನಾಂಕ, ವಿಷಯಗಳು ಮತ್ತು ದೈನಂದಿನ ಸಮಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ (ಸರ್ವರ್‌ಗೆ ಯಾವುದೇ ಡೇಟಾ ಕಳುಹಿಸುವುದಿಲ್ಲ).'
              : 'Enter your private target date, subjects, and daily study minutes (stays 100% on your device).'}
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 print:hidden">
            <label class="block text-xs">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ಗುರಿ ದಿನಾಂಕ' : 'Target Exam Date'}</span>
              <input id="planner-date" type="date" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
            </label>
            <label class="block text-xs">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ದೈನಂದಿನ ನಿಮಿಷಗಳು' : 'Study Minutes / Day'}</span>
              <input id="planner-mins" type="number" min="15" max="240" value="45" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
            </label>
            <label class="block text-xs">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ವಿಷಯಗಳು (ಅಲ್ಪವಿರಾಮದಿಂದ ಬೇರ್ಪಡಿಸಿ)' : 'Subjects (comma-separated)'}</span>
              <input
                id="planner-subjects"
                type="text"
                value={kn ? 'ಗಣಿತ, ವಿಜ್ಞಾನ, ಲೆಕ್ಕಶಾಸ್ತ್ರ' : 'Mathematics, Science, Accountancy'}
                class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              />
            </label>
          </div>
          <button id="planner-generate" type="button" class="mb-4 px-4 py-2 rounded-xl bg-forest-900 text-white text-xs font-bold cursor-pointer print:hidden">
            {kn ? 'ಯೋಜನೆ ಸಿದ್ಧಪಡಿಸಿ' : 'Generate Revision Plan'}
          </button>
          <div id="planner-output" class="space-y-3 text-sm" aria-live="polite" />
        </section>

        {/* Section E: Printable Exam-Eve & Exam-Day Checklists */}
        <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[EXAM_CHECKLISTS.eve, EXAM_CHECKLISTS.day].map((chk) => (
            <div class="bg-white rounded-2xl border border-slate-200 p-5 break-inside-avoid">
              <h3 class="font-heading text-base font-bold text-forest-900 mb-3">{chk.title[lang]}</h3>
              <ul class="space-y-2 text-xs sm:text-sm text-slate-700">
                {chk.items.map((it) => (
                  <li class="flex items-start gap-2">
                    <input type="checkbox" class="mt-1 accent-forest-900 shrink-0" />
                    <span>{it[lang]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>

      <script src="/assets/js/student-hub.js" defer />
    </PublicLayout>,
  );
});

// =============================================================================
// 5. SHORT MOCK RUNNER: /:lang/students/exams/mock/:packId
// =============================================================================
studentHubRoutes.get('/:lang{(en|kn)}/students/exams/mock/:packId', (c) => {
  const lang = getLang(c.req.param('lang'));
  const kn = lang === 'kn';
  const packId = c.req.param('packId');
  const pack = getPackById(packId);
  if (!pack) {
    return c.redirect(`/${lang}/students/exams`, 302);
  }
  const siteUrl = getSiteUrl(c.env);
  const nonce = c.get('cspNonce') ?? '';

  return c.html(
    <PublicLayout
      nonce={nonce}
      meta={{
        lang,
        title: `${kn ? 'ಕಿರು ಮಾದರಿ ಪರೀಕ್ಷೆ' : 'Short Mock'} · ${pack.subject[lang]}`,
        description: STUDENT_HUB_BUNDLE.studentInstructions.mock[lang],
        pathWithoutLang: `/students/exams/mock/${pack.id}`,
        siteUrl,
      }}
    >
      <div id="student-hub-root" data-hub-page="mock" data-pack-id={pack.id} data-lang={lang}>
        <HubControlsBar lang={lang} activeSection="exams" />

        <div class="flex flex-wrap items-center justify-between gap-3 mb-4 print:hidden">
          <div>
            <a href={`/${lang}/students/exams`} class="text-xs font-bold text-forest-800 hover:underline">
              ← {kn ? 'ಪರೀಕ್ಷಾ ಸಿದ್ಧತೆಗೆ ಹಿಂತಿರುಗಿ' : 'Back to Exam Ready'}
            </a>
            <h1 class="font-heading text-xl sm:text-2xl font-bold text-forest-900 mt-1">
              {pack.subject[lang]} — {pack.topic[lang]} ({kn ? 'ಕಿರು ಮಾದರಿ · 10 ಅಂಕ' : 'Short Mock · 10 Marks'})
            </h1>
            <p class="text-xs text-slate-600 mt-1">{STUDENT_HUB_BUNDLE.studentInstructions.mock[lang]}</p>
          </div>
          <span class="px-3 py-1 rounded-full bg-saffron-100 text-saffron-900 text-xs font-bold">
            {kn ? 'ಅಭ್ಯಾಸಕ್ಕೆ ಮಾತ್ರ (Practice only)' : 'Practice only'}
          </span>
        </div>

        {/* Hydrated by student-hub.js */}
        <div id="hub-mock-runner" class="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-sm" aria-live="polite">
          <p class="text-sm text-slate-600">{kn ? 'ಮಾದರಿ ಪರೀಕ್ಷೆ ಲೋಡ್ ಆಗುತ್ತಿದೆ…' : 'Loading short mock…'}</p>
        </div>

        <script id="hub-pack-data" type="application/json" nonce={nonce}>
          {raw(JSON.stringify(pack))}
        </script>
      </div>

      <script src="/assets/js/student-hub.js" defer />
    </PublicLayout>,
  );
});

// =============================================================================
// 6. WHAT NEXT? PATHWAYS, COMPARATOR, FAMILY SHEET & KOPPA CHALLENGE
// =============================================================================
studentHubRoutes.get('/:lang{(en|kn)}/students/what-next', (c) => {
  const lang = getLang(c.req.param('lang'));
  const kn = lang === 'kn';
  const siteUrl = getSiteUrl(c.env);
  const nonce = c.get('cspNonce') ?? '';

  const afterSslc = PATHWAY_ROUTES.filter((r) => r.stage === 'after_sslc');
  const afterPuc = PATHWAY_ROUTES.filter((r) => r.stage === 'after_puc');

  return c.html(
    <PublicLayout
      nonce={nonce}
      meta={{
        lang,
        title: kn ? 'ಮುಂದೇನು? · ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ' : 'What Next? · Student Hub',
        description: kn
          ? 'SSLC ಮತ್ತು PUC ನಂತರದ ಶೈಕ್ಷಣಿಕ ದಾರಿಗಳನ್ನು ಹೋಲಿಸಿ, ಕೊಪ್ಪ ಮಳೆನೀರು ಸವಾಲನ್ನು ಪ್ರಯತ್ನಿಸಿ ಮತ್ತು ಕುಟುಂಬ ಚರ್ಚಾ ಹಾಳೆ ಸಿದ್ಧಪಡಿಸಿ.'
          : 'Compare pathways after SSLC and PUC, try the Koppa rainwater challenge, and print a 1-page Family Discussion Sheet.',
        pathWithoutLang: '/students/what-next',
        siteUrl,
      }}
    >
      <div id="student-hub-root" data-hub-page="what-next" data-lang={lang}>
        <HubControlsBar lang={lang} activeSection="what-next" />

        <div class="mb-6 print:hidden">
          <h1 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mb-2">
            {kn ? 'ಮುಂದೇನು? (What Next?)' : 'What Next?'}
          </h1>
          <p class="text-sm text-slate-600 max-w-2xl">
            {kn
              ? 'ವ್ಯಕ್ತಿತ್ವ ಪರೀಕ್ಷೆಯಲ್ಲ — ನಿಜವಾದ ವಿಷಯಗಳು, ವೆಚ್ಚ, ಪ್ರಯಾಣ ಮತ್ತು ಭವಿಷ್ಯದ ಅವಕಾಶಗಳನ್ನು ಹೋಲಿಸಿ ನಿಮ್ಮ ನಿರ್ಧಾರವನ್ನು ನೀವೇ ತೆಗೆದುಕೊಳ್ಳಿ.'
              : 'No personality quiz assigning your stream — compare real subjects, costs, travel, and later routes, try a local challenge, and prepare a 1-page family sheet.'}
          </p>
        </div>

        {/* Interactive Two-Option Comparator */}
        <section class="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 mb-8 print:hidden">
          <h2 class="font-heading text-lg font-bold text-forest-900 mb-3">
            {kn ? '1. ಎರಡು ದಾರಿಗಳನ್ನು ಅಕ್ಕಪಕ್ಕ ಹೋಲಿಸಿ' : '1. Compare Two Routes Side by Side'}
          </h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <select id="compare-route-a" aria-label="Select first route" class="border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold">
              {PATHWAY_ROUTES.map((r, i) => (
                <option value={r.id} selected={i === 0}>
                  {r.title[lang]}
                </option>
              ))}
            </select>
            <select id="compare-route-b" aria-label="Select second route" class="border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold">
              {PATHWAY_ROUTES.map((r, i) => (
                <option value={r.id} selected={i === 2}>
                  {r.title[lang]}
                </option>
              ))}
            </select>
          </div>
          <div id="compare-output" class="grid grid-cols-1 md:grid-cols-2 gap-4" aria-live="polite" />
        </section>

        {/* Pathway Cards */}
        <section class="mb-8 space-y-6 print:hidden">
          <div>
            <h2 class="font-heading text-lg font-bold text-forest-900 mb-3">
              {kn ? 'SSLC ನಂತರದ ದಾರಿಗಳು' : 'After SSLC (Class 10)'}
            </h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              {afterSslc.map((r) => (
                <article class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2 text-xs sm:text-sm">
                  <h3 class="font-heading text-base font-bold text-forest-900">{r.title[lang]}</h3>
                  <p class="text-slate-700">{r.summary[lang]}</p>
                  <p><strong>{kn ? 'ವಿಷಯ/ಗಮನ:' : 'Focus:'}</strong> {r.subjectsOrFocus[lang]}</p>
                  <p><strong>{kn ? 'ವೆಚ್ಚ ಮತ್ತು ಪ್ರಯಾಣ:' : 'Cost & travel:'}</strong> {r.costAndTravel[lang]}</p>
                  <p class="bg-saffron-50 border border-saffron-200 rounded-xl p-2.5 text-forest-900">
                    <strong>{kn ? 'ಪರಿಶೀಲಿಸಬೇಕಾದ ಪ್ರಶ್ನೆ:' : 'Question to verify:'}</strong> {r.verifyQuestion[lang]}
                  </p>
                  <a href={r.officialUrl} target="_blank" rel="noopener noreferrer" class="inline-block text-xs font-bold text-forest-800 underline">
                    {r.officialLabel[lang]} ↗ ({kn ? `ಪರಿಶೀಲನೆ: ${r.verifiedOn}` : `Verified: ${r.verifiedOn}`})
                  </a>
                </article>
              ))}
            </div>
          </div>

          <div>
            <h2 class="font-heading text-lg font-bold text-forest-900 mb-3">
              {kn ? 'PUC ನಂತರದ ದಾರಿಗಳು' : 'After II PUC'}
            </h2>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              {afterPuc.map((r) => (
                <article class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2 text-xs sm:text-sm">
                  <h3 class="font-heading text-base font-bold text-forest-900">{r.title[lang]}</h3>
                  <p class="text-slate-700">{r.summary[lang]}</p>
                  <p><strong>{kn ? 'ಮುಂದಿನ ಹಾದಿ:' : 'Later routes:'}</strong> {r.laterRoutes[lang]}</p>
                  <p class="bg-saffron-50 border border-saffron-200 rounded-xl p-2.5 text-forest-900">
                    <strong>{kn ? 'ಪರಿಶೀಲಿಸಬೇಕಾದ ಪ್ರಶ್ನೆ:' : 'Question to verify:'}</strong> {r.verifyQuestion[lang]}
                  </p>
                  <a href={r.officialUrl} target="_blank" rel="noopener noreferrer" class="inline-block text-xs font-bold text-forest-800 underline">
                    {r.officialLabel[lang]} ↗ ({r.verifiedOn})
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Koppa Rainwater Challenge (3 Variants, 20 min each, Sample Data) */}
        <section class="bg-forest-50 border border-forest-200 rounded-2xl p-5 sm:p-6 mb-8 print:hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="font-heading text-lg font-bold text-forest-900">
              {kn ? '2. ಕೊಪ್ಪ ಮಳೆನೀರು ಸಂಗ್ರಹ ಸವಾಲು (20 ನಿಮಿಷ · ಮಾದರಿ ದತ್ತಾಂಶ)' : '2. Koppa Rainwater Challenge (20 min · Sample Data)'}
            </h2>
            <span class="px-2.5 py-0.5 rounded-full bg-white text-forest-900 text-[11px] font-bold border border-forest-200">
              {kn ? 'ಕ್ಷೇತ್ರಕಾರ್ಯ ಅಗತ್ಯವಿಲ್ಲ · ಮಾದರಿ ದತ್ತಾಂಶ' : 'Sample data · No fieldwork needed'}
            </span>
          </div>
          <p class="text-xs sm:text-sm text-slate-700 mb-4">
            {kn
              ? 'ನೀವು ಯಾವ ರೀತಿಯ ಕೆಲಸವನ್ನು ಆನಂದಿಸುತ್ತೀರಿ ಎಂದು ತಿಳಿಯಲು ಈ ಮೂರು 20-ನಿಮಿಷದ ಚಟುವಟಿಕೆಗಳಲ್ಲಿ ಒಂದನ್ನು ಪ್ರಯತ್ನಿಸಿ (ಮಾದರಿ ಊಹೆ: 120 m² ಛಾವಣಿ, 2,500 mm ವಾರ್ಷಿಕ ಮಳೆ, 0.80 ಸಂಗ್ರಹ ದಕ್ಷತೆ):'
              : 'Try one of these three 20-minute activities to discover what kind of problem-solving you enjoy (Sample assumptions: 120 m² roof, 2,500 mm annual rainfall, 0.80 runoff efficiency):'}
          </p>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
            <div class="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <span class="font-bold text-forest-900 block">A. {kn ? 'ವಿಜ್ಞಾನ / ಗಣಿತ: ನೀರಿನ ಅಂದಾಜು' : 'Science / Maths: Estimate Collection'}</span>
              <p class="text-slate-600">
                {kn
                  ? 'ಸೂತ್ರ: ಲೀಟರ್ = ಛಾವಣಿ (m²) × ಮಳೆ (mm) × 0.80. ಮಾದರಿ ಉತ್ತರ: 120 × 2,500 × 0.80 = 2,40,000 ಲೀಟರ್/ವರ್ಷ.'
                  : 'Formula: Litres = Roof (m²) × Rainfall (mm) × 0.80. Example output: 120 × 2,500 × 0.80 = 2,40,000 litres/year.'}
              </p>
              <p class="text-[11px] text-slate-500">
                {kn ? 'ಪರಿಶೀಲಿಸಿ: 10,000 L ಟ್ಯಾಂಕ್ ಎಷ್ಟು ಬಾರಿ ತುಂಬುತ್ತದೆ?' : 'Checklist: How many times does a 10,000 L tank fill?'}
              </p>
            </div>
            <div class="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <span class="font-bold text-forest-900 block">B. {kn ? 'ಕಂಪ್ಯೂಟರ್ / ಡೇಟಾ: ಸನ್ನಿವೇಶ ಹೋಲಿಕೆ' : 'CS / Data: Compare Scenarios'}</span>
              <p class="text-slate-600">
                {kn
                  ? 'ಕಡಿಮೆ ಮಳೆ (1,800 mm), ಸಾಧಾರಣ (2,500 mm) ಮತ್ತು ಅಧಿಕ ಮಳೆ (3,200 mm) ವರ್ಷಗಳನ್ನು ಕೋಷ್ಟಕದಲ್ಲಿ ಹೋಲಿಸಿ.'
                  : 'Build a 3-row table comparing Low (1,800 mm), Normal (2,500 mm), and Heavy (3,200 mm) rainfall years.'}
              </p>
              <p class="text-[11px] text-slate-500">
                {kn ? 'ಪರಿಶೀಲಿಸಿ: ಫಿಲ್ಟರ್ ವೆಚ್ಚಕ್ಕೆ ಯಾವ ಟ್ಯಾಂಕ್ ಗಾತ್ರ ಉತ್ತಮ?' : 'Checklist: Which tank size avoids overflow waste?'}
              </p>
            </div>
            <div class="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <span class="font-bold text-forest-900 block">C. {kn ? 'ವಾಣಿಜ್ಯ: ಬಜೆಟ್ ಶಿಫಾರಸು' : 'Commerce: Budget Recommendation'}</span>
              <p class="text-slate-600">
                {kn
                  ? 'ಮಾದರಿ ವೆಚ್ಚ ₹45,000 ಮತ್ತು ವಾರ್ಷಿಕ ಉಳಿತಾಯ ₹9,000 ಇದ್ದರೆ, ಎಷ್ಟು ವರ್ಷಗಳಲ್ಲಿ ಹೂಡಿಕೆ ಮರಳುತ್ತದೆ? (5 ವರ್ಷ).'
                  : 'With sample setup cost ₹45,000 and annual water savings ₹9,000, calculate payback period (5 years) and write a 3-line recommendation.'}
              </p>
              <p class="text-[11px] text-slate-500">
                {kn ? 'ಪರಿಶೀಲಿಸಿ: ನಿರ್ವಹಣೆ ವೆಚ್ಚವನ್ನು ಸೇರಿಸಿದ್ದೀರಾ?' : 'Checklist: Did you include annual filter maintenance?'}
              </p>
            </div>
          </div>
        </section>

        {/* Printable 1-Page Family Discussion Sheet (Never sent to server) */}
        <section id="family-sheet-section" class="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 class="font-heading text-lg font-bold text-forest-900">
                {kn ? '3. ಕುಟುಂಬ ಚರ್ಚಾ ಹಾಳೆ (Family Discussion Sheet)' : '3. One-Page Family Discussion Sheet'}
              </h2>
              <p class="text-xs text-slate-500 print:hidden">
                {kn ? 'ಈ ವಿವರಗಳು ನಿಮ್ಮ ಸಾಧನದಲ್ಲಿ ಮಾತ್ರ ಇರುತ್ತವೆ — ಸರ್ವರ್‌ಗೆ ಕಳುಹಿಸುವುದಿಲ್ಲ.' : 'Stays private on your device — never submitted to any server.'}
              </p>
            </div>
            <div class="flex gap-2 print:hidden">
              <button id="sheet-copy-wa" type="button" class="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-forest-900 text-xs font-bold cursor-pointer">
                📋 {kn ? 'WhatsApp ಗೆ ನಕಲಿಸಿ' : 'Copy for WhatsApp'}
              </button>
              <button id="sheet-print" type="button" class="px-3 py-1.5 rounded-xl bg-forest-900 text-white text-xs font-bold cursor-pointer">
                🖨️ {kn ? '1 ಪುಟ ಮುದ್ರಿಸಿ' : 'Print 1-Page Plan'}
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
            <label class="block">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ಆಯ್ಕೆ 1 (Option 1)' : 'Option 1'}</span>
              <input id="sheet-opt1" type="text" placeholder={kn ? 'ಉದಾ: II PUC PCMB' : 'e.g., II PUC PCMB'} class="w-full border border-slate-200 rounded-xl px-3 py-2" />
            </label>
            <label class="block">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ಆಯ್ಕೆ 2 (Option 2)' : 'Option 2'}</span>
              <input id="sheet-opt2" type="text" placeholder={kn ? 'ಉದಾ: II PUC EBCA' : 'e.g., II PUC EBCA'} class="w-full border border-slate-200 rounded-xl px-3 py-2" />
            </label>
            <label class="block">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ನಾನು ಪ್ರಯತ್ನಿಸಿದ ಚಟುವಟಿಕೆ' : 'What I tried (pack or challenge)'}</span>
              <input id="sheet-tried" type="text" placeholder={kn ? 'ಉದಾ: ಕೊಪ್ಪ ಮಳೆನೀರು ಸವಾಲು (C)' : 'e.g., Koppa Rainwater Challenge (C)'} class="w-full border border-slate-200 rounded-xl px-3 py-2" />
            </label>
            <label class="block">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ವೆಚ್ಚ / ಪ್ರಯಾಣದ ಬಗ್ಗೆ ತಿಳಿಯಬೇಕಾದದ್ದು' : 'Cost or travel details still to check'}</span>
              <input id="sheet-cost" type="text" placeholder={kn ? 'ಉದಾ: ಹಾಸ್ಟೆಲ್ ಶುಲ್ಕ ಮತ್ತು ಬಸ್ ಸಮಯ' : 'e.g., Hostel fee & bus timing'} class="w-full border border-slate-200 rounded-xl px-3 py-2" />
            </label>
            <label class="block sm:col-span-2">
              <span class="font-bold text-slate-700 block mb-1">{kn ? 'ಎರಡೂ ಆಯ್ಕೆಗಳ ಒಂದು ಲಾಭ ಮತ್ತು ಒಂದು ಸವಾಲು' : 'One advantage & one trade-off for each option'}</span>
              <textarea id="sheet-tradeoffs" rows={2} class="w-full border border-slate-200 rounded-xl px-3 py-2" />
            </label>
            <label class="block sm:col-span-2">
              <span class="font-bold text-forest-900 block mb-1">
                {kn ? 'ಈ ವಾರ ನಾನು ಪ್ರಯತ್ನಿಸಬಹುದಾದ ಅಥವಾ ಪರಿಶೀಲಿಸಬಹುದಾದ ಒಂದು ಕೆಲಸ:' : 'What is one thing I can try or verify this week?'}
              </span>
              <input id="sheet-next" type="text" placeholder={kn ? 'ಉದಾ: ಕಾಲೇಜು ಕಚೇರಿಯಲ್ಲಿ ಪ್ರವೇಶ ವಿವರ ಕೇಳುವುದು' : 'e.g., Talk to a senior / check KEA bulletin'} class="w-full border border-forest-200 rounded-xl px-3 py-2 bg-forest-50/40" />
            </label>
          </div>
          <p id="sheet-status" class="text-xs text-emerald-800 font-semibold mt-2" aria-live="polite" />
        </section>

        <script id="hub-pathways-data" type="application/json" nonce={nonce}>
          {raw(JSON.stringify(PATHWAY_ROUTES))}
        </script>
      </div>

      <script src="/assets/js/student-hub.js" defer />
    </PublicLayout>,
  );
});
