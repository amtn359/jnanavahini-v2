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
  const { lang, title, description, pathWithoutLang, siteUrl } = meta;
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
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Merriweather:wght@700;900&family=Noto+Sans+Kannada:wght@400;500;600;700&family=Noto+Serif+Kannada:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={t(lang, 'site.name')} />
        <meta property="og:title" content={title} />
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
      <body class="bg-cream text-slate-900 antialiased min-h-screen flex flex-col selection:bg-saffron-100 selection:text-forest-900">
        <a
          href="#main-content"
          class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 bg-forest-900 text-white px-4 py-2 rounded z-50"
        >
          {t(lang, 'site.skip_to_content')}
        </a>

        {/* 3px Saffron-Gold Heritage Accent Hairline */}
        <div class="h-[3px] w-full bg-gradient-to-r from-saffron-600 via-saffron-400 to-saffron-600" />

        {/* Tier 0: Top Utility Bar matching v1 */}
        <div class="bg-forest-900 text-forest-100 text-xs border-b border-forest-800">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 sm:gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="font-semibold text-saffron-400 tracking-wide truncate">॥ ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ॥</span>
              <span class="hidden md:inline text-forest-200/40">|</span>
              <span class="hidden md:inline text-forest-200/90 truncate">Kalidasa Road, Koppa – 577126, Karnataka</span>
            </div>
            <div class="flex items-center gap-2 sm:gap-3 shrink-0">
              <a
                href={`/${lang}/search`}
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

        {/* Tier 1: Spacious Institutional Brand Masthead */}
        <header class="bg-white border-b border-slate-100">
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

        {/* Tier 2: Centered Sticky Navigation Bar matching v1 */}
        <div class="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-4 overflow-x-auto">
            <div class="hidden lg:block w-28 shrink-0" aria-hidden="true" />
            <nav aria-label="Main navigation" class="flex items-center justify-center gap-1 xl:gap-2 text-[13px] font-medium text-slate-700 h-full mx-auto">
              {navItems.map((item) => {
                const isActive = cleanPath === item.path || (item.path !== '/' && cleanPath.startsWith(item.path));
                return (
                  <a
                    href={item.href}
                    class={`whitespace-nowrap h-full inline-flex items-center px-3 hover:text-forest-900 hover:bg-forest-50/70 transition-colors ${isActive ? 'nav-link-active' : ''}`}
                  >
                    {t(lang, item.key)}
                  </a>
                );
              })}
            </nav>
            <a
              href={`/${lang}/donate`}
              class="hidden sm:inline-flex items-center gap-1.5 bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition-colors shrink-0"
            >
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
              </svg>
              <span>{lang === 'kn' ? 'ದೇಣಿಗೆ (80G)' : 'Donate (80G)'}</span>
            </a>
          </div>
        </div>

        <main id="main-content" class={fullBleed ? 'flex-1 w-full' : 'flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10'}>
          {children}
        </main>

        <footer class="bg-forest-900 text-forest-100 mt-16 border-t-4 border-saffron-500">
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

        <script nonce={nonce}>
          {raw(
            `(function(){document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();location.href='/${lang}/search';}});${
              cleanPath === '/'
                ? "var h=location.hash;if(h&&h.startsWith('#/')){var m={'#/puc':'/en/wings/puc','#/navachetana':'/en/wings/navachetana','#/admissions':'/en/admissions','#/donate':'/en/donate','#/events':'/en/events','#/about':'/en/about','#/contact':'/en/contact'};var t=m[h.toLowerCase()];if(t)location.replace(t);}"
                : ''
            }})();`,
          )}
        </script>
        <div id="jnanamitra-root" />
        <script src="/assets/js/jnanamitra.js" defer />
        <script src="/assets/js/analytics-beacon.js" defer />
      </body>
    </html>
  );
};
