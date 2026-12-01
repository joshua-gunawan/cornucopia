ALTER TABLE assets ADD COLUMN dep_end TEXT;
--> statement-breakpoint
ALTER TABLE assets ADD COLUMN residual REAL NOT NULL DEFAULT 0;
