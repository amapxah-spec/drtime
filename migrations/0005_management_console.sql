PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS clinic_settings (
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  setting_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (clinic_id, setting_key)
);

CREATE INDEX IF NOT EXISTS idx_users_clinic_role ON users(clinic_id, role, is_active);
CREATE INDEX IF NOT EXISTS idx_doctors_clinic_active ON doctors(clinic_id, is_active);
CREATE INDEX IF NOT EXISTS idx_services_clinic_active ON services(clinic_id, is_active);
CREATE INDEX IF NOT EXISTS idx_schedules_doctor_weekday ON schedules(doctor_id, weekday, is_active);
CREATE INDEX IF NOT EXISTS idx_bookings_doctor_date ON bookings(doctor_id, starts_at, status);
CREATE INDEX IF NOT EXISTS idx_notifications_clinic_status ON notification_logs(clinic_id, status, created_at);
