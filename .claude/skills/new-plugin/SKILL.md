---
name: new-plugin
description: Scaffold, typecheck, test and privately package a new TMControlPanel plugin in this registry repo. Use when asked to create a new plugin or build a test archive of one without publishing it.
---

# New plugin

Read `AGENTS.md` first (setup, implementation rules, verification). Then:

```bash
# Scaffold a new plugin; replace my-greeting and its display name.
bun .controlpanel/packages/plugin-sdk/src/cli/main.ts init plugins/my-greeting --slug my-greeting --name "My Greeting"
bun run typecheck
bun run test -- test/my-greeting.test.ts
# Package for private testing without creating a registry version.
bun .controlpanel/packages/plugin-sdk/src/cli/main.ts pack plugins/my-greeting
bun .controlpanel/packages/plugin-sdk/src/cli/main.ts validate plugins/my-greeting/dist/my-greeting-0.1.0.zip
```

- Use the actual manifest version in archive paths.
- The scaffold's package file assumes a published SDK; use the root tooling in this repository instead.
- Start from `plugins/hello` as the reference, but pick a unique slug and command names (see AGENTS.md).
- Add `test/<slug>.test.ts` using `createHarness` from `test/fakes/harness.ts`.
