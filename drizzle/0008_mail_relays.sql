CREATE TABLE mail_relays (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  mailbox TEXT NOT NULL,
  label TEXT NOT NULL,
  secret_hash TEXT NOT NULL,
  UNIQUE(mailbox,label)
);
--> statement-breakpoint
CREATE INDEX mail_relays_owner ON mail_relays(owner);
