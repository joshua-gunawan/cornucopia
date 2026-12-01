CREATE TABLE pocket_rules(budget_id TEXT NOT NULL REFERENCES budgets(id), start TEXT NOT NULL, rollover INTEGER NOT NULL CHECK(rollover IN (0,1)), PRIMARY KEY(budget_id,start));
--> statement-breakpoint
CREATE TABLE pocket_adjustments(id TEXT PRIMARY KEY, budget_id TEXT NOT NULL REFERENCES budgets(id), day TEXT NOT NULL, actual INTEGER NOT NULL, delta INTEGER NOT NULL, owner TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX pocket_adjustments_by_day ON pocket_adjustments(budget_id,day);
--> statement-breakpoint
CREATE INDEX pocket_expenses_by_day ON expenses(budget_id,day);
