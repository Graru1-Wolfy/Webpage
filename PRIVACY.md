# Privacy — Jump HUB

Jump HUB is a **client-side** web app. There is **no Jump HUB account server** and no Jump HUB backend that stores your profile. This note is written for EU-oriented transparency (GDPR-relevant processing by *other* parties you contact from the browser).

## What stays in your browser (`localStorage`)

| Key | Purpose |
|-----|---------|
| `jumphub.profile.playerId` | Saved Tempus player ID for the Home / Maps profile card |
| `jumphub.mapTags` | Your map tags (export/import available in Network → Maps) |
| `jumphub-bounce-prefs-v3` (and legacy `…-v2`) | Bounce tool preference ranking |
| `jumphub-bounce-filters-v1` | Bounce tool filter UI state |
| `jumphub-rec-rank-target-v1` | Recommend rank-target mode (next / custom #) |
| `jumphub-rec-challenge-v1` | Recommend rank-challenge checklist (map names + done flags) |
| `jumphub.cfg.vfs.v1` | CFG tool in-browser virtual file tree |

These values never leave your device *because of Jump HUB* unless **you** export them (e.g. map tags JSON) or your browser syncs storage (browser vendor feature).

## What is sent to third parties

When you use Network, profile lookup, map videos, or related features, **your browser** may request:

| Party | Typical data | Why |
|-------|----------------|-----|
| **Tempus API** (`tempus2.xyz`) | Public API paths (servers, maps, ranks, player search/stats). Your IP and standard HTTP metadata go to Tempus. If you set a profile, Jump HUB fetches that player’s public Tempus stats. | Live jump network data |
| **Tempus Plaza** (`api.tempusplaza.com`, `tempusplaza.com`) | Map ID / map name for WR video metadata and background images; Tempus player ID for `all-records` completions (recommender / map “Your times”) | WR embeds, map cards, completion status |
| **corsproxy.io** | Full Plaza API URL as a query parameter when a direct Plaza fetch fails (CORS). The proxy operator can see that request. | Browser CORS workaround only |
| **YouTube** | Embed/watch requests for WR video IDs | Video playback |
| **Google Fonts / cdnjs** | Font and CodeMirror asset requests | UI fonts & CFG editor |
| **tf2huds CDN** | Image URLs for HUD previews | Tools → HUDs |
| **Fancy BCheck** (`bjorn-martinsson.github.io`) | Height shard downloads (`*.bin.gz`) when you search a floor height in Tools → Bounce | Full LIS bounce DB |
| **Steam client** | Local `steam://` connect URLs when you click Join | Join Tempus servers |

Jump HUB does not set its own analytics cookies. Embedded YouTube and other third-party sites may set their own cookies or use similar tech under **their** policies.

## corsproxy.io

Plaza’s API often blocks non-Plaza browser Origins. Jump HUB tries a **direct** fetch first, then falls back to `https://corsproxy.io/?…`. Prefer running Jump HUB from a normal `http(s)` origin (local static server). If you self-host and can proxy Plaza yourself, you can reduce reliance on a public CORS proxy (future hardening).

## Your controls

- **Clear profile** — Home profile card → Clear  
- **Clear all local Jump HUB data** — footer → “Clear local data” (removes known `jumphub*` keys and reloads)  
- **Export / import map tags** — Network → Maps  
- **Browser controls** — clear site data for this origin anytime  

## Controllers

For data processed by Tempus, Plaza, YouTube, corsproxy, Google Fonts, cdnjs, Fancy BCheck (GitHub Pages), or Steam, those organizations are independent controllers (or processors under their terms). Jump HUB authors only ship static files you host or open locally.

## Commercial / company publishing

If you publish Jump HUB as a legal entity in the EU/EEA, add an **Impressum / imprint**, a contact address, and a formal privacy notice naming the controller — do not invent company details in this file.
