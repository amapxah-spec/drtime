PRAGMA foreign_keys = ON;

ALTER TABLE clinics ADD COLUMN google_maps_url TEXT;
ALTER TABLE clinics ADD COLUMN facebook_url TEXT;

ALTER TABLE bookings ADD COLUMN cancellation_reason TEXT;
ALTER TABLE bookings ADD COLUMN cancelled_by TEXT REFERENCES users(id);
ALTER TABLE bookings ADD COLUMN cancelled_at TEXT;

CREATE INDEX IF NOT EXISTS idx_bookings_cancelled_at ON bookings(cancelled_at);
