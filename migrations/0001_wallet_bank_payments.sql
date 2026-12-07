BEGIN;

ALTER TABLE income_entries ADD COLUMN IF NOT EXISTS settled_at timestamp;
ALTER TABLE expense_entries
  ADD COLUMN IF NOT EXISTS settled_at timestamp,
  ADD COLUMN IF NOT EXISTS bank_id integer,
  ADD COLUMN IF NOT EXISTS bank_payment_key text;
CREATE UNIQUE INDEX IF NOT EXISTS expense_entries_bank_payment_key_unique
  ON expense_entries (bank_payment_key);

ALTER TABLE banks
  ADD COLUMN IF NOT EXISTS balance_day date,
  ADD COLUMN IF NOT EXISTS next_payment_day date,
  ADD COLUMN IF NOT EXISTS unpaid_charges text NOT NULL DEFAULT '0';

UPDATE income_entries SET settled_at = LEAST(date, now() AT TIME ZONE 'UTC')
WHERE is_received AND settled_at IS NULL;
UPDATE expense_entries SET settled_at = LEAST(date, now() AT TIME ZONE 'UTC')
WHERE is_paid AND settled_at IS NULL;
UPDATE banks SET balance_day = (now() AT TIME ZONE 'Europe/Istanbul')::date
WHERE balance_day IS NULL;

COMMIT;
