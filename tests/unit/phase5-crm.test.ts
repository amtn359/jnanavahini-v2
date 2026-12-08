import { describe, expect, it } from 'vitest';
import { app } from '../../src/index';
import { buildCsv, generateRefCode, toSafeCsvCell } from '../../src/lib/crm';

const mockDevEnv = {
  ENVIRONMENT: 'staging',
  SITE_URL: 'https://staging.jnanavahinikoppa.in',
  TURNSTILE_SECRET: '1x0000000000000000000000000000000AA',
} as never;

const mockProdTurnstileEnv = {
  ENVIRONMENT: 'production',
  SITE_URL: 'https://jnanavahinikoppa.in',
  TURNSTILE_SECRET: 'real-secret-requires-valid-token',
} as never;

describe('Phase 5: Admissions Funnel, Alumni CRM & Turnstile', () => {
  it('rejects submissions without a valid Turnstile token in production', async () => {
    const fd = new URLSearchParams({
      lang: 'en',
      student_name: 'Aarav',
      parent_name: 'Suresh',
      phone: '9876543210',
      wing_slug: 'puc',
      village: 'Koppa',
      bus_needed: 'Yes',
      hostel_needed: 'No',
      guardian_consent: '1',
    });
    const res = await app.request(
      'https://jnanavahinikoppa.in/api/forms/admissions',
      { method: 'POST', body: fd, headers: { Origin: 'https://jnanavahinikoppa.in' } },
      mockProdTurnstileEnv,
    );
    expect(res.status).toBe(400);
  });

  it('accepts no-JS admission enquiry POST with rural fields and returns Ref Code + WhatsApp CTA', async () => {
    const fd = new URLSearchParams({
      lang: 'kn',
      student_name: 'Rakshith',
      parent_name: 'Mahesh',
      phone: '9876543210',
      wing_slug: 'puc',
      village: 'Hariharapura',
      bus_needed: 'Yes',
      hostel_needed: 'Yes',
      guardian_consent: '1',
    });
    const res = await app.request(
      'https://staging.jnanavahinikoppa.in/api/forms/admissions',
      { method: 'POST', body: fd, headers: { Origin: 'https://staging.jnanavahinikoppa.in' } },
      mockDevEnv,
    );
    expect(res.status).toBe(201);
    const html = await res.text();
    expect(html).toContain('JNV-');
    expect(html).toContain('https://wa.me/918762564754');
  });

  it('accepts 10-field Alumni registration POST cleanly', async () => {
    const fd = new URLSearchParams({
      lang: 'en',
      full_name: 'Kavya Rao',
      father_name: 'Narayana Rao',
      batch_year: '2016',
      wing_studied: 'puc',
      education: 'MBBS',
      occupation: 'Doctor',
      organization: 'District Hospital',
      city: 'Shivamogga',
      phone: '9988776655',
      email: 'kavya@example.com',
      whatsapp_opt_in: '1',
      privacy_consent: '1',
    });
    const res = await app.request(
      'https://staging.jnanavahinikoppa.in/api/forms/alumni',
      { method: 'POST', body: fd, headers: { Origin: 'https://staging.jnanavahinikoppa.in' } },
      mockDevEnv,
    );
    expect(res.status).toBe(201);
    expect(await res.text()).toContain('Kavya Rao');
  });

  it('generates JNV ref codes and neutralizes CSV formula injection', () => {
    expect(generateRefCode(2026)).toMatch(/^JNV-2026-\d{6}$/);
    expect(toSafeCsvCell('=CMD()')).toBe('"\'=CMD()"');
    const csv = buildCsv(['Name', 'Notes'], [['Asha', '=SUM(A1:A2)']]);
    expect(csv).toContain('"\'=SUM(A1:A2)"');
  });
});
