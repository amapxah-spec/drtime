-- Self-service booking lookup: phone ownership is verified by OTP before any appointment data is returned.
CREATE TABLE IF NOT EXISTS public_booking_lookup_challenges (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  code_hmac TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  resend_after TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_booking_lookup_challenges_phone_created
  ON public_booking_lookup_challenges(phone, created_at);

CREATE TABLE IF NOT EXISTS public_booking_lookup_sessions (
  token_hash TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_booking_lookup_sessions_phone_expires
  ON public_booking_lookup_sessions(phone, expires_at);
