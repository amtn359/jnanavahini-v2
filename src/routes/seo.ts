import { Hono } from 'hono';
import type { Env } from '../env';

export const seoRoutes = new Hono<{ Bindings: Env }>();

const V1_REDIRECTS: Record<string, string> = {
  '/puc': '/en/wings/puc',
  '/navachetana': '/en/wings/navachetana',
  '/admissions': '/en/admissions',
  '/donate': '/en/donate',
  '/events': '/en/events',
  '/about': '/en/about',
  '/contact': '/en/contact',
  // Canonical wing slug redirects (hyphenated -> canonical D1/sitemap slugs)
  '/en/wings/shishu-mandira': '/en/wings/shishu',
  '/kn/wings/shishu-mandira': '/kn/wings/shishu',
  '/en/wings/high-school': '/en/wings/highschool',
  '/kn/wings/high-school': '/kn/wings/highschool',
};

for (const [legacyPath, targetPath] of Object.entries(V1_REDIRECTS)) {
  seoRoutes.get(legacyPath, (c) => c.redirect(targetPath, 301));
}

seoRoutes.get('/robots.txt', (c) => {
  if (c.env?.ENVIRONMENT === 'staging') {
    return c.text('User-agent: *\nDisallow: /\n');
  }
  const siteUrl = c.env?.SITE_URL || 'https://jnanavahinikoppa.in';
  return c.text(`User-agent: *
Allow: /
Disallow: /admin/
Sitemap: ${siteUrl}/sitemap.xml
`);
});

const STATIC_PATHS = [
  '/',
  '/about',
  '/wings',
  '/wings/shishu',
  '/wings/primary',
  '/wings/highschool',
  '/wings/puc',
  '/wings/navachetana',
  '/admissions',
  '/campus-life',
  '/notices',
  '/events',
  '/results',
  '/faculty',
  '/alumni',
  '/donate',
  '/downloads',
  '/contact',
  '/search',
  '/privacy',
  '/accessibility',
];

seoRoutes.get('/sitemap.xml', (c) => {
  const siteUrl = c.env?.SITE_URL || 'https://jnanavahinikoppa.in';
  const urls: string[] = [];
  for (const p of STATIC_PATHS) {
    const suffix = p === '/' ? '/' : p;
    for (const lang of ['en', 'kn']) {
      urls.push(
        `<url><loc>${siteUrl}/${lang}${suffix}</loc><xhtml:link rel="alternate" hreflang="en" href="${siteUrl}/en${suffix}"/><xhtml:link rel="alternate" hreflang="kn" href="${siteUrl}/kn${suffix}"/></url>`,
      );
    }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>`;
  return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
});

seoRoutes.get('/feed.xml', (c) => {
  const siteUrl = c.env?.SITE_URL || 'https://jnanavahinikoppa.in';
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Jnanavahini Koppa Notices</title><link>${siteUrl}/en/notices</link><description>Official notices and circulars from Jnanavahini Institutions, Koppa</description></channel></rss>`;
  return c.body(rss, 200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
});
