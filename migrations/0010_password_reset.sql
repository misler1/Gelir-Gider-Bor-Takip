BEGIN;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  owner_id integer PRIMARY KEY REFERENCES app_access(id),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

COMMIT;
