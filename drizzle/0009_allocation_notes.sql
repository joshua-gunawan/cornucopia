CREATE TABLE allocation_notes (
  owner TEXT NOT NULL,
  start TEXT NOT NULL,
  budget_id TEXT NOT NULL REFERENCES budgets(id),
  note TEXT NOT NULL CHECK(length(note) <= 500),
  PRIMARY KEY(owner,start,budget_id)
);
