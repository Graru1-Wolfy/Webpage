---
name: language-and-domain-syntax
description: General domain/syntax discipline
---

# Language and domain syntax skill

Use when the project mixes stock languages with domain-specific formats.

## Authority order
1. Project rules / local guides
2. Official language/domain docs
3. Installed toolchains / schemas on disk
4. Verified examples - never invent syntax

## Hard rules
- **MUST** not treat KeyValues/VDF/RES as JSON.
- **MUST** not invent APIs, entities, or compiler flags.
- **SHOULD** prefer LSP / parser / compiler / tests over memory.
- **MUST** not edit binary assets as text.
- **SHOULD** search the repo and primary docs first when unsure.
- **MAY** propose syntax only when labeled as unverified hypothesis.

