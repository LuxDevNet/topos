# Browser feature gap analysis for Topos

## Scope and method

This analysis compares the Topos prototype against **33 browsers** covered by the three read-only
research reports:

| Report | Browsers | Coverage |
| --- | --- | ---: |
| [Mainstream browsers](browser-features-mainstream.md) | Firefox, Chrome, Edge, Safari, Opera | 5 |
| [Alternative browsers](browser-features-alt.md) | Comet, DuckDuckGo, Brave, Vivaldi, Arc, Zen, LibreWolf, Waterfox, Floorp | 9 |
| [Niche browsers](browser-features-niche.md) | Tor, Mullvad, Ungoogled Chromium, Konqueror, GNOME Web, qutebrowser, Falkon, Otter, SeaMonkey, Pale Moon, Midori, Yandex, Samsung Internet, Naver Whale, Cốc Cốc, Vivaldi Mobile, Bromite, SRWare Iron, Sleipnir | 19 |

Only official vendor/release/documentation sources were used in those reports. This document does
not repeat their citations; it maps their capability signals onto what Topos actually ships today,
using [README.md](../docs/README.md), [PLAN.md](../docs/PLAN.md), [DESIGN.md](../docs/DESIGN.md) and the current
source tree as evidence.

**Framing.** [PLAN.md](../docs/PLAN.md) describes Topos as a pre-launch prototype, not a browser-grade
release. A gap here is a missing shipped capability, not necessarily a defect in the current pass.
The root constraint is the iframe-based browser surface documented in [README.md](../docs/README.md):
because the page is embedded in a frame, sites that send frame-ancestor restrictions cannot be
rendered, which blocks most browser features before their UI is considered.

## Capability comparison

Status values: **present** (shipped and used), **partial** (a related prototype exists), **absent**
(no implementation found).

| Domain | Topos status | Evidence in Topos | Representative capability gap |
| --- | --- | --- | --- |
| Agent / AI control plane | partial | `Agent` surface: tool calling, citations, step timeline, related questions; `Canvas` node graph; `src/lib/ethos.ts` grants | No session-level browsing context, no per-action approval gate tied to a visible audit log, no agent actions that operate on page DOM |
| AI consent granularity | partial | Ethos modes and registry-declared permissions | No global “block AI” switch, no per-feature AI toggles, no user-visible data-handling statement per AI feature |
| Tabs / workspaces | partial | `workspace-tabs` in the titlebar are **workspace surfaces**, not browser tabs; `Ctrl+Tab` cycles them | No vertical tabs, split view, linked panes, tab groups, pinned tabs, two-level hierarchy, thumbnail overview or session restore |
| Navigation / history | partial | omnibox accepts `topos://`, search terms and `https://`; back/forward/home commands exist | No real multi-document tab history, no per-tab back/forward stack, no history-derived resumption (Edge Journeys pattern) |
| Privacy / security | absent | Ethos declares policy intent but no browser-level enforcement | No per-site isolation, private-by-default profile, tracker/ad blocking, fingerprint defenses, HTTPS-First, Site permissions UI or password exposure checks |
| Password / identity | absent | no credential surface in [README.md](../docs/README.md) | No password manager, passkey support, site verification signals or encrypted sync passphrase |
| Extensions / automation | partial | plugin manifest parsing in `src/lib/menu.ts`, menu items, command palette, Kumo under `extensions/` | No live extension runtime/API, no Chrome-compatible extensions, no MCP server, no browser automation protocol exposed to agents |
| Sync / devices | absent | data lives in `localStorage`; [README.md](../docs/README.md) documents the notes/settings, graph, SearXNG and agent keys | No cross-device sync of tabs, spaces, bookmarks, settings or extension state; no encryption or passphrase |
| Bookmarks / reading list | partial | bookmarks bar plus side panel; bar now hidden by default and toggle persists | Starred pages are in-memory only; no durable bookmark store, folders, import/export, reading list or OPML feeds |
| Reading / documents | partial | Notes markdown preview | No reader mode, reading-time estimate, read aloud, PDF viewer/annotation, signatures, translation or office document viewing |
| Media / screenshots | absent | `ElementPicker` selects DOM metadata; no capture pipeline | No picture-in-picture, background audio, screenshot capture, video controls or media dashboard |
| Performance / tab lifecycle | absent | single iframe per external page | No tab unloading/freezing, startup budget, process isolation, per-site resource controls or performance dashboard |
| Address bar as command surface | partial | omnibox handles `topos://`, plain search and URLs | No typed command grammar (Naver Whale `@`/`/`), no calculations, multi-URL open, PWA-install discovery or natural-language history search |
| Customization | partial | three Ludvig themes, scale, contrast, motion controls, Design view | No wallpapers, profiles, per-site settings, vertical tabs, command-palette configuration or workflow-level AI selection |
| Browser engine parity | absent | iframe webview with external-open fallback | No real navigation, cookies/site-data UI, downloads manager, context-menu parity, web app installation or DevTools/MCP integration |

## Where Topos falls short — prioritized

### P0 — blocks any claim of browser-grade behavior

1. **Real page rendering instead of an iframe.** Firefox, Chrome, Safari and every other surveyed
   browser render top-level documents. Topos cannot display a large share of the web because of
   frame-ancestor restrictions. This is the single largest shortfall and the prerequisite for
   almost every row above. A Tauri multi-webview or `WebviewWindow` per tab is the obvious path,
   with the iframe kept only as a fallback.
2. **A real tab and navigation model.** Workspace surfaces are not browser tabs. Chrome, Edge,
   Vivaldi, Zen and Floorp treat tab groups, split views and whole-window state as the unit of
   work; Topos has no per-tab history, no session restore and no linked panes.
3. **Explicit authority gates for agent action.** Chrome, Comet and Brave all pair agentic browsing
   with confirmation checkpoints, restricted action domains and inspectable logs. Topos has Ethos
   modes but no per-action approval UI or audit trail binding an agent step to the page it touched.
4. **Baseline site isolation and privacy posture.** Mullvad, Tor, LibreWolf, Bromite and DuckDuckGo
   make per-site partitioning, tracker blocking and private-by-default modes first-class. Topos has
   none of these as browser behavior.

### P1 — high-value for the stated agentic-workbench thesis

5. **Multi-tab context as AI input.** Chrome, Edge and Opera let assistants read the set of open
   tabs. The Topos Agent sees configured tools and the current prompt, not a workspace snapshot.
6. **An extension/automation contract with teeth.** Floorp exposes an optional MCP server and Chrome
   exposes DevTools MCP/WebMCP. Topos has plugin manifests but no runtime; the planned Kumo sibling
   package should expose its browser pool through MCP and agent tools rather than remain CLI-only.
7. **Omnibox command grammar.** qutebrowser, Naver Whale, Vivaldi and Brave turn the address field
   into a command surface. Topos's omnibox handles three input shapes and nothing else.
8. **Reader and document surfaces.** Reader modes, PDF handling and translation are now table
   stakes in the mainstream reports and are absent from Topos.
9. **Durable bookmarks and session data.** Starred pages vanish on restart; the bar itself was
   unconditional until the current change. Bookmarks, graph state and agent state deserve one
   versioned, exportable store.

### P2 — differentiators worth borrowing later

10. **Sync with passphrase and whole-window state** (Zen, Floorp, Firefox).
11. **Keyboard hinting, macros and named sessions** for automation-heavy users (qutebrowser).
12. **High-tab-count navigation**: thumbnail tabs, tab overview and hierarchical groups (Sleipnir,
    Waterfox, Vivaldi Mobile).
13. **Media parity**: PiP, background audio and a media dashboard (Samsung Internet, Cốc Cốc).
14. **Web app installation and management** from the shell (GNOME Web, Safari, Midori).
15. **A privacy-hardened profile** with uniform fingerprinting and letterboxing as testable
    invariants (Mullvad Browser).

## What Topos already does that compares well

- **Composable workflows.** The Canvas node graph plus tool registry goes further than the tab/AI
  integrations described in the mainstream reports; no surveyed browser exposes an editable
  workflow graph to the user.
- **Local-first authoring.** Notes can be imported and exported, code is opened from and saved to
  local files, and the Canvas graph persists in `localStorage` under `topos.graph`, matching the
  local-first direction called out in the alternative and niche reports.
- **Explicit policy intent.** Ethos and the runbook's contract-first process give Topos a named
  authority model before agent actions are added, even though the runtime gates are not complete.
- **Deterministic verification.** The Oujiji/test-validator pipeline gives the P0 work a repeatable,
  locally runnable verification path that does not depend on a live browser session.

## Follow-up

Track P0/P1 shortfalls in [issues.md](../docs/issues.md) as capability gaps, not as defects in the
current pass. Revisit this analysis after the browser engine decision recorded as deferred in
[todo.md](../docs/todo.md); several rows collapse once Topos renders real top-level documents.
