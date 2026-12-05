import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import Icon from "./Icon";
import { REG, THEME_ORDER, surfaceOverride, labelFor } from "./lib/design";
import { loadDesign, saveDesign, applyDesign, DEFAULT_DESIGN, type DesignSettings } from "./lib/designCustom";
import { getCurrentWindow, currentMonitor } from "@tauri-apps/api/window";
import { PhysicalPosition, PhysicalSize } from "@tauri-apps/api/dpi";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ask } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import DesignView from "./DesignView";
import ProfileMenu from "./ProfileMenu";
import ContextMenu from "./ContextMenu";
import ElementPicker, { type PickedElement } from "./ElementPicker";
import {
  NewTabView, MemoryView, SettingsView, ExtensionsView,
  SideBookmarksView, SideDownloadsView,
} from "./PageViews";
import Browser, { openPopout } from "./modules/Browser";
import Search from "./modules/Search";
import HistoryView from "./modules/History";
import Canvas from "./modules/Canvas";
import Notes from "./modules/Notes";
import Code from "./modules/Code";
import Agent from "./modules/Agent";
import { kvGet, kvSet, listNotes, saveNote } from "./lib/storage";
import { loadWidgets, saveWidgets, makeWidget, parseWidgetAsk, manifestFor, tabIdFor, widgetIdFromTab, type Widget } from "./lib/widgets";
import { webSearch } from "./lib/tools";
import WidgetBoard from "./WidgetBoard";
import { PANEL_LIMITS, dragPanelWidth, loadPanelWidth, savePanelWidth, stepPanelWidth, type PanelSide } from "./lib/panels";
import { themeTokens } from "./lib/designCustom";
import { isScheduleDue, loadSchedules, saveSchedules, searchProvider, setSearchProvider, type SearchProvider } from "./lib/tools";
import { SEARCH_LAYOUTS, loadSearchLayout, saveSearchLayout, type SearchLayout } from "./lib/searchLayout";
import {
  currentBookmarkEntry, hasBookmark, loadBookmarks, removeBookmark, bookmarkFromRegistry,
  saveBookmarks, toggleBookmark, type Bookmark,
} from "./lib/bookmarks";
import {
  appendHistory, clearHistory, hostOf, loadActiveProjectId, loadHistory, loadProjects,
  loadTopicNames, newProject, saveActiveProjectId, saveProjects, saveTopicNames,
  type HistoryEntry, type Project,
} from "./lib/history";
import { appUrlFor, parseAppUrl } from "./lib/tabs";
import {
  GROUP_COLORS, GROUP_COLOR_VALUES, activateTab as wsActivate, addTab as wsAddTab,
  activeTab as wsActiveTab, assignGroup, canGoBack, canGoForward, closeTabState, createGroup,
  findSurfaceTab, goBack as wsGoBack, goForward as wsGoForward, loadScrollMap,
  loadWorkspace, locationKey, locationUrl, makeSurfaceTab, makeWebTab, patchTab, pushLocation,
  removeGroup, saveScrollMap, saveWorkspace, tabIcon as wsTabIcon, tabLabel as wsTabLabel,
  toggleGroupCollapsed, updateGroup, type TabGroup, type WorkspaceState, type WorkspaceTab,
} from "./lib/workspace";
import { type AiSummary } from "./lib/summary";
import { recordDownload } from "./lib/downloads";
import { clearFindHighlights, highlightFindMatches, scrollToFindHit } from "./lib/findInPage";
import { describePluginActionDetailed, executePluginAction } from "./lib/pluginActions";
import { isTauriRuntime, webviewLabel } from "./lib/webview";
import { phoneLayoutQuery, readPhoneShell } from "./lib/phoneLayout";
import { appendNode, appendTextNode, NODE_DEFS, NODE_KINDS } from "./lib/graph";
import type { NodeKind } from "./lib/types";
import { loadGraph } from "./lib/graph";
import { loadGrants, saveGrants, canUse, type Grant, type GrantMode } from "./lib/ethos";
import {
  buildMenuItems, rankItems, readSelection, loadMacros, addMacro,
  loadManifests, saveManifests, parseManifest,
  type MenuContext, type MenuItem, type Macro, type PluginManifest,
} from "./lib/menu";
import packageJson from "../package.json";
import "./App.css";

type PalItem = { label: string; source: string; key?: string; action: () => void };
type OmniSuggestion = { kind: "query" | "host"; value: string; label: string };

// Item 31 (feature.polish.window.finished): on work surfaces the tool is the
// page — the bookmarks bar is chrome and stays out. Every destination the bar
// used to offer remains reachable here through keys that already exist
// (Ctrl+K palette, ribbon, sidebar, browser.bookmarks side panel).
const WORK_SURFACES: ReadonlySet<string> = new Set([
  "workspace.code",
  "workspace.canvas",
  "workspace.notes",
  "browser.search",
  "service.agent_host",
]);

function isWorkSurface(surface: string | null): boolean {
  return surface !== null && WORK_SURFACES.has(surface);
}

export default function App() {
  const [design, setDesign] = useState<DesignSettings>(() => loadDesign());
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [selectedTabs, setSelectedTabs] = useState<string[]>([]);
  const [tabAnchor, setTabAnchor] = useState(-1);
  const [groupDialog, setGroupDialog] = useState<{ mode: "create" | "rename"; groupId?: string; tabIds: string[]; name: string } | null>(null);
  const [sidePanel, setSidePanel] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [phone, setPhone] = useState(() => readPhoneShell(
    typeof navigator === "undefined" ? "" : navigator.userAgent || "",
    typeof window === "undefined" ? 0 : window.innerWidth || 0,
    false,
  ));
  const [drawer, setDrawer] = useState(false);
  const [panelWidths, setPanelWidths] = useState(() => ({ left: loadPanelWidth("left"), right: loadPanelWidth("right") }));
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => loadBookmarks());
  const [bookmarksVisible, setBookmarksVisible] = useState<boolean>(() => kvGet("bookmarks.visible", false));
  const [a11y, setA11y] = useState({ hc: false, motion: false });
  const [bottombarPinned, setBottombarPinned] = useState(false);
  const [bottombarCollapsed, setBottombarCollapsed] = useState(false);
  const [omnibox, setOmnibox] = useState(() => {
    const tab = wsActiveTab(workspace);
    if (!tab) return appUrlFor("browser.viewport");
    if (tab.location.kind === "surface" && tab.location.id === "browser.search") {
      return appUrlFor("browser.search", tab.query || "");
    }
    return locationUrl(tab.location, tab.query);
  });
  const [omniFocus, setOmniFocus] = useState(false);
  const [omniPick, setOmniPick] = useState(-1);
  const [bbFilter, setBbFilter] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findCount, setFindCount] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [palQuery, setPalQuery] = useState("");
  const [palSel, setPalSel] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [ethosMode, setEthosMode] = useState<string>(REG.policy.ethos.default);
  const [regTab, setRegTab] = useState("modules");
  const [live, setLive] = useState("");
  const [searchQuery, setSearchQuery] = useState(() => {
    const tab = wsActiveTab(workspace);
    return tab?.location.kind === "surface" && tab.location.id === "browser.search" ? tab.query || "" : "";
  });
  const [searchRun, setSearchRun] = useState(0);
  const [provider, setProvider] = useState<SearchProvider>(() => searchProvider());
  const [layout, setLayout] = useState<SearchLayout>(() => loadSearchLayout());
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>(() => loadHistory());
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => loadActiveProjectId());
  const [topicNames, setTopicNames] = useState<Record<string, string>>(() => loadTopicNames());
  const [recentSearches, setRecentSearches] = useState<string[]>(() => kvGet("recent.searches", []));
  const [reloadKey, setReloadKey] = useState(0);
  const [reloading, setReloading] = useState(false);
  const [summary, setSummary] = useState<AiSummary | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const tabs = workspace.tabs;
  const activeTabRecord = wsActiveTab(workspace);
  const activeTabId = workspace.activeTabId;
  const activeLocation = activeTabRecord?.location || { kind: "surface" as const, id: "browser.viewport" };
  const activeTab = locationKey(activeLocation);
  const activeSurface = activeLocation.kind === "surface" ? activeLocation.id : null;
  const externalUrl = activeLocation.kind === "web" ? activeLocation.url : null;
  const scrollPositions = useRef<Record<string, number>>(loadScrollMap());
  const scrollTimer = useRef<number | null>(null);

  // Tier-3 context menu, element picker, Ethos grants and macros.
  const [menu, setMenu] = useState<{ x: number; y: number; ctx: MenuContext } | null>(null);
  const [picked, setPicked] = useState<PickedElement | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focusToken, setFocusToken] = useState<string | undefined>(undefined);
  const [grants, setGrants] = useState<Grant[]>(() => loadGrants());
  const [manifests, setManifests] = useState<PluginManifest[]>(() => loadManifests());
  const [macros, setMacros] = useState<Macro[]>(() => loadMacros());
  const [widgets, setWidgets] = useState<Widget[]>(() => loadWidgets());
  const [focusWidget, setFocusWidget] = useState<string | null>(null);
  const widgetsRef = useRef<Widget[]>(widgets);
  widgetsRef.current = widgets;

  const [counts, setCounts] = useState<Record<string, number>>(() => kvGet("menu.counts", {}));
  const [recording, setRecording] = useState<string[] | null>(null);
  const [approval, setApproval] = useState<{ title: string; before: string; after: string; apply: () => void; scriptSource?: string } | null>(null);

  const pageViewportRef = useRef<HTMLDivElement>(null);
  const pageContentRef = useRef<HTMLDivElement>(null);
  const omniboxRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const paletteInputRef = useRef<HTMLInputElement>(null);
  const tabStripRef = useRef<HTMLElement>(null);
  const lastContextRef = useRef<MenuContext | null>(null);
  const schedulesRunningRef = useRef(false);

  function announce(msg: string) { setLive(msg); }

  // Scheduled-search tick lives in the app shell, not Agent (which unmounts
  // on navigate-away): runs once on mount (catch-up for occurrences missed
  // while closed), then every 60s. Overlap-guarded; per-schedule failures
  // are stored in lastResult and never kill the interval. App holds no
  // schedules state — persistence is the stored list (loadSchedules/
  // saveSchedules), merged back below; Agent re-reads it on mount.
  useEffect(() => {
    async function runDueSchedules() {
      if (schedulesRunningRef.current) return;
      schedulesRunningRef.current = true;
      try {
        const now = new Date();
        const current = loadSchedules();
        if (!current.some((s) => isScheduleDue(s, now))) return;
        const updated = [...current];
        const ran: string[] = [];
        for (const s of current) {
          if (!isScheduleDue(s, now)) continue;
          const idx = updated.findIndex((x) => x.id === s.id);
          if (idx < 0) continue;
          try {
            const results = await webSearch(s.query);
            const body = results.length > 0
              ? results.map((r, i) => `${i + 1}. ${r.title}\n${r.url}\n${r.content}`).join("\n\n")
              : "No results.";
            saveNote({
              id: crypto.randomUUID(),
              title: `Scheduled search: ${s.query}`.slice(0, 80),
              body,
              tags: ["scheduled-search"],
            });
            ran.push(s.query);
            updated[idx] = { ...updated[idx], lastRun: now.getTime(), lastResult: body };
          } catch (e) {
            const message = `Error: ${e instanceof Error ? e.message : String(e)}`;
            updated[idx] = { ...updated[idx], lastRun: now.getTime(), lastResult: message };
          }
        }
        // Merge into the latest stored list so schedules added/removed
        // while searches ran are not clobbered or resurrected.
        const byId = new Map(updated.map((s) => [s.id, s]));
        const merged = loadSchedules().map((s) => byId.get(s.id) ?? s);
        saveSchedules(merged);
        if (ran.length > 0) announce(`Scheduled search complete: ${ran.join(", ")}`);
      } catch {
        // Swallow tick-level failures; the interval itself keeps running.
      } finally {
        schedulesRunningRef.current = false;
      }
    }
    void runDueSchedules();
    const id = window.setInterval(() => { void runDueSchedules(); }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const currentBookmark = currentBookmarkEntry(activeTab, externalUrl);

  const pluginItems = useMemo(() => manifests.flatMap((m) => m.items), [manifests]);
  const pickerTokens = useMemo(() => themeTokens(design.theme), [design.theme]);
  const menuItems = useMemo(() => {
    if (!menu) return [];
    const ctx = { ...menu.ctx, grants, macros, pluginItems };
    return rankItems(buildMenuItems(ctx), ctx, "", grants);
  }, [menu, grants, macros, pluginItems]);

  // The design registry drives every `--` token on :root, plus fonts, radius,
  // scale and frame background. Persist on every change.
  useEffect(() => {
    applyDesign(design);
    surfaceOverride(activeTab);
    saveDesign(design);
  }, [design, activeTab, a11y.hc]);

  // Bookmarks bar visibility is a user preference, hidden until explicitly shown.
  useEffect(() => {
    kvSet("bookmarks.visible", bookmarksVisible);
  }, [bookmarksVisible]);

  // Panel widths are a user preference too; every drag step persists.
  useEffect(() => {
    savePanelWidth("left", panelWidths.left);
    savePanelWidth("right", panelWidths.right);
  }, [panelWidths]);

  // Accessibility body state.
  useEffect(() => {
    const b = document.body;
    b.classList.toggle("hc", a11y.hc);
    b.classList.toggle("reduce", a11y.motion);
  }, [a11y]);

  // Keep the active tab visible when the strip overflows.
  useEffect(() => {
    const strip = tabStripRef.current;
    const active = strip?.querySelector<HTMLElement>(".ws-tab.active");
    if (!active || typeof active.scrollIntoView !== "function") return;
    active.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeTab, tabs]);

  // Workspace state is the session: tabs, active page, groups and per-tab
  // history survive a restart. Scroll positions are stored separately.
  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  useEffect(() => {
    if (externalUrl) return;
    const viewport = pageViewportRef.current;
    if (!viewport) return;
    const saved = scrollPositions.current[activeTabId] ?? 0;
    requestAnimationFrame(() => {
      if (pageViewportRef.current === viewport) viewport.scrollTop = saved;
    });
  }, [activeTabId, activeTab, reloadKey, externalUrl]);

  useEffect(() => {
    function onSummary(event: Event) {
      const detail = (event as CustomEvent<{ summary?: AiSummary | null }>).detail;
      setSummary(detail?.summary || null);
    }
    function onSummaryOpen() { setSummaryOpen(true); }
    function onPage(event: Event) {
      const detail = (event as CustomEvent<{ label?: string; url?: string; phase?: string }>).detail;
      if (!detail?.label || !detail.url || !/^https?:/i.test(detail.url)) return;
      const tab = tabs.find((item) => webviewLabel(item.id) === detail.label);
      if (!tab) return;
      setWorkspace((current) => {
        if (!current.tabs.some((item) => item.id === tab.id)) return current;
        if (locationKey(tab.location) === locationKey({ kind: "web", url: detail.url! })) return current;
        return pushLocation(current, tab.id, { kind: "web", url: detail.url! });
      });
      if (tab.id === activeTabId && !omniFocus) setOmnibox(detail.url);
    }
    function onTitle(event: Event) {
      const detail = (event as CustomEvent<{ label?: string; title?: string }>).detail;
      if (!detail?.label || !detail.title) return;
      const tab = tabs.find((item) => webviewLabel(item.id) === detail.label);
      if (!tab) return;
      setWorkspace((current) => patchTab(current, tab.id, { title: detail.title }));
    }
    function onNewWindow(event: Event) {
      const url = (event as CustomEvent<{ url?: string }>).detail?.url;
      if (url) openExternal(url, { newTab: true, query: "" });
    }
    function onDownload(event: Event) {
      const detail = (event as CustomEvent<{
        phase?: string; url?: string; path?: string | null; success?: boolean;
      }>).detail;
      if (!detail) return;
      if (detail.phase !== "finished") return;
      const recordPath = detail.path || detail.url || "";
      if (!recordPath) return;
      recordDownload({
        path: recordPath,
        url: detail.url,
        kind: "web",
        action: "download",
        success: detail.success,
        name: detail.path ? undefined : "Web download",
      });
      announce("Download complete");
    }
    window.addEventListener("topos:search-summary", onSummary);
    window.addEventListener("topos:summary-open", onSummaryOpen);
    window.addEventListener("topos:webview-page", onPage);
    window.addEventListener("topos:webview-title", onTitle);
    window.addEventListener("topos:webview-new-window", onNewWindow);
    window.addEventListener("topos:download", onDownload);
    return () => {
      window.removeEventListener("topos:search-summary", onSummary);
      window.removeEventListener("topos:summary-open", onSummaryOpen);
      window.removeEventListener("topos:webview-page", onPage);
      window.removeEventListener("topos:webview-title", onTitle);
      window.removeEventListener("topos:webview-new-window", onNewWindow);
      window.removeEventListener("topos:download", onDownload);
    };
  }, [tabs, activeTabId, omniFocus]);

  // Find-in-page: the count stays while the first match scrolls into view.
  useEffect(() => {
    if (!findOpen) {
      clearFindHighlights(pageContentRef.current);
      setFindCount(0);
      if (externalUrl && isTauriRuntime()) {
        void invoke("webview_find", { label: webviewLabel(activeTabId), query: "" }).catch(() => {});
      }
      return;
    }
    const query = findQuery.trim();
    if (!query) {
      clearFindHighlights(pageContentRef.current);
      setFindCount(0);
      return;
    }
    if (externalUrl && isTauriRuntime()) {
      void invoke<number>("webview_find", { label: webviewLabel(activeTabId), query })
        .then((count) => setFindCount(Number(count) || 0))
        .catch(() => setFindCount(0));
      return;
    }
    const root = pageContentRef.current;
    const count = highlightFindMatches(root, query);
    setFindCount(count);
    if (count > 0) requestAnimationFrame(() => scrollToFindHit(root));
  }, [findOpen, findQuery, activeTab, activeTabId, externalUrl, reloadKey, searchQuery]);

  useEffect(() => {
    if (findOpen) requestAnimationFrame(() => findInputRef.current?.focus());
  }, [findOpen]);

  useEffect(() => {
    if (paletteOpen) {
      setPalQuery("");
      setPalSel(0);
      requestAnimationFrame(() => paletteInputRef.current?.focus());
    }
  }, [paletteOpen]);

  function omniForTab(tab: WorkspaceTab | undefined): string {
    if (!tab) return appUrlFor("browser.viewport");
    if (tab.location.kind === "surface" && tab.location.id === "browser.search") {
      return appUrlFor("browser.search", tab.query ?? searchQuery);
    }
    return locationUrl(tab.location, tab.query);
  }

  /**
   * Primary control per work surface: the one element keyboard focus lands in
   * after a surface is committed. The omnibox is the search surface's input
   * (registry: omniboxIsPrimarySearch); the canvas pane itself is its control
   * (tabIndex={0} in Canvas). `#pageViewport` is never a focus target.
   */
  function focusSurfaceControl(surface: string | null) {
    if (!surface) return;
    if (surface === "browser.search" || surface === "browser.viewport") {
      omniboxRef.current?.focus();
      return;
    }
    const selectors: Record<string, string> = {
      "workspace.canvas": ".canvas",
      "workspace.code": ".ide .cm-content, .ide-empty button",
      "workspace.notes": ".notes textarea",
    };
    const target = selectors[surface]
      ? pageContentRef.current?.querySelector<HTMLElement>(selectors[surface])
      : null;
    target?.focus();
  }

  /** Commit a workspace state and synchronize address bar, query and scroll. */
  function applyWorkspace(next: WorkspaceState) {
    setWorkspace(next);
    const tab = wsActiveTab(next);
    if (tab?.location.kind === "surface" && tab.location.id === "browser.search") {
      setSearchQuery(tab.query ?? "");
    }
    setOmnibox(omniForTab(tab));
    setSidePanel(null);
    requestAnimationFrame(() => {
      const viewport = pageViewportRef.current;
      if (!viewport || tab?.location.kind !== "surface") return;
      viewport.scrollTop = scrollPositions.current[tab?.id || ""] ?? 0;
      focusSurfaceControl(tab.location.id);
    });
  }

  function activateTabId(id: string) {
    if (id === activeTabId) return;
    applyWorkspace(wsActivate(workspace, id));
  }

  function navigateCurrentSurface(surface: string, query?: string) {
    const s = REG.surfaces[surface];
    if (!s) return;
    scrollPositions.current[activeTabId] = 0;
    const next = pushLocation(workspace, activeTabId, { kind: "surface", id: surface }, query === undefined ? {} : { query });
    applyWorkspace(next);
    announce("Opened " + s.label);
  }

  function navigateSurface(surface: string) {
    const s = REG.surfaces[surface];
    if (!s) return;
    const existing = findSurfaceTab(workspace, surface);
    if (existing) { activateTabId(existing.id); return; }
    const tab = makeSurfaceTab(surface);
    const index = workspace.tabs.findIndex((item) => item.id === activeTabId);
    const next = wsActivate(wsAddTab(workspace, tab, { index: index + 1 }), tab.id);
    applyWorkspace(next);
    announce("Opened " + s.label);
  }

  /** Backwards-compatible name used by the palette, menus and native commands. */
  function navigate(surface: string) {
    navigateSurface(surface);
  }

  function openTab(id: string) {
    if (id === activeTabId) return;
    const tab = tabs.find((item) => item.id === id);
    if (!tab) return;
    activateTabId(id);
    announce("Opened " + wsTabLabel(tab));
  }

  function record(entry: Omit<HistoryEntry, "id" | "time"> & { time?: number }): void {
    const next = appendHistory({
      ...entry,
      id: "h." + (crypto.randomUUID?.() || Date.now().toString(36)),
      time: entry.time ?? Date.now(),
      projectId: entry.projectId || activeProjectId || undefined,
    });
    setHistoryEntries(next);
  }

  /**
   * Navigate a tab to a web URL. By default the current tab is reused, matching
   * a browser. `newTab`/`background` are explicit user choices (Ctrl-click or a
   * command) and are the only paths that create another tab.
   */
  function openExternal(url: string, options: { background?: boolean; newTab?: boolean; query?: string; title?: string } = {}) {
    if (!/^https?:\/\//i.test(url)) { announce("Only http and https pages open in the browser"); return; }
    const makeNew = !!options.background || !!options.newTab;
    const location = { kind: "web" as const, url };
    setSidePanel(null);
    if (makeNew) {
      const tab = makeWebTab(url, { title: options.title, query: options.query });
      const index = workspace.tabs.findIndex((item) => item.id === activeTabId);
      const added = wsAddTab(workspace, tab, { index: index + 1 });
      if (options.background) {
        setWorkspace(added);
        setOmnibox(omniForTab(wsActiveTab(added)));
      } else {
        applyWorkspace(wsActivate(added, tab.id));
      }
    } else {
      scrollPositions.current[activeTabId] = 0;
      applyWorkspace(pushLocation(workspace, activeTabId, location, {
        title: options.title,
        query: options.query,
      }));
    }
    record({
      kind: "open",
      query: options.query ?? "",
      url,
      host: hostOf(url),
      title: options.title,
      provider,
    });
    announce((options.background ? "Opened in background tab: " : "Opened ") + (hostOf(url) || url));
  }

  function goBack() {
    const next = wsGoBack(workspace, activeTabId);
    if (!next) { announce("No previous page"); return; }
    applyWorkspace(next);
    announce("Back");
  }

  function goForward() {
    const next = wsGoForward(workspace, activeTabId);
    if (!next) { announce("No forward page"); return; }
    applyWorkspace(next);
    announce("Forward");
  }

  function goHome() { navigateCurrentSurface("browser.viewport"); }

  // A new tab is a fresh new-tab surface inserted after the active tab.
  function newTab() {
    const tab = makeSurfaceTab("browser.viewport");
    const index = workspace.tabs.findIndex((item) => item.id === activeTabId);
    const next = wsActivate(wsAddTab(workspace, tab, { index: index + 1 }), tab.id);
    setSidePanel(null);
    applyWorkspace(next);
    setOmnibox(appUrlFor("browser.viewport"));
    announce("New tab");
    omniboxRef.current?.focus();
    omniboxRef.current?.select();
  }

  function runSearch(query: string) {
    const q = query.trim();
    if (!q) return;
    setSearchQuery(q);
    setSearchRun((n) => n + 1);
    setRecentSearches((prev) => {
      const next = [q, ...prev.filter((item) => item !== q)].slice(0, 6);
      kvSet("recent.searches", next);
      return next;
    });
    record({ kind: "search", query: q, provider });
    navigateCurrentSurface("browser.search", q);
    announce("Searching for " + q);
  }

  function closeTab(id: string) {
    const widgetId = widgetIdFromTab(id);
    if (widgetId) { closeWidget(widgetId); return; }
    if (tabs.length === 1) return;
    const closing = tabs.find((tab) => tab.id === id);
    if (closing?.location.kind === "web" && isTauriRuntime()) {
      void invoke("webview_close", { label: webviewLabel(id) }).catch(() => {});
    }
    const next = closeTabState(workspace, id);
    setSelectedTabs((current) => current.filter((tabId) => tabId !== id));
    applyWorkspace(next);
    announce("Tab closed");
  }

  function openSurface(id: string) {
    if (phone) setDrawer(false);
    const s = REG.surfaces[id];
    if (!s) return;
    // Search and history are full pages so their real content has room.
    if (id === "browser.search") { navigateCurrentSurface(id); return; }
    if (id === "browser.history") { navigateSurface(id); return; }
    if (s.placement === "sidepanel") {
      // Only one expanded panel at a time: the left card is a different view,
      // but it should not compete with a right-side detail panel.
      setSidebarOpen(false);
      setSidePanel(id);
      announce(s.label + " panel opened");
      return;
    }
    navigateSurface(id);
  }

  function reload() {
    if (externalUrl && isTauriRuntime()) {
      void invoke("webview_reload", { label: webviewLabel(activeTabId) }).catch(() => setReloadKey((k) => k + 1));
    } else {
      setReloadKey((k) => k + 1);
    }
    setReloading(true);
    window.setTimeout(() => setReloading(false), 520);
    announce("Page reloaded");
  }

  function toggleStar() {
    const on = hasBookmark(bookmarks, currentBookmark.url);
    const next = toggleBookmark(bookmarks, currentBookmark);
    setBookmarks(next);
    saveBookmarks(next);
    announce(on ? "Bookmark removed" : "Bookmarked " + currentBookmark.label);
  }

  function openWidgetTab(widget: Widget) {
    const tabId = tabIdFor(widget);
    if (findSurfaceTab(workspace, tabId)) {
      applyWorkspace(wsActivate(workspace, tabId));
    } else {
      const tab = makeSurfaceTab(tabId, { title: widget.title });
      applyWorkspace(wsActivate(wsAddTab(workspace, tab), tabId));
    }
    setFocusWidget(widget.id);
  }

  function placeWidget(input: { title: string; query: string; body: string }) {
    const widget = makeWidget(input, widgetsRef.current.length);
    const next = [...widgetsRef.current, widget];
    widgetsRef.current = next;
    setWidgets(next);
    saveWidgets(next);
    openWidgetTab(widget);
    addManifestFromRaw(manifestFor(widget));
    grantCapability("Widget", "widget.focus");
    announce("Placed widget " + widget.title);
  }

  async function placeFromAsk(text: string) {
    const ask = parseWidgetAsk(text);
    if (!ask) return;
    announce("Building a widget for " + ask.topic);
    let body = "";
    try {
      const results = await webSearch(ask.topic, 6);
      body = results.map((r, i) => `${i + 1}. ${r.title}\n${r.url}\n${r.content}`).join("\n\n") || "No results.";
    } catch (e: any) {
      body = "Search did not run in this window.\n" + (e?.message || String(e));
    }
    placeWidget({ title: ask.topic, query: ask.topic, body });
  }

  function moveWidget(id: string, x: number, y: number) {
    setWidgets((list) => {
      const next = list.map((w) => w.id === id ? { ...w, x, y } : w);
      widgetsRef.current = next;
      saveWidgets(next);
      return next;
    });
  }

  function resizeWidget(id: string, w: number, h: number) {
    setWidgets((list) => {
      const next = list.map((item) => item.id === id ? { ...item, w, h } : item);
      widgetsRef.current = next;
      saveWidgets(next);
      return next;
    });
  }

  function closeWidget(id: string) {
    const next = widgetsRef.current.filter((w) => w.id !== id);
    widgetsRef.current = next;
    setWidgets(next);
    saveWidgets(next);
    const tab = "widget." + id;
    removeManifest("widget." + id);
    if (focusWidget === id) setFocusWidget(null);
    if (findSurfaceTab(workspace, tab)) {
      let state = workspace;
      if (workspace.tabs.length === 1) {
        state = wsActivate(wsAddTab(workspace, makeSurfaceTab("browser.viewport")), "browser.viewport");
      }
      applyWorkspace(closeTabState(state, tab));
    }
    announce("Widget closed");
  }

  function openBookmark(b: Bookmark) {
    if (b.url.startsWith("http")) { openExternal(b.url, { query: "" }); return; }
    const app = parseAppUrl(b.url);
    if (app?.surface) { navigate(app.surface); return; }
    announce("Saved link: " + b.url);
  }

  function removeSavedBookmark(url: string) {
    const next = removeBookmark(bookmarks, url);
    setBookmarks(next);
    saveBookmarks(next);
    announce("Bookmark removed");
  }

  function resetBookmarks() {
    const next = bookmarkFromRegistry();
    setBookmarks(next);
    saveBookmarks(next);
    announce("Bookmarks reset to registry list");
  }

  function changeProvider(p: SearchProvider) {
    setProvider(p);
    setSearchProvider(p);
    if (activeTab === "browser.search" && searchQuery) setSearchRun((n) => n + 1);
    announce("Search provider " + p);
  }

  function changeLayout(l: SearchLayout) {
    setLayout(l);
    saveSearchLayout(l);
    announce("Search layout " + l);
  }

  function changeTheme(theme: DesignSettings["theme"]) {
    setDesign((d) => ({ ...d, theme }));
    announce("Theme " + theme);
  }

  function changeOpacity(opacity: number) {
    setDesign((d) => ({ ...d, opacity }));
  }

  function createProject(name: string) {
    const project = newProject(name, "proj." + (crypto.randomUUID?.() || Date.now().toString(36)), Date.now());
    const next = [...projects, project];
    setProjects(next);
    saveProjects(next);
    setActiveProjectId(project.id);
    saveActiveProjectId(project.id);
    announce("Project created: " + project.name);
  }

  function selectProject(id: string) {
    setActiveProjectId(id);
    saveActiveProjectId(id);
    const project = projects.find((p) => p.id === id);
    announce(project ? "Active project: " + project.name : "No active project");
  }

  function renameProject(id: string, name: string) {
    const next = projects.map((p) => (p.id === id ? { ...p, name } : p));
    setProjects(next);
    saveProjects(next);
    announce("Project renamed");
  }

  function renameTopic(key: string, name: string) {
    const next = { ...topicNames, [key]: name };
    setTopicNames(next);
    saveTopicNames(next);
    announce("Topic renamed");
  }

  function clearHistoryLog() {
    clearHistory();
    setHistoryEntries([]);
    announce("History cleared");
  }

  function openHistoryEntry(entry: HistoryEntry) {
    if (entry.url) openExternal(entry.url, { query: entry.query, title: entry.title });
  }

  function submitOmni() {
    const q = omnibox.trim();
    if (!q) return;
    setOmniFocus(false);
    setOmniPick(-1);
    const app = parseAppUrl(q);
    if (app) {
      if (app.surface === "browser.search") { runSearch(app.query || ""); return; }
      if (app.surface === "browser.viewport") { goHome(); return; }
      navigateSurface(app.surface);
      return;
    }
    if (/^https?:\/\//i.test(q)) { openExternal(q, { query: "" }); return; }
    const widgetUrl = q.match(/^topos:\/\/widget\/(.+)$/i);
    if (widgetUrl) {
      let title = widgetUrl[1];
      try { title = decodeURIComponent(widgetUrl[1]); } catch { /* keep the raw title */ }
      const found = widgetsRef.current.find((w) => w.title === title);
      if (found) { openWidgetTab(found); return; }
    }
    if (parseWidgetAsk(q)) { void placeFromAsk(q); return; }
    runSearch(q);
  }

  function applyOmniSuggestion(s: OmniSuggestion) {
    setOmniFocus(false);
    setOmniPick(-1);
    if (s.kind === "query") {
      setOmnibox(s.value);
      runSearch(s.value);
      return;
    }
    const url = s.value.startsWith("http") ? s.value : "https://" + s.value;
    setOmnibox(url);
    openExternal(url, { query: "" });
  }

  function cycleTheme() {
    setDesign((d) => {
      const next = THEME_ORDER[(THEME_ORDER.indexOf(d.theme) + 1) % THEME_ORDER.length];
      announce("Theme " + next);
      return { ...d, theme: next };
    });
  }

  function focusOmni() { omniboxRef.current?.focus(); omniboxRef.current?.select(); }
  function toggleFind(force?: boolean) { setFindOpen((v) => (typeof force === "boolean" ? force : !v)); }
  function pinBottombar(force?: boolean) { setBottombarPinned((v) => (typeof force === "boolean" ? force : !v)); }
  function collapseBottombar(v: boolean) {
    setBottombarCollapsed(v);
    if (v) setBottombarPinned(false);
    announce(v ? "Bottom bar collapsed" : "Bottom bar restored");
  }
  function toggleSidebar() {
    if (phone) setDrawer((open) => !open);
    else setSidebarOpen((v) => !v);
  }

  useEffect(() => {
    const query = typeof window.matchMedia === "function" ? window.matchMedia(phoneLayoutQuery()) : null;
    const update = () => {
      setPhone(readPhoneShell(navigator.userAgent || "", window.innerWidth || 0, !!query?.matches));
    };
    update();
    query?.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      query?.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    if (phone) document.documentElement.dataset.phone = "1";
    else {
      delete document.documentElement.dataset.phone;
      setDrawer(false);
    }
    return () => { delete document.documentElement.dataset.phone; };
  }, [phone]);

  useEffect(() => {
    if (!phone || !drawer) return;
    function close(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-phone-menu]")) return;
      setDrawer(false);
    }
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [phone, drawer]);
  function toggleBookmarksBar() {
    const next = !bookmarksVisible;
    setBookmarksVisible(next);
    announce(next ? "Bookmarks bar shown" : "Bookmarks bar hidden");
  }
  function togglePalette() { setPaletteOpen((v) => !v); }
  function toggleContrast() { setA11y((a) => ({ ...a, hc: !a.hc })); }
  function toggleMotion() { setA11y((a) => ({ ...a, motion: !a.motion })); }
  function updateScale(delta: number) {
    setDesign((d) => ({ ...d, scale: Math.round(Math.max(0.8, Math.min(1.5, d.scale + delta * 0.125)) * 1000) / 1000 }));
  }

  // ---- Tier-3 context menu plumbing ----

  function bump(id: string) {
    setCounts((c) => {
      const next = { ...c, [id]: (c[id] || 0) + 1 };
      kvSet("menu.counts", next);
      return next;
    });
  }

  async function copyText(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      announce("Copied to clipboard");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
      announce(ok ? "Copied to clipboard" : "Clipboard unavailable");
    }
  }

  function setGrantMode(subject: string, capability: string, mode: GrantMode) {
    const next = grants.map((g) => {
      if (g.capability !== capability) return g;
      return { ...g, mode: g.subject === subject ? mode : ("denied" as GrantMode) };
    });
    setGrants(next);
    saveGrants(next);
    announce("Grant " + capability + " set to " + mode);
  }

  function grantCapability(subject: string, capability: string) {
    if (!capability) return;
    if (grants.some((g) => g.capability === capability && g.subject === subject)) {
      setGrantMode(subject, capability, "granted");
      return;
    }
    const next: Grant[] = [...grants, {
      id: "grant." + Date.now().toString(36),
      subject, capability, scope: "selection", mode: "granted",
    }];
    setGrants(next);
    saveGrants(next);
    announce("Granted " + capability + " to " + subject);
  }

  function addManifestFromRaw(raw: string): string {
    const parsed = parseManifest(raw);
    if (!parsed) return "Error: invalid manifest JSON or id";
    if (manifests.some((m) => m.id === parsed.id)) return "Error: manifest id already registered";
    const next = [...manifests, parsed];
    setManifests(next);
    saveManifests(next);
    announce("Manifest " + parsed.name + " registered");
    return `Registered ${parsed.name} (${parsed.items.length} item(s)). Grant a capability to enable them.`;
  }

  function removeManifest(id: string) {
    const next = manifests.filter((m) => m.id !== id);
    setManifests(next);
    saveManifests(next);
    announce("Manifest removed");
  }

  function removeMacro(id: string) {
    const next = macros.filter((m) => m.id !== id);
    setMacros(next);
    kvSet("macros.v1", next);
    announce("Macro removed");
  }

  function revertDesign() {
    const prev = kvGet<DesignSettings | null>("design.previous", null);
    if (!prev) { announce("No previous design edit to revert"); return; }
    setDesign(prev);
    announce("Last design edit reverted");
  }

  function requestDesignEdit(title: string, before: string, after: string, next: DesignSettings) {
    const permission = canUse("design.write", ethosMode, grants, "Design");
    if (permission === "deny") { announce("Design editing denied by Ethos"); return; }
    const apply = () => {
      kvSet("design.previous", design);
      setDesign(next);
      announce(title + " applied");
    };
    if (permission === "approval") { setApproval({ title, before, after, apply }); return; }
    apply();
  }

  function buildContext(target: HTMLElement | null, pick: PickedElement | null = picked): MenuContext {
    const closest = (attr: string): string | undefined => {
      const el = target?.closest(`[data-${attr}]`) as HTMLElement | null;
      if (!el) return undefined;
      const key = attr.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
      return (el.dataset as Record<string, string | undefined>)[key];
    };
    const tabId = closest("tab-id");
    const targetTab = tabId ? tabs.find((tab) => tab.id === tabId) : undefined;
    const groupId = closest("group");
    const baseUrl = externalUrl || (activeSurface ? appUrlFor(activeSurface, searchQuery) : appUrlFor("browser.viewport"));
    return {
      surface: activeSurface || "browser.viewport",
      externalUrl,
      selection: readSelection(typeof window.getSelection === "function" ? window.getSelection() : null, baseUrl),
      target: target?.tagName.toLowerCase() || "body",
      targetId: tabId ? "tab:" + tabId
        : groupId ? "group:" + groupId
          : closest("tree") ? "surface:" + closest("tree")
            : closest("ribbon") ? "surface:" + closest("ribbon")
              : closest("tool") ? "tool:" + closest("tool") : undefined,
      picked: pick ? { selector: pick.selector, token: pick.token } : null,
      ethosMode,
      recording: !!recording,
      grants,
      macros,
      pluginItems,
      counts,
      surfaces: Object.entries(REG.surfaces).map(([id, s]) => ({ id, label: s.label })),
      groups: workspace.groups.map((group) => ({ id: group.id, name: group.name, color: group.color })),
      selectedTabIds: selectedTabs,
      activeTabId,
      tabGroupId: targetTab?.groupId ?? null,
    };
  }

  function openMenuAt(x: number, y: number, target: HTMLElement | null, pick: PickedElement | null = picked) {
    const ctx = buildContext(target, pick);
    lastContextRef.current = ctx;
    setMenu({ x, y, ctx });
  }

  function openContextMenu(e: ReactMouseEvent<HTMLElement>) {
    e.preventDefault();
    openMenuAt(e.clientX, e.clientY, e.target as HTMLElement);
  }

  function handlePick(p: PickedElement) {
    setPicked(p);
    setPickerOpen(false);
    announce("Picked " + p.selector + (p.token ? " · " + p.token : ""));
    openMenuAt(p.x, p.y, p.element, p);
  }

  function runMacro(m: Macro) {
    const base = lastContextRef.current;
    if (!base) { announce("Open a context menu before running a macro"); return; }
    const all = buildMenuItems(base);
    for (const step of m.steps) {
      const found = all.find((i) => i.id === step);
      if (found && !found.id.startsWith("macro.run")) dispatch(found);
    }
    announce("Ran macro " + m.label);
  }

  function runPluginItem(item: MenuItem) {
    const action = item.action;
    if (!action) { announce("Plugin item has no declared action"); return; }
    const permission = canUse(item.capability, ethosMode, grants, item.permission);
    if (permission === "deny") { announce("Plugin action denied by Ethos"); return; }
    const run = () => {
      executePluginAction(action, {
        command: (id) => runCommand(id),
        openUrl: (url) => openExternal(url),
        search: (query) => runSearch(query),
        openSurface: (surface) => {
          const app = parseAppUrl(surface);
          openSurface(app ? app.surface : surface);
        },
        copy: copyText,
        note: (text) => {
          saveNote({
            id: "n" + Date.now().toString(36),
            title: text.slice(0, 48) || item.label,
            body: text,
            tags: ["plugin"],
          });
        },
        confirmScript: async (source) => {
          if (!source) return false;
          try {
            // C1 P2-6: native Tauri dialog via plugin-dialog ask(), NOT
            // window.confirm — page JS (e.g. canvas code nodes run earlier
            // in the main window) can monkey-patch window.confirm, but it
            // cannot intercept ask(), which goes over IPC to the OS dialog.
            // Honesty: ask() (plugin-dialog v2.8.4 types) documents no
            // message-length limit, but OS dialogs may clip very long
            // text, so we never claim the native dialog showed it all —
            // show at most the first 2000 chars plus the total length.
            // The Ethos approval card's <pre> full-source display
            // (approval.scriptSource, rendered below) remains the complete
            // record in approval flows; for sources <= 2000 chars the
            // exact source is shown here.
            const LIMIT = 2000;
            const shown = source.length > LIMIT ? source.slice(0, LIMIT) : source;
            const note = source.length > LIMIT
              ? `\n\n… (truncated: first ${LIMIT} chars shown; full source length ${source.length} chars)`
              : "";
            return await ask(`Run this plugin script?\n\n${shown}${note}`, {
              title: "Run this plugin script?",
              kind: "warning",
            });
          } catch {
            return false; // fail closed: dialog unavailable or rejected
          }
        },
        script: (source) => {
          // See the 'unsafe-eval' CSP note at the canvas `new Function`
          // sink in lib/engine.ts: this plugin runner is the other sink it covers.
          const fn = new Function("topos", `"use strict";\n${source}`);
          fn({
            copy: copyText,
            search: runSearch,
            open: openExternal,
            note: (text: string) => saveNote({
              id: "n" + Date.now().toString(36), title: text.slice(0, 48) || "Plugin note", body: text, tags: ["plugin"],
            }),
          });
          return "Plugin script ran";
        },
        selection: menu?.ctx.selection.text || "",
        url: menu?.ctx.selection.url || externalUrl,
      }).then((message) => announce(message)).catch((cause) => {
        announce("Plugin action failed: " + (cause instanceof Error ? cause.message : String(cause)));
      });
    };
    if (permission === "approval") {
      const detailed = describePluginActionDetailed(action);
      setApproval({
        title: "Plugin action: " + item.label,
        before: "no change",
        after: detailed,
        ...(action.type === "script" ? { scriptSource: detailed } : {}),
        apply: run,
      });
      return;
    }
    run();
  }

  function dispatch(item: MenuItem) {
    const sel = menu?.ctx.selection || { text: "", url: null };
    bump(item.id);
    if (recording && item.id !== "macro.record" && item.id !== "macro.stop") {
      setRecording([...recording, item.id]);
    }
    setMenu(null);
    switch (item.id) {
      case "browser.back": case "browser.forward": case "browser.reload":
      case "browser.bookmark": case "browser.find":
        runCommand(item.payload || ""); break;
      case "browser.copy": void copyText(sel.text); break;
      case "browser.copy-link": if (sel.url) void copyText(sel.url); break;
      case "browser.search": runSearch(sel.text); break;
      case "browser.link-tab": if (sel.url) openExternal(sel.url, { newTab: true }); break;
      case "browser.link-popout": if (sel.url) openPopout(sel.url); break;
      case "browser.link-system":
        if (sel.url) void openUrl(sel.url).catch(() => announce("System browser unavailable"));
        break;
      case "topos.note":
        saveNote({ id: "n" + Date.now().toString(36), title: sel.text.slice(0, 48) || "Selection", body: sel.text, tags: ["selection"] });
        openSurface("workspace.notes"); announce("Note saved from selection"); break;
      case "topos.canvas": {
        if (!sel.text) { announce("Select text first"); break; }
        const node = appendTextNode(sel.text, "note");
        window.dispatchEvent(new CustomEvent("topos:canvas-node", { detail: node }));
        openSurface("workspace.canvas");
        announce("Selection added to canvas");
        break;
      }
      case "topos.agent":
        window.dispatchEvent(new CustomEvent("topos:agent-prompt", { detail: { text: sel.text } }));
        openSurface("service.agent_host"); announce("Selection sent to agent"); break;
      case "topos.design": case "topos.theme": case "topos.bottombar": case "topos.sidebar":
      case "topos.summary":
        runCommand(item.payload || ""); break;
      case "topos.extensions": setRegTab("menus"); openSurface("registry.tools"); break;
      case "canvas.add.note": case "canvas.add.search": case "canvas.add.llm": case "canvas.add.input": {
        const kind = (item.payload || "note") as NodeKind;
        if (!sel.text) { announce("Select text first"); break; }
        const node = appendTextNode(sel.text, kind);
        window.dispatchEvent(new CustomEvent("topos:canvas-node", { detail: node }));
        openSurface("workspace.canvas");
        announce(`Added ${kind} node from selection`);
        break;
      }
      case "window.snap.left": void snapWindow("left"); break;
      case "window.snap.right": void snapWindow("right"); break;
      case "window.maximize": winAction("maximize"); break;
      case "window.minimize": winAction("minimize"); break;
      case "design.pick": setPickerOpen(true); break;
      case "design.selector": void copyText(picked?.selector || ""); break;
      case "design.token": {
        const tok = picked?.token;
        if (!tok) break;
        const value = picked?.color || "";
        requestDesignEdit("Edit " + tok, design.tokens[tok] || "(theme default)", value || "(clear override)",
          { ...design, tokens: { ...design.tokens, [tok]: value } });
        setFocusToken(tok); openSurface("service.design"); break;
      }
      case "design.accent": {
        const value = picked?.color;
        if (!value) { announce("Pick an element first"); break; }
        requestDesignEdit("Set accent from element", design.accent || "(theme default)", value,
          { ...design, accent: value });
        break;
      }
      case "design.revert": {
        const prev = kvGet<DesignSettings | null>("design.previous", null);
        if (!prev) { announce("No previous design edit to revert"); break; }
        requestDesignEdit("Revert last design edit", "current design", "previous design", prev);
        break;
      }
      case "macro.record": setRecording([]); announce("Macro recording started"); break;
      case "macro.stop":
        if (recording && recording.length) {
          setMacros(addMacro(macros, `Macro ${macros.length + 1}`, recording));
          announce("Macro saved");
        }
        setRecording(null);
        break;
      case "tab.close": if (item.payload) closeTab(item.payload); break;
      case "tab.others": {
        const keep = item.payload;
        const keepTab = keep ? tabs.find((tab) => tab.id === keep) : undefined;
        if (keep && keepTab) {
          for (const tab of tabs) {
            if (tab.id !== keep && tab.location.kind === "web" && isTauriRuntime()) {
              void invoke("webview_close", { label: webviewLabel(tab.id) }).catch(() => {});
            }
          }
          const nav = { [keep]: workspace.nav[keep] || { entries: [locationKey(keepTab.location)], index: 0 } };
          applyWorkspace({ ...workspace, tabs: [keepTab], nav, activeTabId: keep });
          const drop = widgetsRef.current.filter((w) => tabIdFor(w) !== keep);
          if (drop.length) {
            const nextWidgets = widgetsRef.current.filter((w) => tabIdFor(w) === keep);
            widgetsRef.current = nextWidgets;
            setWidgets(nextWidgets);
            saveWidgets(nextWidgets);
            drop.forEach((w) => removeManifest("widget." + w.id));
          }
          announce("Other tabs closed");
        }
        break;
      }
      case "tab.select.range": if (item.payload) setSelectedTabs([item.payload]); break;
      case "tab.select.none": setSelectedTabs([]); announce("Tab selection cleared"); break;
      case "tab.group.new": {
        const ids = (item.payload || "").split(",").filter((id) => tabs.some((tab) => tab.id === id));
        setGroupDialog({ mode: "create", tabIds: ids.length ? ids : [activeTabId], name: "" });
        break;
      }
      case "tab.group.remove":
        if (item.payload) {
          setWorkspace((current) => patchTab(current, item.payload!, { groupId: null }));
          announce("Tab removed from group");
        }
        break;
      case "group.rename":
        if (item.payload) {
          const group = workspace.groups.find((g) => g.id === item.payload);
          setGroupDialog({ mode: "rename", groupId: item.payload, tabIds: [], name: group?.name || "" });
        }
        break;
      case "group.collapse":
        if (item.payload) {
          setWorkspace((current) => toggleGroupCollapsed(current, item.payload!));
          announce("Group collapsed state changed");
        }
        break;
      case "group.ungroup":
        if (item.payload) {
          setWorkspace((current) => removeGroup(current, item.payload!));
          announce("Group ungrouped");
        }
        break;
      case "group.close": {
        const group = workspace.groups.find((g) => g.id === item.payload);
        if (!group) break;
        const doomed = tabs.filter((tab) => tab.groupId === group.id);
        let next = workspace;
        for (const tab of doomed) {
          if (next.tabs.length <= 1) break;
          if (tab.location.kind === "web" && isTauriRuntime()) {
            void invoke("webview_close", { label: webviewLabel(tab.id) }).catch(() => {});
          }
          next = closeTabState(next, tab.id);
        }
        applyWorkspace(removeGroup(next, group.id));
        announce("Group closed");
        break;
      }
      default:
        if (item.id.startsWith("macro.run.")) {
          const m = macros.find((x) => x.id === item.payload);
          if (m) runMacro(m);
        } else if (item.id.startsWith("open.")) {
          openSurface(item.payload || "");
        } else if (item.id.startsWith("tab.group.add.")) {
          const groupId = item.id.slice("tab.group.add.".length);
          const ids = (item.payload || "").split(",").filter(Boolean);
          if (groupId && ids.length) {
            setWorkspace((current) => assignGroup(current, ids, groupId));
            announce("Tab added to group");
          }
        } else if (item.id.startsWith("plugin.")) {
          const show = /^(widget\.[a-zA-Z0-9._-]+):show$/.exec(item.payload || "");
          const widget = show ? widgetsRef.current.find((w) => tabIdFor(w) === show[1]) : undefined;
          if (widget && show) { openWidgetTab(widget); announce("Show widget " + widget.title); }
          else runPluginItem(item);
        }
        break;
    }
  }

  // Frameless shell window management. Native drag regions are declared in the
  // titlebar markup; this wrapper serves the corner controls and maximize state.
  // Outside Tauri the actions reject so the failure can be announced instead of
  // looking like a dead button.
  const win = useMemo(() => {
    const unavailable = (action: string) => () => Promise.reject(new Error(`${action} requires the desktop app`));
    type WinHandle = ReturnType<typeof getCurrentWindow>;
    type ResizeDirection = Parameters<WinHandle["startResizeDragging"]>[0];
    try {
      const w = getCurrentWindow();
      return {
        minimize: () => w.minimize(),
        toggleMaximize: () => w.toggleMaximize(),
        close: () => w.close(),
        isMaximized: () => w.isMaximized(),
        startDragging: () => w.startDragging(),
        startResizeDragging: (direction: ResizeDirection) => w.startResizeDragging(direction),
        setSize: (size: PhysicalSize) => w.setSize(size),
        setPosition: (position: PhysicalPosition) => w.setPosition(position),
        onResized: (cb: () => void) => {
          const result = w.onResized(cb) as (() => void) | Promise<() => void>;
          if (typeof result === "function") return result;
          let unlisten: (() => void) | undefined;
          let disposed = false;
          void Promise.resolve(result).then((fn) => {
            unlisten = typeof fn === "function" ? fn : undefined;
            if (disposed) unlisten?.();
          }).catch(() => {});
          return () => { disposed = true; unlisten?.(); };
        },
      };
    } catch {
      return {
        minimize: unavailable("minimize"),
        toggleMaximize: unavailable("maximize"),
        close: unavailable("close"),
        isMaximized: () => Promise.resolve(false),
        startDragging: unavailable("drag"),
        startResizeDragging: (_direction: Parameters<ReturnType<typeof getCurrentWindow>["startResizeDragging"]>[0]) => unavailable("resize")(),
        setSize: (_size: PhysicalSize) => Promise.reject(new Error("setSize requires the desktop app")),
        setPosition: (_position: PhysicalPosition) => Promise.reject(new Error("setPosition requires the desktop app")),
        onResized: (_cb: () => void) => () => {},
      };
    }
  }, []);
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    let alive = true;
    const sync = () => { win.isMaximized().then((v) => { if (alive) setMaximized(v); }).catch(() => {}); };
    sync();
    const unsub = win.onResized(sync);
    return () => { alive = false; unsub(); };
  }, [win]);
  function winAction(action: "minimize" | "maximize" | "close") {
    const call = action === "minimize" ? win.minimize() : action === "maximize" ? win.toggleMaximize() : win.close();
    void call.catch(() => announce(`Window action unavailable: ${action}`));
  }

  /** Snap the frameless window to the left or right half of the current monitor. */
  async function snapWindow(side: "left" | "right") {
    try {
      const monitor = await currentMonitor();
      if (!monitor) throw new Error("no monitor");
      const area = monitor.workArea || { position: monitor.position, size: monitor.size };
      const width = Math.max(320, Math.floor(area.size.width / 2));
      const height = Math.max(240, area.size.height);
      await win.setSize(new PhysicalSize(width, height));
      await win.setPosition(new PhysicalPosition(side === "left" ? area.position.x : area.position.x + width, area.position.y));
      announce("Window snapped " + side);
    } catch {
      announce("Snapping requires the desktop app");
    }
  }

  // Programmatic native drag: the titlebar is one drag region; interactive
  // targets (buttons, links, tabs) keep their own behavior. No JS runs while
  // the window moves, so there is nothing to lag or displace.
  function titlebarMouseDown(e: ReactMouseEvent<HTMLElement>) {
    if (phone || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.("button, input, a, select, textarea, [role='tab'], [role='button'], [data-no-drag], .ws-group")) return;
    e.preventDefault();
    win.startDragging().catch(() => {});
  }

  function titlebarDoubleClick(e: ReactMouseEvent<HTMLElement>) {
    if (phone) return;
    if ((e.target as HTMLElement).closest?.("button, input, a, select, textarea, [role='tab'], [role='button'], [data-no-drag], .ws-group")) return;
    win.toggleMaximize().catch(() => {});
  }

  function windowEdgeMouseDown(e: ReactMouseEvent<HTMLElement>, direction: "North" | "South" | "East" | "West" | "NorthEast" | "NorthWest" | "SouthEast" | "SouthWest") {
    e.preventDefault();
    win.startResizeDragging(direction).catch(() => {});
  }

  // ---- resizable workspace panels ----
  // A separator between the browser and each side panel. Dragging updates the
  // stored width live; the pure helpers clamp the range and own persistence.
  function beginPanelResize(e: ReactMouseEvent<HTMLElement>, side: PanelSide) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = panelWidths[side];
    document.body.classList.add("resizing-panel");
    const move = (ev: MouseEvent) => {
      setPanelWidths((w) => ({ ...w, [side]: dragPanelWidth(side, startWidth, startX, ev.clientX) }));
    };
    const up = () => {
      document.body.classList.remove("resizing-panel");
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  function panelKeyDown(e: ReactKeyboardEvent<HTMLElement>, side: PanelSide) {
    if (!["ArrowLeft", "ArrowRight", "Home"].includes(e.key)) return;
    e.preventDefault();
    setPanelWidths((w) => ({ ...w, [side]: stepPanelWidth(side, w[side], e.key) }));
  }

  function panelResizer(side: PanelSide, label: string) {
    const limit = PANEL_LIMITS[side];
    return (
      <div className="panel-resizer" role="separator" aria-orientation="vertical"
        aria-label={label} aria-valuenow={panelWidths[side]} aria-valuemin={limit.min} aria-valuemax={limit.max}
        tabIndex={0} title="Drag to resize; arrow keys step, Home resets"
        onMouseDown={(e) => beginPanelResize(e, side)}
        onKeyDown={(e) => panelKeyDown(e, side)} />
    );
  }

  // ---- tab multi-select and groups ----
  function tabGroupFor(tab: WorkspaceTab): TabGroup | undefined {
    return tab.groupId ? workspace.groups.find((group) => group.id === tab.groupId) : undefined;
  }

  function onTabClick(e: ReactMouseEvent<HTMLElement>, tab: WorkspaceTab, index: number) {
    if (e.ctrlKey || e.metaKey) {
      setSelectedTabs((current) => current.includes(tab.id)
        ? current.filter((id) => id !== tab.id)
        : [...current, tab.id]);
      setTabAnchor(index);
      return;
    }
    if (e.shiftKey && tabAnchor >= 0) {
      const start = Math.min(tabAnchor, index);
      const end = Math.max(tabAnchor, index);
      setSelectedTabs(tabs.slice(start, end + 1).map((item) => item.id));
      return;
    }
    setSelectedTabs([]);
    setTabAnchor(index);
    activateTabId(tab.id);
  }

  function onTabContextMenu(e: ReactMouseEvent<HTMLElement>, tab: WorkspaceTab) {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedTabs.includes(tab.id)) setSelectedTabs([]);
    openMenuAt(e.clientX, e.clientY, e.target as HTMLElement);
  }

  function submitGroupDialog(name: string) {
    if (!groupDialog) return;
    const nextName = name.trim() || "Group";
    if (groupDialog.mode === "create") {
      const color = GROUP_COLORS[workspace.groups.length % GROUP_COLORS.length];
      setWorkspace((current) => createGroup(current, nextName, groupDialog.tabIds, color));
      announce(`Grouped ${groupDialog.tabIds.length} tab${groupDialog.tabIds.length === 1 ? "" : "s"}`);
    } else if (groupDialog.groupId) {
      setWorkspace((current) => updateGroup(current, groupDialog.groupId!, { name: nextName }));
      announce("Group renamed");
    }
    setGroupDialog(null);
    setSelectedTabs([]);
  }

  function handlePageScroll() {
    if (externalUrl) return;
    const viewport = pageViewportRef.current;
    if (!viewport) return;
    scrollPositions.current[activeTabId] = viewport.scrollTop;
    if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => {
      saveScrollMap(scrollPositions.current);
      scrollTimer.current = null;
    }, 250);
  }

  useEffect(() => () => {
    if (scrollTimer.current) {
      window.clearTimeout(scrollTimer.current);
      saveScrollMap(scrollPositions.current);
    }
  }, []);

  function runCommand(id: string) {
    switch (id) {
      case "theme.toggle": cycleTheme(); break;
      case "tab.new": newTab(); break;
      case "tab.close": {
        // Palette/runCommand carries no payload (unlike the context-menu
        // dispatch, which passes the clicked tab id): close the active tab.
        if (!tabs.length || !activeTabId) { announce("No tab to close"); break; }
        closeTab(activeTabId);
        break;
      }
      case "omnibox.focus": case "search.focus": focusOmni(); break;
      case "find.in.page": toggleFind(true); break;
      case "nav.back": goBack(); break;
      case "nav.forward": goForward(); break;
      case "nav.reload": reload(); break;
      case "nav.home": goHome(); break;
      case "bookmark.toggle": toggleStar(); break;
      case "shell.bookmarksbar.toggle": toggleBookmarksBar(); break;
      case "shell.bottombar.toggle": pinBottombar(); break;
      case "shell.sidebar.toggle": toggleSidebar(); break;
      case "contrast.toggle": toggleContrast(); break;
      case "motion.toggle": toggleMotion(); break;
      case "settings.open": openSurface("service.policy"); break;
      case "design.open": openSurface("service.design"); break;
      case "extensions.open": setRegTab("menus"); openSurface("registry.tools"); break;
      case "note.new": openSurface("workspace.notes"); break;
      case "ide.new-page": {
        const existing = findSurfaceTab(workspace, "workspace.code");
        if (existing) {
          activateTabId(existing.id);
          kvSet("ide.newPagePending", false);
          window.setTimeout(() => window.dispatchEvent(new CustomEvent("topos:new-page")), 0);
        } else {
          kvSet("ide.newPagePending", true);
          openSurface("workspace.code");
        }
        break;
      }
      case "canvas.run":
        // The registry command is surface-scoped: with the canvas active it
        // runs the existing graph (Canvas bridges `topos:canvas-run` to its
        // own run()); from anywhere else it opens the canvas surface.
        if (activeSurface === "workspace.canvas") {
          window.dispatchEvent(new CustomEvent("topos:canvas-run"));
          announce("Running canvas");
        } else {
          openSurface("workspace.canvas");
        }
        break;
      case "palette.open": togglePalette(); break;
      case "overlay.close": setPaletteOpen(false); break;
      case "summary.toggle": if (summary) setSummaryOpen((open) => !open); else announce("Run a multi-word search to get a summary"); break;
      case "window.snap.left": void snapWindow("left"); break;
      case "window.snap.right": void snapWindow("right"); break;
      case "window.snap.max": winAction("maximize"); break;
      case "surface.next": {
        const i = tabs.findIndex((tab) => tab.id === activeTabId);
        const next = tabs[(i + 1) % tabs.length];
        if (next) openTab(next.id);
        break;
      }
      case "surface.previous": {
        const i = tabs.findIndex((tab) => tab.id === activeTabId);
        const next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (next) openTab(next.id);
        break;
      }
      default: break;
    }
  }

  function fuzzy(q: string, s: string) {
    if (!q) return true;
    const needle = q.toLowerCase();
    let i = 0;
    for (const c of s.toLowerCase()) { if (c === needle[i]) i++; }
    return i === needle.length;
  }

  function palData(): PalItem[] {
    return [
      { label: bottombarCollapsed ? "Show bottom bar" : "Collapse bottom bar", source: "command", action: () => collapseBottombar(!bottombarCollapsed) },
      { label: "New tab", source: "command", key: "Ctrl+T", action: newTab },
      { label: "Group selected tabs…", source: "command", key: "Ctrl+Shift+G", action: () => setGroupDialog({ mode: "create", tabIds: selectedTabs.length ? selectedTabs : [activeTabId], name: "" }) },
      { label: "Toggle AI summary", source: "command", key: "Ctrl+Shift+I", action: () => runCommand("summary.toggle") },
      { label: "Snap window left", source: "command", action: () => void snapWindow("left") },
      { label: "Snap window right", source: "command", action: () => void snapWindow("right") },
      ...Object.entries(REG.commands).map(([id, c]) => ({ label: c.label, source: "command", key: c.key, action: () => runCommand(id) })),
      ...Object.entries(REG.surfaces).map(([id, s]) => ({ label: "Open " + s.label, source: "page", key: s.key, action: () => openSurface(id) })),
      ...NODE_KINDS.map((kind) => ({
        label: "Add " + NODE_DEFS[kind].label + " node",
        source: "node",
        action: () => {
          const node = appendNode(kind);
          window.dispatchEvent(new CustomEvent("topos:canvas-node", { detail: node }));
          openSurface("workspace.canvas");
          announce("Added " + NODE_DEFS[kind].label + " node");
        },
      })),
      ...REG.chrome.bookmarks.map((b) => ({
        label: b.label + " / " + b.url, source: "bookmark",
        action: () => {
          if (/^https?:\/\//i.test(b.url)) openExternal(b.url);
          else {
            const app = parseAppUrl(b.url);
            if (app) navigate(app.surface);
          }
        },
      })),
      ...Object.entries(REG.tools).map(([, t]) => ({ label: t.label, source: "tool", action: () => navigate("service.agent_host") })),
      ...widgetsRef.current.map((w) => ({ label: "Show widget " + w.title, source: "plugin", action: () => navigate(tabIdFor(w)) })),
    ];
  }

  const palItems = palData().filter((x) => fuzzy(palQuery.trim(), x.label)).slice(0, 40);
  const safePalSel = Math.min(palSel, Math.max(0, palItems.length - 1));
  const palGroups: Record<string, Array<{ item: PalItem; index: number }>> = {};
  palItems.forEach((item, index) => { (palGroups[item.source] = palGroups[item.source] || []).push({ item, index }); });

  function execPal(i: number) {
    const it = palItems[i];
    setPaletteOpen(false);
    if (it) it.action();
  }

  // Single global keyboard handler, always calling the latest closures.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e: KeyboardEvent) => {
    const c = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (c && k === "k") { e.preventDefault(); togglePalette(); return; }
    if (e.key === "Escape") {
      setPaletteOpen(false);
      setProfileOpen(false);
      if (approval) setApproval(null);
      if (groupDialog) setGroupDialog(null);
      if (menu) setMenu(null);
      if (findOpen) setFindOpen(false);
      if (sidePanel) setSidePanel(null);
      if (summaryOpen) setSummaryOpen(false);
      return;
    }
    if (paletteOpen) {
      if (e.key === "ArrowDown") { e.preventDefault(); setPalSel((s) => Math.min(s + 1, palItems.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setPalSel((s) => Math.max(s - 1, 0)); }
      else if (e.key === "Enter") { e.preventDefault(); execPal(safePalSel); }
      return;
    }
    if (c && e.shiftKey && k === "e") { e.preventDefault(); cycleTheme(); return; }
    if (c && e.shiftKey && k === "h") { e.preventDefault(); toggleContrast(); return; }
    if (c && e.altKey && k === "m") { e.preventDefault(); toggleBookmarksBar(); return; }
    if (c && e.shiftKey && k === "m") { e.preventDefault(); toggleMotion(); return; }
    if (c && e.shiftKey && k === "a") { e.preventDefault(); openSurface("service.policy"); return; }
    if (c && e.shiftKey && k === "d") { e.preventDefault(); openSurface("service.design"); return; }
    if (c && e.shiftKey && k === "b") { e.preventDefault(); toggleSidebar(); return; }
    if (c && e.altKey && /^[1-9]$/.test(e.key)) {
      const m = macros[Number(e.key) - 1];
      if (m) { e.preventDefault(); runMacro(m); }
      return;
    }
    if (c && /^[1-9]$/.test(e.key)) {
      const hit = Object.keys(REG.surfaces).find((id) => REG.surfaces[id].key === "Ctrl+" + e.key);
      if (hit) { e.preventDefault(); openSurface(hit); }
      return;
    }
    if (c && e.key === "Tab") {
      e.preventDefault();
      const i = tabs.findIndex((tab) => tab.id === activeTabId);
      const next = tabs[e.shiftKey ? (i - 1 + tabs.length) % tabs.length : (i + 1) % tabs.length];
      if (next) openTab(next.id);
      return;
    }
    if (c && e.altKey && e.key === "ArrowLeft") { e.preventDefault(); void snapWindow("left"); return; }
    if (c && e.altKey && e.key === "ArrowRight") { e.preventDefault(); void snapWindow("right"); return; }
    if (c && e.shiftKey && k === "g") {
      e.preventDefault();
      setGroupDialog({ mode: "create", tabIds: selectedTabs.length ? selectedTabs : [activeTabId], name: "" });
      return;
    }
    if (c && e.shiftKey && k === "i") { e.preventDefault(); runCommand("summary.toggle"); return; }
    if (c && e.key === "ArrowLeft") { e.preventDefault(); goBack(); return; }
    if (c && e.key === "ArrowRight") { e.preventDefault(); goForward(); return; }
    if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); goBack(); return; }
    if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); goForward(); return; }
    if (e.altKey && e.key === "Home") { e.preventDefault(); goHome(); return; }
    if (c && k === "r") { e.preventDefault(); reload(); return; }
    if (c && k === "d") { e.preventDefault(); toggleStar(); return; }
    if (c && k === "f") { e.preventDefault(); toggleFind(true); return; }
    if (c && k === "l") { e.preventDefault(); focusOmni(); return; }
    if (c && k === "/") { e.preventDefault(); focusOmni(); return; }
    if (c && e.altKey && k === "b") { e.preventDefault(); collapseBottombar(!bottombarCollapsed); return; }
    if (c && k === "b") { e.preventDefault(); pinBottombar(); return; }
    if (c && e.altKey && k === "n") { e.preventDefault(); runCommand("ide.new-page"); return; }
    if (c && k === "n") { e.preventDefault(); openSurface("workspace.notes"); return; }
    // Surface-scoped: Ctrl+Enter runs the canvas graph only while the canvas
    // is the active tab (registry: canvas.run surface workspace.canvas); it
    // must not hijack Enter inside editors on other surfaces.
    if (c && e.key === "Enter") {
      if (activeSurface === "workspace.canvas") { e.preventDefault(); runCommand("canvas.run"); }
      return;
    }
    if (c && k === "w") { e.preventDefault(); closeTab(activeTabId); return; }
    if (c && k === "t") { e.preventDefault(); newTab(); return; }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // Native Tauri app/tray menu items forward their ids into the same command
  // runner the palette and context menu use. A ref keeps the listener on the
  // latest workspace state instead of the state at mount.
  const commandRef = useRef<(id: string) => void>(() => {});
  commandRef.current = runCommand;
  useEffect(() => {
    function onNative(e: Event) {
      const id = String((e as CustomEvent<{ id?: string }>).detail?.id || "");
      if (id) commandRef.current(id);
    }
    window.addEventListener("topos:native-menu", onNative);
    return () => window.removeEventListener("topos:native-menu", onNative);
  }, []);

  const placeRef = useRef(placeWidget);
  placeRef.current = placeWidget;
  useEffect(() => {
    function onPlace(e: Event) {
      const detail = (e as CustomEvent<{ title?: string; query?: string; body?: string }>).detail;
      if (!detail?.query && !detail?.title) return;
      placeRef.current({
        title: detail.title || detail.query || "Widget",
        query: detail.query || detail.title || "",
        body: detail.body || "",
      });
    }
    window.addEventListener("topos:place-widget", onPlace);
    return () => window.removeEventListener("topos:place-widget", onPlace);
  }, []);

  function renderPage() {
    if (widgetIdFromTab(activeTabId)) {
      // Item 24 (polish): the "Drag the widget by its title." hint is gone;
      // the widget page renders the draggable layer only.
      return <div className="page work-board" />;
    }
    if (externalUrl) {
      return (
        <div className="page page-web">
          <Browser key={activeTabId} tabId={activeTabId} initialUrl={externalUrl}
            suspended={!!menu || paletteOpen || pickerOpen || profileOpen || !!approval || !!groupDialog || omniFocus}
            onNativeError={announce} />
        </div>
      );
    }
    switch (activeSurface) {
      case "browser.viewport":
        return (
          <div className="page page-home">
            <NewTabView
              recentSearches={recentSearches}
              onRunSearch={runSearch}
              onOpenPalette={togglePalette}
              showHints={!phone}
            />
          </div>
        );
      case "browser.search":
        return (
          <div className="page">
            <Search
              initialQuery={searchQuery}
              provider={provider}
              layout={layout}
              runId={searchRun}
              recentSearches={recentSearches}
              onRunSearch={runSearch}
              onOpenResult={(result, options) => openExternal(result.url, {
                query: searchQuery,
                title: result.title,
                ...options,
              })}
            />
          </div>
        );
      case "browser.history":
        return (
          <div className="page">
            <HistoryView
              entries={historyEntries}
              projects={projects}
              activeProjectId={activeProjectId}
              topicNames={topicNames}
              onRunSearch={runSearch}
              onOpenEntry={openHistoryEntry}
              onClear={clearHistoryLog}
              onCreateProject={createProject}
              onSetActiveProject={selectProject}
              onRenameProject={renameProject}
              onRenameTopic={renameTopic}
              onOpenCanvas={() => openSurface("workspace.canvas")}
            />
          </div>
        );
      case "workspace.notes":
        return <div className="page"><Notes /></div>;
      case "workspace.canvas":
        return <div className="page"><Canvas /></div>;
      case "workspace.code":
        return <div className="page page-ide"><Code /></div>;
      case "service.agent_host":
        return <div className="page page-agent"><Agent /></div>;
      case "service.memory":
        return <div className="page"><MemoryView /></div>;
      case "service.policy":
        return <div className="page"><SettingsView
          ethosMode={ethosMode}
          setEthosMode={setEthosMode}
          design={design}
          onDesign={setDesign}
          provider={provider}
          onProvider={changeProvider}
          layout={layout}
          onLayout={changeLayout}
          onOpenDesign={() => openSurface("service.design")}
          onOpenAgent={() => openSurface("service.agent_host")}
          onOpenHistory={() => openSurface("browser.history")}
          onClearHistory={clearHistoryLog}
          onResetBookmarks={resetBookmarks}
          a11y={a11y}
          onToggleContrast={toggleContrast}
          onToggleMotion={toggleMotion}
          onScale={updateScale}
          historyCount={historyEntries.length}
          bookmarkCount={bookmarks.length}
          noteCount={allNotes.length}
          version={packageJson.version}
        /></div>;
      case "service.design":
        return <div className="page"><DesignView settings={design} onChange={setDesign}
          onReset={() => setDesign({ ...DEFAULT_DESIGN, tokens: {} })} focusToken={focusToken}
          searchLayout={layout} onSearchLayout={changeLayout} /></div>;
      case "registry.tools":
        return <div className="page">
          <ExtensionsView regTab={regTab} setRegTab={setRegTab} grants={grants} onSetGrant={setGrantMode}
            onGrantCapability={grantCapability}
            manifests={manifests} onAddManifest={addManifestFromRaw} onRemoveManifest={removeManifest}
            macros={macros} onRemoveMacro={removeMacro} onRunPlugin={runPluginItem} /></div>;
      default:
        return (
          <div className="page page-home">
            <NewTabView recentSearches={recentSearches} onRunSearch={runSearch} onOpenPalette={togglePalette} showHints={!phone} />
          </div>
        );
    }
  }

  // The expanded left card is a workspace index, not a second copy of the ribbon.
  const allNotes = listNotes();
  const sidebarNotes = allNotes.slice(0, 4);
  const graph = loadGraph();

  const bbGroups: Record<string, Array<[string, any]>> = {};
  Object.entries(REG.surfaces).forEach(([id, s]) => {
    if (bbFilter && !(s.label + " " + s.group).toLowerCase().includes(bbFilter.toLowerCase())) return;
    (bbGroups[s.group] = bbGroups[s.group] || []).push([id, s]);
  });
  const bbTools = Object.entries(REG.tools).filter(([, t]) => t.default && (!bbFilter || t.label.toLowerCase().includes(bbFilter.toLowerCase())));
  const bbCount = Object.values(bbGroups).reduce((n, items) => n + items.length, 0) + bbTools.length;

  const starOn = hasBookmark(bookmarks, currentBookmark.url);
  const omniSuggestions = useMemo(() => {
    const q = omnibox.trim().toLowerCase();
    if (!q) return [] as OmniSuggestion[];
    const queries = [...new Set([...recentSearches, ...historyEntries.filter((e) => e.kind === "search").map((e) => e.query)])]
      .filter((value) => value && value.toLowerCase() !== q && value.toLowerCase().includes(q))
      .slice(0, 5)
      .map((value) => ({ kind: "query" as const, value, label: value }));
    const hosts = [...new Set(historyEntries.map((e) => e.host).filter((h): h is string => !!h))]
      .filter((value) => value.toLowerCase().includes(q))
      .slice(0, 4)
      .map((value) => ({ kind: "host" as const, value, label: value }));
    return [...queries, ...hosts].slice(0, 8);
  }, [omnibox, recentSearches, historyEntries]);

  return (
    <>
      <a className="skip" href="#pageViewport">Skip to page content</a>
      <div className={"app-frame" + (phone ? " phone" : "")} id="shell" onContextMenu={openContextMenu}>
        {phone && drawer && (
          <button className="phone-scrim" aria-label="Close workspace menu" onClick={() => setDrawer(false)} />
        )}
        {!phone && <div className="win-edges" aria-hidden="true">
          <div className="win-edge win-edge-top" onMouseDown={(e) => windowEdgeMouseDown(e, "North")} />
          <div className="win-edge win-edge-left" onMouseDown={(e) => windowEdgeMouseDown(e, "West")} />
          <div className="win-edge win-edge-right" onMouseDown={(e) => windowEdgeMouseDown(e, "East")} />
          <div className="win-edge win-edge-bottom" onMouseDown={(e) => windowEdgeMouseDown(e, "South")} />
          <div className="win-edge win-edge-nw" onMouseDown={(e) => windowEdgeMouseDown(e, "NorthWest")} />
          <div className="win-edge win-edge-ne" onMouseDown={(e) => windowEdgeMouseDown(e, "NorthEast")} />
          <div className="win-edge win-edge-sw" onMouseDown={(e) => windowEdgeMouseDown(e, "SouthWest")} />
          <div className="win-edge win-edge-se" onMouseDown={(e) => windowEdgeMouseDown(e, "SouthEast")} />
        </div>}
        <header className="titlebar" onMouseDown={titlebarMouseDown} onDoubleClick={titlebarDoubleClick}>
          <div className="titlebar-left-actions">
            <button className="title-brand" onClick={goHome} title="Topos home">topos</button>
            <button className="icon-btn" data-phone-menu onClick={toggleSidebar} aria-label="Toggle sidebar card" aria-expanded={phone ? drawer : sidebarOpen} aria-controls="workspaceMenu" title={phone ? "Workspace menu" : "Toggle sidebar card (Ctrl+Shift+B)"}><Icon name="sidebar" /></button>
            <button className="icon-btn" onClick={togglePalette} aria-label="Open command palette" title="Command palette (Ctrl+K)"><Icon name="command" /></button>
          </div>
          <div className="workspace-tabstrip">
            <nav className="workspace-tabs" role="tablist" aria-label="Browser tabs" aria-multiselectable="true" ref={tabStripRef}>
              {tabs.map((tab, index) => {
                const group = tabGroupFor(tab);
                const label = wsTabLabel(tab);
                const isActive = tab.id === activeTabId;
                const isSelected = selectedTabs.includes(tab.id);
                const groupStart = !!group && (index === 0 || tabs[index - 1]?.groupId !== tab.groupId);
                const groupCount = group ? tabs.filter((item) => item.groupId === group.id).length : 0;
                const groupColor = group ? (GROUP_COLOR_VALUES[group.color as keyof typeof GROUP_COLOR_VALUES] || GROUP_COLOR_VALUES.function) : undefined;
                const hidden = !!group?.collapsed && !isActive && !isSelected;
                return (
                  <Fragment key={tab.id}>
                    {groupStart && group && (
                      <span className={"ws-group" + (group.collapsed ? " collapsed" : "")} role="button" tabIndex={0}
                        data-group={group.id} title={group.name + " · " + groupCount + " tabs · double-click to collapse"}
                        style={{ "--group-color": groupColor } as CSSProperties}
                        onClick={() => {
                          const first = tabs.find((item) => item.groupId === group.id);
                          if (first) activateTabId(first.id);
                        }}
                        onDoubleClick={(e) => { e.preventDefault(); setWorkspace((current) => toggleGroupCollapsed(current, group.id)); }}
                        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); openMenuAt(e.clientX, e.clientY, e.target as HTMLElement); }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setWorkspace((current) => toggleGroupCollapsed(current, group.id));
                          }
                        }}>
                        <span className="ws-group-name">{group.name}</span>
                        <span className="ws-group-count">{groupCount}</span>
                      </span>
                    )}
                    {!hidden && (
                      <div className={"ws-tab" + (isActive ? " active" : "") + (isSelected ? " selected" : "") + (group ? " grouped" : "")}
                        role="tab" tabIndex={0} data-no-drag data-tab={locationKey(tab.location)} data-tab-id={tab.id}
                        data-group={group?.id}
                        style={group ? { "--group-color": groupColor } as CSSProperties : undefined}
                        aria-selected={isActive || isSelected}
                        onClick={(e) => onTabClick(e, tab, index)}
                        onContextMenu={(e) => onTabContextMenu(e, tab)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTab(tab.id); }
                        }}>
                        <Icon name={wsTabIcon(tab)} />
                        <span className="tab-label">{label}</span>
                        {group && <span className="tab-group-dot" aria-hidden="true" />}
                        <button className="tab-close" aria-label={"Close " + label}
                          onClick={(e) => { e.stopPropagation(); closeTab(tab.id); }}><Icon name="close" /></button>
                      </div>
                    )}
                  </Fragment>
                );
              })}
              {selectedTabs.length > 0 && (
                <button className="tab-group-add" aria-label="Group selected tabs"
                  title="Group the selected tabs"
                  onClick={() => setGroupDialog({ mode: "create", tabIds: selectedTabs, name: "" })}>
                  <Icon name="grid" /><span>Group {selectedTabs.length}</span>
                </button>
              )}
            </nav>
            <button className="tab-add" aria-label="New tab" title="New tab (Ctrl+T)" onClick={newTab} data-no-drag><Icon name="plus" /></button>
          </div>
          <div className="titlebar-window-controls" data-no-drag>
            <button className="icon-btn" onClick={() => openSurface("service.design")} aria-label="Open design settings" title="Design (Ctrl+Shift+D)"><Icon name="palette" /></button>
            <button className="icon-btn profile-btn" onClick={() => setProfileOpen((o) => !o)} aria-label="Profile and appearance"
              aria-expanded={profileOpen} aria-haspopup="dialog" title="Profile and appearance"><Icon name="user" /></button>
          </div>
          {!phone && <div className="win-controls" data-no-drag role="group" aria-label="Window controls">
            <button className="win-btn" onClick={() => winAction("minimize")} aria-label="Minimize window" title="Minimize"><Icon name="windowMin" /></button>
            <button className="win-btn" onClick={() => winAction("maximize")} aria-label={maximized ? "Restore window" : "Maximize window"} title={maximized ? "Restore" : "Maximize"}><Icon name={maximized ? "windowRestore" : "windowMax"} /></button>
            <button className="win-btn close" onClick={() => winAction("close")} aria-label="Close window" title="Close"><Icon name="close" /></button>
          </div>}
        </header>

        <div className="workspace-body">
          <div className={"nav-drawer" + (phone && drawer ? " open" : "")} id="workspaceMenu">
          <aside className="workspace-ribbon" aria-label="Workspace ribbon">
            {Object.entries(REG.surfaces)
              .filter(([id]) => !["browser.viewport", "browser.search", "browser.history", "browser.bookmarks"].includes(id))
              .map(([id, s]) => (
                <button key={id} className={"icon-btn" + (id === activeTab ? " active" : "")}
                  data-ribbon={id} title={s.label} aria-label={s.label} onClick={() => openSurface(id)}><Icon name={s.icon} /><span className="ribbon-label">{s.label}</span></button>
              ))}
            <button className="icon-btn ribbon-bottom" aria-label="Toggle bottom toolbar"
              aria-pressed={!bottombarCollapsed} title="Show or hide the bottom toolbar"
              onClick={() => collapseBottombar(!bottombarCollapsed)}><Icon name="panel-bottom" /><span className="ribbon-label">Toolbar</span></button>
          </aside>

          <aside className={"sidebar-card" + (sidebarOpen ? "" : " collapsed")} aria-label="Workspace index"
            style={sidebarOpen ? { width: panelWidths.left } : undefined}>
            <div className="sidebar-toolbar">
              <span className="cap">Workspace</span>
              <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={toggleSidebar} aria-label="Close sidebar card" title="Close sidebar"><Icon name="close" /></button>
            </div>
            <div className="sidebar-tree">
              <div className="tree-section-label">Tabs</div>
              {tabs.map((tab) => {
                const label = wsTabLabel(tab);
                const group = tabGroupFor(tab);
                return (
                  <div key={tab.id} className={"tree-item" + (tab.id === activeTabId ? " active" : "")} data-tree={locationKey(tab.location)} role="button" tabIndex={0}
                    onClick={() => openTab(tab.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTab(tab.id); } }}>
                    <div className="tree-item-left"><Icon name={wsTabIcon(tab)} /><span className="tree-item-name">{label}</span></div>
                    <span className="tree-item-badge">{group ? group.name : (tab.id === activeTabId ? "active" : "")}</span>
                  </div>
                );
              })}

              <div className="tree-section-label">Files</div>
              {sidebarNotes.length ? sidebarNotes.map((n) => (
                <div key={n.id} className="tree-item" role="button" tabIndex={0}
                  onClick={() => {
                    openSurface("workspace.notes");
                    requestAnimationFrame(() => window.dispatchEvent(new CustomEvent("topos:notes-open", { detail: n.id })));
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSurface("workspace.notes"); requestAnimationFrame(() => window.dispatchEvent(new CustomEvent("topos:notes-open", { detail: n.id }))); } }}>
                  <div className="tree-item-left"><Icon name="filetext" /><span className="tree-item-name">{n.title}</span></div>
                  <span className="tree-item-badge">note</span>
                </div>
              )) : <div className="tree-empty">No notes yet — save a selection to start.</div>}

              <div className="tree-section-label">Threads</div>
              <div className="tree-item" role="button" tabIndex={0} onClick={() => openSurface("service.agent_host")}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSurface("service.agent_host"); } }}>
                <div className="tree-item-left"><Icon name="bot" /><span className="tree-item-name">Agent thread</span></div>
                <span className="tree-item-badge">new</span>
              </div>
              {recentSearches.length ? recentSearches.map((q) => (
                <div key={q} className="tree-item" role="button" tabIndex={0} onClick={() => runSearch(q)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); runSearch(q); } }}>
                  <div className="tree-item-left"><Icon name="search" /><span className="tree-item-name">{q}</span></div>
                  <span className="tree-item-badge">↗</span>
                </div>
              )) : <div className="tree-empty">No recent searches.</div>}
            </div>
            <div className="sidebar-footer"><span className="vault-name"><i></i> Topos / workspace</span><span className="cap">v5</span></div>
          </aside>
          {sidebarOpen && panelResizer("left", "Resize workspace sidebar")}
          </div>

          <main className="browser-card" aria-label="Browser">
            <div className="nav-bar" role="toolbar" aria-label="Navigation">
              <button className="nav-btn" id="navBack" aria-label="Back" title="Back (Alt+Left)" disabled={!canGoBack(workspace, activeTabId)} onClick={goBack}><Icon name="back" /></button>
              <button className="nav-btn" id="navFwd" aria-label="Forward" title="Forward (Alt+Right)" disabled={!canGoForward(workspace, activeTabId)} onClick={goForward}><Icon name="forward" /></button>
              <button className={"nav-btn" + (reloading ? " spin" : "")} id="navReload" aria-label="Reload" title="Reload (Ctrl+R)" onClick={reload}><Icon name="reload" /></button>
              <button className="nav-btn" id="navHome" aria-label="Home" title="Home (Alt+Home)" onClick={goHome}><Icon name="home" /></button>
              <div className="omni-wrap">
                <form className="omnibox" onSubmit={(e) => { e.preventDefault(); submitOmni(); }} role="search" aria-label="Address bar and search">
                  <span className="lead" aria-hidden="true"><Icon name={externalUrl ? "globe" : "search"} /></span>
                  <span className="sep" aria-hidden="true"></span>
                  <input ref={omniboxRef} id="omnibox" type="text" spellCheck={false} autoComplete="off"
                    aria-label="Search or enter address" placeholder={REG.chrome.omniboxPlaceholder}
                    value={omnibox}
                    onChange={(e) => {
                      let next = e.target.value;
                      // On a fresh new-tab the address bar shows topos://newtab; the
                      // first keystroke clears that URL so typing lands in an empty box.
                      const freshUrl = appUrlFor("browser.viewport");
                      if (activeSurface === "browser.viewport" && omnibox === freshUrl && next.startsWith(freshUrl)) {
                        next = next.slice(freshUrl.length);
                      }
                      setOmnibox(next); setOmniPick(-1); setOmniFocus(true);
                    }}
                    onFocus={(e) => { e.currentTarget.select(); setOmniFocus(true); setOmniPick(-1); }}
                    onBlur={() => { setOmniFocus(false); setOmniPick(-1); setOmnibox(omniForTab(activeTabRecord)); }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown" && omniSuggestions.length) {
                        e.preventDefault();
                        setOmniPick((i) => Math.min(i + 1, omniSuggestions.length - 1));
                      } else if (e.key === "ArrowUp" && omniSuggestions.length) {
                        e.preventDefault();
                        setOmniPick((i) => Math.max(i - 1, 0));
                      } else if (e.key === "Enter" && omniPick >= 0 && omniSuggestions[omniPick]) {
                        e.preventDefault();
                        applyOmniSuggestion(omniSuggestions[omniPick]);
                      } else if (e.key === "Escape") {
                        setOmniFocus(false);
                        setOmniPick(-1);
                        e.currentTarget.blur();
                      }
                    }} />
                  <button type="button" className="mini" aria-label="Clear address bar" title="Clear" onClick={() => { setOmnibox(""); focusOmni(); }}><Icon name="close" /></button>
                  {summary && (
                    <button type="button" className={"mini" + (summaryOpen ? " on" : "")} aria-label="AI summary"
                      aria-pressed={summaryOpen} title="AI summary of the current search"
                      onClick={() => setSummaryOpen((open) => !open)}><Icon name="sparkles" /></button>
                  )}
                  <span className="sep" aria-hidden="true"></span>
                  <button type="button" className={"mini" + (starOn ? " on" : "")} aria-label="Bookmark this page" aria-pressed={starOn} title="Bookmark (Ctrl+D)" onClick={toggleStar}><Icon name="star" /></button>
                  <button type="submit" className="mini" aria-label="Go" title="Go"><Icon name="forward" /></button>
                </form>
                {omniFocus && omniSuggestions.length > 0 && (
                  <div className="omni-suggest" role="listbox" aria-label="Address suggestions">
                    {omniSuggestions.map((s, i) => (
                      <button key={s.kind + ":" + s.value} role="option" aria-selected={i === omniPick}
                        className={"omni-suggestion" + (i === omniPick ? " on" : "")}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyOmniSuggestion(s)}>
                        <Icon name={s.kind === "query" ? "search" : "globe"} />
                        <span>{s.label}</span>
                        <span className="omni-kind">{s.kind === "query" ? "query" : "host"}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="page-tools" id="pageToolsHost" role="toolbar" aria-label="Page tools" />

            {findOpen && (
              <div className="findbar" id="findbar">
                <span className="cap">Find</span>
                <input ref={findInputRef} aria-label="Find in page" placeholder="Find in this page"
                  value={findQuery} onChange={(e) => setFindQuery(e.target.value)} />
                <span className="cap">{findCount} match{findCount === 1 ? "" : "es"}</span>
                <button className="btn" onClick={() => setFindOpen(false)}>Close</button>
              </div>
            )}

            {bookmarksVisible && !isWorkSurface(activeSurface) && (
              <div className="bookmarks-bar" role="toolbar" aria-label="Bookmarks">
                {bookmarks.map((b) => (
                  <button key={b.id} className="bm-chip" title={b.url} onClick={() => openBookmark(b)}>
                    <Icon name={b.icon} />{b.label}
                  </button>
                ))}
                <button className="bm-chip bm-add" aria-label="Bookmark current page" title="Bookmark current page" onClick={toggleStar}><Icon name="plus" /></button>
              </div>
            )}

            <div className={"page-viewport" + (summaryOpen ? " with-summary" : "")} id="pageViewport" ref={pageViewportRef} tabIndex={-1} onScroll={handlePageScroll}>
              <div ref={pageContentRef}>{renderPage()}</div>
              {widgetIdFromTab(activeTabId) && (
                <WidgetBoard
                  widgets={widgets.filter((w) => tabIdFor(w) === activeTabId)}
                  activeId={focusWidget}
                  onMove={moveWidget}
                  onResize={resizeWidget}
                  onClose={closeWidget}
                  onFocus={setFocusWidget}
                />
              )}
            </div>
          </main>

          {sidePanel && panelResizer("right", "Resize side panel")}
          {sidePanel && (
            <aside className="sidepanel" aria-label="Side panel"
              style={{ width: panelWidths.right, flexBasis: panelWidths.right }}>
              <div className="sp-head">
                <span>{labelFor(sidePanel)}</span>
                <button aria-label="Close side panel" onClick={() => setSidePanel(null)}><Icon name="close" /></button>
              </div>
              <div className="sp-body">
                {sidePanel === "browser.bookmarks"
                  ? <SideBookmarksView bookmarks={bookmarks} onOpen={openBookmark} onRemove={removeSavedBookmark} />
                  : <SideDownloadsView onOpen={(path, url) => {
                    if (url && /^https?:/i.test(path)) { openExternal(url); return; }
                    kvSet("ide.pending", path);
                    openSurface("workspace.code");
                    window.setTimeout(() => window.dispatchEvent(new CustomEvent("topos:open-file", { detail: { path } })), 0);
                  }} />}
              </div>
            </aside>
          )}

          </div>

          {summary && !externalUrl && (
            <button className={"summary-handle" + (summaryOpen ? " open" : "")} aria-label="AI summary"
              aria-expanded={summaryOpen} title="AI summary of the current search"
              onClick={() => setSummaryOpen((open) => !open)}>
              <Icon name="sparkles" /><span>AI</span>
            </button>
          )}
          {summary && (
            <>
              <aside className={"summary-pane" + (summaryOpen ? " open" : "")} aria-label="AI summary pane" aria-hidden={!summaryOpen}>
                <div className="summary-head">
                  <span className="cap">AI summary</span>
                  <button aria-label="Collapse AI summary" onClick={() => setSummaryOpen(false)}><Icon name="chevronRight" /></button>
                </div>
                <h3>{summary.query}</h3>
                <p className="summary-text">{summary.text}</p>
                {summary.bullets.length > 0 && (
                  <div className="summary-points">
                    <span className="cap">Key results</span>
                    {summary.bullets.map((bullet, index) => <span key={index}>{bullet}</span>)}
                  </div>
                )}
                <div className="summary-sources">
                  <span className="cap">Sources</span>
                  {summary.sources.map((source) => (
                    <button key={source.url} onClick={() => openExternal(source.url, { query: summary.query, title: source.title, newTab: true })}>
                      <b>{source.title}</b><span>{source.engine}</span>
                    </button>
                  ))}
                </div>
                <p className="summary-note">Extractive summary of the results. Check the sources before relying on it.</p>
              </aside>
            </>
          )}

          <div className={"bottombar" + (bottombarPinned ? " pinned" : "") + (bottombarCollapsed ? " collapsed" : "")} aria-label="Bottom tool and status bar" aria-hidden={bottombarCollapsed}>
            <div className="bb-peek">
              <button className="icon-btn" aria-label="Focus address bar" title="Search (Ctrl+/)" onClick={focusOmni}><Icon name="search" /></button>
              <button className="icon-btn" aria-label="History" title="History" onClick={() => openSurface("browser.history")}><Icon name="clock" /></button>
              <button className="icon-btn" aria-label="Bookmarks" title="Bookmarks" onClick={() => openSurface("browser.bookmarks")}><Icon name="bookmark" /></button>
              <div className="bb-layouts" role="group" aria-label="Search layout">
                {SEARCH_LAYOUTS.map((option) => (
                  <button key={option.id} className="bb-layout" aria-pressed={layout === option.id}
                    title={option.hint} onClick={() => changeLayout(option.id)}>
                    {option.label.replace(" (backup)", "")}
                  </button>
                ))}
              </div>
              <div className="bb-status">
                <span id="runStatus">{recording ? "REC " + recording.length : "Ready"}</span>
                <span>NODES <b>{graph.nodes.length}</b></span>
                <span>HISTORY <b>{historyEntries.length}</b></span>
                <span>NOTES <b>{allNotes.length}</b></span>
              </div>
              <button className="icon-btn" aria-label={bottombarPinned ? "Collapse bottom bar" : "Expand bottom bar"} title={bottombarPinned ? "Collapse bottom bar" : "Expand bottom bar"} aria-pressed={bottombarPinned} onClick={() => pinBottombar()}><Icon name={bottombarPinned ? "chevronDown" : "chevronUp"} /></button>
              <button className="icon-btn" aria-label="Hide bottom bar" title="Hide bottom bar" onClick={() => collapseBottombar(true)}><Icon name="close" /></button>
            </div>
            <div className="bb-expand">
              <div className="bb-head">
                <span className="bb-title"><Icon name="wrench" /> Tools &amp; surfaces <span className="bb-count">{bbCount}</span></span>
                <div className="bb-head-actions">
                  <label className="bb-filter"><Icon name="search" /><input aria-label="Filter tools" placeholder="Filter tools" value={bbFilter} onChange={(e) => setBbFilter(e.target.value)} /></label>
                  <button className="bb-pin" aria-pressed={bottombarPinned} onClick={() => pinBottombar()}>{bottombarPinned ? "Unpin" : "Pin"}</button>
                  <button className="icon-btn" aria-label="Hide bottom bar" title="Hide bottom bar" onClick={() => collapseBottombar(true)}><Icon name="close" /></button>
                </div>
              </div>
              <div className="bb-tools">
                {Object.entries(bbGroups).map(([group, items]) => (
                  <div className="bb-group" key={group}>
                    <span className="cap" data-count={items.length}>{group}</span>
                    {items.map(([id, s]) => (
                      <button key={id} className={"bb-item" + (id === activeTab || id === sidePanel ? " active" : "")} onClick={() => openSurface(id)}>
                        <span className="glyph"><Icon name={s.icon} /></span><span className="bb-label">{s.label}</span>
                        {s.key && <span className="key">{s.key.replace("Ctrl+", "^")}</span>}
                      </button>
                    ))}
                  </div>
                ))}
                {bbTools.length > 0 && (
                  <div className="bb-group">
                    <span className="cap" data-count={bbTools.length}>Tools</span>
                    {bbTools.map(([id, t]) => (
                      <button key={id} className="bb-item" data-tool={id} onClick={() => { navigate("service.agent_host"); announce("Tool ready: " + t.label); }}>
                        <span className="glyph"><Icon name="wrench" /></span><span className="bb-label">{t.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          {bottombarCollapsed && (
            <button className="bb-restore" aria-label="Show bottom bar" title="Show bottom bar" onClick={() => collapseBottombar(false)}>
              <Icon name="chevronUp" /><span>Tools</span>
            </button>
          )}
      </div>

      {paletteOpen && (
        <div className="overlay on" onClick={(e) => { if (e.target === e.currentTarget) setPaletteOpen(false); }}>
          <div className="pal" role="dialog" aria-modal="true" aria-label="Command palette">
            <input ref={paletteInputRef} value={palQuery} onChange={(e) => { setPalQuery(e.target.value); setPalSel(0); }}
              placeholder="Search commands, pages, notes, nodes, tools, bookmarks" aria-label="Search commands" />
            <div className="pgroups">
              {Object.entries(palGroups).map(([group, items]) => (
                <div className="pgroup" key={group}>
                  <div className="cap">{group}</div>
                  {items.map(({ item, index }) => (
                    <button key={index} className={"pitem" + (index === safePalSel ? " sel" : "")} onClick={() => execPal(index)}>
                      <span>{item.label}</span><span className="src">{item.key || ""}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
            {!phone && <div className="pfoot">Up and Down move / Enter execute / Esc close</div>}
          </div>
        </div>
      )}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems}
          title={"Context · " + (externalUrl ? hostOf(externalUrl) : labelFor(menu.ctx.surface))}
          onSelect={dispatch} onClose={() => setMenu(null)} />
      )}

      {pickerOpen && (
        <ElementPicker tokens={pickerTokens} onPick={handlePick} onCancel={() => setPickerOpen(false)} />
      )}

      {groupDialog && (
        <div className="approve-scrim" onClick={(e) => { if (e.target === e.currentTarget) setGroupDialog(null); }}>
          <form className="approve-card group-dialog" role="dialog" aria-modal="true" aria-label="Tab group name"
            onSubmit={(e) => { e.preventDefault(); submitGroupDialog(groupDialog.name); }}>
            <h3>{groupDialog.mode === "create" ? "New tab group" : "Rename tab group"}</h3>
            <p>{groupDialog.mode === "create"
              ? `Group ${groupDialog.tabIds.length} selected tab${groupDialog.tabIds.length === 1 ? "" : "s"}.`
              : "The group keeps its tabs and color."}</p>
            <input autoFocus aria-label="Group name" placeholder="Research"
              value={groupDialog.name}
              onChange={(e) => setGroupDialog({ ...groupDialog, name: e.target.value })} />
            <div className="approve-actions">
              <button type="button" onClick={() => setGroupDialog(null)}>Cancel</button>
              <button type="submit" className="primary" disabled={!groupDialog.name.trim()}>
                {groupDialog.mode === "create" ? "Create group" : "Rename"}
              </button>
            </div>
          </form>
        </div>
      )}

      {approval && (
        <div className="approve-scrim" onClick={(e) => { if (e.target === e.currentTarget) setApproval(null); }}>
          <div className="approve-card" role="dialog" aria-modal="true" aria-label={approval.title}>
            <h3>{approval.title}</h3>
            <p>Ethos requires approval before a self-edit changes the design registry. The previous state is kept for one-step revert.</p>
            <div className="approve-diff">
              <span className="before">before: {approval.before}</span>{"\n"}
              {approval.scriptSource !== undefined ? (
                <pre className="after" style={{ maxHeight: "40vh", overflow: "auto", whiteSpace: "pre-wrap" }}>after:  {approval.scriptSource}</pre>
              ) : (
                <span className="after">after:  {approval.after}</span>
              )}
            </div>
            <div className="approve-actions">
              <button onClick={() => setApproval(null)}>Cancel</button>
              <button onClick={() => { revertDesign(); setApproval(null); }}>Revert last edit</button>
              <button className="primary" onClick={() => { approval.apply(); setApproval(null); }}>Approve &amp; apply</button>
            </div>
          </div>
        </div>
      )}

      <ProfileMenu open={profileOpen} onClose={() => setProfileOpen(false)}
        theme={design.theme} onTheme={changeTheme}
        opacity={design.opacity} onOpacity={changeOpacity}
        provider={provider} onProvider={changeProvider}
        layout={layout} onLayout={changeLayout}
        onOpenDesign={() => openSurface("service.design")} />

      <div className="sr-only" aria-live="polite">{live}</div>
    </>
  );
}
