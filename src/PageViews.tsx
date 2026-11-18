import Icon from "./Icon";
import { REG, urlFor, labelFor } from "./lib/design";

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

export function ExtensionsView({ regTab, setRegTab }: { regTab: string; setRegTab: (t: string) => void }) {
  const tabs = ["modules", "nodes", "tools", "models", "adapters"];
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
