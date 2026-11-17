CREATE TABLE IF NOT EXISTS provider_cache (
  owner TEXT NOT NULL,
  cache_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (owner, cache_key)
);
