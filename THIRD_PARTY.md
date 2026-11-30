# Third-party notices

Jump HUB is MIT-licensed application code. The following third-party services,
APIs, libraries, and assets are used at runtime or referenced by the product.
Their trademarks, content, and terms remain with their respective owners.

## APIs & network services

| Service | Use in Jump HUB | Link |
|---------|-----------------|------|
| **Tempus Network** (`tempus2.xyz`) | Live servers, maps, ranks, player stats (`/api/v0`) | https://tempus2.xyz/ |
| **Tempus Plaza** (`tempusplaza.com` / `api.tempusplaza.com`) | Map backgrounds; catalog/records via Jump HUB Plaza relay | https://tempusplaza.com/ |
| **Jump HUB Plaza relay** (Cloudflare Worker `tf2-hub-plaza-relay`) | Proxies Plaza maps + player records; live Jump Academy status via GameTracker | `relay/` in this repo |
| **GameTracker** (`gametracker.com`) | Live Jump Academy map / players / roster (HTML server pages, via relay) | https://www.gametracker.com/ |
| **YouTube** | Embedded WR videos (iframe) when a video ID is available | https://www.youtube.com/ |
| **Steam** | `steam://connect/…` join links for Tempus / Academy servers | https://store.steampowered.com/ |
| **Jump Academy** | Community jump servers (listed under Servers → Academy) | Community Discord / Steam group |
| **Jump Fortress** | Curated events (`public/data/jumpfortress-events.json`) | Community Discord |

Jump HUB does not host Tempus, Plaza, or YouTube content. Requests go from the user’s browser to those parties (see [PRIVACY.md](PRIVACY.md)).

## UI libraries & fonts

| Asset | Version / notes | License / source |
|-------|-----------------|------------------|
| **React** / **React DOM** | SPA UI | MIT — https://react.dev/ |
| **React Router** | Client routing | MIT — https://reactrouter.com/ |
| **Syne** | Titles (`--font-title` / `--display`) | SIL OFL — https://fonts.google.com/ |
| **DM Sans** | Subtitles (`--font-subtitle`) | SIL OFL — https://fonts.google.com/ |
| **Source Sans 3** | Body (`--font-body` / `--font`) | SIL OFL — https://fonts.google.com/ |
| **system-ui stack** | Inputs / info (`--font-input` / `--font-info`) | Platform fonts (not bundled) |

## Attribution note

Tempus map/player data displayed in Maps and Servers is © Tempus Network (or respective contributors), used via their public API for an unofficial client. Map backgrounds and Plaza video metadata are from Tempus Plaza.
