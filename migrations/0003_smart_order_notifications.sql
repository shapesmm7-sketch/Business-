-- Migration: 0003_smart_order_notifications.sql
-- Description: Smart updatable order notifications (1 per order per recipient), complete activity logging with idempotency, and FCM device token registry.

ALTER TABLE order_activity_logs ADD COLUMN previous_status TEXT;
ALTER TABLE order_activity_logs ADD COLUMN new_status TEXT;
ALTER TABLE order_activity_logs ADD COLUMN branch_id TEXT;
ALTER TABLE order_activity_logs ADD COLUMN idempotency_key TEXT;

ALTER TABLE order_notifications ADD COLUMN recipient_id TEXT;
ALTER TABLE order_notifications ADD COLUMN recipient_name TEXT;
ALTER TABLE order_notifications ADD COLUMN recipient_role TEXT;
ALTER TABLE order_notifications ADD COLUMN order_status TEXT;
ALTER TABLE order_notifications ADD COLUMN previous_status TEXT;
ALTER TABLE order_notifications ADD COLUMN branch_name TEXT;
ALTER TABLE order_notifications ADD COLUMN is_read INTEGER DEFAULT 0;
ALTER TABLE order_notifications ADD COLUMN read_at TEXT;
ALTER TABLE order_notifications ADD COLUMN last_event_key TEXT;
ALTER TABLE order_notifications ADD COLUMN updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_order_notif_user_updated ON order_notifications(user_email, updated_at);
CREATE INDEX IF NOT EXISTS idx_order_notif_updated_at ON order_notifications(updated_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_order_notif_unique_recipient ON order_notifications(user_email, order_id, recipient_id) WHERE recipient_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_order_logs_idempotency ON order_activity_logs(user_email, order_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS push_device_tokens (
  device_id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  branch_id TEXT,
  token TEXT NOT NULL,
  platform TEXT NOT NULL,
  device_label TEXT,
  enabled INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_owner_actor ON push_device_tokens(user_email, actor_id, enabled);
