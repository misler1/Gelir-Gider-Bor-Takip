BEGIN;

CREATE TABLE IF NOT EXISTS credit_cards (
  id serial PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES app_access(id),
  scenario_id integer REFERENCES scenarios(id),
  name text NOT NULL,
  bank text NOT NULL,
  last_four text,
  card_limit bigint CHECK (card_limit > 0),
  closing_day integer NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  due_day integer NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  interest_rate text,
  late_rate text
);
CREATE INDEX IF NOT EXISTS credit_cards_scope_idx ON credit_cards (owner_id, scenario_id);

CREATE TABLE IF NOT EXISTS card_activity (
  id serial PRIMARY KEY,
  card_id integer NOT NULL REFERENCES credit_cards(id),
  kind text NOT NULL CHECK (kind IN ('purchase', 'payment')),
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  cents bigint NOT NULL CHECK (cents > 0),
  day date NOT NULL,
  closes_on date NOT NULL,
  due_on date NOT NULL CHECK (due_on > closes_on),
  request_id text,
  CHECK (kind <> 'purchase' OR day <= closes_on)
);
CREATE INDEX IF NOT EXISTS card_activity_card_idx ON card_activity (card_id, closes_on);
CREATE UNIQUE INDEX IF NOT EXISTS card_activity_request_idx ON card_activity (card_id, request_id);

COMMIT;
