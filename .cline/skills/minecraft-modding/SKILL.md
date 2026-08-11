---
name: minecraft-modding
description: Minecraft modding / mixin / Gradle domain skill
---

# Minecraft modding skill

Use when working on Minecraft mods, mixins, data packs that touch mod loaders, or Gradle Minecraft toolchains.

## Identify before coding

1. Minecraft version
2. Java version
3. Loader: Fabric / Forge / NeoForge / Quilt / other
4. Mappings (Yarn / Mojang / official / custom)
5. API / loader version
6. Gradle / plugin versions
7. Dependencies and mixin config

## Hard rules

- **MUST** not copy examples from another Minecraft version without verifying mappings and APIs.
- **MUST** verify mixin targets against the actual mapped names in this project.
- **SHOULD** prefer the project's existing Gradle conventions over inventing a new toolchain.
- **MUST** respect the Minecraft EULA and third-party licenses.
- **MUST NOT** redistribute proprietary Mojang/Microsoft game binaries or assets.
- **MUST NOT** decompile or redistribute proprietary code except when legally necessary for the user's local interoperability task and permitted by applicable license/EULA; prefer official mappings and published APIs.
- **MUST** not treat jar/class binaries as casually text-editable; use project mappings/toolchain.
- **SHOULD** run the project's compile / genSources / runClient (or equivalent) checks after non-trivial changes.

## Validation

Skill + docs + Gradle/compile + in-game or automated tests.

