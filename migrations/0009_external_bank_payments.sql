BEGIN;

ALTER TABLE banks ADD COLUMN IF NOT EXISTS paid_externally boolean NOT NULL DEFAULT false;
ALTER TABLE banks ADD COLUMN IF NOT EXISTS external_payoff_day date;

CREATE TABLE IF NOT EXISTS external_bank_payments (
  bank_id integer NOT NULL REFERENCES banks(id) ON DELETE CASCADE,
  request_id text NOT NULL,
  amount text NOT NULL,
  paid_on date NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS external_bank_payments_request_idx ON external_bank_payments (bank_id, request_id);

COMMIT;
