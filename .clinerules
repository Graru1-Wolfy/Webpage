# Project rules - Cline Hybrid

## Global conduct (MUST)
- Keep human approval enabled until the workflow is trusted.
- Do not invent APIs, engine behavior, or test results.
- Do not write secrets (API keys, tokens, .env, Steam keys) into the repo or chat.
- Prefer local models for private/proprietary code; escalate to cloud for hard reasoning when configured.
- Prefer smallest correct change; do not silently expand scope.
- Destructive git/filesystem actions require explicit user approval.
- Git is local-only: no GitHub remotes, no `gh`, no push/PR unless the user explicitly asks.
- Use real Cline tools; never fake tool calls as JSON text.

## Hybrid routing (SHOULD)
- Local coder/tester: Ollama `gpt-oss:20b` (tools).
- Fast local helper: Ollama `qwen2.5-coder:7b`.
- Cloud: architecture / hard debugging / high-quality review (when provider configured).
- Web/MCP: only reviewed servers; cite sources.
- Team board: `cline --kanban` or ClineHybrid.cmd -> Kanban when useful for multi-task work.

## TF2 / Source domain
- MUST treat VDF/KeyValues .res as KeyValues, not JSON. Preserve brace balance.
- SHOULD prefer thin #base overlays; first #base wins on conflicting keys.
- HUD: hudlayout = macro moves; resource/ui = micro internals; scheme = colors/fonts/borders.
- MUST NOT edit binary formats (VTF/BSP/MDL/VPK) as text.
- MUST NOT invent VGUI or SafeMode control trees; follow project gates/validators when present.
- SHOULD verify entity/FGD/Hammer++ behavior against `.cline/skills/source-engine-tf2/knowledge` when available.

## Team usage (CLI)
- Start with: cline --team-name cline-hybrid -i -P ollama -m gpt-oss:20b -c "D:\_TOOLS_\CURSOR_DISP\JumpHUB"
- Or in TUI: /team <task>
- Kanban: cline --kanban
