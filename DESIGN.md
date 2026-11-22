# Topos Design v5 — Borders browser workspace

A browser-first UI driven by the **Borders** Obsidian community theme (`obsidian-html.html`). The chrome is Obsidian-Borders (titlebar tab strip, far-left ribbon, collapsible sidebar card, main card, bottom status/tool bar), but the main card is a **real browser**: tab strip, back/forward/reload/home, a primary omnibox, a bookmarks bar, and a page viewport. Topos capabilities are registry-driven. No Greek names appear in visible chrome.

Status: design only. No application source changed by this document.

## 0. Source of truth

| File | Role |
|---|---|
| `design/preview.html` | Interactive v5 prototype (Borders frame + browser chrome, registry-driven). |
| `design/registry.ludvig.json` | Spine: driver, shell slots, surfaces, nodes, tools, commands, policy, motion, delight. |
| `design/theme.ludvig.json` | Default deeper-teal theme (Ludvig blob). |
| `design/theme.deep.ludvig.json` | Dark deeper-teal alternate. |
| `design/theme.roses.ludvig.json` | Dusty-rose alternate. |
| `design/fonts/BlueOcean.ttf` | Wordmark/logo + terminal/log font. |
| `design/reference/grotesk-font-json.json` | Font family reference (why Schibsted Grotesk). |
| `C:\Users\gabri\Downloads\obsidian-html.html` | Primary visual driver — Borders theme export (chrome, spacing, icon language). |
| `C:\Users\gabri\Downloads\Oujiji — tools.html` | Secondary reference (Instrument Sans pairing). |
| `Z:\luxdev\ludvig\components\96220df5…png` | Attached Borders image reference. |

## 1. Visual driver fidelity (Borders)

- **Frame:** `--frame-bg` flat background, `0 8px 8px 0` outer padding, 40px titlebar, 38px ribbon, bordered cards with `--card-radius:12px` / `--tile-radius:9px`.
- **Icon language:** Lucide 24×24 inline SVG, `stroke-width:1.75`, `fill:none`, round caps — the exact icon set in `obsidian-html.html` (folder, grid, search, bookmark, document, code brackets, clock, download, bot, brain, settings, box). No letter glyphs. Icons are looked up from `surface.icon` (a stable id) rendered through one `icon()` function.
- **Fonts:**
  - Wordmark/logo: **Blue Ocean** (`@font-face` from `fonts/BlueOcean.ttf`).
  - Display/headers: **Schibsted Grotesk** (neo-grotesk, variable — from the grotesk reference).
  - UI/body: **Instrument Sans** (the secondary reference's pairing).
  - Code/mono: **Cascadia Code**, JetBrains Mono fallback.
  - Logs/terminal: **Blue Ocean**.
- **Palette:** deeper washed teal, low saturation, no neon. Default `--function:#2b585e`, frame `#cbdedb`, soft accent `#d5e9e4`. Dark alternate accent `#84c4ba`. Rose alternate `#7c5465`.

## 2. Browser-first chrome (the whole point)

This is a browser with a workspace inside it, not a tool-selection dashboard.

- **Tab strip** — workspace tabs in the titlebar (New Tab, Notes, Canvas, Agent), clickable, closable, keyboard `Ctrl+Tab` / `Ctrl+Shift+Tab`.
- **Navigation toolbar** — back, forward, reload, home, then the omnibox.
- **Omnibox** — the primary, obvious search. Accepts `topos://` addresses, plain search terms (open the search side panel), and `https://` URLs. Shortcuts `Ctrl+L` / `Ctrl+/`. Bookmark star + go button inline.
- **Bookmarks bar** — hidden by default under navigation, from `chrome.bookmarks`; `Ctrl+Alt+M` or the command palette shows or hides it and the choice persists; starring a page inserts a chip when the bar is shown; `Ctrl+D`.
- **Page viewport** — a real scrollable page area with `topos://` pages (New Tab, Notes, Canvas, Code, Agent, Memory, Settings, Extensions) and side-panel pages (Search, History, Bookmarks, Downloads).
- **Find in page** — `Ctrl+F`, live match count.
- **Left panel** — the original sidebar behaves as an auto-hiding status/tool bar: **bottom bar** peeks at 28px with live status (run state, A11Y, nodes, tokens, wall clock) and springs open to 154px on hover/focus or when pinned (`Ctrl+B`), with grouped surfaces + tools and a filter. The collapsible sidebar card is secondary (`Ctrl+Shift+B`).

## 3. Registry-driven architecture

`design/registry.ludvig.json` is the single spine. Code renders it; nothing is hardcoded in the renderer.

- `shell.slots` — titlebar, navigation, bookmarksbar, ribbon, sidebar, main, sidepanel, bottombar.
- `surfaces` — stable English ids, label, glyph, `icon`, group, placement, key, entry, capabilities, permissions, panels. Each declares capabilities/permissions but **grants no authority**.
- `nodes` — graph node types with ports, capabilities, permissions.
- `tools` — default tools (`web_search`, `cron_search`, `scheduled_search`, `node_map_search`, `notes_highlight_search`, `notes_list`, `canvas_run`, `file_read`, `file_write`) plus optional ones (`computer.screenshot`, `http.request`, `model.council.broadcast`).
- `commands` — palette + keyboard commands (`Ctrl+K`, `Ctrl+L`, `Ctrl+/`, `Ctrl+F`, nav, bookmark, bottom/sidebar toggles, theme/contrast/motion, settings).
- `policy` — Ethos modes, resource limits, accessibility, motion.
- `delight` — patterns + 20 applied principles.

Naming: Greek names are filesystem/internal aliases only; visible chrome uses plain language and stable English ids.

## 4. Ludvig blob conventions

`theme.*.ludvig.json` and partial `surface.theme` overrides follow:

- `--` CSS custom property keys only.
- Semantic groups: `theme.base`, `theme.styling`, `theme.typography`.
- Nested `gradient` / `pattern` / `opacity` objects.
- Empty string `""` means inherit (no override emitted).
- Partial surface/node overrides apply over the active theme.
- `codexTheme` mirrors the palette for code surfaces.

Theme cycling applies the full blob to `:root`; the default theme has no hardcoded surface accent overrides, so `--function` changes across wash → deep → roses.

## 5. Spring padding (signature motion)

Registry: `policy.motion.springPadding`.

| Token | Value |
|---|---|
| `--spring-pad-rest` | `8px` |
| `--spring-pad-open` | `13px` |
| `--spring-duration` | `460ms` |
| `--spring-ease` | `linear(...)` multi-stop spring (overshoot then settle) |

Applied to: omnibox, bottom bar peek/expand, sidebar tree items, bookmark chips, frequent shortcuts, tabs, and page transitions. Focus/hover/interaction expands padding with spring easing and settles. Respects reduced motion (`body.reduce` and `prefers-reduced-motion`) by disabling transitions/animation.

## 6. Applied fun/delight principles (top 20)

Sourced from Whitney Hess' 20 principles, Microsoft's five delight patterns (Playful, Attractive, Natural, Personal, Empowering), NN/g's three pillars, Apple HIG, and microinteraction practice. Registry `delight.principles`.

| # | Principle | Where it shows up |
|---|---|---|
| 1 | Stay out of the way | Auto-hiding bottom bar/sidebar; omnibox always reachable. |
| 2 | Present few choices | One search field; grouped tools with filter. |
| 3 | Limit distractions | Quiet low-saturation palette; no neon. |
| 4 | Group related objects | Navigation + omnibox together; related panels in groups. |
| 5 | Visual hierarchy matches need | Page title → controls → content; clear card borders. |
| 6 | Familiar browser metaphors | Tabs, back/forward, address bar, bookmarks, find-in-page. |
| 7 | Obvious search | Omnibox + New Tab search + command palette. |
| 8 | Immediate feedback | Tab pop, run status, live find count, spring responses. |
| 9 | Spring padding | Signature motion across interactive surfaces. |
| 10 | Playful but purposeful | Spring overshoot, icon micro-transform, only on interaction. |
| 11 | Personality without noise | Blue Ocean wordmark, warm greeting, restrained color. |
| 12 | Warm, human microcopy | "Good to see you, Gabe." / "your trail starts here." |
| 13 | Delightful progress | Canvas run animates node status + streaming log. |
| 14 | Reversible by default | Star/unstar, pin/unpin, theme cycle, edit/preview. |
| 15 | Reduce perceived latency | Instant client-side rendering; no blocking spinners. |
| 16 | Visible status and next step | Bottom bar status + hint ("Ctrl+B pins · Ctrl+L searches"). |
| 17 | Surprise used sparingly | One signature easing, one brand flourish. |
| 18 | Personalisation the user controls | Themes, text scale, contrast, motion toggles. |
| 19 | Empowerment over decoration | Every flourish maps to an action or state. |
| 20 | Credibility through transparency | Visible tool calls, grants, audit, sources in agent. |

## 7. Accessibility

- Target **WCAG 2.2 AA**, enhanced **AAA** high-contrast mode.
- Visible 2px focus ring; ≥28px targets.
- Live-region announcements for navigation/theme/motion changes.
- Reduced motion toggle (`Ctrl+Shift+M`) + `prefers-reduced-motion`.
- Text scales `[1, 1.125, 1.25, 1.5]` (`A-` / `A+`).
- Full keyboard operation (palette, nav, tabs, tools, find, toggles).
- No color-only signals (icons + text labels + status text).

## 8. Acceptance checklist (design + future implementation)

Browser-first:
- [x] Obvious omnibox / address bar + search (also on New Tab).
- [x] Tabs, back/forward/reload/home, bookmarks bar, real page viewport.
- [x] Find in page with match count.
- [x] Left panel replaced by auto-hiding bottom status/tool bar; sidebar secondary.

Borders fidelity:
- [x] Borders frame tokens, card borders, ribbon, tab strip.
- [x] Lucide SVG icons from `surface.icon`, no letter glyphs.
- [x] Blue Ocean wordmark/logo; Schibsted Grotesk + Instrument Sans; Cascadia Code; Blue Ocean logs.
- [x] Deeper teal (~20% deeper), low saturation, no neon.

Registry + Ludvig:
- [x] All surfaces/nodes/tools/commands/shell slots/policy/themes declared in JSON.
- [x] Renderer reads registry; no hardcoded surfaces/colors.
- [x] `--` keys, semantic groups, nested gradient/pattern/opacity, empty = inherit, partial overrides.

Fun + motion:
- [x] Spring padding (8→13px, 460ms spring) on omnibox, bottom bar, tree items, chips, shortcuts, tabs, pages.
- [x] 20 applied principles documented and visible.
- [x] Reduced-motion respected.

A11y:
- [x] WCAG 2.2 AA target, AAA option, focus ring, 28px targets, live region, 4 text scales, keyboard-only, no color-only signals.

Functional checklist (implementation target, after approval):
- [ ] Default web search; notes in `localStorage`.
- [ ] SearXNG integration.
- [ ] Notes + code file open/edit/save.
- [ ] Canvas code execution with resource limits/checkpointing.
- [ ] Perplexity-style agent: sources, steps, related questions, custom base URL/key/model/system prompt.
- [ ] Default tools list active; Ethos grants authority (registry declares only).
- [ ] Installed plugin adapts UI via Ethos grants; default self-edit `approval required`, diff/preview/revert.

## 9. Out of scope / decisions

- Rust-native Chromium (CDP/CEF) is the forward target; current MVP uses Tauri 2 + WebView2 with an iframe browser. No C++ bridge tree.
- Memory is Topos-owned; Mneme is a registry label only.
- Model council aligned with Hermes + Perplexity; catalog source `codice_provider_model_catalog`. Not in MVP.
- Release = local `releases/` artifacts + committed installer; no GitHub remote/push/Release.
- Implementation (`topos/src`) is off-limits until explicit approval after design sign-off.
