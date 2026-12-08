import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from '../../src/lib/sanitize';
import { isPubliclyDisplayable } from '../../src/lib/media-consent';
import { app } from '../../src/index';

const mockEnv = { ENVIRONMENT: 'staging', SITE_URL: 'https://staging.jnanavahinikoppa.in' } as never;

describe('Phase 4: Admin CMS v2, Sanitizer & Photo Consent Gate', () => {
  it('strips <script>, event handlers (onerror=/onclick=), and javascript: links', () => {
    const dirty =
      '<p>Hello <strong>Koppa</strong></p><script>alert(1)</script><img src="x" onerror="evil()" /><a href="javascript:alert(2)">bad</a>';
    const clean = sanitizeHtml(dirty);
    expect(clean).toContain('<p>Hello <strong>Koppa</strong></p>');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror=');
    expect(clean).not.toContain('javascript:');
  });

  it('blocks pending and withdrawn student photos from public display', () => {
    expect(isPubliclyDisplayable('not_required')).toBe(true);
    expect(isPubliclyDisplayable('obtained')).toBe(true);
    expect(isPubliclyDisplayable('pending')).toBe(false);
    expect(isPubliclyDisplayable('withdrawn')).toBe(false);
  });

  it('redirects unauthenticated /admin/ to /admin/login and renders CSP-clean login HTML', async () => {
    const dash = await app.request('/admin/', {}, mockEnv);
    expect(dash.status).toBe(302);
    expect(dash.headers.get('Location')).toBe('/admin/login');

    const loginRes = await app.request('/admin/login', {}, mockEnv);
    expect(loginRes.status).toBe(200);
    const html = await loginRes.text();
    expect(html).toContain('Jnanavahini Staff Login');
    expect(html).not.toContain('onclick=');
  });
});
