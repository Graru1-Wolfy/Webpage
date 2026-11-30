# Third-party notices

Jump HUB is MIT-licensed application code. The following third-party services,
APIs, libraries, and assets are used at runtime or referenced by the product.
Their trademarks, content, and terms remain with their respective owners.

## APIs & network services

| Service | Use in Jump HUB | Link |
|---------|-----------------|------|
| **Tempus Network** (`tempus2.xyz`) | Live servers, maps, ranks, player stats (`/api/v0`) | https://tempus2.xyz/ |
| **Tempus Plaza** (`tempusplaza.com` / `api.tempusplaza.com`) | Map backgrounds; catalog/records via Jump HUB Plaza relay | https://tempusplaza.com/ |
| **Jump HUB Plaza relay** (Cloudflare Worker `tf2-hub-plaza-relay`) | Proxies Plaza maps + player records for github.io / localhost CORS | `relay/` in this repo |
| **YouTube** | Embedded WR videos (iframe) when a video ID is available | https://www.youtube.com/ |
| **Steam** | `steam://connect/…` join links for Tempus servers | https://store.steampowered.com/ |

Jump HUB does not host Tempus, Plaza, or YouTube content. Requests go from the user’s browser to those parties (see [PRIVACY.md](PRIVACY.md)).

## UI libraries & fonts

| Asset | Version / notes | License / source |
|-------|-----------------|------------------|
| **CodeMirror** | 5.65.16 (CDN: cdnjs) — CFG editor | MIT — https://codemirror.net/ · https://cdnjs.cloudflare.com/ajax/libs/codemirror/ |
| **Syne** | Titles (`--font-title` / `--display`) | SIL OFL — https://fonts.google.com/ |
| **DM Sans** | Subtitles (`--font-subtitle`) | SIL OFL — https://fonts.google.com/ |
| **Source Sans 3** | Body (`--font-body` / `--font`) | SIL OFL — https://fonts.google.com/ |
| **system-ui stack** | Inputs / info (`--font-input` / `--font-info`) | Platform fonts (not bundled) |

## Images & curated catalogs

| Source | Use | Link |
|--------|-----|------|
| **tf2huds / static.tf2huds.dev** | HUD preview images linked from `data/huds.json` | https://tf2huds.dev/ (image CDN: `static.tf2huds.dev`) |
| Local `data/*.json` | Bounce seed setups, HUD catalog metadata | Bundled with this repo |
| **Fancy BCheck / SUthrey** (bjorn-martinsson) | Full LIS bounce DB: decoder ported into `src/features/tools/bounce/lis-db.js`; height shards (`*.bin.gz`) fetched on demand from GitHub Pages (not vendored). MIT. | https://github.com/bjorn-martinsson/Fancy-BCheck · https://bjorn-martinsson.github.io/Fancy-BCheck/ |
| **Jump Encyclopedia by ShadowOfLight** | Community spreadsheet imported into `data/jump-encyclopedia/` (maps, links, mapping refs, strats, guides), CFG Library seed packs (`ency_*` in `cfg-dict.js`), and bounce max-height rows in `data/bounce-setups.json`. Jump HUB does **not** claim ownership of the sheet. | https://docs.google.com/spreadsheets/d/1kL76rEPL2AtMSu5RWI2VtW5ZJ2QIQx61BNowdfN-09M/edit |

### Jump Encyclopedia tabs imported

| gid | Tab | Destination |
|-----|-----|-------------|
| `671956588` | Soldier maps | `data/jump-encyclopedia/soldier-maps.json` |
| `1504140439` | Demo maps | `data/jump-encyclopedia/demo-maps.json` |
| `982896412` | Binds | CFG Library seeds (`ency_*` packs) |
| `2030585531` | Commands | CFG Library seeds (`ency_mapcfg`, `ency_performance`, …) |
| `1599783353` | Guides | `data/jump-encyclopedia/guides.json` + `ency_on_screen_text` pack |
| `1264642306` | Links | `data/jump-encyclopedia/links.json` → Resources (merged at runtime) |
| `1992112621` | Strats/info | `data/jump-encyclopedia/strats.json` + `max-heights.json` → Bounce setups |
| `2009737900` | Mapping | `data/jump-encyclopedia/mapping-links.json` → Resources |
| `1615695601` | Maps | Pointer only (`tempusplaza.com/maps`) — Plaza already listed in Resources |

## Community tools linked (not bundled)

Jump HUB links out to community tools for convenience; they are not shipped as part of this codebase:

- Fancy BCheck — https://bjorn-martinsson.github.io/Fancy-BCheck/ (LIS DB also loaded at runtime into Tools → Bounce)
- TF2Simulator and other Resources / Learn destinations listed in the app

## Documentation referenced (not bundled)

| Source | Use | Link |
|--------|-----|------|
| **mastercomfig TF2 docs** | Primary structured source for the CFG Reference API taxonomy and curated cvar/command coverage (`src/cfg/data/dict.js`). Site linked in-app; automated fetch may return HTTP 403. | https://docs.comfig.app/latest/tf2/ |
| **mastercomfig Windows cvarlist** | Descriptions / defaults / cheat flags for many Reference entries; linked from command help | https://docs.comfig.app/latest/tf2/cvarlist_win/ |
| **mastercomfig string commands** | Client string commands (menus, taunt, build, spectate, …) in the CFG dictionary | https://docs.comfig.app/latest/tf2/strcmds/ |
| **mastercomfig GitHub docs tree** | **Fetch mirror used for rebuild** when docs.comfig.app blocked automated clients (`docs/tf2/cvarlist_win.md`, `strcmds.md` on `develop`) | https://github.com/mastercomfig/mastercomfig/tree/develop/docs/tf2 |
| **Valve Developer Wiki — TF2 console commands** | Live page re-tried; still **Anubis-blocked** (“Making sure you're not a bot!”). Linked for attribution. | https://developer.valvesoftware.com/wiki/List_of_Team_Fortress_2_console_commands_and_variables |
| **Valve Wiki Wayback snapshot** | **Used for description enrichment** only (2024-12-28 archive). Not a live scrape of developer.valvesoftware.com. | https://web.archive.org/web/20241228153933/https://developer.valvesoftware.com/wiki/List_of_Team_Fortress_2_console_commands_and_variables |
| **TF2 Wiki — Scripting** | Linked from CFG command help | https://wiki.teamfortress.com/wiki/Scripting |
| **TF2 Wiki — Console commands** | Linked from CFG command help | https://wiki.teamfortress.com/wiki/Console_commands |
| **jarconfig** (JarateKing) | Curated scripting patterns, conventions, and help-topic links in the CFG dictionary. Jump HUB does **not** ship jarconfig files or claim ownership of that project. | https://github.com/JarateKing/jarconfig · docs: https://github.com/JarateKing/jarconfig/tree/master/docs · MIT License |
| **Source SDK 2013** (`ValveSoftware/source-sdk-2013`) | ConVar flag conventions for CFG lint (notably `FCVAR_CHEAT` → requires `sv_cheats`) from `src/public/tier1/iconvar.h`. Not bundled; used as reference for rule logic only. | https://github.com/ValveSoftware/source-sdk-2013/tree/master/src · https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/public/tier1/iconvar.h |
| **TF2 source tree mirror** (`OthmanAba/TeamFortress2` `tf2_src`) | Structural context for engine/game layout when designing lint categories (not used as a live cvar dump). | https://github.com/OthmanAba/TeamFortress2/tree/master/tf2_src |
| **mastercomfig networking / quick fixes docs** | Grounding for interp misuse lint (`interp-zero`, `interp-very-low`) — do not undervalue `cl_interp`; prefer snapshot_buffer modules. | https://docs.comfig.app/latest/next_steps/quick_fixes/ · https://docs.comfig.app/latest/customization/modules/ |

## Attribution note

Tempus map/player data displayed in the Network and Tools views is © Tempus Network (or respective contributors), used via their public API for an unofficial client. Map backgrounds and Plaza video metadata are from Tempus Plaza. HUD screenshots are loaded from the URLs recorded in `data/huds.json`.

The CFG Reference dictionary is a **curated subset** (categories + submenus) oriented to jump/TF2 CFG editing — not a full engine cvar dump. It was rebuilt from **mastercomfig** documentation (cvarlist + string commands), fetched via the **GitHub docs mirror** when docs.comfig.app returned 403 to automated fetch. The live Valve Developer Wiki TF2 console-command list remains Anubis-blocked; a **Wayback Machine** snapshot was used only to fill thin/missing help strings. Jump/Tempus server commands and Library alias templates are community-curated and are not Valve official. Scripting conventions linked from the CFG tool are adapted from **jarconfig** documentation by JarateKing (MIT). jarconfig remains a separate project; see its repository and license for terms.

**Jump Encyclopedia** CFG packs (`ency_*` seeds), map rating lists, strats, and Resource link merges are community content from ShadowOfLight’s public spreadsheet — attributed in-app (Resources, Bounce chrome, footer) and in the table above. They are not Valve official.

CFG **lint rules** (`src/cfg/lang/lint-rules.js`) are logic-driven from that curated dictionary plus Source/`FCVAR_CHEAT` conventions (source-sdk-2013 `iconvar.h`), TF2 exec/path norms, and documented mastercomfig interp guidance. They do **not** claim a live scrape of the Valve Developer Wiki, nor a full dump of `tf2_src` / Source SDK command tables.
