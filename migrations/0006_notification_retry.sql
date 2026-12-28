ALTER TABLE notification_logs ADD COLUMN message_body TEXT;
ALTER TABLE notification_logs ADD COLUMN retry_count INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_notifications_failed_time ON notification_logs(status, created_at);
