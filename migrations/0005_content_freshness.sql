-- 0005_content_freshness.sql
-- Additive Content Freshness & Staff Workflow columns (preserves all existing CHECK constraints & URLs)

ALTER TABLE posts ADD COLUMN deadline_at TEXT;
ALTER TABLE posts ADD COLUMN review_at TEXT;
ALTER TABLE posts ADD COLUMN linked_event_id TEXT;
ALTER TABLE posts ADD COLUMN audience TEXT NOT NULL DEFAULT 'all';
ALTER TABLE posts ADD COLUMN owner_label TEXT;
ALTER TABLE posts ADD COLUMN withdrawn_at TEXT;
ALTER TABLE posts ADD COLUMN withdrawn_reason TEXT;
ALTER TABLE posts ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE events ADD COLUMN publish_at TEXT;
ALTER TABLE events ADD COLUMN audience TEXT NOT NULL DEFAULT 'all';
ALTER TABLE events ADD COLUMN owner_label TEXT;
ALTER TABLE events ADD COLUMN cancelled_at TEXT;
ALTER TABLE events ADD COLUMN cancel_note_en TEXT;
ALTER TABLE events ADD COLUMN cancel_note_kn TEXT;
ALTER TABLE events ADD COLUMN cancel_until TEXT;
ALTER TABLE events ADD COLUMN withdrawn_at TEXT;
ALTER TABLE events ADD COLUMN withdrawn_reason TEXT;
ALTER TABLE events ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS attention_snoozes (
  occurrence_key TEXT PRIMARY KEY,
  snoozed_until TEXT NOT NULL,
  reason TEXT,
  actor_user_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
