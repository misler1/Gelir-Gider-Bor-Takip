BEGIN;

CREATE TABLE IF NOT EXISTS scenarios (
  id serial PRIMARY KEY,
  name text NOT NULL CONSTRAINT scenarios_name_unique UNIQUE,
  start text NOT NULL
);

ALTER TABLE incomes ADD COLUMN IF NOT EXISTS scenario_id integer REFERENCES scenarios(id);
ALTER TABLE income_entries ADD COLUMN IF NOT EXISTS scenario_id integer REFERENCES scenarios(id);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS scenario_id integer REFERENCES scenarios(id);
ALTER TABLE expense_entries ADD COLUMN IF NOT EXISTS scenario_id integer REFERENCES scenarios(id);
ALTER TABLE banks ADD COLUMN IF NOT EXISTS scenario_id integer REFERENCES scenarios(id);

CREATE INDEX IF NOT EXISTS incomes_scenario_idx ON incomes (scenario_id);
CREATE INDEX IF NOT EXISTS income_entries_scenario_idx ON income_entries (scenario_id);
CREATE INDEX IF NOT EXISTS expenses_scenario_idx ON expenses (scenario_id);
CREATE INDEX IF NOT EXISTS expense_entries_scenario_idx ON expense_entries (scenario_id);
CREATE INDEX IF NOT EXISTS banks_scenario_idx ON banks (scenario_id);

COMMIT;
