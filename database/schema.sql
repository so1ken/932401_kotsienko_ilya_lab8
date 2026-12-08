CREATE TABLE IF NOT EXISTS habits (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  name      TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  streak    INTEGER NOT NULL DEFAULT 0 CHECK (streak >= 0),
  last_date TEXT
);

CREATE TABLE IF NOT EXISTS habit_logs (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  date     TEXT    NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  UNIQUE (habit_id, date)
);
