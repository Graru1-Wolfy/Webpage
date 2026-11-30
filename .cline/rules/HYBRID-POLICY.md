# Cline Hybrid Operating Policy

Version: 2.1.0
Generated: 2026-08-10 22:17:48

This is guidance for you and for Cline rules/skills. It does **not** automatically
route models inside Cline - configure providers in Cline's UI/CLI. Use `agents\`
role profiles with Cline subagents/teams when available.

Companion documents:
- `policy\CODE-OF-CONDUCT.md` - behavioral / safety conduct (MUST)
- `agents\tools-matrix.json` - per-role toolsAllow / toolsDeny

## Policy versioning

- Installer policy version: **2.1.0**
- Skill manifests and `hybrid-config.json` should record the same `policyVersion`.
- When rules conflict, follow **Conflict resolution** below.

## Conflict resolution

1. **User explicit instruction** for the current task wins over defaults.
2. **Project `.clinerules` / domain skills** override generic hybrid defaults for that domain.
3. **CODE-OF-CONDUCT.md MUST** rules override convenience and speed.
4. **This policy SHOULD** rules guide routing when nothing more specific applies.
5. If still ambiguous: ask the user; do not invent authority.

## MUST / SHOULD / MAY

- **MUST** - required; violating is a policy failure.
- **SHOULD** - strong default; deviate only with a stated reason.
- **MAY** - optional / situational.

## Routing intent

### LOCAL (Ollama / LM Studio) - SHOULD
- Routine coding and refactors
- Codebase exploration
- Private source analysis
- Repetitive implementation

### CLOUD - SHOULD for hard problems
- Difficult reasoning
- Architecture decisions
- Hard debugging
- High-quality synthesis / review

### WEB / MCP - MAY when facts must be current
- Current documentation and APIs
- Recent releases
- External research / fact checks
- Prefer primary sources over random blogs

## Agent roles (portable profiles)

- Coordinator - delegates work
- Architect - planning
- Coder - implementation (prefer local coding model)
- Researcher - web/MCP
- Reviewer - diffs / quality
- Tester - commands / tests
- Documentation - docs generation

See `agents\*.json` and `agents\tools-matrix.json`.

## Cost conduct

- **SHOULD** prefer local / inexpensive models for routine edits.
- **SHOULD** escalate to cloud only when local quality is insufficient or the task is architecture/review-critical.
- **MUST** avoid redundant multi-agent fan-out for trivial tasks.
- **MAY** use secondary local models for light reasoning when cloud is unavailable.
- Track rough cost awareness: fewer tool loops, smaller context dumps, targeted searches.

## Stop conditions

Stop and return control to the user when:
1. Approvals are required for destructive or irreversible actions.
2. Secrets, credentials, or private personal data would need to be pasted or committed.
3. Domain authority is missing (no FGD/SDK/docs) and guessing would invent APIs/syntax.
4. Tests/validators fail repeatedly without a new hypothesis.
5. The user asks to stop, revert, or change direction.
6. Team `stopConditions` in `agents\team.json` are met.

## Verification checklist

Before claiming done:
- [ ] Changes match the requested scope (no drive-by refactors)
- [ ] Domain formats treated correctly (KV != JSON, binaries not text-edited)
- [ ] Project validators / typecheck / compile / in-game checks run when applicable
- [ ] No secrets written into the install tree or repo
- [ ] Primary sources consulted when inventing would be tempting
- [ ] Conduct rules in CODE-OF-CONDUCT.md respected

## MCP conduct

- **MUST** review third-party MCP servers before enabling.
- **MUST NOT** place real API keys into committed templates; use placeholders.
- **SHOULD** keep tool approvals on while testing new MCP servers.
- **MAY** use research templates under `research\` after review (Exa, etc.).

## Kanban conduct

- **SHOULD** use Kanban/worktrees for parallel agent tasks when installed.
- **MUST** avoid overlapping writes to the same files across worktrees without coordination.
- **SHOULD** checkpoint / commit locally before large multi-agent changes.
- **MUST** keep Kanban/git local-only (no GitHub remote, no PR, no push) unless the user explicitly asks.

## TF2 knowledge packs

When TF2 paths are configured, optional FGD/knowledge indexing may populate
`skills\source-engine-tf2\knowledge\`. Prefer indexed FGDs and installed SDK files
over memory. See installer feature `tf2KnowledgePack`.

## Safety

1. Keep human approval enabled until the workflow is trusted. (**MUST** initially)
2. Prefer Plan mode for research and architecture. (**SHOULD**)
3. Commit or checkpoint before large agent changes. (**SHOULD**)
4. Do not paste API keys into this install tree. (**MUST**)
5. Review third-party MCP servers before enabling them. (**MUST**)
