---
name: performance-budget
description: Checks resource limits and latency budgets against implementation.
inputs:
  - policy.limits from spine
  - implementation paths
outputs:
  - budget report
  - violation list
verification: All D5 limits enforced; no unbounded loop, timer, or request.
---

# Skill: Performance Budget

## Goal
Keep Topos within the declared D5 resource envelope and the design goal of instant, non-blocking UI.

## Steps
1. Read `policy.limits` in `design/registry.ludvig.json` and confirm docs/PLAN.md D5 values: 200 nodes/run, depth 10, 8 concurrent calls/node, 30-minute wall clock with countdown, 2 GB memory, 500k tokens/run, checkpoint per node completion.
2. Trace `src/lib/graph.ts` and `src/lib/engine.ts` execution for loop bounds, recursion depth, and concurrency caps; report any unbounded path.
3. Check `src-tauri/src/lib.rs` for request timeouts, capped result limits, and fallback ordering; no waiting without a deadline.
4. Check agent and token work in `src/lib/agent.ts` for per-step caps and visible status; no silent blocking spinner.
5. Verify motion budget from docs/DESIGN.md §5: single 460ms spring signature, reduced-motion disables animation, no competing long transitions.
6. Verify generated artifacts and tests add no measurable startup cost; keep default test suite local and fast.
7. Record each budget with its assertion and evidence command in the contract's `success` block.

## Checks
- Every D5 limit has an enforcing code path or an explicit contract-approved exemption.
- No `while(true)`-style loop, unthrottled timer, or unbounded fetch chain in default behavior.
- Budget report cites exact file:line or spine key for each finding.
