-- Original release years, one row per artist + cleaned album title.
-- year is NULL when we looked and found nothing usable, so we don't keep asking.
CREATE TABLE album_years (
  key TEXT PRIMARY KEY,
  year INTEGER,
  checked_at INTEGER NOT NULL
);

-- Short-lived copies of Last.fm responses.
CREATE TABLE lastfm_cache (
  key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX lastfm_cache_expires ON lastfm_cache (expires_at);
