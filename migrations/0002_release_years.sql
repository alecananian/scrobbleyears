-- Release years for every album in MusicBrainz, built from its data dump by
-- scripts/build-release-years.ts. Read-only for the site: album_years still holds what
-- live lookups find, and wins when it has a year.
CREATE TABLE release_years (
  key TEXT PRIMARY KEY,
  year INTEGER NOT NULL
) WITHOUT ROWID;
