// Topos canvas work surface on @xyflow/react 13.0.3
// (change.swarm.canvas.reactflow.1, steps C1/C2 + Background/MiniMap + B8 panel).
//
// Architecture: the persisted CanvasGraph (src/lib/graph.ts) stays the single
// source of truth. Flow nodes/edges are derived from it through the pure
// canvasAdapter on every render; React Flow change events are translated back
// into graph state. Persistence is explicit — saveGraph runs only from
// persist(), called by commit() mutations (add/delete/edit/connect/undo/redo/
// reset/layout), by inspector updateNode/updateEdge edits, on drag stop, and
// (debounced) for keyboard arrow-key moves, which React Flow reports as
// non-dragging position changes with no drag-stop callback.
// Node-position changes during a drag update state only (C2: no save per
// pointermove). The old save-on-every-change effect is gone, so mounting the
// canvas no longer writes the graph.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import {
  Background,
  BackgroundVariant,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Node,
  type NodeChangeset,
  type NodeProps,
  type OnEdgesChange,
  type NodeTypes,
  type OnNodeDrag,
  type OnSelectionChangeParams,
  type SelectionDragHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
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
import { graphToFlow, type CanvasFlowEdge, type CanvasFlowNodeData } from "../lib/canvasAdapter";
import ContextMenu from "../ContextMenu";
import type { MenuItem } from "../lib/menu";
import CanvasRunPanel from "./CanvasRunPanel";

const NODE_H = 98;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 2.5;
const GRID = 22;
/** Arrow-key repeats emit a position changeset per key event; coalesce the persist. */
const KEYBOARD_PERSIST_DEBOUNCE_MS = 250;
const STYLE_KEY = "canvas.style.v1";

/** Initial viewport, matching the pre-React-Flow default view. */
const DEFAULT_VIEWPORT = { x: 80, y: 60, zoom: 1 };

/** Fit padding/max-zoom mirroring the old hand-rolled fitView bounds. */
const FIT_VIEW_OPTIONS = { padding: 0.12, maxZoom: 1.2 };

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

/**
 * Apply final drag positions to a graph, rounding to whole flow units.
 * Used both for intermediate (unpersisted) drag positions and for the
 * persisted graph on drag stop. Nodes absent from `positions` keep their
 * exact stored fields, so no other node data can be lost by a drag.
 */
export function dragStopGraph(
  graph: CanvasGraph,
  positions: ReadonlyMap<string, { x: number; y: number }>,
): CanvasGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      const position = positions.get(node.id);
      return position ? { ...node, x: Math.round(position.x), y: Math.round(position.y) } : node;
    }),
  };
}

/**
 * Decide whether position changes are a keyboard (a11y) move that must be
 * persisted. React Flow's arrow-key move emits `dragging: false` changesets
 * and never fires a drag-stop callback, while mouse-drag intermediates carry
 * `dragging: true` and the final mouse changeset (`dragging: false` again)
 * is owned by the drag-stop handler — hence the `mouseDragging` guard (a
 * real dragstart..dragstop pair, tracked separately from the legacy
 * `draggingRef` latch that position changes also set). At least one explicit
 * `dragging: false` and no `dragging: true` must be present, so changesets
 * that carry no dragging flag at all never persist from here.
 */
export function shouldPersistKeyboardMove(
  changes: readonly { dragging?: boolean }[],
  mouseDragging: boolean,
): boolean {
  if (mouseDragging) return false;
  return changes.some((change) => change.dragging === false)
    && !changes.some((change) => change.dragging === true);
}

/**
 * Apply React Flow `select` changesets (in controlled mode RF forwards
 * marquee/click selection through onNodesChange/onEdgesChange rather than
 * updating its internal lookup) to a selected-id list. Order is preserved:
 * existing ids keep their place, newly selected ids append in changeset
 * order, and selecting an already-selected id never duplicates it.
 */
export function applySelectionChanges(
  currentIds: readonly string[],
  changes: readonly { id: string; selected: boolean }[],
): string[] {
  const next = [...currentIds];
  for (const change of changes) {
    const index = next.indexOf(change.id);
    if (change.selected && index === -1) next.push(change.id);
    if (!change.selected && index !== -1) next.splice(index, 1);
  }
  return next;
}

/** Adapter payload plus the ephemeral card-only data the node component needs. */
type ToposFlowNodeData = CanvasFlowNodeData & {
  _status?: RunEvent["status"];
  _accent?: string;
  _opacity?: number;
  _radius?: number;
  _editing?: boolean;
  _draftLabel?: string;
  _onRenameStart?: (id: string) => void;
  _onDraftLabelChange?: (value: string) => void;
  _onRenameCommit?: () => void;
  _onRenameCancel?: () => void;
  _onConnectFrom?: (id: string) => void;
};

type ToposFlowNode = Node<ToposFlowNodeData, NodeKind>;

/**
 * Single custom node component for every kind (the flow node `type` is the
 * Topos kind, so nodeTypes maps each kind here). It reuses the pre-existing
 * card markup/classes (.node.rf-node, .node-accent, .node-body, .node-title,
 * .node-desc, .node-badge, .port-in/.port-out). Module-level so React Flow
 * never remounts a card when ephemeral data (draft label, status) changes.
 * The text input and edit button carry RF's `nodrag` class so node dragging
 * does not start from them.
 */
function ToposFlowNodeCard(props: NodeProps<ToposFlowNode>) {
  const { data } = props;
  const kind: NodeKind = (NODE_KINDS as readonly string[]).includes(data.kind) ? data.kind : "note";
  const def = NODE_DEFS[kind] || NODE_DEFS.note;
  const status = data._status;
  const accent = data._accent || KIND_ACCENT[kind];
  const opacity = typeof data._opacity === "number" ? data._opacity : 1;
  const previewNode: CanvasNode = {
    id: props.id,
    kind,
    label: data.label ?? "",
    x: 0,
    y: 0,
    value: data.value ?? "",
    ...(data.prompt !== undefined ? { prompt: data.prompt } : {}),
  };
  return (
    <div
      data-node-id={props.id}
      className={`node rf-node kind-${kind}${props.selected ? " selected" : ""}${status ? " " + status : ""}${data.disabled ? " disabled" : ""}`}
      style={{
        width: NODE_WIDTH,
        height: NODE_H,
        borderRadius: typeof data._radius === "number" ? data._radius : undefined,
        background: `color-mix(in srgb, var(--card-bg-elevated) ${Math.round(opacity * 100)}%, transparent)`,
      }}
    >
      <span className="node-accent" style={{ background: accent }} />
      <div className="node-body">
        {data._editing ? (
          <input
            className="node-input nodrag"
            aria-label={"Rename " + data.label}
            autoFocus
            value={data._draftLabel ?? data.label}
            onChange={(e) => data._onDraftLabelChange?.(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); data._onRenameCommit?.(); }
              if (e.key === "Escape") { e.preventDefault(); data._onRenameCancel?.(); }
            }}
            onBlur={() => data._onRenameCommit?.()}
          />
        ) : (
          <div className="node-title-row">
            <span className="node-title" onDoubleClick={(e) => { e.stopPropagation(); data._onRenameStart?.(props.id); }}>{data.label}</span>
            <button type="button" className="node-edit-btn nodrag" aria-label={"Rename " + data.label}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); data._onRenameStart?.(props.id); }}><Icon name="pencil" /></button>
          </div>
        )}
        <div className="node-desc">{nodePreview(previewNode)}</div>
        <span className="node-badge">
          {def.label}
          {status ? <i className={"node-status " + status}>{status === "ok" ? "done" : status === "error" ? "error" : "running"}</i> : null}
        </span>
      </div>
      <Handle
        id="in"
        type="target"
        position={Position.Left}
        className="port port-in"
        title="input"
        aria-label={"Connect into " + data.label}
      />
      <Handle
        id="out"
        type="source"
        position={Position.Right}
        className="port port-out"
        title="connect from"
        aria-label={"Connect from " + data.label}
        onPointerDown={() => data._onConnectFrom?.(props.id)}
      />
    </div>
  );
}

const NODE_TYPES = Object.fromEntries(NODE_KINDS.map((kind) => [kind, ToposFlowNodeCard])) as Record<
  NodeKind,
  typeof ToposFlowNodeCard
>;
const NODE_TYPES_FOR_RF: NodeTypes = NODE_TYPES;

/** Structural subset shared by React and DOM mouse events (RF handlers pass DOM events). */
interface MenuMouseEvent {
  clientX: number;
  clientY: number;
  preventDefault(): void;
  stopPropagation(): void;
}

export default function Canvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}

function CanvasInner() {
  const rf = useReactFlow();
  const [graph, setGraph] = useState<CanvasGraph>(() => loadGraph());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedEdges, setSelectedEdges] = useState<string[]>([]);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [nodeState, setNodeState] = useState<Record<string, RunEvent["status"]>>({});
  const [running, setRunning] = useState(false);
  const [viewport, setViewportState] = useState(DEFAULT_VIEWPORT);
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
  const [menu, setMenu] = useState<LocalMenu | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const undoStack = useRef<CanvasGraph[]>([]);
  const redoStack = useRef<CanvasGraph[]>([]);
  const draggingRef = useRef(false);
  // Real mouse drag only (onNodeDragStart..onNodeDragStop). Kept separate
  // from draggingRef, which position changes also latch, so a keyboard move
  // is not mistaken for an in-flight mouse drag (and vice versa).
  const mouseDraggingRef = useRef(false);
  const keyboardPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPersistedGraphRef = useRef<CanvasGraph | null>(null);
  // Latest-value refs keep the stable callbacks below honest between renders
  // (the same pattern as runRef for the topos:canvas-run bridge).
  const graphRef = useRef(graph);
  graphRef.current = graph;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const selectedEdgesRef = useRef(selectedEdges);
  selectedEdgesRef.current = selectedEdges;
  const editingIdRef = useRef(editingId);
  editingIdRef.current = editingId;
  const draftLabelRef = useRef(draftLabel);
  draftLabelRef.current = draftLabel;
  const viewportRef = useRef(viewport);

  useEffect(() => { kvSet(STYLE_KEY, canvasStyle); }, [canvasStyle]);

  const selectedId = selectedIds[0] || null;
  const sel = graph.nodes.find((n) => n.id === selectedId);
  const selectedEdge = graph.edges.find((edge) => edge.id === selectedEdges[0]);

  /** The only persistence path. Called by commit/edit mutations and drag stop — never per pointermove. */
  const persist = useCallback((next: CanvasGraph) => {
    lastPersistedGraphRef.current = next;
    saveGraph(next);
    linkCanvasToActiveProject("workspace.canvas");
  }, []);

  const cancelScheduledPersist = useCallback(() => {
    if (keyboardPersistTimerRef.current !== null) {
      clearTimeout(keyboardPersistTimerRef.current);
      keyboardPersistTimerRef.current = null;
    }
  }, []);

  /**
   * Debounced persist for non-drag position moves (keyboard arrows) and as
   * the aborted-drag fallback: RF emits a final `dragging: false` changeset
   * on abort with no drag-stop callback, so without this the position (and
   * the dragging latch) would be lost/stuck. A real drag stop cancels the
   * timer and writes immediately, preserving exactly-once drag semantics;
   * the timer re-checks identity so an intervening immediate persist of the
   * same graph object never double-writes.
   */
  const scheduleDebouncedPersist = useCallback(() => {
    cancelScheduledPersist();
    keyboardPersistTimerRef.current = setTimeout(() => {
      keyboardPersistTimerRef.current = null;
      draggingRef.current = false;
      mouseDraggingRef.current = false;
      const next = graphRef.current;
      if (next !== lastPersistedGraphRef.current) persist(next);
    }, KEYBOARD_PERSIST_DEBOUNCE_MS);
  }, [cancelScheduledPersist, persist]);

  useEffect(() => () => cancelScheduledPersist(), [cancelScheduledPersist]);

  const commit = useCallback((next: CanvasGraph) => {
    undoStack.current = [...undoStack.current.slice(-49), graphRef.current];
    redoStack.current = [];
    graphRef.current = next;
    setGraph(next);
    persist(next);
  }, [persist]);

  const undo = useCallback(() => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current = [...redoStack.current, graphRef.current];
    graphRef.current = previous;
    setGraph(previous);
    persist(previous);
    setSelectedIds([]);
    setSelectedEdges([]);
  }, [persist]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current = [...undoStack.current, graphRef.current];
    graphRef.current = next;
    setGraph(next);
    persist(next);
    setSelectedIds([]);
    setSelectedEdges([]);
  }, [persist]);

  // Inspector edits are non-drag mutations: apply and persist immediately.
  const updateNode = useCallback((id: string, patch: Partial<CanvasNode>) => {
    const next = { ...graphRef.current, nodes: graphRef.current.nodes.map((n) => n.id === id ? { ...n, ...patch } : n) };
    graphRef.current = next;
    setGraph(next);
    persist(next);
  }, [persist]);

  const updateEdge = useCallback((id: string, patch: Partial<CanvasEdge>) => {
    const next = { ...graphRef.current, edges: graphRef.current.edges.map((edge) => edge.id === id ? { ...edge, ...patch } : edge) };
    graphRef.current = next;
    setGraph(next);
    persist(next);
  }, [persist]);

  const connectTwo = useCallback((from: string, to: string): boolean => {
    if (from === to) return false;
    const current = graphRef.current;
    if (!current.nodes.some((n) => n.id === from) || !current.nodes.some((n) => n.id === to)) return false;
    if (current.edges.some((edge) => edge.from === from && edge.to === to)) return false;
    const edge: CanvasEdge = { id: nextId("e"), from, to };
    commit({ ...current, edges: [...current.edges, edge] });
    return true;
  }, [commit]);

  const deleteSelected = useCallback(() => {
    const nodeIds = new Set(selectedIdsRef.current);
    const edgeIds = new Set(selectedEdgesRef.current);
    if (!nodeIds.size && !edgeIds.size) return;
    const current = graphRef.current;
    commit({
      nodes: current.nodes.filter((n) => !nodeIds.has(n.id)),
      edges: current.edges.filter((edge) => !edgeIds.has(edge.id) && !nodeIds.has(edge.from) && !nodeIds.has(edge.to)),
    });
    setSelectedIds([]);
    setSelectedEdges([]);
    setEditingId(null);
  }, [commit]);

  const deleteNode = useCallback((id: string) => {
    const current = graphRef.current;
    commit({
      nodes: current.nodes.filter((n) => n.id !== id),
      edges: current.edges.filter((e) => e.from !== id && e.to !== id),
    });
    setSelectedIds((currentIds) => currentIds.filter((selected) => selected !== id));
    setSelectedEdges([]);
  }, [commit]);

  const duplicateNode = useCallback((id: string) => {
    const current = graphRef.current;
    const node = current.nodes.find((n) => n.id === id);
    if (!node) return;
    const copy: CanvasNode = { ...node, id: nextId("n"), x: node.x + 40, y: node.y + 40, label: node.label + " copy" };
    commit({ ...current, nodes: [...current.nodes, copy] });
    setSelectedIds([copy.id]);
    setSelectedEdges([]);
  }, [commit]);

  const startRename = useCallback((node: CanvasNode) => {
    setSelectedIds([node.id]);
    setSelectedEdges([]);
    setEditingId(node.id);
    setDraftLabel(node.label);
  }, []);

  const renameStartById = useCallback((id: string) => {
    const node = graphRef.current.nodes.find((n) => n.id === id);
    if (node) startRename(node);
  }, [startRename]);

  const commitRename = useCallback(() => {
    const id = editingIdRef.current;
    if (!id) return;
    const label = draftLabelRef.current.trim() || "Untitled";
    updateNode(id, { label });
    setEditingId(null);
  }, [updateNode]);

  const cancelRename = useCallback(() => { setEditingId(null); }, []);
  const connectFromById = useCallback((id: string) => { setConnectFrom(id); }, []);

  const fitView = useCallback(() => {
    try { void rf.fitView(FIT_VIEW_OPTIONS); } catch { /* React Flow not initialised yet (jsdom) */ }
  }, [rf]);

  const resetView = useCallback(() => {
    try { void rf.setViewport({ ...DEFAULT_VIEWPORT }); } catch { /* React Flow not initialised yet */ }
  }, [rf]);

  const zoomCenter = useCallback((factor: number) => {
    try { void rf.zoomTo(clamp(rf.getZoom() * factor, MIN_ZOOM, MAX_ZOOM)); } catch { /* not initialised */ }
  }, [rf]);

  const setZoomPercent = useCallback((percent: number) => {
    try { void rf.zoomTo(clamp(percent / 100, MIN_ZOOM, MAX_ZOOM)); } catch { /* not initialised */ }
  }, [rf]);

  function flowPositionFromClient(clientX: number, clientY: number): { x: number; y: number } {
    const rect = canvasRef.current?.getBoundingClientRect();
    // Guard against events without coordinates instead of poisoning node
    // positions with NaN: fall back to the pane centre.
    const x = Number.isFinite(clientX) ? clientX : rect ? rect.left + rect.width / 2 : 0;
    const y = Number.isFinite(clientY) ? clientY : rect ? rect.top + rect.height / 2 : 0;
    try {
      const position = rf.screenToFlowPosition({ x, y });
      if (Number.isFinite(position.x) && Number.isFinite(position.y)) return position;
    } catch { /* React Flow not initialised yet: fall through to the viewport math */ }
    const vp = viewportRef.current;
    if (!rect || !vp.zoom) return { x, y };
    return { x: (x - rect.left - vp.x) / vp.zoom, y: (y - rect.top - vp.y) / vp.zoom };
  }

  function spawnPoint(offsetIndex = graphRef.current.nodes.length) {
    const rect = canvasRef.current?.getBoundingClientRect();
    const center = rect
      ? flowPositionFromClient(rect.left + rect.width / 2, rect.top + rect.height / 2)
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
      const current = graphRef.current;
      const next: CanvasGraph = current.nodes.some((n) => n.id === node.id)
        ? { ...current, nodes: current.nodes.map((n) => n.id === node.id ? node : n) }
        : { ...current, nodes: [...current.nodes, node] };
      graphRef.current = next;
      setGraph(next);
      persist(next);
      setSelectedIds([node.id]);
      setSelectedEdges([]);
    }
    function onLegacyAdd(e: Event) {
      const text = String((e as CustomEvent<{ text?: string }>).detail?.text || "").trim();
      if (!text) return;
      const node = appendTextNode(text, "note");
      const next = loadGraph();
      graphRef.current = next;
      setGraph(next);
      persist(next);
      setSelectedIds([node.id]);
      setSelectedEdges([]);
    }
    window.addEventListener("topos:canvas-node", onNode);
    window.addEventListener("topos:canvas-add", onLegacyAdd);
    return () => {
      window.removeEventListener("topos:canvas-node", onNode);
      window.removeEventListener("topos:canvas-add", onLegacyAdd);
    };
  }, [persist]);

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
    const current = graphRef.current;
    commit({ ...current, nodes: [...current.nodes, node] });
    setSelectedIds([id]);
    setSelectedEdges([]);
  }

  const resetGraph = useCallback(() => {
    commit(cloneGraph(DEFAULT_GRAPH));
    setSelectedIds([]);
    setSelectedEdges([]);
    setEditingId(null);
    setNodeState({});
    requestAnimationFrame(() => fitView());
  }, [commit, fitView]);

  function connect(to: string) {
    if (!connectFrom || connectFrom === to) { setConnectFrom(null); return; }
    connectTwo(connectFrom, to);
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

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
      const command = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (command && key === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (command && key === "y") { e.preventDefault(); redo(); return; }
      if (command && key === "a") { e.preventDefault(); setSelectedIds(graphRef.current.nodes.map((n) => n.id)); setSelectedEdges([]); return; }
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
        setEditingId(null);
        setMenu(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, deleteSelected, duplicateNode, selectedIds, selectedEdges, selectedId]);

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

  function openMenuAt(event: MenuMouseEvent, node: CanvasNode | null) {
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
    if (item.id === "canvas.layout") { commit(autoLayout(graphRef.current)); requestAnimationFrame(() => fitView()); return; }
    if (item.id === "canvas.reset") { resetGraph(); return; }
    if (item.id === "node.rename" && item.payload) {
      const node = graphRef.current.nodes.find((n) => n.id === item.payload);
      if (node) startRename(node);
      return;
    }
    if (item.id === "node.delete") { if (item.payload) deleteNode(item.payload); return; }
    if (item.id === "node.duplicate") { if (item.payload) duplicateNode(item.payload); return; }
    if (item.id === "node.disconnect" && item.payload) {
      const current = graphRef.current;
      commit({ ...current, edges: current.edges.filter((edge) => edge.from !== item.payload && edge.to !== item.payload) });
    }
  }

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  // --- React Flow derivation: CanvasGraph -> flow nodes/edges via the adapter.
  const { nodes, edges } = useMemo(() => {
    const flow = graphToFlow(graph);
    return {
      nodes: flow.nodes.map((node): ToposFlowNode => ({
        ...node,
        selected: selectedIds.includes(node.id),
        width: NODE_WIDTH,
        height: NODE_H,
        data: {
          ...node.data,
          _status: nodeState[node.id],
          _accent: style.accent || KIND_ACCENT[node.data.kind],
          _opacity: style.opacity,
          _radius: style.radius,
          _editing: editingId === node.id,
          _draftLabel: editingId === node.id ? draftLabel : undefined,
          _onRenameStart: renameStartById,
          _onDraftLabelChange: setDraftLabel,
          _onRenameCommit: commitRename,
          _onRenameCancel: cancelRename,
          _onConnectFrom: connectFromById,
        },
      })),
      edges: flow.edges.map((edge): CanvasFlowEdge => ({
        ...edge,
        selected: selectedEdges.includes(edge.id),
        className: `edge-path${edge.data?.dashed ? " dashed" : ""}`,
        markerEnd: { type: MarkerType.ArrowClosed, color: "var(--function)" },
        labelStyle: { fill: "var(--text-muted)", fontSize: 9.5 },
        // No inline stroke: App.css owns edge colour
        // (.react-flow__edge-path, .react-flow__edge.selected .react-flow__edge-path)
        // and an inline constant would override the selected-edge rule.
        // The adapter's edge.style carries only strokeDasharray (dashed).
        style: {
          ...edge.style,
          strokeWidth: selectedEdges.includes(edge.id) ? 2.5 : 1.5,
        } as CSSProperties,
      })),
    };
  }, [graph, selectedIds, selectedEdges, nodeState, style, editingId, draftLabel, renameStartById, commitRename, cancelRename, connectFromById]);

  // --- React Flow change handling. Position changes update graph state only;
  // the single persisted write happens in persistDragStop below (C2), except
  // keyboard moves (no drag stop ever fires) which persist debounced.
  // Selection changesets must be applied here: in controlled mode RF
  // forwards marquee/click selection as `select` changes and does not update
  // its internal lookup unless we feed `selected` back through props, so
  // discarding them (the old behaviour) left onSelectionChange reading a
  // lookup that never changed. Select changes never persist the graph.
  function handleNodesChange(changes: NodeChangeset<ToposFlowNode>) {
    const selectChanges = changes.getByType("select");
    if (selectChanges.length) {
      const nextIds = applySelectionChanges(selectedIdsRef.current, selectChanges);
      if (nextIds.join("\u0000") !== selectedIdsRef.current.join("\u0000")) {
        // Optimistic ref update (commit pattern) so a second changeset
        // arriving before the re-render still applies on the latest ids;
        // the join-compare guards the onSelectionChange sync below against
        // loops, exactly as handleSelectionChange does.
        selectedIdsRef.current = nextIds;
        setSelectedIds(nextIds);
      }
    }
    // v13 changeset API: applyTo() is the successor of the removed
    // applyNodeChanges helper. Only position deltas are read from the result;
    // dimension changes are ignored here.
    const positionChanges = changes.getByType("position");
    const terminalNonDragging = positionChanges.some((change) => change.dragging === false)
      && !positionChanges.some((change) => change.dragging === true);
    const nextNodes = changes.applyTo(nodes);
    const currentPositions = new Map(nodes.map((node) => [node.id, node.position]));
    const positions = new Map<string, { x: number; y: number }>();
    for (const node of nextNodes) {
      const previous = currentPositions.get(node.id);
      if (previous && (previous.x !== node.position.x || previous.y !== node.position.y)) {
        positions.set(node.id, node.position);
      }
    }
    if (!positions.size) {
      // Final/abort changeset for a mouse drag carries positions already
      // applied by the intermediates, so the diff is empty. Normally the
      // drag-stop callback right after it writes; schedule only the
      // cancellable fallback so an aborted drag (no stop callback) still
      // persists and clears the latch instead of sticking it forever.
      if (terminalNonDragging && mouseDraggingRef.current) scheduleDebouncedPersist();
      return;
    }
    if (shouldPersistKeyboardMove(positionChanges, mouseDraggingRef.current)) {
      // Keyboard arrow move: apply, clear both latches (no drag-stop will
      // ever clear them), and persist debounced so key repeat coalesces.
      draggingRef.current = false;
      mouseDraggingRef.current = false;
      const next = dragStopGraph(graphRef.current, positions);
      graphRef.current = next;
      setGraph(next);
      scheduleDebouncedPersist();
      return;
    }
    draggingRef.current = true;
    setGraph((current) => dragStopGraph(current, positions));
    if (terminalNonDragging && mouseDraggingRef.current) scheduleDebouncedPersist();
  }

  // Edge selection arrives as `select` changesets here (marquee selects
  // edges touching selected nodes); apply them like node selection above.
  // There is no other edge change this surface reacts to (deletion is owned
  // by our Delete-key handler, and deleteKeyCode is null). Never persists.
  const handleEdgesChange: OnEdgesChange<CanvasFlowEdge> = useCallback((changes) => {
    const selectChanges = changes.getByType("select");
    if (!selectChanges.length) return;
    const nextIds = applySelectionChanges(selectedEdgesRef.current, selectChanges);
    if (nextIds.join("\u0000") !== selectedEdgesRef.current.join("\u0000")) {
      selectedEdgesRef.current = nextIds;
      setSelectedEdges(nextIds);
    }
  }, []);

  function persistDragStop(dragged: readonly ToposFlowNode[]) {
    if (!draggingRef.current) return;
    cancelScheduledPersist();
    draggingRef.current = false;
    mouseDraggingRef.current = false;
    const positions = new Map(dragged.map((node) => [node.id, node.position]));
    const next = dragStopGraph(graphRef.current, positions);
    graphRef.current = next;
    setGraph(next);
    persist(next);
  }

  const handleNodeDragStart: OnNodeDrag<ToposFlowNode> = useCallback(() => {
    draggingRef.current = true;
    mouseDraggingRef.current = true;
    // A pending keyboard/abort persist is superseded by this drag: the
    // drag-stop write (or the abort fallback) will include those positions.
    cancelScheduledPersist();
    setAddMenuOpen(false);
  }, [cancelScheduledPersist]);

  const handleNodeDragStop: OnNodeDrag<ToposFlowNode> = useCallback((_event, node, dragged) => {
    persistDragStop(dragged.length ? dragged : [node]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist]);

  const handleSelectionDragStop: SelectionDragHandler<ToposFlowNode> = useCallback((_event, dragged) => {
    persistDragStop(dragged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist]);

  function handleSelectionChange({ nodes: selNodes, edges: selEdges }: OnSelectionChangeParams<ToposFlowNode, CanvasFlowEdge>) {
    const ids = selNodes.map((node) => node.id);
    const edgeIds = selEdges.map((edge) => edge.id);
    if (ids.join("\u0000") !== selectedIdsRef.current.join("\u0000")) setSelectedIds(ids);
    if (edgeIds.join("\u0000") !== selectedEdgesRef.current.join("\u0000")) setSelectedEdges(edgeIds);
  }

  function handleNodeClick(event: ReactMouseEvent, node: ToposFlowNode) {
    if (connectFrom && connectFrom !== node.id) {
      connect(node.id);
      return;
    }
    // Shift-click is React Flow multi-selection (synced via onSelectionChange).
    if (event.shiftKey) return;
    const graphNode = graphRef.current.nodes.find((n) => n.id === node.id);
    if (graphNode && !selectedIdsRef.current.includes(node.id)) selectNode(graphNode);
  }

  function handleNodeDoubleClick(event: ReactMouseEvent, node: ToposFlowNode) {
    event.preventDefault();
    event.stopPropagation();
    const graphNode = graphRef.current.nodes.find((n) => n.id === node.id);
    if (!graphNode) return;
    selectNode(graphNode);
    setInspectorOpen(true);
    startRename(graphNode);
  }

  function handleConnect(connection: Connection) {
    if (connection.source && connection.target) connectTwo(connection.source, connection.target);
    setConnectFrom(null);
  }

  function isValidConnection(connection: Connection | CanvasFlowEdge): boolean {
    const { source, target } = connection;
    if (!source || !target || source === target) return false;
    const current = graphRef.current;
    return current.nodes.some((n) => n.id === source)
      && current.nodes.some((n) => n.id === target)
      && !current.edges.some((edge) => edge.from === source && edge.to === target);
  }

  function cycleControls() {
    setStyle((current) => ({ ...current, controls: current.controls === "expanded" ? "collapsed" : "expanded" }));
  }

  function setControls(controls: ControlsState) {
    setStyle((current) => ({ ...current, controls }));
  }

  function clearRunlog() {
    setEvents([]);
    setNodeState({});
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
          className="canvas work-fill"
          ref={canvasRef}
          tabIndex={0}
          onDragOver={(e) => { if (e.dataTransfer.types.includes("application/topos-node")) e.preventDefault(); }}
          onDrop={(e) => {
            const kind = e.dataTransfer.getData("application/topos-node") as NodeKind;
            if (!NODE_KINDS.includes(kind)) return;
            e.preventDefault();
            const at = flowPositionFromClient(e.clientX, e.clientY);
            addNode(kind, { x: Math.round(at.x - NODE_WIDTH / 2), y: Math.round(at.y - NODE_H / 2) });
          }}
          onDoubleClick={(e) => {
            // Double-click on empty pane adds a note there; double-click on a
            // node keeps the rename behaviour (handled by the node itself).
            const target = e.target as HTMLElement;
            if (target.closest(".react-flow__node, .react-flow__edge, .canvas-controls, .canvas-controls-tab, .react-flow__minimap, .canvas-hud, .canvas-left-tab, button, input, textarea, select")) return;
            const at = flowPositionFromClient(e.clientX, e.clientY);
            addNode("note", { x: Math.round(at.x - NODE_WIDTH / 2), y: Math.round(at.y - NODE_H / 2) });
          }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES_FOR_RF}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onNodeDragStart={handleNodeDragStart}
            onNodeDragStop={handleNodeDragStop}
            onSelectionDragStop={handleSelectionDragStop}
            onSelectionChange={handleSelectionChange}
            onNodeClick={handleNodeClick}
            onNodeDoubleClick={handleNodeDoubleClick}
            onNodeContextMenu={(event, node) => openMenuAt(event, graphRef.current.nodes.find((n) => n.id === node.id) ?? null)}
            onEdgeClick={(_event, edge) => selectEdge(edge.id)}
            onPaneClick={() => {
              setSelectedIds([]);
              setSelectedEdges([]);
              setConnectFrom(null);
              setAddMenuOpen(false);
            }}
            onPaneContextMenu={(event) => openMenuAt(event, null)}
            onConnect={handleConnect}
            isValidConnection={isValidConnection}
            onInit={(instance) => { void instance.fitView(FIT_VIEW_OPTIONS); }}
            onMove={(_event, nextViewport) => {
              viewportRef.current = nextViewport;
              setViewportState(nextViewport);
            }}
            snapToGrid
            snapGrid={[GRID, GRID]}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            deleteKeyCode={null}
            zoomOnDoubleClick={false}
            selectionKeyCode="Shift"
            multiSelectionKeyCode="Shift"
            defaultViewport={DEFAULT_VIEWPORT}
          >
            <Background
              className="canvas-background"
              variant={BackgroundVariant.Dots}
              gap={GRID}
              size={1}
              color="var(--border-color)"
            />
            <MiniMap
              className="minimap"
              position="bottom-right"
              pannable
              zoomable
              ariaLabel="Canvas minimap"
              bgColor="transparent"
              nodeColor={(node) => {
                const kind = (node.data as ToposFlowNodeData).kind;
                return selectedIds.includes(node.id) ? "var(--function)" : KIND_ACCENT[kind] || "var(--border-color)";
              }}
              nodeStrokeColor="var(--border-color)"
              nodeBorderRadius={Math.min(style.radius, 12)}
            />
          </ReactFlow>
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
                    <button className="rf-toolbar-btn" onClick={() => commit(autoLayout(graphRef.current))} title="Auto layout"><Icon name="layout" />Layout</button>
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
                    <input type="range" min="15" max="250" value={Math.round(viewport.zoom * 100)} aria-label="Canvas scale"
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
                    <span className="zoom">{Math.round(viewport.zoom * 100)}%</span>
                    <button className="rf-toolbar-btn" onClick={() => zoomCenter(1.15)} aria-label="Zoom in">+</button>
                    <button className="rf-toolbar-btn" onClick={fitView}>Fit</button>
                    <button className="rf-toolbar-btn" onClick={resetView}>100%</button>
                  </div>
                  <div className="canvas-controls-btns">
                    <button className="rf-toolbar-btn" aria-pressed={inspectorOpen} onClick={() => setInspectorOpen((v) => !v)}>Inspector</button>
                    <button className="rf-toolbar-btn" aria-pressed={showJson} onClick={() => { setShowJson((v) => !v); setInspectorOpen(true); }}>JSON</button>
                  </div>
                  <span className="hint">drag to pan · wheel to zoom · shift-drag to select · drag port to connect</span>
                </div>
              </>}
            </div>
          )}
          <div className="canvas-hud" aria-hidden="true">
            <span>{Math.round(viewport.x)}, {Math.round(viewport.y)}</span>
            <span>{Math.round(viewport.zoom * 100)}%</span>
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
      <CanvasRunPanel events={events} onClear={clearRunlog} />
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
