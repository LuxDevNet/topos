# Topos

Standalone, plugin-ready desktop browser for an unrestricted agentic multitool. Web and shared-computer work, composable Canvas workflows, API calls, model coordination, code, files, and notes in one workspace.

Status: plan. Decisions recorded 2026-11-17. Slice 1 audience: the owner (Gabe), dogfooded first.

## Product thesis

One browser workspace for directing agents across tools, workflows, models, and work surfaces. User goal → editable Canvas graph → SearXNG, browser/computer, API, model-council, or code nodes → result in IDE or Notepad.

Not a research-only browser. The agent loop, Canvas, built-in search, model council, natural-language API calls, IDE, Notepad, and registry-driven UI are core surfaces.

## Surfaces and naming

| Surface | Display name | Stable ID |
|---|---|---|
| Shared computer | Praxis | `computer.session` |
| Browser/workbench | Topos | `module.browser` |
| Workflow canvas | Canvas | `module.canvas` |
| Agent coordinator | Ego | `service.agent_host` |
| Permissions/policy | Ethos | `service.policy` |
| Memory (Topos-owned) | Mneme label only | `service.memory` |
| IDE / notepad | Techne / Hypomnemata | `module.ide` / `module.notepad` |
| Tool registry | Organon | `registry.tools` |

Greek names are product metaphors; paths and stable IDs stay literal, mapped through the registry.

## Architecture

```mermaid
flowchart LR
  Person --> Shell[Desktop shell and spine/registry]
  Shell --> Topos[Topos browser]
  Shell --> Canvas[Canvas editor]
  Shell --> Techne[Techne IDE]
  Shell --> Notes[Hypomnemata]
  Shell <--> Ego[Ego agent runtime]
  Shell <--> Ethos[Ethos policy]
  Ego <--> Runner[Graph scheduler and run store]
  Ego <--> Memory[Topos-owned memory]
  Ego --> Vision[DOM, screenshots, vision]
  Ethos --> Praxis[Praxis shared computer]
  Praxis --> Chromium[Chromium, sandboxed]
  Runner <--> Organon[Organon typed tool registry]
  Organon --> Search[SearXNG]
  Organon --> Council[Model council]
  Organon --> APIs[HTTP/API adapters]
  Organon --> Local[IDE, terminal, files]
```

```mermaid
flowchart TD
  Goal[User goal and project context] --> Ego
  Ego --> Intent[Interpret intent, propose visible workflow]
  Intent --> Canvas[User edits or accepts graph]
  Canvas --> Runner[Schedule nodes, checkpoint state]
  Runner --> Ethos{Policy allows this tool/action?}
  Ethos -->|Blocked or approval required| Review[Explain, request review, or stop]
  Review -->|Approved or revised| Tool[Execute through typed adapter]
  Ethos -->|Allowed within scope| Tool
  Tool --> Observe[Collect API data, files, DOM, screenshots, vision, model outputs]
  Observe --> Runner
  Runner --> Memory[Scoped memory and compaction]
  Memory --> Ego
  Runner -->|Complete or failed| History[Run history, replay data, artifacts]
  History --> Person
```

The desktop host owns session lifecycle and tool routing; browser content stays separate from privileged services; computer use is observable and interruptible.

## Decisions

**D1 Self-editing UI.** Users edit UI surfaces directly. An installed plugin adapts UI over time (theme tokens, panel layout, canvas node definitions, registry views), governed by a toggle: `auto`, `approval required` (default), `off`, `scheduled`. Generated UI runs in an isolated sandbox (iframe/worker) against a typed allowlist API; no native privilege; registry entries confer no privilege; Ethos grants authority. Every self-edit shows a diff/preview; revert is always available.

**D2 Plugin SDK v0.** Manifest (stable id, label, entry, apiVersion, capabilities, surfaces, permissions), typed adapter registration into Organon/spine, Ethos-issued capability grants, install/enable/disable lifecycle. Packaging aligns with VSIX (how Hermes ships extensions) and AI standards (MCP/OpenAPI schemas). v0 is minimal; full VSIX compatibility and marketplace deferred until spine and sandbox contracts are stable.

**D3 Chromium integration.** Host is Rust, so integration is Rust-native: chromiumoxide (CDP) for control, CEF Rust bindings where embedding is required. No C++ bridge tree. Renderer content never reaches privileged services. Browser-grade readiness (platform, distribution, update ownership) stays a separate gate.

**D4 Memory.** Topos-owned; Mneme is only the registry label. Slice 1: simple history + 6-rung authority ladder + summary compaction. Slice 2: append-only durable log with model-visible projection + shared state document (atomic, revision-stamped). Later: learned graph (asymmetric decay, Q-values, Hebbian edges, ranking bandit) only if long-term memory becomes a measured need. Trust ladder sourced from the agency-brain vault at `Z:\Vaults\agent-brain` (live instruction > standing rule > graduated rule at 3 occurrences > operational fact > variance > absence > transcript).

**D5 Resource limits.** Defaults, Ethos-configurable: 200 nodes per run, depth 10, 8 concurrent tool calls per node, 30-min wall-clock with user-visible countdown, 2 GB memory, 500k tokens per run, checkpoint every node completion. Lower limits raise via policy; higher limits need redesign.

**D6 Model council.** Pattern aligned with Hermes agent model council and Perplexity's council: broadcast one prompt to N configured models, comparison rail, optional judge/synthesizer. Catalog-sourced from `codice_provider_model_catalog` (Supabase, codice.luxnet.cc). Default route: cheapest adequate model for the node's required capabilities. Broadcast opt-in or ambiguity-triggered. Cost, latency, concurrency visible per model per node. Secrets via `auth_env_var`.

**D7 Threat model.** Browser industry standards: Chromium process sandbox + CSP; secrets in OS vault/keyring, never in prompts; tool actions user-visible with confirmation per the D1 toggle; audit log of policy decisions and tool calls; Ethos authority separate from manifests; plugin sandbox identical to generated-UI sandbox.

**D8 First audience.** Gabe. Slice 1 validated on personal workflows: Canvas search chains, natural-language API calls, model council, IDE/Notepad handoff. Public audience later, evidence-driven.

## Canvas and runtime

Node families: prompt/input, SearXNG search, page/browser/computer, HTTP/API, model, model council, code/terminal, file/note/memory, condition/branch/loop, transform, approval, output. Nodes expose typed inputs/outputs, capabilities, schemas, versions, observable run state.

Runtime: graph definitions persist separately from run records; streaming events, checkpoints/resume, cancellation, branching, retries, replay, versioned node schemas; cycles and resources bounded per D5. Canvas composes registered operations; it never executes arbitrary UI-provided code.

SearXNG is a first-party adapter/node. Natural-language API calls translate intent into typed requests from OpenAPI/connector schemas; method, target, parameters, and data flow are visible; secrets live outside prompts; execution routes through Ethos; preview/confirmation scale with operation risk; results feed downstream nodes.

## Registry and spine

The spine indexes modules, node types, tools, models, APIs, search engines, sessions, resources, and capabilities. Manifests define identity, typed inputs/outputs, version, UX placement; Ethos grants authority. Validate manifests at startup, version contracts, lazy-load surfaces, normalize shell context, record node/run lifecycle and errors.

```json
{
  "id": "module.browser",
  "label": "Topos",
  "entry": "modules/browser",
  "apiVersion": "1",
  "capabilities": ["browser.read", "browser.capture"],
  "surfaces": ["main", "inspector"],
  "permissions": ["web.read", "user.approval.for_write"]
}
```

## Repository shape

```
/topos
  /apps/{desktop,workspace-ui}
  /modules/{browser,canvas,ide,notepad,agent-panel}
  /crates/{agent-host,workflow-runtime,computer-host,policy,memory,tool-runtime,vision,chromium-bridge}
  /integrations/{search,model-council,api}
  /packages/{contracts,module-registry,design-system}
  /docs /tests /scripts /config /assets
```

Rust workspace + TypeScript UI. No `native/` C++ tree (D3).

## Build plan

1. **Shell and spine.** Registry-driven workspace with Browser, Canvas, IDE, Notepad, agent surfaces; memory D4-slice-1; Rust Chromium bridge; plugin SDK v0; self-edit toggle default `approval required`; D5 limits; D7 baseline.
2. **Agent runtime.** Persistent run state, model/tool loop, memory slice 2, vision observations, streaming, cancellation, takeover; co-op threat controls; SearXNG node.
3. **Canvas and search.** Editable graph, run history, checkpoints, resume; model council per D6; natural-language API calls.
4. **Computer use.** Praxis: screenshots/DOM, user-visible control, recovery after interruption; IDE/Notepad handoff; plugin/self-edit threat controls.
5. **Deferred.** Marketplace, arbitrary third-party extensions, mobile, sync, enterprise management, learned memory, unbounded execution.

## Validation

Slice 1 measured on the owner's workflows: Canvas search chains, natural-language API calls, model council, IDE/Notepad handoff. Track completion, setup friction, recovery, repeat use. Public audience decision stays open until evidence lands.

## Open items

- Target OS, distribution, browser compatibility.
- Chromium update and security-patch ownership.
- Public audience and monetization.
- Secrets vault choice and provider key custody.

Do not describe any prototype as browser-grade until the first three are verified.

## References

Chromium source architecture; CEF; Electron; Tauri; Langflow; SearXNG Search API and engine overview; n8n SearXNG node; OpenAI computer-use loop; VS Code agent host and memory; Agency Pool shell/registry; Oujiji feature structure; LuxNet spine inventory; StatCounter desktop share; agency-brain vault (`Z:\Vaults\agent-brain`): `loops-doc-memory`, `loops-memory-ladder`, `working-with-gabe`, `codice-provider-model-pull`.