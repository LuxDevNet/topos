import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import Icon from "./Icon";
import { REG, THEME_ORDER, surfaceOverride, urlFor, labelFor } from "./lib/design";
import { loadDesign, saveDesign, applyDesign, DEFAULT_DESIGN, type DesignSettings } from "./lib/designCustom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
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
import { PANEL_LIMITS, dragPanelWidth, loadPanelWidth, savePanelWidth, stepPanelWidth, type PanelSide } from "./lib/panels";
import { themeTokens } from "./lib/designCustom";
import { searchProvider, setSearchProvider, type SearchProvider } from "./lib/tools";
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
import {
  externalTabId, externalUrlFor, isExternalTab, surfaceIdForUrl, tabIcon, tabLabel, tabUrl,
} from "./lib/tabs";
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

export default function App() {
  const [design, setDesign] = useState<DesignSettings>(() => loadDesign());
  const [tabs, setTabs] = useState<string[]>(["browser.viewport", "workspace.notes", "workspace.canvas", "service.agent_host"]);
  const [activeTab, setActiveTab] = useState("browser.viewport");
  const [sidePanel, setSidePanel] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [panelWidths, setPanelWidths] = useState(() => ({ left: loadPanelWidth("left"), right: loadPanelWidth("right") }));
  const [history, setHistory] = useState<string[]>(["browser.viewport"]);
  const [histIdx, setHistIdx] = useState(0);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => loadBookmarks());
  const [bookmarksVisible, setBookmarksVisible] = useState<boolean>(() => kvGet("bookmarks.visible", false));
  const [a11y, setA11y] = useState({ hc: false, motion: false });
  const [bottombarPinned, setBottombarPinned] = useState(false);
  const [bottombarCollapsed, setBottombarCollapsed] = useState(false);
  const [omnibox, setOmnibox] = useState("");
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
  const [searchQuery, setSearchQuery] = useState("");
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

  // Tier-3 context menu, element picker, Ethos grants and macros.
  const [menu, setMenu] = useState<{ x: number; y: number; ctx: MenuContext } | null>(null);
  const [picked, setPicked] = useState<PickedElement | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focusToken, setFocusToken] = useState<string | undefined>(undefined);
  const [grants, setGrants] = useState<Grant[]>(() => loadGrants());
  const [manifests, setManifests] = useState<PluginManifest[]>(() => loadManifests());
  const [macros, setMacros] = useState<Macro[]>(() => loadMacros());
  const [counts, setCounts] = useState<Record<string, number>>(() => kvGet("menu.counts", {}));
  const [recording, setRecording] = useState<string[] | null>(null);
  const [approval, setApproval] = useState<{ title: string; before: string; after: string; apply: () => void } | null>(null);

  const pageViewportRef = useRef<HTMLDivElement>(null);
  const pageContentRef = useRef<HTMLDivElement>(null);
  const omniboxRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const paletteInputRef = useRef<HTMLInputElement>(null);
  const tabStripRef = useRef<HTMLElement>(null);
  const lastContextRef = useRef<MenuContext | null>(null);

  function announce(msg: string) { setLive(msg); }

  const externalUrl = externalUrlFor(activeTab);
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
  }, [design, activeTab]);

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

  // Find-in-page live match count.
  useEffect(() => {
    if (!findOpen) { setFindCount(0); return; }
    const text = pageContentRef.current?.innerText || "";
    const q = findQuery.trim().toLowerCase();
    const lower = text.toLowerCase();
    let count = 0, idx = 0;
    if (q) { while ((idx = lower.indexOf(q, idx)) >= 0) { count++; idx += q.length; } }
    setFindCount(count);
  }, [findOpen, findQuery, activeTab, reloadKey, externalUrl, searchQuery]);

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

  function focusPage() {
    requestAnimationFrame(() => {
      const viewport = pageViewportRef.current;
      if (viewport) { viewport.scrollTop = 0; viewport.focus(); }
    });
  }

  function omniForTab(id: string): string {
    if (id === "browser.viewport") return "";
    if (id === "browser.search") return searchQuery;
    return tabUrl(id);
  }

  function activate(id: string) {
    if (isExternalTab(id)) {
      setActiveTab(id);
      setSidePanel(null);
      setOmnibox(externalUrlFor(id) || "");
      focusPage();
      return;
    }
    const s = REG.surfaces[id];
    if (!s) return;
    setActiveTab(id);
    setSidePanel(null);
    setTabs((t) => (t.includes(id) ? t : [...t, id]));
    setOmnibox(omniForTab(id));
    focusPage();
  }

  function pushNav(id: string) {
    const next = history.slice(0, histIdx + 1);
    next.push(id);
    setHistory(next);
    setHistIdx(next.length - 1);
  }

  function navigate(id: string, push = true) {
    const s = REG.surfaces[id];
    if (!s) return;
    if (push) pushNav(id);
    activate(id);
    announce("Opened " + s.label);
  }

  function openTab(id: string) {
    if (id === activeTab) return;
    pushNav(id);
    activate(id);
    announce("Opened " + tabLabel(id));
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

  function openExternal(url: string, options: { background?: boolean; query?: string; title?: string } = {}) {
    const id = externalTabId(url);
    setTabs((t) => (t.includes(id) ? t : [...t, id]));
    setSidePanel(null);
    if (!options.background) {
      setActiveTab(id);
      setOmnibox(url);
      pushNav(id);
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
    if (histIdx > 0) {
      const idx = histIdx - 1;
      setHistIdx(idx);
      activate(history[idx]);
      announce("Back");
    } else announce("No previous page");
  }

  function goForward() {
    if (histIdx < history.length - 1) {
      const idx = histIdx + 1;
      setHistIdx(idx);
      activate(history[idx]);
      announce("Forward");
    } else announce("No forward page");
  }

  function goHome() { navigate("browser.viewport"); }

  // A new tab is the new-tab surface with an empty address bar and focus in it.
  // Tabs are surfaces, so an existing browser tab is reused instead of cloned.
  function newTab() {
    setSidePanel(null);
    setActiveTab("browser.viewport");
    setTabs((t) => (t.includes("browser.viewport") ? t : ["browser.viewport", ...t]));
    setOmnibox("");
    announce("New tab");
    omniboxRef.current?.focus();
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
    navigate("browser.search");
    setOmnibox(q);
    announce("Searching for " + q);
  }

  function closeTab(id: string) {
    if (tabs.length === 1) return;
    const idx = tabs.indexOf(id);
    const next = tabs.filter((t) => t !== id);
    setTabs(next);
    if (activeTab === id) {
      const a = next[Math.min(Math.max(idx, 0), next.length - 1)];
      setActiveTab(a);
      setOmnibox(omniForTab(a));
    }
    announce("Tab closed");
  }

  function openSurface(id: string) {
    const s = REG.surfaces[id];
    if (!s) return;
    // Search and history are full pages so their real content has room.
    if (id === "browser.search" || id === "browser.history") { navigate(id); return; }
    if (s.placement === "sidepanel") {
      // Only one expanded panel at a time: the left card is a different view,
      // but it should not compete with a right-side detail panel.
      setSidebarOpen(false);
      setSidePanel(id);
      announce(s.label + " panel opened");
      return;
    }
    navigate(id);
  }

  function reload() {
    setReloadKey((k) => k + 1);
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

  function openBookmark(b: Bookmark) {
    if (b.url.startsWith("http")) { openExternal(b.url, { query: "" }); return; }
    const surface = surfaceIdForUrl(b.url);
    if (surface) { navigate(surface); return; }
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
    const norm = q.toLowerCase().replace(/^topos:\/\//, "").replace(/\/$/, "");
    const bySlug = Object.keys(REG.surfaces).find((id) => urlFor(id).slice("topos://".length) === norm);
    const byLabel = Object.keys(REG.surfaces).find((id) => REG.surfaces[id].label.toLowerCase() === q.toLowerCase());
    const hit = bySlug || byLabel;
    if (hit) { navigate(hit); return; }
    if (/^https?:\/\//i.test(q)) { openExternal(q, { query: "" }); return; }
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
  function toggleSidebar() { setSidebarOpen((v) => !v); }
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
    const closest = (attr: string) => (target?.closest(`[data-${attr}]`) as HTMLElement | null)?.dataset[attr];
    return {
      surface: activeTab,
      externalUrl,
      selection: readSelection(typeof window.getSelection === "function" ? window.getSelection() : null, externalUrl || urlFor(activeTab)),
      target: target?.tagName.toLowerCase() || "body",
      targetId: closest("tab") ? "tab:" + closest("tab")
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
      case "browser.link-tab": if (sel.url) openExternal(sel.url); break;
      case "browser.link-popout": if (sel.url) openPopout(sel.url); break;
      case "browser.link-system":
        if (sel.url) void openUrl(sel.url).catch(() => announce("System browser unavailable"));
        break;
      case "topos.note":
        saveNote({ id: "n" + Date.now().toString(36), title: sel.text.slice(0, 48) || "Selection", body: sel.text, tags: ["selection"] });
        openSurface("workspace.notes"); announce("Note saved from selection"); break;
      case "topos.canvas":
        window.dispatchEvent(new CustomEvent("topos:canvas-add", { detail: { text: sel.text } }));
        openSurface("workspace.canvas"); announce("Selection added to canvas"); break;
      case "topos.agent":
        window.dispatchEvent(new CustomEvent("topos:agent-prompt", { detail: { text: sel.text } }));
        openSurface("service.agent_host"); announce("Selection sent to agent"); break;
      case "topos.design": case "topos.theme": case "topos.bottombar": case "topos.sidebar":
        runCommand(item.payload || ""); break;
      case "topos.extensions": setRegTab("menus"); openSurface("registry.tools"); break;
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
        if (keep && tabs.includes(keep)) {
          setTabs([keep]);
          if (activeTab !== keep) { setActiveTab(keep); setOmnibox(omniForTab(keep)); }
        }
        announce("Other tabs closed"); break;
      }
      default:
        if (item.id.startsWith("macro.run.")) {
          const m = macros.find((x) => x.id === item.payload);
          if (m) runMacro(m);
        } else if (item.id.startsWith("open.")) {
          openSurface(item.payload || "");
        } else if (item.id.startsWith("plugin.")) {
          window.dispatchEvent(new CustomEvent("topos:plugin-action", { detail: { id: item.id, payload: item.payload } }));
          announce("Plugin action: " + item.label);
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

  // Programmatic native drag: the titlebar is one drag region; interactive
  // targets (buttons, links, tabs) keep their own behavior. No JS runs while
  // the window moves, so there is nothing to lag or displace.
  function titlebarMouseDown(e: ReactMouseEvent<HTMLElement>) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.("button, input, a, select, textarea, [role='tab']")) return;
    e.preventDefault();
    win.startDragging().catch(() => {});
  }

  function titlebarDoubleClick(e: ReactMouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest?.("button, input, a, select, textarea, [role='tab']")) return;
    win.toggleMaximize().catch(() => {});
  }

  function windowEdgeMouseDown(e: ReactMouseEvent<HTMLElement>, direction: "West" | "East" | "South") {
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

  function runCommand(id: string) {
    switch (id) {
      case "theme.toggle": cycleTheme(); break;
      case "tab.new": newTab(); break;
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
      case "canvas.run": openSurface("workspace.canvas"); break;
      case "palette.open": togglePalette(); break;
      case "overlay.close": setPaletteOpen(false); break;
      case "surface.next": { const i = tabs.indexOf(activeTab); openTab(tabs[(i + 1) % tabs.length]); break; }
      case "surface.previous": { const i = tabs.indexOf(activeTab); openTab(tabs[(i - 1 + tabs.length) % tabs.length]); break; }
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
      ...Object.entries(REG.commands).map(([id, c]) => ({ label: c.label, source: "command", key: c.key, action: () => runCommand(id) })),
      ...Object.entries(REG.surfaces).map(([id, s]) => ({ label: "Open " + s.label, source: "page", key: s.key, action: () => openSurface(id) })),
      ...Object.keys(REG.nodes).map((id) => ({ label: "Add node " + REG.nodes[id].label, source: "node", action: () => navigate("workspace.canvas") })),
      ...REG.chrome.bookmarks.map((b) => ({ label: b.label + " / " + b.url, source: "bookmark", action: () => { if (/^https?:\/\//i.test(b.url)) openExternal(b.url); else navigate("browser.viewport"); } })),
      ...Object.entries(REG.tools).map(([, t]) => ({ label: t.label, source: "tool", action: () => navigate("service.agent_host") })),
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
      if (menu) setMenu(null);
      if (findOpen) setFindOpen(false);
      if (sidePanel) setSidePanel(null);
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
      const i = tabs.indexOf(activeTab);
      openTab(tabs[e.shiftKey ? (i - 1 + tabs.length) % tabs.length : (i + 1) % tabs.length]);
      return;
    }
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
    if (c && k === "n") { e.preventDefault(); openSurface("workspace.notes"); return; }
    if (c && k === "t") { e.preventDefault(); newTab(); return; }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // Native Tauri app/tray menu items forward their ids into the same command
  // runner the palette and context menu use.
  useEffect(() => {
    function onNative(e: Event) {
      const id = String((e as CustomEvent<{ id?: string }>).detail?.id || "");
      if (id) runCommand(id);
    }
    window.addEventListener("topos:native-menu", onNative);
    return () => window.removeEventListener("topos:native-menu", onNative);
  }, []);

  function renderPage() {
    if (externalUrl) {
      return (
        <div className="page page-web">
          <Browser key={externalUrl} initialUrl={externalUrl} />
        </div>
      );
    }
    switch (activeTab) {
      case "browser.viewport":
        return (
          <div className="page page-home">
            <NewTabView
              recentSearches={recentSearches}
              onRunSearch={runSearch}
              onOpenPalette={togglePalette}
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
              onOpenResult={(result) => openExternal(result.url, { background: true, query: searchQuery, title: result.title })}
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
            macros={macros} onRemoveMacro={removeMacro} /></div>;
      default:
        return (
          <div className="page page-home">
            <NewTabView recentSearches={recentSearches} onRunSearch={runSearch} onOpenPalette={togglePalette} />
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
      <div className="app-frame" id="shell" onContextMenu={openContextMenu}>
        <div className="win-edges" aria-hidden="true">
          <div className="win-edge win-edge-left" onMouseDown={(e) => windowEdgeMouseDown(e, "West")} />
          <div className="win-edge win-edge-right" onMouseDown={(e) => windowEdgeMouseDown(e, "East")} />
          <div className="win-edge win-edge-bottom" onMouseDown={(e) => windowEdgeMouseDown(e, "South")} />
        </div>
        <header className="titlebar" onMouseDown={titlebarMouseDown} onDoubleClick={titlebarDoubleClick}>
          <div className="titlebar-left-actions">
            <button className="title-brand" onClick={() => navigate("browser.viewport")} title="Topos home">topos</button>
            <button className="icon-btn" onClick={toggleSidebar} aria-label="Toggle sidebar card" aria-expanded={sidebarOpen} title="Toggle sidebar card (Ctrl+Shift+B)"><Icon name="sidebar" /></button>
            <button className="icon-btn" onClick={togglePalette} aria-label="Open command palette" title="Command palette (Ctrl+K)"><Icon name="command" /></button>
          </div>
          <div className="workspace-tabstrip">
            <nav className="workspace-tabs" role="tablist" aria-label="Browser tabs" ref={tabStripRef}>
              {tabs.map((id) => {
                const label = tabLabel(id);
                return (
                  <div key={id} className={"ws-tab" + (id === activeTab ? " active" : "")} role="tab" tabIndex={0} data-no-drag data-tab={id}
                    aria-selected={id === activeTab} onClick={() => openTab(id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTab(id); } }}>
                    <Icon name={tabIcon(id)} />
                    <span className="tab-label">{label}</span>
                    <button className="tab-close" aria-label={"Close " + label}
                      onClick={(e) => { e.stopPropagation(); closeTab(id); }}><Icon name="close" /></button>
                  </div>
                );
              })}
            </nav>
            <button className="tab-add" aria-label="New tab" title="New tab (Ctrl+T)" onClick={newTab} data-no-drag><Icon name="plus" /></button>
          </div>
          <div className="titlebar-window-controls" data-no-drag>
            <button className="icon-btn" onClick={() => openSurface("service.design")} aria-label="Open design settings" title="Design (Ctrl+Shift+D)"><Icon name="palette" /></button>
            <button className="icon-btn profile-btn" onClick={() => setProfileOpen((o) => !o)} aria-label="Profile and appearance"
              aria-expanded={profileOpen} aria-haspopup="dialog" title="Profile and appearance"><Icon name="user" /></button>
          </div>
          <div className="win-controls" data-no-drag role="group" aria-label="Window controls">
            <button className="win-btn" onClick={() => winAction("minimize")} aria-label="Minimize window" title="Minimize"><Icon name="windowMin" /></button>
            <button className="win-btn" onClick={() => winAction("maximize")} aria-label={maximized ? "Restore window" : "Maximize window"} title={maximized ? "Restore" : "Maximize"}><Icon name={maximized ? "windowRestore" : "windowMax"} /></button>
            <button className="win-btn close" onClick={() => winAction("close")} aria-label="Close window" title="Close"><Icon name="close" /></button>
          </div>
        </header>

        <div className="workspace-body">
          <aside className="workspace-ribbon" aria-label="Workspace ribbon">
            {Object.entries(REG.surfaces)
              .filter(([id]) => !["browser.viewport", "browser.search", "browser.history", "browser.bookmarks"].includes(id))
              .map(([id, s]) => (
                <button key={id} className={"icon-btn" + (id === activeTab ? " active" : "")}
                  data-ribbon={id} title={s.label} aria-label={s.label} onClick={() => openSurface(id)}><Icon name={s.icon} /></button>
              ))}
            <button className="icon-btn ribbon-bottom" aria-label="Toggle bottom toolbar"
              aria-pressed={!bottombarCollapsed} title="Show or hide the bottom toolbar"
              onClick={() => collapseBottombar(!bottombarCollapsed)}><Icon name="panel-bottom" /></button>
          </aside>

          <aside className={"sidebar-card" + (sidebarOpen ? "" : " collapsed")} aria-label="Workspace index"
            style={sidebarOpen ? { width: panelWidths.left } : undefined}>
            <div className="sidebar-toolbar">
              <span className="cap">Workspace</span>
              <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={toggleSidebar} aria-label="Close sidebar card" title="Close sidebar"><Icon name="close" /></button>
            </div>
            <div className="sidebar-tree">
              <div className="tree-section-label">Tabs</div>
              {tabs.map((id) => {
                const label = tabLabel(id);
                return (
                  <div key={id} className={"tree-item" + (id === activeTab ? " active" : "")} data-tree={id} role="button" tabIndex={0}
                    onClick={() => openTab(id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTab(id); } }}>
                    <div className="tree-item-left"><Icon name={tabIcon(id)} /><span className="tree-item-name">{label}</span></div>
                    <span className="tree-item-badge">{id === activeTab ? "active" : ""}</span>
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

          <main className="browser-card" aria-label="Browser">
            <div className="nav-bar" role="toolbar" aria-label="Navigation">
              <button className="nav-btn" id="navBack" aria-label="Back" title="Back (Alt+Left)" disabled={histIdx === 0} onClick={goBack}><Icon name="back" /></button>
              <button className="nav-btn" id="navFwd" aria-label="Forward" title="Forward (Alt+Right)" disabled={histIdx >= history.length - 1} onClick={goForward}><Icon name="forward" /></button>
              <button className={"nav-btn" + (reloading ? " spin" : "")} id="navReload" aria-label="Reload" title="Reload (Ctrl+R)" onClick={reload}><Icon name="reload" /></button>
              <button className="nav-btn" id="navHome" aria-label="Home" title="Home (Alt+Home)" onClick={goHome}><Icon name="home" /></button>
              <div className="omni-wrap">
                <form className="omnibox" onSubmit={(e) => { e.preventDefault(); submitOmni(); }} role="search" aria-label="Address bar and search">
                  <span className="lead" aria-hidden="true"><Icon name={externalUrl ? "globe" : "search"} /></span>
                  <select className="omni-provider" aria-label="Search provider" value={provider}
                    onChange={(e) => changeProvider(e.target.value as SearchProvider)}>
                    <option value="google">Google</option>
                    <option value="duckduckgo">DuckDuckGo</option>
                    <option value="bing">Bing</option>
                    <option value="searxng">SearXNG</option>
                    <option value="auto">Auto</option>
                  </select>
                  <span className="sep" aria-hidden="true"></span>
                  <input ref={omniboxRef} id="omnibox" type="text" spellCheck={false} autoComplete="off"
                    aria-label="Search or enter address" placeholder={REG.chrome.omniboxPlaceholder}
                    value={omnibox}
                    onChange={(e) => { setOmnibox(e.target.value); setOmniPick(-1); setOmniFocus(true); }}
                    onFocus={(e) => { e.currentTarget.select(); setOmniFocus(true); setOmniPick(-1); }}
                    onBlur={() => setOmniFocus(false)}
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
                      }
                    }} />
                  <button type="button" className="mini" aria-label="Clear address bar" title="Clear" onClick={() => { setOmnibox(""); focusOmni(); }}><Icon name="close" /></button>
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

            {bookmarksVisible && (
              <div className="bookmarks-bar" role="toolbar" aria-label="Bookmarks">
                {bookmarks.map((b) => (
                  <button key={b.id} className="bm-chip" title={b.url} onClick={() => openBookmark(b)}>
                    <Icon name={b.icon} />{b.label}
                  </button>
                ))}
                <button className="bm-chip bm-add" aria-label="Bookmark current page" title="Bookmark current page" onClick={toggleStar}><Icon name="plus" /></button>
              </div>
            )}

            <div className="page-viewport" id="pageViewport" ref={pageViewportRef} tabIndex={-1}>
              <div ref={pageContentRef}>{renderPage()}</div>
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
                  : <SideDownloadsView />}
              </div>
            </aside>
          )}

          </div>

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
            <div className="pfoot">Up and Down move / Enter execute / Esc close</div>
          </div>
        </div>
      )}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems}
          title={"Context · " + labelFor(menu.ctx.surface)}
          onSelect={dispatch} onClose={() => setMenu(null)} />
      )}

      {pickerOpen && (
        <ElementPicker tokens={pickerTokens} onPick={handlePick} onCancel={() => setPickerOpen(false)} />
      )}

      {approval && (
        <div className="approve-scrim" onClick={(e) => { if (e.target === e.currentTarget) setApproval(null); }}>
          <div className="approve-card" role="dialog" aria-modal="true" aria-label={approval.title}>
            <h3>{approval.title}</h3>
            <p>Ethos requires approval before a self-edit changes the design registry. The previous state is kept for one-step revert.</p>
            <div className="approve-diff">
              <span className="before">before: {approval.before}</span>{"\n"}
              <span className="after">after:  {approval.after}</span>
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
