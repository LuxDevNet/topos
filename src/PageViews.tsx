import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";
import { REG, urlFor } from "./lib/design";
import type { Grant, GrantMode } from "./lib/ethos";
import type { PluginManifest, Macro, MenuItem } from "./lib/menu";
import type { Bookmark } from "./lib/bookmarks";
import type { DesignSettings } from "./lib/designCustom";
import { SEARCH_LAYOUTS, type SearchLayout } from "./lib/searchLayout";
import type { SearchProvider } from "./lib/tools";
import { clearDownloads, formatDownloadTime, loadDownloads, removeDownload, type DownloadRecord } from "./lib/downloads";
import BrainView from "./modules/Brain";

const PROVIDER_LABELS: Record<SearchProvider, string> = {
  google: "Google", duckduckgo: "DuckDuckGo", bing: "Bing", searxng: "SearXNG", auto: "Auto — try all",
};

const PROVIDERS: SearchProvider[] = ["google", "duckduckgo", "bing", "searxng", "auto"];

export function PageHead({ id, url }: { id: string; url?: string }) {
  const s = REG.surfaces[id];
  if (!s) return null;
  return (
    <div className="page-head">
      <h2>{s.label}</h2>
      <span className="url">{url || urlFor(id)}</span>
      <span className="perm">{s.permissions.join(" / ")}</span>
    </div>
  );
}

export function NewTabView({ recentSearches, onRunSearch, onOpenPalette, showHints = true }: {
  recentSearches: string[];
  onRunSearch: (q: string) => void;
  onOpenPalette: () => void;
  showHints?: boolean;
}) {
  const [query, setQuery] = useState("");
  return (
    <div className="nt">
      <div className="nt-brand"><i></i> topos</div>
      {/* The home search is the same omnibox, but it owns its own focus so
          clicking it never jumps into the titlebar address bar. */}
      <form className="omnibox nt-omni" role="search" onSubmit={(e) => {
        e.preventDefault();
        const q = query.trim();
        if (q) onRunSearch(q);
      }}>
        <span className="lead"><Icon name="search" /></span>
        <input aria-label="Home search" placeholder={REG.chrome.omniboxPlaceholder}
          value={query} onChange={(e) => setQuery(e.target.value)} />
        {showHints && <kbd>Ctrl L</kbd>}
      </form>
      {recentSearches.length > 0 && (
        <div className="nt-recent">
          <span className="cap">Recent searches</span>
          {recentSearches.map((q) => (
            <button className="nt-recent-item" key={q} onClick={() => onRunSearch(q)}>{q}</button>
          ))}
        </div>
      )}
      {showHints && (
        <div className="nt-foot">
          <span>Ctrl L searches</span>
          <button onClick={onOpenPalette}>Ctrl K opens everything</button>
        </div>
      )}
    </div>
  );
}

export function MemoryView() {
  return <BrainView />;
}

export function SettingsView({ ethosMode, setEthosMode, design, provider, onProvider,
  layout, onLayout, onOpenDesign, onOpenAgent, onOpenHistory, onClearHistory, onResetBookmarks,
  a11y, onToggleContrast, onToggleMotion, onScale, historyCount, bookmarkCount, noteCount, version }: {
  ethosMode: string;
  setEthosMode: (m: string) => void;
  design: DesignSettings;
  onDesign?: (settings: DesignSettings) => void;
  provider: SearchProvider;
  onProvider: (provider: SearchProvider) => void;
  layout: SearchLayout;
  onLayout: (layout: SearchLayout) => void;
  onOpenDesign: () => void;
  onOpenAgent: () => void;
  onOpenHistory: () => void;
  onClearHistory: () => void;
  onResetBookmarks: () => void;
  a11y: { hc: boolean; motion: boolean };
  onToggleContrast: () => void;
  onToggleMotion: () => void;
  onScale: (delta: number) => void;
  historyCount: number;
  bookmarkCount: number;
  noteCount: number;
  version: string;
}) {
  const p = REG.policy;
  const [tab, setTab] = useState<"general" | "search" | "privacy" | "advanced">("general");
  const tabs = [
    ["general", "General"], ["search", "Search"],
    ["privacy", "Privacy & data"], ["advanced", "Advanced"],
  ] as const;

  return (
    <div className="settings-page">
      <header className="settings-head">
        <div>
          <span className="cap">Settings</span>
          <h1>Settings</h1>
          <p>Workspace behavior, search, appearance, accessibility and local data.</p>
        </div>
        <span className="settings-version">Topos {version}</span>
      </header>

      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === "general" && (
        <div className="settings-sections">
          <section className="settings-section">
            <div className="settings-section-head"><h2>Permission mode</h2><span>Ethos</span></div>
            <div className="modes" id="modes">
              {p.ethos.modes.map((m: string) => (
                <button key={m} data-m={m} className={m === ethosMode ? "on" : ""} onClick={() => setEthosMode(m)}>{m}</button>
              ))}
            </div>
            <p className="settings-note">Default: {p.ethos.default}. Current: {ethosMode}. Registry entries never grant authority.</p>
          </section>

          <section className="settings-section">
            <div className="settings-section-head"><h2>Accessibility</h2><span>AA baseline</span></div>
            <div className="settings-controls">
              <button aria-pressed={a11y.hc} onClick={onToggleContrast}>High contrast</button>
              <button aria-pressed={a11y.motion} onClick={onToggleMotion}>Reduce motion</button>
              <button onClick={() => onScale(-1)} aria-label="Decrease text size">A−</button>
              <span>{Math.round(design.scale * 100)}%</span>
              <button onClick={() => onScale(1)} aria-label="Increase text size">A+</button>
            </div>
            <div className="settings-facts">
              <span>Focus ring <b>{p.accessibility.focusRingPx}px</b></span>
              <span>Min target <b>{p.accessibility.minimumTargetPx}px</b></span>
              <span>Target <b>{a11y.hc ? p.accessibility.enhancedTarget : p.accessibility.target}</b></span>
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-section-head"><h2>Workspace</h2><span>Research & memory</span></div>
            <div className="settings-links">
              <button onClick={onOpenAgent}>Open research agent</button>
              <button onClick={onOpenHistory}>Open history</button>
              <button onClick={onOpenDesign}>Design tokens</button>
            </div>
            <div className="settings-facts">
              <span>Notes <b>{noteCount}</b></span>
              <span>History <b>{historyCount}</b></span>
              <span>Bookmarks <b>{bookmarkCount}</b></span>
            </div>
          </section>
        </div>
      )}

      {tab === "search" && (
        <div className="settings-sections">
          <section className="settings-section">
            <div className="settings-section-head"><h2>Search provider</h2><span>Used by the omnibox</span></div>
            <div className="settings-controls">
              {PROVIDERS.map((id) => (
                <button key={id} aria-pressed={provider === id} onClick={() => onProvider(id)}>{PROVIDER_LABELS[id]}</button>
              ))}
            </div>
            <p className="settings-note">The chosen provider is tried first, with the remaining providers as fallbacks.</p>
          </section>
          <section className="settings-section">
            <div className="settings-section-head"><h2>Result layout</h2><span>Also in the bottom toolbar</span></div>
            <div className="settings-controls settings-layouts">
              {SEARCH_LAYOUTS.map((option) => (
                <button key={option.id} aria-pressed={layout === option.id} onClick={() => onLayout(option.id)} title={option.hint}>
                  {option.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === "privacy" && (
        <div className="settings-sections">
          <section className="settings-section">
            <div className="settings-section-head"><h2>Local data</h2><span>Browser storage only</span></div>
            <p className="settings-note">Notes, history, bookmarks, memories and settings stay in this browser. No account sync.</p>
            <div className="settings-facts">
              <span>History <b>{historyCount} entries</b></span>
              <span>Bookmarks <b>{bookmarkCount} saved</b></span>
              <span>Notes <b>{noteCount} saved</b></span>
            </div>
            <div className="settings-actions">
              <button onClick={onClearHistory}>Clear history</button>
              <button onClick={onResetBookmarks}>Reset bookmarks to registry</button>
            </div>
          </section>
        </div>
      )}

      {tab === "advanced" && (
        <div className="settings-sections">
          <section className="settings-section">
            <div className="settings-section-head"><h2>Grants</h2><span>Authority</span></div>
            <table className="tbl">
              <thead><tr><th>Subject</th><th>Capability</th><th>Scope</th><th>State</th></tr></thead>
              <tbody>
                <tr><td>Agent</td><td>tool.call</td><td>workspace</td><td className="hl">granted</td></tr>
                <tr><td>Canvas</td><td>graph.run</td><td>workspace</td><td className="hl">approval</td></tr>
                <tr><td>Extensions</td><td>ui.adapt</td><td>surfaces</td><td className="fn">grant required</td></tr>
              </tbody>
            </table>
          </section>
          <section className="settings-section">
            <div className="settings-section-head"><h2>Resource limits</h2><span>Agent runs</span></div>
            <div className="settings-facts settings-grid-facts">
              <span>Nodes / run <b>{p.limits.nodesPerRun}</b></span>
              <span>Depth <b>{p.limits.maxDepth}</b></span>
              <span>Concurrency <b>{p.limits.concurrentCallsPerNode} / node</b></span>
              <span>Wall clock <b>{p.limits.wallClockMinutes} min</b></span>
              <span>Memory <b>{p.limits.memoryMb} MB</b></span>
              <span>Tokens <b>{p.limits.tokensPerRun.toLocaleString()}</b></span>
            </div>
          </section>
          <section className="settings-section">
            <div className="settings-section-head"><h2>Motion</h2><span>Signature</span></div>
            <div className="settings-facts">
              <span>Signature <b>{p.motion.signature}</b></span>
              <span>Spring <b>{p.motion.springPadding.restPx}px / {p.motion.springPadding.expandedPx}px</b></span>
              <span>Duration <b>{p.motion.springPadding.durationMs}ms</b></span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

interface ExtEntity {
  id: string;
  label: string;
  group: string;
  icon: string;
  meta: string[];
  permissions: string[];
  kind: string;
  remove?: () => void;
}

export function ExtensionsView({ regTab, setRegTab, grants, onSetGrant, onGrantCapability, manifests, onAddManifest, onRemoveManifest, macros, onRemoveMacro, onRunPlugin }: {
  regTab: string;
  setRegTab: (t: string) => void;
  grants: Grant[];
  onSetGrant: (subject: string, capability: string, mode: GrantMode) => void;
  onGrantCapability: (subject: string, capability: string) => void;
  manifests: PluginManifest[];
  onAddManifest: (raw: string) => string;
  onRemoveManifest: (id: string) => void;
  macros: Macro[];
  onRemoveMacro: (id: string) => void;
  onRunPlugin?: (item: MenuItem) => void;
}) {
  const [raw, setRaw] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"table" | "cards">("table");
  const [groupBy, setGroupBy] = useState<"group" | "type" | "permission">("group");
  const [groupFilter, setGroupFilter] = useState("all");
  const tabs = ["modules", "nodes", "tools", "commands", "menus"] as const;
  const isMenus = regTab === "menus";

  const entities = useMemo<ExtEntity[]>(() => {
    if (regTab === "modules") {
      return Object.entries(REG.surfaces).map(([id, s]) => ({
        id, label: s.label, group: s.group || "Modules", icon: s.icon || "grid",
        meta: [s.placement || "surface", s.key || "", (s.capabilities || []).join(", ")].filter(Boolean),
        permissions: s.permissions || [], kind: "module",
      }));
    }
    if (regTab === "nodes") {
      return Object.entries(REG.nodes).map(([id, n]) => ({
        id, label: n.label, group: n.family || "Nodes", icon: "box",
        meta: [n.family, `in: ${(n.ports?.in || []).join(", ") || "none"}`, `out: ${(n.ports?.out || []).join(", ") || "none"}`],
        permissions: (n as { permissions?: string[] }).permissions || [], kind: "node",
      }));
    }
    if (regTab === "tools") {
      return Object.entries(REG.tools).map(([id, t]) => ({
        id, label: t.label, group: "Tools", icon: "wrench",
        meta: [t.default ? "default" : "optional", (t as { description?: string }).description || ""],
        permissions: t.permissions || [], kind: "tool",
      }));
    }
    if (regTab === "commands") {
      return Object.entries(REG.commands).map(([id, c]) => ({
        id, label: c.label, group: "Commands", icon: "command",
        meta: [c.key || "no shortcut", c.surface || ""].filter(Boolean),
        permissions: [], kind: "command",
      }));
    }
    return manifests.map((m) => ({
      id: m.id, label: m.name, group: "Plugins", icon: "grid",
      meta: [`v${m.version}`, `${m.items.length} items`, ...m.items.map((i) => i.label).slice(0, 3)],
      permissions: m.items.map((i) => i.capability || "").filter(Boolean),
      kind: "plugin",
      remove: () => onRemoveManifest(m.id),
    }));
  }, [regTab, manifests, onRemoveManifest]);

  const groups = useMemo(() => [...new Set(entities.map((e) => e.group))].sort(), [entities]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entities.filter((e) => {
      if (groupFilter !== "all" && e.group !== groupFilter) return false;
      if (!q) return true;
      return [e.id, e.label, e.group, ...e.meta, ...e.permissions].some((v) => v.toLowerCase().includes(q));
    });
  }, [entities, query, groupFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, ExtEntity[]>();
    for (const entity of filtered) {
      const key = groupBy === "group" ? entity.group : groupBy === "type" ? entity.kind : entity.permissions[0] || "No permission";
      (map.get(key) || map.set(key, []).get(key)!).push(entity);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered, groupBy]);

  const counts: Record<string, number> = {
    modules: Object.keys(REG.surfaces).length,
    nodes: Object.keys(REG.nodes).length,
    tools: Object.keys(REG.tools).length,
    commands: Object.keys(REG.commands).length,
    menus: manifests.length,
  };

  function addManifest() {
    const result = onAddManifest(raw);
    const ok = !result.toLowerCase().startsWith("error");
    setMsg(result); setErr(!ok);
    if (ok) setRaw("");
  }

  return (
    <div className="extensions">
      <header className="ext-head">
        <div>
          <span className="cap">Registry</span>
          <h1>Extensions</h1>
          <p>Modules, nodes, tools, commands and plugin menus. Manifests declare intent; Ethos grants authority.</p>
        </div>
      </header>

      <div className="ext-tabs" role="tablist" aria-label="Extension type">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={regTab === t} data-t={t} onClick={() => { setRegTab(t); setGroupFilter("all"); setQuery(""); }}>
            {t} <span>{counts[t]}</span>
          </button>
        ))}
      </div>

      <div className="ext-toolbar">
        <label className="ext-filter">
          <Icon name="search" />
          <input aria-label="Filter extensions" placeholder="Filter by id, label, group or permission..." value={query}
            onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select aria-label="Filter extension group" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
          <option value="all">All groups</option>
          {groups.map((group) => <option key={group} value={group}>{group}</option>)}
        </select>
        <select aria-label="Group extensions by" value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}>
          <option value="group">Group by group</option>
          <option value="type">Group by type</option>
          <option value="permission">Group by permission</option>
        </select>
        <div className="ext-view" role="group" aria-label="Extension view">
          <button aria-pressed={view === "table"} onClick={() => setView("table")}>Table</button>
          <button aria-pressed={view === "cards"} onClick={() => setView("cards")}>Cards</button>
        </div>
        <span className="ext-count">{filtered.length} entries</span>
      </div>

      {isMenus && (
        <section className="ext-add">
          <div className="ext-add-head">
            <h2>Add plugin manifest</h2>
            <span>{manifests.length} registered</span>
          </div>
          <textarea aria-label="Plugin manifest JSON" value={raw} onChange={(e) => setRaw(e.target.value)}
            placeholder={'{"id":"demo.menu","name":"Demo","menus":[{"label":"Translate selection","capability":"text.translate","action":{"id":"translate"}}]}'} />
          <div className="ext-row">
            <button className="primary" onClick={addManifest}>Validate &amp; add</button>
            <span className={"ext-msg" + (err ? " err" : "")}>{msg}</span>
          </div>
        </section>
      )}

      {grouped.length === 0 && <div className="ext-empty">No entries match this filter.</div>}
      <div className="ext-groups">
        {grouped.map(([group, items]) => (
          <section className="ext-group" key={group}>
            <header className="ext-group-head">
              <h2>{group}</h2>
              <span>{items.length}</span>
            </header>
            {view === "table" ? (
              <div className="ext-table-wrap">
                <table className="ext-table">
                  <thead><tr><th>ID</th><th>Label</th><th>Group</th><th>Details</th><th>Permissions</th><th /></tr></thead>
                  <tbody>
                    {items.map((entity) => (
                      <tr key={entity.id}>
                        <td><code>{entity.id}</code></td>
                        <td><Icon name={entity.icon} /> {entity.label}</td>
                        <td className="mut">{entity.group}</td>
                        <td className="mut">{entity.meta.join(" · ")}</td>
                        <td>{entity.permissions.length ? entity.permissions.map((p) => <span className="ext-perm" key={p}>{p}</span>) : <span className="mut">none</span>}</td>
                        <td>{entity.remove && <button className="ext-remove" onClick={entity.remove}>Remove</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="ext-card-grid">
                {items.map((entity) => (
                  <article className="ext-card" key={entity.id}>
                    <div className="ext-card-head">
                      <span className="ext-card-icon"><Icon name={entity.icon} /></span>
                      <div><h3>{entity.label}</h3><code>{entity.id}</code></div>
                      {entity.remove && <button className="ext-remove" onClick={entity.remove}>Remove</button>}
                    </div>
                    <div className="ext-card-meta">{entity.meta.map((meta, i) => <span key={i}>{meta}</span>)}</div>
                    {entity.permissions.length > 0 && (
                      <div className="ext-card-perms">{entity.permissions.map((p) => <span className="ext-perm" key={p}>{p}</span>)}</div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {isMenus && manifests.length > 0 && (
        <section className="ext-permissions">
          <div className="ext-add-head"><h2>Plugin permissions</h2><span>Ethos authority</span></div>
          {manifests.map((m) => (
            <div className="ext-perm-block" key={m.id}>
              <div className="ext-row"><b>{m.name}</b><code>{m.id}</code><span className="mut">v{m.version}</span></div>
              <table className="ext-table">
                <thead><tr><th>Item</th><th>Declared action</th><th>Required capability</th><th>Authority</th><th /></tr></thead>
                <tbody>{m.items.map((it) => {
                  const grant = grants.find((g) => g.capability === it.capability);
                  return <tr key={it.id}>
                    <td>{it.label}</td>
                    <td className="mut">{it.action ? `${it.action.type}: ${it.action.value}` : "none"}</td>
                    <td className="fn">{it.capability}</td>
                    <td>{grant ? (
                      <select aria-label={"Authority for " + it.label} value={grant.mode}
                        onChange={(e) => onSetGrant(grant.subject, it.capability || "", e.target.value as GrantMode)}>
                        <option value="granted">granted</option><option value="approval">approval</option><option value="denied">denied</option>
                      </select>
                    ) : (
                      <button onClick={() => onGrantCapability(m.name, it.capability || "")}>Grant</button>
                    )}</td>
                    <td><button className="ext-run" onClick={() => onRunPlugin?.(it)} disabled={!onRunPlugin || !grant || grant.mode === "denied"}>Run</button></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          ))}
        </section>
      )}

      {isMenus && (
        <div className="ext-bottom-grid">
          <section className="ext-section">
            <div className="ext-add-head"><h2>Ethos grants</h2><span>{grants.length}</span></div>
            <table className="ext-table">
              <thead><tr><th>Subject</th><th>Capability</th><th>Scope</th><th>Mode</th></tr></thead>
              <tbody>{grants.map((g) => (
                <tr key={g.id}>
                  <td>{g.subject}</td><td className="fn">{g.capability}</td><td className="mut">{g.scope}</td>
                  <td><select aria-label={"Grant " + g.capability} value={g.mode}
                    onChange={(e) => onSetGrant(g.subject, g.capability, e.target.value as GrantMode)}>
                    <option value="granted">granted</option><option value="approval">approval</option><option value="denied">denied</option>
                  </select></td>
                </tr>
              ))}</tbody>
            </table>
          </section>
          <section className="ext-section">
            <div className="ext-add-head"><h2>Recorded macros</h2><span>{macros.length}</span></div>
            {macros.length === 0
              ? <p className="ext-empty-small">None yet — use “Start macro recording” in the context menu.</p>
              : <div className="edge-list">{macros.map((m) => (
                <div key={m.id}><b>{m.label}</b><span className="mut">{m.steps.join(" → ")}</span>
                  <button aria-label={"Remove " + m.label} onClick={() => onRemoveMacro(m.id)}>×</button></div>
              ))}</div>}
          </section>
        </div>
      )}
    </div>
  );
}

export function SideBookmarksView({ bookmarks, onOpen, onRemove }: {
  bookmarks: Bookmark[];
  onOpen: (bookmark: Bookmark) => void;
  onRemove: (url: string) => void;
}) {
  return (
    <div className="browselist">
      <h3>Bookmarks</h3>
      {bookmarks.length === 0 && <div className="sp-empty">No bookmarks yet — star a page or open a saved link.</div>}
      {bookmarks.map((b) => (
        <div className="sp-item sp-bookmark" key={b.id}>
          <button className="sp-open" onClick={() => onOpen(b)} title={b.url}>
            <Icon name={b.icon} /><span>{b.label}</span>
          </button>
          <button className="sp-remove" aria-label={"Remove " + b.label} onClick={() => onRemove(b.url)}><Icon name="close" /></button>
        </div>
      ))}
    </div>
  );
}

export function SideDownloadsView({ onOpen }: { onOpen?: (path: string, url?: string) => void } = {}) {
  const [items, setItems] = useState<DownloadRecord[]>(() => loadDownloads());
  useEffect(() => {
    const refresh = () => setItems(loadDownloads());
    window.addEventListener("topos:downloads-changed", refresh);
    return () => window.removeEventListener("topos:downloads-changed", refresh);
  }, []);
  return (
    <div className="browselist downloads-list">
      <div className="downloads-head">
        <h3>Downloads</h3>
        {items.length > 0 && <button className="downloads-clear" onClick={() => setItems(clearDownloads())}>Clear</button>}
      </div>
      {items.length === 0 && <div className="sp-empty">No downloads yet. Files opened through the desktop bridge will appear here.</div>}
      {items.map((item) => (
        <div className="sp-item download-item" key={item.id}>
          <button className="sp-open" onClick={() => onOpen?.(item.path, item.url)} title={item.path}>
            <Icon name={item.kind === "web" ? "globe" : "filetext"} />
            <span className="download-meta">
              <span>{item.name}</span>
              <em>{item.action} · {formatDownloadTime(item.time)}</em>
            </span>
          </button>
          <button className="sp-remove" aria-label={"Remove " + item.name} onClick={() => setItems(removeDownload(item.id))}>
            <Icon name="close" />
          </button>
        </div>
      ))}
    </div>
  );
}
