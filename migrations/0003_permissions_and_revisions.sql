CREATE TABLE IF NOT EXISTS user_permissions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_key TEXT NOT NULL,
  granted_by TEXT REFERENCES users(id),
  granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, permission_key)
);

CREATE TABLE IF NOT EXISTS clinical_note_revisions (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES clinical_notes(id) ON DELETE CASCADE,
  revision_no INTEGER NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id),
  encrypted_payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','final')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(note_id, revision_no)
);
CREATE INDEX IF NOT EXISTS idx_note_revisions_note ON clinical_note_revisions(note_id, revision_no);
