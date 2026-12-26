-- Additive pilot only. No entitlement or enabled endpoint is installed here.
-- Each row is a reservation, even for failed requests. Retain today and the
-- preceding UTC day for the rolling window. No provider payloads or API keys.
CREATE TABLE IF NOT EXISTS provider_account_attempt (
  account TEXT NOT NULL,
  policy_id TEXT NOT NULL,
  day_utc TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK (ordinal BETWEEN 1 AND 100),
  reserved_ms INTEGER NOT NULL CHECK (reserved_ms >= 0),
  reserved_bytes INTEGER NOT NULL CHECK (reserved_bytes > 0),
  operation_limit INTEGER NOT NULL CHECK (operation_limit BETWEEN 1 AND 100),
  day_limit INTEGER NOT NULL CHECK (day_limit BETWEEN 1 AND 100),
  minute_limit INTEGER NOT NULL CHECK (minute_limit BETWEEN 1 AND 100),
  byte_limit INTEGER NOT NULL CHECK (byte_limit > 0),
  pending INTEGER NOT NULL DEFAULT 0 CHECK (pending IN (0,1)),
  method TEXT NOT NULL CHECK (method IN ('GET','POST')),
  request_hash TEXT,
  PRIMARY KEY (account, day_utc, policy_id, ordinal),
  CHECK ((method='GET' AND request_hash IS NULL) OR
         (method='POST' AND request_hash IS NOT NULL AND length(request_hash)=64))
);
CREATE TABLE IF NOT EXISTS provider_account_hold (
  account TEXT PRIMARY KEY NOT NULL,
  retry_ms INTEGER NOT NULL CHECK (retry_ms >= 0)
);
