# Change Contract: canvas template adaptation

## Shape

```json
{
  "id": "change.canvas.template.1",
  "title": "Adapt the supplied canvas template into the engine-backed Topos canvas",
  "source": "docs/notes/20261128_canvas-template-review.md",
  "status": "active",
  "owner": "orchestrator",
  "files": [
    "src/modules/Canvas.tsx",
    "src/lib/types.ts",
    "src/App.css",
    "src/Icon.tsx",
    "src/ui.test.tsx",
    "scripts/release-smoke.mjs",
    "docs/notes/20261128_canvas-template-review.md",
    "docs/release/smoke-0.4.0.json",
    "docs/release/RELEASE-0.4.0.md"
  ],
  "skills": ["repo-survey", "contract-first-feature", "deterministic-tests", "docs-sync"],
  "contracts": ["feature-contract", "test-contract", "definition-of-success-contract", "change-contract"],
  "tests": [
    "test.canvas.template.rename",
    "test.canvas.template.toolbar",
    "test.canvas.template.marquee",
    "test.canvas.template.edges",
    "test.canvas.template.controls"
  ],
  "success": {
    "assertions": [
      "Accent-striped nodes expose title, description and badge with inline rename",
      "Smooth anchored connectors show arrows, labels and dashed state",
      "The floating toolbar adds nodes, deletes selected items and resets the graph",
      "Style controls persist opacity, radius, accent and control state",
      "Shift-drag marquee selection and group movement work",
      "The pannable minimap and fit/zoom controls remain usable",
      "The native Topos engine, LLM node fields and inspector behavior are preserved"
    ],
    "evidence": [
      "bun run test",
      "bun run build",
      "bun run validate",
      "bun run emit:check",
      "node scripts/release-smoke.mjs --check"
    ]
  }
}
```

## Notes

- The template's React Flow dependency was reviewed but not adopted. Topos keeps one graph runtime
  so the deterministic engine, static tests and Ludvig theme tokens remain authoritative.
- The template's orange/black palette was not copied. Node accents use Topos theme tokens.
- Canvas style settings persist under `topos.canvas.style.v1`.
- Release evidence lives in `docs/release/RELEASE-MAP-0.4.0.md` after the launch gates complete.
