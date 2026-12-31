-- Migration: 0004_educational_image_library.sql
-- Description: Expandable Educational Picture & Diagram Library (R2-backed assets + D1 metadata) and teacher missing-illustration requests.

CREATE TABLE IF NOT EXISTS educational_assets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  alt_names TEXT NOT NULL DEFAULT '[]',
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  subtopic TEXT NOT NULL DEFAULT '',
  educational_levels TEXT NOT NULL DEFAULT '[]',
  classes TEXT NOT NULL DEFAULT '[]',
  institution_types TEXT NOT NULL DEFAULT '[]',
  keywords TEXT NOT NULL DEFAULT '[]',
  diagram_type TEXT NOT NULL DEFAULT 'diagram',
  supports_labels INTEGER NOT NULL DEFAULT 0,
  caption TEXT NOT NULL DEFAULT '',
  r2_key_unlabelled TEXT,
  r2_key_labelled TEXT,
  r2_key_letter TEXT,
  mime_type TEXT NOT NULL DEFAULT 'image/svg+xml',
  source_type TEXT NOT NULL DEFAULT 'r2_upload',
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_edu_assets_active_subject ON educational_assets(is_active, subject);
CREATE INDEX IF NOT EXISTS idx_edu_assets_topic ON educational_assets(topic);
CREATE INDEX IF NOT EXISTS idx_edu_assets_updated_at ON educational_assets(updated_at);

CREATE TABLE IF NOT EXISTS educational_asset_requests (
  id TEXT PRIMARY KEY,
  requested_name TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  institution_type TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  requested_by_email TEXT,
  requested_by_name TEXT,
  fulfilled_asset_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_edu_asset_req_status ON educational_asset_requests(status, created_at);
CREATE INDEX IF NOT EXISTS idx_edu_asset_req_subject ON educational_asset_requests(subject);
