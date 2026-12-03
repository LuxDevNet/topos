import { useEffect, useMemo, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter,
  keymap, lineNumbers,
} from "@codemirror/view";
import { bracketMatching, indentOnInput, language, syntaxHighlighting } from "@codemirror/language";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { classHighlighter } from "@lezer/highlight";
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

// Syntax support per extension. Language packages are dynamic imports so the
// lezer parsers stay in lazy chunks instead of the main bundle; the
// compartment reconfigures when the load resolves. Plain text (unknown
// extensions) gets no language extension.
const LANGUAGE_LOADERS: Record<string, () => Promise<Extension>> = {
  js: () => import("@codemirror/lang-javascript").then((m) => m.javascript()),
  jsx: () => import("@codemirror/lang-javascript").then((m) => m.javascript({ jsx: true })),
  ts: () => import("@codemirror/lang-javascript").then((m) => m.javascript({ typescript: true })),
  tsx: () => import("@codemirror/lang-javascript").then((m) => m.javascript({ jsx: true, typescript: true })),
  json: () => import("@codemirror/lang-json").then((m) => m.json()),
  md: () => import("@codemirror/lang-markdown").then((m) => m.markdown()),
  css: () => import("@codemirror/lang-css").then((m) => m.css()),
  html: () => import("@codemirror/lang-html").then((m) => m.html()),
  py: () => import("@codemirror/lang-python").then((m) => m.python()),
  rs: () => import("@codemirror/lang-rust").then((m) => m.rust()),
};

function extensionOf(path: string): string {
  return path.split(".").pop()?.toLowerCase() || "";
}

function languageFor(path: string): string {
  return LANGUAGES[extensionOf(path)] || "Plain Text";
}

function languageLoaderFor(path: string): (() => Promise<Extension>) | null {
  return LANGUAGE_LOADERS[extensionOf(path)] ?? null;
}

// Test hook surface: the host element exposes the live EditorView so
// src/modules/Code.test.tsx can drive and introspect CodeMirror in jsdom.
interface EditorHost extends HTMLDivElement { __cmView?: EditorView | null }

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
  const mountRef = useRef<EditorHost | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const minimapRef = useRef<HTMLDivElement>(null);
  const externalSyncRef = useRef(false);
  const languageComp = useRef(new Compartment());
  const activeRef = useRef(active);
  activeRef.current = active;
  const pageSeq = useRef(0);

  const cur = tabs.find((t) => t.path === active);
  const tabName = (tab: Tab) => tab.name || segments(tab.path).pop() || tab.path;
  const hasFile = !!cur;

  function newPage() {
    pageSeq.current += 1;
    const path = `untitled:page-${pageSeq.current}.ts`;
    const name = `Untitled-${pageSeq.current}.ts`;
    setTabs((current) => [...current, { path, name, content: "", dirty: false, isNew: true }]);
    setActive(path);
    setErr("");
    setCursor({ line: 1, col: 1 });
    requestAnimationFrame(() => viewRef.current?.focus());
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
    setTabs((ts) => ts.map((t) => t.path === activeRef.current ? { ...t, content, dirty: true } : t));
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

  // Create the CodeMirror view once the editor area first mounts (a file is
  // open). The view survives tab switches; doc and language sync below.
  useEffect(() => {
    if (!hasFile || viewRef.current) return;
    const mount = mountRef.current;
    if (!mount) return;
    const tab = tabs.find((t) => t.path === active);
    const view = new EditorView({
      state: EditorState.create({
        doc: tab?.content ?? "",
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          bracketMatching(),
          history(),
          drawSelection(),
          EditorState.allowMultipleSelections.of(true),
          indentOnInput(),
          syntaxHighlighting(classHighlighter),
          languageComp.current.of([]),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !externalSyncRef.current && activeRef.current) {
              edit(update.state.doc.toString());
            }
            if (update.docChanged || update.selectionSet) {
              const range = update.state.selection.main;
              const line = update.state.doc.lineAt(range.head);
              setCursor({ line: line.number, col: range.head - line.from + 1 });
            }
          }),
        ],
      }),
      parent: mount,
    });
    viewRef.current = mount.__cmView = view;
    const onScroll = () => {
      if (minimapRef.current) minimapRef.current.scrollTop = view.scrollDOM.scrollTop;
    };
    view.scrollDOM.addEventListener("scroll", onScroll);
    return () => {
      view.scrollDOM.removeEventListener("scroll", onScroll);
      view.destroy();
      viewRef.current = null;
      mount.__cmView = null;
    };
    // Creation reads the current tab through refs-equivalent state at the time
    // the editor area appears; later changes flow through the sync effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFile]);

  // Push external content changes (open, switch, format, save) into the view.
  // Guarded so this programmatic replacement is not re-recorded as an edit.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !cur) return;
    if (view.state.doc.toString() !== cur.content) {
      externalSyncRef.current = true;
      try {
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: cur.content },
          selection: { anchor: 0 },
        });
      } finally {
        externalSyncRef.current = false;
      }
      setCursor({ line: 1, col: 1 });
    }
  }, [cur?.path, cur?.content]);

  // Swap the language compartment when the active file's extension changes.
  // Language support loads lazily; a stale load is cancelled on tab switch.
  // The host records the resolved language through CodeMirror's own state.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    let cancelled = false;
    const loader = languageLoaderFor(cur?.path ?? "");
    if (!loader) {
      view.dispatch({ effects: languageComp.current.reconfigure([]) });
      if (mountRef.current) mountRef.current.dataset.ideLang = "plain";
      return () => { cancelled = true; };
    }
    loader().then((support) => {
      if (cancelled) return;
      view.dispatch({ effects: languageComp.current.reconfigure(support) });
      if (mountRef.current) {
        mountRef.current.dataset.ideLang = view.state.facet(language)?.name || "plain";
      }
    }).catch(() => {
      // Language chunk failed to load; the tab stays plain text.
    });
    return () => { cancelled = true; };
  }, [cur?.path]);

  const lines = useMemo(() => (cur?.content || "").split("\n"), [cur?.content]);
  const languageLabel = active ? languageFor(active) : "Plain Text";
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
          <span className="hint">{err || (cur ? `${languageLabel} · ${cur.dirty ? "unsaved" : "saved"}` : "open and edit code or text files")}</span>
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
            <span className="ide-breadcrumb-lang">{languageLabel}</span>
          </div>

          {cur ? (
            // .work-fill anchors the item-3 fill chain: this area is the flex
            // fill child of .ide-main, so the editor and textarea.ide-mirror
            // take the leftover space (change.polish.w2.one.work.surface.1).
            <div className="ide-editor-area work-fill">
              {/* .ide-gutter is the gutter region wrapper; CodeMirror renders
                  its own line numbers (cm-gutters) inside it. */}
              <div className="ide-gutter">
                <div className="ide-cm-host" ref={mountRef} aria-label={"Edit " + (crumbs[crumbs.length - 1] || "file")} />
              </div>
              {/* Accessibility/test bridge: mirrors the document for keyboard
                  and DOM clients; CodeMirror owns real editing and focus. */}
              <textarea
                className="ide-mirror"
                value={cur.content}
                onChange={(e) => edit(e.target.value)}
                spellCheck={false}
                tabIndex={-1}
                aria-hidden="true"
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
            <span className="ide-status-lang">{languageLabel}</span>
            <span>{cur?.dirty ? "Modified" : "Saved"}</span>
          </div>
        </section>
      </div>
    </>
  );
}
