import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../Icon";
import PageTools from "../PageTools";
import ContextGraph from "../ContextGraph";
import type { ChatMsg } from "../lib/types";
import { kvGet, kvSet, listNotes } from "../lib/storage";
import { loadGraph } from "../lib/graph";
import { createTools, loadSchedules, saveSchedules, type Schedule } from "../lib/tools";
import { runGraph } from "../lib/engine";
import { loadHistory } from "../lib/history";
import { loadBookmarks } from "../lib/bookmarks";
import {
  addMemory, buildBrainGraph, contextDigest, loadContext, loadMemory,
  makeMemory, removeMemory, saveContext, saveMemory, toggleMemoryPin,
  type ContextPrefs, type MemoryFact,
} from "../lib/brain";
import { DEFAULT_PERPLEXITY_SYSTEM, runAgent, type AgentResult, type AgentSettings } from "../lib/agent";
import { ask } from "@tauri-apps/plugin-dialog";

interface Turn { id: string; q: string; result: AgentResult | null; error?: string }

const CONTEXT_ROWS: Array<{ key: keyof ContextPrefs; label: string; icon: string }> = [
  { key: "notes", label: "Notes", icon: "file-text" },
  { key: "canvas", label: "Canvas", icon: "workflow" },
  { key: "history", label: "History", icon: "clock" },
  { key: "bookmarks", label: "Bookmarks", icon: "bookmark" },
  { key: "memory", label: "Memory", icon: "brain" },
];

function loadSettings(): AgentSettings {
  return kvGet<AgentSettings>("agent", {
    base: "https://api.openai.com/v1",
    key: "",
    model: "gpt-4o-mini",
    system: DEFAULT_PERPLEXITY_SYSTEM,
    maxSteps: 6,
  });
}

export default function Agent() {
  const [settings, setSettings] = useState<AgentSettings>(loadSettings);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<ChatMsg[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [schedules, setSchedules] = useState<Schedule[]>(() => loadSchedules());
  const [brainOpen, setBrainOpen] = useState(true);
  const [brainTab, setBrainTab] = useState<"context" | "memory">("context");
  const [memory, setMemory] = useState<MemoryFact[]>(() => loadMemory());
  const [prefs, setPrefs] = useState<ContextPrefs>(() => loadContext());
  const [memoryDraft, setMemoryDraft] = useState("");
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [brainVersion, setBrainVersion] = useState(0);

  const tools = useMemo(() => createTools({
    graph: () => loadGraph(),
    runGraph: async () => await runGraph(loadGraph()),
    addSchedule: (s) => { const all = [...loadSchedules(), s]; saveSchedules(all); setSchedules(all); },
    approveFileAccess: async (tool, args) => {
      try {
        const path = String(args?.path ?? "");
        if (tool === "file_write") {
          const content = typeof args?.content === "string" ? args.content : String(args?.content ?? "");
          const bytes = new TextEncoder().encode(content).length;
          const preview = content.slice(0, 600);
          const truncated = content.length > 600;
          const normalizedPath = path.toLowerCase().replace(/\//g, "\\");
          const isSensitivePath = normalizedPath.includes(".ssh")
            || normalizedPath.includes("authorized_keys")
            || normalizedPath.includes("startup")
            || normalizedPath.includes(".gitconfig")
            || normalizedPath.includes(".env")
            || normalizedPath.includes("package.json")
            || normalizedPath.endsWith(".ps1")
            || normalizedPath.endsWith(".bat")
            || normalizedPath.endsWith(".sh")
            || normalizedPath.includes("appdata\\roaming\\microsoft\\windows\\start menu");
          const warning = isSensitivePath
            ? "\n⚠ Warning: sensitive path — review the content carefully before allowing."
            : "";
          // C1 P2-6: native Tauri dialog via plugin-dialog ask(), NOT
          // window.confirm — page JS cannot monkey-patch ask() (IPC to
          // the OS dialog). Honesty: this dialog shows only the preview
          // below (first 600 chars); truncatedNote states the byte
          // total, and OS dialogs may clip long text — full content is
          // NOT claimed to be shown here. Fail closed on any error
          // (outer catch returns false).
          const truncatedNote = truncated
            ? `\n… (truncated, ${bytes} bytes total; full content length ${content.length} chars)`
            : "";
          return await ask(
            `Allow ${tool} to ${path} (${bytes} bytes)?${warning}\n\nContent preview:\n${preview}${truncatedNote}`,
            { title: "Allow file access?", kind: "warning" },
          );
        }
        return await ask(`Allow ${tool} to ${path}?`, {
          title: "Allow file access?",
          kind: "warning",
        });
      } catch {
        return false;
      }
    },
  }), []);

  const workspace = useMemo(() => ({
    notes: listNotes(),
    graph: loadGraph(),
    history: loadHistory(),
    bookmarks: loadBookmarks(),
  }), [brainVersion, memory, prefs]);

  const brain = useMemo(
    () => buildBrainGraph({ ...workspace, memory, prefs }),
    [workspace, memory, prefs],
  );
  const selected = brain.nodes.find((n) => n.id === selectedNode);

  function patch(p: Partial<AgentSettings>) {
    const next = { ...settings, ...p };
    setSettings(next); kvSet("agent", next);
  }

  function togglePref(key: keyof ContextPrefs) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next); saveContext(next);
  }

  function remember(text: string, source = "answer") {
    const fact = makeMemory(text, crypto.randomUUID(), Date.now(), source);
    const next = addMemory(memory, fact);
    setMemory(next); saveMemory(next);
    setBrainVersion((v) => v + 1);
  }

  function addDraftMemory() {
    if (!memoryDraft.trim()) return;
    const fact = makeMemory(memoryDraft, crypto.randomUUID(), Date.now(), "manual");
    const next = addMemory(memory, fact);
    setMemory(next); saveMemory(next);
    setMemoryDraft("");
    setBrainVersion((v) => v + 1);
  }

  function forget(id: string) {
    const next = removeMemory(memory, id);
    setMemory(next); saveMemory(next);
    setBrainVersion((v) => v + 1);
  }

  function pin(id: string) {
    const next = toggleMemoryPin(memory, id);
    setMemory(next); saveMemory(next);
  }

  function newThread() {
    setHistory([]); setTurns([]); setInput(""); setSelectedNode(null);
  }

  async function send(override?: string) {
    const q = (override ?? input).trim();
    if (!q) return;
    const id = crypto.randomUUID();
    setInput(""); setBusy(true);
    setTurns((t) => [...t, { id, q, result: null }]);
    setHistory((h) => [...h, { role: "user", content: q }]);
    const digest = contextDigest({ ...workspace, memory, prefs });
    const withContext = digest
      ? { ...settings, system: `${settings.system}\n\nLive workspace context (use when relevant):\n${digest}` }
      : settings;
    try {
      const result = await runAgent(q, withContext, tools, history);
      setTurns((t) => t.map((turn) => turn.id === id ? { ...turn, result } : turn));
      setHistory((h) => [...h, { role: "assistant", content: result.answer }]);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setTurns((t) => t.map((turn) => turn.id === id ? { ...turn, error: message } : turn));
    } finally {
      setBusy(false);
    }
  }

  // "Ask agent about selection" from the context menu.
  const sendRef = useRef<(q: string) => void>(() => {});
  sendRef.current = (q: string) => { void send(q); };
  useEffect(() => {
    function onPrompt(e: Event) {
      const text = String((e as CustomEvent<{ text?: string }>).detail?.text || "").trim();
      if (!text) return;
      setInput(text);
      sendRef.current(text);
    }
    window.addEventListener("topos:agent-prompt", onPrompt);
    return () => window.removeEventListener("topos:agent-prompt", onPrompt);
  }, []);

  // Scheduled searches are ticked from the App shell (App.tsx), which stays
  // mounted across navigation; this surface only lists/removes schedules.
  // Removing loads the stored list fresh so a shell-tick update to
  // lastRun/lastResult is not clobbered by this surface's local state.

  const counts: Record<keyof ContextPrefs, number> = {
    notes: workspace.notes.length,
    canvas: workspace.graph.nodes.length,
    history: workspace.history.length,
    bookmarks: workspace.bookmarks.length,
    memory: memory.length,
  };

  return (
    <>
      <PageTools>
        <div className="bar">
          <button onClick={newThread}>New thread</button>
          <button onClick={() => setShowSettings((s) => !s)}>{showSettings ? "Hide settings" : "Settings"}</button>
          <button aria-pressed={brainOpen} onClick={() => setBrainOpen((v) => !v)}>Brain</button>
        </div>
      </PageTools>

      <div className="module agent">
        <div className={"agent-workspace" + (brainOpen ? "" : " brain-closed")}>
          <main className="agent-main">
            {showSettings && (
              <div className="agent-settings">
                <div className="agent-settings-head">
                  <h3>Model &amp; tools</h3>
                  <button className="icon-btn" aria-label="Close settings" onClick={() => setShowSettings(false)}><Icon name="close" /></button>
                </div>
                <div className="settings-grid">
                  <label>Base URL<input value={settings.base} onChange={(e) => patch({ base: e.target.value })} /></label>
                  <label>API key<input type="password" value={settings.key} onChange={(e) => patch({ key: e.target.value })} placeholder="sk-…" /></label>
                  <label>Model<input value={settings.model} onChange={(e) => patch({ model: e.target.value })} /></label>
                  <label>Max steps<input type="number" min={1} max={12} value={settings.maxSteps} onChange={(e) => patch({ maxSteps: Number(e.target.value) })} /></label>
                </div>
                <label>System prompt<textarea value={settings.system} onChange={(e) => patch({ system: e.target.value })} rows={4} /></label>
                <div className="agent-tool-chips">
                  {tools.map((t) => <span key={t.name} className="tool-chip">{t.name}</span>)}
                </div>
                <div className="agent-schedules">
                  <span className="cap">Scheduled searches</span>
                  {schedules.length === 0 && <span className="hint">None yet — ask the agent to schedule a search.</span>}
                  {schedules.map((s) => (
                    <div key={s.id}><b>{s.query}</b><em>{s.cron}</em>
                      <button aria-label={"Remove schedule " + s.query} onClick={() => { const all = loadSchedules().filter((x) => x.id !== s.id); saveSchedules(all); setSchedules(all); }}>×</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!settings.key && (
              <div className="agent-setup">
                <Icon name="settings" />
                <span>Connect a model in Settings.</span>
                <button onClick={() => setShowSettings(true)}>Open settings</button>
              </div>
            )}

            <div className={"agent-thread" + (turns.length === 0 ? " is-empty" : "")}>
              {turns.length === 0 && (
                <div className="agent-hero">
                  <p className="agent-empty-line">Ask a question to start.</p>
                </div>
              )}

              {turns.map((turn) => (
                <article className="agent-turn" key={turn.id}>
                  <div className="agent-question"><Icon name="user" /><span>{turn.q}</span></div>
                  {!turn.result && !turn.error && (
                    <div className="agent-thinking"><i />Searching, reading and synthesizing…</div>
                  )}
                  {turn.error && <div className="agent-error">{turn.error}</div>}
                  {turn.result && (
                    <div className="agent-answer">
                      <div className="agent-answer-head">
                        <span className="cap">Answer</span>
                        <span>{settings.model}</span>
                        <button onClick={() => remember(turn.result!.answer)}><Icon name="brain" /> Remember</button>
                      </div>
                      <div className="agent-answer-text">{turn.result.answer}</div>
                      {turn.result.sources.length > 0 && (
                        <div className="agent-sources">
                          <span className="cap">Sources</span>
                          <div className="agent-source-grid">
                            {turn.result.sources.map((source, i) => (
                              <a key={i} className="agent-source" href={source.url} target="_blank" rel="noreferrer">
                                <b>[{i + 1}]</b>
                                <span>{source.title || source.url}</span>
                                <em>{source.url.replace(/^https?:\/\//, "").split("/")[0]}</em>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                      {turn.result.steps.length > 0 && (
                        <details className="agent-trail">
                          <summary>Research trail · {turn.result.steps.length} steps</summary>
                          <ol>
                            {turn.result.steps.map((step, i) => (
                              <li key={i} className={step.kind}>
                                <b>{step.kind === "tool" ? step.name : "answer"}</b>
                                {step.kind === "tool" && <code>{JSON.stringify(step.args)}</code>}
                                {step.kind === "tool" && <pre>{String(step.result).slice(0, 400)}</pre>}
                              </li>
                            ))}
                          </ol>
                        </details>
                      )}
                      {turn.result.related.length > 0 && (
                        <div className="agent-related">
                          <span className="cap">Related</span>
                          {turn.result.related.map((related, i) => (
                            <button key={i} onClick={() => void send(related)} disabled={busy}>{related}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>

            <div className="agent-composer">
              <Icon name="search" />
              <input value={input} onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !busy && settings.key) void send(); }}
                placeholder="Ask anything — the agent will search, cite and remember" aria-label="Ask the research agent" />
              <button className="primary" onClick={() => void send()} disabled={busy || !settings.key || !input.trim()}>
                {busy ? "Researching…" : "Ask"}
              </button>
            </div>
          </main>

          {brainOpen && (
            <aside className="brain-rail" aria-label="Agent brain">
              <div className="brain-rail-head">
                <Icon name="brain" />
                <b>Brain</b>
                <span>{brain.nodes.length} nodes</span>
                <button className="icon-btn" aria-label="Refresh brain" onClick={() => setBrainVersion((v) => v + 1)}><Icon name="reload" /></button>
              </div>
              <ContextGraph nodes={brain.nodes} links={brain.links} selected={selectedNode} onSelect={setSelectedNode} width={320} height={205} />
              {selected && (
                <div className="brain-selected">
                  <span>{selected.kind}</span><b>{selected.label}</b><em>{selected.meta}</em>
                </div>
              )}
              <div className="brain-tabs" role="tablist" aria-label="Brain sections">
                <button role="tab" aria-selected={brainTab === "context"} onClick={() => setBrainTab("context")}>Context</button>
                <button role="tab" aria-selected={brainTab === "memory"} onClick={() => setBrainTab("memory")}>Memory</button>
              </div>
              {brainTab === "context" ? (
                <div className="brain-context">
                  {CONTEXT_ROWS.map((row) => (
                    <label className="brain-context-row" key={row.key}>
                      <input type="checkbox" aria-label={"Use " + row.label} checked={prefs[row.key]}
                        onChange={() => togglePref(row.key)} />
                      <Icon name={row.icon} />
                      <span>{row.label}</span>
                      <b>{counts[row.key]}</b>
                    </label>
                  ))}
                  <p className="brain-hint">Sources included in the next prompt.</p>
                </div>
              ) : (
                <div className="brain-memory">
                  <div className="brain-memory-add">
                    <input value={memoryDraft} onChange={(e) => setMemoryDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") addDraftMemory(); }}
                      placeholder="Remember a fact…" aria-label="New memory" />
                    <button onClick={addDraftMemory} disabled={!memoryDraft.trim()}>Add</button>
                  </div>
                  {memory.length === 0 && <p className="brain-hint">No memories yet. Ask the agent, then press Remember on an answer.</p>}
                  {memory.map((fact) => (
                    <div className={"brain-memory-item" + (fact.pinned ? " pinned" : "")} key={fact.id}>
                      <button className="brain-pin" aria-pressed={!!fact.pinned} aria-label={fact.pinned ? "Unpin memory" : "Pin memory"} onClick={() => pin(fact.id)}><Icon name="star" /></button>
                      <span>{fact.text}</span>
                      <em>{fact.source}</em>
                      <button className="brain-forget" aria-label="Delete memory" onClick={() => forget(fact.id)}><Icon name="close" /></button>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </>
  );
}
