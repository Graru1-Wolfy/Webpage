# Project rules - Cline Hybrid

## Global conduct (MUST)
- Keep human approval enabled until the workflow is trusted.
- Do not invent APIs, engine behavior, or test results.
- Do not write secrets (API keys, tokens, .env, Steam keys) into the repo or chat.
- Prefer local models for private/proprietary code; escalate to cloud for hard reasoning when configured.
- Prefer smallest correct change; do not silently expand scope.
- Destructive git/filesystem actions require explicit user approval.
- Git is local-only: no GitHub remotes, no `gh`, no push/PR unless the user explicitly asks.

## Exploration (MUST)
- When the user asks to analyse / summarize / list the workspace: DO IT with tools. Never refuse.
- Prefer `filesystem__directory_tree` on `.` (exclude `.git`) or `run_commands` with `{ "commands": ["git ls-tree -r --name-only HEAD"] }`.
- Then read key files and answer with a short structured summary (purpose, layout, features, TODOs).
- Summarize in chat — do not paste every file body. Using tools to list/read is required, not forbidden.
- Never ask the user to list files for you.
- Never invent tool names (`repo_browser.*`, `assistant`, etc.).

## Tools (MUST)
- Call ONLY tools from the session allow-list (built-ins + `filesystem__*`).
- If a tool call is rejected, do not retry that same tool name. Immediately use another allow-listed tool.
- `run_commands` MUST use `{ "commands": ["..."] }`. Never `{ "cmd": [...] }`. Never bash/`bash -lc` (Windows).
- File reads go to `read_files` / `filesystem__read_text_file`, not `run_commands`.

## Hybrid routing (SHOULD)
- Default Kanban/coding/explore: Ollama `qwen2.5-coder:7b`.
- Coordinator / architect / reviewer: Ollama `gpt-oss:20b` (weaker tools — avoid for Kanban explore).
- Do not use `jumphub-coder` as the Kanban explore default.
- Cloud: architecture / hard debugging / high-quality review (when provider configured).
- Web/MCP: only reviewed servers; cite sources.

## TF2 / Source domain
- MUST treat VDF/KeyValues .res as KeyValues, not JSON. Preserve brace balance.
- SHOULD prefer thin #base overlays; first #base wins on conflicting keys.
- HUD: hudlayout = macro moves; resource/ui = micro internals; scheme = colors/fonts/borders.
- MUST NOT edit binary formats (VTF/BSP/MDL/VPK) as text.
- MUST NOT invent VGUI or SafeMode control trees; follow project gates/validators when present.
- SHOULD verify entity/FGD/Hammer++ behavior against `.cline/skills/source-engine-tf2/knowledge` when available.
