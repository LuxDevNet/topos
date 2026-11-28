import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import PageTools from "../PageTools";
import type { CanvasEdge, CanvasGraph, CanvasNode, NodeKind, RunEvent } from "../lib/types";
import { loadGraph, saveGraph } from "../lib/graph";
import { linkCanvasToActiveProject } from "../lib/history";
import { runGraph } from "../lib/engine";

const KINDS: NodeKind[] = ["input", "search", "code", "note", "llm", "output"];
const NODE_W = 150;
const PORT_Y = 22;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3;
const GRID = 24;

interface View {
  x: number;
  y: number;
  zoom: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

let idSeq = 0;
function nextId(prefix: "n" | "e"): string {
  idSeq += 1;
  const random = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${idSeq.toString(36)}`;
  return `${prefix}-${random}`;
}

export default function Canvas() {
  const [graph, setGraph] = useState<CanvasGraph>(() => loadGraph());
  const [selected, setSelected] = useState<string | null>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<View>({ x: 80, y: 60, zoom: 1 });
  const [panning, setPanning] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [showJson, setShowJson] = useState(false);
  const [jsonMode, setJsonMode] = useState<"graph" | "node">("graph");
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const pan = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => { saveGraph(graph); linkCanvasToActiveProject("workspace.canvas"); }, [graph]);

  // Fit the saved graph on first paint once the surface has a real size.
  useEffect(() => { fitView(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function canvasPoint(clientX: number, clientY: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function screenToWorld(clientX: number, clientY: number) {
    const point = canvasPoint(clientX, clientY);
    return { x: (point.x - view.x) / view.zoom, y: (point.y - view.y) / view.zoom };
  }

  // Keep the world point under the cursor fixed while the scale changes.
  function zoomBy(factor: number, clientX: number, clientY: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    setView((current) => {
      const zoom = clamp(current.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      const wx = (px - current.x) / current.zoom;
      const wy = (py - current.y) / current.zoom;
      return { zoom, x: px - wx * zoom, y: py - wy * zoom };
    });
  }

  function zoomCenter(factor: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomBy(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function fitView() {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return;
    if (!graph.nodes.length) { setView({ x: 80, y: 60, zoom: 1 }); return; }
    const minX = Math.min(...graph.nodes.map((n) => n.x)) - 60;
    const minY = Math.min(...graph.nodes.map((n) => n.y)) - 60;
    const maxX = Math.max(...graph.nodes.map((n) => n.x)) + NODE_W + 60;
    const maxY = Math.max(...graph.nodes.map((n) => n.y)) + 120;
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const zoom = clamp(Math.min(rect.width / width, rect.height / height), MIN_ZOOM, 1.2);
    setView({
      zoom,
      x: (rect.width - width * zoom) / 2 - minX * zoom,
      y: (rect.height - height * zoom) / 2 - minY * zoom,
    });
  }

  function resetView() {
    setView({ x: 80, y: 60, zoom: 1 });
  }

  function spawnPoint() {
    const rect = canvasRef.current?.getBoundingClientRect();
    const center = rect
      ? screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
      : { x: 200, y: 150 };
    const offset = (graph.nodes.length % 6) * 24;
    return { x: Math.round(center.x - NODE_W / 2 + offset), y: Math.round(center.y - 30 + offset) };
  }

  // Selection actions from the context menu arrive as a custom event.
  useEffect(() => {
    function onAdd(e: Event) {
      const text = String((e as CustomEvent<{ text?: string }>).detail?.text || "").trim();
      if (!text) return;
      const id = nextId("n");
      const at = spawnPoint();
      setGraph((g) => ({
        ...g,
        nodes: [...g.nodes, {
          id, kind: "note", label: text.slice(0, 42),
          x: at.x, y: at.y,
          value: text,
        }],
      }));
      setSelected(id);
    }
    window.addEventListener("topos:canvas-add", onAdd);
    return () => window.removeEventListener("topos:canvas-add", onAdd);
  }, [view, graph.nodes.length]);

  function addNode(kind: NodeKind) {
    const id = nextId("n");
    const at = spawnPoint();
    const n: CanvasNode = { id, kind, label: kind, x: at.x, y: at.y, value: "" };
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
    const edge: CanvasEdge = { id: nextId("e"), from: connectFrom, to };
    setGraph((g) => ({ ...g, edges: [...g.edges, edge] }));
    setConnectFrom(null);
  }

  function startNodeDrag(e: React.PointerEvent, n: CanvasNode) {
    e.stopPropagation();
    const world = screenToWorld(e.clientX, e.clientY);
    drag.current = { id: n.id, dx: world.x - n.x, dy: world.y - n.y };
    setSelected(n.id);
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  function startPan(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.button !== 1) return;
    setConnectFrom(null);
    setSelected(null);
    const point = canvasPoint(e.clientX, e.clientY);
    pan.current = { startX: point.x, startY: point.y, originX: view.x, originY: view.y };
    setPanning(true);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (pan.current) {
      const point = canvasPoint(e.clientX, e.clientY);
      const start = pan.current;
      setView((current) => ({
        ...current,
        x: start.originX + (point.x - start.startX),
        y: start.originY + (point.y - start.startY),
      }));
      return;
    }
    if (!drag.current) return;
    const world = screenToWorld(e.clientX, e.clientY);
    updateNode(drag.current.id, {
      x: Math.round(world.x - drag.current.dx),
      y: Math.round(world.y - drag.current.dy),
    });
  }

  function endPointer(e: React.PointerEvent) {
    drag.current = null;
    pan.current = null;
    setPanning(false);
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  // A non-passive native wheel listener is required to zoom without scrolling
  // the page. Wheel always zooms around the pointer; drag the background to pan.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      zoomBy(factor, e.clientX, e.clientY);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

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
  const sx = (x: number) => x * view.zoom + view.x;
  const sy = (y: number) => y * view.zoom + view.y;
  const gridSize = Math.max(8, GRID * view.zoom);

  return (
    <div className="module canvas-module">
      <PageTools>
        <div className="bar">
          {KINDS.map((k) => <button key={k} onClick={() => addNode(k)}>+ {k}</button>)}
          <button className="primary" onClick={run} disabled={running}>{running ? "Running..." : "Run"}</button>
          <span className="hint">drag background to pan · wheel to zoom · drag nodes</span>
          <button onClick={() => zoomCenter(1 / 1.15)} aria-label="Zoom out">−</button>
          <span className="zoom">{Math.round(view.zoom * 100)}%</span>
          <button onClick={() => zoomCenter(1.15)} aria-label="Zoom in">+</button>
          <button onClick={fitView}>Fit</button>
          <button onClick={resetView}>100%</button>
          <button aria-pressed={inspectorOpen} onClick={() => setInspectorOpen((v) => !v)}>Inspector</button>
          <button aria-pressed={showJson} onClick={() => { setShowJson((v) => !v); setInspectorOpen(true); }}>JSON</button>
        </div>
      </PageTools>
      <div className={"canvas-body" + (inspectorOpen ? "" : " inspector-closed")}>
        <div
          className={"canvas" + (panning ? " panning" : "")}
          ref={canvasRef}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerDown={startPan}
          style={{
            backgroundImage: "radial-gradient(circle, var(--border-color) 1px, transparent 1px)",
            backgroundSize: `${gridSize}px ${gridSize}px`,
            backgroundPosition: `${view.x}px ${view.y}px`,
          }}
        >
          <svg className="edges" aria-hidden="true">
            {graph.edges.map((e) => {
              const a = byId.get(e.from), b = byId.get(e.to);
              if (!a || !b) return null;
              const x1 = sx(a.x + NODE_W), y1 = sy(a.y + PORT_Y);
              const x2 = sx(b.x), y2 = sy(b.y + PORT_Y);
              const bend = Math.max(24, 60 * view.zoom);
              const d = `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
              return <path key={e.id} d={d} stroke="#4f7cff" strokeWidth={2} fill="none" />;
            })}
          </svg>
          <div className="canvas-world"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
            {graph.nodes.map((n) => (
              <div
                key={n.id}
                data-node-id={n.id}
                className={`node kind-${n.kind}${selected === n.id ? " selected" : ""}`}
                style={{ left: n.x, top: n.y }}
                onPointerDown={(e) => startNodeDrag(e, n)}
              >
                <div className="node-head">
                  <span className="node-kind">{n.kind}</span>
                  <button className="port" title="connect from" onPointerDown={(e) => { e.stopPropagation(); setConnectFrom(n.id); }}>●</button>
                </div>
                <div className="node-label" onPointerDown={(e) => { e.stopPropagation(); connect(n.id); }}>{n.label}</div>
              </div>
            ))}
          </div>
          <div className="canvas-hud" aria-hidden="true">
            <span>{Math.round(view.x)}, {Math.round(view.y)}</span>
            <span>{Math.round(view.zoom * 100)}%</span>
          </div>
        </div>
        {inspectorOpen && (
          <div className="inspector">
            <div className="canvas-inspector-head">
              <span className="cap">{showJson ? (jsonMode === "graph" ? "Graph JSON" : "Node JSON") : "Inspector"}</span>
              {showJson && (
                <div className="bar canvas-json-tabs">
                  <button aria-pressed={jsonMode === "graph"} onClick={() => setJsonMode("graph")}>Graph JSON</button>
                  <button aria-pressed={jsonMode === "node"} onClick={() => setJsonMode("node")} disabled={!sel}>Node JSON</button>
                </div>
              )}
              <button aria-label="Collapse inspector" title="Collapse inspector" onClick={() => setInspectorOpen(false)}><Icon name="close" /></button>
            </div>
            {showJson ? (
              jsonMode === "node" && !sel
                ? <p className="hint">Select a node to view its JSON.</p>
                : <pre className="canvas-json">{JSON.stringify(jsonMode === "node" ? sel : graph, null, 2)}</pre>
            ) : (
              <>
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
              </>
            )}
          </div>
        )}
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
