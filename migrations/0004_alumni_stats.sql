-- Seed configurable Alumni & Batch statistics (editable in Admin -> School Stats & Info)
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('stat_alumni_total', '350+'),
  ('stat_sslc_batches', '12'),
  ('stat_primary_batches', '2');
