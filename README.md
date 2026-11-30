# Jump HUB

Unofficial TF2 rocket & sticky jump hub — Tempus, Jump Academy Network, Jump Fortress, bounce tools, CFG editor, learn tracks, and map recommendations.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:8080/

| Script | Purpose |
|--------|---------|
| `npm run dev` | Vite dev server (:8080) |
| `npm run build` | Production `dist/` |
| `npm run preview` | Preview build |
| `npm test` | Vitest (Plaza points + bounce scoring) |

## Routes

`/` Home · `/network` (Tempus \| Academy \| Jump Fortress) · `/learn` · `/mechanics` · `/resources` · `/tools` · `/tools/bounce` · `/tools/recommend` · `/tools/huds` · `/tools/community` · `/cfg` · `/privacy`

Legacy hashes (`#cfg`, `#network`, …) redirect to paths.

## Data

Static JSON under `public/data/` (bounce setups, HUDs, encyclopedia, `academy-servers.json`, `jumpfortress-events.json`). Tempus/Plaza are live browser APIs.

## Design

See `.cursor/rules/jump-hub-*.mdc` and `docs/CONTEXT.md`. Tokens in `src/styles/tokens.css`.

## Affiliation

Not affiliated with Valve, Tempus, Jump Academy, or Jump Fortress. See `PRIVACY.md` and `THIRD_PARTY.md`.
