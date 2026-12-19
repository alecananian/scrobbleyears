# Scrobble Years

Estimates a "listening age" from a Last.fm profile, in the spirit of Spotify Wrapped, and shows how it got there.

## How it works

1. Read the person's top 200 albums for the chosen period from Last.fm.
2. Find each album's **original** release year, so a 2024 remaster of a 1977 album counts as 1977. Holiday albums and compilations are set aside.
3. For late-career albums, use the artist's heyday instead of the release year (see below).
4. Compare the mix with a typical Last.fm listener's over the same period (see below).
5. Score every five-year span by `share × log2(share ÷ typical share)`. A span has to be both a real part of the listening and unusually large to win. Plays are square-rooted so one album on repeat can't decide the result. When overlapping spans score within 5% of each other, the one with more plays wins.
6. Assume the person was 18 in the middle of the winning span, and work out their age today.

The scoring is in [shared/age.ts](shared/age.ts), with its settings at the top.

### Artist heydays

Playing a 2026 Deftones album doesn't make someone 20. When an artist was clearly biggest in one stretch of years, that stretch is their heyday, and their much later albums use its middle year instead of the release year. All of these must be true:

- One ten-year stretch holds at least 60% of the artist's Last.fm plays.
- The album came out at least ten years after that stretch ended.
- At least 75% of the artist's plays are for albums ten or more years older than it.

Other artists are left alone, including anyone outside the 3,000 most popular. The report names the albums it moved and has a button to use release dates only. The rule is in [shared/eras.ts](shared/eras.ts), and the results are in `data/artist-eras.json`.

### Scrobble Years by year

All-time reports also chart the listening age for every calendar year since the person joined Last.fm. Each year is worked out like a normal report. Years are left blank when fewer than half the plays could be dated, or when the winning span has fewer than 30 plays.

### Comparing two people

`/rappzula/vs/JoshuaOliver` puts two people side by side for this year. Add a range for any other period, such as `/rappzula/vs/JoshuaOliver/2025`. With `/all-time` it compares their whole histories instead, leading with the last year they were the same age, or the year they came closest. Shared albums come from each person's top 200, ranked by whoever plays them less.

The Compare button suggests the person's Last.fm friends first (from `/api/friends`, saved for 6 hours), and typing narrows the list. Any other username can still be typed in.

### The typical listener

Everyone plays a lot of new music, so a span only means something next to what other people play. `data/typical.json` holds the average release-year mix of about 300 real listeners, for this year, last year and all time. Other years use the nearest one, moved to fit.

Listeners come from a random walk through public friend lists, adjusted so that people with many friends aren't picked more often. Their usernames are deleted once the averages are worked out. People with no Last.fm friends can't be reached this way, so they aren't represented.

### How this differs from Spotify

Spotify compares people with listeners their own age. Last.fm doesn't provide usable ages, so this compares with listeners of all ages. Spotify assumes people were 16–21 when the music came out; this uses 18, near the middle of that range.

## Run it locally

Needs Node 24 or later and a [Last.fm API key](https://www.last.fm/api/account/create).

1. Copy `.env.example` to `.env.local` and add your key.
2. `npm install`
3. `npm run db:local` creates the local database and preloads release years.
4. `npm run dev`

`npm test` runs the unit tests.

## Deploy to Cloudflare

It runs as one Worker that serves the site and the API, with a D1 database and a Durable Object.

1. `npx wrangler login`
2. `npx wrangler d1 create listening-age`, then put the printed `database_id` in `wrangler.jsonc`.
3. `APP_CONTACT` in `wrangler.jsonc` is `https://scrobbleyears.com`, which MusicBrainz uses to identify the app. Change it if the site moves. The share images print `scrobbleyears.com` too and the share text (`SITE` in `src/shareText.ts`).
4. `npm run db:remote`
5. `npm run deploy`
6. `npx wrangler secret put LASTFM_API_KEY`

The worker serves scrobbleyears.com and www.scrobbleyears.com through the `routes` in `wrangler.jsonc`. Each deploy attaches them. The domain must be on the same Cloudflare account, with no other DNS records on either name.

### Deploying automatically

`.github/workflows/deploy.yml` deploys every merge to `main`. It runs the tests and the build, applies any new database migrations, and then deploys the worker. It loads `data/seed.sql` only when the database has no release years yet, when that file changed, or when run by hand with "Reload the release years" ticked.

Before the first run:

1. Do steps 2 and 3 above and commit the real `database_id`. D1 ids aren't secret. The workflow stops with a message while the placeholder is still there.
2. Create a Cloudflare API token from the "Edit Cloudflare Workers" template. Add Account → D1 → Edit, and include scrobbleyears.com under Zone Resources so it can attach the domain.
3. Add the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, under Settings → Secrets and variables → Actions.
4. Set the Last.fm key once with step 6 above, or add `LASTFM_API_KEY` as a repository secret so every deploy keeps it up to date.

The job runs in a GitHub environment called `production`. To require approval before each deploy, add reviewers to that environment.

## Release years

Last.fm doesn't provide release dates, so they come from [MusicBrainz](https://musicbrainz.org). Most come from its free data download, loaded into the `release_years` table, so they're instant. Albums missing from it are looked up live, at the one request a second MusicBrainz allows. All live lookups go through a single Durable Object that enforces this, and every answer is saved in the `album_years` table.

### Loading the MusicBrainz download

This needs the Workers Paid plan: the table has about 5.5 million rows, and the free plan allows 100,000 database writes a day.

1. Download `release-group.tar.xz` (about 1 GB) from the newest folder in [the JSON dumps](https://data.metabrainz.org/pub/musicbrainz/data/json-dumps/).
2. `node --max-old-space-size=8192 scripts/build-release-years.ts path/to/release-group.tar.xz` writes `data/.release-years.sql`. It takes about four minutes.
3. `npx wrangler d1 execute listening-age --remote --file data/.release-years.sql` loads it. Use `--local` for your local copy.

Every row is replaced, so it's safe to run again. Every month or two keeps new albums current; live lookups cover them in between.

These files ship with the app:

- `data/seed.sql`: release years to preload into D1
- `data/artist-eras.json`: artists' heydays
- `data/typical.json`: the typical listener

To refresh them, run `npm run refresh-data`. It takes several hours but can be stopped and restarted. Once a year, in December, is plenty.

Both Last.fm's API and MusicBrainz's free API are for non-commercial use.
