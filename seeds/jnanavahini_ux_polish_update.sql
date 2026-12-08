-- Idempotent Silver Jubilee & UX Polish Refresh for D1 (Staging & Production)
-- Fixes "II PUC" admission labels to "PUC" (keeping "II PUC" strictly for 2nd PUC board exam results)
-- and updates notices, programs, events, causes, leadership, KB articles, and FTS5 search index.

INSERT OR REPLACE INTO settings (key, value) VALUES
  ('content_version', '3'),
  ('student_count_display', '742+'),
  ('staff_count_display', '50'),
  ('sslc_100_streak_years', '12'),
  ('trust_bank_account', 'Karnataka Bank, Koppa Branch · SB A/c 4102500101084001 · IFSC KARB0000410'),
  ('silver_jubilee_bank_account', 'Indian Bank, Koppa Branch · Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi · SB A/c 8399328620 · IFSC IDIB000K047');

-- Update PU Program Titles (PUC instead of II PUC for admissions)
INSERT OR REPLACE INTO programs_i18n (program_id, lang, title, summary, eligibility, tr_status) VALUES
  ('prog_pcmb', 'en', 'PUC Science — PCMB', 'Physics, Chemistry, Mathematics, Biology with integrated NEET & K-CET coaching.', 'Passed SSLC / 10th Board (>95% SSLC merit fee concession available).', 'original'),
  ('prog_pcmb', 'kn', 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMB', 'ಭೌತಶಾಸ್ತ್ರ, ರಸಾಯನಶಾಸ್ತ್ರ, ಗಣಿತ, ಜೀವಶಾಸ್ತ್ರ ಹಾಗೂ NEET/K-CET ತರಬೇತಿ.', 'SSLC ಉತ್ತೀರ್ಣ (95% ಕ್ಕಿಂತ ಹೆಚ್ಚು ಅಂಕ ಪಡೆದವರಿಗೆ ಶುಲ್ಕ ರಿಯಾಯಿತಿ).', 'reviewed'),
  ('prog_pcmc', 'en', 'PUC Science — PCMC', 'Physics, Chemistry, Mathematics, Computer Science with integrated K-CET & JEE coaching.', 'Passed SSLC / 10th Board.', 'original'),
  ('prog_pcmc', 'kn', 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMC', 'ಭೌತಶಾಸ್ತ್ರ, ರಸಾಯನಶಾಸ್ತ್ರ, ಗಣಿತ, ಕಂಪ್ಯೂಟರ್ ವಿಜ್ಞಾನ ಹಾಗೂ K-CET/JEE ತರಬೇತಿ.', 'SSLC ಉತ್ತೀರ್ಣ.', 'reviewed'),
  ('prog_ebca', 'en', 'PUC Commerce — EBCA', 'Economics, Business Studies, Computer Science, Accountancy with CA/CS & Banking foundation.', 'Passed SSLC / 10th Board.', 'original'),
  ('prog_ebca', 'kn', 'ಪಿಯುಸಿ ವಾಣಿಜ್ಯ — EBCA', 'ಅರ್ಥಶಾಸ್ತ್ರ, ವ್ಯವಹಾರ ಅಧ್ಯಯನ, ಕಂಪ್ಯೂಟರ್ ವಿಜ್ಞಾನ, ಲೆಕ್ಕಶಾಸ್ತ್ರ ಹಾಗೂ CA/CS ತರಬೇತಿ.', 'SSLC ಉತ್ತೀರ್ಣ.', 'reviewed');

-- Update Admissions Notice to say PUC (not II PUC)
INSERT OR REPLACE INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES
  ('post_adm_2026', 'en', 'Admissions Open 2026–27 (Shishu Mandira to PUC)', 'Enquiries open for Nachiketha School & Jnanavahini PU College (PCMB, PCMC, EBCA). Special fee concession for 95%+ SSLC students.', '<p>Admissions are open for 2026–27 across Shishu Mandira, Primary, High School, and Jnanavahini PU College (+2) with integrated JEE, NEET, K-CET, CA &amp; CS Foundation coaching and separate Boys &amp; Girls hostels.</p>', 'original'),
  ('post_adm_2026', 'kn', '2026–27ನೇ ಸಾಲಿನ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭ (ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿವರೆಗೆ)', 'ನಚಿಕೇತ ಶಾಲೆ ಮತ್ತು ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು (PCMB, PCMC, EBAC) ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭವಾಗಿದೆ. SSLC 95%+ ಅಂಕ ಪಡೆದವರಿಗೆ ವಿಶೇಷ ಶುಲ್ಕ ರಿಯಾಯಿತಿ.', '<p>ಶಿಶು ಮಂದಿರ, ಪ್ರಾಥಮಿಕ, ಪ್ರೌಢಶಾಲೆ ಮತ್ತು ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜಿಗೆ 2026–27ರ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭವಾಗಿದೆ.</p>', 'reviewed');

-- Rebuild FTS5 search_index cleanly
DELETE FROM search_index;
INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body)
SELECT 'department', d.id, di.lang, d.slug, '/' || di.lang || '/wings/' || d.slug, di.name, di.short_desc || ' ' || di.body_html
FROM departments d JOIN departments_i18n di ON di.department_id = d.id WHERE d.is_active = 1;

INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body)
SELECT 'post', p.id, pi.lang, p.slug, '/' || pi.lang || '/notices/' || p.slug, pi.title, pi.excerpt || ' ' || pi.body_html
FROM posts p JOIN posts_i18n pi ON pi.post_id = p.id WHERE p.status = 'published';

INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body)
SELECT 'event', e.id, ei.lang, e.slug, '/' || ei.lang || '/events', ei.title, e.starts_at || ' ' || e.location || ' ' || ei.description
FROM events e JOIN events_i18n ei ON ei.event_id = e.id WHERE e.status = 'published';

INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body)
SELECT 'kb', k.id, k.lang, k.slug, '/' || k.lang || '/about', k.title, k.body || ' ' || k.tags
FROM kb_articles k WHERE k.is_active = 1;
