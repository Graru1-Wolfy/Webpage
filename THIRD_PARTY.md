# Third-party services — Jump HUB

| Service | Role in Jump HUB |
|---------|------------------|
| Tempus (`tempus2.xyz`) | Map catalog, servers, ranks, player search/stats, live server status |
| Tempus Plaza (`api.tempusplaza.com`, `tempusplaza.com`) | Map tags, finishes, group cutoffs, backgrounds (via relay / CDN) |
| Cloudflare Workers | Hosts the Plaza relay (`relay/`) |
| GameTracker | Jump Academy live map/players (fetched by the relay) |
| YouTube | Optional WR video embeds |
| Google Fonts | UI fonts |
| Steam | Local connect URLs (`steam://`) |

Jump HUB authors ship static files (GitHub Pages). Controllers for the services above are those organizations under their own terms.
