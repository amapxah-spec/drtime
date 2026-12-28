-- Doctors explicitly mark the exact dates they will work.
-- Weekly schedules remain the time templates; unmarked calendar dates never expose slots.
CREATE TABLE IF NOT EXISTS doctor_working_days (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(doctor_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_doctor_working_days_date
  ON doctor_working_days(doctor_id, work_date);
