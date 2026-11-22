# Questions

Canonical index of the eight scoping questions answered during planning. Each answer is recorded
in its own file and is incorporated into the decisions in [PLAN.md](PLAN.md). This index is a
navigation aid; the numbered files remain the authority for the wording of each answer.

| ID | Question | Answer (short) | Source |
|---|---|---|---|
| Q1 | What is the sandbox boundary for generated UI? | Isolated iframe with a typed allowlist API; no native privilege; Ethos grants authority; diff/preview and revert always available. | [Q1_self-editing_sandbox.md](Q1_self-editing_sandbox.md) |
| Q2 | What is the minimal viable plugin SDK v0 contract? | Stable-id manifest, typed Organon registration, Ethos-issued grants, install/enable/disable lifecycle; VSIX/MCP alignment deferred. | [Q2_plugin_contract.md](Q2_plugin_contract.md) |
| Q3 | What does the Chromium bridge entail on Rust? | Rust-native CDP client (chromiumoxide) or embedded CEF bindings; no C++ bridge tree. | [Q3_chromium_bridge.md](Q3_chromium_bridge.md) |
| Q4 | What is Topos's own memory, separate from Mneme? | Topos-owned memory; Mneme is a label only; trust ladder sourced from the real vault at `Z:\Vaults\agent-brain`. | [Q4_memory_own.md](Q4_memory_own.md) |
| Q5 | What are the graph execution resource limits? | Ethos-configurable defaults: 200 nodes, depth 10, 8 parallel calls, 30 min, 2 GB, 500k tokens, checkpoint per node. | [Q5_resource_limits_reasonable.md](Q5_resource_limits_reasonable.md) |
| Q6 | How does model council routing align with Hermes and Perplexity? | Opt-in broadcast to N models, comparison rail, optional judge; secrets via `auth_env_var`; cheapest adequate default route. | [Q6_model_council_aligned.md](Q6_model_council_aligned.md) |
| Q7 | How does the threat model align with browser industry standards? | OS process sandbox, CSP, OS-vault secrets, visible tool actions, audit log, Ethos grants separate from manifests. | [Q7_threat_model_industry.md](Q7_threat_model_industry.md) |
| Q8 | Who is the first audience for Slice 1 validation? | The owner (Gabe), dogfooded first; public audience decided later from evidence. | [Q8_first_audience_me.md](Q8_first_audience_me.md) |

## Open questions

These remain unresolved by the answered set and are tracked in [issues.md](issues.md) and the
Open items section of [PLAN.md](PLAN.md):

- Target OS, distribution and browser compatibility.
- Chromium update and security-patch ownership.
- Public audience and monetization.
- Secrets vault choice and provider key custody.

Do not describe the prototype as browser-grade until the first three are verified.
