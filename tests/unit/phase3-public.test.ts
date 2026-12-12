import { describe, expect, it } from 'vitest';
import { app } from '../../src/index';

const mockEnv = { ENVIRONMENT: 'staging', SITE_URL: 'https://staging.jnanavahinikoppa.in' } as never;

describe('Phase 3: SSR Bilingual Public Site, SEO & v1 301 Redirects', () => {
  it('redirects all 7 legacy v1 short URLs with 301', async () => {
    const cases: Array<[string, string]> = [
      ['/puc', '/en/wings/puc'],
      ['/navachetana', '/en/wings/navachetana'],
      ['/admissions', '/en/admissions'],
      ['/donate', '/en/donate'],
      ['/events', '/en/events'],
      ['/about', '/en/about'],
      ['/contact', '/en/contact'],
    ];
    for (const [from, to] of cases) {
      const res = await app.request(from, {}, mockEnv);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe(to);
    }
  });

  it('renders SSR English and Kannada homepages with hreflang, JSON-LD, and zero inline onclick', async () => {
    const enRes = await app.request('/en/', {}, mockEnv);
    expect(enRes.status).toBe(200);
    const enHtml = await enRes.text();
    expect(enHtml).toContain('<html lang="en">');
    expect(enHtml).toContain('hreflang="kn"');
    expect(enHtml).toContain('EducationalOrganization');
    expect(enHtml).not.toContain('onclick=');

    const knRes = await app.request('/kn/', {}, mockEnv);
    expect(knRes.status).toBe(200);
    const knHtml = await knRes.text();
    expect(knHtml).toContain('<html lang="kn">');
    expect(knHtml).toContain('ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ');
  });

  it('renders admissions rural fields + WhatsApp CTA and 10-field alumni form without Contribution/Mentorship', async () => {
    const admHtml = await (await app.request('/en/admissions', {}, mockEnv)).text();
    expect(admHtml).toContain('name="village"');
    expect(admHtml).not.toContain('name="bus_needed"');
    expect(admHtml).toContain('name="hostel_needed"');
    expect(admHtml).toContain('https://wa.me/918762564754');

    const alumniHtml = await (await app.request('/en/alumni', {}, mockEnv)).text();
    expect(alumniHtml).toContain('name="father_name"');
    expect(alumniHtml).toContain('name="batch_year"');
    expect(alumniHtml).toContain('name="wing_studied"');
    expect(alumniHtml).toContain('name="whatsapp_opt_in"');
    expect(alumniHtml.toLowerCase()).not.toContain('mentorship');
    expect(alumniHtml.toLowerCase()).not.toContain('contribution');
  });

  it('serves robots.txt, sitemap.xml, feed.xml, and calendar.ics', async () => {
    expect((await app.request('/robots.txt', {}, mockEnv)).status).toBe(200);
    const sm = await (await app.request('/sitemap.xml', {}, mockEnv)).text();
    expect(sm).toContain('/en/wings/puc');
    expect(sm).toContain('/kn/wings/navachetana');
    expect((await app.request('/feed.xml', {}, mockEnv)).status).toBe(200);
    const ics = await (await app.request('/en/calendar.ics', {}, mockEnv)).text();
    expect(ics).toContain('BEGIN:VCALENDAR');
  });
});
