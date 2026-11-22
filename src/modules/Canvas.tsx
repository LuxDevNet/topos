import { useEffect, useRef, useState } from "react";
import type { CanvasEdge, CanvasGraph, CanvasNode, NodeKind, RunEvent } from "../lib/types";
import { loadGraph, saveGraph } from "../lib/graph";
import { runGraph } from "../lib/engine";

const KINDS: NodeKind[] = ["input", "search", "code", "note", "llm", "output"];

export default function Canvas() {
  const [graph, setGraph] = useState<CanvasGraph>(() => loadGraph());
  const [selected, setSelected] = useState<string | null>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => { saveGraph(graph); }, [graph]);

  // Selection actions from the context menu arrive as a custom event.
  useEffect(() => {
    function onAdd(e: Event) {
      const text = String((e as CustomEvent<{ text?: string }>).detail?.text || "").trim();
      if (!text) return;
      const id = `n${Date.now()}`;
      setGraph((g) => ({
        ...g,
        nodes: [...g.nodes, {
          id, kind: "note", label: text.slice(0, 42),
          x: 80 + (g.nodes.length % 5) * 40, y: 80 + (g.nodes.length % 5) * 40,
          value: text,
        }],
      }));
      setSelected(id);
    }
    window.addEventListener("topos:canvas-add", onAdd);
    return () => window.removeEventListener("topos:canvas-add", onAdd);
  }, []);

  function addNode(kind: NodeKind) {
    const id = `n${Date.now()}`;
    const n: CanvasNode = { id, kind, label: kind, x: 80 + (graph.nodes.length % 5) * 40, y: 80 + (graph.nodes.length % 5) * 40, value: "" };
    setGraph((g) => ({ ...g, nodes: [...g.nodes, n] }));
    setSelected(id);
  }

  function updateNode(id: string, patch: Partial<CanvasNode>) {
    setGraph((g) => ({ ...g, nodes: g.nodes.map((n) => n.id === id ? { ...n, ...patch } : n) }));
  }

  function deleteNode(id: string) {
    setGraph((g) => ({
      nodes: g.nodes.filter((n) => n.id !== id),
      edges: g.edges.filter((e) => e.from !== id && e.to !== id),
    }));
    setSelected(null);
  }

  function connect(to: string) {
    if (!connectFrom || connectFrom === to) { setConnectFrom(null); return; }
    const edge: CanvasEdge = { id: `e${Date.now()}`, from: connectFrom, to };
    setGraph((g) => ({ ...g, edges: [...g.edges, edge] }));
    setConnectFrom(null);
  }

  function onPointerDown(e: React.PointerEvent, n: CanvasNode) {
    e.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    drag.current = { id: n.id, dx: (e.clientX - rect.left) / zoom - n.x, dy: (e.clientY - rect.top) / zoom - n.y };
    setSelected(n.id);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom - drag.current.dx;
    const y = (e.clientY - rect.top) / zoom - drag.current.dy;
    updateNode(drag.current.id, { x, y });
  }
  function onPointerUp() { drag.current = null; }

  async function run() {
    setRunning(true); setEvents([]);
    try {
      await runGraph(graph, {}, (e) => setEvents((prev) => [...prev, e]));
    } finally {
      setRunning(false);
    }
  }

  const sel = graph.nodes.find((n) => n.id === selected);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  return (
    <div className="module canvas-module">
      <div className="bar">
        {KINDS.map((k) => <button key={k} onClick={() => addNode(k)}>+ {k}</button>)}
        <button className="primary" onClick={run} disabled={running}>{running ? "Running..." : "Run"}</button>
        <span className="hint">drag nodes · click ● then a node to connect</span>
        <button onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))}>−</button>
        <span className="zoom">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(2, z + 0.1))}>+</button>
      </div>
      <div className="canvas-body">
        <div
          className="canvas"
          ref={canvasRef}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerDown={() => setConnectFrom(null)}
        >
          <div className="canvas-inner" style={{ transform: `scale(${zoom})` }}>
            <svg className="edges">
              {graph.edges.map((e) => {
                const a = byId.get(e.from), b = byId.get(e.to);
                if (!a || !b) return null;
                const x1 = a.x + 150, y1 = a.y + 22, x2 = b.x, y2 = b.y + 22;
                const d = `M ${x1} ${y1} C ${x1 + 60} ${y1}, ${x2 - 60} ${y2}, ${x2} ${y2}`;
                return <path key={e.id} d={d} stroke="var(--function)" strokeWidth={2} fill="none" />;
              })}
            </svg>
            {graph.nodes.map((n) => (
              <div
                key={n.id}
                className={`node kind-${n.kind}${selected === n.id ? " selected" : ""}`}
                style={{ left: n.x, top: n.y }}
                onPointerDown={(e) => onPointerDown(e, n)}
              >
                <div className="node-head">
                  <span className="node-kind">{n.kind}</span>
                  <button className="port" title="connect from" onPointerDown={(e) => { e.stopPropagation(); setConnectFrom(n.id); }}>●</button>
                </div>
                <div className="node-label" onPointerDown={(e) => { e.stopPropagation(); connect(n.id); }}>{n.label}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="inspector">
          {sel ? (
            <>
              <h3>Node: {sel.kind}</h3>
              <label>Label</label>
              <input value={sel.label} onChange={(e) => updateNode(sel.id, { label: e.target.value })} />
              <label>{sel.kind === "code" ? "JavaScript code" : sel.kind === "search" ? "Query (optional)" : sel.kind === "llm" ? "System prompt" : "Value"}</label>
              <textarea value={sel.value} onChange={(e) => updateNode(sel.id, { value: e.target.value })} placeholder={sel.kind === "code" ? "return input;" : ""} />
              <div className="bar">
                <button onClick={() => deleteNode(sel.id)}>Delete node</button>
                <button onClick={() => setConnectFrom(sel.id)}>Connect →</button>
              </div>
            </>
          ) : <p className="hint">Select a node to edit it.</p>}
          <h3>Edges</h3>
          <div className="edge-list">
            {graph.edges.map((e) => (
              <div key={e.id}>
                {byId.get(e.from)?.label} → {byId.get(e.to)?.label}
                <button onClick={() => setGraph((g) => ({ ...g, edges: g.edges.filter((x) => x.id !== e.id) }))}>×</button>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="runlog">
        {events.map((e, i) => (
          <div key={i} className={`log ${e.status}`}>
            <span>{e.status === "ok" ? "✓" : e.status === "error" ? "✗" : "…"}</span>
            <b>{e.label}</b>
            {e.ms !== undefined && <em>{e.ms}ms</em>}
            {e.output && <pre>{e.output.slice(0, 600)}</pre>}
          </div>
        ))}
      </div>
    </div>
  );
}