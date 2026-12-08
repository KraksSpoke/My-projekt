CREATE TABLE IF NOT EXISTS reminders (endpoint TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS reminders_at ON reminders (at);
CREATE INDEX IF NOT EXISTS reminders_endpoint ON reminders (endpoint);
