-- Service-only appointment resources. These internal rows use the existing scheduling/locking
-- engine but are never exposed as clinicians to patients or staff listings.
ALTER TABLE doctors ADD COLUMN is_service_resource INTEGER NOT NULL DEFAULT 0 CHECK (is_service_resource IN (0,1));
ALTER TABLE services ADD COLUMN booking_resource_id TEXT;

-- Existing rows with doctor_id IS NULL keep their legacy meaning: the service may be
-- booked with any real clinician. A standalone service gets booking_resource_id at creation
-- time through the management API and then receives its own internal scheduling resource.

CREATE INDEX IF NOT EXISTS idx_doctors_service_resources
  ON doctors(clinic_id, is_service_resource, is_active);
CREATE INDEX IF NOT EXISTS idx_services_booking_resource
  ON services(booking_resource_id, clinic_id, is_active);
