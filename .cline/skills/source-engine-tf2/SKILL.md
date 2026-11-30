---
name: source-engine-tf2
description: TF2 / Source Engine / HUD / Hammer domain skill
---

# Source Engine / TF2 skill

Use this skill when editing Team Fortress 2, Source Engine, Hammer/Hammer++, HUD, VScript, or related assets.

## Authority order (do not invent engine behavior)

1. Project rules / local guides in the repo (if present)
2. Official or well-known HUD/Source references (comfig HUD docs, Flame HUD guide, JarateKing TF2-Hud-Reference, BaseHud USAGE, Hypnootize defaults)
3. Installed game/SDK/FGD files on disk (and `knowledge/` FGD index when present)
4. Verified primary docs - never guess VGUI, netprops, or entity I/O

## Formats - treat correctly

| Format | Kind | Notes |
|--------|------|-------|
| VDF / KeyValues / `.res` | Text KV | **Not JSON**. Brace balance matters; typos can crash TF2. |
| VMT | Text material | Paths + shader params |
| VMF | Map source | Hammer text format |
| FGD | Entity defs | Prefer installed SDK/Hammer++ FGDs over memory |
| QC / SMD / DMX | Model compile pipeline | |
| VScript / Squirrel | Scripts | Verify against TF2 VScript surface |
| CFG | Console scripts | |
| VTF / BSP / MDL / VPK | **Binary** | Do not edit as text |

## HUD-specific rules

- `scripts/hudlayout.res` = **macro** panel positions (health/ammo/meters...).
- `resource/ui/*.res` = **micro** layout inside a panel.
- Scheme/colors/fonts: prefer split scheme files over dumping a giant clientscheme.
- Positioning is **640x480-based** (`c` / `r` / `cs` / `rs`).
- `*_minmode` variants exist for `cl_hud_minmode`.
- Stubborn panels: park with `xpos/ypos 9999` and/or `wide/tall 0` when `visible 0` is unreliable.
- `#base`: paths relative to the including file; **first `#base` wins** on conflicts.
- Prefer thin overlays; avoid fat-editing stock `base/*` for cosmetics.
- Matchmaking PLAY / Find a Game: use real `FindAGameButton` + `find_game` paths - do not invent GameMenu-only proxies.
- Avoid unsafe `CCvar*` / match-history panels in SafeMode boot trees (null deref crash class).

## Validation mindset

Skill guides reasoning. For correctness, prefer:

Skill + docs -> LSP/validator/compiler -> in-game / automated checks.

## Hard rules

- **MUST** not invent VGUI control behavior.
- **MUST** not treat VDF as JSON.
- **MUST** not rewrite binary assets as text.
- **SHOULD** prefer primary sources and installed FGDs over "I recall...".
- **SHOULD** expect a full TF2 restart after scheme/font changes; otherwise `hud_reloadscheme` may suffice.
- **MAY** use indexed knowledge pack FGDs under this skill's `knowledge/` folder when present.

