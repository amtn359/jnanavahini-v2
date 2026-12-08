import type { FC, PropsWithChildren } from 'hono/jsx';
import { raw } from 'hono/html';
import { SITE_CONFIG } from '../config/site';
import { t } from '../lib/i18n/t';
import { orgJsonLd, type SeoMeta } from '../lib/seo';

interface PublicLayoutProps extends PropsWithChildren {
  meta: SeoMeta;
  nonce: string;
}

export const PublicLayout: FC<PublicLayoutProps> = ({ meta, nonce, children }) => {
  const { lang, title, description, pathWithoutLang, siteUrl } = meta;
  const cleanPath = pathWithoutLang.startsWith('/') ? pathWithoutLang : `/${pathWithoutLang}`;
  const canonicalUrl = `${siteUrl}/${lang}${cleanPath === '/' ? '/' : cleanPath}`;
  const enUrl = `${siteUrl}/en${cleanPath === '/' ? '/' : cleanPath}`;
  const knUrl = `${siteUrl}/kn${cleanPath === '/' ? '/' : cleanPath}`;
  const otherLang = lang === 'en' ? 'kn' : 'en';
  const switchHref = `/${otherLang}${cleanPath === '/' ? '/' : cleanPath}`;
  const ogImg = meta.ogImage ?? `${siteUrl}/assets/og_share_campus.jpg`;
  const ldBlocks = [orgJsonLd(siteUrl), ...(meta.jsonLd ?? [])];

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
        <meta property="og:type" content="website" />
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
      <body class="bg-cream text-slate-900 min-h-screen flex flex-col">
        <a
          href="#main-content"
          class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 bg-forest-900 text-white px-4 py-2 rounded"
        >
          {t(lang, 'site.skip_to_content')}
        </a>

        <header class="bg-forest-900 text-white border-b-4 border-saffron-500">
          <div class="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <a href={`/${lang}/`} class="text-xl font-bold tracking-tight text-white hover:text-saffron-50">
                {t(lang, 'site.name')}
              </a>
              <p class="text-xs text-forest-50 opacity-90">{t(lang, 'site.motto')}</p>
            </div>
            <nav aria-label="Primary Navigation" class="flex flex-wrap items-center gap-3 text-sm">
              <a href={`/${lang}/wings`} class="hover:text-saffron-500">{t(lang, 'nav.wings')}</a>
              <a href={`/${lang}/admissions`} class="hover:text-saffron-500">{t(lang, 'nav.admissions')}</a>
              <a href={`/${lang}/notices`} class="hover:text-saffron-500">{t(lang, 'nav.notices')}</a>
              <a href={`/${lang}/events`} class="hover:text-saffron-500">{t(lang, 'nav.events')}</a>
              <a href={`/${lang}/results`} class="hover:text-saffron-500">{t(lang, 'nav.results')}</a>
              <a href={`/${lang}/alumni`} class="hover:text-saffron-500">{t(lang, 'nav.alumni')}</a>
              <a href={`/${lang}/donate`} class="bg-saffron-500 text-forest-900 font-semibold px-3 py-1 rounded hover:bg-saffron-600">
                {t(lang, 'nav.donate')}
              </a>
              <a href={`/${lang}/contact`} class="hover:text-saffron-500">{t(lang, 'nav.contact')}</a>
              <a
                href={switchHref}
                hreflang={otherLang}
                class="border border-forest-600 px-2.5 py-1 rounded text-xs font-semibold hover:bg-forest-800"
              >
                {otherLang === 'kn' ? 'ಕನ್ನಡ' : 'English'}
              </a>
            </nav>
          </div>
        </header>

        <main id="main-content" class="flex-1 max-w-6xl w-full mx-auto px-4 py-8">
          {children}
        </main>

        <footer class="bg-forest-900 text-forest-50 mt-12 border-t-4 border-saffron-500">
          <div class="max-w-6xl mx-auto px-4 py-8 grid md:grid-cols-3 gap-6 text-sm">
            <div>
              <h2 class="font-bold text-white mb-2">{t(lang, 'site.name')}</h2>
              <p class="opacity-90">{SITE_CONFIG.institution.address}</p>
              <p class="mt-2 text-xs opacity-80">{SITE_CONFIG.institution.guidance}</p>
            </div>
            <div>
              <h2 class="font-bold text-white mb-2">{t(lang, 'contact.title')}</h2>
              <ul class="space-y-1">
                <li>School: <a class="underline" href={`mailto:${SITE_CONFIG.contacts.school.email}`}>{SITE_CONFIG.contacts.school.email}</a></li>
                <li>PU College: <a class="underline" href={`mailto:${SITE_CONFIG.contacts.puc.email}`}>{SITE_CONFIG.contacts.puc.email}</a></li>
                <li>Trust (80G/CSR): <a class="underline" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a></li>
              </ul>
            </div>
            <div>
              <h2 class="font-bold text-white mb-2">Links</h2>
              <ul class="space-y-1">
                <li><a class="underline" href={`/${lang}/about`}>{t(lang, 'nav.about')}</a></li>
                <li><a class="underline" href={`/${lang}/campus-life`}>{t(lang, 'nav.campus_life')}</a></li>
                <li><a class="underline" href={`/${lang}/downloads`}>{t(lang, 'nav.downloads')}</a></li>
                <li><a class="underline" href={`/${lang}/search`}>{t(lang, 'nav.search')}</a></li>
                <li><a class="underline" href={`/${lang}/privacy`}>{t(lang, 'footer.privacy')}</a></li>
                <li><a class="underline" href={`/${lang}/accessibility`}>{t(lang, 'footer.accessibility')}</a></li>
                <li><a class="underline" href={`/${lang}/contact?topic=photo-removal`}>{t(lang, 'footer.photo_removal')}</a></li>
              </ul>
            </div>
          </div>
        </footer>

        {cleanPath === '/' ? (
          <script nonce={nonce}>
            {raw(`(function(){var h=location.hash;if(h&&h.startsWith('#/')){var m={'#/puc':'/en/wings/puc','#/navachetana':'/en/wings/navachetana','#/admissions':'/en/admissions','#/donate':'/en/donate','#/events':'/en/events','#/about':'/en/about','#/contact':'/en/contact'};var t=m[h.toLowerCase()];if(t)location.replace(t);}})();`)}
          </script>
        ) : null}
        <div id="jnanamitra-root" />
        <script src="/assets/js/jnanamitra.js" defer />
      </body>
    </html>
  );
};
