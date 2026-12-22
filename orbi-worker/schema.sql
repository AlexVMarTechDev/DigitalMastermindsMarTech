-- Hermi conversation logs and analytics (Cloudflare D1).
-- Apply with: npx wrangler d1 execute orbi --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  last_at TEXT NOT NULL,
  landing_page TEXT,
  country TEXT,
  user_agent TEXT,
  ip_hash TEXT,
  turns INTEGER NOT NULL DEFAULT 0,
  vertical TEXT,
  tier TEXT,
  lead_contact_id TEXT,
  fit_score INTEGER
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  page TEXT,
  stop_reason TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cache_read_tokens INTEGER
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  detail TEXT
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages (session_id);
CREATE INDEX IF NOT EXISTS idx_events_session ON events (session_id);
CREATE INDEX IF NOT EXISTS idx_sessions_last ON sessions (last_at);
CREATE INDEX IF NOT EXISTS idx_sessions_vertical ON sessions (vertical);
