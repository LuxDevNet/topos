import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from "react";
import Icon from "./Icon";
import { REG, THEME_ORDER, surfaceOverride, urlFor, labelFor } from "./lib/design";
import { loadDesign, saveDesign, applyDesign, DEFAULT_DESIGN, type DesignSettings } from "./lib/designCustom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import DesignView from "./DesignView";
import {
  NewTabView, PageHead, MemoryView, SettingsView, ExtensionsView,
  SideHistoryView, SideBookmarksView, SideDownloadsView,
} from "./PageViews";
import Browser from "./modules/Browser";
import Search from "./modules/Search";
import Canvas from "./modules/Canvas";
import Notes from "./modules/Notes";
import Code from "./modules/Code";
import Agent from "./modules/Agent";
import "./App.css";

type PalItem = { label: string; source: string; key?: string; action: () => void };

export default function App() {
  const [design, setDesign] = useState<DesignSettings>(() => loadDesign());
  const [tabs, setTabs] = useState<string[]>(["browser.viewport", "workspace.notes", "workspace.canvas", "service.agent_host"]);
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
  const [reloadKey, setReloadKey] = useState(0);
  const [reloading, setReloading] = useState(false);

  const pageViewportRef = useRef<HTMLDivElement>(null);
  const pageContentRef = useRef<HTMLDivElement>(null);
  const omniboxRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const paletteInputRef = useRef<HTMLInputElement>(null);

  function announce(msg: string) { setLive(msg); }

  // The design registry drives every `--` token on :root, plus fonts, radius,
  // scale and frame background. Persist on every change.
  useEffect(() => {
    applyDesign(design);
    surfaceOverride(activeTab);
    saveDesign(design);
  }, [design, activeTab]);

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
    if (!s) return;
    setActiveTab(id);
    setSidePanel(null);
    setExternalUrl(null);
    setTabs((t) => (t.includes(id) ? t : [...t, id]));
    setOmnibox(urlFor(id));
    requestAnimationFrame(() => {
      pageViewportRef.current?.scrollTo({ top: 0 });
      pageViewportRef.current?.focus();
    });
  }

  function navigate(id: string, push = true) {
    const s = REG.surfaces[id];
    if (!s) return;
    if (push) {
      const next = history.slice(0, histIdx + 1);
      next.push(id);
      setHistory(next);
      setHistIdx(next.length - 1);
    }
    activate(id);
    announce("Opened " + s.label);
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

  function closeTab(id: string) {
    if (tabs.length === 1) return;
    const next = tabs.filter((t) => t !== id);
    setTabs(next);
    if (activeTab === id) {
      const a = next[next.length - 1];
      setActiveTab(a);
      setOmnibox(urlFor(a));
      setExternalUrl(null);
    }
    announce("Tab closed");
  }

  function openSurface(id: string) {
    const s = REG.surfaces[id];
    if (!s) return;
    // Search is a full page so the real search module has room to work.
    if (id === "browser.search") { setSearchQuery(""); navigate(id); return; }
    if (s.placement === "sidepanel") { setSidePanel(id); announce(s.label + " panel opened"); return; }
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
    announce(next ? "Bookmarked " + labelFor(activeTab) : "Bookmark removed");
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
  function titlebarDrag(e: ReactPointerEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("button, input, [data-no-drag]")) return;
    if (e.button === 0 && !maximized) win.startDragging().catch(() => {});
  }
  function titlebarDoubleClick(e: ReactMouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("button, input, [data-no-drag]")) return;
    win.toggleMaximize().catch(() => {});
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
      case "note.new": openSurface("workspace.notes"); break;
      case "canvas.run": openSurface("workspace.canvas"); break;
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

  function renderPage() {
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
              onSearch={(q) => { setSearchQuery(q); navigate("browser.search"); }}
            />
          </div>
        );
      case "browser.search":
        return <div className="page"><PageHead id={activeTab} /><Search key={"search-" + searchQuery} initialQuery={searchQuery} onOpenUrl={openExternal} /></div>;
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
        return <div className="page"><PageHead id={activeTab} /><DesignView settings={design} onChange={setDesign} onReset={() => setDesign({ ...DEFAULT_DESIGN, tokens: {} })} /></div>;
      case "registry.tools":
        return <div className="page"><PageHead id={activeTab} /><ExtensionsView regTab={regTab} setRegTab={setRegTab} /></div>;
      default:
        return (
          <div className="page">
            <NewTabView recent={[]} onNavigate={openSurface} onOpenPalette={togglePalette} onSearch={(q) => { setSearchQuery(q); navigate("browser.search"); }} />
          </div>
        );
    }
  }

  const sidebarGroups: Record<string, Array<[string, any]>> = {};
  Object.entries(REG.surfaces).forEach(([id, s]) => { (sidebarGroups[s.group] = sidebarGroups[s.group] || []).push([id, s]); });

  const bbGroups: Record<string, Array<[string, any]>> = {};
  Object.entries(REG.surfaces).forEach(([id, s]) => {
    if (bbFilter && !(s.label + " " + s.group).toLowerCase().includes(bbFilter.toLowerCase())) return;
    (bbGroups[s.group] = bbGroups[s.group] || []).push([id, s]);
  });
  const bbTools = Object.entries(REG.tools).filter(([, t]) => t.default && (!bbFilter || t.label.toLowerCase().includes(bbFilter.toLowerCase())));

  const pct = Math.round(design.scale * 100);
  const starOn = !!bookmarked[activeTab];

  return (
    <>
      <a className="skip" href="#pageViewport">Skip to page content</a>
      <div className="app-frame" id="shell">
        <header className="titlebar" data-drag="true" onPointerDown={titlebarDrag} onDoubleClick={titlebarDoubleClick}>
          <div className="titlebar-left-actions">
            <button className="title-brand" onClick={() => navigate("browser.viewport")} title="Topos home">topos</button>
            <button className="icon-btn" onClick={toggleSidebar} aria-label="Toggle sidebar card" aria-expanded={sidebarOpen} title="Toggle sidebar card (Ctrl+Shift+B)"><Icon name="sidebar" /></button>
            <button className="icon-btn" onClick={togglePalette} aria-label="Open command palette" title="Command palette (Ctrl+K)"><Icon name="command" /></button>
          </div>
          <nav className="workspace-tabs" role="tablist" aria-label="Browser tabs">
            {tabs.map((id) => {
              const s = REG.surfaces[id];
              if (!s) return null;
              return (
                <div key={id} className={"ws-tab" + (id === activeTab && !externalUrl ? " active" : "")} role="tab" tabIndex={0} data-no-drag
                  aria-selected={id === activeTab && !externalUrl} onClick={() => navigate(id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigate(id); } }}>
                  <Icon name={s.icon} />
                  <span className="tab-label">{s.label}</span>
                  <button className="tab-close" aria-label={"Close " + s.label}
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

          <aside className={"sidebar-card" + (sidebarOpen ? "" : " collapsed")} aria-label="Workspace tree">
            <div className="sidebar-toolbar">
              <button className="icon-btn" onClick={() => navigate("browser.viewport")} aria-label="Open New Tab" title="New Tab"><Icon name="grid" /></button>
              <button className="icon-btn" onClick={toggleSidebar} aria-label="Close sidebar card" title="Close sidebar"><Icon name="close" /></button>
            </div>
            <div className="sidebar-tree">
              {Object.entries(sidebarGroups).map(([group, items]) => (
                <div key={group}>
                  <div className="tree-section-label">{group}</div>
                  {items.map(([id, s]) => (
                    <div key={id} className={"tree-item" + (id === activeTab ? " active" : "")} data-tree={id} role="button" tabIndex={0}
                      onClick={() => openSurface(id)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSurface(id); } }}>
                      <div className="tree-item-left"><Icon name={s.icon} /><span className="tree-item-name">{s.label}</span></div>
                      <span className="tree-item-badge">{s.key || ""}</span>
                    </div>
                  ))}
                </div>
              ))}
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
              <span className="bm-label">Bookmarks</span>
              {REG.chrome.bookmarks.map((b, i) => (
                <button key={i} className="bm-chip" title={b.url} onClick={() => {
                  if (/^https?:\/\//i.test(b.url)) openExternal(b.url);
                  else announce("Would open " + b.url);
                }}><i></i>{b.label}</button>
              ))}
              {Object.keys(bookmarked).filter((k) => bookmarked[k]).map((id) => (
                <button key={id} className="bm-chip" title={urlFor(id)} onClick={() => navigate(id)}><i></i>{labelFor(id)}</button>
              ))}
              <button className="bm-chip bm-add" aria-label="Bookmark current page" title="Bookmark current page" onClick={toggleStar}>+</button>
            </div>

            <div className="page-viewport" id="pageViewport" ref={pageViewportRef} tabIndex={-1}>
              <div ref={pageContentRef}>{renderPage()}</div>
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
              <span className="cap bb-hint">Hover for tools · Ctrl+B pins · Ctrl+L searches</span>
              <div className="bb-status">
                <span id="runStatus">Ready</span>
                <span>A11Y <b>{a11y.hc ? "AAA" : "AA"} / {pct}%</b></span>
                <span>NODES <b>{Object.keys(REG.nodes).length}</b></span>
                <span>TOKENS <b>12.4k</b></span>
                <span>WALL <b>03:12 / 30:00</b></span>
              </div>
              <button className="icon-btn" aria-label="Collapse bottom bar" title="Collapse bottom bar" onClick={() => collapseBottombar(true)}><Icon name="chevronDown" /></button>
            </div>
            <div className="bb-expand">
              <div className="bb-tools">
                {Object.entries(bbGroups).map(([group, items]) => (
                  <div className="bb-group" key={group}>
                    <span className="cap">{group}</span>
                    {items.map(([id, s]) => (
                      <button key={id} className={"bb-item" + (id === activeTab || id === sidePanel ? " active" : "")} onClick={() => openSurface(id)}>
                        <span className="glyph"><Icon name={s.icon} /></span><span>{s.label}</span>
                        {s.key && <span className="key">{s.key.replace("Ctrl+", "^")}</span>}
                      </button>
                    ))}
                  </div>
                ))}
                {bbTools.length > 0 && (
                  <div className="bb-group">
                    <span className="cap">Tools</span>
                    {bbTools.map(([id, t]) => (
                      <button key={id} className="bb-item" data-tool={id} onClick={() => { navigate("service.agent_host"); announce("Tool ready: " + t.label); }}>
                        <span className="glyph"><Icon name="wrench" /></span><span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="bb-filter"><input aria-label="Filter tools" placeholder="Filter tools" value={bbFilter} onChange={(e) => setBbFilter(e.target.value)} /></div>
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

      <div className="sr-only" aria-live="polite">{live}</div>
    </>
  );
}
