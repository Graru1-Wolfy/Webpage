---
name: explore-workspace
description: How to explore this repo with the tools available in Cline Kanban sessions on Windows.
---

# Explore workspace (Kanban / Windows / local Ollama)

## Allowed tools
`skills`, `read_files`, `search_codebase`, `run_commands`, `fetch_web_content`, `apply_patch`

## run_commands — correct shape (Windows)
Use the key **`commands`** (array of strings). Never use `cmd`, never use `bash -lc`.

Good:
```json
{ "commands": ["git ls-tree -r --name-only HEAD"] }
```

Also good:
```json
{ "commands": ["git status -sb", "dir"] }
```

Bad (will fail here):
```json
{ "cmd": ["bash", "-lc", "git ls-tree -r --name-only HEAD"] }
```

This workstation is Windows PowerShell. Prefer:
- `git ...`
- `dir`
- `powershell -NoProfile -Command "..."` only if needed

## Do this first for overviews
1. `run_commands` with `{ "commands": ["git ls-tree -r --name-only HEAD"] }`
2. `read_files` on `README.md`, `package.json`, `docs/CONTEXT.md`, `src/main.tsx`
3. `search_codebase` for `TODO`
4. Summarize purpose / features / TODOs

## Never
- Invent tool names
- Retry a rejected tool name
- Call bash / bash -lc
- Dump every file into chat
