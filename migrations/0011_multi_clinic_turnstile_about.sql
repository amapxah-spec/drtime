-- One doctor login can be associated with multiple clinics. Each clinic has its own schedule and work dates.
CREATE TABLE IF NOT EXISTS doctor_clinic_assignments (
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (doctor_id, clinic_id)
);

INSERT OR IGNORE INTO doctor_clinic_assignments (doctor_id, clinic_id, is_active, created_at)
SELECT id, clinic_id, is_active, created_at FROM doctors;

CREATE INDEX IF NOT EXISTS idx_doctor_clinic_assignments_clinic
  ON doctor_clinic_assignments(clinic_id, is_active, doctor_id);

CREATE TABLE IF NOT EXISTS clinic_schedules (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  break_start TEXT,
  break_end TEXT,
  slot_minutes INTEGER NOT NULL DEFAULT 30,
  is_active INTEGER NOT NULL DEFAULT 1,
  UNIQUE(doctor_id, clinic_id, weekday, start_time)
);

INSERT OR IGNORE INTO clinic_schedules (id, clinic_id, doctor_id, weekday, start_time, end_time, break_start, break_end, slot_minutes, is_active)
SELECT id, clinic_id, doctor_id, weekday, start_time, end_time, break_start, break_end, slot_minutes, is_active FROM schedules;

CREATE INDEX IF NOT EXISTS idx_clinic_schedules_lookup
  ON clinic_schedules(clinic_id, doctor_id, weekday, is_active, start_time);

CREATE TABLE IF NOT EXISTS clinic_working_days (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(doctor_id, clinic_id, work_date)
);

INSERT OR IGNORE INTO clinic_working_days (id, clinic_id, doctor_id, work_date, created_at, updated_at)
SELECT id, clinic_id, doctor_id, work_date, created_at, updated_at FROM doctor_working_days;

CREATE INDEX IF NOT EXISTS idx_clinic_working_days_date
  ON clinic_working_days(clinic_id, doctor_id, work_date);

CREATE TABLE IF NOT EXISTS clinic_schedule_exceptions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  exception_date TEXT NOT NULL,
  is_day_off INTEGER NOT NULL DEFAULT 1,
  start_time TEXT,
  end_time TEXT,
  reason TEXT NOT NULL DEFAULT '',
  UNIQUE(doctor_id, clinic_id, exception_date, start_time)
);

INSERT OR IGNORE INTO clinic_schedule_exceptions (id, clinic_id, doctor_id, exception_date, is_day_off, start_time, end_time, reason)
SELECT id, clinic_id, doctor_id, exception_date, is_day_off, start_time, end_time, reason FROM schedule_exceptions;

CREATE INDEX IF NOT EXISTS idx_clinic_schedule_exceptions_date
  ON clinic_schedule_exceptions(clinic_id, doctor_id, exception_date);
