import { useEffect, useMemo, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import Icon from "../Icon";
import PageTools from "../PageTools";
import { kvGet, kvSet } from "../lib/storage";
import { formatDocument, supportsFormatting } from "../lib/format";
import { recordDownload } from "../lib/downloads";

interface Tab { path: string; content: string; dirty: boolean; name?: string; isNew?: boolean }

const LANGUAGES: Record<string, string> = {
  js: "JavaScript", jsx: "JavaScript React", ts: "TypeScript", tsx: "TypeScript React",
  json: "JSON", md: "Markdown", css: "CSS", html: "HTML", py: "Python", rs: "Rust",
  txt: "Plain Text",
};

function languageFor(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  return LANGUAGES[ext] || "Plain Text";
}

function segments(path: string): string[] {
  return path.split(/[\\/]/).filter(Boolean);
}

function loadRecent(): string[] {
  return kvGet<string[]>("code.recent", []);
}

export default function Code() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const [formatOnSave, setFormatOnSave] = useState<boolean>(() => kvGet("ide.formatOnSave", true));
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLDivElement>(null);
  const pageSeq = useRef(0);

  const cur = tabs.find((t) => t.path === active);
  const tabName = (tab: Tab) => tab.name || segments(tab.path).pop() || tab.path;

  function newPage() {
    pageSeq.current += 1;
    const path = `untitled:page-${pageSeq.current}.ts`;
    const name = `Untitled-${pageSeq.current}.ts`;
    setTabs((current) => [...current, { path, name, content: "", dirty: false, isNew: true }]);
    setActive(path);
    setErr("");
    setCursor({ line: 1, col: 1 });
    requestAnimationFrame(() => editorRef.current?.focus());
  }

  function remember(path: string) {
    if (path.startsWith("untitled:")) return;
    setRecent((previous) => {
      const next = [path, ...previous.filter((p) => p !== path)].slice(0, 12);
      kvSet("code.recent", next);
      return next;
    });
  }

  async function openPath(path: string) {
    try {
      const content = await invoke<string>("read_file", { path });
      setTabs((t) => [...t.filter((x) => x.path !== path), {
        path, content, dirty: false, name: segments(path).pop() || path,
      }]);
      setActive(path);
      setErr("");
      remember(path);
      recordDownload({ path, name: segments(path).pop() || path, kind: "file", action: "open" });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function openFile() {
    const path = await open({ filters: [{ name: "Code / Text", extensions: ["js", "ts", "tsx", "jsx", "json", "md", "txt", "py", "rs", "html", "css"] }] });
    if (!path) return;
    await openPath(String(path));
  }

  function edit(content: string) {
    setTabs((ts) => ts.map((t) => t.path === active ? { ...t, content, dirty: true } : t));
  }

  async function formatCurrent(): Promise<string | null> {
    const tab = tabs.find((t) => t.path === active);
    if (!tab) return null;
    if (!supportsFormatting(tab.path)) {
      setErr("Prettier does not support this file type.");
      return null;
    }
    try {
      const formatted = await formatDocument(tab.path, tab.content);
      setTabs((ts) => ts.map((t) => t.path === active ? { ...t, content: formatted, dirty: t.dirty || formatted !== t.content } : t));
      setErr("");
      return formatted;
    } catch (e) {
      setErr("Prettier: " + (e instanceof Error ? e.message : String(e)));
      return null;
    }
  }

  async function saveFile(saveAs = false) {
    const target = active;
    const tab = tabs.find((t) => t.path === target);
    if (!tab) return;
    let dest = target || "untitled.txt";
    if (saveAs || !target || tab.isNew) {
      const picked = await save({ defaultPath: tab.isNew ? (tab.name || "untitled.txt") : "untitled.txt" });
      if (!picked) return;
      dest = String(picked);
    }
    let content = tab.content;
    if (formatOnSave && supportsFormatting(dest)) {
      try { content = await formatDocument(dest, content); }
      catch (e) { setErr("Prettier: " + (e instanceof Error ? e.message : String(e))); }
    }
    try {
      await invoke("write_file", { path: dest, content });
      setTabs((ts) => ts.map((t) => t.path === target ? {
        ...t, path: dest, name: segments(dest).pop() || dest, content, dirty: false, isNew: false,
      } : t));
      setActive(dest);
      remember(dest);
      recordDownload({ path: dest, name: segments(dest).pop() || dest, kind: "file", action: "save" });
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  function closeTab(path: string) {
    const index = tabs.findIndex((t) => t.path === path);
    const next = tabs.filter((t) => t.path !== path);
    setTabs(next);
    if (active === path) setActive(next[Math.min(index, Math.max(0, next.length - 1))]?.path || null);
  }

  useEffect(() => {
    function onOpenFile(event: Event) {
      const path = (event as CustomEvent<{ path?: string }>).detail?.path;
      if (path) void openPath(path);
    }
    function onNewPage() { kvSet("ide.newPagePending", false); newPage(); }
    window.addEventListener("topos:open-file", onOpenFile);
    window.addEventListener("topos:new-page", onNewPage);
    const pending = kvGet<string | null>("ide.pending", null);
    if (pending) {
      kvSet("ide.pending", null);
      void openPath(pending);
    }
    if (kvGet<boolean>("ide.newPagePending", false)) {
      kvSet("ide.newPagePending", false);
      newPage();
    }
    return () => {
      window.removeEventListener("topos:open-file", onOpenFile);
      window.removeEventListener("topos:new-page", onNewPage);
    };
    // openPath only uses setters and functional updates; the first closure is safe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function trackCursor() {
    const el = editorRef.current;
    if (!el) return;
    const upto = el.value.slice(0, el.selectionStart);
    const lines = upto.split("\n");
    setCursor({ line: lines.length, col: (lines[lines.length - 1]?.length || 0) + 1 });
  }

  function syncScroll() {
    const el = editorRef.current;
    if (!el) return;
    if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
    if (minimapRef.current) minimapRef.current.scrollTop = el.scrollTop;
  }

  const lines = useMemo(() => (cur?.content || "").split("\n"), [cur?.content]);
  const language = active ? languageFor(active) : "Plain Text";
  const crumbs = cur?.isNew ? [tabName(cur)] : active ? segments(active) : [];

  return (
    <>
      <PageTools>
        <div className="bar">
          <button onClick={openFile}>Open file</button>
          <button onClick={newPage} title="Create a new page in the IDE">New page</button>
          <button onClick={() => void saveFile()} disabled={!cur}>Save</button>
          <button onClick={() => void saveFile(true)} disabled={!cur}>Save as</button>
          <button onClick={() => void formatCurrent()} disabled={!cur || !supportsFormatting(cur?.path || "")}>Format</button>
          <label className="ide-format-toggle" title="Run Prettier before every save">
            <input type="checkbox" checked={formatOnSave}
              onChange={(e) => { setFormatOnSave(e.target.checked); kvSet("ide.formatOnSave", e.target.checked); }} />
            Prettier on save
          </label>
          <span className="hint">{err || (cur ? `${language} · ${cur.dirty ? "unsaved" : "saved"}` : "open and edit code or text files")}</span>
        </div>
      </PageTools>

      <div className="ide">
        <nav className="ide-activity" aria-label="Code activity">
          <button className="on" title="Explorer" aria-label="Explorer"><Icon name="file-text" /></button>
          <button title="Search" aria-label="Search code" disabled><Icon name="search" /></button>
          <button title="Settings" aria-label="Code settings" disabled><Icon name="settings" /></button>
        </nav>

        <aside className="ide-explorer" aria-label="File explorer">
          <div className="ide-explorer-head">
            <span>Explorer</span>
            <button className="icon-btn" aria-label="Open file" title="Open file" onClick={openFile}><Icon name="plus" /></button>
          </div>
          <div className="ide-section">Open editors</div>
          {tabs.length === 0 && <div className="ide-empty-small">No open editors</div>}
          {tabs.map((tab) => (
            <button key={tab.path} className={"ide-file" + (tab.path === active ? " on" : "")} onClick={() => setActive(tab.path)}>
              <Icon name="file-text" /><span>{tabName(tab)}</span>{tab.dirty && <i>●</i>}
            </button>
          ))}
          <div className="ide-section">Recent</div>
          {recent.length === 0 && <div className="ide-empty-small">No recent files</div>}
          {recent.map((path) => (
            <button key={path} className="ide-file" title={path} onClick={() => void openPath(path)}>
              <Icon name="file-text" /><span>{segments(path).pop()}</span>
            </button>
          ))}
        </aside>

        <section className="ide-main" aria-label="Editor">
          <div className="ide-tabs" role="tablist" aria-label="Open files">
            {tabs.map((tab) => (
              <div key={tab.path} role="tab" tabIndex={0} aria-selected={tab.path === active}
                className={"ide-tab" + (tab.path === active ? " on" : "")}
                onClick={() => setActive(tab.path)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setActive(tab.path); }}>
                <Icon name="file-text" />
                <span>{tabName(tab)}</span>
                {tab.dirty && <i>●</i>}
                <button className="ide-tab-close" aria-label={"Close " + tabName(tab)} onClick={(e) => { e.stopPropagation(); closeTab(tab.path); }}>
                  <Icon name="close" />
                </button>
              </div>
            ))}
            <span className="ide-tab-fill" />
          </div>

          <div className="ide-breadcrumb">
            {crumbs.length ? crumbs.map((part, i) => (
              <span key={i}>{i > 0 && <b>›</b>}{part}</span>
            )) : <span>No file open</span>}
            <span className="ide-breadcrumb-lang">{language}</span>
          </div>

          {cur ? (
            <div className="ide-editor-area">
              <div className="ide-gutter" ref={gutterRef} aria-hidden="true">
                {lines.map((_, i) => <span key={i}>{i + 1}</span>)}
              </div>
              <textarea
                ref={editorRef}
                className="ide-code"
                value={cur.content}
                onChange={(e) => edit(e.target.value)}
                onSelect={trackCursor}
                onClick={trackCursor}
                onKeyUp={trackCursor}
                onScroll={syncScroll}
                spellCheck={false}
                wrap="off"
                aria-label={"Edit " + (crumbs[crumbs.length - 1] || "file")}
              />
              <div className="ide-minimap" ref={minimapRef} aria-hidden="true">
                {lines.map((line, i) => (
                  <i key={i} style={{ width: `${Math.min(100, 8 + line.length * 1.1)}%` }}
                    className={line.trim().startsWith("//") || line.trim().startsWith("#") ? "comment" : ""} />
                ))}
              </div>
            </div>
          ) : (
            <div className="ide-empty">
              <Icon name="code" />
              <h3>Open a file to start</h3>
              <p>Edit code and text with the desktop bridge. Recent files stay in the explorer.</p>
              <button onClick={openFile}>Open file</button>
              <button onClick={newPage}>New page</button>
            </div>
          )}

          <div className="ide-status">
            <span>Ln {cursor.line}, Col {cursor.col}</span>
            <span>Spaces: 2</span>
            <span>UTF-8</span>
            <span>LF</span>
            <span className="ide-status-lang">{language}</span>
            <span>{cur?.dirty ? "Modified" : "Saved"}</span>
          </div>
        </section>
      </div>
    </>
  );
}
