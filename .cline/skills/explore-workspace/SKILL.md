---
name: explore-workspace
description: Explore JumpHUB with allow-listed Cline + local filesystem MCP tools on Windows.
---

# Explore workspace (Kanban / Windows)

## Allowed tools (exact names)
`skills`, `read_files`, `search_codebase`, `run_commands`, `fetch_web_content`, `editor`,  
`filesystem__directory_tree`, `filesystem__list_directory`, `filesystem__list_directory_with_sizes`,  
`filesystem__read_file`, `filesystem__read_text_file`, `filesystem__read_multiple_files`,  
`filesystem__search_files`, `filesystem__get_file_info`, `filesystem__list_allowed_directories`

## Forbidden
Never call: `assistant`, `repo_browser`, `repo_browser.*`, `print_tree`, or any name not listed above.  
If rejected once, switch tools immediately.

## Preferred sequence
1. `filesystem__directory_tree` (or `filesystem__list_directory`)
2. `filesystem__read_text_file` / `read_files` on:
   - `README.md`
   - `package.json`
   - `docs/CONTEXT.md`
   - `src/main.tsx`
3. `search_codebase` or `filesystem__search_files` for `TODO`
4. Write a short summary: purpose, features, optionals, TODOs

## run_commands (only if MCP filesystem fails)
Shape must be exactly:
```json
{ "commands": ["git ls-tree -r --name-only HEAD"] }
```
Never `cmd`. Never `bash`.
