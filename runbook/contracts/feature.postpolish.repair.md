---
name: feature.postpolish.repair
description: Umbrella feature contract for the post-polish repair batch. Release evidence, tests, contracts, docs and CI triggers must match the merged window, and Kumo must record a real video.
---

# Contract: feature.postpolish.repair

## Shape
```json
{
  "id": "feature.postpolish.repair",
  "title": "Post-polish repair: evidence, tests, contracts, docs, CI triggers and Kumo video that match the merged window",
  "source": "docs/README.md#tests",
  "status": "approved",
  "owner": "orchestrator",
  "surfaces": ["browser.viewport", "workspace.canvas", "workspace.code", "registry.tools"],
  "nodes": [],
  "grants": [],
  "tests": [
    "test.widgetboard.pointer",
    "test.ci.workflows.triggers",
    "test.engine.readcss"
  ],
  "success": {
    "assertions": [
      "The release smoke script drives the real merged UI and its report is captured from a real preview run; no assertion is removed without a recorded reason",
      "src/WidgetBoard.tsx has a deterministic behaviour test and bun run test:validate reports every test enabled and assertive",
      "The Oujiji reader loads stylesheets, so the unreferenced-token report is truthful",
      "The polish contracts are machine-registered and runbook/registry.json agrees with runbook/README.md",
      "README.md, docs/README.md, docs/DESIGN.md, docs/todo.md and docs/issues.md describe the merged behaviour, with every changed claim pointing at evidence",
      "android-apk builds on pushes to main and release.yml keeps the boat runner label its owner set; change.ci.triggers.1 replaced it with the runner matrix and change.ci.runnerrestore.1 restored it",
      "Kumo record writes a real H.264 MP4 from captured page frames, verified by ffprobe, with zero runtime dependencies"
    ],
    "evidence": [
      "bun run test",
      "bun run test:validate",
      "bun run validate",
      "bun run oujiji",
      "bun run emit:check",
      "bun x tsc --noEmit",
      "bun x tsc --noEmit -p tsconfig.engine.json",
      "bun x vite build"
    ]
  }
}
```

## Scope

Repair only. No new surfaces, tools, stores or packaging. Every module works under its own change contract in
`runbook/changes/` and names this contract as its `source`.

## Change contracts in this batch

| Change contract | Owner |
|---|---|
| `change.smoke.currentdom.1` | test-engineer |
| `change.tests.widgetboard.1` | test-engineer |
| `change.contracts.polishregister.1` | orchestrator |
| `change.docs.postpolishsync.1` | docs-scribe |
| `change.ci.triggers.1` | tauri-bridge |
| `change.ci.runnerrestore.1` | tauri-bridge |
| `change.kumo.video.1` | browser-ops |
| `change.engine.readcss.1` | oujiji-engineer |

## Out of scope

Ludvig token wiring in `src/App.css`, `src/DesignView.tsx`, `src/lib/designCustom.ts` and
`src/lib/workspace.ts`. That work is in progress in another session and no module in this batch edits those
four files.

## Verification

Each change contract is `active` only after it is merged. `verified` requires a release-critic verdict with
verbatim command output, recorded by the critic and never by the author.
