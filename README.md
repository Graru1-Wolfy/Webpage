# Jump HUB

Unofficial TF2 rocket & sticky jump hub — Tempus, Jump Academy Network, Jump Fortress, bounce tools, CFG editor, learn tracks, and map recommendations.

Published from this repo as GitHub Pages: **https://graru1-wolfy.github.io/Webpage/**

## Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:8080/

| Script | Purpose |
|--------|---------|
| `npm run dev` | Vite dev server (:8080) |
| `npm run build` | Production `dist/` (set `GITHUB_PAGES=true` for `/Webpage/` base) |
| `npm run preview` | Preview build |
| `npm test` | Vitest (Plaza points + bounce scoring) |

## Routes

Primary nav: `/maps` · `/servers` · `/learn` · `/tools`

Also:

- `/` minimal landing (CTAs + profile)
- `/servers?tab=ranks`
- `/learn#paths` · `/learn#mechanics` · `/learn#resources` · `/learn#communities`
- `/tools/bounce` · `/tools/recommend` · `/tools/huds` · `/tools/community`
- `/cfg` (from Tools)
- `/privacy`

Legacy `/mechanics`, `/resources`, `/network` redirect into Learn anchors. Old `maps.html` etc. redirect into SPA routes.

## Deploy (GitHub Pages)

Workflow: `.github/workflows/deploy-pages.yml` builds the Vite SPA and deploys `dist/`.

1. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**
2. Push to `main` (or run the workflow manually)
3. Site URL: `https://graru1-wolfy.github.io/Webpage/`

## Data

Static JSON under `public/data/` (bounce setups, HUDs, encyclopedia, `academy-servers.json`, `jumpfortress-events.json`). Tempus is live; Plaza catalog/records go through the Cloudflare relay in `relay/`.

## Design

See `.cursor/rules/jump-hub-*.mdc` and `docs/CONTEXT.md`. Tokens in `src/styles/tokens.css`.

## Affiliation

Not affiliated with Valve, Tempus, Jump Academy, or Jump Fortress. See `PRIVACY.md` and `THIRD_PARTY.md`.
