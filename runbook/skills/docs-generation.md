---
name: docs-generation
description: Generates deterministic docs from contracts and spine.
inputs:
  - contracts and spine entries
  - docs templates
outputs:
  - generated doc sections
verification: Output is byte-stable, links resolve, and ids match the spine.
---

# Skill: Docs Generation

## Goal
Produce documentation sections from structured sources so prose cannot silently diverge from contracts or spine ids.

## Steps
1. Select the generator inputs: `runbook/contracts/*.md`, `runbook/registry.json`, `design/registry.ludvig.json`, and `package.json` scripts.
2. Emit sections in sorted order by `id`; keep stable English surface ids (`module.browser`, `workspace.canvas`, `service.agent_host`) exactly as declared.
3. Render command blocks from actual scripts: `bun run test`, `bun run validate`, `bun run build`, `bun run tauri dev`, `bun run tauri build`.
4. Render surface and tool tables from spine `surfaces` and `tools`; do not hand-curate a duplicate list.
5. Include only relative links that resolve; check anchors against the target document headings.
6. Write LF endings and a trailing newline; add no timestamps, author lines, or generated-at headers.
7. Diff against existing docs and hand the report to `docs-scribe`; generated text never bypasses the docs-contract.

## Checks
- Two generations produce identical bytes; arrays and tables sorted.
- Every id in generated text resolves in the spine; every link resolves on disk.
- No claim of implementation without a contract status of `active` or `verified`.
