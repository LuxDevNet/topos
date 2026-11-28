## Executive Summary

### Source map

Reviewed the supplied canvas template at `Z:\luxdev\dev\004 Tier Four Projects\canvas-template`.

- `src/components/canvas/FlowCanvas.tsx`: read-only pan/zoom field, lane colours, anchored smooth edges, arrows, edge labels, dashed edges, node drag.
- `src/components/canvas/canvas.css`: dotted 22px field, accent-striped nodes, 3px left rail, title, description, badge.
- `src/pages/CanvasPage.tsx` and `src/components/canvas/CanvasControls.tsx`: opacity, radius, scale, accent swatches and fit control with tab, collapsed and expanded states.
- `src/pages/ReactFlowPage.tsx`, `src/components/reactflow/CanvasNode.tsx`, `adapters.ts`, `FlowToolbar.tsx`, `reactflow-theme.css`: editable graph with handles, multi-select, minimap, controls, add, delete selected and reset actions, inline node rename.
- `src/components/three/*` and `src/pages/ThreeDPage.tsx`: a separate 3D graph scene. Topos already has a Brain context graph, so this was reviewed as adjacent capability, not duplicated in the canvas surface.

### What transfers into Topos

- Accent-striped node cards with title, description and badge.
- Inline rename through double-click or the pencil action.
- Dotted 22px field, anchored smooth connectors, arrowheads, connector labels and dashed connectors.
- Floating canvas toolbar with Add node, Delete selected and Reset to default.
- Collapsible style panel with opacity, radius, scale, accent swatches and fit.
- Shift-drag marquee selection, grouped node movement and pannable minimap.
- Persistent canvas style settings.

### What does not transfer

- The template's `@xyflow/react` runtime. Topos needs its own deterministic graph engine, engine-backed node fields, static tests and Ludvig token styling. The interaction model was ported into the existing engine-backed canvas instead of adding a second graph runtime.
- The template's black and orange design tokens. Topos nodes use Ludvig theme tokens and kind accents so the canvas stays Topos-aligned.
- The template's example provider-catalogue data and Supabase store. Those are template seed data, not Topos product data.

### Result

The Topos canvas now uses the template's visual grammar and editing model while keeping the Topos engine. Connector labels and dashed state are stored on graph edges. Node style controls persist under `topos.canvas.style.v1`. The release target is `0.4.0`.

---

### Audit Trail
- Source: `Z:\luxdev\dev\004 Tier Four Projects\canvas-template`
- Sections referenced: `README.md`, `package.json`, `src/components/canvas/FlowCanvas.tsx`, `src/components/canvas/canvas.css`, `src/components/canvas/CanvasControls.tsx`, `src/pages/CanvasPage.tsx`, `src/pages/ReactFlowPage.tsx`, `src/components/reactflow/CanvasNode.tsx`, `src/components/reactflow/adapters.ts`, `src/components/reactflow/FlowToolbar.tsx`, `src/components/reactflow/reactflow-theme.css`, `src/components/layout/layout.css`, `src/pages/pages.css`, `src/theme.css`, `src/data/graph.ts`, `src/pages/ThreeDPage.tsx`, `src/components/three/ThreeDScene.tsx`
- Confidence: High for structural review; visual parity to be confirmed in the packaged app
- Adapted by: OpenCode | MDF v3.3

### Copy-Paste Block

```text
Canvas template adaptation - 0.4.0

Source: Z:\luxdev\dev\004 Tier Four Projects\canvas-template

Adopted:
- Accent-striped node cards with title, description and badge.
- Inline rename by double-click or pencil.
- 22px dotted field, anchored smooth connectors, arrows, labels and dashed edges.
- Floating Add node / Delete selected / Reset to default toolbar.
- Collapsible opacity, radius, scale, accent and fit controls.
- Shift-drag marquee selection, group movement and pannable minimap.
- Persisted canvas style settings.

Kept Topos-native:
- Existing graph engine, node kinds, LLM fields, run log and inspector.
- Ludvig tokens instead of the template's orange/black palette.
- Static deterministic tests instead of a second React Flow runtime.

Release target: 0.4.0.
```

PnQs: 9.20
