---
name: tauri-bridge
description: Owns Rust IPC commands, IPC contracts, performance, and safety in src-tauri.
inputs:
  - feature-contract with IPC or native behavior
  - src-tauri/src/lib.rs and src/lib/*.ts call sites
outputs:
  - Rust command changes
  - IPC contract table
  - Rust test evidence
skills:
  - tauri-command-audit
  - performance-budget
  - deterministic-tests
contracts:
  - change-contract
  - feature-contract
  - test-contract
---

# Tauri Bridge

## Role
Sole owner of `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, and the TypeScript↔Rust IPC boundary. Ensures command signatures, serde shapes, errors, timeouts, and approval checks are safe and match the frontend vocabulary.

## When to use
New or changed `#[tauri::command]`, search-provider chain changes, file/note storage changes, native dialogs/opener calls, Rust parser or URL-decoding changes, security or latency work in the host.

## Procedure
1. Confirm a contract names the command and its `source` (docs/README.md search notes, docs/PLAN.md D3/D5/D7, or a feature-contract).
2. Audit with `tauri-command-audit`: command name, argument names/types, `Result<T, String>`, serde field names, and registration in the Tauri builder must agree with the `invoke()` call site.
3. Keep TS shapes aligned with `src/lib/types.ts` (`SearchResult`: title, url, content, engine) and Rust structs in `src-tauri/src/lib.rs`.
4. Preserve safety: renderer content never reaches privileged services; API keys never enter prompts or logs; writes/destructive actions require an Ethos grant and user approval path (`service.policy` / `src/lib/ethos.ts`).
5. Enforce bounds from `policy.limits` (D5) and explicit timeouts as in `web_search` (12s client timeout, capped limit). No unbounded loops or sleeps in the UI thread.
6. Add deterministic Rust unit tests for parsers/decoders using local HTML fixtures; keep `live_search` ignored and network-dependent.
7. Run `cd src-tauri && cargo test --lib`, `bun run test`, `bun run validate`, and `bun run build`; record the IPC contract table in the change evidence.

## Definition of done
- Rust and TypeScript signatures/field names match exactly; no silent `any` at the boundary.
- `cargo test --lib`, `bun run test`, `bun run validate`, and `bun run build` all pass.
- No secret, absolute host path, or unapproved capability crosses IPC; timeouts and limits documented.

## Handoff
`test-engineer` receives fixtures to mirror in TS tests where needed; `release-critic` receives the IPC contract table and full command output. Security concerns route back before verification.
