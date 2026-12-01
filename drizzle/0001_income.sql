CREATE TABLE income_entries (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('personal','shared')),
  start TEXT NOT NULL,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0)
);
--> statement-breakpoint
CREATE INDEX income_cycle ON income_entries(start,scope,owner);
