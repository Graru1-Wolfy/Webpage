# Privacy — Jump HUB

Jump HUB is a **client-side** web app. There is **no Jump HUB account server**. This note is for transparency about what stays in the browser and what third parties your browser may contact.

## What stays in your browser (`localStorage`)

| Key | Purpose |
|-----|---------|
| `jumphub.profile.playerId` | Saved Tempus player ID for profile / Points |

Clearing local data (Privacy page) removes that key and any leftover `jumphub.*` / `jumphub-*` keys from older builds on this origin.

These values never leave your device *because of Jump HUB* unless your browser syncs site storage (browser vendor feature).

## What is sent to third parties

When you use Maps, Servers, or profile lookup, **your browser** may request:

| Party | Typical data | Why |
|-------|----------------|-----|
| **Tempus API** (`tempus2.xyz`) | Public API paths (servers, maps, ranks, player search/stats). Your IP and HTTP metadata go to Tempus. | Live jump network data |
| **Jump HUB Plaza relay** (`*.workers.dev`) | Tempus player ID (POST) for records/ranks; public map/course/bonus catalogs; group-time cutoffs; Jump Academy host list for GameTracker status. | CORS-safe Plaza + Academy live status |
| **GameTracker** | Contacted **by the relay** for Jump Academy server pages. | Academy map/players/roster |
| **Tempus Plaza** | Contacted **by the relay** for catalogs/records; browser may load map backgrounds from `tempusplaza.com`. | Tags, finishes, backgrounds |
| **YouTube** | Embed/watch when a WR video is opened | Video playback |
| **Google Fonts** | Font assets | UI fonts |
| **Steam client** | Local `steam://` connect when you click Join | Join servers |

Jump HUB does not set its own analytics cookies. Embedded third parties may use their own tech under their policies.

## Plaza relay

Plaza’s API blocks most browser Origins. The Worker allows `https://graru1-wolfy.github.io` and local `http://localhost` / `127.0.0.1`. It does not store player lookups (no KV/D1/cache bindings). Source: `relay/` in this repository.

## Your controls

- **Clear profile** — Home profile card → Clear  
- **Clear all local Jump HUB data** — Privacy page → “Clear local Jump HUB data”  
- **Browser controls** — clear site data for this origin anytime  

## Affiliation

Unofficial community toolkit — not affiliated with Valve, Tempus, Jump Academy, Jump Fortress, or GameTracker.
