---
name: explore-workspace
description: How to explore this repo with the tools available in Cline Kanban sessions.
---

# Explore workspace (Kanban / local Ollama)

## Allowed tools
`skills`, `read_files`, `search_codebase`, `run_commands`, `fetch_web_content`, `apply_patch`

## Do this first
1. `run_commands`: `git ls-tree -r --name-only HEAD` (file list)
2. `read_files`: `README.md`, `package.json`, `docs/CONTEXT.md`, `src/main.tsx` (or closest equivalents)
3. `search_codebase`: only for a specific symbol/feature name
4. Summarize purpose, main features, and planned/TODO items from those sources

## Never
- Invent tool names not in the allow-list
- Retry a rejected tool call
- Dump every file into the chat
- Ask the user to paste a file tree
