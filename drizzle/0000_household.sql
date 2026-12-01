CREATE TABLE budgets(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, scope TEXT NOT NULL CHECK(scope IN ('personal','shared')));
--> statement-breakpoint
CREATE TABLE limits_by_cycle(budget_id TEXT NOT NULL REFERENCES budgets(id), start TEXT NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY(budget_id,start));
--> statement-breakpoint
CREATE TABLE expenses(id TEXT PRIMARY KEY, owner TEXT NOT NULL, budget_id TEXT NOT NULL REFERENCES budgets(id), amount INTEGER NOT NULL, category TEXT NOT NULL, note TEXT NOT NULL, day TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX expenses_cycle ON expenses(day,budget_id);
--> statement-breakpoint
CREATE TABLE assets(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, platform TEXT NOT NULL, kind TEXT NOT NULL, classification TEXT NOT NULL, currency TEXT NOT NULL, quantity REAL NOT NULL, price REAL NOT NULL, fx REAL NOT NULL, day TEXT NOT NULL, UNIQUE(owner,name,platform,day));
--> statement-breakpoint
CREATE TABLE suggestions(id TEXT PRIMARY KEY, owner TEXT NOT NULL, note TEXT NOT NULL, amount INTEGER NOT NULL, day TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending');
