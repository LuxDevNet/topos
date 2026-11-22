import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import Icon from "./Icon";
import { REG, THEME_ORDER, surfaceOverride, urlFor, labelFor } from "./lib/design";
import { loadDesign, saveDesign, applyDesign, DEFAULT_DESIGN, type DesignSettings } from "./lib/designCustom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import DesignView from "./DesignView";
import ContextMenu from "./ContextMenu";
import ElementPicker, { type PickedElement } from "./ElementPicker";
import {
  NewTabView, PageHead, MemoryView, SettingsView, ExtensionsView,
  SideHistoryView, SideBookmarksView, SideDownloadsView,
} from "./PageViews";
import Browser, { openPopout } from "./modules/Browser";
import Search from "./modules/Search";
import Canvas from "./modules/Canvas";
import Notes from "./modules/Notes";
import Code from "./modules/Code";
import Agent from "./modules/Agent";
import { kvGet, kvSet, listNotes, saveNote } from "./lib/storage";
import { loadWidgets, saveWidgets, makeWidget, parseWidgetAsk, manifestFor, tabIdFor, widgetIdFromTab, type Widget } from "./lib/widgets";
import { webSearch } from "./lib/tools";
import WidgetBoard from "./WidgetBoard";
import { themeTokens } from "./lib/designCustom";
import { loadGrants, saveGrants, canUse, type Grant, type GrantMode } from "./lib/ethos";
import {
  buildMenuItems, rankItems, readSelection, loadMacros, addMacro,
  loadManifests, saveManifests, parseManifest,
  type MenuContext, type MenuItem, type Macro, type PluginManifest,
} from "./lib/menu";
import "./App.css";

type PalItem = { label: string; source: string; key?: string; action: () => void };

export default function App() {
  const [design, setDesign] = useState<DesignSettings>(() => loadDesign());
  const [tabs, setTabs] = useState<string[]>(() => {
    const base = ["browser.viewport", "workspace.notes", "workspace.canvas", "service.agent_host"];
    const saved = loadWidgets().map(tabIdFor).filter((id) => !base.includes(id));
    return [...base, ...saved];
  });
  const [activeTab, setActiveTab] = useState("browser.viewport");
  const [sidePanel, setSidePanel] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [history, setHistory] = useState<string[]>(["browser.viewport"]);
  const [histIdx, setHistIdx] = useState(0);
  const [bookmarked, setBookmarked] = useState<Record<string, boolean>>({});
  const [a11y, setA11y] = useState({ hc: false, motion: false });
  const [bottombarPinned, setBottombarPinned] = useState(false);
  const [bottombarCollapsed, setBottombarCollapsed] = useState(false);
  const [omnibox, setOmnibox] = useState(urlFor("browser.viewport"));
  const [bbFilter, setBbFilter] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findCount, setFindCount] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [palQuery, setPalQuery] = useState("");
  const [palSel, setPalSel] = useState(0);
  const [a11yOpen, setA11yOpen] = useState(false);
  const [ethosMode, setEthosMode] = useState<string>(REG.policy.ethos.default);
  const [regTab, setRegTab] = useState("modules");
  const [live, setLive] = useState("");
  const [externalUrl, setExternalUrl] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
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
  const [widgets, setWidgets] = useState<Widget[]>(() => loadWidgets());
  const [focusWidget, setFocusWidget] = useState<string | null>(null);
  const widgetsRef = useRef<Widget[]>(widgets);
  widgetsRef.current = widgets;

  function addressFor(id: string): string {
    const widgetId = widgetIdFromTab(id);
    if (!widgetId) return urlFor(id);
    const widget = widgetsRef.current.find((w) => w.id === widgetId);
    return widget ? "topos://widget/" + encodeURIComponent(widget.title) : id;
  }

  function tabLabel(id: string): string {
    return REG.surfaces[id]?.label || widgetsRef.current.find((w) => tabIdFor(w) === id)?.title || id;
  }
  const [counts, setCounts] = useState<Record<string, number>>(() => kvGet("menu.counts", {}));
  const [recording, setRecording] = useState<string[] | null>(null);
  const [approval, setApproval] = useState<{ title: string; before: string; after: string; apply: () => void } | null>(null);

  const pageViewportRef = useRef<HTMLDivElement>(null);
  const pageContentRef = useRef<HTMLDivElement>(null);
  const omniboxRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const paletteInputRef = useRef<HTMLInputElement>(null);
  const lastContextRef = useRef<MenuContext | null>(null);

  function announce(msg: string) { setLive(msg); }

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
    applyDesign(design, a11y.hc);
    surfaceOverride(activeTab);
    saveDesign(design);
  }, [design, activeTab, a11y.hc]);

  // Accessibility body state.
  useEffect(() => {
    const b = document.body;
    b.classList.toggle("hc", a11y.hc);
    b.classList.toggle("reduce", a11y.motion);
  }, [a11y]);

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

  function activate(id: string) {
    const s = REG.surfaces[id];
    const widgetId = widgetIdFromTab(id);
    if (!s && !widgetId) return;
    setActiveTab(id);
    setSidePanel(null);
    setExternalUrl(null);
    setTabs((t) => (t.includes(id) ? t : [...t, id]));
    if (widgetId) setFocusWidget(widgetId);
    setOmnibox(s ? urlFor(id) : addressFor(id));
    requestAnimationFrame(() => {
      pageContentRef.current?.scrollTo({ top: 0 });
      pageViewportRef.current?.focus();
    });
  }

  function navigate(id: string, push = true) {
    const s = REG.surfaces[id];
    const widgetId = widgetIdFromTab(id);
    if (!s && !widgetId) return;
    if (push) {
      const next = history.slice(0, histIdx + 1);
      next.push(id);
      setHistory(next);
      setHistIdx(next.length - 1);
    }
    activate(id);
    const title = s?.label || widgetsRef.current.find((w) => w.id === widgetId)?.title || id;
    announce("Opened " + title);
  }

  function openExternal(url: string) {
    setExternalUrl(url);
    setActiveTab("browser.viewport");
    setSidePanel(null);
    setTabs((t) => (t.includes("browser.viewport") ? t : [...t, "browser.viewport"]));
    setOmnibox(url);
    announce("Opened " + url);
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

  function runSearch(query: string) {
    const q = query.trim();
    if (!q) return;
    setSearchQuery(q);
    setRecentSearches((prev) => {
      const next = [q, ...prev.filter((item) => item !== q)].slice(0, 6);
      kvSet("recent.searches", next);
      return next;
    });
    navigate("browser.search");
    announce("Searching for " + q);
  }

  function closeTab(id: string) {
    const widgetId = widgetIdFromTab(id);
    if (widgetId) { closeWidget(widgetId); return; }
    if (tabs.length === 1) return;
    const next = tabs.filter((t) => t !== id);
    setTabs(next);
    if (activeTab === id) {
      const a = next[next.length - 1];
      setActiveTab(a);
      setOmnibox(addressFor(a));
      setExternalUrl(null);
    }
    announce("Tab closed");
  }

  function openSurface(id: string) {
    const s = REG.surfaces[id];
    if (!s) return;
    // Search is a full page so the real search module has room to work.
    if (id === "browser.search") { setSearchQuery(""); navigate(id); return; }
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
    const next = !bookmarked[activeTab];
    setBookmarked({ ...bookmarked, [activeTab]: next });
    announce(next ? "Bookmarked " + tabLabel(activeTab) : "Bookmark removed");
  }

  function placeWidget(input: { title: string; query: string; body: string }) {
    const widget = makeWidget(input, widgetsRef.current.length);
    const next = [...widgetsRef.current, widget];
    widgetsRef.current = next;
    setWidgets(next);
    saveWidgets(next);
    const tab = tabIdFor(widget);
    setTabs((t) => (t.includes(tab) ? t : [...t, tab]));
    setActiveTab(tab);
    setFocusWidget(widget.id);
    setExternalUrl(null);
    setOmnibox(addressFor(tab));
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
    const remaining = tabs.filter((item) => item !== tab);
    const finalTabs = remaining.length ? remaining : ["browser.viewport"];
    setTabs(finalTabs);
    if (activeTab === tab) {
      const nextTab = finalTabs[finalTabs.length - 1];
      setActiveTab(nextTab);
      setOmnibox(addressFor(nextTab));
      setExternalUrl(null);
    }
    removeManifest("widget." + id);
    if (focusWidget === id) setFocusWidget(null);
    announce("Widget closed");
  }

  function submitOmni() {
    const q = omnibox.trim();
    if (!q) return;
    const norm = q.toLowerCase().replace(/^topos:\/\//, "").replace(/\/$/, "");
    const bySlug = Object.keys(REG.surfaces).find((id) => urlFor(id).slice("topos://".length) === norm);
    const byLabel = Object.keys(REG.surfaces).find((id) => REG.surfaces[id].label.toLowerCase() === q.toLowerCase());
    const hit = bySlug || byLabel;
    if (hit) { navigate(hit); return; }
    if (/^https?:\/\//i.test(q)) { openExternal(q); return; }
    const widgetUrl = q.match(/^topos:\/\/widget\/(.+)$/i);
    if (widgetUrl) {
      let title = widgetUrl[1];
      try { title = decodeURIComponent(widgetUrl[1]); } catch { /* keep the raw title */ }
      const found = widgetsRef.current.find((w) => w.title === title);
      if (found) { navigate(tabIdFor(found)); return; }
    }
    if (parseWidgetAsk(q)) { void placeFromAsk(q); return; }
    setSearchQuery(q);
    navigate("browser.search");
    announce("Searching for " + q);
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
          const drop = widgetsRef.current.filter((w) => tabIdFor(w) !== keep);
          if (drop.length) {
            const nextWidgets = widgetsRef.current.filter((w) => tabIdFor(w) === keep);
            widgetsRef.current = nextWidgets;
            setWidgets(nextWidgets);
            saveWidgets(nextWidgets);
            drop.forEach((w) => removeManifest("widget." + w.id));
          }
          setTabs([keep]);
          if (activeTab !== keep) { setActiveTab(keep); setOmnibox(addressFor(keep)); setExternalUrl(null); }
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
          const show = /^(widget\.[a-zA-Z0-9._-]+):show$/.exec(item.payload || "");
          const widget = show ? widgetsRef.current.find((w) => tabIdFor(w) === show[1]) : undefined;
          if (widget && show) navigate(show[1]);
          else {
            window.dispatchEvent(new CustomEvent("topos:plugin-action", { detail: { id: item.id, payload: item.payload } }));
            announce("Plugin action: " + item.label);
          }
        }
        break;
    }
  }

  // Embedded Windows window management (native OS decorations are disabled).
  // The titlebar is the drag region; interactive chrome opts out via data-no-drag.
  // The safe wrapper keeps the app usable in a plain browser preview (no Tauri internals).
  const win = useMemo(() => {
    const noop = () => Promise.resolve();
    try {
      const w = getCurrentWindow();
      return {
        minimize: () => w.minimize(),
        toggleMaximize: () => w.toggleMaximize(),
        close: () => w.close(),
        startDragging: () => w.startDragging(),
        isMaximized: () => w.isMaximized(),
        onResized: (cb: () => void) => { const u = w.onResized(cb); return typeof u === "function" ? u : () => {}; },
      };
    } catch {
      return {
        minimize: noop, toggleMaximize: noop, close: noop, startDragging: noop,
        isMaximized: () => Promise.resolve(false),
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
    if (action === "minimize") win.minimize().catch(() => {});
    else if (action === "close") win.close().catch(() => {});
    else win.toggleMaximize().catch(() => {});
  }


  function runCommand(id: string) {
    switch (id) {
      case "theme.toggle": cycleTheme(); break;
      case "omnibox.focus": case "search.focus": focusOmni(); break;
      case "find.in.page": toggleFind(true); break;
      case "nav.back": goBack(); break;
      case "nav.forward": goForward(); break;
      case "nav.reload": reload(); break;
      case "nav.home": goHome(); break;
      case "bookmark.toggle": toggleStar(); break;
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
      case "surface.next": { const i = tabs.indexOf(activeTab); navigate(tabs[(i + 1) % tabs.length]); break; }
      case "surface.previous": { const i = tabs.indexOf(activeTab); navigate(tabs[(i - 1 + tabs.length) % tabs.length]); break; }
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
      navigate(tabs[e.shiftKey ? (i - 1 + tabs.length) % tabs.length : (i + 1) % tabs.length]);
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
    if (widgetIdFromTab(activeTab)) {
      return (
        <div className="page work-board">
          <p className="hint">Drag the widget by its title. Leave it where you want it.</p>
        </div>
      );
    }
    if (externalUrl) {
      return (
        <div className="page">
          <PageHead id="browser.viewport" url={externalUrl} />
          <Browser key={externalUrl} initialUrl={externalUrl} />
        </div>
      );
    }
    switch (activeTab) {
      case "browser.viewport":
        return (
          <div className="page">
            <NewTabView
              recent={history.slice(-4).reverse().filter((id, i, a) => a.indexOf(id) === i && id !== "browser.viewport")}
              onNavigate={openSurface}
              onOpenPalette={togglePalette}
              onSearch={runSearch}
            />
          </div>
        );
      case "browser.search":
        return <div className="page search-fill"><PageHead id={activeTab} /><Search key={"search-" + searchQuery} initialQuery={searchQuery} onOpenUrl={openExternal} /></div>;
      case "workspace.notes":
        return <div className="page"><PageHead id={activeTab} /><Notes /></div>;
      case "workspace.canvas":
        return <div className="page"><PageHead id={activeTab} /><Canvas /></div>;
      case "workspace.code":
        return <div className="page"><PageHead id={activeTab} /><Code /></div>;
      case "service.agent_host":
        return <div className="page"><PageHead id={activeTab} /><Agent /></div>;
      case "service.memory":
        return <div className="page"><PageHead id={activeTab} /><MemoryView /></div>;
      case "service.policy":
        return <div className="page"><PageHead id={activeTab} /><SettingsView ethosMode={ethosMode} setEthosMode={setEthosMode} /></div>;
      case "service.design":
        return <div className="page"><PageHead id={activeTab} /><DesignView settings={design} onChange={setDesign} onReset={() => setDesign({ ...DEFAULT_DESIGN, tokens: {} })} focusToken={focusToken} /></div>;
      case "registry.tools":
        return <div className="page"><PageHead id={activeTab} />
          <ExtensionsView regTab={regTab} setRegTab={setRegTab} grants={grants} onSetGrant={setGrantMode}
            onGrantCapability={grantCapability}
            manifests={manifests} onAddManifest={addManifestFromRaw} onRemoveManifest={removeManifest}
            macros={macros} onRemoveMacro={removeMacro} /></div>;
      default:
        return (
          <div className="page">
            <NewTabView recent={[]} onNavigate={openSurface} onOpenPalette={togglePalette} onSearch={runSearch} />
          </div>
        );
    }
  }

  // The expanded left card is a workspace index, not a second copy of the ribbon.
  const sidebarNotes = listNotes().slice(0, 4);

  const bbGroups: Record<string, Array<[string, any]>> = {};
  Object.entries(REG.surfaces).forEach(([id, s]) => {
    if (bbFilter && !(s.label + " " + s.group).toLowerCase().includes(bbFilter.toLowerCase())) return;
    (bbGroups[s.group] = bbGroups[s.group] || []).push([id, s]);
  });
  const bbTools = Object.entries(REG.tools).filter(([, t]) => t.default && (!bbFilter || t.label.toLowerCase().includes(bbFilter.toLowerCase())));
  const bbCount = Object.values(bbGroups).reduce((n, items) => n + items.length, 0) + bbTools.length;

  const pct = Math.round(design.scale * 100);
  const starOn = !!bookmarked[activeTab];

  return (
    <>
      <a className="skip" href="#pageViewport">Skip to page content</a>
      <div className="app-frame" id="shell" data-tauri-drag-region onContextMenu={openContextMenu}>
        <header className="titlebar" data-tauri-drag-region="deep">
          <div className="titlebar-left-actions">
            <button className="title-brand" onClick={() => navigate("browser.viewport")} title="Topos home">topos</button>
            <button className="icon-btn" onClick={toggleSidebar} aria-label="Toggle sidebar card" aria-expanded={sidebarOpen} title="Toggle sidebar card (Ctrl+Shift+B)"><Icon name="sidebar" /></button>
            <button className="icon-btn" onClick={togglePalette} aria-label="Open command palette" title="Command palette (Ctrl+K)"><Icon name="command" /></button>
          </div>
          <nav className="workspace-tabs" role="tablist" aria-label="Browser tabs">
            {tabs.map((id) => {
              const s = REG.surfaces[id];
              const widget = widgets.find((w) => tabIdFor(w) === id);
              if (!s && !widget) return null;
              const label = s?.label || widget?.title || id;
              const icon = s?.icon || "box";
              return (
                <div key={id} className={"ws-tab" + (id === activeTab && !externalUrl ? " active" : "")} role="tab" tabIndex={0} data-no-drag data-tab={id}
                  aria-selected={id === activeTab && !externalUrl} onClick={() => navigate(id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigate(id); } }}>
                  <Icon name={icon} />
                  <span className="tab-label">{label}</span>
                  <button className="tab-close" aria-label={"Close " + label}
                    onClick={(e) => { e.stopPropagation(); closeTab(id); }}><Icon name="close" /></button>
                </div>
              );
            })}
          </nav>
          <div className="titlebar-window-controls" data-no-drag>
            <button className="icon-btn" onClick={() => openSurface("service.design")} aria-label="Open design settings" title="Design (Ctrl+Shift+D)"><Icon name="palette" /></button>
            <button className="icon-btn" onClick={cycleTheme} aria-label="Cycle theme" title="Cycle theme (Ctrl+Shift+E)"><Icon name="sun-moon" /></button>
            <button className="aa" onClick={() => setA11yOpen((o) => !o)} aria-expanded={a11yOpen} aria-controls="a11yBar" title="Accessibility">AA</button>
            <button className="icon-btn" onClick={() => pinBottombar()} aria-label="Pin or release bottom bar" aria-pressed={bottombarPinned} title="Pin or release bottom bar (Ctrl+B)"><Icon name="panel-bottom" /></button>
          </div>
          <div className="win-controls" data-no-drag role="group" aria-label="Window controls">
            <button className="win-btn" onClick={() => winAction("minimize")} aria-label="Minimize window" title="Minimize"><Icon name="windowMin" /></button>
            <button className="win-btn" onClick={() => winAction("maximize")} aria-label={maximized ? "Restore window" : "Maximize window"} title={maximized ? "Restore" : "Maximize"}><Icon name={maximized ? "windowRestore" : "windowMax"} /></button>
            <button className="win-btn close" onClick={() => winAction("close")} aria-label="Close window" title="Close"><Icon name="close" /></button>
          </div>
        </header>

        {a11yOpen && (
          <div className="a11ybar" id="a11yBar" role="group" aria-label="Accessibility controls">
            <span className="cap">Accessibility</span>
            <button onClick={toggleContrast} aria-pressed={a11y.hc}>High contrast</button>
            <button onClick={toggleMotion} aria-pressed={a11y.motion}>Reduce motion</button>
            <button onClick={() => updateScale(-1)} aria-label="Decrease text size">A-</button>
            <span className="scale">{pct}%</span>
            <button onClick={() => updateScale(1)} aria-label="Increase text size">A+</button>
            <span className="cap">{a11y.hc ? "AAA" : "AA"}</span>
          </div>
        )}

        <div className="workspace-body">
          <aside className="workspace-ribbon" aria-label="Workspace ribbon">
            {Object.entries(REG.surfaces).map(([id, s]) => (
              <button key={id} className={"icon-btn" + (id === activeTab && !externalUrl ? " active" : "")}
                data-ribbon={id} title={s.label} aria-label={s.label} onClick={() => openSurface(id)}><Icon name={s.icon} /></button>
            ))}
          </aside>

          <aside className={"sidebar-card" + (sidebarOpen ? "" : " collapsed")} aria-label="Workspace index">
            <div className="sidebar-toolbar">
              <span className="cap">Workspace</span>
              <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={toggleSidebar} aria-label="Close sidebar card" title="Close sidebar"><Icon name="close" /></button>
            </div>
            <div className="sidebar-tree">
              <div className="tree-section-label">Tabs</div>
              {tabs.map((id) => {
                const s = REG.surfaces[id];
                const widget = widgets.find((w) => tabIdFor(w) === id);
                if (!s && !widget) return null;
                const label = s?.label || widget?.title || id;
                const icon = s?.icon || "box";
                return (
                  <div key={id} className={"tree-item" + (id === activeTab && !externalUrl ? " active" : "")} data-tree={id} role="button" tabIndex={0}
                    onClick={() => navigate(id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigate(id); } }}>
                    <div className="tree-item-left"><Icon name={icon} /><span className="tree-item-name">{label}</span></div>
                    <span className="tree-item-badge">{id === activeTab && !externalUrl ? "active" : (s?.key || (widget ? "widget" : ""))}</span>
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

          <main className="browser-card" aria-label="Browser">
            <div className="nav-bar" role="toolbar" aria-label="Navigation">
              <button className="nav-btn" id="navBack" aria-label="Back" title="Back (Alt+Left)" disabled={histIdx === 0} onClick={goBack}><Icon name="back" /></button>
              <button className="nav-btn" id="navFwd" aria-label="Forward" title="Forward (Alt+Right)" disabled={histIdx >= history.length - 1} onClick={goForward}><Icon name="forward" /></button>
              <button className={"nav-btn" + (reloading ? " spin" : "")} id="navReload" aria-label="Reload" title="Reload (Ctrl+R)" onClick={reload}><Icon name="reload" /></button>
              <button className="nav-btn" id="navHome" aria-label="Home" title="Home (Alt+Home)" onClick={goHome}><Icon name="home" /></button>
              <form className="omnibox" onSubmit={(e) => { e.preventDefault(); submitOmni(); }} role="search" aria-label="Address bar and search">
                <span className="lead" aria-hidden="true"><Icon name={externalUrl ? "globe" : "search"} /></span>
                <input ref={omniboxRef} id="omnibox" type="text" spellCheck={false} autoComplete="off"
                  aria-label="Search or enter address" placeholder={REG.chrome.omniboxPlaceholder}
                  value={omnibox} onChange={(e) => setOmnibox(e.target.value)} />
                <button type="button" className="mini" aria-label="Clear address bar" title="Clear" onClick={() => { setOmnibox(""); focusOmni(); }}><Icon name="close" /></button>
                <span className="sep" aria-hidden="true"></span>
                <button type="button" className={"mini" + (starOn ? " on" : "")} aria-label="Bookmark this page" aria-pressed={starOn} title="Bookmark (Ctrl+D)" onClick={toggleStar}><Icon name="star" /></button>
                <button type="submit" className="mini" aria-label="Go" title="Go"><Icon name="forward" /></button>
              </form>
            </div>

            {findOpen && (
              <div className="findbar" id="findbar">
                <span className="cap">Find</span>
                <input ref={findInputRef} aria-label="Find in page" placeholder="Find in this page"
                  value={findQuery} onChange={(e) => setFindQuery(e.target.value)} />
                <span className="cap">{findCount} match{findCount === 1 ? "" : "es"}</span>
                <button className="btn" onClick={() => setFindOpen(false)}>Close</button>
              </div>
            )}

            <div className="bookmarks-bar" role="toolbar" aria-label="Bookmarks">
              {REG.chrome.bookmarks.map((b, i) => (
                <button key={i} className="bm-chip" title={b.url} onClick={() => {
                  if (/^https?:\/\//i.test(b.url)) openExternal(b.url);
                  else announce("Would open " + b.url);
                }}><Icon name={b.icon || "bookmark"} />{b.label}</button>
              ))}
              {Object.keys(bookmarked).filter((k) => bookmarked[k]).map((id) => (
                <button key={id} className="bm-chip" title={addressFor(id)} onClick={() => navigate(id)}>
                  <Icon name={REG.surfaces[id]?.icon || "box"} />{tabLabel(id)}
                </button>
              ))}
              <button className="bm-chip bm-add" aria-label="Bookmark current page" title="Bookmark current page" onClick={toggleStar}><Icon name="plus" /></button>
            </div>

            <div className="page-viewport" id="pageViewport" ref={pageViewportRef} tabIndex={-1}>
              <div className="page-scroll" ref={pageContentRef}>{renderPage()}</div>
              {widgetIdFromTab(activeTab) && (
                <WidgetBoard
                  widgets={widgets.filter((w) => tabIdFor(w) === activeTab)}
                  activeId={focusWidget}
                  onMove={moveWidget}
                  onResize={resizeWidget}
                  onClose={closeWidget}
                  onFocus={setFocusWidget}
                />
              )}
            </div>
          </main>

          {sidePanel && (
            <aside className="sidepanel" aria-label="Side panel">
              <div className="sp-head">
                <span>{labelFor(sidePanel)}</span>
                <button aria-label="Close side panel" onClick={() => setSidePanel(null)}><Icon name="close" /></button>
              </div>
              <div className="sp-body">
                {sidePanel === "browser.history" ? <SideHistoryView history={history} />
                  : sidePanel === "browser.bookmarks" ? <SideBookmarksView />
                  : <SideDownloadsView />}
              </div>
            </aside>
          )}

          <div className={"bottombar" + (bottombarPinned ? " pinned" : "") + (bottombarCollapsed ? " collapsed" : "")} aria-label="Bottom tool and status bar" aria-hidden={bottombarCollapsed}>
            <div className="bb-peek">
              <button className="icon-btn" aria-label="Focus address bar" title="Search (Ctrl+/)" onClick={focusOmni}><Icon name="search" /></button>
              <span className="cap bb-hint">Tools · Ctrl+B pins · Ctrl+L searches</span>
              <div className="bb-status">
                <span id="runStatus">{recording ? "REC " + recording.length : "Ready"}</span>
                <span>A11Y <b>{a11y.hc ? "AAA" : "AA"} / {pct}%</b></span>
                <span>NODES <b>{Object.keys(REG.nodes).length}</b></span>
                <span>TOKENS <b>12.4k</b></span>
                <span>WALL <b>03:12 / 30:00</b></span>
              </div>
              <button className="icon-btn" aria-label="Collapse bottom bar" title="Collapse bottom bar" onClick={() => collapseBottombar(true)}><Icon name="chevronDown" /></button>
            </div>
            <div className="bb-expand">
              <div className="bb-head">
                <span className="bb-title"><Icon name="wrench" /> Tools &amp; surfaces <span className="bb-count">{bbCount}</span></span>
                <div className="bb-head-actions">
                  <label className="bb-filter"><Icon name="search" /><input aria-label="Filter tools" placeholder="Filter tools" value={bbFilter} onChange={(e) => setBbFilter(e.target.value)} /></label>
                  <button className="bb-pin" aria-pressed={bottombarPinned} onClick={() => pinBottombar()}>{bottombarPinned ? "Unpin" : "Pin"}</button>
                  <button className="icon-btn" aria-label="Collapse bottom bar" title="Collapse bottom bar" onClick={() => collapseBottombar(true)}><Icon name="chevronDown" /></button>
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

      <div className="sr-only" aria-live="polite">{live}</div>
    </>
  );
}
