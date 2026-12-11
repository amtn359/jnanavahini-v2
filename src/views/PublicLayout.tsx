import type { FC, PropsWithChildren } from 'hono/jsx';
import { raw } from 'hono/html';
import { SITE_CONFIG } from '../config/site';
import { t } from '../lib/i18n/t';
import { orgJsonLd, type SeoMeta } from '../lib/seo';

interface PublicLayoutProps extends PropsWithChildren {
  meta: SeoMeta;
  nonce: string;
  fullBleed?: boolean;
}

export const PublicLayout: FC<PublicLayoutProps> = ({ meta, nonce, fullBleed = false, children }) => {
  const { lang, title, pathWithoutLang, siteUrl } = meta;
  const defaultDesc =
    lang === 'kn'
      ? 'ಜ್ಞಾನವಾಹಿನಿ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆಗಳು, ಕೊಪ್ಪ — ಸೇವಾ ವಾಹಿನಿ ಟ್ರಸ್ಟ್ (ರಿ.) ಅಡಿಯಲ್ಲಿ ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿವರೆಗೆ ಮೌಲ್ಯಾಧಾರಿತ ಶಿಕ್ಷಣ ಮತ್ತು ಉಚಿತ ನವಚೇತನ ವಿಶೇಷ ಶಾಲೆ.'
      : 'Jnanavahini Institutions, Koppa (Seva Vahini Trust R.) — Vidya Bharati value-based education from Pre-KG to PUC with 12-year 100% SSLC, 100% II PUC & free Navachetana Special School.';
  const description = (meta.description || '').trim().length >= 55 ? meta.description.trim() : defaultDesc;
  const ogTitle =
    pathWithoutLang === '/' || pathWithoutLang === ''
      ? lang === 'kn'
        ? 'ಜ್ಞಾನವಾಹಿನಿ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆಗಳು, ಕೊಪ್ಪ | ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿ · ಸೇವಾ ವಾಹಿನಿ ಟ್ರಸ್ಟ್ (ರಿ.)'
        : 'Jnanavahini Institutions, Koppa | Pre-KG to PUC, Seva Vahini Trust (R.)'
      : `${title} | ${t(lang, 'site.name')}`;
  const altLang = lang === 'en' ? 'kn' : 'en';
  const cleanPath = pathWithoutLang.startsWith('/') ? pathWithoutLang : `/${pathWithoutLang}`;
  const canonicalUrl = `${siteUrl}/${lang}${cleanPath === '/' ? '/' : cleanPath}`;
  const enUrl = `${siteUrl}/en${cleanPath === '/' ? '/' : cleanPath}`;
  const knUrl = `${siteUrl}/kn${cleanPath === '/' ? '/' : cleanPath}`;
  const ogImg = meta.ogImage ?? `${siteUrl}/assets/images/og_share_campus.jpg`;
  const ldBlocks = [orgJsonLd(siteUrl), ...(meta.jsonLd ?? [])];

  const navItems: Array<{ href: string; key: 'nav.home' | 'nav.about' | 'nav.wings' | 'nav.campus_life' | 'nav.admissions' | 'nav.alumni' | 'nav.donate' | 'nav.contact'; path: string }> = [
    { href: `/${lang}/`, key: 'nav.home', path: '/' },
    { href: `/${lang}/about`, key: 'nav.about', path: '/about' },
    { href: `/${lang}/wings`, key: 'nav.wings', path: '/wings' },
    { href: `/${lang}/campus-life`, key: 'nav.campus_life', path: '/campus-life' },
    { href: `/${lang}/admissions`, key: 'nav.admissions', path: '/admissions' },
    { href: `/${lang}/alumni`, key: 'nav.alumni', path: '/alumni' },
    { href: `/${lang}/donate`, key: 'nav.donate', path: '/donate' },
    { href: `/${lang}/contact`, key: 'nav.contact', path: '/contact' },
  ];

  return (
    <html lang={lang}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${title} | ${t(lang, 'site.name')}`}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonicalUrl} />
        <link rel="alternate" hreflang="en" href={enUrl} />
        <link rel="alternate" hreflang="kn" href={knUrl} />
        <link rel="alternate" hreflang="x-default" href={enUrl} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <meta name="theme-color" content="#0a261a" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/assets/images/logo.jpg" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Merriweather:wght@700&family=Noto+Sans+Kannada:wght@400;600;700&family=Noto+Serif+Kannada:wght@700&display=swap"
          rel="stylesheet"
        />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={t(lang, 'site.name')} />
        <meta property="og:title" content={ogTitle} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:image" content={ogImg} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="stylesheet" href="/assets/css/app.css" />
        {ldBlocks.map((block) => (
          <script type="application/ld+json" nonce={nonce}>
            {raw(JSON.stringify(block))}
          </script>
        ))}
      </head>
      <body class="bg-cream text-slate-900 antialiased min-h-screen flex flex-col pb-16 lg:pb-0 selection:bg-saffron-100 selection:text-forest-900">
        <a
          href="#main-content"
          class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 bg-forest-900 text-white px-4 py-2 rounded z-50"
        >
          {t(lang, 'site.skip_to_content')}
        </a>

        {/* 3px Saffron-Gold Heritage Accent Hairline */}
        <div class="h-[3px] w-full bg-gradient-to-r from-saffron-600 via-saffron-400 to-saffron-600" />

        {/* Tier 0: Top Utility Bar (desktop only; mobile uses slim Tier-2 header + drawer) */}
        <div class="hidden lg:block bg-forest-900 text-forest-100 text-xs border-b border-forest-800 print:hidden">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 sm:gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="font-semibold text-saffron-400 tracking-wide truncate">॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥</span>
              <span class="hidden md:inline text-forest-200/40">|</span>
              <span class="hidden md:inline text-forest-200/90 truncate">Kalidasa Road, Koppa – 577126, Karnataka</span>
            </div>
            <div class="flex items-center gap-2 sm:gap-3 shrink-0">
              <a
                href={`/${lang}/students`}
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-saffron-500/20 hover:bg-saffron-500/30 text-saffron-300 border border-saffron-400/50 text-[11px] font-bold transition-colors"
              >
                <span>🎓 {lang === 'kn' ? 'ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ' : 'Student Hub'}</span>
              </a>
              <a
                href={`/${lang}/search`}
                data-open-search="1"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-forest-800 hover:bg-forest-700 text-forest-100 border border-forest-700/80 text-[11px] font-medium transition-colors"
              >
                <svg class="w-3.5 h-3.5 text-saffron-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <span>{t(lang, 'nav.search')}</span>
                <kbd class="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-forest-900/90 text-forest-200 rounded border border-forest-700">Ctrl K</kbd>
              </a>
              <div class="inline-flex rounded-full bg-forest-800 p-0.5 border border-forest-700 text-[11px] font-bold" role="group" aria-label="Language switcher">
                <a
                  href={`/en${cleanPath === '/' ? '/' : cleanPath}`}
                  hreflang="en"
                  class={lang === 'en' ? 'px-2.5 py-0.5 rounded-full bg-saffron-500 text-forest-950' : 'px-2.5 py-0.5 rounded-full text-forest-200 hover:text-white'}
                >
                  English
                </a>
                <a
                  href={`/kn${cleanPath === '/' ? '/' : cleanPath}`}
                  hreflang="kn"
                  class={lang === 'kn' ? 'px-2.5 py-0.5 rounded-full bg-saffron-500 text-forest-950' : 'px-2.5 py-0.5 rounded-full text-forest-200 hover:text-white'}
                >
                  ಕನ್ನಡ
                </a>
              </div>
              <a
                href="/admin/login"
                class="inline-flex items-center gap-1.5 text-[11px] text-forest-200 hover:text-saffron-400 transition-colors font-medium pl-0.5"
              >
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span class="hidden sm:inline">Staff Admin</span>
              </a>
            </div>
          </div>
        </div>

        {/* Tier 1: Spacious Institutional Brand Masthead (desktop only to keep mobile hero above fold) */}
        <header data-print-hide="1" id="site-masthead" class="hidden lg:block bg-white border-b border-slate-100">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-5 flex items-center justify-between gap-4">
            <a href={`/${lang}/`} class="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <img
                src="/assets/images/logo.jpg"
                alt="Jnanavahini Emblem"
                class="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-2xl object-cover shadow-md border-2 border-saffron-400/60 shrink-0"
              />
              <div class="min-w-0">
                <div class="font-heading font-bold text-forest-900 text-base sm:text-2xl lg:text-[26px] leading-snug">
                  {t(lang, 'site.name')}
                </div>
                <div class="text-[11px] sm:text-sm text-slate-600 font-medium mt-0.5 leading-snug">
                  {t(lang, 'site.tagline')}
                </div>
              </div>
            </a>

            {/* 25-Year Silver Jubilee Seal */}
            <div class="hidden lg:flex items-center gap-3 bg-cream border border-saffron-400/40 rounded-2xl px-4 py-2.5 shadow-sm shrink-0">
              <div class="w-10 h-10 rounded-xl bg-forest-900 text-saffron-400 flex flex-col items-center justify-center leading-none border border-saffron-400/40">
                <span class="font-heading font-extrabold text-sm">25</span>
                <span class="text-[8px] font-bold uppercase tracking-wider text-forest-100">YRS</span>
              </div>
              <div>
                <div class="text-xs font-extrabold text-forest-900 leading-tight">
                  {lang === 'kn' ? 'ರಜತ ಮಹೋತ್ಸವ (2002–2026)' : 'Silver Jubilee (2002–2026)'}
                </div>
                <div class="text-[11px] text-saffron-700 font-semibold mt-0.5">80G • 12A • CSR Registered</div>
              </div>
            </div>
          </div>
        </header>

        {/* Tier 2: Sticky Navigation Bar — Mobile Hamburger + Compact Brand + Donate, Desktop Full Nav */}
        <div id="sticky-nav" class="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs transition-shadow">
          <div class="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-3">
            {/* Mobile Hamburger Button (44x44px tap target) */}
            <div class="flex items-center gap-2 lg:hidden min-w-0">
              <button
                id="mobile-menu-open"
                type="button"
                aria-label={lang === 'kn' ? 'ಮೆನು ತೆರೆಯಿರಿ' : 'Open navigation menu'}
                aria-expanded="false"
                aria-controls="mobile-nav-drawer"
                class="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-forest-50 text-forest-900 transition-colors cursor-pointer shrink-0"
              >
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="4" x2="20" y1="6" y2="6" />
                  <line x1="4" x2="20" y1="12" y2="12" />
                  <line x1="4" x2="20" y1="18" y2="18" />
                </svg>
              </button>
              <a href={`/${lang}/`} class="inline-flex items-center gap-2 min-w-0">
                <img
                  src="/assets/images/logo.jpg"
                  alt="Jnanavahini Emblem"
                  class="w-7 h-7 rounded-lg object-cover border border-saffron-400/70 shrink-0"
                />
                <span class="font-heading font-bold text-forest-900 text-sm truncate">
                  {lang === 'kn' ? 'ಜ್ಞಾನವಾಹಿನಿ, ಕೊಪ್ಪ' : 'Jnanavahini, Koppa'}
                </span>
              </a>
            </div>

            {/* Compact Desktop Brand revealed when scrolled past masthead */}
            <a
              href={`/${lang}/`}
              data-scroll-show="1"
              class="hidden items-center gap-2.5 shrink-0 pr-1"
            >
              <img
                src="/assets/images/logo.jpg"
                alt="Jnanavahini Emblem"
                class="w-8 h-8 rounded-lg object-cover border border-saffron-400/70 shadow-xs"
              />
              <span class="font-heading font-bold text-forest-900 text-sm whitespace-nowrap">
                {lang === 'kn' ? 'ಜ್ಞಾನವಾಹಿನಿ, ಕೊಪ್ಪ' : 'Jnanavahini, Koppa'}
              </span>
            </a>

            <nav aria-label="Main navigation" class="hidden lg:flex items-center justify-center gap-0.5 xl:gap-1.5 text-[13px] font-medium text-slate-700 h-full mx-auto">
              {navItems.map((item) => {
                const isActive = cleanPath === item.path || (item.path !== '/' && cleanPath.startsWith(item.path));
                return (
                  <a
                    href={item.href}
                    class={`whitespace-nowrap h-full inline-flex items-center px-2.5 xl:px-3 hover:text-forest-900 hover:bg-forest-50/70 transition-colors ${isActive ? 'nav-link-active' : ''}`}
                  >
                    {t(lang, item.key)}
                  </a>
                );
              })}
            </nav>

            {/* Right Controls: Search + Language Toggle (revealed on scroll) + Donate (80G) always visible */}
            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-open-search="1"
                data-scroll-show="1"
                aria-label={t(lang, 'nav.search')}
                class="hidden items-center justify-center w-8 h-8 rounded-full border border-slate-200 bg-slate-50 hover:bg-emerald-50 text-forest-900 transition-colors cursor-pointer"
              >
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </button>
              <a
                href={`/${altLang}${cleanPath === '/' ? '/' : cleanPath}`}
                hreflang={altLang}
                data-scroll-show="1"
                class="hidden items-center px-2.5 py-1 rounded-full border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-forest-900 text-xs font-bold transition-colors whitespace-nowrap"
              >
                {altLang === 'kn' ? 'ಕನ್ನಡ' : 'English'}
              </a>
              <a
                href={`/${altLang}${cleanPath === '/' ? '/' : cleanPath}`}
                hreflang={altLang}
                aria-label={altLang === 'kn' ? 'ಕನ್ನಡ ಭಾಷೆಗೆ ಬದಲಿಸಿ' : 'Switch to English'}
                class="lg:hidden inline-flex items-center justify-center min-h-[40px] px-2.5 rounded-xl border border-forest-200 bg-forest-50 hover:bg-forest-100 text-forest-900 text-xs font-bold transition-colors shrink-0"
              >
                {altLang === 'kn' ? 'ಕನ್ನಡ' : 'EN'}
              </a>
              <a
                href={`/${lang}/donate`}
                class="inline-flex items-center gap-1.5 min-h-[40px] bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-xs px-3 sm:px-3.5 py-2 rounded-xl shadow-sm transition-colors shrink-0"
              >
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                </svg>
                <span>{lang === 'kn' ? 'ದೇಣಿಗೆ (80G)' : 'Donate (80G)'}</span>
              </a>
            </div>
          </div>
        </div>

        {/* Mobile Slide-Over Navigation Drawer */}
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'kn' ? 'ಮೊಬೈಲ್ ಮೆನು' : 'Mobile Navigation'}
          class="hidden fixed inset-0 z-50 lg:hidden bg-forest-950/60 backdrop-blur-sm"
        >
          <div class="w-80 max-w-[86vw] h-full bg-white shadow-2xl flex flex-col overflow-y-auto">
            <div class="bg-forest-900 text-white px-4 py-4 flex items-center justify-between border-b-2 border-saffron-500">
              <div class="flex items-center gap-2.5 min-w-0">
                <img src="/assets/images/logo.jpg" alt="Jnanavahini Emblem" class="w-9 h-9 rounded-xl object-cover border border-saffron-400/70 shrink-0" />
                <div class="min-w-0">
                  <div class="font-heading font-bold text-sm truncate">{lang === 'kn' ? 'ಜ್ಞಾನವಾಹಿನಿ, ಕೊಪ್ಪ' : 'Jnanavahini, Koppa'}</div>
                  <div class="text-[10px] text-saffron-400">॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥</div>
                </div>
              </div>
              <button
                id="mobile-menu-close"
                type="button"
                aria-label={lang === 'kn' ? 'ಮೆನು ಮುಚ್ಚಿ' : 'Close navigation menu'}
                class="w-11 h-11 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <nav aria-label="Mobile menu links" class="p-3 space-y-1 flex-1">
              {navItems.map((item) => {
                const isActive = cleanPath === item.path || (item.path !== '/' && cleanPath.startsWith(item.path));
                return (
                  <a
                    href={item.href}
                    class={`flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors ${
                      isActive ? 'bg-forest-900 text-saffron-400' : 'text-slate-800 hover:bg-forest-50'
                    }`}
                  >
                    <span>{t(lang, item.key)}</span>
                    <span class="text-xs opacity-60">→</span>
                  </a>
                );
              })}

              <div class="pt-3 mt-3 border-t border-slate-200 grid grid-cols-2 gap-1.5 text-xs">
                <a href={`/${lang}/notices`} class="px-3 py-2.5 rounded-lg bg-cream text-forest-900 font-semibold hover:bg-forest-50">{t(lang, 'nav.notices')}</a>
                <a href={`/${lang}/events`} class="px-3 py-2.5 rounded-lg bg-cream text-forest-900 font-semibold hover:bg-forest-50">{t(lang, 'nav.events')}</a>
                <a href={`/${lang}/results`} class="px-3 py-2.5 rounded-lg bg-cream text-forest-900 font-semibold hover:bg-forest-50">{t(lang, 'nav.results')}</a>
                <a href={`/${lang}/faculty`} class="px-3 py-2.5 rounded-lg bg-cream text-forest-900 font-semibold hover:bg-forest-50">{t(lang, 'nav.faculty')}</a>
                <a href={`/${lang}/students`} class="col-span-2 px-3 py-2.5 rounded-lg bg-forest-900 text-saffron-400 font-bold hover:bg-forest-800 text-center">🎓 {lang === 'kn' ? 'ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ (Student Hub)' : 'Student Hub (Class 10 & II PUC)'}</a>
              </div>
            </nav>

            <div class="p-4 border-t border-slate-200 bg-cream space-y-2.5">
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  data-open-search="1"
                  class="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-forest-900 cursor-pointer"
                >
                  🔍 {t(lang, 'nav.search')}
                </button>
                <a
                  href={`/${altLang}${cleanPath === '/' ? '/' : cleanPath}`}
                  hreflang={altLang}
                  class="px-3.5 py-2.5 rounded-xl bg-forest-900 text-saffron-400 text-xs font-bold"
                >
                  {altLang === 'kn' ? 'ಕನ್ನಡ' : 'English'}
                </a>
              </div>
              <a
                href="/admin/login"
                class="block text-center text-xs font-semibold text-slate-600 hover:text-forest-900 py-1.5"
              >
                🔒 {lang === 'kn' ? 'ಸಿಬ್ಬಂದಿ ಆಡ್ಮಿನ್ ಲಾಗಿನ್' : 'Staff Admin Login'}
              </a>
            </div>
          </div>
        </div>

        <main id="main-content" class={fullBleed ? 'flex-1 w-full' : 'flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10'}>
          {children}
        </main>

        <footer data-print-hide="1" class="bg-forest-900 text-forest-100 mt-16 border-t-4 border-saffron-500">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid md:grid-cols-3 gap-8 text-sm">
            <div>
              <div class="flex items-center gap-3 mb-3">
                <img src="/assets/images/logo.jpg" alt="Jnanavahini Emblem" class="w-10 h-10 rounded-xl object-cover border border-saffron-400/60" />
                <div>
                  <h2 class="font-heading font-bold text-white leading-snug">{t(lang, 'site.name')}</h2>
                  <p class="text-[11px] text-saffron-400">॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥</p>
                </div>
              </div>
              <p class="text-forest-100/90 text-xs leading-relaxed">{SITE_CONFIG.institution.address}</p>
              <p class="mt-2 text-xs text-forest-200/80">{SITE_CONFIG.institution.guidance}</p>
            </div>
            <div>
              <h2 class="font-heading font-bold text-white mb-3">{t(lang, 'contact.title')}</h2>
              <ul class="space-y-1.5 text-xs">
                <li>School Office: <a class="underline hover:text-saffron-400" href={`mailto:${SITE_CONFIG.contacts.school.email}`}>{SITE_CONFIG.contacts.school.email}</a></li>
                <li>PU College (+2): <a class="underline hover:text-saffron-400" href={`mailto:${SITE_CONFIG.contacts.puc.email}`}>{SITE_CONFIG.contacts.puc.email}</a></li>
                <li>Seva Vahini Trust (80G/CSR): <a class="underline hover:text-saffron-400" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a></li>
                <li class="pt-1 text-saffron-400 font-semibold">PU Helpline: 8762564754 · 9481425791 · 9611045212</li>
                <li class="pt-1">
                  PU College Instagram: 
                  <a
                    class="underline text-saffron-400 hover:text-white font-semibold"
                    href="https://www.instagram.com/jnanavahini_pu_college_koppa/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    @jnanavahini_pu_college_koppa
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h2 class="font-heading font-bold text-white mb-3">{lang === 'kn' ? 'ತ್ವರಿತ ಕೊಂಡಿಗಳು' : 'Quick Links'}</h2>
              <ul class="grid grid-cols-2 gap-1.5 text-xs">
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/notices`}>{t(lang, 'nav.notices')}</a></li>
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/events`}>{t(lang, 'nav.events')}</a></li>
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/results`}>{t(lang, 'nav.results')}</a></li>
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/faculty`}>{t(lang, 'nav.faculty')}</a></li>
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/downloads`}>{t(lang, 'nav.downloads')}</a></li>
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/privacy`}>{t(lang, 'footer.privacy')}</a></li>
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/accessibility`}>{t(lang, 'footer.accessibility')}</a></li>
                <li><a class="underline hover:text-saffron-400" href={`/${lang}/contact?topic=photo-removal`}>{t(lang, 'footer.photo_removal')}</a></li>
              </ul>
            </div>
          </div>
          <div class="border-t border-forest-800 py-4 text-center text-xs text-forest-200/80">
            © 2002–2026 Jnanavahini Institutions &amp; Seva Vahini Trust (R.), Koppa · Silver Jubilee Platform v2
          </div>
        </footer>

        {/* Mobile Bottom Tab Bar (restores v1 quick-thumb navigation on phones) */}
        <nav
          aria-label={lang === 'kn' ? 'ಮೊಬೈಲ್ ತ್ವರಿತ ನ್ಯಾವಿಗೇಷನ್' : 'Mobile quick navigation'}
          class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg pb-[env(safe-area-inset-bottom)]"
        >
          <div class="grid grid-cols-5">
            {[
              { href: `/${lang}/`, path: '/', label: lang === 'kn' ? 'ಮುಖಪುಟ' : 'Home', icon: 'home' },
              { href: `/${lang}/wings`, path: '/wings', label: lang === 'kn' ? 'ವಿಭಾಗಗಳು' : 'Wings', icon: 'wings' },
              { href: `/${lang}/campus-life#gallery`, path: '/campus-life', label: lang === 'kn' ? 'ಗ್ಯಾಲರಿ' : 'Gallery', icon: 'gallery' },
              { href: `/${lang}/admissions`, path: '/admissions', label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ' : 'Admissions', icon: 'admissions' },
              { href: `/${lang}/donate`, path: '/donate', label: lang === 'kn' ? 'ದೇಣಿಗೆ' : 'Donate', icon: 'donate' },
            ].map((tab) => {
              const active = cleanPath === tab.path || (tab.path !== '/' && cleanPath.startsWith(tab.path));
              return (
                <a
                  href={tab.href}
                  class={`flex flex-col items-center justify-center min-h-[56px] py-1.5 text-[10px] font-bold transition-colors ${
                    active ? 'text-forest-900 bg-forest-50/80 border-t-2 border-saffron-500' : 'text-slate-600 hover:text-forest-900'
                  }`}
                >
                  {tab.icon === 'home' && (
                    <svg class="w-5 h-5 mb-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                      <polyline points="9 22 9 12 15 12 15 22" />
                    </svg>
                  )}
                  {tab.icon === 'wings' && (
                    <svg class="w-5 h-5 mb-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                      <path d="M6 12v5c3 3 9 3 12 0v-5" />
                    </svg>
                  )}
                  {tab.icon === 'gallery' && (
                    <svg class="w-5 h-5 mb-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                      <circle cx="9" cy="9" r="2" />
                      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                    </svg>
                  )}
                  {tab.icon === 'admissions' && (
                    <svg class="w-5 h-5 mb-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                      <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
                    </svg>
                  )}
                  {tab.icon === 'donate' && (
                    <svg class="w-5 h-5 mb-0.5 text-saffron-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                    </svg>
                  )}
                  <span class="truncate max-w-full px-0.5">{tab.label}</span>
                </a>
              );
            })}
          </div>
        </nav>

        <script nonce={nonce}>
          {raw(
            `(function(){${
              cleanPath === '/'
                ? "var h=location.hash;if(h&&h.startsWith('#/')){var m={'#/puc':'/en/wings/puc','#/navachetana':'/en/wings/navachetana','#/admissions':'/en/admissions','#/donate':'/en/donate','#/events':'/en/events','#/about':'/en/about','#/contact':'/en/contact'};var t=m[h.toLowerCase()];if(t)location.replace(t);}"
                : ''
            }})();`,
          )}
        </script>
        <div id="jnanamitra-root" data-print-hide="1" />
        <script src="/assets/js/jnanamitra.js" defer />
        <script src="/assets/js/analytics-beacon.js" defer />
        {/* Global Ctrl+K Quick-Search Modal (v1 Signature) */}
        <div
          id="quick-search-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Search"
          class="hidden fixed inset-0 z-50 bg-forest-950/60 backdrop-blur-sm p-4 sm:p-8 flex items-start justify-center pt-16 sm:pt-24"
        >
          <div class="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div class="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
              <svg class="w-5 h-5 text-forest-800 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                id="quick-search-input"
                type="search"
                enterkeyhint="search"
                placeholder={lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ, ಪಿಯು ಕಾಲೇಜು, 80G ದೇಣಿಗೆ, ಸೂಚನೆಗಳನ್ನು ಹುಡುಕಿ...' : 'Search admissions, PU College, NEET/JEE, 80G bank details, notices...'}
                class="flex-1 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                id="quick-search-close"
                type="button"
                class="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                Esc
              </button>
            </div>
            <div class="px-4 py-3 bg-slate-50/70 border-b border-slate-100">
              <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                {lang === 'kn' ? 'ಜನಪ್ರಿಯ ಹುಡುಕಾಟಗಳು' : 'POPULAR QUICK SEARCHES'}
              </div>
              <div class="flex flex-wrap gap-1.5">
                {[
                  { label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ 2026–27' : 'Admissions 2026–27', q: 'Admissions', cls: 'bg-emerald-50 text-forest-900 border-emerald-200' },
                  { label: lang === 'kn' ? 'ಪಿಯು ಕಾಲೇಜು (NEET/JEE/CA)' : 'PU College (NEET/JEE/CA)', q: 'PU College', cls: 'bg-emerald-50 text-forest-900 border-emerald-200' },
                  { label: lang === 'kn' ? '80G ದೇಣಿಗೆ ಮತ್ತು ಬ್ಯಾಂಕ್' : '80G Donation & Bank', q: '80G', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
                  { label: lang === 'kn' ? 'ರಜತ ಭವನ / ರಜತ ಮಹೋತ್ಸವ' : 'Silver Jubilee / Rajatha Bhavana', q: 'Silver Jubilee', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
                  { label: lang === 'kn' ? 'ನವಚೇತನ (ಉಚಿತ)' : 'Navachetana', q: 'Navachetana', cls: 'bg-slate-100 text-slate-800 border-slate-200' },
                  { label: lang === 'kn' ? 'ಗೂಗಲ್ ಮ್ಯಾಪ್ ಮತ್ತು ಸಂಪರ್ಕ' : 'Campus Map & Contact', q: 'Contact', cls: 'bg-slate-100 text-slate-800 border-slate-200' },
                ].map((chip) => (
                  <button
                    type="button"
                    data-search-chip={chip.q}
                    class={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer hover:opacity-85 ${chip.cls}`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
            <div id="quick-search-results" class="max-h-80 overflow-y-auto p-2 space-y-1" />
          </div>
        </div>

        {/* YouTube / Event Video Lightbox Modal */}
        <div
          id="video-lightbox-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Campus Video Player"
          class="hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center"
        >
          <div class="w-full max-w-4xl bg-forest-950 rounded-2xl overflow-hidden border border-forest-800 shadow-2xl">
            <div class="px-4 py-3 flex items-center justify-between border-b border-forest-800">
              <h3 id="video-lightbox-title" class="text-sm font-bold text-white truncate" />
              <button
                id="video-lightbox-close"
                type="button"
                class="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <div class="aspect-video bg-black">
              <iframe
                id="video-lightbox-frame"
                title="Campus Event Video"
                class="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowfullscreen
              />
            </div>
          </div>
        </div>

        {/* Full-Size Swipeable Campus Photo Lightbox Modal */}
        <div
          id="photo-lightbox-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Campus Photo Viewer"
          class="hidden fixed inset-0 z-50 bg-black/90 backdrop-blur-sm p-2 sm:p-4 flex items-center justify-center"
        >
          <div class="w-full max-w-4xl bg-forest-950 rounded-2xl overflow-hidden border border-forest-800 shadow-2xl flex flex-col max-h-[94dvh]">
            <div class="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 border-b border-forest-800">
              <div class="min-w-0 flex-1">
                <h3 id="photo-lightbox-caption" class="text-xs sm:text-sm font-bold text-white truncate" />
                <div id="photo-lightbox-counter" class="text-[11px] font-mono text-saffron-400" />
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  id="photo-lightbox-share"
                  type="button"
                  aria-label={lang === 'kn' ? 'ಫೋಟೋ ಹಂಚಿಕೊಳ್ಳಿ' : 'Share photo'}
                  class="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                >
                  <span>↗</span>
                  <span class="hidden sm:inline">{lang === 'kn' ? 'ಹಂಚಿಕೊಳ್ಳಿ' : 'Share'}</span>
                </button>
                <button
                  id="photo-lightbox-close"
                  type="button"
                  aria-label={lang === 'kn' ? 'ಮುಚ್ಚಿ' : 'Close photo viewer'}
                  class="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold cursor-pointer inline-flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
            </div>
            <div id="photo-lightbox-stage" class="relative bg-black flex items-center justify-center flex-1 min-h-[260px] max-h-[78dvh] overflow-hidden select-none">
              <img id="photo-lightbox-img" src="" alt="" class="max-h-[76dvh] w-auto max-w-full object-contain" />
              <button
                id="photo-lightbox-prev"
                type="button"
                aria-label={lang === 'kn' ? 'ಹಿಂದಿನ ಫೋಟೋ' : 'Previous photo'}
                class="hidden absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/65 hover:bg-black/85 text-white text-xl font-bold border border-white/25 flex items-center justify-center cursor-pointer"
              >
                ‹
              </button>
              <button
                id="photo-lightbox-next"
                type="button"
                aria-label={lang === 'kn' ? 'ಮುಂದಿನ ಫೋಟೋ' : 'Next photo'}
                class="hidden absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/65 hover:bg-black/85 text-white text-xl font-bold border border-white/25 flex items-center justify-center cursor-pointer"
              >
                ›
              </button>
            </div>
          </div>
        </div>

        <script src="/assets/js/public-ui.js" defer />
      </body>
    </html>
  );
};
