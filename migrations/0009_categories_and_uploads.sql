PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS clinic_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO clinic_categories (id, name, sort_order, is_active) VALUES
  ('category-dental', 'Шүдний эмнэлэг', 10, 1),
  ('category-eye', 'Нүдний эмнэлэг', 20, 1),
  ('category-diagnostics', 'Оношилгоо', 30, 1),
  ('category-general', 'Ерөнхий үзлэг', 40, 1),
  ('category-womens', 'Эмэгтэйчүүд', 50, 1),
  ('category-children', 'Хүүхдийн эмнэлэг', 60, 1),
  ('category-other', 'Бусад', 90, 1);

INSERT OR IGNORE INTO clinic_categories (id, name, sort_order, is_active)
SELECT 'category-existing-' || lower(hex(randomblob(8))), category, 100, 1
FROM clinics
WHERE trim(category) <> '';

CREATE TABLE IF NOT EXISTS uploaded_media (
  id TEXT PRIMARY KEY,
  clinic_id TEXT REFERENCES clinics(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK(scope IN ('clinic_logo','clinic_cover','site_logo','site_hero')),
  mime_type TEXT NOT NULL CHECK(mime_type IN ('image/webp','image/jpeg','image/png')),
  data BLOB NOT NULL,
  byte_size INTEGER NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_uploaded_media_clinic ON uploaded_media(clinic_id, scope, created_at);
