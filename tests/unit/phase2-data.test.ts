import { describe, expect, it } from 'vitest';
import { convertV1Backup, type V1BackupDump } from '../../scripts/migrate-v1';
import { sanitizeFtsQuery, truncateUtf8Bytes } from '../../src/lib/search';

describe('Phase 2: v1 -> v2 migrator & bilingual search helpers', () => {
  it('migrates all 10 v1 tables with 100% parity, preserves legacy_r2_key, and skips sys_* KB rows', () => {
    const sample: V1BackupDump = {
      site_settings: [{ key: 'whatsapp_inquiry_number', value: '918762564754' }],
      wing_academics: [{ slug: 'puc', name_en: 'Jnanavahini PU College', name_kn: 'ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು' }],
      notices: [{ title_en: 'Holiday Notice', title_kn: 'ರಜಾ ಸೂಚನೆ', body_en: 'Closed tomorrow.' }],
      achievements: [{ title_en: '100% SSLC Result', year: '2025-26', wing_slug: 'highschool' }],
      calendar_events: [{ title_en: 'Silver Jubilee', event_date: '2026-12-20T09:30:00+05:30' }],
      faculty: [{ name_en: 'Smt. Asha T.V.', designation_en: 'Headmistress', wing_slug: 'primary' }],
      gallery_items: [
        { r2_key: 'uploads/campus-01.jpg', caption_en: 'Main Campus' },
        { youtube_id: 'dQw4w9WgXcQ', caption_en: 'Annual Day Stream' },
      ],
      admissions: [
        {
          student_name: 'Karthik',
          parent_name: 'Ramesh',
          phone: '9876543210',
          wing: 'puc',
          village: 'Hariharapura',
          bus_needed: 'Yes',
          hostel_needed: 'Yes',
        },
      ],
      alumni: [
        {
          name: 'Ananya',
          father_name: 'Suresh',
          batch: '2018',
          wing_studied: 'puc',
          education: 'BE CS',
          occupation: 'Engineer',
          organization: 'Tech Co',
          city: 'Bengaluru',
          phone: '9988776655',
          email: 'ananya@example.com',
          whatsapp_opt_in: 1,
        },
      ],
      ai_knowledge: [
        { id: 'kb_hostel', title: 'PU Hostels', content: 'Separate hostels for boys and girls.' },
        { id: 'sys_auto_1', title: 'Auto Row', content: 'Should be skipped.' },
      ],
    };

    const res = convertV1Backup(sample);
    expect(res.counts).toEqual({
      settings: 1,
      departments: 1,
      notices: 1,
      achievements: 1,
      events: 1,
      people: 1,
      media: 2,
      leads: 1,
      alumni: 1,
      kbArticles: 1,
    });
    expect(res.sql).toContain('uploads/campus-01.jpg');
    expect(res.sql).toContain('Hariharapura');
    expect(res.sql).toContain('alumni_records');
    expect(res.sql).not.toContain('contribution');
    expect(res.sql).not.toContain('mentorship');
    expect(res.sql).not.toContain('sys_auto_1');
  });

  it('sanitizes FTS5 queries and caps Kannada LIKE patterns under D1 50-byte limit', () => {
    expect(sanitizeFtsQuery('PCMB "hostel" *')).toBe('"PCMB"* "hostel"*');
    const longKn = 'ಜ್ಞಾನವಾಹಿನೀ ಪದವಿಪೂರ್ವ ಕಾಲೇಜು ಕೊಪ್ಪ ಪ್ರವೇಶಾತಿ';
    const truncated = truncateUtf8Bytes(longKn, 46);
    expect(new TextEncoder().encode(truncated).byteLength).toBeLessThanOrEqual(46);
  });
});
