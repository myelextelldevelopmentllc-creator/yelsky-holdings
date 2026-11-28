CREATE TABLE IF NOT EXISTS provider_request_budget (
  policy_id TEXT NOT NULL,
  day_utc TEXT NOT NULL,
  used INTEGER NOT NULL CHECK (used >= 0),
  daily_limit INTEGER NOT NULL CHECK (daily_limit BETWEEN 1 AND 100),
  last_method TEXT NOT NULL CHECK (last_method IN ('GET', 'POST')),
  last_request_hash TEXT,
  updated_at_utc TEXT NOT NULL,
  PRIMARY KEY (policy_id, day_utc),
  CHECK (
    (last_method = 'GET' AND last_request_hash IS NULL) OR
    (last_method = 'POST' AND length(last_request_hash) = 64)
  )
);
