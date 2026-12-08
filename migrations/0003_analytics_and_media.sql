-- Pack 1: Privacy-Friendly Website Analytics + Media Size/Academic Year Metadata
CREATE TABLE IF NOT EXISTS analytics_daily (
  day TEXT NOT NULL,
  metric_type TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric_type, metric_key)
);
CREATE INDEX IF NOT EXISTS idx_analytics_daily_day ON analytics_daily(day);

CREATE TABLE IF NOT EXISTS analytics_visitors (
  day TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  PRIMARY KEY (day, visitor_hash)
);

ALTER TABLE media ADD COLUMN size_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE media ADD COLUMN academic_year TEXT NOT NULL DEFAULT '2026-27';
