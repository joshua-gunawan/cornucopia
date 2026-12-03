CREATE TABLE shared_contributions (
  owner TEXT NOT NULL,
  budget_id TEXT NOT NULL REFERENCES budgets(id),
  start TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  PRIMARY KEY (budget_id,start,owner)
);
--> statement-breakpoint
CREATE TABLE budget_order (
  owner TEXT NOT NULL,
  scope TEXT NOT NULL,
  pockets TEXT NOT NULL,
  PRIMARY KEY (owner,scope)
);
