-- Idempotent Silver Jubilee & Souvenir Knowledge-Base / Content Refresh for D1 (Staging & Production)
-- Safe to re-run multiple times (uses INSERT OR REPLACE; never drops tables or user leads/alumni).

INSERT OR REPLACE INTO settings (key, value) VALUES
  ('content_version', '2'),
  ('student_count_display', '742+'),
  ('staff_count_display', '50'),
  ('sslc_100_streak_years', '12'),
  ('trust_bank_account', 'Karnataka Bank, Koppa Branch · SB A/c 4102500101084001 · IFSC KARB0000410'),
  ('silver_jubilee_bank_account', 'Indian Bank, Koppa Branch · Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi · SB A/c 8399328620 · IFSC IDIB000K047');

-- Updated Academic Results (SSLC 12-Year 100% Streak + Maiden 2025-26 II PUC 100% Result)
INSERT OR REPLACE INTO results (id, academic_year, wing_slug, exam_name, pass_percentage, topper_name, topper_score, highlight_en, highlight_kn, sort_order) VALUES
  ('res_puc_2026', '2025-26', 'puc', 'Karnataka II PUC Board (Maiden Batch)', 100.0, 'Bhavesh Patel', '559 / 600 (93.17%)', '100% Pass — Only PU College in Koppa Taluk with 100% result! Total 11 students: 8 Distinctions (Bhavesh Patel 559, Manasa Shetty 558, Bharath R. 548, Dhanush U. 546, Jayaraj H.S. 530, Skandaraja 529, Yashaswini U. 528, Sharath R. 522) and 3 First Class.', 'ಶೇ.100 ಫಲಿತಾಂಶ — ಕೊಪ್ಪ ತಾಲೂಕಿನಲ್ಲಿ ಶೇ.100 ಫಲಿತಾಂಶ ಪಡೆದ ಏಕಮಾತ್ರ ಪಿಯು ಕಾಲೇಜು! ಒಟ್ಟು 11 ವಿದ್ಯಾರ್ಥಿಗಳು: 8 ಅತ್ಯುನ್ನತ ಶ್ರೇಣಿ ಮತ್ತು 3 ಪ್ರಥಮ ಶ್ರೇಣಿ.', 1),
  ('res_sslc_12yr', '2025-26', 'highschool', 'Karnataka SSLC Board', 100.0, NULL, '95% Quality Score', '12 consecutive years of 100% SSLC pass rate since 2013–14 — ranked 1st in Koppa Taluk and 6th in Karnataka State.', '2013–14 ರಿಂದ ಸತತ 12 ವರ್ಷಗಳ 100% SSLC ಫಲಿತಾಂಶ — ಕೊಪ್ಪ ತಾಲೂಕಿಗೆ ಪ್ರಥಮ ಹಾಗೂ ರಾಜ್ಯಕ್ಕೆ 6ನೇ ಸ್ಥಾನ.', 2);

-- Updated Notices & Achievements
INSERT OR REPLACE INTO posts (id, type, slug, department_id, status, is_pinned, publish_at) VALUES
  ('post_adm_2026', 'notice', 'admissions-open-2026-27', 'dept_puc', 'published', 1, '2026-12-01T00:00:00Z'),
  ('post_puc_100_2026', 'achievement', 'maiden-ii-puc-100-percent-result-2025-26', 'dept_puc', 'published', 1, '2026-12-02T00:00:00Z'),
  ('post_belli_bhavana', 'news', 'belli-bhavana-inauguration-silver-jubilee-2026', NULL, 'published', 1, '2026-12-05T04:30:00Z'),
  ('post_sports_2026', 'achievement', 'state-level-sports-champions-2026-27', 'dept_puc', 'published', 0, '2026-12-06T00:00:00Z');

INSERT OR REPLACE INTO posts_i18n (post_id, lang, title, excerpt, body_html, tr_status) VALUES
  ('post_adm_2026', 'en', 'Admissions Open 2026–27 (Shishu Mandira to II PUC)', 'Enquiries open for Nachiketha School & Jnanavahini PU College (PCMB, PCMC, EBCA). Special fee concession for 95%+ SSLC students.', '<p>Admissions are open for 2026–27 across Shishu Mandira, Primary, High School, and Jnanavahini PU College (+2) with integrated JEE, NEET, K-CET, CA &amp; CS Foundation coaching and separate Boys &amp; Girls hostels.</p>', 'original'),
  ('post_adm_2026', 'kn', '2026–27ನೇ ಸಾಲಿನ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭ (ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿವರೆಗೆ)', 'ನಚಿಕೇತ ಶಾಲೆ ಮತ್ತು ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು (PCMB, PCMC, EBAC) ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭವಾಗಿದೆ. SSLC 95%+ ಅಂಕ ಪಡೆದವರಿಗೆ ವಿಶೇಷ ಶುಲ್ಕ ರಿಯಾಯಿತಿ.', '<p>ಶಿಶು ಮಂದಿರ, ಪ್ರಾಥಮಿಕ, ಪ್ರೌಢಶಾಲೆ ಮತ್ತು ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜಿಗೆ 2026–27ರ ಪ್ರವೇಶಾತಿ ಪ್ರಾರಂಭವಾಗಿದೆ.</p>', 'reviewed'),

  ('post_puc_100_2026', 'en', '100% II PUC Result 2025–26 — Only 100% PU College in Koppa Taluk', 'Our maiden II PUC batch achieved 100% pass rate with 8 Distinctions and 3 First Class out of 11 students, led by Bhavesh Patel (559/600, 93.17%).', '<p>Hearty congratulations to our maiden 2025–26 II PUC batch for achieving 100% results (8 Distinctions, 3 First Class) — making Jnanavahini the only PU College in Koppa Taluk with 100% results.</p>', 'original'),
  ('post_puc_100_2026', 'kn', '2025–26ರ II PUC ಶೇ.100 ಫಲಿತಾಂಶ — ಕೊಪ್ಪ ತಾಲೂಕಿನ ಏಕಮಾತ್ರ 100% ಕಾಲೇಜು', 'ಪ್ರಥಮ II PUC ಬ್ಯಾಚ್‌ನ ಎಲ್ಲಾ 11 ವಿದ್ಯಾರ್ಥಿಗಳು ಉತ್ತೀರ್ಣ (8 ಅತ್ಯುನ್ನತ ಶ್ರೇಣಿ, 3 ಪ್ರಥಮ ಶ್ರೇಣಿ). ಭವೇಶ್ ಪಟೇಲ್ 559 (93.17%) ಪ್ರಥಮ.', '<p>ಕೊಪ್ಪ ತಾಲೂಕಿನಲ್ಲಿ ಶೇ.100 ಫಲಿತಾಂಶ ಪಡೆದ ಏಕಮಾತ್ರ ಪಿಯು ಕಾಲೇಜು ಎಂಬ ಹೆಗ್ಗಳಿಕೆಗೆ ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಪಾತ್ರವಾಗಿದೆ.</p>', 'reviewed'),

  ('post_belli_bhavana', 'en', '₹2.30 Cr "Belli Bhavana" Inaugurated on Silver Jubilee (Dec 5, 2026)', 'Sri P.A. Murali (Administrator, Sri Sharada Peetham, Sringeri) inaugurated the new Silver Jubilee building; ₹5 Cr development appeal underway.', '<p>The newly built ₹2.30 Crore Silver Jubilee building "Belli Bhavana" was inaugurated on December 5, 2026. Well-wishers can support the ₹5 Crore vision for hostels, vehicles, library, auditorium, and free education for 100 disadvantaged children.</p>', 'original'),
  ('post_belli_bhavana', 'kn', '₹2.30 ಕೋಟಿ ವೆಚ್ಚದ "ಬೆಳ್ಳಿ ಭವನ" ರಜತ ಮಹೋತ್ಸವ ಲೋಕಾರ್ಪಣೆ (ಡಿ. 5, 2026)', 'ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಆಡಳಿತಾಧಿಕಾರಿ ಶ್ರೀ ಪಿ.ಎ. ಮುರಳಿ ಅವರಿಂದ ನೂತನ ಬೆಳ್ಳಿ ಭವನ ಉದ್ಘಾಟನೆ; ₹5 ಕೋಟಿ ಅಭಿವೃದ್ಧಿ ನಿಧಿಗೆ ಸಹೃದಯರ ನೆರವು ಕೋರಲಾಗಿದೆ.', '<p>ರಜತ ಮಹೋತ್ಸವದ ಸ್ಮರಣಾರ್ಥ ನಿರ್ಮಿಸಲಾದ ನೂತನ ಬೆಳ್ಳಿ ಭವನವನ್ನು ಡಿಸೆಂಬರ್ 5, 2026 ರಂದು ಲೋಕಾರ್ಪಣೆಗೊಳಿಸಲಾಯಿತು.</p>', 'reviewed'),

  ('post_sports_2026', 'en', '4 Jnanavahini Students Selected for State-Level Sports (2026–27)', 'Bharath (Tennis & Volleyball), Harshith (1st in District Chess), Shifal (Taekwondo), and Shreesha Navilekar (1st in District Artistic Yoga) advance to State Level.', '<p>Congratulations to our District &amp; Taluk sports champions advancing to State-Level competitions in 2026–27.</p>', 'original'),
  ('post_sports_2026', 'kn', 'ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡಾಕೂಟಕ್ಕೆ ಜ್ಞಾನವಾಹಿನೀ 4 ವಿದ್ಯಾರ್ಥಿಗಳ ಆಯ್ಕೆ (2026–27)', 'ಭರತ್ (ಟೆನಿಸ್ ಮತ್ತು ವಾಲಿಬಾಲ್), ಹರ್ಷಿತ್ (ಜಿಲ್ಲಾ ಮಟ್ಟದ ಚೆಸ್ ಪ್ರಥಮ), ಶಿಫಲ್ (ಟೇಕ್ವಾಂಡೋ) ಮತ್ತು ಶ್ರೀಶ ನಾವಿಲೇಕರ್ (ಆರ್ಟಿಸ್ಟಿಕ್ ಯೋಗ ಪ್ರಥಮ) ರಾಜ್ಯ ಮಟ್ಟಕ್ಕೆ ಆಯ್ಕೆಯಾಗಿದ್ದಾರೆ.', '<p>ಜಿಲ್ಲಾ ಮತ್ತು ತಾಲೂಕು ಮಟ್ಟದ ಕ್ರೀಡಾಕೂಟದಲ್ಲಿ ವಿಜೇತರಾದ ಎಲ್ಲಾ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಹಾರ್ದಿಕ ಅಭಿನಂದನೆಗಳು.</p>', 'reviewed');

-- Authoritative Silver Jubilee Schedule (Nov–Dec 2026 from Rajatha Jnana Sambharama 2026 Invitation)
DELETE FROM events WHERE id = 'evt_silver_jubilee';
INSERT OR REPLACE INTO events (id, slug, department_id, starts_at, all_day, location, status, is_silver_jubilee) VALUES
  ('evt_sj_nov22', 'sj-2026-highschool-competitions', NULL, '2026-11-22T10:00:00+05:30', 0, 'Jnanavahini Campus, Koppa', 'published', 1),
  ('evt_sj_nov25', 'sj-2026-mothers-training', NULL, '2026-11-25T14:30:00+05:30', 0, 'Jnanavahini Campus, Koppa', 'published', 1),
  ('evt_sj_dec04', 'sj-2026-rajabeedi-utsava', NULL, '2026-12-04T14:30:00+05:30', 0, 'Tollgate Koppa & Campus Grounds', 'published', 1),
  ('evt_sj_dec05', 'sj-2026-belli-bhavana-inauguration', NULL, '2026-12-05T10:00:00+05:30', 0, 'Jnanavahini Campus, Kalidasa Road, Koppa', 'published', 1),
  ('evt_sj_dec08', 'sj-2026-rajatha-jnana-sambhrama', NULL, '2026-12-08T16:30:00+05:30', 0, 'Jnanavahini Campus, Kalidasa Road, Koppa', 'published', 1),
  ('evt_sj_dec09', 'sj-2026-valedictory-ceremony', NULL, '2026-12-09T16:30:00+05:30', 0, 'Jnanavahini Campus, Kalidasa Road, Koppa', 'published', 1);

INSERT OR REPLACE INTO events_i18n (event_id, lang, title, description, tr_status) VALUES
  ('evt_sj_nov22', 'en', 'High School Sports & Cultural Competitions', 'Inter-school & campus sports and cultural competitions kicking off Silver Jubilee celebrations.', 'original'),
  ('evt_sj_nov22', 'kn', 'ಪ್ರೌಢಶಾಲಾ ಕ್ರೀಡಾ ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಸ್ಪರ್ಧೆಗಳು', 'ರಜತ ಮಹೋತ್ಸವದ ಅಂಗವಾಗಿ ಪ್ರೌಢಶಾಲಾ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಕ್ರೀಡಾ ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಸ್ಪರ್ಧೆಗಳು.', 'reviewed'),

  ('evt_sj_nov25', 'en', 'Mothers'' Training Programme (Thayandira Prashikshana)', 'Special orientation and value-education workshop for mothers at 2:30 PM.', 'original'),
  ('evt_sj_nov25', 'kn', 'ತಾಯಂದಿರ ಪ್ರಶಿಕ್ಷಣ ಕಾರ್ಯಕ್ರಮ', 'ಮಧ್ಯಾಹ್ನ 2:30 ಕ್ಕೆ ತಾಯಂದಿರಿಗಾಗಿ ವಿಶೇಷ ಪ್ರಶಿಕ್ಷಣ ಮತ್ತು ಮೌಲ್ಯ ಶಿಕ್ಷಣ ಕಾರ್ಯಾಗಾರ.', 'reviewed'),

  ('evt_sj_dec04', 'en', 'Rajabeedi Utsava & Children''s Sports Meet', 'Grand Silver Jubilee procession from Tollgate Koppa (2:30 PM) followed by Children''s Sports Meet (5:30 PM).', 'original'),
  ('evt_sj_dec04', 'kn', 'ರಾಜಬೀದಿ ಉತ್ಸವ ಮತ್ತು ಮಕ್ಕಳ ಕ್ರೀಡಾಕೂಟ', 'ಮಧ್ಯಾಹ್ನ 2:30 ಕ್ಕೆ ಕೊಪ್ಪ ಟೋಲ್‌ಗೇಟ್‌ನಿಂದ ರಾಜಬೀದಿ ಉತ್ಸವ ಹಾಗೂ ಸಂಜೆ 5:30 ಕ್ಕೆ ಮಕ್ಕಳ ಕ್ರೀಡಾಕೂಟ.', 'reviewed'),

  ('evt_sj_dec05', 'en', 'Rajatha Bhavana (Belli Bhavana) Inauguration, Makkala Santhe & Free Medical Camp', 'Inauguration of the ₹2.30 Cr Belli Bhavana by Sri P.A. Murali (Sri Sharada Peetham, Sringeri) at 10:00 AM, Children''s Fair, Parents'' Sports Meet & Free Medical Checkup.', 'original'),
  ('evt_sj_dec05', 'kn', 'ರಜತ ಭವನ (ಬೆಳ್ಳಿ ಭವನ) ಲೋಕಾರ್ಪಣೆ, ಮಕ್ಕಳ ಸಂತೆ ಮತ್ತು ಉಚಿತ ಆರೋಗ್ಯ ತಪಾಸಣೆ', 'ಬೆಳಿಗ್ಗೆ 10:00 ಕ್ಕೆ ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಆಡಳಿತಾಧಿಕಾರಿ ಶ್ರೀ ಪಿ.ಎ. ಮುರಳಿ ಅವರಿಂದ ₹2.30 ಕೋಟಿ ವೆಚ್ಚದ ಬೆಳ್ಳಿ ಭವನ ಉದ್ಘಾಟನೆ, ಮಕ್ಕಳ ಸಂತೆ, ಪೋಷಕರ ಕ್ರೀಡಾಕೂಟ ಮತ್ತು ಉಚಿತ ವೈದ್ಯಕೀಯ ಶಿಬಿರ.', 'reviewed'),

  ('evt_sj_dec08', 'en', 'Rajatha Jnana Sambhrama & Silver Jubilee Souvenir Release', '4:30 PM — Release of the 25th Anniversary Souvenir ("Rajatha Jnana Sambhrama"), felicitation of former committee members & teachers, and cultural programme.', 'original'),
  ('evt_sj_dec08', 'kn', 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ ಮತ್ತು ಸ್ಮರಣ ಸಂಚಿಕೆ ಬಿಡುಗಡೆ', 'ಸಂಜೆ 4:30 ಕ್ಕೆ "ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ" ಸ್ಮರಣ ಸಂಚಿಕೆ ಬಿಡುಗಡೆ, ಪೂರ್ವ ಸದಸ್ಯರು ಮತ್ತು ಶಿಕ್ಷಕರಿಗೆ ಸನ್ಮಾನ ಹಾಗೂ ಸಾಂಸ್ಕೃತಿಕ ಕಾರ್ಯಕ್ರಮ.', 'reviewed'),

  ('evt_sj_dec09', 'en', 'Valedictory Ceremony (Samaropa Samarambha)', '4:30 PM — Inaugurated by Dr. Mahabaleshwara M.S. (Retd. MD & CEO, Karnataka Bank), Valedictory Address by Sri Rohith Chakrathirtha, Teachers'' Felicitation & Cultural Finale.', 'original'),
  ('evt_sj_dec09', 'kn', 'ಸಮಾರೋಪ ಸಮಾರಂಭ', 'ಸಂಜೆ 4:30 ಕ್ಕೆ ಡಾ. ಮಹಾಬಲೇಶ್ವರ ಎಂ.ಎಸ್. ಅವರಿಂದ ಉದ್ಘಾಟನೆ, ಶ್ರೀ ರೋಹಿತ್ ಚಕ್ರತೀರ್ಥ ಅವರಿಂದ ಸಮಾರೋಪ ಭಾಷಣ, ಶಿಕ್ಷಕರ ಸನ್ಮಾನ ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಕಾರ್ಯಕ್ರಮ.', 'reviewed');

-- Updated Seva Nidhi Causes
INSERT OR REPLACE INTO donation_causes_i18n (cause_id, lang, title, summary, impact_note) VALUES
  ('cause_navachetana', 'en', 'Navachetana Free Special Education', 'Sponsor 100% free speech therapy, physiotherapy, IEP, and parent counseling for special-needs children across Koppa & Malnad.', 'Seva Vahini Trust (R.) • Karnataka Bank Koppa SB 4102500101084001 (IFSC: KARB0000410).'),
  ('cause_navachetana', 'kn', 'ನವಚೇತನ ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ', 'ಕೊಪ್ಪ ಮತ್ತು ಮಲೆನಾಡು ಭಾಗದ ವಿಶೇಷ ಮಕ್ಕಳ ಉಚಿತ ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಶಿಕ್ಷಣಕ್ಕೆ ನೆರವಾಗಿ.', 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) • ಕರ್ನಾಟಕ ಬ್ಯಾಂಕ್ SB 4102500101084001 (IFSC: KARB0000410).'),
  ('cause_sharada', 'en', 'Sharada Prasada & Free Education for 100 Children', 'Support 20+ years of nutritious free mid-day meals and free education scholarships for 100 economically disadvantaged rural students.', 'Eligible for 80G / 12A tax exemption & CSR partnership.'),
  ('cause_sharada', 'kn', 'ಶಾರದಾ ಪ್ರಸಾದ ಮತ್ತು 100 ಮಕ್ಕಳಿಗೆ ಉಚಿತ ಶಿಕ್ಷಣ', '20+ ವರ್ಷಗಳ ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ ಹಾಗೂ ಆರ್ಥಿಕವಾಗಿ ಹಿಂದುಳಿದ 100 ಮಕ್ಕಳ ಉಚಿತ ಶಿಕ್ಷಣಕ್ಕೆ ಕೈಜೋಡಿಸಿ.', '80G / 12A ತೆರಿಗೆ ವಿನಾಯಿತಿ ಮತ್ತು CSR ಸೌಲಭ್ಯ ಲಭ್ಯ.'),
  ('cause_rajatha', 'en', 'Silver Jubilee ₹5 Cr Appeal (Belli Bhavana, Hostel & Vehicles)', 'Support Belli Bhavana (₹2.30 Cr), Malnad Student Hostel (₹80L), School Vehicles (₹40L), Enhanced Library & Spacious Auditorium.', 'Indian Bank Koppa SB 8399328620 (IFSC: IDIB000K047) · Rajatha Mahothsava Samithi.'),
  ('cause_rajatha', 'kn', 'ರಜತ ಮಹೋತ್ಸವ ₹5 ಕೋಟಿ ನಿಧಿ (ಬೆಳ್ಳಿ ಭವನ, ವಸತಿ ನಿಲಯ, ವಾಹನಗಳು)', 'ಬೆಳ್ಳಿ ಭವನ (₹2.30 ಕೋಟಿ), ಮಲೆನಾಡು ವಸತಿ ನಿಲಯ (₹80 ಲಕ್ಷ), ಶಾಲಾ ವಾಹನಗಳು (₹40 ಲಕ್ಷ), ಗ್ರಂಥಾಲಯ ಮತ್ತು ಸಭಾಂಗಣ ನಿರ್ಮಾಣಕ್ಕೆ ದೇಣಿಗೆ ನೀಡಿ.', 'ಇಂಡಿಯನ್ ಬ್ಯಾಂಕ್ ಕೊಪ್ಪ SB 8399328620 (IFSC: IDIB000K047).');

-- Authoritative Leadership Directory in people / people_i18n
INSERT OR REPLACE INTO people (id, category, phone, email, sort_order, is_active) VALUES
  ('ppl_venkateshmurthy', 'leadership', NULL, NULL, 1, 1),
  ('ppl_mahabala', 'leadership', NULL, NULL, 2, 1),
  ('ppl_gopalagowda', 'leadership', NULL, NULL, 3, 1),
  ('ppl_asthik', 'leadership', NULL, NULL, 4, 1),
  ('ppl_ganeshrao', 'trust', NULL, 'sevavahinitrust@gmail.com', 5, 1),
  ('ppl_pradeep', 'teaching', '8762564754', 'jnanavahinipu@gmail.com', 6, 1),
  ('ppl_asha', 'teaching', NULL, 'jnanavahinihighschool@gmail.com', 7, 1),
  ('ppl_narayan', 'leadership', NULL, NULL, 8, 1);

INSERT OR REPLACE INTO people_i18n (person_id, lang, full_name, designation, tr_status) VALUES
  ('ppl_venkateshmurthy', 'en', 'Sri S.V. Venkateshmurthy', 'Honorary President (Retd. Teacher & Founding Secretary)', 'original'),
  ('ppl_venkateshmurthy', 'kn', 'ಶ್ರೀ ಎಸ್.ವಿ. ವೆಂಕಟೇಶಮೂರ್ತಿ', 'ಗೌರವಾಧ್ಯಕ್ಷರು (ನಿವೃತ್ತ ಶಿಕ್ಷಕರು ಮತ್ತು ಸ್ಥಾಪಕ ಕಾರ್ಯದರ್ಶಿಗಳು)', 'reviewed'),
  ('ppl_mahabala', 'en', 'Dr. G.S. Mahabala', 'President, Jnanavahini Education Society (R.)', 'original'),
  ('ppl_mahabala', 'kn', 'ಡಾ. ಜಿ.ಎಸ್. ಮಹಾಬಲ', 'ಅಧ್ಯಕ್ಷರು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)', 'reviewed'),
  ('ppl_gopalagowda', 'en', 'Sri K.R. Gopala Gowda', 'Vice President, Jnanavahini Education Society (R.)', 'original'),
  ('ppl_gopalagowda', 'kn', 'ಶ್ರೀ ಕೆ.ಆರ್. ಗೋಪಾಲ ಗೌಡ', 'ಉಪಾಧ್ಯಕ್ಷರು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)', 'reviewed'),
  ('ppl_asthik', 'en', 'Sri K.C. Asthik Hebbar', 'Secretary, Jnanavahini Education Society (R.)', 'original'),
  ('ppl_asthik', 'kn', 'ಶ್ರೀ ಕೆ.ಸಿ. ಆಸ್ತಿಕ ಹೆಬ್ಬಾರ್', 'ಕಾರ್ಯದರ್ಶಿಗಳು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)', 'reviewed'),
  ('ppl_ganeshrao', 'en', 'Sri B.K. Ganesh Rao', 'President, Seva Vahini Trust (R.)', 'original'),
  ('ppl_ganeshrao', 'kn', 'ಶ್ರೀ ಬಿ.ಕೆ. ಗಣೇಶ್ ರಾವ್', 'ಅಧ್ಯಕ್ಷರು, ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.)', 'reviewed'),
  ('ppl_pradeep', 'en', 'Sri Pradeep K.R.', 'Principal, Jnanavahini PU College & High School', 'original'),
  ('ppl_pradeep', 'kn', 'ಶ್ರೀ ಪ್ರದೀಪ್ ಕೆ.ಆರ್.', 'ಪ್ರಾಂಶುಪಾಲರು, ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಮತ್ತು ಪ್ರೌಢಶಾಲೆ', 'reviewed'),
  ('ppl_asha', 'en', 'Smt. Asha T.V.', 'Headmistress, Nachiketha Higher Primary School', 'original'),
  ('ppl_asha', 'kn', 'ಶ್ರೀಮತಿ ಆಶಾ ಟಿ.ವಿ.', 'ಮುಖ್ಯೋಪಾಧ್ಯಾಯಿನಿ, ನಚಿಕೇತ ಹಿರಿಯ ಪ್ರಾಥಮಿಕ ಶಾಲೆ', 'reviewed'),
  ('ppl_narayan', 'en', 'Sri T.K. Narayan', 'Convener, Rajatha Jnana Sambhrama', 'original'),
  ('ppl_narayan', 'kn', 'ಶ್ರೀ ಟಿ.ಕೆ. ನಾರಾಯಣ್', 'ಸಂಚಾಲಕರು, ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ', 'reviewed');

-- Authoritative JnanaMitra Knowledge Base Articles (EN & KN)
INSERT OR REPLACE INTO kb_articles (id, slug, lang, title, body, tags, is_active) VALUES
  ('kb_history_en', 'history-milestones-1998-2026-en', 'en', 'History & 25-Year Milestones (1998–2026)', 'Prabodhini Shishu Mandira began in 1998. Nachiketha Higher Primary School was inaugurated on May 23, 2002 with 7 students. Seva Vahini Trust (R.) started in 2005; own Kalidasa Road campus ("Arooru Ravi Smaraka") opened Nov 11, 2005 on land donated by Smt. Uma Krishnamurthy. Navachetana Free Special Children School started Feb 26, 2006. Jnanavahini English Medium High School opened July 18, 2011. Poorva Chhatra Parishat (Alumni) started 2023–24. Jnanavahini PU College opened May 2024. Today in 2026, the campus serves 742+ students with 50 staff.', 'history,founded,2002,milestones,souvenir', 1),
  ('kb_history_kn', 'history-milestones-1998-2026-kn', 'kn', 'ಇತಿಹಾಸ ಮತ್ತು 25 ವರ್ಷಗಳ ಮೈಲಿಗಲ್ಲುಗಳು (1998–2026)', '1998 ರಲ್ಲಿ ಪ್ರಬೋಧಿನಿ ಶಿಶು ಮಂದಿರ ಆರಂಭವಾಯಿತು. ಮೇ 23, 2002 ರಂದು 7 ವಿದ್ಯಾರ್ಥಿಗಳೊಂದಿಗೆ ನಚಿಕೇತ ಹಿರಿಯ ಪ್ರಾಥಮಿಕ ಶಾಲೆ ಉದ್ಘಾಟನೆಗೊಂಡಿತು. 2005 ರಲ್ಲಿ ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ ಸ್ಥಾಪನೆ ಮತ್ತು ಕಾಳಿದಾಸ ರಸ್ತೆಯಲ್ಲಿ ಸ್ವಂತ ಕಟ್ಟಡ ಉದ್ಘಾಟನೆ. ಫೆಬ್ರವರಿ 26, 2006 ರಂದು ಉಚಿತ ನವಚೇತನ ವಿಶೇಷ ಮಕ್ಕಳ ಶಾಲೆ, ಜುಲೈ 18, 2011 ರಂದು ಪ್ರೌಢಶಾಲೆ, 2024 ರಲ್ಲಿ ಪಿಯು ಕಾಲೇಜು ಆರಂಭವಾಯಿತು. ಇಂದು 742+ ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು 50 ಸಿಬ್ಬಂದಿ ಇದ್ದಾರೆ.', 'ಇತಿಹಾಸ,ಸ್ಥಾಪನೆ,2002,ರಜತ ಮಹೋತ್ಸವ', 1),
  ('kb_timings_en', 'daily-timings-prayer-sharada-prasada-en', 'en', 'Daily Timings, Morning Prayer & Free Sharada Prasada Meals', 'School begins daily at 9:30 AM with a 30-minute morning prayer assembly (9:30–10:00 AM: Saraswati Vandana, Yoga, Pranayama, Bhagavad Gita, Chintana) followed by 8 periods. For 20+ years, free nutritious Sharada Prasada mid-day meals have been provided by Sri Sharada Peetham (Sringeri Sri Matha).', 'timings,9:30,prayer,sharada prasada,mid-day meals,sringeri', 1),
  ('kb_facilities_en', 'facilities-labs-prathibha-pradarshini-en', 'en', 'Campus Facilities, 30-Computer Lab & Prathibha Pradarshini', 'Campus facilities include a 3-floor main building plus new ₹2.30 Cr Belli Bhavana, Science Labs, 30-computer lab, DigiLab/Smart Classrooms, Library, Prayer Hall, Playground, safe rural transport, and separate PU Boys & Girls Hostels. Weekly Prathibha Pradarshini (40-min stage confidence: Wed High School, Thu Primary with parents as judges), Karate, Yoga, Ghosh, Bandset, Chaitanya Summer Camps, Trekking, Balagokula, Matru Mandali, and Samarpana Nidhi.', 'facilities,labs,computers,prathibha pradarshini,sports,karate,yoga', 1),
  ('kb_leadership_en', 'leadership-management-directory-en', 'en', 'Institutional Leadership & Management', 'Honorary President: Sri S.V. Venkateshmurthy; President, Jnanavahini Education Society (R.): Dr. G.S. Mahabala; Vice President: Sri K.R. Gopala Gowda; Secretary: Sri K.C. Asthik Hebbar; President, Seva Vahini Trust (R.): Sri B.K. Ganesh Rao; Principal (PU College & High School): Sri Pradeep K.R. (8762564754); Headmistress, Nachiketha Primary School: Smt. Asha T.V.; Silver Jubilee Convener: Sri T.K. Narayan.', 'leadership,principal,headmistress,president,secretary,trust', 1),
  ('kb_banking_en', 'official-bank-accounts-donations-en', 'en', 'Official Bank Accounts for Donations (80G / CSR & Silver Jubilee)', 'Two official accounts: (1) Seva Vahini Trust (R.) Regular 80G/12A/CSR Account — Karnataka Bank, Koppa Branch, SB A/c No: 4102500101084001, IFSC: KARB0000410. (2) Silver Jubilee ₹5 Cr Appeal / Belli Bhavana — Indian Bank, Koppa Branch, Account Name: Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi, SB A/c No: 8399328620, IFSC: IDIB000K047. Contact: sevavahinitrust@gmail.com.', 'donate,bank,account,ifsc,80g,12a,csr,belli bhavana,silver jubilee', 1);

-- Rebuild FTS5 search_index cleanly so /search and JnanaMitra retrieve all updated facts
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
