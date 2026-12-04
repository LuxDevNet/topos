## Executive Summary

Seven repair modules and their umbrella contract are merged into `lash/post-polish-repair`. This note records what each module changed, what the test suite reports on the merged tree, what the batch did not verify, and how long each module took against its 300 second block. It was written under `change.docs.repaircloseout.1`.

### Source map

- `git log --oneline --first-parent 3b944a3..lash/post-polish-repair`: the nine commits in the table below, read in a worktree at `17ec1f3`.
- `git show --stat <merge commit>` and `git diff <merge commit>^1 <merge commit>` for the files each merge changed.
- `bun run test:validate` and `bun run validate`, run in that worktree; their summary lines are quoted in the next part.
- `engine/oujiji/out/validation.json` for the unreferenced tokens.
- The times and the Kumo test counts are copied from the batch record given to the docs pass. They were not measured in this worktree.

### What each module changed

| Module | Merge commit | What changed |
|---|---|---|
| Umbrella contract `feature.postpolish.repair` | `3b944a3` | Added `runbook/contracts/feature.postpolish.repair.md`, the contract for the batch. |
| M3 widget board test | `5019f4b` | Added `src/WidgetBoard.test.tsx` with seven test cases, plus its change contract and test record under `runbook/changes/`. |
| M8 Oujiji reader | `8c1137c` | Added `.css` to the text extensions the reader loads (`engine/oujiji/src/files.ts`), with tests. |
| M4 contract registration | `8313c83` | Registered `feature.polish.window.finished` and `feature.postpolish.repair` in `runbook/registry.json`, which now holds 15 contracts. Replaced the eight Markdown wave contracts under `runbook/contracts/` with JSON files under `runbook/changes/`, and updated `runbook/README.md`. |
| M5 docs sync | `061d344` | Dated amendments in `docs/DESIGN.md` and `docs/README.md`, corrected figures in one row of `docs/issues.md` (ISS-008), evidence notes on the four unchecked Kumo tasks in `docs/todo.md` with no box ticked, and 18 rows in `docs/changelog.csv`. |
| M6 CI triggers | `9fbdfa5` | `android-apk.yml` builds on pushes to `main` instead of `cursor/android-apk-06d9`. The batch also replaced the `boat` runner label in the `release.yml` build job with the matrix runners; `change.ci.runnerrestore.1` restored it. `src/ciWorkflows.test.ts` guards both. |
| M1 release smoke | `aa6706f` | Changed `scripts/release-smoke.mjs` so the smoke drives the merged UI, and recaptured `docs/release/smoke-after-polish.json` and its screenshot from a preview proven to serve the build. One removed assertion is recorded in that evidence. |
| M7 Kumo video | `1c12af7` | Added `docs/release/kumo-video-after-polish.json` and `docs/release/kumo-session-after-polish.mp4`. The recorded ffprobe output reports codec `h264`, 1280 by 720, 10 fps and 41 frames. |
| Regenerated inventory | `17ec1f3` | Regenerated the files under `engine/oujiji/out/` after the merges. |

### State of the test suite

Both commands exited 0 in the worktree at `17ec1f3` with the docs of this pass applied.

```
bun run test:validate
test-validate: 373 tests (373 enabled, 0 invalid), 8/8 probes pass, 0 unlinked probe(s), 365 unlinked test(s)

bun run validate
validate: 39 pass / 1 warn / 0 fail
```

- The one warning is `ludvig.tokens`: 17 of 839 tokens are not referenced in source. They are listed below.
- `docs.links` passes: all relative documentation links resolve.
- `bun x vitest run` in the same worktree reported `Test Files 56 passed (56)` and `Tests 373 passed (373)`.

### What was not verified

- Rust: `cargo test --lib` was not run. The toolchain is blocked on this machine and no module touched Rust.
- CI: GitHub has not run the two workflow changes. That happens on the next push to `main` and the next tag.
- Kumo: of 135 tests, 3 fail in `tests/validate.test.ts`, both before and after the change. In the staged copy used for the change, `test:validate` and `typecheck` exit 1 for the same reason, a missing `../topos` path. A golden hash for `record-screencast` does not match its pinned value, and that predates the change.
- Tokens: 17 Ludvig tokens remain unreferenced. All 17 are in `src/assets/design/theme.chrome.json`: `--bg-aurora`, `--bg-aurora-size`, `--bg-dots`, `--bg-dots-size`, `--bg-grid`, `--bg-grid-size`, `--bg-none`, `--bg-none-size`, `--bg-weave`, `--bg-weave-size`, `--pal-radius`, `--picker-fill`, `--picker-radius`, `--picker-ring`, `--shadow-pal`, `--shadow-search-focus`, `--shadow-tip`.
- Not on this branch: Ludvig token wiring in `src/App.css`, `src/DesignView.tsx`, `src/lib/designCustom.ts` and `src/lib/workspace.ts` was done outside this batch.
- Runner: the repository owner set the `release.yml` build job to `runs-on: boat` on purpose on 2026-12-02 (commit `cd95f28`). The batch replaced it with the matrix runners that built v0.4.0 and v0.4.1, and `change.ci.runnerrestore.1` restored it, so `release.yml` again reads `runs-on: boat`. No release has run on it.

### Time against the 300 second block

| Module | Elapsed | Overruns |
|---|---|---|
| M1 release smoke | 462 seconds over two passes | 162 seconds |
| M3 widget board test | 152 seconds | none |
| M4 contract registration | 384 seconds over three passes | 84 seconds |
| M5 docs sync | 278 seconds | none |
| M6 CI triggers | 287 seconds over two passes | none |
| M7 Kumo video | about 917 seconds over two passes | about 617 seconds |
| M8 Oujiji reader | about 225 seconds | none |

### Audit Trail

- Links to the evidence: [smoke-after-polish.json](../release/smoke-after-polish.json) and [kumo-video-after-polish.json](../release/kumo-video-after-polish.json). The recording is `../release/kumo-session-after-polish.mp4`; it is named rather than linked because the link check reads text files only.
- This docs pass has its own change contract, `runbook/changes/change.docs.repaircloseout.1.json`. It re-pointed seven contract links that M4 had made stale, corrected the contract count and the statements a critic found in the first docs pass, and added the changelog rows for the merged repair work.
