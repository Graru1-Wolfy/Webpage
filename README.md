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

- Tempus API for catalog, servers, ranks, player stats (browser → `tempus2.xyz`)
- Plaza relay (`relay/`) for map tags, finishes, climb cutoffs, and **Tempus server rosters** (`GET /servers/tempus`, Worker cron ~every 10 minutes from Tempus `statusList` into KV)
- Jump Academy rosters: Steam **A2S** snapshots in `public/data/jump-academy.json` (GitHub Actions — Workers cannot send UDP)
- Pages fallback for Tempus rosters: `public/data/tempus-a2s.json` (HTTP statusList copy from the same refresh workflow)
- Jump Fortress: curated events in `public/data/jumpfortress-events.json`

## Affiliation

Not affiliated with Valve, Tempus, Jump Academy, or Jump Fortress.
