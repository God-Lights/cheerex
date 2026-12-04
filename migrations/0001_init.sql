CREATE TABLE players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  sport TEXT NOT NULL DEFAULT '야구',
  position TEXT NOT NULL DEFAULT '',
  back_number TEXT NOT NULL DEFAULT '',
  bats_throws TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  photo_key TEXT NOT NULL,
  photo_credit TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id INTEGER NOT NULL REFERENCES players(id),
  from_team TEXT NOT NULL,
  to_team TEXT NOT NULL,
  type TEXT NOT NULL,
  transfer_date TEXT NOT NULL,
  closes_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX transfers_closes ON transfers(closes_at);
CREATE INDEX transfers_player ON transfers(player_id);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transfer_id INTEGER NOT NULL REFERENCES transfers(id),
  user_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  body TEXT NOT NULL,
  recommend_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden', 'deleted')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX comments_transfer ON comments(transfer_id, status, created_at);

CREATE TABLE recommendations (
  comment_id INTEGER NOT NULL REFERENCES comments(id),
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE reports (
  comment_id INTEGER NOT NULL REFERENCES comments(id),
  user_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  PRIMARY KEY (comment_id, user_id)
);
