BEGIN;

ALTER TABLE incomes ADD COLUMN IF NOT EXISTS label text, ADD COLUMN IF NOT EXISTS rules jsonb;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS label text, ADD COLUMN IF NOT EXISTS rules jsonb;
ALTER TABLE income_entries ADD COLUMN IF NOT EXISTS settled_amount text, ADD COLUMN IF NOT EXISTS advance_deduction text;
ALTER TABLE expense_entries ADD COLUMN IF NOT EXISTS settled_amount text;

COMMIT;
