# Topos polish issues

Plan: https://github.com/LuxDevNet/topos/issues/1
All issues: https://github.com/LuxDevNet/topos/issues

Filed on the private repo. Open them as LuxDevNet. The `agnamolabs` login cannot see this repo.

Scope for every issue: the current window only. No new surface, store, provider, color, font, or shadow token.

## 01 — Spring padding does not run on open

Labels: look, motion. Plan 1.

`App.css` `.page` uses a fixed padding and `pageIn`. `--spring-pad-rest` and `--spring-pad-open` change on hover and focus only.

Done when opening a view runs one padding transition with `--spring-duration` and `--spring-ease`, and the content is visible on the first frame.

## 02 — Spring list does not match the CSS

Labels: consistency. Plan 2.

`registry.json` `policy.motion.springPadding.appliesTo` names shortcuts, tabs, and page transitions. Those rules do not use `--spring-pad`. Bookmark hover animates `--space-3` to `--space-4`.

Done when `appliesTo` lists only the selectors that transition the spring pad tokens.

## 03 — The work page does not fill the window

Labels: look. Plan 3.

`.page` is `min-height: 100%`. `.module` at `height: 100%` then has nothing to fill. Code, canvas, notes, and agent sit in a short box.

Done when those four are flex children of a page with `height: 100%`, and the textarea and canvas pane take the leftover space.

## 04 — Navigation focuses the wrapper

Labels: a11y. Plan 4.

`activate` in `App.tsx` calls `pageViewportRef.focus()` on a `tabIndex={-1}` div.

Done when focus lands on the opened tool's control. The wrapper is not focused.

## 05 — PageHead repeats the tab

Labels: look. Plan 5.

`PageHead` renders a 15px title, a 10.5px URL, and a 10px permission pill on every work view.

Done when work views render the tool only.

## 06 — Search has a second query field

Labels: look. Plan 6.

`Search.tsx` renders an input and a Search button under the omnibox, and `autoFocus` takes that input.

Done when the results page has no query form and the omnibox still submits into the list.

## 07 — The provider row sits on the results

Labels: look. Plan 7.

The provider `<select>` is always visible above the hits.

Done when that select is gone and the stored provider still runs the search.

## 08 — Extensions is an id dump

Labels: look. Plan 8.

The table is `.tbl` at 11px. Validation is the literal `ok` for every surface.

Done when the default table shows label and group at body size, without the stable id and without Validation.

## 09 — The Extensions card leaves the window empty

Labels: look. Plan 9.

`.page-narrow` caps the card at 960px and the card does not grow.

Done when the list uses the page height from 03.

## 10 — Settings is a poster

Labels: look, stability. Plan 10.

`SettingsView` shows ethos copy, a motion spec, WCAG lines, three hardcoded grant rows, and resource limits.

Done when the page keeps the ethos, theme, contrast, and motion controls that already exist, and the poster rows are gone.

## 11 — Hotkeys do not match the chrome

Labels: stability. Plan 11.

The key handler has no Ctrl+T or Ctrl+W. Ctrl+N opens Notes. `canvas.run` only opens the canvas. `registry.json` still labels Ctrl+Enter as run.

Done when Ctrl+T opens the new tab, Ctrl+W closes the active tab, and Ctrl+Enter on the canvas runs the graph. The registry string matches.

## 12 — Find counts and does not move

Labels: a11y. Plan 12.

The find effect counts matches in `innerText` and does not scroll.

Done when the count remains and the first match scrolls into view. No new index. Iframe documents are out.

## 13 — The star does not change the bar

Labels: stability. Plan 13.

`toggleStar` flips `bookmarked` state. The bar reads `REG.chrome.bookmarks`.

Done when the star adds or removes a chip on that bar. No bookmark database.

## 14 — Downloads are two fake files

Labels: look. Plan 14.

`SideDownloadsView` lists `Topos-0.1.0-arm64-setup.exe` and the matching msi.

Done when the panel says the list is empty.

## 15 — History pretends to be a browser history

Labels: look. Plan 15.

`SideHistoryView` prints session surface ids as visited.

Done when the panel lists the session ids without a fake status, and shows empty when the stack is empty. It still dies with the window.

## 16 — Memory numbers are canned

Labels: look. Plan 16.

`MemoryView` uses counts `[1, 4, 7, 12, 2, 0, 0]` and three fixed sentences.

Done when those are gone and the page is the empty state.

## 17 — Status numbers are painted

Labels: look. Plan 17.

`.bb-status` includes the literals `12.4k` and `03:12 / 30:00`.

Done when those two spans are gone.

## 18 — New Tab explains the spring

Labels: look. Plan 18.

`NewTabView` renders the card "Why it feels good".

Done when that card is gone.

## 19 — Code and canvas are insets, not the page

Labels: look. Plan 19.

Both sit under PageHead and page padding. Code is a textarea. Canvas has a toolbar and a pane.

Done when, after 03 and 05, each pane is the page. No new editor or node features.

## 20 — Work type is 10–11px

Labels: a11y, consistency. Plan 20.

Tables, chips, buttons, hints, and status use 10–11px.

Done when work body is 15px, meta is 13px, and the search title stays 18px.

## 21 — Six font families block first paint

Impact 24. Memory 5, speed 5, accessibility 4, consistency 5, stability 5.

`index.html` loads Schibsted Grotesk, Bricolage Grotesque, Instrument Sans, Inter, Cascadia Code, and JetBrains Mono from Google before paint. `type.ludvig.json` already has a system preset. Blue Ocean is already local.

Done when first paint requests no Google stylesheet. A chosen preset may load only its own family after the choice.

## 22 — The work card has no shadow

Impact 24. Memory 5, speed 5, accessibility 4, consistency 5, stability 5.

`--shadow-search` exists. `.panel`, the page, notes, and the code editor are flat borders. Overlays already use their own shadow tokens.

Done when the one work card uses `--shadow-search` and no new shadow is added.

## 23 — Chrome has no separation from the page

Impact 18. Memory 4, speed 3, accessibility 3, consistency 4, stability 4.

No `backdrop-filter` in `App.css`. The title bar, bookmark bar, and bottom bar share the page fill. This is last because blur can drop contrast and add a composite.

Done when those three bars blur over the existing `--menu` fill, the work surface stays sharp, and high contrast removes the blur. If bar text falls under the registry contrast, the bars stay opaque.

## 24 — Explanatory lines are still in the tools

Impact 25. Memory 5, speed 5, accessibility 5, consistency 5, stability 5.

Canvas hint, the widget drag sentence, and the settings and memory leads sit in the work.

Done when those strings are gone and the controls remain.

## 25 — The type ramp is not applied

Impact 25. Memory 5, speed 5, accessibility 5, consistency 5, stability 5.

Notes, agent, palette rows, and tree labels do not use the 13 / 15 / 18 ramp.

Done when each role uses one of those three sizes.

## 26 — The entrance hides the page, and the dot loops

Impact 23. Memory 5, speed 4, accessibility 4, consistency 5, stability 5.

`pageIn` starts at opacity 0. `.nt-brand i` runs `breathe` forever at 3.2s.

Done when the entrance is the spring padding from 01, the breathe animation is gone, and reduced motion still cuts the transition.

## 27 — Search results are not the page

Impact 24. Memory 5, speed 5, accessibility 5, consistency 5, stability 4.

After the form and the select, a status line and the list share the page with the rest of the chrome.

Done when the list is host, title, and snippet, with one status line, using `presentResults` as it is.

## 28 — Do not add an image load

Impact 24. Memory 5, speed 5, accessibility 4, consistency 5, stability 5.

There is no content `<img>` in the shell. `faviconGlyph` is `●`. Icons are inline.

Done when bookmarks and result hosts keep inline marks. No favicon or thumbnail request is added. Pages opened in the browser keep their own images.

## 29 — Focus rings disagree

Impact 24. Memory 5, speed 5, accessibility 5, consistency 5, stability 4.

`:focus-visible` is 2px `--function`. Nodes and theme cards also use `box-shadow: 0 0 0 1px`.

Done when the visible focus treatment is the one `:focus-visible` rule.

## 30 — Unmeasured numbers stay on screen

Impact 25. Memory 5, speed 5, accessibility 5, consistency 5, stability 5.

Fake counts and clocks are spread across status, memory, downloads, and Extensions validation.

Done when each unmeasured number is removed and not replaced.

## 31 — The bookmark bar repeats the rail

Impact 23. Memory 5, speed 5, accessibility 4, consistency 5, stability 4.

Work views show the rail, the tabs, the omnibox, the bookmark bar, and PageHead.

Done when code, canvas, notes, search, and agent hide the bookmark bar, and every hidden destination still has a key that already exists.

## 32 — Lists do not arrive

Impact 23. Memory 5, speed 4, accessibility 4, consistency 5, stability 5.

Search hits, note rows, and palette rows pop in with no shared motion. `pageIn` is the only entrance, and it fades.

Done when those rows share one transform on `--spring-ease`, at most 200ms, no opacity from 0, stagger capped at four rows. Reduced motion turns it off.
