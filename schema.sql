CREATE TABLE IF NOT EXISTS genrank_snapshot (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  payload TEXT,
  fetched_at INTEGER NOT NULL DEFAULT 0,
  lease_until INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  last_failure INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
INSERT OR IGNORE INTO genrank_snapshot (id) VALUES (1);
