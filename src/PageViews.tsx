import { useState } from "react";
import Icon from "./Icon";
import { REG, urlFor, labelFor } from "./lib/design";
import type { Grant, GrantMode } from "./lib/ethos";
import type { PluginManifest, Macro } from "./lib/menu";

type Navigate = (id: string) => void;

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

export function NewTabView({ recent, onNavigate, onOpenPalette, onSearch }: {
  recent: string[];
  onNavigate: Navigate;
  onOpenPalette: () => void;
  onSearch: (q: string) => void;
}) {
  const frequent = REG.chrome.frequent.map((f) => (
    <button className="sc" key={f.surface} onClick={() => onNavigate(f.surface)} data-navid={f.surface}>
      <span className="sc-ico"><Icon name={REG.surfaces[f.surface]?.icon} /></span>
      <span>{f.label}</span>
    </button>
  ));
  return (
    <div className="nt">
      <div className="nt-brand"><i></i> topos</div>
      <div className="nt-hello">Good to see you, Gabe.</div>
      <div className="nt-sub">A browser for your work. Search once, go anywhere.</div>
      <form className="nt-search" role="search" onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.querySelector("input");
        if (input) onSearch(input.value);
      }}>
        <Icon name="search" />
        <input aria-label="Search or enter address" placeholder={REG.chrome.omniboxPlaceholder} />
        <kbd>Ctrl L</kbd>
      </form>
      <div className="nt-frequent">
        {frequent}
        <button className="sc" onClick={() => onNavigate("workspace.code")}>
          <span className="sc-ico"><Icon name="code" /></span><span>Code</span>
        </button>
        <button className="sc" onClick={onOpenPalette}>
          <span className="sc-ico"><Icon name="grid" /></span><span>All</span>
        </button>
      </div>
      <div className="nt-cards">
        <div className="nt-card">
          <h4>Recently visited</h4>
          {recent.length ? recent.map((id) => (
            <div className="src" key={id}><b>↗</b><span>{labelFor(id)}</span><span className="mut">{urlFor(id)}</span></div>
          )) : <div className="nt-empty">Nothing yet — your trail starts here.</div>}
        </div>
        <div className="nt-card">
          <h4>Why it feels good</h4>
          <div className="nt-tip">
            Signature motion is <b>{REG.delight.signature}</b>: padding springs open when you focus the address
            bar, hover a bookmark, or expand the bottom bar. Built from{" "}
            <b>{REG.delight.patterns.slice(0, 3).join(", ")}</b> patterns. <b>Ctrl K</b> opens everything.
          </div>
        </div>
      </div>
    </div>
  );
}

export function MemoryView() {
  const ladder = ["live instruction", "standing rule", "graduated rule at 3 occurrences", "operational fact", "variance", "absence", "transcript"];
  const counts = [1, 4, 7, 12, 2, 0, 0];
  return (
    <div className="page-narrow">
      <p className="lead">Read only label surface. Topos owns the implementation. Greek names are filesystem aliases only.</p>
      <div className="section-title">Authority ladder</div>
      <div className="panel ladder">
        {ladder.map((r, i) => (
          <div key={r}><span className="rank">{i + 1}</span><span>{r}</span><span style={{ flex: 1 }}></span><span className="mut">{counts[i]} items</span></div>
        ))}
      </div>
      <div className="section-title">Current facts</div>
      <div className="panel">
        <div className="row"><span className="hl">rule</span><span>Secrets stay in auth_env_var.</span></div>
        <div className="row"><span className="fn">fact</span><span>Notes live in browser storage for slice 1.</span></div>
        <div className="row"><span className="mut">variance</span><span>One request for a public release, not promoted.</span></div>
      </div>
    </div>
  );
}

export function SettingsView({ ethosMode, setEthosMode }: {
  ethosMode: string;
  setEthosMode: (m: string) => void;
}) {
  const p = REG.policy;
  return (
    <div className="page-narrow">
      <h1>Settings</h1>
      <p className="lead">Permissions, audit, accessibility, and self-edit review. Registry entries never grant authority.</p>
      <div className="section-title">Permission modes</div>
      <div className="panel">
        <div className="modes" id="modes">
          {p.ethos.modes.map((m: string) => (
            <button key={m} data-m={m} className={m === ethosMode ? "on" : ""} onClick={() => setEthosMode(m)}>{m}</button>
          ))}
        </div>
        <p className="mut" style={{ margin: "8px 0 0" }}>Default: {p.ethos.default}. Current: {ethosMode}.</p>
      </div>
      <div className="section-title">Motion / signature</div>
      <div className="panel">
        <div className="row"><span className="fn">signature</span><span>{p.motion.signature}</span></div>
        <div className="row"><span className="fn">rest / expanded</span><span>{p.motion.springPadding.restPx}px / {p.motion.springPadding.expandedPx}px</span></div>
        <div className="row"><span className="fn">duration</span><span>{p.motion.springPadding.durationMs}ms, spring easing</span></div>
        <div className="row"><span className="mut">reduced motion</span><span>respected</span></div>
      </div>
      <div className="section-title">Accessibility</div>
      <div className="panel">
        <div className="row"><span className="hl">target</span><span>{p.accessibility.target}</span></div>
        <div className="row"><span className="hl">enhanced</span><span>{p.accessibility.enhancedTarget}</span></div>
        <div className="row"><span className="hl">focus ring</span><span>{p.accessibility.focusRingPx}px</span></div>
        <div className="row"><span className="hl">target size</span><span>{p.accessibility.minimumTargetPx}px minimum</span></div>
      </div>
      <div className="section-title">Grants</div>
      <div className="panel">
        <table className="tbl">
          <thead><tr><th>Subject</th><th>Capability</th><th>Scope</th><th>State</th></tr></thead>
          <tbody>
            <tr><td>Agent</td><td>tool.call</td><td>workspace</td><td className="hl">granted</td></tr>
            <tr><td>Canvas</td><td>graph.run</td><td>workspace</td><td className="hl">approval</td></tr>
            <tr><td>Extensions</td><td>ui.adapt</td><td>surfaces</td><td className="fn">grant required</td></tr>
          </tbody>
        </table>
      </div>
      <div className="section-title">Resource limits</div>
      <div className="panel">
        <div className="row"><span className="fn">nodes / run</span><span>{p.limits.nodesPerRun}</span></div>
        <div className="row"><span className="fn">depth</span><span>{p.limits.maxDepth}</span></div>
        <div className="row"><span className="fn">concurrency</span><span>{p.limits.concurrentCallsPerNode} calls / node</span></div>
        <div className="row"><span className="fn">wall clock</span><span>{p.limits.wallClockMinutes} min</span></div>
        <div className="row"><span className="fn">memory</span><span>{p.limits.memoryMb} MB</span></div>
        <div className="row"><span className="fn">tokens</span><span>{p.limits.tokensPerRun.toLocaleString()}</span></div>
        <div className="row"><span className="mut">checkpoint</span><span>{p.limits.checkpoint}</span></div>
      </div>
    </div>
  );
}

export function ExtensionsView({ regTab, setRegTab, grants, onSetGrant, onGrantCapability, manifests, onAddManifest, onRemoveManifest, macros, onRemoveMacro }: {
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
}) {
  const [raw, setRaw] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const tabs = ["modules", "nodes", "tools", "models", "adapters", "menus"];

  if (regTab === "menus") return (
    <div>
      <div className="regtabs">
        {tabs.map((t) => <button key={t} data-t={t} className={t === regTab ? "on" : ""} onClick={() => setRegTab(t)}>{t}</button>)}
      </div>
      <div className="page-narrow">
        <div className="panel">
          <h4>Plugin menus</h4>
          <p className="mut">Manifests declare intent. Ethos grants authority — an item stays hidden until its capability is granted.</p>
          <div className="ext-form">
            <textarea aria-label="Plugin manifest JSON" value={raw} onChange={(e) => setRaw(e.target.value)}
              placeholder={'{"id":"demo.menu","name":"Demo","menus":[{"label":"Translate selection","capability":"text.translate","action":{"id":"translate"}}]}'} />
            <div className="ext-row">
              <button className="primary" onClick={() => {
                const result = onAddManifest(raw);
                const ok = !result.toLowerCase().startsWith("error");
                setMsg(result); setErr(!ok);
                if (ok) setRaw("");
              }}>Validate &amp; add</button>
              <span className={"ext-msg" + (err ? " err" : "")}>{msg}</span>
            </div>
          </div>
        </div>
        {manifests.map((m) => (
          <div className="panel" key={m.id}>
            <div className="ext-row">
              <h4>{m.name}</h4><code>{m.id}</code><span className="mut">v{m.version}</span>
              <button onClick={() => onRemoveManifest(m.id)}>Remove</button>
            </div>
            <table className="tbl">
              <thead><tr><th>Label</th><th>Required capability</th><th>Authority</th></tr></thead>
              <tbody>{m.items.map((it) => {
                const grant = grants.find((g) => g.capability === it.capability);
                return <tr key={it.id}>
                  <td>{it.label}</td><td className="fn">{it.capability}</td>
                  <td>{grant ? (
                    <select aria-label={"Authority for " + it.label} value={grant.mode}
                      onChange={(e) => onSetGrant(grant.subject, it.capability || "", e.target.value as GrantMode)}>
                      <option value="granted">granted</option><option value="approval">approval</option><option value="denied">denied</option>
                    </select>
                  ) : (
                    <button onClick={() => onGrantCapability(m.name, it.capability || "")}>Grant</button>
                  )}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        ))}
        <div className="panel">
          <h4>Ethos grants</h4>
          <table className="tbl">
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
        </div>
        <div className="panel">
          <h4>Recorded macros</h4>
          {macros.length === 0
            ? <p className="mut">None yet — use “Start macro recording” in the context menu.</p>
            : <div className="edge-list">{macros.map((m) => (
              <div key={m.id}><b>{m.label}</b><span className="mut">{m.steps.join(" → ")}</span>
                <button aria-label={"Remove " + m.label} onClick={() => onRemoveMacro(m.id)}>×</button></div>
            ))}</div>}
        </div>
      </div>
    </div>
  );

  return (
    <div>
      <div className="regtabs">
        {tabs.map((t) => <button key={t} data-t={t} className={t === regTab ? "on" : ""} onClick={() => setRegTab(t)}>{t}</button>)}
      </div>
      <div className="page-narrow">
        <div className="panel">
          <h4>{regTab} / {Object.keys(REG.surfaces).length} registered surfaces</h4>
          <table className="tbl">
            <thead><tr><th>Stable id</th><th>Label</th><th>Group</th><th>Permissions</th><th>Validation</th></tr></thead>
            <tbody>
              {Object.entries(REG.surfaces).map(([id, s]) => (
                <tr key={id}>
                  <td className="fn">{id}</td><td>{s.label}</td><td className="mut">{s.group}</td>
                  <td className="mut">{s.permissions.join(", ")}</td><td className="hl">ok</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SideHistoryView({ history }: { history: string[] }) {
  return (
    <div className="browselist">
      <h3>History</h3><div className="cap">This session</div>
      {history.slice().reverse().map((id, i) => (
        <div className="sp-item" key={i}><b>{labelFor(id)}</b><span>{urlFor(id)} / visited</span></div>
      ))}
    </div>
  );
}

export function SideBookmarksView() {
  return (
    <div className="browselist">
      <h3>Bookmarks</h3>
      {REG.chrome.bookmarks.map((b, i) => (
        <div className="sp-item" key={i}><b>{b.label}</b><span>{b.url}</span></div>
      ))}
    </div>
  );
}

export function SideDownloadsView() {
  return (
    <div className="browselist">
      <h3>Downloads</h3>
      <div className="sp-item"><b>Topos-0.1.0-arm64-setup.exe</b><span>1.65 MiB / complete</span></div>
      <div className="sp-item"><b>Topos-0.1.0-arm64.msi</b><span>2.54 MiB / complete</span></div>
    </div>
  );
}
