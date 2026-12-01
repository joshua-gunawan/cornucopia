CREATE TABLE expenses_new(id TEXT PRIMARY KEY, owner TEXT NOT NULL, budget_id TEXT REFERENCES budgets(id), amount INTEGER NOT NULL, category TEXT NOT NULL, note TEXT NOT NULL, day TEXT NOT NULL);
--> statement-breakpoint
INSERT INTO expenses_new SELECT id,owner,budget_id,amount,category,note,day FROM expenses;
--> statement-breakpoint
DROP TABLE expenses;
--> statement-breakpoint
ALTER TABLE expenses_new RENAME TO expenses;
--> statement-breakpoint
CREATE INDEX expenses_cycle ON expenses(day,budget_id);
--> statement-breakpoint
ALTER TABLE income_entries ADD COLUMN income_type TEXT;
