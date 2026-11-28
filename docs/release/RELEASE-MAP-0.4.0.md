# Release map: Topos 0.4.0

## Source and workspace

- Source commit: `2b74a36214c881add501514383d08cacea0c1620`
- Branch: `main`
- Live remote target: `https://github.com/LuxDevNet/topos`
- Previous live release: `Topos v0.3.0`, tag `v0.3.0`, commit `22ea0dd6b48909215f6b0791d96e92af76c3ef49`
- Workspace state at release preparation: clean on `main`, ahead of `origin/main` by one release commit
- Source checkout: `Z:\luxdev\dev\003 Tier Three Projects\topos` (mapped drive)
- Packaging worktree: `C:\release-staging\topos-0.4.0` (local NTFS, detached at the source commit)

## Version

- Authoritative application version: `0.4.0`
- Sources updated together: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`
- Release target: `v0.4.0`

## Build

- Frontend gate: `bun run build`
- Rust gate: `cargo test --lib` and `cargo build`
- Installer command, ARM64 native host:
  `bun run tauri build --bundles nsis`
- Installer command, x64 cross target:
  `bun run tauri build --target x86_64-pc-windows-msvc --bundles nsis`
- Both installer builds ran in the local NTFS worktree, not the mapped checkout.

## Local artifacts and install evidence

### Windows ARM64

- Artifact: `C:\release-staging\topos-0.4.0\src-tauri\target\release\bundle\nsis\topos_0.4.0_arm64-setup.exe`
- Size: 2.34 MiB
- SHA-256: `58DBAEC4E5766C238831A99824625F4F710E2584EAD565AF3E9EF354F18BA3BC`
- Silent install: exit code 0, selected directory `C:\release-staging\topos-0.4.0-install`
- Installed executable: `C:\release-staging\topos-0.4.0-install\topos.exe`
- Installed executable SHA-256: `AB6052F61DA1D8D4080E609136A0A79B7F742A67CF00A398209ECB0A3FF59573`
- PE machine: `0xAA64`
- Startup: process alive after 8 seconds, responding, window title `Topos`
- Registration: HKCU uninstall entry `topos`, display version `0.4.0`, install location `C:\release-staging\topos-0.4.0-install-x64` from the x64 test

### Windows x64

- Artifact: `C:\release-staging\topos-0.4.0\src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\topos_0.4.0_x64-setup.exe`
- Size: 2.54 MiB
- SHA-256: `01987EE38A9E0F59A705E17392FF1C100B55BA5C4548EE1E39B4A10711B73DC1`
- Silent install: exit code 0, selected directory `C:\release-staging\topos-0.4.0-install-x64`
- Installed executable: `C:\release-staging\topos-0.4.0-install-x64\topos.exe`
- Installed executable SHA-256: `6A935D284B243EC157853F3AF593085869CE409398F7975685E82A889A815088`
- PE machine: `0x8664`
- Startup: process alive after 8 seconds, responding, window title `Topos`
- Runtime layer: x64 binary executed on Windows ARM64 emulation, not on x64 hardware
- Note: the later no-`/D` ARM64 installer reused the existing x64 registration and replaced this
  staging executable with the ARM64 payload. The x64 PE/hash/startup evidence above was captured
  before that replacement.

### Linux

- Not built or executed locally. The CI matrix is the packaging authority for Linux x64.
- Runtime execution on Linux remains unverified in this run.

## Install policy

- Installer family: Tauri 2 NSIS, current-user registration under
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\topos` and
  `HKCU\Software\luxdev\topos`.
- Isolated install paths were supplied with `/D` and resolved from disk:
  `C:\release-staging\topos-0.4.0-install` and
  `C:\release-staging\topos-0.4.0-install-x64`.
- A later no-`/D` ARM64 install reused the existing HKCU registration and wrote into the
  selected x64 test directory. This proves registration reuse. The final published ARM64
  installer was installed explicitly at the per-user default path and registered there, so the
  default path is proven.
- The pre-existing per-user app at `C:\Users\gabri\AppData\Local\topos\topos.exe` was upgraded to
  the published 0.4.0 ARM64 build and its HKCU registration now points at that path.
- Temporary staging install directories were removed after evidence capture.

### Published CI artifacts

- Downloaded from `v0.4.0` into `C:\release-staging\published-v0.4.0`.
- All six installer/package hashes match both `SHA256SUMS.txt` and the GitHub asset digest.
- Windows ARM64 installer: `topos_0.4.0_arm64-setup.exe`, size 2468414, SHA-256
  `07c38f0d990c78ffb27f7a27245512bb52e8b8d1ad11b3f872e452e8c7f07594`.
- Windows x64 installer: `topos_0.4.0_x64-setup.exe`, size 2670137, SHA-256
  `7f7a79eb2e18d8a203e35d62b63efce8d327d601b69d84b344c54075fc6b61e7`.
- Linux AppImage: SHA-256 `22908e894014081d988da164133cd539398d5f41b844f182575f444446b89d6b`.
- Linux deb: SHA-256 `5e1c35c92b760a79be844739500a89e6b3a5427171e410a84ee3cb80eeaac708`.

#### Published ARM64 install

- Silent selected-path install: exit 0 at `C:\release-staging\published-arm64-install`.
- Installed executable version: `0.4.0`; PE machine `0xAA64`; startup alive after 8 seconds,
  responding, title `Topos`.
- Published ARM64 installer also installed over the per-user default path at
  `C:\Users\gabri\AppData\Local\topos`: exit 0, version `0.4.0`, PE `0xAA64`, installed executable
  SHA-256 `E95BB31D6C7A7F11BC9355A677759DF9D71C861ED15A56058B299D2A2CEB92E7`, alive after
  8 seconds, registry install location `C:\Users\gabri\AppData\Local\topos`, display version `0.4.0`.

#### Published x64 install

- Silent selected-path install: exit 0 at `C:\release-staging\published-x64-install`.
- Installed executable version: `0.4.0`; PE machine `0x8664`; installed executable SHA-256
  `7829EEC4F2E21086D90658B31F0F6754D411A5D9AD7DCA1E7F5B5C57E4B35F3D`; alive after 8 seconds,
  responding, title `Topos` under Windows ARM64 emulation.

#### Hash relationship

- Local installers and CI installers are different bytes because they were built in different
  environments. The published CI artifacts are the ones installed and smoke-tested above; their
  GitHub digests, `SHA256SUMS.txt` values, and downloaded hashes agree.

## Architecture matrix

- Windows x64: CI `windows-latest`, NSIS and MSI, target x86_64
- Windows ARM64: CI `windows-latest` with `aarch64-pc-windows-msvc`, NSIS and MSI
- Linux x64: CI `ubuntu-22.04`, deb and AppImage
- Local install gate covers Windows x64 and Windows ARM64; ARM64 is the native host architecture

## Auth flow

- Desktop browser login: not present in this release.
- No auth callback, redirect, PKCE, or session exchange was claimed.

## Provider and security boundary

- Search provider path exists in the product. Release smoke mocks the search invoke result and does not claim live Google, DuckDuckGo, Bing or SearXNG readiness.
- LLM proxy path exists in the product. Live model provider readiness is not a release gate for this build.
- Security review: not present and not sealed. Installers are unsigned.
- GitHub reported two moderate dependency advisories on the default branch during the release push; `bun audit` reports 5 total (2 critical in the dev-only Vitest/Tinypool chain, 3 moderate).
  They are recorded as an unresolved security boundary, not as a passed scan.
- No credentials, tokens, or private customer data are stored in this release evidence.

## Browser evidence

### Kumo browser pool

- Extension: `extensions/kumo`, `@luxdevnet/kumo` 0.1.0
- Doctor with local Edge CDP: package pass, contract pass, fixture pass, storage pass, browser pass; craw warns because no sibling craw checkout is present.
- Scrape: title `topos`, URL `http://127.0.0.1:4173/`, `extractedBy` excerpt. The preview is a client-rendered SPA shell, so Kumo's HTML-only scrape returns an empty text body.
- Crawl: one visited URL, depth 1, delayed 0; Craw-compatible dataset files written.
- Interact: ghost and humanize traces produced with stable hashes.
- Record and replay: 12-frame manifest rendered and replayed.
- Evidence: `docs/release/kumo-0.4.0.json`.
- Boundary: Kumo's current interact and record commands produce deterministic traces and frame artifacts; they do not drive the live DOM. The rendered Canvas and browser chrome evidence below comes from the CDP smoke runner.

### CDP release smoke

- Runner: `scripts/release-smoke.mjs`, headless Microsoft Edge
- URL: `http://127.0.0.1:4173/` from the production `vite preview` build
- Report: `docs/release/smoke-0.4.0.json`
- Screenshot: `docs/release/smoke-0.4.0-canvas.png`
- Result: `pass`; no console errors; 7 canvas nodes after three additions; unique IDs; graph and node JSON present; template toolbar, controls, minimap, node chrome and edges present; search result rendered
- Deterministic check: `node scripts/release-smoke.mjs --check --url http://127.0.0.1:4173/ --report docs/release/smoke-0.4.0.json` returned `check-pass`

## Lesson checks

- `live-release-target`: PASS. Queried live releases and the v0.3.0 tag before version selection; local `main` descends from the tagged lineage.
- `mapped-drive-packaging`: PASS. Source on Z:, packaging and install output on local NTFS C:, actual executable and install path resolved.
- `authenticated-state`: NOT APPLICABLE. No login surface exists.
- `provider-and-security-boundary`: PASS. Provider and security layers are stated separately and not treated as complete.
- `workspace-preservation`: PASS. Existing changes were committed instead of discarded; no unrelated worktree was removed.

## GitHub release flow

- Tag: `v0.4.0` at the source commit.
- Workflow: `.github/workflows/release.yml`, tag trigger `v*`.
- Artifact authority: tag workflow; manual upload is not used unless the workflow is blocked.
- Live release: `https://github.com/LuxDevNet/topos/releases/tag/v0.4.0`
- Live state: `draft: false`, `prerelease: false`, latest (`repos/.../releases/latest` returns `v0.4.0`).
- Tag target: `2b74a36214c881add501514383d08cacea0c1620`.
- Published assets: six installers/packages plus `SHA256SUMS.txt`; all sizes and SHA-256 values verified against the live API digests and downloaded files.
- The published release body was edited from the verified `docs/release/RELEASE-0.4.0.md` record.
- Required post-publish fields: release URL, tag commit, draft/prerelease/Latest state, exact asset names, byte sizes, SHA-256 values, download URLs, and hash relationship to the smoke-tested artifacts.
- Published assets are CI-built from the same commit, not byte-identical to the local installers. Post-publish install proof used the downloaded CI assets.

## Gates

- `version`: PASS
- `workspaceState`: PASS
- `releaseTarget`: PASS
- `lessonChecks`: PASS with auth not applicable
- `build`: PASS
- `localArtifacts`: PASS for Windows x64 and ARM64
- `install`: PASS for local and published Windows x64 and ARM64 installers
- `startup`: PASS for local and published Windows x64 and ARM64 installers
- `browser`: PASS against the production preview shell
- `kumo`: PASS for doctor, scrape, crawl, interaction traces, frame record and replay; live DOM interaction is not implemented by Kumo
- `auth`: NOT APPLICABLE
- `providerChecks`: NOT EXERCISED LIVE
- `securityReview`: NOT SEALED
- `tag`: PASS, `v0.4.0` to `2b74a36`
- `githubState`: PASS, release `v0.4.0`, draft false, prerelease false, Latest
- `publishedHashRelationship`: PASS, all six published assets match SHA256SUMS and GitHub digests; published installers were installed and launched
