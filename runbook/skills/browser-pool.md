---
name: browser-pool
description: Builds and operates the Kumo crawling, scraping, interaction and recording pool without runtime dependencies.
inputs:
  - browser-pool-extension-contract
  - reference research notes and license matrix
  - local fixture site and Craw plugin contract
outputs:
  - deterministic crawl, scrape, interaction and recording artifacts
  - CLI/agent/MCP/craw surfaces sharing stable ids
verification: bun run check, bun run test:validate, npm pack --dry-run --prefix extensions/kumo
---

# Skill: Browser Pool

## Goal
Provide one reusable procedure for adding or changing a Kumo capability while preserving the
zero-dependency, deterministic and multi-surface contract.

## Steps
1. Confirm a `change.*` id and the success assertions from `browser-pool-extension-contract`.
2. Read the relevant `extensions/kumo/research/` note and confirm the reference license permits adaptation; attribute the idea in code comments.
3. Implement the capability in the owning `src/` layer with fixed inputs and no clock, random or network dependency in the default path.
4. For interaction work, wire both `--ghost` (bezier geometry) and `--humanize` (timing distribution) profiles to the same command surface.
5. For recording work, wire both `--record frames` (deterministic frame manifest) and `--record screencast` (native capture) modes.
6. For crawl/scrape work, emit sorted, timestamp-free records in the Craw-compatible dataset layout; dedupe by URL and honor crawl-delay.
7. Expose the capability as a CLI command, an agent tool descriptor, an MCP tool and a craw endpoint where the contract applies.
8. Add fixture-backed tests plus an outcome probe with exact test titles; run `bun run test:validate` and prove the trap.
9. Run `bun run check` and `npm pack --dry-run --prefix extensions/kumo`; confirm zero dependencies.

## Checks
- No `dependencies` entry was added anywhere in the repository.
- Two fixture runs produce byte-identical artifacts; no timestamp appears in output.
- Both movement profiles and both recording modes are exercised by tests.
- CLI, agent, MCP and craw endpoint names match exactly.
- All evidence commands pass with verbatim output recorded in the change contract.
