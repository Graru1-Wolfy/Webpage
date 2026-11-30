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

`/` Home · `/network` (Tempus \| Jump Academy \| Jump Fortress) · `/learn` · `/mechanics` · `/resources` · `/tools` · `/tools/bounce` · `/tools/recommend` · `/tools/huds` · `/tools/community` · `/cfg` · `/privacy`

Tempus sub-tabs: `/network?tab=maps` · `/network?tab=ranks` · `/network?tab=servers`

Legacy hashes (`#cfg`, `#network`, `#maps`, …) and old multi-page URLs (`maps.html`, `ranks.html`, …) redirect into these routes.

## Deploy (GitHub Pages)

Workflow: `.github/workflows/deploy-pages.yml` builds the Vite SPA and deploys `dist/`.

1. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**
2. Push to `main` (or run the workflow manually)
3. Site URL: `https://graru1-wolfy.github.io/Webpage/`

Do not serve the repo root as Pages — raw `index.html` is a Vite shell and stays blank without the build.

## Data

Static JSON under `public/data/` (bounce setups, HUDs, encyclopedia, `academy-servers.json`, `jumpfortress-events.json`). Tempus/Plaza are live browser APIs.

Root `data/`, `css/`, and `js/` are leftovers from the previous static TF2 Hub; they are not part of the published SPA artifact.

## Design

See `.cursor/rules/jump-hub-*.mdc` and `docs/CONTEXT.md`. Tokens in `src/styles/tokens.css`.

## Affiliation

Not affiliated with Valve, Tempus, Jump Academy, or Jump Fortress. See `PRIVACY.md` and `THIRD_PARTY.md`.
