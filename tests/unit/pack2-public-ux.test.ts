import { describe, expect, it } from 'vitest';
import { app } from '../../src/index';

const mockEnv = { ENVIRONMENT: 'staging', SITE_URL: 'https://staging.jnanavahinikoppa.in' } as never;

describe('Pack 2: Captivating Public Site, Slideshow, Ctrl+K Modal, Timeline & Stream Finder', () => {
  it('renders Home with interactive slideshow, Ctrl+K modal, Video Lightbox, and zero onclick', async () => {
    const res = await app.request('/en/', {}, mockEnv);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('data-slideshow="home"');
    expect(html).toContain('id="quick-search-modal"');
    expect(html).toContain('id="video-lightbox-modal"');
    expect(html).toContain('/assets/js/public-ui.js');
    expect(html).not.toContain('onclick=');
  });

  it('renders Admissions with Smart PU Stream & Concession Finder and all rural fields', async () => {
    const res = await app.request('/en/admissions', {}, mockEnv);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('id="stream-finder"');
    expect(html).toContain('name="village"');
    expect(html).not.toContain('name="bus_needed"');
    expect(html).toContain('name="hostel_needed"');
    expect(html).toContain('https://wa.me/918762564754');
    expect(html).not.toContain('onclick=');
  });

  it('renders /wings with interactive explorer & Faculty directory and serves /api/search JSON', async () => {
    const wingsRes = await app.request('/en/wings', {}, mockEnv);
    expect(wingsRes.status).toBe(200);
    const wingsHtml = await wingsRes.text();
    expect(wingsHtml).toContain('Faculty &amp; Staff Directory');
    expect(wingsHtml).not.toContain('onclick=');

    const searchRes = await app.request('/api/search?lang=en&q=puc', {}, mockEnv);
    expect(searchRes.status).toBe(200);
    const data = (await searchRes.json()) as { results: unknown[] };
    expect(Array.isArray(data.results)).toBe(true);
  });
});
