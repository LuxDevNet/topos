import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatMsg } from "../lib/types";
import { kvGet, kvSet } from "../lib/storage";
import { createTools, loadSchedules, saveSchedules, type Schedule } from "../lib/tools";
import { loadGraph } from "../lib/graph";
import { runGraph } from "../lib/engine";
import { DEFAULT_PERPLEXITY_SYSTEM, runAgent, type AgentResult, type AgentSettings } from "../lib/agent";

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
  const [result, setResult] = useState<AgentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [schedules, setSchedules] = useState<Schedule[]>(() => loadSchedules());

  const tools = useMemo(() => createTools({
    graph: () => loadGraph(),
    runGraph: async () => await runGraph(loadGraph()),
    addSchedule: (s) => { const all = [...loadSchedules(), s]; saveSchedules(all); setSchedules(all); },
  }), []);

  function patch(p: Partial<AgentSettings>) {
    const next = { ...settings, ...p };
    setSettings(next); kvSet("agent", next);
  }

  async function send(override?: string) {
    const q = (override ?? input).trim();
    if (!q) return;
    setInput(""); setBusy(true); setErr(""); setResult(null);
    setHistory((h) => [...h, { role: "user", content: q }]);
    try {
      const r = await runAgent(q, settings, tools, history);
      setResult(r);
      setHistory((h) => [...h, { role: "assistant", content: r.answer }]);
    } catch (e: any) {
      setErr(e?.message || String(e));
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

  return (
    <div className="module agent">
      <div className="bar">
        <b>Research Agent</b>
        <span className="hint">Perplexity-style: search, cite, synthesize</span>
        <button onClick={() => setShowSettings((s) => !s)}>{showSettings ? "Hide settings" : "Settings / tools"}</button>
      </div>
      {showSettings && (
        <div className="agent-settings">
          <div className="settings-grid">
            <label>Base URL<input value={settings.base} onChange={(e) => patch({ base: e.target.value })} /></label>
            <label>API key<input type="password" value={settings.key} onChange={(e) => patch({ key: e.target.value })} /></label>
            <label>Model<input value={settings.model} onChange={(e) => patch({ model: e.target.value })} /></label>
            <label>Max steps<input type="number" min={1} max={12} value={settings.maxSteps} onChange={(e) => patch({ maxSteps: Number(e.target.value) })} /></label>
          </div>
          <label>System prompt<textarea value={settings.system} onChange={(e) => patch({ system: e.target.value })} rows={4} /></label>
          <h4>Default tools</h4>
          <div className="tool-list">
            {tools.map((t) => <span key={t.name} className="tool-chip">{t.name}</span>)}
          </div>
          <h4>Scheduled searches</h4>
          <div className="edge-list">
            {schedules.length === 0 && <span className="hint">none yet — ask the agent to schedule a search</span>}
            {schedules.map((s) => (
              <div key={s.id}>{s.query} <em>{s.cron}</em><button onClick={() => { const all = schedules.filter((x) => x.id !== s.id); saveSchedules(all); setSchedules(all); }}>×</button></div>
            ))}
          </div>
        </div>
      )}
      <div className="chat">
        {history.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>{m.content}</div>
        ))}
        {busy && <div className="msg assistant">researching…</div>}
        {err && <div className="err">{err}</div>}
        {result && !busy && (
          <div className="answer-card">
            <div className="msg assistant answer">{result.answer}</div>
            {result.sources.length > 0 && (
              <div className="sources">
                <h4>Sources</h4>
                {result.sources.map((s, i) => (
                  <div key={i}><b>[{i + 1}]</b> <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a><span className="url">{s.url}</span></div>
                ))}
              </div>
            )}
            {result.steps.length > 0 && (
              <details className="steps"><summary>{result.steps.length} steps</summary>
                {result.steps.map((s, i) => (
                  <div key={i} className="step">
                    {s.kind === "tool" ? <><b>{s.name}</b> <code>{JSON.stringify(s.args)}</code><pre>{String(s.result).slice(0, 500)}</pre></> : <b>answer</b>}
                  </div>
                ))}
              </details>
            )}
            {result.related.length > 0 && (
              <div className="related"><h4>Related</h4>{result.related.map((r, i) => <button key={i} onClick={() => setInput(r)}>{r}</button>)}</div>
            )}
          </div>
        )}
      </div>
      <div className="bar">
        <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="ask anything — the agent will search and cite..." />
        <button onClick={() => void send()} disabled={busy || !settings.key}>{busy ? "..." : "Ask"}</button>
      </div>
    </div>
  );
}