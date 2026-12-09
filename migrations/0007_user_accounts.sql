BEGIN;

ALTER TABLE app_access ADD COLUMN IF NOT EXISTS email text;
CREATE UNIQUE INDEX IF NOT EXISTS app_access_email_unique ON app_access (email);
CREATE SEQUENCE IF NOT EXISTS app_access_id_seq OWNED BY app_access.id;
ALTER TABLE app_access ALTER COLUMN id SET DEFAULT nextval('app_access_id_seq');
SELECT setval('app_access_id_seq', GREATEST(COALESCE(max(id), 1), 1), count(*) > 0) FROM app_access;

ALTER TABLE app_sessions ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES app_access(id);
DELETE FROM app_sessions WHERE owner_id IS NULL;
ALTER TABLE app_sessions ALTER COLUMN owner_id SET NOT NULL;

ALTER TABLE scenarios ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES app_access(id);
ALTER TABLE scenarios DROP CONSTRAINT IF EXISTS scenarios_name_unique;
CREATE UNIQUE INDEX IF NOT EXISTS scenarios_owner_name_unique ON scenarios (owner_id, name);
ALTER TABLE incomes ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES app_access(id);
ALTER TABLE income_entries ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES app_access(id);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES app_access(id);
ALTER TABLE expense_entries ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES app_access(id);
ALTER TABLE banks ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES app_access(id);
CREATE INDEX IF NOT EXISTS incomes_owner_idx ON incomes (owner_id);
CREATE INDEX IF NOT EXISTS income_entries_owner_idx ON income_entries (owner_id);
CREATE INDEX IF NOT EXISTS expenses_owner_idx ON expenses (owner_id);
CREATE INDEX IF NOT EXISTS expense_entries_owner_idx ON expense_entries (owner_id);
CREATE INDEX IF NOT EXISTS banks_owner_idx ON banks (owner_id);

COMMIT;
