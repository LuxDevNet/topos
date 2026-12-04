---
name: feature.polish.window.finished
description: Umbrella feature contract for the 8-wave Topos polish plan (GitHub issue #1): make the existing window feel finished with no new surfaces.
---

# Contract: feature.polish.window.finished.1

## Shape
```json
{
  "id": "feature.polish.window.finished.1",
  "title": "Polish plan: make the current window feel finished",
  "source": "docs/issues.md (GitHub LuxDevNet/topos#1, authored from the parent polish plan)",
  "status": "approved",
  "owner": "orchestrator",
  "files": ["runbook/changes/change.polish.w1.quiet.the.lies.1.json", "runbook/changes/change.polish.w2.one.work.surface.1.json", "runbook/changes/change.polish.w3.one.search.1.json", "runbook/changes/change.polish.w4.chrome.gets.out.1.json", "runbook/changes/change.polish.w5.type.ramp.1.json", "runbook/changes/change.polish.w6.paint.1.json", "runbook/changes/change.polish.w7.motion.once.1.json", "runbook/changes/change.polish.w8.focus.and.keys.1.json"],
  "skills": ["deterministic-tests"],
  "contracts": ["change-contract", "feature-contract", "test-contract", "definition-of-success-contract"],
  "tests": [],
  "success": {
    "assertions": [
      "All 32 polish items (GitHub issues #2-#33) are closed against their parent-plan done-when criteria",
      "The manual check passes: New Tab, Search, Notes, Code, Canvas, Agent, Settings, Extensions — work fills the window, type is the 13/15/18 ramp, no essay and no painted metric, one shadow on the work card, the page settles once; reduced motion and high contrast show the same layout with no blur and no transition"
    ],
    "evidence": ["bun x vitest run", "bun x tsc --noEmit", "bun x tsc --noEmit -p tsconfig.engine.json", "bun x vite build", "bun run validate", "bun run oujiji", "bun run emit:check"]
  }
}
```

## Scope statement (from the parent plan)
Make the window that already exists feel finished. No new surfaces, tools, providers, stores, or packaging. Out of scope: new pages, download manager, history/bookmark database, hotkey editor, browser-settings product, remote favicons/thumbnails, new colors/fonts/shadows/motion durations (tokens only), minimap/gutter/LSP/n8n library, security highs, marketplace kits, cron, memory-ladder, web-store sync, publish.

## Execution
Eight change contracts (waves T1–T8), one per team, executed in worktrees by builder/verifier agents, merged in queue order T1→T8. Each wave contract lists its own files, tests, and success assertions; each verifier is release-critic, never the author.
