# Privacy — Jump HUB

Jump HUB is a **client-side** web app. There is **no Jump HUB account server** and no Jump HUB backend that stores your profile. This note is written for EU-oriented transparency (GDPR-relevant processing by *other* parties you contact from the browser).

## What stays in your browser (`localStorage`)

| Key | Purpose |
|-----|---------|
| `jumphub.profile.playerId` | Saved Tempus player ID for the Home / Maps profile card |
| `jumphub.mapTags` | Your map tags (export/import available on Maps) |
| `jumphub-bounce-prefs-v3` (and legacy `…-v2`) | Bounce tool preference ranking |
| `jumphub-bounce-filters-v1` | Bounce tool filter UI state |
| `jumphub-rec-rank-target-v1` | Recommend rank-target mode (next / custom #) |
| `jumphub-rec-challenge-v1` | Recommend rank-challenge checklist (map names + done flags) |
| `jumphub.cfg.vfs.v1` | CFG tool in-browser virtual file tree |

These values never leave your device *because of Jump HUB* unless **you** export them (e.g. map tags JSON) or your browser syncs storage (browser vendor feature).

## What is sent to third parties

When you use Maps, Servers, profile lookup, or related features, **your browser** may request:

| Party | Typical data | Why |
|-------|----------------|-----|
| **Tempus API** (`tempus2.xyz`) | Public API paths (servers, maps, ranks, player search/stats). Your IP and standard HTTP metadata go to Tempus. If you set a profile, Jump HUB fetches that player’s public Tempus stats. | Live jump network data |
| **Jump HUB Plaza relay** (`tf2-hub-plaza-relay.*.workers.dev`) | Tempus player ID (POST body) for records/ranks; empty body for the public maps catalog. Cloudflare Workers processes the request and fetches Plaza server-side. | CORS-safe Plaza maps + completions |
| **Tempus Plaza** (`api.tempusplaza.com`, `tempusplaza.com`) | Contacted **by the relay** (not directly by the browser for catalog/records). Browser may still load map background images from `tempusplaza.com`. | Map catalog, WR metadata, backgrounds |
| **YouTube** | Embed/watch requests for WR video IDs | Video playback |
| **Google Fonts / cdnjs** | Font and CodeMirror asset requests | UI fonts & CFG editor |
| **tf2huds CDN** | Image URLs for HUD previews | Tools → HUDs |
| **Fancy BCheck** (`bjorn-martinsson.github.io`) | Height shard downloads (`*.bin.gz`) when you search a floor height in Tools → Bounce | Full LIS bounce DB |
| **Steam client** | Local `steam://` connect URLs when you click Join | Join Tempus / Academy servers |

Jump Academy and Tempus **roster** details on Servers are **not** queried from your browser. A scheduled GitHub Action runs Steam **A2S_INFO** + **A2S_PLAYER** (same protocol as the in-game server browser) and publishes `public/data/jump-academy.json` and `public/data/tempus-a2s.json`. Tempus live map/player counts still come from the Tempus API; A2S adds expandable player names and password flags.

Jump HUB does not set its own analytics cookies. Embedded YouTube and other third-party sites may set their own cookies or use similar tech under **their** policies.

## Plaza relay

Plaza’s API blocks most browser Origins. Jump HUB uses a small Cloudflare Worker (`tf2-hub-plaza-relay` on `confusion-quartz.workers.dev`) that allows `https://graru1-wolfy.github.io` and local `http://localhost` / `127.0.0.1`. The worker does not store player lookups (no KV/D1/cache bindings). Source: `relay/` in this repository.

The **map catalog itself loads from Tempus** without the relay. The relay only enriches Plaza gameplay tags. Browser extensions such as **NoScript** often block `*.workers.dev`; allow `confusion-quartz.workers.dev` if you want those tags.

## Your controls

- **Clear profile** — Home profile card → Clear  
- **Clear all local Jump HUB data** — Privacy page → “Clear local Jump HUB data”  
- **Export / import map tags** — Maps  
- **Browser controls** — clear site data for this origin anytime  

## Controllers

For data processed by Tempus, Plaza, Cloudflare (relay host), YouTube, Google Fonts, cdnjs, Fancy BCheck (GitHub Pages), or Steam, those organizations are independent controllers (or processors under their terms). Jump HUB authors only ship static files you host or open locally.

## Commercial / company publishing

If you publish Jump HUB as a legal entity in the EU/EEA, add an **Impressum / imprint**, a contact address, and a formal privacy notice naming the controller — do not invent company details in this file.
