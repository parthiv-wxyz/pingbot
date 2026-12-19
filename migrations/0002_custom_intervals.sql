PRAGMA foreign_keys = OFF;

DROP INDEX IF EXISTS idx_endpoints_user;
DROP INDEX IF EXISTS idx_endpoints_enabled_checked;
DROP INDEX IF EXISTS idx_results_endpoint_checked;
DROP INDEX IF EXISTS idx_results_checked;

ALTER TABLE ping_results RENAME TO ping_results_old;
ALTER TABLE endpoints RENAME TO endpoints_old;

CREATE TABLE endpoints (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('GET', 'HEAD')),
  expected_status INTEGER,
  interval_minutes INTEGER NOT NULL CHECK (interval_minutes BETWEEN 1 AND 1440),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  last_checked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO endpoints SELECT * FROM endpoints_old;

CREATE TABLE ping_results (
  id TEXT PRIMARY KEY,
  endpoint_id TEXT NOT NULL REFERENCES endpoints(id) ON DELETE CASCADE,
  status_code INTEGER,
  response_time_ms INTEGER,
  is_up INTEGER NOT NULL CHECK (is_up IN (0, 1)),
  error_message TEXT,
  checked_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO ping_results SELECT * FROM ping_results_old;
DROP TABLE ping_results_old;
DROP TABLE endpoints_old;

CREATE INDEX idx_endpoints_user ON endpoints(user_id);
CREATE INDEX idx_endpoints_enabled_checked ON endpoints(enabled, last_checked_at);
CREATE INDEX idx_results_endpoint_checked ON ping_results(endpoint_id, checked_at DESC);
CREATE INDEX idx_results_checked ON ping_results(checked_at);

PRAGMA foreign_keys = ON;
