-- Dev/Staging Seed Data for Jnanavahini Koppa Platform v2

INSERT OR REPLACE INTO settings (key, value) VALUES
  ('content_version', '1'),
  ('school_email', 'jnanavahinihighschool@gmail.com'),
  ('puc_email', 'jnanavahinipu@gmail.com'),
  ('trust_email', 'sevavahinitrust@gmail.com'),
  ('whatsapp_inquiry_number', '918762564754'),
  ('school_phone', '+91 8265 221234'),
  ('puc_contacts_json', '[{"name":"Pradeep K R","phone":"8762564754"},{"name":"Swathi S","phone":"9481425791"},{"name":"Manasa A","phone":"9611045212"}]'),
  ('sslc_100_streak_years', '12'),
  ('simple_workflow', 'true'),
  ('trust_80g_note', 'Donations to Seva Vahini Trust (R.) are eligible for 80G & 12A tax exemption and CSR partnership.');

-- 5 Campus Wings
INSERT OR REPLACE INTO departments (id, slug, sort_order, contact_scope) VALUES
  ('dept_shishu', 'shishu', 1, 'school'),
  ('dept_primary', 'primary', 2, 'school'),
  ('dept_highschool', 'highschool', 3, 'school'),
  ('dept_puc', 'puc', 4, 'puc'),
  ('dept_navachetana', 'navachetana', 5, 'trust');

INSERT OR REPLACE INTO departments_i18n (department_id, lang, name, short_desc, body_html, tr_status) VALUES
  ('dept_shishu', 'en', 'Shishu Mandira (Pre-Primary)', 'LKG (Aruna) & UKG (Udaya) with Panchamukhi activity-based learning and Sharada Prasada mid-day meals.', '<p>Joyful early childhood education guided by Vidya Bharati Panchamukhi Shikshana, with 1st Language Kannada, 2nd English, 3rd Sanskrit, Spoken Hindi, and free Sharada Prasada mid-day meals.</p>', 'original'),
  ('dept_shishu', 'kn', 'ಶಿಶು ಮಂದಿರ (ಪೂರ್ವ ಪ್ರಾಥಮಿಕ)', 'ಎಲ್‌ಕೆಜಿ (ಅರುಣ) ಮತ್ತು ಯುಕೆಜಿ (ಉದಯ) — ಪಂಚಮುಖಿ ಚಟುವಟಿಕೆ ಆಧಾರಿತ ಶಿಕ್ಷಣ ಮತ್ತು ಶಾರದಾ ಪ್ರಸಾದ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ.', '<p>ವಿದ್ಯಾಭಾರತಿ ಪಂಚಮುಖಿ ಶಿಕ್ಷಣದ ಮಾರ್ಗದರ್ಶನದಲ್ಲಿ ಆಟಪಾಠಗಳೊಂದಿಗೆ ಮೌಲ್ಯಾಧಾರಿತ ಪೂರ್ವ ಪ್ರಾಥಮಿಕ ಶಿಕ್ಷಣ ಮತ್ತು ಶಾರದಾ ಪ್ರಸಾದ ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ.</p>', 'reviewed'),

  ('dept_primary', 'en', 'Primary School (Grades 1–7)', 'Karnataka State Syllabus (English Medium) with upgraded library, yoga, computers, and free mid-day meals.', '<p>Led by Headmistress Smt. Asha T.V., Nachiketha Primary School combines strong academics with yoga, library reading, computer literacy, and holistic value education.</p>', 'original'),
  ('dept_primary', 'kn', 'ಪ್ರಾಥಮಿಕ ಶಾಲೆ (1 ರಿಂದ 7ನೇ ತರಗತಿ)', 'ಕರ್ನಾಟಕ ರಾಜ್ಯ ಪಠ್ಯಕ್ರಮ (ಆಂಗ್ಲ ಮಾಧ್ಯಮ), ಗ್ರಂಥಾಲಯ, ಯೋಗ, ಕಂಪ್ಯೂಟರ್ ಮತ್ತು ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ.', '<p>ಮುಖ್ಯೋಪಾಧ್ಯಾಯಿನಿ ಶ್ರೀಮತಿ ಆಶಾ ಟಿ.ವಿ. ಅವರ ನೇತೃತ್ವದಲ್ಲಿ ಗುಣಮಟ್ಟದ ಶಿಕ್ಷಣ, ಯೋಗ, ಗ್ರಂಥಾಲಯ ಮತ್ತು ಮೌಲ್ಯಾಧಾರಿತ ಬೆಳವಣಿಗೆ.</p>', 'reviewed'),

  ('dept_highschool', 'en', 'High School (Grades 8–10 / SSLC)', '12 consecutive years of 100% SSLC pass rate with dedicated science/math labs and Olympiad mentoring.', '<p>Focused SSLC preparation backed by 12 consecutive years of 100% results, well-equipped labs, NTSE/Olympiad coaching, sports, and school band set.</p>', 'original'),
  ('dept_highschool', 'kn', 'ಪ್ರೌಢಶಾಲೆ (8 ರಿಂದ 10ನೇ ತರಗತಿ / SSLC)', 'ಸತತ 12 ವರ್ಷಗಳ 100% SSLC ಫಲಿತಾಂಶ, ವಿಜ್ಞಾನ ಮತ್ತು ಗಣಿತ ಪ್ರಯೋಗಾಲಯಗಳು ಹಾಗೂ ಒಲಿಂಪಿಯಾಡ್ ಮಾರ್ಗದರ್ಶನ.', '<p>ಸತತ 12 ವರ್ಷಗಳ 100% SSLC ಫಲಿತಾಂಶದ ಹೆಮ್ಮೆಯೊಂದಿಗೆ ಸುಸಜ್ಜಿತ ಪ್ರಯೋಗಾಲಯಗಳು, ಕ್ರೀಡೆ ಮತ್ತು ಸ್ಪರ್ಧಾತ್ಮಕ ಪರೀಕ್ಷೆಗಳ ತರಬೇತಿ.</p>', 'reviewed'),

  ('dept_puc', 'en', 'Jnanavahini PU College (+2)', 'Science (PCMB, PCMC) & Commerce (EBCA) with Day-1 KCET/NEET/JEE/CA coaching, >95% SSLC merit concession, and separate hostels.', '<p>Offers PCMB, PCMC, and EBCA combinations with English (mandatory) plus Kannada or Sanskrit, Day-1 KCET/NEET/JEE/CA/CS/Banking coaching, >95% SSLC merit fee concession, and separate Boys & Girls Hostels.</p>', 'original'),
  ('dept_puc', 'kn', 'ಜ್ಞಾನವಾಹಿನೀ ಪದವಿಪೂರ್ವ ಕಾಲೇಜು (+2)', 'ವಿಜ್ಞಾನ (PCMB, PCMC) ಮತ್ತು ವಾಣಿಜ್ಯ (EBCA), KCET/NEET/JEE/CA ತರಬೇತಿ, 95%+ SSLC ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಮತ್ತು ಪ್ರತ್ಯೇಕ ಹಾಸ್ಟೆಲ್ ಸೌಲಭ್ಯ.', '<p>PCMB, PCMC ಮತ್ತು EBCA ವಿಭಾಗಗಳು, ಕನ್ನಡ/ಸಂಸ್ಕೃತ ಭಾಷಾ ಆಯ್ಕೆ, ಮೊದಲ ದಿನದಿಂದಲೇ KCET/NEET/JEE/CA ತರಬೇತಿ ಹಾಗೂ ಪ್ರತ್ಯೇಕ ಬಾಲಕ-ಬಾಲಕಿಯರ ವಸತಿ ನಿಲಯಗಳು.</p>', 'reviewed'),

  ('dept_navachetana', 'en', 'Navachetana Special Education Centre', '100% Free Seva offering IEP, Speech Therapy, Physiotherapy, Occupational Guidance, and Parent Counseling.', '<p>Supported by Seva Vahini Trust (80G), Navachetana provides completely free individualized education, speech therapy, physiotherapy, and parent counseling for children with special needs.</p>', 'original'),
  ('dept_navachetana', 'kn', 'ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರ', '100% ಉಚಿತ ಸೇವೆ — ವಿಶೇಷ ಮಕ್ಕಳಿಗೆ IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಪೋಷಕರ ಮಾರ್ಗದರ್ಶನ.', '<p>ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (80G) ಆಶ್ರಯದಲ್ಲಿ ವಿಶೇಷ ಅಗತ್ಯವಿರುವ ಮಕ್ಕಳಿಗೆ ಸಂಪೂರ್ಣ ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ, ಸ್ಪೀಚ್ ಥೆರಪಿ ಮತ್ತು ಫಿಸಿಯೋಥೆರಪಿ ಸೇವೆ.</p>', 'reviewed');

-- PU Combinations & Key Programs
INSERT OR REPLACE INTO programs (id, department_id, slug, code, sort_order) VALUES
  ('prog_pcmb', 'dept_puc', 'puc-pcmb', 'PCMB', 1),
  ('prog_pcmc', 'dept_puc', 'puc-pcmc', 'PCMC', 2),
  ('prog_ebca', 'dept_puc', 'puc-ebca', 'EBCA', 3),
  ('prog_navachetana', 'dept_navachetana', 'navachetana-therapy', 'SEVA', 4);

INSERT OR REPLACE INTO programs_i18n (program_id, lang, title, summary, eligibility, tr_status) VALUES
  ('prog_pcmb', 'en', 'II PUC Science — PCMB', 'Physics, Chemistry, Mathematics, Biology with integrated NEET & KCET coaching.', 'Passed SSLC / 10th Board (>95% SSLC merit fee concession available).', 'original'),
  ('prog_pcmb', 'kn', 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMB', 'ಭೌತಶಾಸ್ತ್ರ, ರಸಾಯನಶಾಸ್ತ್ರ, ಗಣಿತ, ಜೀವಶಾಸ್ತ್ರ ಹಾಗೂ NEET/KCET ತರಬೇತಿ.', 'SSLC ಉತ್ತೀರ್ಣ (95% ಕ್ಕಿಂತ ಹೆಚ್ಚು ಅಂಕ ಪಡೆದವರಿಗೆ ಶುಲ್ಕ ರಿಯಾಯಿತಿ).', 'reviewed'),
  ('prog_pcmc', 'en', 'II PUC Science — PCMC', 'Physics, Chemistry, Mathematics, Computer Science with integrated KCET & JEE coaching.', 'Passed SSLC / 10th Board.', 'original'),
  ('prog_pcmc', 'kn', 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ — PCMC', 'ಭೌತಶಾಸ್ತ್ರ, ರಸಾಯನಶಾಸ್ತ್ರ, ಗಣಿತ, ಕಂಪ್ಯೂಟರ್ ವಿಜ್ಞಾನ ಹಾಗೂ KCET/JEE ತರಬೇತಿ.', 'SSLC ಉತ್ತೀರ್ಣ.', 'reviewed'),
  ('prog_ebca', 'en', 'II PUC Commerce — EBCA', 'Economics, Business Studies, Computer Science, Accountancy with CA/CS & Banking foundation.', 'Passed SSLC / 10th Board.', 'original'),
  ('prog_ebca', 'kn', 'ಪಿಯುಸಿ ವಾಣಿಜ್ಯ — EBCA', 'ಅರ್ಥಶಾಸ್ತ್ರ, ವ್ಯವಹಾರ ಅಧ್ಯಯನ, ಕಂಪ್ಯೂಟರ್ ವಿಜ್ಞಾನ, ಲೆಕ್ಕಶಾಸ್ತ್ರ ಹಾಗೂ CA/CS ತರಬೇತಿ.', 'SSLC ಉತ್ತೀರ್ಣ.', 'reviewed'),
  ('prog_navachetana', 'en', 'Free Special Education & Therapy', '100% Free IEP, Speech Therapy, Physiotherapy, Occupational Guidance, and Parent Counseling.', 'Open to children with special needs across Koppa & Malnad region (100% Free).', 'original'),
  ('prog_navachetana', 'kn', 'ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ ಮತ್ತು ಥೆರಪಿ', 'ಸಂಪೂರ್ಣ ಉಚಿತ IEP, ಸ್ಪೀಚ್ ಥೆರಪಿ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಪೋಷಕರ ಸಮಾಲೋಚನೆ.', 'ಕೊಪ್ಪ ಮತ್ತು ಮಲೆನಾಡು ಭಾಗದ ವಿಶೇಷ ಮಕ್ಕಳಿಗೆ ಸಂಪೂರ್ಣ ಉಚಿತ.', 'reviewed');

-- Seva Nidhi Causes
INSERT OR REPLACE INTO donation_causes (id, slug, tax_benefit, sort_order) VALUES
  ('cause_navachetana', 'navachetana-seva', '80G / 12A / CSR', 1),
  ('cause_sharada', 'sharada-prasada-meals', '80G / 12A / CSR', 2),
  ('cause_rajatha', 'rajatha-nidhi', '80G / 12A / CSR', 3);

INSERT OR REPLACE INTO donation_causes_i18n (cause_id, lang, title, summary, impact_note) VALUES
  ('cause_navachetana', 'en', 'Navachetana Free Special Education', 'Sponsor free speech therapy, physiotherapy, and individualized education for special-needs children.', '100% free seva supported by Seva Vahini Trust (R.).'),
  ('cause_navachetana', 'kn', 'ನವಚೇತನ ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ', 'ವಿಶೇಷ ಮಕ್ಕಳ ಉಚಿತ ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಶಿಕ್ಷಣಕ್ಕೆ ನೆರವಾಗಿ.', 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಮೂಲಕ 100% ಉಚಿತ ಸೇವೆ.'),
  ('cause_sharada', 'en', 'Sharada Prasada Free Mid-Day Meals', 'Support nutritious daily hot mid-day meals served free to rural students for 20+ years.', 'Nourishing rural Malnad students every school day.'),
  ('cause_sharada', 'kn', 'ಶಾರದಾ ಪ್ರಸಾದ ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ', '20+ ವರ್ಷಗಳಿಂದ ಗ್ರಾಮೀಣ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ನೀಡುತ್ತಿರುವ ಪೌಷ್ಟಿಕ ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನಕ್ಕೆ ಕೈಜೋಡಿಸಿ.', 'ಪ್ರತಿದಿನ ಗ್ರಾಮೀಣ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪೌಷ್ಟಿಕ ಆಹಾರ.'),
  ('cause_rajatha', 'en', 'Rajatha Nidhi (Silver Jubilee Fund)', 'Contribute to Silver Jubilee (2002–2026) classrooms, labs, and rural hostel infrastructure.', 'Building the next 25 years of value-based education in Koppa.'),
  ('cause_rajatha', 'kn', 'ರಜತ ನಿಧಿ (ರಜತ ಮಹೋತ್ಸವ ನಿಧಿ)', 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ (2002–2026) ತರಗತಿ ಕೊಠಡಿಗಳು, ಪ್ರಯೋಗಾಲಯ ಮತ್ತು ವಸತಿ ನಿಲಯ ಅಭಿವೃದ್ಧಿಗೆ ದೇಣಿಗೆ ನೀಡಿ.', 'ಕೊಪ್ಪದಲ್ಲಿ ಮುಂದಿನ 25 ವರ್ಷಗಳ ಮೌಲ್ಯಾಧಾರಿತ ಶಿಕ್ಷಣಕ್ಕಾಗಿ.');

-- Sample Notice, Event & Result
INSERT OR REPLACE INTO posts (id, type, slug, department_id, status, is_pinned, publish_at) VALUES
  ('post_adm_2026', 'notice', 'admissions-open-2026-27', 'dept_puc', 'published', 1, '2026-12-01T00:00:00Z');

INSERT OR REPLACE INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES
  ('post_adm_2026', 'en', 'Admissions Open 2026–27 (Shishu Mandira to II PUC)', 'Enquiries open for Nachiketha School and Jnanavahini PU College (PCMB, PCMC, EBCA).', '<p>Admissions are open for Shishu Mandira, Primary, High School, and Jnanavahini PU College (+2). Students scoring above 95% in SSLC are eligible for PU merit fee concession.</p>', 'original'),
  ('post_adm_2026', 'kn', '2026–27ನೇ ಸಾಲಿನ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭ (ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿವರೆಗೆ)', 'ನಚಿಕೇತ ಶಾಲೆ ಮತ್ತು ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು (PCMB, PCMC, EBCA) ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭವಾಗಿದೆ.', '<p>ಶಿಶು ಮಂದಿರ, ಪ್ರಾಥಮಿಕ, ಪ್ರೌಢಶಾಲೆ ಮತ್ತು ಪಿಯು ಕಾಲೇಜಿಗೆ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭವಾಗಿದೆ. SSLC ಯಲ್ಲಿ 95% ಕ್ಕಿಂತ ಹೆಚ್ಚು ಅಂಕ ಪಡೆದ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪಿಯುಸಿ ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಲಭ್ಯವಿದೆ.</p>', 'reviewed');

INSERT OR REPLACE INTO events (id, slug, department_id, starts_at, all_day, location, status, is_silver_jubilee) VALUES
  ('evt_silver_jubilee', 'rajatha-jnana-sambhrama-2026', NULL, '2026-12-20T09:30:00+05:30', 0, 'Jnanavahini Campus, Kalidasa Road, Koppa', 'published', 1);

INSERT OR REPLACE INTO events_i18n (event_id, lang, title, description, tr_status) VALUES
  ('evt_silver_jubilee', 'en', 'Rajatha Jnana Sambhrama — Silver Jubilee Celebrations', 'Celebrating 25 years of Jnanavahini Institutions (2002–2026) with alumni, parents, and well-wishers.', 'original'),
  ('evt_silver_jubilee', 'kn', 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ — ರಜತ ಮಹೋತ್ಸವ ಸಮಾರಂಭ', 'ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆಯ 25 ವರ್ಷಗಳ (2002–2026) ಸಾರ್ಥಕ ಪಯಣದ ಸಂಭ್ರಮಾಚರಣೆ.', 'reviewed');

INSERT OR REPLACE INTO results (id, academic_year, wing_slug, exam_name, pass_percentage, highlight_en, highlight_kn, sort_order) VALUES
  ('res_sslc_12yr', '2025-26', 'highschool', 'Karnataka SSLC Board', 100.0, '12 consecutive years of 100% SSLC pass rate.', 'ಸತತ 12 ವರ್ಷಗಳ 100% SSLC ಫಲಿತಾಂಶ.', 1);

-- Seed FTS5 search_index
DELETE FROM search_index;
INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body) VALUES
  ('department', 'dept_puc', 'en', 'puc', '/en/wings/puc', 'Jnanavahini PU College (+2)', 'PCMB PCMC EBCA Science Commerce KCET NEET JEE CA Banking >95% SSLC merit concession separate Boys Girls Hostels'),
  ('department', 'dept_puc', 'kn', 'puc', '/kn/wings/puc', 'ಜ್ಞಾನವಾಹಿನೀ ಪದವಿಪೂರ್ವ ಕಾಲೇಜು (+2)', 'ವಿಜ್ಞಾನ ವಾಣಿಜ್ಯ PCMB PCMC EBCA KCET NEET JEE ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಹಾಸ್ಟೆಲ್ ವಸತಿ ನಿಲಯ'),
  ('department', 'dept_navachetana', 'en', 'navachetana', '/en/wings/navachetana', 'Navachetana Special Education Centre', '100% Free Seva IEP Speech Therapy Physiotherapy Occupational Guidance Parent Counseling Seva Vahini Trust 80G'),
  ('department', 'dept_navachetana', 'kn', 'navachetana', '/kn/wings/navachetana', 'ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರ', 'ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ ವಾಕ್ ಚಿಕಿತ್ಸೆ ಫಿಸಿಯೋಥೆರಪಿ ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್'),
  ('post', 'post_adm_2026', 'en', 'admissions-open-2026-27', '/en/notices/admissions-open-2026-27', 'Admissions Open 2026–27 (Shishu Mandira to II PUC)', 'Nachiketha School Jnanavahini PU College PCMB PCMC EBCA >95% SSLC merit fee concession'),
  ('post', 'post_adm_2026', 'kn', 'admissions-open-2026-27', '/kn/notices/admissions-open-2026-27', '2026–27ನೇ ಸಾಲಿನ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭ', 'ನಚಿಕೇತ ಶಾಲೆ ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಪ್ರವೇಶಾತಿ ಶುಲ್ಕ ರಿಯಾಯಿತಿ');
