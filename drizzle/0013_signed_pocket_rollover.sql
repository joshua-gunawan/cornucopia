CREATE TABLE pocket_rules_new (
  budget_id TEXT NOT NULL REFERENCES budgets(id),
  start TEXT NOT NULL,
  rollover INTEGER NOT NULL CHECK(rollover IN (0,1,2)),
  PRIMARY KEY(budget_id,start)
);
--> statement-breakpoint
INSERT INTO pocket_rules_new(budget_id,start,rollover)
SELECT budget_id,start,rollover FROM pocket_rules;
--> statement-breakpoint
DROP TABLE pocket_rules;
--> statement-breakpoint
ALTER TABLE pocket_rules_new RENAME TO pocket_rules;
