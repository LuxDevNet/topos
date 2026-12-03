# Alternative browser feature research

## Scope and sources

Only official vendor or project pages were used. Search results were used only to find official pages; detailed claims come from fetched official pages. Pages that could not be fetched, or that returned only a navigation shell, are called out below.

| Browser | Official source URLs consulted | Release/version window covered |
| --- | --- | --- |
| Perplexity Comet | <https://www.perplexity.ai/hub/blog/introducing-comet><br><https://www.perplexity.ai/hub/blog/the-new-comet-assistant><br><https://www.perplexity.ai/hub/blog/autonomous-agent><br><https://www.perplexity.ai/hub/blog/comet-enterprise-is-here><br><https://www.perplexity.ai/hub/blog/meet-comet-for-ios> | Jul 2025 introduction through 2026 assistant, autonomous-agent, enterprise, and iOS posts. |
| DuckDuckGo | <https://duckduckgo.com/app><br><https://start.duckduckgo.com/updates><br><https://duckduckgo.com/duckduckgo-help-pages/ai-features><br><https://duckduckgo.com/duckduckgo-help-pages/results/ai-assisted-answers><br><https://duckduckgo.com/duckduckgo-help-pages/privacy/fire-tabs><br><https://duckduckgo.com/duckduckgo-help-pages/threat-protection/scam-blocker><br><https://duckduckgo.com/duckduckgo-help-pages/settings/cloud-save><br>Fetch note: <https://duckduckgo.com/duckduckgo-help-pages/sync-backup/enable-sync-backup> and <https://duckduckgo.com/duckduckgo-help-pages/sync-backup/getting-started-with-sync-backup> returned navigation shell content only, so no detailed Sync & Backup claims were taken from them. | 2025–2026 browser/app pages, help pages, and Q3 2026 product updates; most pages are undated evergreen documentation. |
| Brave | <https://brave.com/latest/><br><https://brave.com/blog/containers/><br><https://brave.com/blog/ai-browsing/><br><https://brave.com/blog/ask-brave><br><https://brave.com/blog/browser-ai-e2ee/><br><https://brave.com/blog/brave-origin/><br><https://brave.com/privacy-updates/35-block-recall/><br>Fetch note: the guessed URL <https://brave.com/privacy-updates/43-recall/> returned 404; the correct Recall post was used instead. | Version 1.81 (Jul 2025) through version 1.98-era privacy updates, plus 2026 Containers, AI browsing, Ask Brave, Leo encryption, Origin, and release notes. |
| Vivaldi | <https://vivaldi.com/blog/vivaldi-on-desktop-7-8/><br><https://vivaldi.com/blog/vivaldi-on-desktop-8-2/><br><https://vivaldi.com/blog/vivaldi-on-desktop-8-3/><br><https://vivaldi.com/blog/vivaldi-on-mobile-8-2/><br><https://vivaldi.com/blog/vivaldi-on-mobile-8-3/><br><https://help.vivaldi.com/desktop/tabs/tab-tiling/><br>Fetch note: the guessed URL <https://vivaldi.com/blog/android/vivaldi-on-android-8-2/> returned 404; the mobile 8.2 post was used instead. | Desktop 7.8 (Jan 2026) through desktop 8.3 (Nov 2026), with Android/iOS 8.2–8.3 material. |
| Arc | <https://arc.net/><br><https://resources.arc.net/hc/en-us/articles/20498285812375-Release-Notes><br><https://resources.arc.net/hc/en-us/articles/20498293324823-Arc-for-macOS-2024-2026-Release-Notes><br><https://resources.arc.net/hc/en-us/articles/22513842649623-Arc-for-Windows-2023-2026-Release-Notes><br><https://resources.arc.net/hc/en-us/articles/23528454620311-Arc-Search-for-iOS-Release-Notes><br><https://resources.arc.net/hc/en-us/articles/27306904379031-Arc-Search-for-Android-Release-Notes><br><https://resources.arc.net/hc/en-us/articles/25482329571479-Arc-for-iOS-Android-Arc-Search><br><https://resources.arc.net/hc/en-us/articles/44412972248471-Arc-Sunset-Key-Dates-and-What-to-Expect><br>Fetch note: the guessed macOS article ID 22513842648071 and <https://resources.arc.net/en/articles/8399405-arc-max> returned 404; article 20498293324823 and <https://arc.net/max> were used instead. | 2025–2026 release notes for macOS v1.77–v1.173.1 and Windows v1.36.1–v1.133.0, plus 2026 sunset and migration announcements. |
| Zen | <https://zen-browser.app/release-notes><br><https://docs.zen-browser.app/user-manual/window-sync><br><https://docs.zen-browser.app/user-manual/workspaces><br><https://docs.zen-browser.app/user-manual/pip><br><https://docs.zen-browser.app/user-manual/split-view><br><https://docs.zen-browser.app/security><br>Fetch note: <https://docs.zen-browser.app/user-manual/url-bar-search-functions> returned 404. | Release notes at 1.24.3b and Twilight 1.25t, plus undated 2026 user-manual and security documentation. |
| LibreWolf | <https://librewolf.net/><br><https://librewolf.net/docs/features/><br><https://librewolf.net/docs/faq/> | Undated evergreen feature, FAQ, and home-page documentation consulted with the other 2025–2026 sources; these pages do not publish a version number. |
| Waterfox | <https://waterfox.net/docs/releases/><br><https://waterfox.net/releases/6.7.6/><br><https://waterfox.net/releases/6.6.17/> | Desktop 6.5.x–6.7.9 and Android 1.1.x–1.2.12 release notes, with full detail taken from 6.7.6 and 6.6.17. |
| Floorp | <https://blog.floorp.app/en/release/11.29.0/><br><https://blog.floorp.app/en/release/12.6.0/><br><https://blog.floorp.app/en/release/12.8.0/><br><https://blog.floorp.app/en/release/12.18.0/><br><https://blog.floorp.app/en/release/12.20.0/><br><https://blog.floorp.app/en/release/12.21.0/><br><https://blog.floorp.app/en/release/12.21.1/><br><https://blog.floorp.app/en/release/12.21.2/> | 11.29.0 (Jul 2025) through 12.21.2 (Nov 2026), including Firefox 156–160 base updates. |

## Capability matrix

### Perplexity Comet

#### Agent/AI
- The Comet assistant can conduct entire browsing sessions from page and tab context rather than answering a single isolated query. (Comet introduction)
- Questions can be asked anywhere; highlighting text triggers instant explanations, counterpoints, and follow-up exploration. (Comet introduction)
- The assistant compares the current page with other pages or previously read material, preserving context across tabs. (New Comet assistant post)
- Task execution covers booking meetings, sending email, buying items, and preparing briefings from things seen in the browser. (Comet introduction)
- Agent workflows use permission prompts before browser actions, approval checkpoints, and preferences that persist through a task. (Autonomous agent post)

#### Privacy/Security
- Enterprise controls let admins constrain agent actions and domains, with audit logs and telemetry for oversight. (Comet enterprise post)
- Enterprise mode blocks sensitive screenshot and download sharing and uses CrowdStrike phishing/malware detection. (Comet enterprise post)
- Enterprise data is not used for training, with silent MDM installation described for deployment. (Comet enterprise post)

#### Search/URL bar
- Comet combines hybrid search, Deep Research, article summaries, and email sharing of summaries. (New Comet assistant post)

#### Sync/Devices
- Page-tied assistant threads continue across devices, and the iOS client supports voice interaction. (Comet for iOS post)

### DuckDuckGo

#### Agent/AI
- Duck.ai offers optional private chat with popular AI models, anonymized by DuckDuckGo and not used for training. (DuckDuckGo app page)
- Search Assist can anonymously generate brief answers from web content and cite sources. (Search Assist help page)

#### Privacy/Security
- The browser blocks third-party trackers, targeted ads, cookie pop-ups, YouTube ads, and email trackers by default. (DuckDuckGo app page)
- The Fire Button deletes cookies, caches, favicons, session state, visited URLs, and granted site permissions for a tab or the whole browser. (Fire Tabs help page)
- Fire Windows on desktop and Fire Tabs on mobile isolate sessions and delete their data on close. (Fire Tabs help page)
- Scam Blocker checks local hash-prefix lists and performs anonymous verification for uncommon threats, covering phishing, malware, fake shops, fake crypto exchanges, and scareware. (Scam Blocker help page)
- Subscription protections add VPN, personal-information removal, and identity restoration. (DuckDuckGo app page)

#### Search/URL bar
- Q3 2026 updates added expanded map details, street-level previews, cycling directions, and more frequent sports instant answers. (DuckDuckGo updates)
- Search Assist answers appeared in more languages, and local place results gained more at-a-glance information. (DuckDuckGo updates)
- Duck.ai added Luna, Terra, and Sol model options, with advanced models tied to subscription tiers. (DuckDuckGo updates)

#### Sync/Devices
- Cloud Save stores only changed search settings under a passphrase-derived key and can restore them across computers and browsers. (Cloud Save help page)

### Brave

#### Agent/AI
- Leo agentic browsing is available for early testing behind an opt-in flag in all release channels. (Brave AI browsing post)
- Agent sessions run in an isolated new profile so cookies, logged-in state, caches, and site data do not cross into regular browsing. (Brave AI browsing post)
- An alignment-checker model, visible session controls, inspectable tabs, explicit warning prompts, and undoable memory suggestions constrain agent actions. (Brave AI browsing post)

#### Privacy/Security
- From version 1.81, Brave blocks Microsoft Recall from capturing Brave tabs on Windows and provides a settings toggle to restore it. (Brave Recall privacy update)
- Brave marks every tab as private to Recall while leaving ordinary screenshots and accessibility tooling intact. (Brave Recall privacy update)
- Leo chats using GLM 5.3 Flash are end-to-end encrypted with Oblivious HTTP and run in attested Nvidia-backed trusted execution environments; the relay hides the user IP. (Brave Leo encryption post)

#### Tabs/Workspaces
- Built-in Containers in version 1.92 isolate cookies and storage per container on desktop, with right-click “Open in container” and no extension required. (Brave 1.92 Containers post)

#### Search/URL bar
- Ask Brave unifies search and AI chat, returns grounded answers plus videos, pages, products, and other actionable elements, and offers Deep Research and chat follow-ups. (Ask Brave post)
- Asking a question with a double question mark in the address bar routes it to Ask Brave when Brave Search is the default engine. (Ask Brave post)

#### Customization
- Brave Origin ships a minimalist paid build that keeps Shields, ad/tracker blocking, and updates while compiling out extras such as Leo, News, Rewards, VPN, Wallet, Tor, and Speedreader. (Brave Origin post)
- The Origin upgrade path presents affected features in a settings panel off by default, with purchase identity decoupled from usage through Privacy Pass-style blind tokens. (Brave Origin post)

#### Performance
- Origin preserves Brave’s speed and ad/tracker blocking while removing the daily usage ping, crash logs, and privacy-preserving product analytics. (Brave Origin post)

### Vivaldi

#### Privacy/Security
- The rebuilt Ad and Tracker Blocker offers Off, Light, Strong, Aggressive, and custom levels, with per-site choices from the address-bar shield and remote or local custom lists. (Vivaldi 8.3 desktop post)
- Copy Sanitized Link removes known tracking parameters before a link reaches the clipboard. (Vivaldi 8.3 desktop post)

#### Tabs/Workspaces
- Tab Tiling supports drag-and-drop layouts, resizing, rearranging, adding more tabs, and periodic reload on selected tiles. (Vivaldi 7.8 desktop post)
- Links can open directly as tiled tabs, including via a mappable mouse gesture. (Vivaldi 7.8 desktop post)
- Pinned tabs can be restricted to one domain so a pinned tool stays on its intended site. (Vivaldi 7.8 desktop post)
- The vertical tab bar can expand on hover, and pinned tabs can form a compact grid at the top. (Vivaldi 8.3 desktop post)
- Pasting a list of URLs into the address field opens each URL in its own tab. (Vivaldi 8.3 desktop post)

#### Search/URL bar
- A local calculator in the address field evaluates expressions, copies results to the clipboard, and does not save calculations to history. (Vivaldi 8.2 desktop post)
- Installable sites surface an Install icon in the address field, with installed PWAs managed at `vivaldi://apps`. (Vivaldi 8.2 desktop post)

#### Extensions
- Android gained full extension support from the Chrome Web Store, with per-site exceptions, pinning, reordering, and sync of extension data. (Vivaldi 8.2 mobile post)
- Vivaldi supports Chrome’s Tab Groups API so tab-group extensions can work in the browser. (Vivaldi 8.3 desktop post)

#### Media/Screenshots
- Android media controls expose each audio-bearing tab as a separate source and can jump directly back to the selected tab. (Vivaldi 8.3 mobile post)

### Arc

#### Agent/AI
- Arc Search made Browse for Me its default AI-powered search mode on iOS and Android. (Arc Search default-engine help page)
- Official sunset material says Browse for Me and other AI features turn off on mobile while Arc Search remains a browser. (Arc Search FAQ)

#### Privacy/Security
- Arc continued weekly Chromium upgrades with large batches of security fixes through the 2026 sunset period. (Arc macOS and Windows release notes)

#### Tabs/Workspaces
- Sidebar tabs, Spaces, Folders, Pinned Tabs, and Split View are preserved in Dia through Arc import. (Arc farewell page)
- Split View received a Windows stability fix for resizing when switching between split and single-page views. (Arc Windows release notes)

#### Sync/Devices
- Arc Sync kept sidebar tabs and spaces available across devices until sync was disabled during the sunset. (Arc Search FAQ)
- Arc Search can export a list of open tabs from iOS or Android settings. (Arc Search FAQ)

#### Downloads/History/Bookmarks
- The Easel Library gained an export that downloads all Easels as a ZIP with a simple browsing page. (Arc macOS release notes)
- Dia imports passwords, bookmarks, history, extensions, tabs, profiles, folders, and pinned tabs from Arc. (Arc sunset key dates)
- macOS release notes added iCloud Keychain passkey support for faster sign-ins. (Arc macOS release notes)

### Zen

#### Privacy/Security
- Zen documents OCSP handling, HTTPS-Only mode, tracking protection, and DNS over HTTPS controls. (Zen security documentation)
- Release notes blocked repeated mailto handlers from taking over browser behavior. (Zen release notes)

#### Tabs/Workspaces
- Workspaces use custom containers and can be shared with folders and split views. (Zen Workspaces docs)
- Split View supports up to four tabs at once. (Zen Split View docs)

#### Sync/Devices
- Window Sync mirrors windows and tabs across devices. (Zen Window Sync docs)
- Cross-device sync covers Spaces, Folders, Tabs, and normal tabs. (Zen release notes)

#### Reading/PDF
- PDF accessibility improved through MathML support, alongside PDF and print fixes. (Zen release notes)

#### Media/Screenshots
- Picture-in-Picture supports playback speed, captions, and an auto mini player. (Zen PiP docs)
- MKV playback was added, with video, HDR, AV1, and JPEG XL performance work in the same release window. (Zen release notes)

#### Customization
- The “Little Zen” compact mode and a separate settings window were introduced. (Zen release notes)
- Boosts gained sharing, focus, and dark-mode controls. (Zen release notes)

#### Downloads/History/Bookmarks
- A Library surface collects browsing artifacts, and cross-platform local profile backups can be created. (Zen release notes)

### LibreWolf

#### Privacy/Security
- LibreWolf ships with no telemetry or data collection. (LibreWolf features page)
- uBlock Origin is included, alongside strict Enhanced Tracking Protection, dFPI, and RFP. (LibreWolf features page)
- URL tracking elements are stripped from links. (LibreWolf features page)
- WebGL is disabled by default, and the browser enforces HTTPS-Only, stricter TLS, CRL by default, OCSP hard-fail, and TLS-downgrade reversion. (LibreWolf features page)
- An extension firewall, PDF scripting disablement, IDN homograph protection, and no autoplay harden the default profile. (LibreWolf features page)

#### Search/URL bar
- Privacy-oriented search engines are used by default, with no search ads or suggestions. (LibreWolf features page)

#### Sync/Devices
- Firefox Sync support exists but stays disabled unless the user enables it. (LibreWolf FAQ)

#### Extensions
- Per-site controls can gate JIT, canvas, and WebGL behavior for individual sites. (LibreWolf features page)

#### Customization
- Local translation models are used instead of sending page text to a remote translation service. (LibreWolf features page)
- DRM is optional and requires per-site permission. (LibreWolf features page)

#### Downloads/History/Bookmarks
- Local profile backup recovery is supported. (LibreWolf FAQ)

### Waterfox

#### Tabs/Workspaces
- Native tree-style tabs group related tabs in a parent-child structure. (Waterfox releases)
- Vertical tabs can auto-hide, and tab groups, split view, and bookmark folder trees are available. (Waterfox 6.7.6 notes)

#### Privacy/Security
- DRM is disabled by default, with broader privacy hardening and signed updates. (Waterfox releases)
- Passkeys and iCloud Passwords support were added. (Waterfox 6.7.6 notes)

#### Search/URL bar
- Regional defaults can use Qwant or DuckDuckGo, with Waterfox Private Search and a Google suggestion proxy. (Waterfox releases)

#### Reading/PDF
- A feeds manager, feed reader, OPML support, and feed translation are included. (Waterfox releases)
- Android builds expose PDF controls. (Waterfox 6.6.17 notes)

#### Extensions
- Legacy extension support is a stated differentiator. (Waterfox releases)
- Android gained extension controls and search, theme, and bookmark settings. (Waterfox 6.6.17 notes)

#### Dev/Automation
- WebGPU, CSS Masonry, and CloseWatcher support landed in the 6.x release window. (Waterfox releases)

#### Performance
- Manual tab unloading reduces resource use, with JPEG XL improvements in the same period. (Waterfox 6.7.6 notes)

#### Downloads/History/Bookmarks
- Import improvements and bookmark folder trees make large saved-tab and bookmark sets easier to organize. (Waterfox releases)

### Floorp

#### Tabs/Workspaces
- Workspace and tab synchronization can bring selected workspace names, icons, and tabs to other devices. (Floorp 12.21.0 notes)
- Workspace Sync supports workspace defaults and per-tab container assignments while keeping cookies and sign-in sessions on each device. (Floorp 12.21.1 notes)
- “Open in Other Workspace” was added to the link context menu. (Floorp 12.6.0 notes)

#### Privacy/Security
- Floorp disables Mozilla-sponsored shortcuts and sponsored tiles by default and tracks Firefox security fixes through 159.0.1 and 160.0.1. (Floorp 12.21.1 and 12.21.2 notes)

#### Sync/Devices
- Workspace Sync can resume when re-enabled and shows when syncing is paused. (Floorp 12.21.1 notes)

#### Reading/PDF
- Notes can be exported as Markdown. (Floorp 12.20.0 notes)

#### Customization
- Sidebar settings include overlay display, hover-to-open, panel previews, and edge activation; command-palette settings, context-menu customization, bottom bookmarks, and Lepton content styles for New Tab and Home are also available. (Floorp 12.20.0, 12.6.0, and 12.21.2 notes)

#### Dev/Automation
- An optional MCP server can be enabled through `floorp.mcp.enabled` or the `floorp-mcp-server` package. (Floorp 12.8.0 notes)
- External Browser Open appears in tab and URL context menus. (Floorp 12.8.0 notes)

#### Performance
- An experimental idle-memory reclaim feature attempts to reduce memory use while the browser is idle. (Floorp 12.18.0 notes)

#### Downloads/History/Bookmarks
- Release-note display preferences choose how notes open after an update. (Floorp 12.18.0 notes)

## Distinctive / differentiating features

### Perplexity Comet
- Comet treats a whole browsing session as assistant context, not just the current page. (Comet introduction)
- Task execution spans practical workflows such as booking, emailing, buying, and briefing with approval checkpoints. (Autonomous agent post)
- Enterprise material emphasizes verifiable oversight: action-domain controls, audit logs, threat detection, and no training on enterprise data. (Comet enterprise post)

### DuckDuckGo
- Fire Windows and Fire Tabs make ephemeral isolation a first-class browsing mode rather than a private-window variant. (Fire Tabs help page)
- Scam Blocker uses local hash-prefix checks and a deliberately anonymous four-character verification prefix. (Scam Blocker help page)
- Privacy services extend beyond the browser with email hiding, personal-information removal, identity restoration, and a VPN. (DuckDuckGo app page)

### Brave
- Agentic browsing runs in a separate profile with an alignment checker and explicit restrictions on internal pages, non-HTTPS pages, web stores, and flagged sites. (Brave AI browsing post)
- Leo’s end-to-end encrypted, attested-TEE inference is paired with open code and hidden IP addresses. (Brave Leo encryption post)
- Brave Origin offers both a compiled-down standalone app and an upgrade mode that keeps new revenue features off by default. (Brave Origin post)

### Vivaldi
- Tab Tiling supports drag-and-drop, direct link tiling, rearrangement, and per-tile periodic reload. (Vivaldi 7.8 desktop post)
- The rebuilt blocker combines global levels, per-site levels, and custom blocklists across desktop and mobile. (Vivaldi 8.3 desktop and mobile posts)
- The URL field acts as a utility surface for local math, multi-URL opening, and PWA installation discovery. (Vivaldi 8.2 and 8.3 posts)

### Arc
- Arc’s official site now centers on sunset and migration, with the browser’s core organization concepts continuing in Dia. (Arc farewell page)
- Browse for Me was the default mobile search mode, with an announced shutdown independent of the browser itself. (Arc Search FAQ)
- Easel Library export and data-request/export deadlines give users explicit exit paths before account deactivation. (Arc macOS release notes and sunset key dates)

### Zen
- Workspaces are container-backed and can be synchronized with folders and split views. (Zen Workspaces docs)
- Window Sync mirrors whole windows rather than only a bookmark or tab list. (Zen Window Sync docs)
- Split View supports up to four tabs, while PiP adds playback speed and captions. (Zen Split View and PiP docs)

### LibreWolf
- The default posture removes telemetry, search ads and suggestions, autoplay, and remote translation. (LibreWolf features page)
- WebGL, PDF scripting, DRM, JIT, and canvas controls are exposed as privacy decisions rather than implicit web defaults. (LibreWolf features page)
- Firefox Sync remains available but is off until explicitly enabled. (LibreWolf FAQ)

### Waterfox
- Tree-style tabs and auto-hiding vertical tabs form a distinct tab hierarchy model. (Waterfox releases)
- Legacy extension support and DRM disabled by default define its compatibility and privacy posture. (Waterfox releases)
- Feed management includes a reader, OPML, and translation rather than treating feeds as a single bookmark folder. (Waterfox releases)

### Floorp
- Workspace Sync carries workspace metadata and tabs while deliberately leaving cookies and sign-in sessions device-local. (Floorp 12.21.1 notes)
- Floorp exposes an optional MCP server and an External Browser Open action as configuration-level workflow hooks. (Floorp 12.8.0 notes)
- Sidebar and command-palette settings are first-class customization surfaces. (Floorp 12.20.0 notes)

## Feature signals worth extracting for Topos

- Agentic sessions are increasingly paired with isolation, manual invocation, approval checkpoints, and inspectable activity rather than unrestricted control. (Comet, Brave)
- AI features are commonly optional, with privacy posture and data-handling details treated as part of the feature itself. (DuckDuckGo, Brave, LibreWolf)
- Workspaces, split views, tiling, pinned tabs, and container-backed contexts recur as the main multitasking layer. (Vivaldi, Zen, Floorp, Arc)
- Cross-device synchronization now extends beyond bookmarks and passwords to tabs, spaces, folders, and whole windows. (Zen, Floorp, Arc)
- Per-site privacy levels and sanitized link sharing are recurring alternatives to a single global blocker switch. (Vivaldi, DuckDuckGo, LibreWolf)
- The address field is expanding into a command surface for calculation, AI answers, link batches, and app discovery. (Vivaldi, Brave, Comet)
- Reading and media utilities remain relevant differentiators: reader modes, PDF accessibility, PiP controls, and feed readers. (Vivaldi, Zen, Waterfox)
- Extension compatibility is a distinct axis, including Android support, legacy add-ons, and configuration-level automation hooks. (Vivaldi, Waterfox, Floorp)
- Ephemeral or local-first states—Fire sessions, local profiles, device-local cookies, and local translation—appear across privacy-focused products. (DuckDuckGo, LibreWolf, Floorp)
- Explicit import/export and migration paths are treated as product capabilities, not only support documentation. (Arc, Dia migration, Waterfox)
