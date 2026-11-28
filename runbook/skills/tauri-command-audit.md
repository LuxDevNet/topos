---
name: tauri-command-audit
description: Audits Rust command signatures, IPC shapes, timeouts, and safety.
inputs:
  - src-tauri/src/lib.rs
  - TypeScript invoke call sites
outputs:
  - IPC contract table
  - findings list
verification: cargo test --lib, bun run test, and bun run validate pass; no shape mismatch.
---

# Skill: Tauri Command Audit

## Goal
Verify that every Rust `#[tauri::command]` is safe, bounded, and identical in shape to its TypeScript caller.

## Steps
1. Enumerate all `#[tauri::command]` functions in `src-tauri/src/lib.rs` and their registrations in the Tauri builder (e.g. `web_search`, note/file commands).
2. Compare argument names and types with each `invoke()` call in `src/lib/` and `src/modules/`; record name, TS type, Rust type, return type, and error type in the IPC table.
3. Check serde field names against `src/lib/types.ts`: `SearchResult` = title, url, content, engine; note fields = id, title, body, updated.
4. Confirm bounded work: request timeouts, capped `limit`, no unbounded loops, no blocking UI-thread waits, and D5 limits honored where relevant.
5. Check safety: no secret in prompts/logs, no renderer-controlled path outside allowed directories, no privileged action without an Ethos grant and approval path.
6. Verify parser fallbacks (SearXNG → DuckDuckGo → Bing) are covered by local HTML fixtures and that `live_search` remains ignored.
7. Run `cd src-tauri && cargo test --lib`, `bun run test`, `bun run validate`, and `bun run build`; attach output to the audit.

## Checks
- No signature or field-name mismatch; all commands registered exactly once.
- No unapproved capability, secret, or absolute host path crosses IPC.
- Default Rust suite contains no network-dependent test.
