---
name: release-plugin
description: Prepare a TMControlPanel plugin registry release (version bump, build --publish, check, site) or publish wiki pages. Use when asked to release, publish, bump or package a plugin version, or to update or publish the wiki.
---

# Releasing plugins

Published versions are immutable. Changes to packaged source, templates, manifest
or docs require a new semantic version. Never overwrite old archives, recalculate
old descriptors to hide a mismatch, or delete historical versions.

When preparing a registry release, set the new manifest version, then run:

```bash
bun run build --publish --plugins=my-greeting
bun run check
bun run site
```

Select only changed slugs (comma-separated if needed). `--publish` creates local
`versions/<version>.json` and `<slug>-<version>.zip`; it does not publish the remote
marketplace. Include those artifacts alongside source, tests and plugin README
changes. Keep `dist/`, `_site/`, `.controlpanel` and `node_modules` out of commits.
Merging to `main` publishes the marketplace through GitHub Pages.

Private uploads cannot use reserved first-party slugs. Test first-party changes
through the local registry (`bun run dev`) and the panel's Update flow, following
`wiki/Developing-and-Testing.md` and `wiki/Getting-Started.md`.

## Wiki

Wiki source lives in `wiki/`. Add new pages to `wiki/Home.md`, `wiki/_Sidebar.md`
and the README's developer guide. `bun run wiki:publish` pushes those pages to the
separate GitHub wiki repository; it is a remote publication, not a preview, so only
run it when asked.
