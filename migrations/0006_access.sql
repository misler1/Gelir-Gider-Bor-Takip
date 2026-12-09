BEGIN;

CREATE TABLE IF NOT EXISTS app_access (
  id integer PRIMARY KEY,
  password_hash text NOT NULL,
  pin_hash text NOT NULL,
  password_failures integer NOT NULL DEFAULT 0,
  password_window timestamptz,
  pin_failures integer NOT NULL DEFAULT 0,
  pin_window timestamptz
);

CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  scenarios_until timestamptz
);

COMMIT;
