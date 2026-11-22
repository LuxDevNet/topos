# Topos polish plan

GitHub: https://github.com/LuxDevNet/topos/issues/1
Issues: https://github.com/LuxDevNet/topos/issues

Make the window that already exists feel finished. No new surfaces, tools, providers, stores, or packaging.

Scores are 1–5. Higher is safer. Impact is the sum of memory, loading and speed, accessibility, consistency, and feature stability. Do the higher scores first. Items that name the same change are one edit.

## Out of this plan

- New pages, a download manager, a history database, a bookmark database, a hotkey editor, or a browser-settings product.
- Remote favicons, result thumbnails, or any new image request.
- New colors, fonts, shadows, or motion durations. Use tokens already in `theme.chrome.json`, `theme.*.json`, and `type.ludvig.json`.
- The old 30-item scaling list beyond this: the existing code textarea and canvas fill the viewport. No minimap, gutter product, LSP, or n8n node library.
- Security highs, marketplace kits, cron, memory-ladder implementation, web-store sync, packaging, and publish.

## Order

1. **Quiet the lies** — 30, 24, 18, 17, 16, 14, 15, 10, 8. Remove essays, fake numbers, and the permission pill. Leave an empty line where a real list does not exist yet.
2. **One work surface** — 3, 9, 19. The open tool fills the page. Page padding is the only inset.
3. **One search** — 6, 7, 27. The omnibox is the query. The page is the list.
4. **Chrome gets out of the work** — 5, 31. Tabs, omnibox, and the icon rail stay. PageHead and the bookmark bar leave work views.
5. **Type** — 20, 25. One ramp taken from sizes already in `App.css`: 13, 15, 18.
6. **Paint** — 21, 22, 28, 23. Stop the font request, then elevation, then no images, then refraction on the chrome only.
7. **Motion, once** — 1, 2, 26, 32. The page springs open. Nothing loops.
8. **Focus and the keys for buttons that exist** — 4, 29, 11, 12, 13.

## The twenty failures

| ID | Failure | Files | Done when |
| --- | --- | --- | --- |
| 1 | Spring padding does not run when a view opens. Rest 8px and open 13px only change on hover or focus. | `App.css` `.page`, `theme.chrome.json` | Opening a view runs one padding transition on `--spring-duration` and `--spring-ease`. Content is visible on the first frame. |
| 2 | The registry says spring padding covers shortcuts, tabs, and page transitions. Those rules do not use `--spring-pad`. Bookmarks animate `--space-3` to `--space-4`. | `registry.json` `policy.motion`, `App.css` | `appliesTo` matches the selectors that actually transition `--spring-pad-rest` to `--spring-pad-open`. |
| 3 | `.page` is `min-height: 100%` inside a scroller, so code, canvas, notes, and agent do not fill the window. | `App.css` `.page`, `.module` | Those four modules are `height: 100%` flex children. The textarea and the canvas pane take the leftover space. |
| 4 | Navigation calls `focus()` on `#pageViewport` (`tabIndex={-1}`). | `App.tsx` `activate` | Focus moves to the control inside the opened tool. The wrapper is not focused. |
| 5 | `PageHead` repeats the tab label, the URL, and a permission string above every work view. | `PageViews.tsx`, `App.tsx` `renderPage` | Work views render the tool only. New Tab may keep its own title. |
| 6 | Search paints a second query field and a Search button under the omnibox. | `Search.tsx`, `App.tsx` | The results page has no query form. Submitting the omnibox still opens the list. |
| 7 | A provider select stays above the hits. | `Search.tsx` | The select is gone from the results page. The stored provider still drives the search. |
| 8 | Extensions is an 11px table of stable ids, and Validation is the string `ok` on every row. | `PageViews.tsx` `ExtensionsView`, `.tbl` | The modules list shows label and group at the body size. The Validation column and the stable id are not on the default table. |
| 9 | The Extensions card stops and the rest of the window is empty. | `.page-narrow` | The list uses the page height from item 3. |
| 10 | Settings prints ethos essays, a motion spec, WCAG lines, three hardcoded grant rows, and resource limits. | `SettingsView` | The page shows the controls that already exist: ethos mode, theme, contrast, motion. The poster rows are gone. |
| 11 | Ctrl+T and Ctrl+W do not exist. Ctrl+N opens Notes. Ctrl+Enter is labeled "Run canvas" and only opens the canvas. | `App.tsx` key handler, `registry.json` `commands` | Ctrl+T opens the new tab surface. Ctrl+W closes the active tab. Ctrl+Enter on the canvas runs the graph that is already there. The registry key matches the handler. |
| 12 | Ctrl+F counts substring matches in `innerText` and does not move to one. | `App.tsx` find effect | The count stays. The page scrolls the first match into view. No new index and no iframe find. |
| 13 | The star flips React state and does not change the bookmark bar. The bar is the four `registry.json` entries. | `toggleStar`, bookmark bar | The star adds or removes a chip on the bar already on screen. No bookmark database. |
| 14 | Downloads lists two hardcoded ARM64 installer rows. | `SideDownloadsView` | The panel says the download list is empty. The fake filenames are gone. |
| 15 | History is this session's surface ids, labeled visited. | `SideHistoryView` | The panel lists those ids without the fake "visited" status, or it is empty when the stack is empty. It still dies with the window. |
| 16 | Memory shows counts `[1, 4, 7, 12, 2, 0, 0]` and three canned sentences. | `MemoryView` | Those numbers and sentences are gone. The page is the empty state. |
| 17 | The status bar prints `TOKENS 12.4k` and `WALL 03:12 / 30:00`. | `App.tsx` `.bb-status` | Those two spans are gone. Ready, contrast, and the real node count may stay. |
| 18 | New Tab includes a card titled "Why it feels good". | `NewTabView` | That card is gone. The shortcut row and the search field remain. |
| 19 | Code is a textarea and canvas is a small pane, both under page padding and PageHead. | `Code.tsx`, `Canvas.tsx`, `App.css` | After items 3 and 5, the editor and the canvas pane are the page. No new editor features. |
| 20 | Work text is 10–11px. Titles are 15px. | `App.css` | Work body, tables, notes, and code use 15px. Meta uses 13px. The search title stays 18px. No new size. |

## Twelve more, by impact

| ID | Impact | M | S | A | C | St | Change |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 24 | 25 | 5 | 5 | 5 | 5 | 5 | Delete leftover explanation: canvas hint sentence, widget "Drag the widget…" line, settings lead, memory lead. |
| 25 | 25 | 5 | 5 | 5 | 5 | 5 | Apply the ramp in item 20 to notes, agent, palette rows, and tree labels. One size per role. |
| 30 | 25 | 5 | 5 | 5 | 5 | 5 | Anywhere a number is not measured, remove the number. Do not replace it with a new metric. |
| 21 | 24 | 5 | 5 | 4 | 5 | 5 | `index.html` requests six Google families before paint. Load none of them up front. The system preset in `type.ludvig.json` is the first paint. A chosen preset may fetch only its own family after the choice. |
| 22 | 24 | 5 | 5 | 4 | 5 | 5 | `.panel`, the page, notes, and the code editor are flat 1px borders. Give the single work card `--shadow-search`. Do not add a shadow token. |
| 27 | 24 | 5 | 5 | 5 | 5 | 4 | Search results are the list: host, title, snippet. Status is one line. Same data as `presentResults`. |
| 28 | 24 | 5 | 5 | 4 | 5 | 5 | No `<img>` and no favicon request. Marks stay the inline icons and `faviconGlyph`. External pages keep their own images. |
| 29 | 24 | 5 | 5 | 5 | 5 | 4 | One focus ring, the existing `:focus-visible` 2px `--function`. Remove the extra `0 0 0 1px` rings on nodes and theme cards. |
| 26 | 23 | 5 | 4 | 4 | 5 | 5 | Replace `pageIn` opacity 0 with the spring padding from item 1. Stop the infinite `breathe` on the New Tab dot. `prefers-reduced-motion` keeps the current cut. |
| 31 | 23 | 5 | 5 | 4 | 5 | 4 | On code, canvas, notes, search, and agent, hide the bookmark bar. The rail, tabs, and omnibox stay, and every hidden destination remains on a key that already exists. |
| 32 | 23 | 5 | 4 | 4 | 5 | 5 | Search hits, note rows, and palette rows share one transform on `--spring-ease`, at most 200ms, no opacity from 0, stagger of four rows. Reduced motion turns it off. |
| 23 | 18 | 4 | 3 | 3 | 4 | 4 | Title bar, bookmark bar, and bottom bar get one backdrop blur over the existing `--menu` fill. The work surface stays sharp. High contrast removes the blur. If the bar text drops under the contrast already declared in the registry, ship the bars opaque. |

Item 23 is last on purpose. It is the only one that can cost contrast and a composite layer.

## Same change, do not do twice

- 1, 2, and 26 are the spring.
- 6, 7, and 27 are the search page.
- 5 and 31 are chrome leaving the work.
- 20 and 25 are the type ramp.
- 8, 18, and 24 are clutter copy.
- 14, 16, 17, and 30 are fake figures.
- 3, 9, and 19 are the fill.

## Check

Open the native window. New Tab, Search, Notes, Code, Canvas, Agent, Settings, Extensions. The work fills the window, type is the ramp above, no essay and no painted metric, one shadow on the work card, the page settles once. Reduced motion and high contrast still show the same layout with no blur and no transition.
