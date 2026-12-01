# Jump HUB

Unofficial TF2 jump hub — maps catalog, Points/to-do, and live servers (Tempus, Jump Academy, Jump Fortress).

Published: **https://graru1-wolfy.github.io/Webpage/**

Backup of the pre-rebuild tree: branch `main-backup_b01`.

## Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:8080/

## Routes

- `/` — landing + Tempus profile
- `/maps` — catalog, filters, Points tool
- `/servers` — Tempus · `?net=academy` · `?net=jumpfortress`
- `/privacy`

## Layout

```text
src/
  app/         router + shell
  pages/       thin route pages
  features/    profile, maps, servers
  data/        tempus, plaza, points
  shared/      filters, ranks, storage, helpers
  styles/
relay/         Plaza CORS Worker
scripts/       check_relay.mjs
```

## Deploy

GitHub Actions → Pages (`.github/workflows/deploy-pages.yml`).

## Data

- Tempus API — catalog, servers, ranks, player stats, live rosters
- Plaza relay — tags, finishes, climb cutoffs, Academy status via GameTracker
- `public/data/academy-servers.json`, `public/data/jumpfortress-events.json`

## Affiliation

Not affiliated with Valve, Tempus, Jump Academy, Jump Fortress, or GameTracker.
