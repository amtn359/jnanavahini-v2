-- Phase 2: Jnanavahini Content Model, Bilingual _i18n, Rural Admissions, Alumni CRM, Seva Nidhi & FTS5

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  contact_scope TEXT NOT NULL DEFAULT 'school' CHECK (contact_scope IN ('school', 'puc', 'trust')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS departments_i18n (
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  name TEXT NOT NULL,
  short_desc TEXT NOT NULL,
  body_html TEXT NOT NULL DEFAULT '',
  highlights_json TEXT NOT NULL DEFAULT '[]',
  tr_status TEXT NOT NULL DEFAULT 'original' CHECK (tr_status IN ('original', 'machine', 'reviewed')),
  PRIMARY KEY (department_id, lang)
);

CREATE TABLE IF NOT EXISTS programs (
  id TEXT PRIMARY KEY,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  code TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS programs_i18n (
  program_id TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  eligibility TEXT NOT NULL DEFAULT '',
  tr_status TEXT NOT NULL DEFAULT 'original' CHECK (tr_status IN ('original', 'machine', 'reviewed')),
  PRIMARY KEY (program_id, lang)
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('notice', 'circular', 'achievement', 'news')),
  slug TEXT NOT NULL UNIQUE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'published', 'archived')),
  is_pinned INTEGER NOT NULL DEFAULT 0,
  cover_media_id TEXT,
  publish_at TEXT,
  expire_at TEXT,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_posts_type_status ON posts(type, status, publish_at);

CREATE TABLE IF NOT EXISTS posts_i18n (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  tr_status TEXT NOT NULL DEFAULT 'original' CHECK (tr_status IN ('original', 'machine', 'reviewed')),
  PRIMARY KEY (post_id, lang)
);

CREATE TABLE IF NOT EXISTS post_revisions (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  snapshot_json TEXT NOT NULL,
  editor_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_post_revisions_post ON post_revisions(post_id, created_at DESC);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  all_day INTEGER NOT NULL DEFAULT 0,
  location TEXT NOT NULL DEFAULT 'Jnanavahini Campus, Koppa',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'in_review', 'published', 'archived')),
  is_silver_jubilee INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_events_starts_at ON events(starts_at);

CREATE TABLE IF NOT EXISTS events_i18n (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tr_status TEXT NOT NULL DEFAULT 'original' CHECK (tr_status IN ('original', 'machine', 'reviewed')),
  PRIMARY KEY (event_id, lang)
);

CREATE TABLE IF NOT EXISTS results (
  id TEXT PRIMARY KEY,
  academic_year TEXT NOT NULL,
  wing_slug TEXT NOT NULL,
  exam_name TEXT NOT NULL,
  pass_percentage REAL,
  topper_name TEXT,
  topper_score TEXT,
  highlight_en TEXT NOT NULL DEFAULT '',
  highlight_kn TEXT NOT NULL DEFAULT '',
  media_id TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'teaching' CHECK (category IN ('teaching', 'support', 'trust', 'leadership')),
  photo_media_id TEXT,
  phone TEXT,
  email TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS people_i18n (
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL,
  qualification TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  tr_status TEXT NOT NULL DEFAULT 'original' CHECK (tr_status IN ('original', 'machine', 'reviewed')),
  PRIMARY KEY (person_id, lang)
);

CREATE TABLE IF NOT EXISTS people_departments (
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  PRIMARY KEY (person_id, department_id)
);

CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  title_en TEXT NOT NULL,
  title_kn TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  album_id TEXT REFERENCES albums(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'image' CHECK (kind IN ('image', 'youtube', 'document')),
  r2_prefix TEXT,
  legacy_r2_key TEXT,
  youtube_id TEXT,
  mime_type TEXT,
  width INTEGER,
  height INTEGER,
  alt_en TEXT NOT NULL DEFAULT '',
  alt_kn TEXT NOT NULL DEFAULT '',
  caption_en TEXT NOT NULL DEFAULT '',
  caption_kn TEXT NOT NULL DEFAULT '',
  consent_status TEXT NOT NULL DEFAULT 'not_required' CHECK (consent_status IN ('not_required', 'obtained', 'pending', 'withdrawn')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_media_album_consent ON media(album_id, consent_status);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'circular',
  r2_key TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS documents_i18n (
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (document_id, lang)
);

CREATE TABLE IF NOT EXISTS faqs (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'general',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS faqs_i18n (
  faq_id TEXT NOT NULL REFERENCES faqs(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  tr_status TEXT NOT NULL DEFAULT 'original' CHECK (tr_status IN ('original', 'machine', 'reviewed')),
  PRIMARY KEY (faq_id, lang)
);

CREATE TABLE IF NOT EXISTS donation_causes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  tax_benefit TEXT NOT NULL DEFAULT '80G / 12A / CSR',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS donation_causes_i18n (
  cause_id TEXT NOT NULL REFERENCES donation_causes(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  impact_note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (cause_id, lang)
);

-- Admissions & Contact Leads (includes rural Koppa fields: village, bus_needed, hostel_needed, wing_slug)
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  ref_code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'enquiry' CHECK (kind IN ('enquiry', 'contact')),
  student_name TEXT,
  parent_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  wing_slug TEXT,
  village TEXT,
  bus_needed TEXT DEFAULT 'No',
  hostel_needed TEXT DEFAULT 'No',
  source TEXT,
  message TEXT,
  guardian_consent INTEGER NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'contacted', 'visited', 'applied', 'admitted', 'enrolled', 'lost')),
  lost_reason TEXT,
  staff_notes TEXT NOT NULL DEFAULT '',
  anonymized_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads(phone);
CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage, created_at DESC);

-- Dedicated Alumni Records (exact 10 custom fields, strictly NO Contribution / Mentorship)
CREATE TABLE IF NOT EXISTS alumni_records (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  father_name TEXT NOT NULL DEFAULT '',
  batch_year TEXT NOT NULL,
  wing_studied TEXT NOT NULL,
  education TEXT NOT NULL DEFAULT '',
  occupation TEXT NOT NULL DEFAULT '',
  organization TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  whatsapp_opt_in INTEGER NOT NULL DEFAULT 0,
  consent_version TEXT NOT NULL DEFAULT 'v2.0',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'verified', 'archived')),
  staff_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_alumni_batch_wing ON alumni_records(batch_year, wing_studied);

CREATE TABLE IF NOT EXISTS kb_articles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  lang TEXT NOT NULL DEFAULT 'en',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS ai_usage (
  id TEXT PRIMARY KEY,
  day_ist TEXT NOT NULL,
  model_id TEXT NOT NULL,
  neurons_est INTEGER NOT NULL DEFAULT 0,
  was_shortcut INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT 'en',
  redacted_query TEXT,
  feedback TEXT CHECK (feedback IN ('up', 'down')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_day ON ai_usage(day_ist);

-- FTS5 Bilingual Search Index
CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
  entity_type UNINDEXED,
  entity_id UNINDEXED,
  lang UNINDEXED,
  slug UNINDEXED,
  url UNINDEXED,
  title,
  body,
  tokenize='unicode61'
);
