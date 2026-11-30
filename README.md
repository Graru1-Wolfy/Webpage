# Jump HUB

Unofficial TF2 jump hub — maps catalog, recommendations, and live servers (Tempus, Jump Academy, Jump Fortress).

Published: **https://graru1-wolfy.github.io/Webpage/**

## Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:8080/

## Routes (live product)

- `/` — landing + Tempus profile
- `/maps` — catalog + recommend
- `/servers` — Tempus servers/ranks · `?net=academy` · `?net=jumpfortress`
- `/privacy`

Learn, Tools, Bounce, CFG, HUDs are **parked** (see [docs/TODO-parked.md](docs/TODO-parked.md)); old URLs redirect away.

## Deploy

GitHub Actions → Pages (`.github/workflows/deploy-pages.yml`). Source must be **GitHub Actions**, not branch root.

## Data

- Tempus API for catalog, servers, ranks, recommend
- Optional Plaza relay (`relay/`) for tags — may be blocked by NoScript unless `confusion-quartz.workers.dev` is allowed
- Static JSON under `public/data/` for Academy / Jump Fortress listings

## Affiliation

Not affiliated with Valve, Tempus, Jump Academy, or Jump Fortress.
