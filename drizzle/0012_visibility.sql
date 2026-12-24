ALTER TABLE budgets ADD COLUMN archived_at INTEGER;
--> statement-breakpoint
CREATE TABLE hidden_holdings (
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  platform TEXT NOT NULL,
  PRIMARY KEY(owner,name,platform)
);
