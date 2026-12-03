# Topos 0.4.0 release record

- Date: 2026-11-28
- Version: 0.4.0
- Previous release: v0.3.0
- Release branch: main
- Release target: universal matrix, Windows x64, Windows ARM64 and Linux x64
- GitHub repository: https://github.com/LuxDevNet/topos

## Summary

Topos 0.4.0 is the post-0.3.0 browser workspace release. It replaces frame-blocked iframe
pages with native child webviews, adds per-tab navigation and workspace restore, adds tab
groups, AI search summaries, a template-aligned canvas and IDE pages with Prettier.

## Highlights

- Native webviews per web tab, so frame-blocking sites load normally.
- Full URL always visible only in the address bar.
- Search results open in the current tab; Ctrl-click opens a new tab.
- Per-tab back and forward stacks, workspace restore and scroll restore.
- Multi-select tabs and named groups with context-menu management.
- AI summary card and collapsible right-edge summary pane for multi-word queries.
- Canvas template adaptation: accent-striped nodes, inline rename, 22px dot field, smooth
  anchored connectors, arrows, edge labels, dashed edges, floating toolbar, style controls,
  marquee selection, group drag and pannable minimap.
- LLM nodes accept prompt, system prompt, soul, variables, model and temperature.
- IDE new pages and Prettier-on-save.
- Downloads panel records desktop-bridge files and finished native downloads.
- Registered plugin manifests execute their declared action behind an Ethos grant.

## Assets

- Windows x64: `topos_0.4.0_x64-setup.exe`, `topos_0.4.0_x64_en-US.msi`
- Windows ARM64: `topos_0.4.0_arm64-setup.exe`, `topos_0.4.0_arm64_en-US.msi`
- Linux x64: `topos_0.4.0_amd64.AppImage`, `topos_0.4.0_amd64.deb`
- `SHA256SUMS.txt` covers the CI-built assets.

## Verification

- `bun run test`: 286 passed.
- `bun run build`: passed.
- `bun run test:validate`: 286 tests, 0 invalid, 8/8 probes pass.
- `bun run validate`: 40 pass / 0 warn / 0 fail.
- `bun run emit:check`: 9 derived files match, 0 drift.
- `cargo test --lib`: 10 passed, 1 ignored.
- Browser smoke: `docs/release/smoke-0.4.0.json`, verdict pass; screenshot
  `docs/release/smoke-0.4.0-canvas.png`.
- Kumo browser pool: `docs/release/kumo-0.4.0.json`; doctor pass, scrape/crawl pass,
  ghost/humanize traces produced, 12-frame recording replayed.
- Local install and startup: Windows x64 and Windows ARM64 NSIS installers exited 0, installed
  executables were `0x8664` and `0xAA64`, and both processes stayed alive with window title Topos.
- Published CI assets: all six files match `SHA256SUMS.txt` and GitHub asset digests. The published
  ARM64 installer upgraded the per-user default path to 0.4.0 and launched; the published x64
  installer launched under ARM64 emulation.
- Full evidence and boundaries: `docs/release/RELEASE-MAP-0.4.0.md`.

## Boundaries

- Installers are unsigned and may trigger SmartScreen.
- Windows ARM64 runtime execution was observed on the ARM64 host. Windows x64 runtime execution was
  observed under Windows ARM64 emulation. Both PE machine values were inspected. CI provides the
  packaging matrix for both architectures.
- Linux runtime execution requires a Linux host; CI proves packaging, not local runtime.
- The release does not claim a completed independent security review. `bun audit` reports five
  advisories, including two critical advisories in the dev-only Vitest/Tinypool chain.
- Desktop browser login is not present in this build.

