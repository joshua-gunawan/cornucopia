ALTER TABLE expenses ADD COLUMN spending_type TEXT NOT NULL DEFAULT 'unclassified'
  CHECK (spending_type IN ('unclassified', 'regular', 'one-off'));
--> statement-breakpoint
ALTER TABLE assets ADD COLUMN acquired_day TEXT;
