# Project rules - Cline Hybrid

## Global conduct (MUST)
- Keep human approval enabled until the workflow is trusted.
- Do not invent APIs, engine behavior, or test results.
- Do not write secrets (API keys, tokens, .env, Steam keys) into the repo or chat.
- Prefer local models for private/proprietary code; escalate to cloud for hard reasoning when configured.
- Prefer smallest correct change; do not silently expand scope.
- Destructive git/filesystem actions require explicit user approval.
- Git is local-only: no GitHub remotes, no `gh`, no push/PR unless the user explicitly asks.

## Tools (MUST)
- Call ONLY tools from the session allow-list. Typical allow-list: `skills`, `read_files`, `search_codebase`, `run_commands`, `fetch_web_content`, `apply_patch`.
- If a tool call is rejected, do not retry that same tool name. Immediately use another allow-listed tool.
- First exploration step for structure: `run_commands` with `git ls-tree -r --name-only HEAD` (or `dir` / `Get-ChildItem` on Windows).
- Then `search_codebase` for symbols, then `read_files` on a few key paths (`README.md`, `package.json`, `src/main.tsx`, `docs/CONTEXT.md`).
- Never invent tool names. Never dump the entire repo into chat. Never ask the user to list files for you.

## Hybrid routing (SHOULD)
- Default Kanban/coding on CPU: Ollama `qwen2.5-coder:7b` (faster, more reliable tool use).
- Harder reasoning when needed: Ollama `gpt-oss:20b`.
- Cloud: architecture / hard debugging / high-quality review (when provider configured).
- Web/MCP: only reviewed servers; cite sources.

## TF2 / Source domain
- MUST treat VDF/KeyValues .res as KeyValues, not JSON. Preserve brace balance.
- SHOULD prefer thin #base overlays; first #base wins on conflicting keys.
- HUD: hudlayout = macro moves; resource/ui = micro internals; scheme = colors/fonts/borders.
- MUST NOT edit binary formats (VTF/BSP/MDL/VPK) as text.
- MUST NOT invent VGUI or SafeMode control trees; follow project gates/validators when present.
- SHOULD verify entity/FGD/Hammer++ behavior against `.cline/skills/source-engine-tf2/knowledge` when available.
