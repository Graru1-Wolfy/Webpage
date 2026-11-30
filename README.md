# Jump HUB

Unofficial TF2 jump hub — maps catalog, Points/to-do, and live servers (Tempus, Jump Academy, Jump Fortress).

Published: **https://graru1-wolfy.github.io/Webpage/**

## Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:8080/

## Routes

- `/` — landing + Tempus profile
- `/maps` — catalog, filters, Points tool
- `/servers` — Tempus servers/ranks · `?net=academy` · `?net=jumpfortress`
- `/privacy`

## Deploy

GitHub Actions → Pages (`.github/workflows/deploy-pages.yml`). Source must be **GitHub Actions**, not branch root.

## Data

- Tempus API for catalog, servers, ranks, player stats and live server rosters (browser → `tempus2.xyz` `statusList`)
- Plaza relay (`relay/`) for map tags, finishes, and climb cutoffs
- Jump Academy: curated seed directory only (`public/data/academy-servers.json`) — no public live status API
- Jump Fortress: curated events in `public/data/jumpfortress-events.json`

## Affiliation

Not affiliated with Valve, Tempus, Jump Academy, or Jump Fortress.
