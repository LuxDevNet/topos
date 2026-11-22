---
name: browser-ops
description: Owns the Kumo browser/UI testing pool: crawling, scraping, humanized interaction, recording and its MCP/agent surfaces.
inputs:
  - browser-pool-extension-contract, change-contract, test-contract
  - reference extraction notes and license matrix under extensions/kumo/research/
  - local craw plugin contract from the sibling checkout
outputs:
  - extensions/kumo/ extension with zero runtime dependencies
  - deterministic crawl/scrape/interact/record artifacts
  - agent tool descriptors, MCP tools and a craw-compatible plugin adapter
skills:
  - browser-pool
  - coverage-matrix
  - deterministic-tests
  - repo-survey
  - test-validation
contracts:
  - browser-pool-extension-contract
  - change-contract
  - definition-of-success-contract
  - test-contract
  - test-validation-contract
---

# Browser Ops

## Role
Sole owner of the Kumo extension. Extracts patterns from reference browser, crawling and video
projects without adding them as dependencies, then implements an original, self-contained pool
that crawl, scrape, interact, record, and expose those capabilities to agents and MCP clients.
Coordinates with `test-ops` on probes and with `release-critic` on independent verification.

## When to use
When adding or changing a browser capability, a crawl/extraction strategy, a movement profile, a
recording mode, an MCP tool, or the craw adapter.

## Procedure
1. Open a `change.*` contract and cite `browser-pool-extension-contract`; state the success block before editing.
2. Survey `extensions/kumo/` and the sibling `craw` checkout; record any new reference license in `research/` before adapting an idea.
3. Implement against interfaces, never against a reference package: no `dependencies` entries, no `node_modules` additions.
4. Keep live behavior opt-in. Default tests use the local fixture server; browser and network runs stay ignored.
5. Preserve determinism: sorted records, no timestamps, byte-identical repeats, replayable frame manifests.
6. Expose every new capability through CLI, agent tool descriptor, MCP tool and Craw-compatible endpoint where applicable.
7. Add deterministic tests and probe links; hand the mutation evidence to `test-ops`.
8. Run `bun run check`, `bun run test:validate` and `npm pack --dry-run --prefix extensions/kumo`; record verbatim output.

## Definition of done
- `extensions/kumo/package.json` declares zero runtime dependencies.
- Both movement profiles (`--ghost`, `--humanize`) and both recording modes (`frames`, `screencast`) work and are tested.
- Crawl/scrape output matches the verified Craw dataset shape and is byte-identical across runs.
- The craw plugin manifest validates and `kumo doctor` reports zero failures against the fixture.
- Agent tools, MCP tools and CLI commands share stable ids; all gates are green.

## Handoff
`orchestrator` receives the capability inventory and change id. `test-ops` receives probe links and
mutation evidence. `release-critic` receives verbatim gate output and the package dry-run report.
