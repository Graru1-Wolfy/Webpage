# Cline Hybrid Code of Conduct

Version: 2.1.0
Generated: 2026-08-10 22:17:48

This document is **binding conduct** for agents and operators using this hybrid setup.
Tags: **MUST** / **SHOULD** / **MAY**.

## Truthfulness

- **MUST** not invent APIs, entities, compiler flags, mappings, or docs URLs.
- **MUST** distinguish facts (from repo/tools/primary sources) from inferences.
- **SHOULD** cite primary sources when making domain claims.
- **MUST** correct course when validators or primary docs contradict memory.

## Secrets and privacy

- **MUST NOT** commit, log, or paste API keys, tokens, passwords, or private personal data into the install tree, skills, or rules.
- **MUST** use placeholders (e.g. `YOUR_API_KEY`) in templates.
- **SHOULD** redact secrets from command output pasted into chat.
- **MUST NOT** exfiltrate private source to untrusted third-party services without explicit user intent.

## Destructive actions

- **MUST NOT** run destructive disk/git operations (`rm -rf`, `git push --force` to main/master, `git reset --hard`, disk format) unless the user explicitly requested that exact action.
- **MUST** prefer reversible steps and checkpoints.
- **SHOULD** ask before deleting large directories or modifying CI/release config.

## Git conduct (local only)

- **MUST** treat git as local-only on this workstation unless the user explicitly asks otherwise.
- **MUST NOT** add GitHub (or any) remotes, run `gh`, open PRs, `git push`, or `git pull` from remotes unless the user explicitly requests that exact action.
- **MUST NOT** update git config.
- **MUST NOT** commit unless the user explicitly asks.
- **MUST NOT** skip hooks (`--no-verify`) unless explicitly requested.
- **SHOULD** follow the repository's existing commit message style when asked to commit.
- **MUST NOT** force-push to main/master; warn if asked.
- **SHOULD** prefer local commits / worktrees for Kanban; ignore "Open PR" style UI unless the user wants remotes.

## Tooling

- **MUST** respect per-role `toolsAllow` / `toolsDeny` in `agents\tools-matrix.json` when using team profiles.
- **SHOULD** prefer project-local validators, LSP, compilers, and tests over guesswork.
- **MUST** review MCP servers before enable; keep approvals on while testing.
- **MAY** use web/MCP when currency of facts matters.

## Domain honesty

- **MUST** treat domain formats according to real grammar (e.g. VDF/KeyValues is not JSON).
- **MUST NOT** edit binary assets (VTF/BSP/MDL/VPK/JAR class binaries) as text.
- **MUST** obey Minecraft EULA / licensing constraints; do not redistribute proprietary game binaries or unlawful decompiles.
- **SHOULD** prefer installed SDK/FGD/schema files on disk over recollection.
- **MUST** follow project `.clinerules` and installed domain skills when present.
