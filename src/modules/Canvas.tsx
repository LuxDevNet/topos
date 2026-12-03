import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import Icon from "../Icon";
import type { CanvasEdge, CanvasGraph, CanvasNode, NodeKind, RunEvent } from "../lib/types";
import {
  appendTextNode, DEFAULT_GRAPH, loadGraph, newEdgeId, newNodeId, NODE_DEFS, NODE_KINDS, NODE_WIDTH, saveGraph,
} from "../lib/graph";
import { autoLayout } from "../lib/canvasLayout";
import { linkCanvasToActiveProject } from "../lib/history";
import { runGraph } from "../lib/engine";
import { parseVariables, variablesToText } from "../lib/template";
import { kvGet, kvSet } from "../lib/storage";
import ContextMenu from "../ContextMenu";
import type { MenuItem } from "../lib/menu";

const NODE_H = 98;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 2.5;
const GRID = 22;
const STYLE_KEY = "canvas.style.v1";

interface View {
  x: number;
  y: number;
  zoom: number;
}

interface LocalMenu {
  x: number;
  y: number;
  items: MenuItem[];
}

type ControlsState = "tab" | "collapsed" | "expanded";

interface CanvasStyle {
  opacity: number;
  radius: number;
  accent: string;
  controls: ControlsState;
}

const DEFAULT_CANVAS_STYLE: CanvasStyle = { opacity: 1, radius: 10, accent: "", controls: "expanded" };

const KIND_ACCENT: Record<NodeKind, string> = {
  input: "var(--function)",
  search: "var(--highlights)",
  code: "color-mix(in srgb, var(--highlights) 55%, var(--text-muted))",
  note: "color-mix(in srgb, var(--function) 35%, var(--highlights))",
  llm: "var(--highlights)",
  output: "var(--text-muted)",
};

const ACCENT_SWATCHES = [
  { label: "Theme", value: "" },
  { label: "Teal", value: "var(--function)" },
  { label: "Mauve", value: "var(--highlights)" },
  { label: "Danger", value: "var(--danger)" },
  { label: "Muted", value: "var(--text-muted)" },
];

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function nextId(prefix: "n" | "e"): string {
  return prefix === "n" ? newNodeId() : newEdgeId();
}

function loadCanvasStyle(): CanvasStyle {
  const saved = kvGet<Partial<CanvasStyle>>(STYLE_KEY, {});
  const controls = saved.controls === "tab" || saved.controls === "collapsed" || saved.controls === "expanded"
    ? saved.controls
    : DEFAULT_CANVAS_STYLE.controls;
  return {
    opacity: typeof saved.opacity === "number" ? clamp(saved.opacity, 0.2, 1) : DEFAULT_CANVAS_STYLE.opacity,
    radius: typeof saved.radius === "number" ? clamp(saved.radius, 4, 16) : DEFAULT_CANVAS_STYLE.radius,
    accent: typeof saved.accent === "string" ? saved.accent : "",
    controls,
  };
}

function cloneGraph(graph: CanvasGraph): CanvasGraph {
  return JSON.parse(JSON.stringify(graph)) as CanvasGraph;
}

/** Pick the nearest side of a node for a connector, as in the canvas template. */
function anchor(node: CanvasNode, targetX: number, targetY: number) {
  const cx = node.x + NODE_WIDTH / 2;
  const cy = node.y + NODE_H / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? { x: node.x + NODE_WIDTH, y: cy } : { x: node.x, y: cy };
  return dy > 0 ? { x: cx, y: node.y + NODE_H } : { x: cx, y: node.y };
}

function smoothPath(p1: { x: number; y: number }, p2: { x: number; y: number }) {
  const horizontal = Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y);
  if (horizontal) {
    const dx = Math.max(12, Math.min(48, Math.abs(p2.x - p1.x) * 0.5));
    const direction = p2.x >= p1.x ? 1 : -1;
    return `M${p1.x},${p1.y} C${p1.x + dx * direction},${p1.y} ${p2.x - dx * direction},${p2.y} ${p2.x},${p2.y}`;
  }
  const dy = Math.max(12, Math.min(48, Math.abs(p2.y - p1.y) * 0.5));
  const direction = p2.y >= p1.y ? 1 : -1;
  return `M${p1.x},${p1.y} C${p1.x},${p1.y + dy * direction} ${p2.x},${p2.y - dy * direction} ${p2.x},${p2.y}`;
}

export default function Canvas() {
  const [graph, setGraph] = useState<CanvasGraph>(() => loadGraph());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedEdges, setSelectedEdges] = useState<string[]>([]);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [nodeState, setNodeState] = useState<Record<string, RunEvent["status"]>>({});
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<View>({ x: 80, y: 60, zoom: 1 });
  const [panning, setPanning] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [showJson, setShowJson] = useState(false);
  const [jsonMode, setJsonMode] = useState<"graph" | "node">("graph");
  const [canvasStyle, setCanvasStyle] = useState<CanvasStyle>(() => loadCanvasStyle());
  const style = canvasStyle;
  const setStyle = setCanvasStyle;
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState("");
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [menu, setMenu] = useState<LocalMenu | null>(null);
  const drag = useRef<{ ids: string[]; start: { x: number; y: number }; origins: Record<string, { x: number; y: number }> } | null>(null);
  const pan = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const undoStack = useRef<CanvasGraph[]>([]);
  const redoStack = useRef<CanvasGraph[]>([]);

  useEffect(() => { saveGraph(graph); linkCanvasToActiveProject("workspace.canvas"); }, [graph]);
  useEffect(() => { kvSet(STYLE_KEY, canvasStyle); }, [canvasStyle]);
  useEffect(() => { fitView(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedId = selectedIds[0] || null;
  const sel = graph.nodes.find((n) => n.id === selectedId);
  const selectedEdge = graph.edges.find((edge) => edge.id === selectedEdges[0]);

  function commit(next: CanvasGraph) {
    undoStack.current = [...undoStack.current.slice(-49), graph];
    redoStack.current = [];
    setGraph(next);
  }

  function undo() {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current = [...redoStack.current, graph];
    setGraph(previous);
    setSelectedIds([]);
    setSelectedEdges([]);
  }

  function redo() {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current = [...undoStack.current, graph];
    setGraph(next);
    setSelectedIds([]);
    setSelectedEdges([]);
  }

  function canvasPoint(clientX: number, clientY: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function screenToWorld(clientX: number, clientY: number) {
    const point = canvasPoint(clientX, clientY);
    return { x: (point.x - view.x) / view.zoom, y: (point.y - view.y) / view.zoom };
  }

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

  function setZoomPercent(percent: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = rect.width / 2;
    const py = rect.height / 2;
    setView((current) => {
      const zoom = clamp(percent / 100, MIN_ZOOM, MAX_ZOOM);
      const wx = (px - current.x) / current.zoom;
      const wy = (py - current.y) / current.zoom;
      return { zoom, x: px - wx * zoom, y: py - wy * zoom };
    });
  }

  function fitView() {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return;
    if (!graph.nodes.length) { setView({ x: 80, y: 60, zoom: 1 }); return; }
    const minX = Math.min(...graph.nodes.map((n) => n.x)) - 60;
    const minY = Math.min(...graph.nodes.map((n) => n.y)) - 60;
    const maxX = Math.max(...graph.nodes.map((n) => n.x)) + NODE_WIDTH + 60;
    const maxY = Math.max(...graph.nodes.map((n) => n.y)) + NODE_H + 60;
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

  function spawnPoint(offsetIndex = graph.nodes.length) {
    const rect = canvasRef.current?.getBoundingClientRect();
    const center = rect
      ? screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
      : { x: 200, y: 150 };
    const offset = (offsetIndex % 6) * 26;
    return { x: Math.round(center.x - NODE_WIDTH / 2 + offset), y: Math.round(center.y - NODE_H / 2 + offset) };
  }

  // Items added by the shell (selection context menu, palette) arrive as nodes
  // that are already persisted; merge them without losing local edits.
  useEffect(() => {
    function onNode(e: Event) {
      const node = (e as CustomEvent<CanvasNode>).detail;
      if (!node || typeof node.id !== "string") return;
      setGraph((current) => current.nodes.some((n) => n.id === node.id)
        ? { ...current, nodes: current.nodes.map((n) => n.id === node.id ? node : n) }
        : { ...current, nodes: [...current.nodes, node] });
      setSelectedIds([node.id]);
      setSelectedEdges([]);
    }
    function onLegacyAdd(e: Event) {
      const text = String((e as CustomEvent<{ text?: string }>).detail?.text || "").trim();
      if (!text) return;
      const node = appendTextNode(text, "note");
      setGraph(loadGraph());
      setSelectedIds([node.id]);
      setSelectedEdges([]);
    }
    window.addEventListener("topos:canvas-node", onNode);
    window.addEventListener("topos:canvas-add", onLegacyAdd);
    return () => {
      window.removeEventListener("topos:canvas-node", onNode);
      window.removeEventListener("topos:canvas-add", onLegacyAdd);
    };
  }, []);

  function addNode(kind: NodeKind, at?: { x: number; y: number }) {
    const id = nextId("n");
    const def = NODE_DEFS[kind];
    const point = spawnPoint();
    const node: CanvasNode = {
      id,
      kind,
      label: def.label,
      x: at?.x ?? point.x,
      y: at?.y ?? point.y,
      value: "",
      ...(kind === "llm" ? { prompt: "{{input}}", variables: {} } : {}),
    };
    commit({ ...graph, nodes: [...graph.nodes, node] });
    setSelectedIds([id]);
    setSelectedEdges([]);
  }

  function resetGraph() {
    commit(cloneGraph(DEFAULT_GRAPH));
    setSelectedIds([]);
    setSelectedEdges([]);
    setEditingId(null);
    setNodeState({});
    requestAnimationFrame(fitView);
  }

  function deleteSelected() {
    const nodeIds = new Set(selectedIds);
    const edgeIds = new Set(selectedEdges);
    if (!nodeIds.size && !edgeIds.size) return;
    commit({
      nodes: graph.nodes.filter((n) => !nodeIds.has(n.id)),
      edges: graph.edges.filter((edge) => !edgeIds.has(edge.id) && !nodeIds.has(edge.from) && !nodeIds.has(edge.to)),
    });
    setSelectedIds([]);
    setSelectedEdges([]);
    setEditingId(null);
  }

  function updateNode(id: string, patch: Partial<CanvasNode>) {
    setGraph((g) => ({ ...g, nodes: g.nodes.map((n) => n.id === id ? { ...n, ...patch } : n) }));
  }

  function updateEdge(id: string, patch: Partial<CanvasEdge>) {
    setGraph((g) => ({ ...g, edges: g.edges.map((edge) => edge.id === id ? { ...edge, ...patch } : edge) }));
  }

  function deleteNode(id: string) {
    commit({
      nodes: graph.nodes.filter((n) => n.id !== id),
      edges: graph.edges.filter((e) => e.from !== id && e.to !== id),
    });
    setSelectedIds((current) => current.filter((selected) => selected !== id));
    setSelectedEdges([]);
  }

  function duplicateNode(id: string) {
    const node = graph.nodes.find((n) => n.id === id);
    if (!node) return;
    const copy: CanvasNode = { ...node, id: nextId("n"), x: node.x + 40, y: node.y + 40, label: node.label + " copy" };
    commit({ ...graph, nodes: [...graph.nodes, copy] });
    setSelectedIds([copy.id]);
    setSelectedEdges([]);
  }

  function startRename(node: CanvasNode) {
    setSelectedIds([node.id]);
    setSelectedEdges([]);
    setEditingId(node.id);
    setDraftLabel(node.label);
  }

  function commitRename() {
    if (!editingId) return;
    const label = draftLabel.trim() || "Untitled";
    updateNode(editingId, { label });
    setEditingId(null);
  }

  function connect(to: string) {
    if (!connectFrom || connectFrom === to) { setConnectFrom(null); return; }
    const duplicate = graph.edges.some((edge) => edge.from === connectFrom && edge.to === to);
    if (!duplicate) {
      const edge: CanvasEdge = { id: nextId("e"), from: connectFrom, to };
      commit({ ...graph, edges: [...graph.edges, edge] });
    }
    setConnectFrom(null);
  }

  function selectNode(node: CanvasNode) {
    setSelectedIds([node.id]);
    setSelectedEdges([]);
  }

  function selectEdge(edgeId: string) {
    setSelectedEdges([edgeId]);
    setSelectedIds([]);
    setEditingId(null);
  }

  function startNodeDrag(e: ReactPointerEvent, n: CanvasNode) {
    if (e.button !== 0 || editingId === n.id) return;
    e.stopPropagation();
    setAddMenuOpen(false);
    let ids = selectedIds;
    if (e.shiftKey) {
      ids = ids.includes(n.id) ? ids.filter((id) => id !== n.id) : [...ids, n.id];
      setSelectedIds(ids);
      if (!ids.includes(n.id)) return;
    } else if (!ids.includes(n.id)) {
      ids = [n.id];
      setSelectedIds(ids);
    }
    setSelectedEdges([]);
    const world = screenToWorld(e.clientX, e.clientY);
    const origins: Record<string, { x: number; y: number }> = {};
    for (const id of ids) {
      const node = graph.nodes.find((item) => item.id === id);
      if (node) origins[id] = { x: node.x, y: node.y };
    }
    drag.current = { ids, start: world, origins };
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  function startPan(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest(".node, .canvas-hud, .minimap, .canvas-toolbar, .canvas-controls, .canvas-controls-tab, .canvas-marquee")) return;
    setAddMenuOpen(false);
    setConnectFrom(null);
    if (e.shiftKey && e.button === 0) {      const start = screenToWorld(e.clientX, e.clientY);
      const next = { x1: start.x, y1: start.y, x2: start.x, y2: start.y };
      marqueeRef.current = next;
      setMarquee(next);
      setSelectedIds([]);
      setSelectedEdges([]);
      pan.current = null;
      setPanning(false);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* jsdom */ }
      return;
    }
    setSelectedIds([]);
    setSelectedEdges([]);
    setMarquee(null);
    marqueeRef.current = null;
    const point = canvasPoint(e.clientX, e.clientY);
    pan.current = { startX: point.x, startY: point.y, originX: view.x, originY: view.y };
    setPanning(true);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  function onPointerMove(e: ReactPointerEvent) {
    if (marqueeRef.current) {
      const world = screenToWorld(e.clientX, e.clientY);
      const next = { ...marqueeRef.current, x2: world.x, y2: world.y };
      marqueeRef.current = next;
      setMarquee(next);
      return;
    }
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
    const dragState = drag.current;
    const dx = world.x - dragState.start.x;
    const dy = world.y - dragState.start.y;
    setGraph((current) => ({
      ...current,
      nodes: current.nodes.map((node) => {
        const origin = dragState.origins[node.id];
        if (!origin) return node;
        return { ...node, x: Math.round(origin.x + dx), y: Math.round(origin.y + dy) };
      }),
    }));
  }

  function endPointer(e: ReactPointerEvent) {
    const current = marqueeRef.current;
    if (current) {
      const minX = Math.min(current.x1, current.x2);
      const maxX = Math.max(current.x1, current.x2);
      const minY = Math.min(current.y1, current.y2);
      const maxY = Math.max(current.y1, current.y2);
      if (Math.abs(maxX - minX) > 4 || Math.abs(maxY - minY) > 4) {
        setSelectedIds(graph.nodes.filter((node) =>
          node.x + NODE_WIDTH >= minX && node.x <= maxX && node.y + NODE_H >= minY && node.y <= maxY,
        ).map((node) => node.id));
      }
      marqueeRef.current = null;
      setMarquee(null);
    }
    drag.current = null;
    pan.current = null;
    setPanning(false);
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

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
  }, [view.zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
      const command = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (command && key === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (command && key === "y") { e.preventDefault(); redo(); return; }
      if (command && key === "a") { e.preventDefault(); setSelectedIds(graph.nodes.map((n) => n.id)); setSelectedEdges([]); return; }
      if (command && key === "d" && selectedId) { e.preventDefault(); duplicateNode(selectedId); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && (selectedIds.length || selectedEdges.length)) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (e.key === "Escape") {
        setConnectFrom(null);
        setSelectedIds([]);
        setSelectedEdges([]);
        setMarquee(null);
        marqueeRef.current = null;
        setEditingId(null);
        setMenu(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, selectedIds, selectedEdges, selectedId, editingId]);

  async function run() {
    setRunning(true); setEvents([]); setNodeState({});
    try {
      await runGraph(graph, {}, (event) => {
        setEvents((prev) => [...prev, event]);
        setNodeState((prev) => ({ ...prev, [event.nodeId]: event.status }));
      });
    } finally {
      setRunning(false);
    }
  }

  // Shell bridge: the canvas.run command / Ctrl+Enter key dispatches this
  // window event instead of owning a second graph runner. The ref keeps the
  // listener on the latest graph, mirroring App's keys.current pattern.
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    function onCanvasRun() { void runRef.current(); }
    window.addEventListener("topos:canvas-run", onCanvasRun);
    return () => window.removeEventListener("topos:canvas-run", onCanvasRun);
  }, []);

  function openMenuAt(event: ReactMouseEvent, node: CanvasNode | null) {
    event.preventDefault();
    event.stopPropagation();
    const items: MenuItem[] = node
      ? [
        { id: "node.rename", label: "Rename node…", kind: "command", source: "canvas", icon: "pencil", payload: node.id },
        { id: "node.duplicate", label: "Duplicate node", kind: "command", source: "canvas", icon: "plus", payload: node.id },
        { id: "node.disconnect", label: "Disconnect edges", kind: "command", source: "canvas", icon: "close", payload: node.id },
        { id: "node.delete", label: "Delete node", kind: "command", source: "canvas", icon: "trash", payload: node.id, danger: true },
      ]
      : [
        ...NODE_KINDS.map((kind) => ({
          id: `canvas.new.${kind}`, label: `Add ${NODE_DEFS[kind].label} node`, kind: "command" as const,
          source: "canvas", icon: NODE_DEFS[kind].icon,
        })),
        { id: "canvas.fit", label: "Fit graph", kind: "command", source: "canvas", icon: "grid" },
        { id: "canvas.layout", label: "Auto layout", kind: "command", source: "canvas", icon: "layout" },
        { id: "canvas.reset", label: "Reset to default graph", kind: "command", source: "canvas", icon: "reload", danger: true },
      ];
    setMenu({ x: event.clientX, y: event.clientY, items });
  }

  function dispatchMenu(item: MenuItem) {
    setMenu(null);
    if (item.id.startsWith("canvas.new.")) {
      addNode(item.id.slice("canvas.new.".length) as NodeKind);
      return;
    }
    if (item.id === "canvas.fit") { fitView(); return; }
    if (item.id === "canvas.layout") { commit(autoLayout(graph)); requestAnimationFrame(fitView); return; }
    if (item.id === "canvas.reset") { resetGraph(); return; }
    if (item.id === "node.rename" && item.payload) {
      const node = graph.nodes.find((n) => n.id === item.payload);
      if (node) startRename(node);
      return;
    }
    if (item.id === "node.delete") { if (item.payload) deleteNode(item.payload); return; }
    if (item.id === "node.duplicate") { if (item.payload) duplicateNode(item.payload); return; }
    if (item.id === "node.disconnect" && item.payload) {
      commit({ ...graph, edges: graph.edges.filter((edge) => edge.from !== item.payload && edge.to !== item.payload) });
    }
  }

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const sx = (x: number) => x * view.zoom + view.x;
  const sy = (y: number) => y * view.zoom + view.y;
  const gridSize = Math.max(8, GRID * view.zoom);
  const nodeBackground = `color-mix(in srgb, var(--card-bg-elevated) ${Math.round(style.opacity * 100)}%, transparent)`;

  const bounds = useMemo(() => {
    if (!graph.nodes.length) return { minX: 0, minY: 0, width: 1, height: 1 };
    const minX = Math.min(...graph.nodes.map((n) => n.x)) - 40;
    const minY = Math.min(...graph.nodes.map((n) => n.y)) - 40;
    return {
      minX, minY,
      width: Math.max(1, Math.max(...graph.nodes.map((n) => n.x)) + NODE_WIDTH + 40 - minX),
      height: Math.max(1, Math.max(...graph.nodes.map((n) => n.y)) + NODE_H + 40 - minY),
    };
  }, [graph.nodes]);

  const viewRect = (() => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: -view.x / view.zoom,
      y: -view.y / view.zoom,
      width: rect.width / view.zoom,
      height: rect.height / view.zoom,
    };
  })();

  function onMinimapPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const wx = bounds.minX + ((e.clientX - rect.left) / rect.width) * bounds.width;
    const wy = bounds.minY + ((e.clientY - rect.top) / rect.height) * bounds.height;
    const canvas = canvasRef.current?.getBoundingClientRect();
    if (!canvas) return;
    setView((current) => ({
      ...current,
      x: canvas.width / 2 - wx * current.zoom,
      y: canvas.height / 2 - wy * current.zoom,
    }));
  }

  function cycleControls() {
    setStyle((current) => ({ ...current, controls: current.controls === "expanded" ? "collapsed" : "expanded" }));
  }

  function setControls(controls: ControlsState) {
    setStyle((current) => ({ ...current, controls }));
  }

  return (
    <div className="module canvas-module">
      <div className={"canvas-body work-fill" + (inspectorOpen ? "" : " inspector-closed")}>
        <aside className={"canvas-palette" + (paletteOpen ? " open" : "")} aria-label="Node palette">
          <span className="cap">Nodes</span>
          {NODE_KINDS.map((kind) => (
            <button key={kind} className={"palette-node kind-" + kind} draggable
              onDragStart={(e) => e.dataTransfer.setData("application/topos-node", kind)}
              onClick={() => addNode(kind)} title={NODE_DEFS[kind].description}>
              <Icon name={NODE_DEFS[kind].icon} />
              <span><b>+ {kind}</b><em>{NODE_DEFS[kind].label}</em></span>
            </button>
          ))}
          <span className="canvas-palette-hint">Drag a node onto the canvas or click to add it.</span>
        </aside>
        {/* .work-fill anchors the item-3 fill chain: the canvas pane is the
            flex fill child of .canvas-body (change.polish.w2.one.work.surface.1). */}
        <div
          className={"canvas work-fill" + (panning ? " panning" : "")}
          ref={canvasRef}
          tabIndex={0}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerDown={startPan}
          onContextMenu={(e) => openMenuAt(e, null)}
          onDragOver={(e) => { if (e.dataTransfer.types.includes("application/topos-node")) e.preventDefault(); }}
          onDrop={(e) => {
            const kind = e.dataTransfer.getData("application/topos-node") as NodeKind;
            if (!NODE_KINDS.includes(kind)) return;
            e.preventDefault();
            const at = screenToWorld(e.clientX, e.clientY);
            addNode(kind, { x: Math.round(at.x - NODE_WIDTH / 2), y: Math.round(at.y - NODE_H / 2) });
          }}
          style={{
            backgroundImage: "radial-gradient(circle, var(--border-color) 1px, transparent 1px)",
            backgroundSize: `${gridSize}px ${gridSize}px`,
            backgroundPosition: `${view.x}px ${view.y}px`,
          }}
        >
          <svg className="edges" aria-hidden="true">
            <defs>
              <marker id="canvas-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="var(--function)" />
              </marker>
            </defs>
            {graph.edges.map((edge) => {
              const a = byId.get(edge.from);
              const b = byId.get(edge.to);
              if (!a || !b) return null;
              const p1 = anchor(a, b.x + NODE_WIDTH / 2, b.y + NODE_H / 2);
              const p2 = anchor(b, a.x + NODE_WIDTH / 2, a.y + NODE_H / 2);
              const screen1 = { x: sx(p1.x), y: sy(p1.y) };
              const screen2 = { x: sx(p2.x), y: sy(p2.y) };
              const mid = { x: (screen1.x + screen2.x) / 2, y: (screen1.y + screen2.y) / 2 };
              return (
                <g key={edge.id}>
                  <path
                    d={smoothPath(screen1, screen2)}
                    className={"edge-path" + (selectedEdges.includes(edge.id) ? " selected" : "") + (edge.dashed ? " dashed" : "")}
                    markerEnd="url(#canvas-arrow)"
                    style={{ pointerEvents: "stroke" }}
                    onClick={(event) => { event.stopPropagation(); selectEdge(edge.id); }}
                  />
                  {edge.label && <text x={mid.x} y={mid.y} textAnchor="middle" className="edge-label">{edge.label}</text>}
                </g>
              );
            })}
          </svg>
          <div className="canvas-world"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
            {graph.nodes.map((n) => {
              const def = NODE_DEFS[n.kind] || NODE_DEFS.note;
              const status = nodeState[n.id];
              const accent = style.accent || KIND_ACCENT[n.kind];
              return (
                <div
                  key={n.id}
                  data-node-id={n.id}
                  className={`node rf-node kind-${n.kind}${selectedIds.includes(n.id) ? " selected" : ""}${status ? " " + status : ""}`}
                  style={{
                    left: n.x,
                    top: n.y,
                    width: NODE_WIDTH,
                    height: NODE_H,
                    borderRadius: style.radius,
                    background: nodeBackground,
                  }}
                  onPointerDown={(e) => startNodeDrag(e, n)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!e.shiftKey && !selectedIds.includes(n.id)) selectNode(n);
                  }}
                  onDoubleClick={(e) => { e.stopPropagation(); selectNode(n); setInspectorOpen(true); startRename(n); }}
                  onContextMenu={(e) => openMenuAt(e, n)}
                >
                  <span className="node-accent" style={{ background: accent }} />
                  <div className="node-body">
                    {editingId === n.id ? (
                      <input
                        className="node-input"
                        aria-label={"Rename " + n.label}
                        autoFocus
                        value={draftLabel}
                        onChange={(e) => setDraftLabel(e.target.value)}
                        onPointerDown={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); commitRename(); }
                          if (e.key === "Escape") { e.preventDefault(); setEditingId(null); }
                        }}
                        onBlur={commitRename}
                      />
                    ) : (
                      <div className="node-title-row">
                        <span className="node-title" onDoubleClick={(e) => { e.stopPropagation(); startRename(n); }}>{n.label}</span>
                        <button type="button" className="node-edit-btn" aria-label={"Rename " + n.label}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => { e.stopPropagation(); startRename(n); }}><Icon name="pencil" /></button>
                      </div>
                    )}
                    <div className="node-desc">{nodePreview(n)}</div>
                    <span className="node-badge">
                      {def.label}
                      {status ? <i className={"node-status " + status}>{status === "ok" ? "done" : status === "error" ? "error" : "running"}</i> : null}
                    </span>
                  </div>
                  <button className="port port-in" title="input" aria-label={"Connect into " + n.label}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => { e.stopPropagation(); connect(n.id); }} />
                  <button className="port port-out" title="connect from" aria-label={"Connect from " + n.label}
                    onPointerDown={(e) => { e.stopPropagation(); setConnectFrom(n.id); }}>●</button>
                </div>
              );
            })}
            {marquee && (
              <div className="canvas-marquee" style={{
                left: Math.min(marquee.x1, marquee.x2),
                top: Math.min(marquee.y1, marquee.y2),
                width: Math.abs(marquee.x2 - marquee.x1),
                height: Math.abs(marquee.y2 - marquee.y1),
              }} />
            )}
          </div>
          <button className={"canvas-left-tab" + (paletteOpen ? " open" : "")}
            aria-label="Toggle node palette" aria-expanded={paletteOpen} title="Node palette"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setPaletteOpen((open) => !open)}><Icon name="chevronRight" /></button>
          {style.controls === "tab" ? (
            <button className="canvas-controls-tab" aria-label="Show canvas controls" title="Show canvas controls" onClick={() => setControls("expanded")}>
              <Icon name="sliders" />
            </button>
          ) : (
            <div className="canvas-controls" data-state={style.controls}
              onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
              <div className="canvas-controls-head">
                {style.controls === "expanded" && <span className="mono">CANVAS</span>}
                <div className="canvas-controls-head-btns">
                  <button aria-label={style.controls === "expanded" ? "Collapse canvas controls" : "Expand canvas controls"}
                    onClick={cycleControls} title="Collapse or expand controls"><Icon name={style.controls === "expanded" ? "chevronDown" : "chevronUp"} /></button>
                  <button aria-label="Hide controls" onClick={() => setControls("tab")} title="Hide controls"><Icon name="close" /></button>
                </div>
              </div>

              {style.controls === "expanded" && <>
                <div className="canvas-controls-section">
                  <div className="canvas-controls-btns">
                    <button className="rf-toolbar-btn rf-toolbar-btn-primary" onClick={run} disabled={running}>{running ? "Running..." : "Run"}</button>
                    <button className="rf-toolbar-btn" onClick={undo} disabled={!undoStack.current.length} title="Undo (Ctrl+Z)">Undo</button>
                    <button className="rf-toolbar-btn" onClick={redo} disabled={!redoStack.current.length} title="Redo (Ctrl+Shift+Z)">Redo</button>
                    <button className="rf-toolbar-btn" onClick={() => commit(autoLayout(graph))} title="Auto layout"><Icon name="layout" />Layout</button>
                  </div>
                </div>

                <div className="canvas-controls-section">
                  <div className="canvas-controls-btns">
                    <button className="rf-toolbar-btn rf-toolbar-btn-primary" onClick={() => setAddMenuOpen((open) => !open)}><Icon name="plus" />Add node</button>
                    <button className="rf-toolbar-btn" disabled={!selectedIds.length && !selectedEdges.length} onClick={deleteSelected}><Icon name="trash" />Delete selected</button>
                    <button className="rf-toolbar-btn" onClick={resetGraph}><Icon name="reload" />Reset to default</button>
                  </div>
                  {addMenuOpen && (
                    <div className="canvas-add-kinds">
                      {NODE_KINDS.map((kind) => (
                        <button key={kind} onClick={() => { addNode(kind); setAddMenuOpen(false); }}>
                          <Icon name={NODE_DEFS[kind].icon} /> {NODE_DEFS[kind].label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="canvas-controls-section">
                  <div className="canvas-controls-row">
                    <label>Opacity</label>
                    <input type="range" min="20" max="100" value={Math.round(style.opacity * 100)} aria-label="Node opacity"
                      onChange={(e) => setStyle((current) => ({ ...current, opacity: Number(e.target.value) / 100 }))} />
                  </div>
                  <div className="canvas-controls-row">
                    <label>Radius</label>
                    <input type="range" min="4" max="16" value={style.radius} aria-label="Node radius"
                      onChange={(e) => setStyle((current) => ({ ...current, radius: Number(e.target.value) }))} />
                  </div>
                  <div className="canvas-controls-row">
                    <label>Scale</label>
                    <input type="range" min="15" max="250" value={Math.round(view.zoom * 100)} aria-label="Canvas scale"
                      onChange={(e) => setZoomPercent(Number(e.target.value))} />
                  </div>
                  <div className="canvas-controls-swatches">
                    {ACCENT_SWATCHES.map((swatch) => (
                      <button key={swatch.label} className={"swatch" + (style.accent === swatch.value ? " active" : "")}
                        style={{ background: swatch.value || "var(--function)" }} title={swatch.label}
                        aria-label={"Accent " + swatch.label}
                        onClick={() => setStyle((current) => ({ ...current, accent: swatch.value }))} />
                    ))}
                    <button className="fit-btn mono" onClick={fitView}>fit</button>
                  </div>
                </div>

                <div className="canvas-controls-section">
                  <div className="canvas-controls-btns">
                    <button className="rf-toolbar-btn" onClick={() => zoomCenter(1 / 1.15)} aria-label="Zoom out">−</button>
                    <span className="zoom">{Math.round(view.zoom * 100)}%</span>
                    <button className="rf-toolbar-btn" onClick={() => zoomCenter(1.15)} aria-label="Zoom in">+</button>
                    <button className="rf-toolbar-btn" onClick={fitView}>Fit</button>
                    <button className="rf-toolbar-btn" onClick={resetView}>100%</button>
                  </div>
                  <div className="canvas-controls-btns">
                    <button className="rf-toolbar-btn" aria-pressed={inspectorOpen} onClick={() => setInspectorOpen((v) => !v)}>Inspector</button>
                    <button className="rf-toolbar-btn" aria-pressed={showJson} onClick={() => { setShowJson((v) => !v); setInspectorOpen(true); }}>JSON</button>
                  </div>
                  <span className="hint">drag to pan · wheel to zoom · shift-drag to select · drag from ● to connect</span>
                </div>
              </>}
            </div>
          )}
          <div className="minimap" aria-label="Canvas minimap" onPointerDown={onMinimapPointerDown}>
            <svg viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`} preserveAspectRatio="xMidYMid meet">
              {graph.edges.map((edge) => {
                const a = byId.get(edge.from), b = byId.get(edge.to);
                if (!a || !b) return null;
                return <line key={edge.id} x1={a.x + NODE_WIDTH / 2} y1={a.y + NODE_H / 2} x2={b.x + NODE_WIDTH / 2} y2={b.y + NODE_H / 2} stroke="var(--border-color)" strokeWidth={5} />;
              })}
              {graph.nodes.map((n) => (
                <rect key={n.id} x={n.x} y={n.y} width={NODE_WIDTH} height={NODE_H} rx={Math.min(style.radius, 12)}
                  fill={selectedIds.includes(n.id) ? "var(--function)" : KIND_ACCENT[n.kind]}
                  stroke={selectedIds.includes(n.id) ? "var(--function)" : "var(--border-color)"} strokeWidth={3} />
              ))}
              {viewRect && <rect className="minimap-view" x={viewRect.x} y={viewRect.y} width={viewRect.width} height={viewRect.height} />}
            </svg>
          </div>
          <div className="canvas-hud" aria-hidden="true">
            <span>{Math.round(view.x)}, {Math.round(view.y)}</span>
            <span>{Math.round(view.zoom * 100)}%</span>
            <span>{graph.nodes.length} nodes</span>
            <span>{graph.edges.length} edges</span>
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
                {selectedEdge ? (
                  <>
                    <h3>Edge</h3>
                    <label>Label</label>
                    <input aria-label="Edge label" value={selectedEdge.label || ""}
                      onChange={(e) => updateEdge(selectedEdge.id, { label: e.target.value || undefined })} />
                    <label className="canvas-toggle">
                      <input type="checkbox" checked={!!selectedEdge.dashed}
                        onChange={(e) => updateEdge(selectedEdge.id, { dashed: e.target.checked })} />
                      Dashed
                    </label>
                    <div className="bar"><button onClick={deleteSelected}>Delete edge</button></div>
                  </>
                ) : sel ? (
                  <>
                    <h3>Node: {NODE_DEFS[sel.kind]?.label || sel.kind}</h3>
                    <label>Label</label>
                    <input value={sel.label} onChange={(e) => updateNode(sel.id, { label: e.target.value })} />
                    <NodeFields node={sel} update={(patch) => updateNode(sel.id, patch)} />
                    <label className="canvas-toggle">
                      <input type="checkbox" checked={!!sel.disabled}
                        onChange={(e) => updateNode(sel.id, { disabled: e.target.checked })} />
                      Disabled (pass input through)
                    </label>
                    <div className="bar">
                      <button onClick={() => duplicateNode(sel.id)}>Duplicate</button>
                      <button onClick={() => setConnectFrom(sel.id)}>Connect →</button>
                      <button onClick={() => deleteNode(sel.id)}>Delete node</button>
                    </div>
                  </>
                ) : <p className="hint">Select a node to edit it, shift-drag to marquee-select, or drag a node from the palette.</p>}
                <h3>Edges</h3>
                <div className="edge-list">
                  {graph.edges.map((edge) => (
                    <div key={edge.id} className={selectedEdges.includes(edge.id) ? "selected" : ""}>
                      <button className="edge-select" onClick={() => selectEdge(edge.id)}>
                        {byId.get(edge.from)?.label} → {byId.get(edge.to)?.label}
                      </button>
                      <button aria-label="Delete edge" onClick={() => commit({ ...graph, edges: graph.edges.filter((item) => item.id !== edge.id) })}>×</button>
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
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menu.items} title="Canvas"
          onSelect={dispatchMenu} onClose={() => setMenu(null)} />
      )}
    </div>
  );
}

function nodePreview(node: CanvasNode): string {
  switch (node.kind) {
    case "llm": return (node.prompt || node.value || "prompt from input").slice(0, 90);
    case "code": return (node.value || "return input;").slice(0, 90);
    case "search": return (node.value || "search incoming text").slice(0, 90);
    case "note": return node.value ? `note ${node.value}` : "note id";
    case "input": return node.value.slice(0, 90) || "input value";
    default: return "final output";
  }
}

function NodeFields({ node, update }: { node: CanvasNode; update: (patch: Partial<CanvasNode>) => void }) {
  if (node.kind === "input") {
    return <><label>Value</label><textarea value={node.value} onChange={(e) => update({ value: e.target.value })} /></>;
  }
  if (node.kind === "search") {
    return <>
      <label>Query (supports {"{{input}}"} and {"{{variables}}"})</label>
      <textarea value={node.value} onChange={(e) => update({ value: e.target.value })} placeholder="What is {{input}}?" />
    </>;
  }
  if (node.kind === "code") {
    return <><label>JavaScript code</label><textarea value={node.value} onChange={(e) => update({ value: e.target.value })} placeholder="return input;" /></>;
  }
  if (node.kind === "note") {
    return <><label>Note id</label><input value={node.value} onChange={(e) => update({ value: e.target.value })} /></>;
  }
  if (node.kind === "llm") {
    return <>
      <label>Prompt (supports {"{{input}}"}, {"{{variables}}"})</label>
      <textarea value={node.prompt ?? node.value ?? ""} onChange={(e) => update({ prompt: e.target.value })} placeholder="Write about {{input}} for {{audience}}" />
      <label>System prompt</label>
      <textarea value={node.system ?? ""} onChange={(e) => update({ system: e.target.value })} placeholder="You are a careful researcher." />
      <label>Soul</label>
      <textarea value={node.soul ?? ""} onChange={(e) => update({ soul: e.target.value })} placeholder="Warm, concise, cites sources." />
      <label>Variables (key=value per line)</label>
      <textarea value={variablesToText(node.variables)}
        onChange={(e) => update({ variables: parseVariables(e.target.value) })} placeholder="audience=children" />
      <label>Model (optional)</label>
      <input value={node.model ?? ""} onChange={(e) => update({ model: e.target.value })} placeholder="default model" />
      <label>Temperature</label>
      <input type="number" min="0" max="2" step="0.1" value={node.temperature ?? ""}
        onChange={(e) => update({ temperature: e.target.value === "" ? undefined : Number(e.target.value) })} />
    </>;
  }
  return <p className="hint">Output nodes collect the final value. Connect something into it.</p>;
}
