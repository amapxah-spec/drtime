CREATE TABLE IF NOT EXISTS booking_slot_locks (
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  slot_start TEXT NOT NULL,
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  PRIMARY KEY (doctor_id, slot_start)
);
CREATE INDEX IF NOT EXISTS idx_booking_slot_locks_booking ON booking_slot_locks(booking_id);

CREATE TRIGGER IF NOT EXISTS release_slot_locks_on_cancel
AFTER UPDATE OF status ON bookings
WHEN NEW.status = 'cancelled' AND OLD.status <> 'cancelled'
BEGIN
  DELETE FROM booking_slot_locks WHERE booking_id = NEW.id;
END;
