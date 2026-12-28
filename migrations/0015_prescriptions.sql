-- AM-9A simple medicine prescriptions and locally cached official medicine registry.
-- Patient-identifying prescription content is encrypted in prescriptions.encrypted_payload.
CREATE TABLE IF NOT EXISTS medicine_catalog (
  id TEXT PRIMARY KEY,
  external_id TEXT,
  trade_name TEXT NOT NULL,
  inn TEXT NOT NULL DEFAULT '',
  strength TEXT NOT NULL DEFAULT '',
  dosage_form TEXT NOT NULL DEFAULT '',
  package_description TEXT NOT NULL DEFAULT '',
  manufacturer TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  registration_no TEXT NOT NULL DEFAULT '',
  aliases TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT 'https://pmd.hdc.gov.mn/search',
  source_updated_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_medicine_catalog_external_id
  ON medicine_catalog(external_id) WHERE external_id IS NOT NULL AND external_id <> '';
CREATE INDEX IF NOT EXISTS idx_medicine_catalog_active_name
  ON medicine_catalog(is_active, trade_name);
CREATE UNIQUE INDEX IF NOT EXISTS uq_medicine_catalog_identity
  ON medicine_catalog(trade_name, inn, strength, dosage_form, manufacturer);

CREATE TABLE IF NOT EXISTS prescriptions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id),
  doctor_id TEXT NOT NULL REFERENCES doctors(id),
  encrypted_payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','void')),
  prescription_date TEXT NOT NULL,
  expires_on TEXT NOT NULL,
  issued_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor_clinic_date
  ON prescriptions(doctor_id, clinic_id, prescription_date DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_clinic_status
  ON prescriptions(clinic_id, status, prescription_date DESC);
