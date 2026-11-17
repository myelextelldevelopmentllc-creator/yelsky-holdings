CREATE TABLE IF NOT EXISTS research_records (
  owner TEXT NOT NULL,
  record_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (owner, record_key)
);
CREATE TABLE IF NOT EXISTS research_versions (
  owner TEXT NOT NULL,
  record_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (owner, record_key, revision)
);
