-- Doctor self-service SMS preferences. Outbound notifications use the existing SendSMS Queue.
CREATE TABLE IF NOT EXISTS doctor_sms_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  booking_alerts INTEGER NOT NULL DEFAULT 1 CHECK (booking_alerts IN (0,1)),
  cancellation_alerts INTEGER NOT NULL DEFAULT 1 CHECK (cancellation_alerts IN (0,1)),
  reschedule_alerts INTEGER NOT NULL DEFAULT 1 CHECK (reschedule_alerts IN (0,1)),
  daily_summary INTEGER NOT NULL DEFAULT 0 CHECK (daily_summary IN (0,1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_doctor_sms_preferences_updated
  ON doctor_sms_preferences(updated_at);
