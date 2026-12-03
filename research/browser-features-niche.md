# Niche browser feature research

## Scope and sources

This report covers **19 browsers** (>= 12). Only official project sites, official release posts, official documentation, and official project repositories were consulted. No third-party summaries were used as evidence. Fetch notes and limitations are recorded after the table.

| Browser | Official source URLs consulted | What was covered |
| --- | --- | --- |
| Tor Browser | https://blog.torproject.org/new-release-tor-browser-140/ ; https://www.torproject.org/torbrowser/ | Circuit isolation, fingerprinting defenses, HTTPS-First, prefetch policy, security levels, Android circuit control, media restoration |
| Mullvad Browser | https://mullvad.net/en/browser/mullvad-browser ; https://mullvad.net/en/browser/hard-facts | Uniform fingerprinting, letterboxing, first-party isolation, private mode, bundled extensions, telemetry removal, DoH, New Identity |
| Ungoogled Chromium | https://github.com/ungoogled-software/ungoogled-chromium | Google service removal, domain substitution, binary pruning, No Search provider, forced popup-to-tab behavior, manual flags |
| Konqueror | https://apps.kde.org/konqueror/ | Unified file/web browsing, split views, KParts, KIO protocols, service menus, AdBlocker plugin |
| GNOME Web | https://release.gnome.org/49/ | Ad-block lists, site menu, reading time, OpenSearch, smartcard/password UI, web app controls, bookmark editing, in-page search |
| qutebrowser | https://qutebrowser.org/ | Vim-style keyboard driving, hinting, commands/macros/sessions, userscripts, screenshots, pdf.js, QtWebEngine |
| Falkon | https://falkon.org/about ; https://falkon.org/posts/2025/2025-04-18-falkon-25-04-release-notes | Built-in AdBlock, tabs and VerticalTabs, sidebar bookmarks/history, color-scheme option, input-method hints, URL-on-hover |
| Otter Browser | https://otter-browser.org ; https://github.com/OtterBrowser/otter-browser/blob/master/README.md ; https://github.com/OtterBrowser/otter-browser/blob/master/CHANGELOG | Classic Opera-inspired UI, content-blocking profiles, OPML import, feed reader, view-feed preview, toolbar icon customization, QtWebEngine |
| SeaMonkey | https://www.seamonkey-project.org/ ; https://www.seamonkey-project.org/doc/features | All-in-one suite, tabbed browsing, integrated mail/news/feeds/IRC, HTML editing, add-ons, project Sync documentation |
| Pale Moon | https://www.palemoon.org/ ; https://www.palemoon.org/technical.shtml ; https://www.palemoon.org/roadmap.shtml | Goanna/UXP fork, AVX optimization, legacy extension support, NPAPI, disabled WebRTC/DRM/in-browser PDF, own Sync service, security indicators |
| Midori | https://github.com/midori-browser/core/blob/master/README.md ; https://www.midori-browser.org/features | Adblock lists, private browsing, cookie/script controls, 1000-tab capability, web apps, side panels, userscripts/styles, cross-browser extensions, WebKit tools |
| Yandex Browser | https://browser.yandex.com/help/en/search-and-browse/smart-string ; https://browser.yandex.com/help/en/about/new.md ; https://browser.yandex.com/help/en/llms.txt | SmartBox, YandexGPT neural tools, summaries, tab groups, tracker blocking, password checks, QR in video, image translation, RTX upscaling, data sync |
| Samsung Internet | https://developer.samsung.com/browser/android/overview.html ; https://developer.samsung.com/browser/android/ai-feature-overview.html ; https://developer.samsung.com/browser/release-note.html | AI Summarize rules, extension framework, ad blocker guide, dark mode, video assistant, WebAssembly, Gear VR sharing, content cards, download manager |
| Naver Whale | https://help.whale.naver.com/en/desktop/store/ ; https://help.whale.naver.com/en/desktop/dualtab/ ; https://changelog.whale.naver.com/desktop/v4.29.282.14 ; https://help.whale.naver.com/en/mobile/features/viewdocuments/ ; https://policies.whale.naver.com/en/privacy-whitepaper | AI sidebar, Dual Tab linking, command grammar, extensions, sync passphrase, Capture, document viewer, vertical tabs, mouse gestures |
| Cốc Cốc | https://coccoc.com/en/desktop/features ; https://coccoc.com/en/mobile/features ; https://coccoc.com/en/privacy-security ; https://coccoc.com/en/pip | Adblock, Incognito with Tor, browser lock, safe browsing feeds, tab groups, split view, inactive-tab freezing, encrypted sync, PiP/background audio, translation |
| Vivaldi Mobile | https://vivaldi.com/blog/vivaldi-on-mobile-8-2/ ; https://vivaldi.com/blog/vivaldi-on-mobile-8-3/ ; https://vivaldi.com/blog/android/releases | Full Android extension support, two-level tabs, Speed Dials, Notes, Sync, Safari import, desktop mode, ad/tracker blocker, Privacy Dashboard, media controls |
| Bromite | https://www.bromite.org/ ; https://www.bromite.org/doh ; https://www.bromite.org/custom-filters ; https://www.bromite.org/news/2021-10-27-bromite-user-scripts-feature-released ; https://www.bromite.org/system_web_view ; https://github.com/bromite/bromite/blob/master/README.md | Ad blocking, fingerprinting mitigations, DoH, custom filters, user scripts, proxy configuration, auto-update, SystemWebView, minimal UI |
| SRWare Iron | https://www.srware.net/iron/ | Quiet-by-default privacy posture, Blink engine, performance optimizations, clean installation, cross-platform availability |
| Sleipnir | https://www.fenrir.co.jp/sleipnir/ | Thumbnail tabs, Thumb-roll, TiledTab, auto-grouping, Portal Field, 54px toolbar, gestures, Chrome extensions, bookmark sync, local RSS recommendations |

Fetch notes and limitations:

- `https://midori-browser.org/features` and `https://midori-browser.org/faqs` returned HTTP 521. Midori is still covered using the official project repository README instead.
- `https://whale.naver.com/` returned no readable body. Naver Whale is covered using official Naver help pages, changelog, and privacy whitepaper.
- Kiwi Browser was not included. Its official site resolves to the archived project repository, which contains only an archival and migration notice with no feature inventory, so there was not enough official source material for concrete capabilities.
- Some official release-note URLs contain date-like path segments; those are source identifiers, not timestamps or recency claims. No timestamps or relative-time statements are made in this report.

## Capability matrix

### Tor Browser

- **Privacy/Security**
  - Routes traffic through the Tor network with per-site circuit isolation so separate sites use separate circuits.
  - Applies fingerprinting protections and anti-tracking defenses at the browser layer.
  - Uses HTTPS-First behavior to upgrade connections to encrypted ones where possible.
  - Disables network prefetch to avoid unsolicited requests that can leak browsing context.
  - Exposes adjustable security levels for trading site functionality against hardening.
  - Built on a supported ESR base with external security auditing.
- **Media/Screenshots**
  - Restores screenshot capture and picture-in-picture playback on the Android release.
- **Tabs/Workspaces**
  - Provides an explicit "New circuit for this site" action on Android for per-site circuit renewal.

### Mullvad Browser

- **Privacy/Security**
  - Designed so users present a uniform fingerprint, reducing cross-user distinguishability.
  - Applies resist-fingerprinting measures and letterboxing to normalize window geometry.
  - Enables first-party isolation so third-party contexts are partitioned per top-level site.
  - Runs in private mode by default rather than persisting browsing state between sessions.
  - Ships uBlock Origin and NoScript preinstalled for content control.
  - Removes telemetry and Google-dependent integrations from the distribution.
  - Supports DNS-over-HTTPS and configurable security levels.
- **Customization**
  - Offers a New Identity action to discard session state and start with a fresh profile.

### Ungoogled Chromium

- **Privacy/Security**
  - Removes integration with Google web services at build and patch level.
  - Applies domain substitution so upstream service endpoints are replaced with inert placeholders.
  - Prunes binary components and bundled resources that are not needed for local browsing.
  - Ships a "No Search" provider option that avoids routing typed text to a search service.
- **Tabs/Workspaces**
  - Forces popup windows into tabs to preserve a consistent tab-based navigation model.
- **Customization**
  - Keeps many behavior changes behind manually set command-line flags or build options instead of silent defaults.

### Konqueror

- **Tabs/Workspaces**
  - Combines web browsing and file management in the same window and tab system.
  - Supports split views for viewing multiple documents or locations side by side.
- **Search/URL bar**
  - Uses KIO to address remote protocols such as FTP and SFTP through the same location bar as web URLs.
  - Exposes Service menus that attach context actions to files and web content.
- **Extensions**
  - Embeds reusable components through the KParts framework, letting applications contribute viewable content.
- **Privacy/Security**
  - Includes an AdBlocker plugin for filtering unwanted page content.

### GNOME Web

- **Privacy/Security**
  - Integrates ad-block list support in the browser settings.
  - Provides combined smartcard and password handling in its security user interface.
- **Reading/PDF**
  - Displays an estimated reading time for pages.
  - Includes in-page search for locating text within the current document.
- **Search/URL bar**
  - Supports OpenSearch so site-provided search plugins can be added.
  - Uses a per-site menu for site-specific controls and permissions.
- **Sync/Devices**
  - Exposes web app installation and management controls for launching sites as standalone apps.
- **Downloads/History/Bookmarks**
  - Supports direct bookmark editing from the interface.

### qutebrowser

- **Dev/Automation**
  - Drives the entire browser through Vim-style modal keyboard commands.
  - Uses hinting to activate links and elements by keyboard without a mouse.
  - Provides commands, macros, and named sessions for repeatable navigation workflows.
  - Supports userscripts that hook into page and browser events.
- **Media/Screenshots**
  - Offers screenshot capture as a command that can be bound and scripted.
- **Reading/PDF**
  - Includes pdf.js for in-browser PDF rendering.
- **Performance**
  - Uses QtWebEngine as its rendering backend.

### Falkon

- **Privacy/Security**
  - Enables a built-in AdBlock plugin by default.
- **Tabs/Workspaces**
  - Provides standard tabs plus a VerticalTabs plugin for vertical tab placement.
- **Downloads/History/Bookmarks**
  - Shows bookmarks and history in a sidebar, with URL display when hovering over items in menus or the sidebar.
- **Customization**
  - Adds a preferred color-scheme option so pages can be forced to a chosen light or dark appearance.
  - Supplies input-method hints on URL and search fields so on-screen keyboards present appropriate symbols.
- **Performance**
  - Built as a lightweight QtWebEngine browser with modest resource expectations.

### Otter Browser

- **Tabs/Workspaces**
  - Recreates the classic Opera 12 interface model for dense, power-user tab layouts.
- **Privacy/Security**
  - Supports content-blocking profiles, including adding profiles through the `abp:` protocol and validating profile checksums.
- **Downloads/History/Bookmarks**
  - Includes a feed reader with Atom and RSS 2.0 parsing, categories, and preview before subscribing via `view-feed:`.
  - Imports OPML files to migrate feed subscriptions.
- **Dev/Automation**
  - Uses a QtWebEngine backend with handling for print requests initiated by pages.
- **Customization**
  - Allows custom icons for toolbar entries and fine-grained control over the classic-style interface.

### SeaMonkey

- **Tabs/Workspaces**
  - Provides tabbed browsing for keeping multiple pages open at once.
- **Dev/Automation**
  - Includes an HTML editor for authoring and maintaining web documents.
- **Downloads/History/Bookmarks**
  - Bundles an advanced email client, newsgroup client, feed reader, and IRC chat alongside the browser.
- **Sync/Devices**
  - Documents and offers project-run Sync for moving profile data between installations.
- **Extensions**
  - Uses a dedicated SeaMonkey add-on catalog for extensions and themes.

### Pale Moon

- **Privacy/Security**
  - Explicitly avoids less secure network features such as 0-RTT and QUIC.
  - Disables WebRTC, in-browser DRM, and a Windows background maintenance service by design.
  - Provides enhanced security indicators covering padlock state, styling, domain, and IDN display.
  - Offers safe-mode and recovery dialogs with multiple repair options.
- **Performance**
  - Optimizes for relatively recent CPUs and uses AVX-capable instruction paths.
  - Uses the Goanna rendering engine on the UXP platform with fast scripting and page rendering.
- **Extensions**
  - Maintains compatibility with many legacy Firefox extensions and exposes low-level APIs to extension developers.
  - Continues full support for NPAPI plugins.
- **Customization**
  - Offers extensive navigation-control and tab-strip options, graphical tab switching with quick search, and support for Personas and Complete Themes.
- **Reading/PDF**
  - Supports JPEG-XL, SVG, Canvas, and CSS downloadable fonts while recommending an external PDF reader instead of an integrated one.
- **Sync/Devices**
  - Runs its own Sync client and server, intentionally incompatible with the Firefox Sync account model.

### Midori

- **Privacy/Security**
  - Supports adblock filter lists, private browsing, and management of cookies and scripts.
- **Tabs/Workspaces**
  - Advertises the ability to open a very large number of tabs immediately.
  - Provides customizable side panels for auxiliary content.
- **Extensions**
  - Supports Greasemonkey-style user scripts and user styles.
  - Accepts cross-browser web extensions compatible with Chrome, Firefox, Opera, and Vivaldi.
- **Dev/Automation**
  - Includes web developer tools powered by WebKit.
- **Customization**
  - Offers easy creation of web apps from sites.
- **Performance**
  - Targets lightweight operation on low-power embedded hardware as well as desktop machines.

### Yandex Browser

- **Agent/AI**
  - Integrates YandexGPT neural tools for text, audio, and video tasks such as editing, translation, summarization, text-to-speech, and creative processing.
  - Summarizes YouTube videos, articles, and texts, including timestamped video highlights.
- **Search/URL bar**
  - Centers input on SmartBox, a combined URL and search field with a changeable default engine that cannot be removed.
- **Tabs/Workspaces**
  - Groups tabs into bookshelf-like sets for separate contexts such as work and travel.
- **Privacy/Security**
  - Uses YTP technology to reveal and block third-party trackers that may transfer personal data.
  - Checks saved passwords for weakness, duplication, or exposure and offers replacement.
- **Media/Screenshots**
  - Recognizes QR codes inside videos and can copy or follow the encoded link.
  - Supports NVIDIA RTX Super Resolution to upgrade low-resolution video playback.
- **Reading/PDF**
  - Translates text embedded in images through the built-in translator.
- **Sync/Devices**
  - Provides documented data sync between devices.

### Samsung Internet

- **Agent/AI**
  - Provides a Summarize action for webpages, with cloud processing that is not stored by Samsung and explicit exclusions for short pages, paid content marked `isAccessibleForFree=False`, and `noindex` pages.
- **Extensions**
  - Maintains an official extension development guide and a dedicated ad blocker guide for mobile extensions.
- **Privacy/Security**
  - Surfaces per-site privacy information in the browsing interface.
- **Customization**
  - Includes dark mode and a video assistant for playback handling.
- **Dev/Automation**
  - Supports WebAssembly and documents platform capabilities for web developers.
- **Sync/Devices**
  - Integrates with Gear VR for sharing bookmarks and video history.
- **Downloads/History/Bookmarks**
  - Includes a download manager and content cards for saved material.

### Naver Whale

- **Agent/AI**
  - Offers an AI chat sidebar with summarization and translation of the current page.
- **Tabs/Workspaces**
  - Implements Dual Tab with a linked mode where a link clicked in the left pane opens in the right pane.
  - Supports vertical tabs, a sidebar, and expand/collapse of Dual Tab panes on small screens.
- **Search/URL bar**
  - Uses `@` to reference open tabs, `/` for quick commands, and natural-language queries over local history.
- **Extensions**
  - Provides the Whale Store and accepts most Chrome extensions through a compatible store, including sidebar extensions and extension sync.
- **Sync/Devices**
  - Supports a sync passphrase for protected synchronization.
- **Media/Screenshots**
  - Includes a Capture tool for screen content.
- **Reading/PDF**
  - Views DOCX, PDF, and HWP documents and provides translation features.
- **Customization**
  - Offers skins, dark mode, mouse gestures, and a Multiplay feature for coordinated windows.

### Cốc Cốc

- **Privacy/Security**
  - Filters ads, trackers, and malicious ad threats through Adblock on desktop, mobile, and TV.
  - Provides Incognito with Tor on desktop so requests pass through Tor relays rather than a direct connection.
  - Locks Incognito tabs or the whole browser using a separate PIN or device Touch ID / Face ID.
  - Combines safe-browsing data from Cốc Cốc, the National Cyber Security Center, ChongLuaDao.vn, and the user community for site verification and unsafe-site warnings.
- **Tabs/Workspaces**
  - Supports tab groups, split view, and freezing of inactive tabs.
- **Sync/Devices**
  - Synchronizes history, bookmarks, and saved passwords encrypted under the user account.
- **Media/Screenshots**
  - Supports picture-in-picture playback and background audio.
- **Search/URL bar**
  - Provides multi-language translation.
- **Downloads/History/Bookmarks**
  - Includes video download capabilities.

### Vivaldi Mobile

- **Extensions**
  - Supports full desktop-class extension installation on Android.
- **Tabs/Workspaces**
  - Organizes browsing with two levels of tabs plus Speed Dials for frequent destinations.
- **Privacy/Security**
  - Ships a redesigned Ad and Tracker Blocker and a Privacy Dashboard.
- **Downloads/History/Bookmarks**
  - Includes Notes and Safari import for moving existing data.
- **Customization**
  - Offers desktop mode for requesting full-site layouts and configurable start screens.
- **Sync/Devices**
  - Provides Sync across installations.
- **Media/Screenshots**
  - Adds smarter media controls for Android playback.
- **Performance**
  - Delivers a substantial performance upgrade on the iOS build.

### Bromite

- **Privacy/Security**
  - Builds ad blocking and privacy enhancements into a Chromium fork with no-clutter goals.
  - Applies fingerprinting mitigations and avoids privacy-invasive services.
- **Search/URL bar**
  - Supports DNS-over-HTTPS for name resolution privacy.
- **Extensions**
  - Supports custom ad-block filter lists and user scripts.
- **Dev/Automation**
  - Offers proxy configuration and a separate SystemWebView package.
- **Downloads/History/Bookmarks**
  - Supports automatic updates.
- **Customization**
  - Keeps UI changes minimal to avoid turning the browser into an advertising surface.

### SRWare Iron

- **Privacy/Security**
  - Positions itself as a browser that can stay quiet, disclosing only information the user chooses to give.
- **Performance**
  - Uses the Blink engine with additional optimizations for fast page rendering.
- **Customization**
  - Emphasizes a clean installation without bloatware and a simple single-purpose application.
- **Sync/Devices**
  - Available across Windows, Android, Linux, and macOS.

### Sleipnir

- **Tabs/Workspaces**
  - Uses thumbnail tabs that show page content directly, plus a Thumb-roll mechanism for moving across many open tabs at once.
  - Provides TiledTab for an overview of large tab sets and automatic grouping of related tabs opened from links.
  - Supports tab protection badges, favorite-tab collections, and Site Updates in new tabs powered by RSS.
- **Search/URL bar**
  - Uses a Portal Field that groups candidates by site and can surface a target page after a few typed characters.
- **Customization**
  - Keeps a very slim toolbar and supports mouse-button gestures, touch gestures, and custom search services.
- **Extensions**
  - Supports Google Chrome extensions on Windows and includes a web inspector for page inspection.
- **Sync/Devices**
  - Synchronizes bookmarks across Windows, iPhone, iPad, and Android installs.
- **Reading/PDF**
  - Applies custom font rendering for text clarity and derives new-tab recommendations locally.
- **Performance**
  - Uses the Blink engine for fast and robust rendering.

## Distinctive / differentiating features

- **Tor Browser** — Per-site circuit isolation; explicit "New circuit for this site" on Android; ESR-based hardened build with prefetch disabled.
- **Mullvad Browser** — Uniform fingerprint and letterboxing; private mode with first-party isolation by default; uBlock Origin and NoScript bundled with telemetry removed.
- **Ungoogled Chromium** — Domain substitution of upstream service endpoints; binary pruning of bundled components; "No Search" provider that avoids search routing.
- **Konqueror** — File manager and web browser unified in one component system; KParts/KIO extensibility; split views across local and remote locations.
- **GNOME Web** — Reading-time estimate on pages; integrated ad-block lists; web app management controls from the browser.
- **qutebrowser** — Fully modal Vim-style navigation; keyboard hinting for all page elements; scriptable commands, macros, and sessions.
- **Falkon** — Default-on built-in AdBlock; vertical tabs through an official plugin; KDE-style lightweight QtWebEngine design.
- **Otter Browser** — Deliberate revival of the classic Opera 12 interface; feed reader with OPML import and `view-feed:` preview; checksum-validated content-blocking profiles.
- **SeaMonkey** — Full internet suite rather than a standalone browser; browser plus mail, news, feeds, IRC, and HTML editor; project-run Sync.
- **Pale Moon** — Independent Goanna/UXP fork; deliberate removal of WebRTC, DRM, and built-in PDF reading; its own non-Firefox Sync service.
- **Midori** — 1000-tab claim on lightweight hardware; one-click web app creation; broad cross-browser extension and userscript support.
- **Yandex Browser** — SmartBox unified input; YandexGPT multimodal tooling; QR recognition inside video and RTX-based video upscaling.
- **Samsung Internet** — AI Summarize with explicit content-eligibility rules; official mobile extension platform; Gear VR bookmark and video-history integration.
- **Naver Whale** — Linked Dual Tab where left-pane clicks open in the right pane; `@` and `/` command grammar with natural-language history search; DOCX/PDF/HWP viewing.
- **Cốc Cốc** — Incognito with Tor routing; PIN or biometric browser lock; inactive-tab freezing with split view.
- **Vivaldi Mobile** — Complete extension support on Android; two-level tab organization with Speed Dials and Notes; Privacy Dashboard with redesigned blocker.
- **Bromite** — Fast built-in ad block plus fingerprinting mitigations; DoH, custom filters, and proxy configuration; SystemWebView package.
- **SRWare Iron** — Quiet-by-default privacy stance; clean no-bloatware installation; Blink-based cross-platform build.
- **Sleipnir** — Thumb-roll and thumbnail tabs built for very large tab counts; four-character Portal Field lookup; gesture-first one-handed operation.

## Feature signals worth extracting for Topos

- Treat per-site isolation as a first-class, user-visible control rather than only an internal setting.
- Make fingerprint uniformity and window-geometry normalization testable invariants in privacy-focused modes.
- Offer private-by-default profiles with partitioned third-party contexts and bundled content blockers.
- Provide explicit session-reset actions that discard state without requiring a full profile reset.
- Design a unified omnibox grammar with typed tokens for tabs, commands, and natural-language history lookup.
- Support linked split views where an action in one pane intentionally drives the other pane.
- Use tab groups or two-level tab hierarchies to make large tab sets navigable.
- Represent tabs with page thumbnails plus scroll/overview mechanisms for high tab counts.
- Keep extension compatibility as an explicit contract, including sidebar-capable extensions and sync of extension state.
- Protect sync with a passphrase and keep sync data encrypted across devices.
- Add device-level locking for the browser or sensitive tab sets using available biometrics.
- Include tracker visibility tools, password exposure checks, and site-verification signals in the security surface.
- Make ad and tracker blocking a default posture with configurable filter lists and user scripts.
- Provide reader-oriented signals such as estimated reading time and in-page search.
- Broaden document handling to include common office and PDF formats inside the browser.
- Support picture-in-picture and background audio as standard media behaviors.
- Expose keyboard-driven navigation, hinting, macros, sessions, and scriptable screenshots for automation-heavy workflows.
- Keep web app installation and management controls in the browser shell.
- Preserve local-only recommendation logic where personalization is derived from browsing history.
- Combine deterministic update mechanisms with separate system web-view packaging where applicable.
