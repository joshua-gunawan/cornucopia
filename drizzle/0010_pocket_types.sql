ALTER TABLE budgets ADD COLUMN type TEXT NOT NULL DEFAULT 'unassigned'
  CHECK (type IN ('needs', 'wants', 'savings', 'unassigned'));
--> statement-breakpoint
UPDATE budgets
SET type = CASE
  WHEN lower(trim(name)) IN ('daily expense', 'groceries', 'rent', 'utilities', 'transport', 'car expense', 'laundry') THEN 'needs'
  WHEN lower(trim(name)) IN ('wants', 'hangout') THEN 'wants'
  WHEN lower(trim(name)) = 'savings & investment' THEN 'savings'
  ELSE 'unassigned'
END;
