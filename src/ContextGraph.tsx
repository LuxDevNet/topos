import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  loadGraphSettings, saveGraphSettings, projectBrainNode,
  type BrainLink, type BrainNode, type GraphSettings, type ProjectedNode,
} from "./lib/brain";
import { layoutBrainGraph } from "./lib/brainLayout";

const RADIUS: Record<BrainNode["kind"], number> = {
  brain: 9, memory: 6, note: 5.5, canvas: 5, history: 4.5, bookmark: 4.5, site: 4,
};

// Stable seed for layoutBrainGraph: the same nodes/links always lay out
// identically, on every render and every mount.
const BRAIN_LAYOUT_SEED = "brain-layout";

// Legend dot fills live in App.css (`.brain-legend i.<kind>` variants);
// the legend <i> below carries its kind as its class — no inline fill map.

const ARROW_VECTORS: Record<string, { dx: number; dy: number }> = {
  ArrowRight: { dx: 1, dy: 0 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowUp: { dx: 0, dy: -1 },
};

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function linkVisibleFor(settings: GraphSettings, kind: BrainLink["kind"]): boolean {
  if (kind === "memory") return settings.showMemoryLinks;
  if (kind === "keyword") return settings.showKeywordLinks;
  return settings.showContextLinks;
}

export default function ContextGraph({ nodes, links, selected, onSelect, width = 340, height = 240, className = "" }: {
  nodes: BrainNode[];
  links: BrainLink[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  width?: number;
  height?: number;
  className?: string;
}) {
  const [rotation, setRotation] = useState({ x: -0.32, y: 0.65 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState({ w: width, h: height });
  const [panning, setPanning] = useState(false);
  const [spin, setSpin] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [settings, setSettings] = useState<GraphSettings>(() => loadGraphSettings());
  const [showSettings, setShowSettings] = useState(false);
  const drag = useRef<{ mode: "rotate" | "pan"; x: number; y: number; rx: number; ry: number; px: number; py: number } | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  // Live orbit angle. The spin rAF loop advances this ref and writes projected
  // node/link transforms straight to the DOM; React state (`rotation`) is only
  // committed once, when spinning stops or a drag takes over, so a spin frame
  // never re-renders the SVG.
  const rotationRef = useRef({ x: -0.32, y: 0.65 });
  // Mirror of the `spin` state for reads that must see the live angle (the
  // projection below and the keyboard/center handlers). Synced synchronously
  // in toggleSpin/startDrag — before the setSpin render — and backstopped by
  // an effect, so it never disagrees with `spin` at render or event time.
  const spinRef = useRef(false);
  const nodeRefs = useRef(new Map<string, SVGGElement>());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  // K1 integration: lay out once per nodes/links input, in unit space.
  // Downstream (projection, spin loop, fit, keyboard nav via `projected`)
  // consumes laidOutNodes transparently — ids/labels/kinds/meta are
  // unchanged, only positions move — and `settings.linkLength` scaling is
  // applied afterwards, in the projection memos below. layoutBrainGraph
  // handles empty/single-node inputs; the length guard keeps the empty
  // case from even entering the layout.
  const laidOutNodes = useMemo(
    () => (nodes.length === 0 ? nodes : layoutBrainGraph(nodes, links, { seed: BRAIN_LAYOUT_SEED })),
    [nodes, links],
  );
  const liveRef = useRef({ laidOutNodes, links, pan, zoom, size, settings });
  useEffect(() => {
    liveRef.current = { laidOutNodes, links, pan, zoom, size, settings };
  });
  useEffect(() => {
    spinRef.current = spin;
  }, [spin]);

  // The one scaling/projection path, parameterised by orbit angle so the
  // memo, the live mid-spin derivation, and the keyboard/center handlers
  // below can never drift apart.
  const computeProjected = useCallback((effectiveRotation: { x: number; y: number }): ProjectedNode[] => (
    laidOutNodes.map((node) => {
      const scaled = {
        ...node,
        x: node.x * settings.linkLength,
        y: node.y * settings.linkLength,
        z: node.z * settings.linkLength,
      };
      const p = projectBrainNode(scaled, effectiveRotation, zoom, size.w, size.h);
      return { ...p, x: p.x + pan.x, y: p.y + pan.y };
    }).sort((a, b) => b.depth - a.depth)
  ), [laidOutNodes, zoom, pan, size, settings.linkLength]);
  const projectedMemo = useMemo(
    () => computeProjected(spinRef.current ? rotationRef.current : rotation),
    [computeProjected, rotation, spin],
  );
  // While spinning, rotationRef advances frame-by-frame with no React
  // render, so the committed `rotation` state behind the memo is stale. Any
  // render that does happen mid-spin (zoom, resize, focus, settings, ...)
  // must project from the live ref angle — otherwise transforms snap back
  // for that render and keyboard/centerOn read pre-spin positions. Refs do
  // not invalidate the memo on unrelated-dep rerenders (e.g. focus), so
  // derive fresh while spinning; when stopped, use the memo, whose
  // `rotation` is exactly the commit-on-stop angle.
  const projected = spinRef.current ? computeProjected(rotationRef.current) : projectedMemo;
  const positionById = useMemo(() => new Map(projected.map((p) => [p.node.id, p])), [projected]);
  const presentKinds = useMemo(
    () => (Object.keys(RADIUS) as BrainNode["kind"][]).filter((kind) => laidOutNodes.some((n) => n.kind === kind)),
    [laidOutNodes],
  );
  const selectedNode = laidOutNodes.find((n) => n.id === selected);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) setSize({ w: rect.width, h: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Advance the live projection for one spin frame by mutating DOM transforms
  // (node `translate(...)`/radius and link paths) inside the <svg> directly.
  // Paint (depth) order is refreshed by the single commit render on stop.
  function applySpinProjection() {
    const svg = svgRef.current;
    if (!svg) return;
    const { laidOutNodes: liveNodes, links: liveLinks, pan: livePan, zoom: liveZoom, size: liveSize, settings: liveSettings } = liveRef.current;
    const byId = new Map<string, ProjectedNode>();
    for (const node of liveNodes) {
      const scaled = {
        ...node,
        x: node.x * liveSettings.linkLength,
        y: node.y * liveSettings.linkLength,
        z: node.z * liveSettings.linkLength,
      };
      const p = projectBrainNode(scaled, rotationRef.current, liveZoom, liveSize.w, liveSize.h);
      byId.set(node.id, { ...p, x: p.x + livePan.x, y: p.y + livePan.y });
    }
    const visibleLinks = liveLinks.filter((link) => linkVisibleFor(liveSettings, link.kind));
    // Look each path up by its rendered `data-link-index` (its index into
    // visibleLinks), never by DOM position: the render skips links with a
    // missing endpoint, so DOM order compresses after a dangling link and
    // positional mapping would hand later paths the wrong endpoints.
    svg.querySelectorAll<SVGPathElement>("[data-brain-link]").forEach((pathEl) => {
      const indexAttr = pathEl.getAttribute("data-link-index");
      const linkIndex = indexAttr === null ? NaN : Number(indexAttr);
      if (!Number.isInteger(linkIndex)) return;
      const link = visibleLinks[linkIndex];
      const a = link ? byId.get(link.source) : undefined;
      const b = link ? byId.get(link.target) : undefined;
      if (!a || !b) return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy) || 1;
      const bend = liveSettings.linkTension * 60 * Math.min(a.scale, b.scale);
      const mx = (a.x + b.x) / 2 - (dy / length) * bend;
      const my = (a.y + b.y) / 2 + (dx / length) * bend;
      pathEl.setAttribute("d", `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`);
    });
    svg.querySelectorAll<SVGGElement>("[data-brain-node]").forEach((el) => {
      const id = el.getAttribute("data-brain-node");
      const p = id ? byId.get(id) : undefined;
      if (!p) return;
      el.setAttribute("transform", `translate(${p.x} ${p.y})`);
      // Update every circle in the <g>: the visible one gets the projected
      // radius, the invisible hit circle (rendered first, class "hit")
      // keeps r = Math.max(radius, 12). Selecting only querySelector(
      // "circle") would hit the hit circle and freeze the visible radius.
      const radius = RADIUS[p.node.kind] * p.scale * liveSettings.nodeScale * (p.node.kind === "brain" ? 1.25 : 1);
      el.querySelectorAll("circle").forEach((circle) => {
        circle.setAttribute("r", String(circle.classList.contains("hit") ? Math.max(radius, 12) : radius));
      });
    });
  }

  useEffect(() => {
    if (!spin || prefersReducedMotion()) return;
    let active = true;
    let raf = 0;
    const tick = () => {
      if (!active || prefersReducedMotion()) return;
      rotationRef.current = { ...rotationRef.current, y: rotationRef.current.y + 0.004 };
      applySpinProjection();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(raf);
    };
  }, [spin]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      setZoom((z) => Math.max(0.35, Math.min(4, z * Math.exp(-e.deltaY * 0.0015))));
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setExpanded(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  function update(patch: Partial<GraphSettings>) {
    setSettings((current) => {
      const next = { ...current, ...patch };
      saveGraphSettings(next);
      return next;
    });
  }

  // Commit the live spin angle to React state exactly once (spin stop, drag
  // takeover). Returns the committed rotation so callers can use it now,
  // before the state update renders.
  function commitRotation() {
    const next = { ...rotationRef.current };
    rotationRef.current = next;
    setRotation(next);
    return next;
  }

  function toggleSpin() {
    if (spin) {
      spinRef.current = false;
      setSpin(false);
      commitRotation();
      return;
    }
    // Reduced motion: never auto-spin, and do not leave the button pressed.
    if (prefersReducedMotion()) {
      spinRef.current = false;
      setSpin(false);
      return;
    }
    rotationRef.current = { ...rotation };
    spinRef.current = true;
    setSpin(true);
  }

  function startDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.button !== 1) return;
    const mode = e.button === 1 || e.shiftKey ? "pan" : "rotate";
    const base = spin ? commitRotation() : rotation;
    if (spin) { spinRef.current = false; setSpin(false); }
    drag.current = {
      mode, x: e.clientX, y: e.clientY,
      rx: base.x, ry: base.y, px: pan.x, py: pan.y,
    };
    setPanning(true);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  function moveDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const d = drag.current;
    if (d.mode === "pan") {
      setPan({ x: d.px + (e.clientX - d.x), y: d.py + (e.clientY - d.y) });
      return;
    }
    const next = {
      x: Math.max(-1.4, Math.min(1.4, d.rx + (e.clientY - d.y) * 0.006)),
      y: d.ry + (e.clientX - d.x) * 0.006,
    };
    rotationRef.current = next;
    setRotation(next);
  }

  function endDrag(e: ReactPointerEvent<HTMLDivElement>) {
    drag.current = null;
    setPanning(false);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  function resetView() {
    const next = { x: -0.32, y: 0.65 };
    rotationRef.current = next;
    setRotation(next);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function onNodeKeyDown(e: ReactKeyboardEvent<SVGGElement>, id: string) {
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      e.stopPropagation();
      onSelect?.(id);
      return;
    }
    const vector = ARROW_VECTORS[e.key];
    if (!vector) return;
    e.preventDefault();
    e.stopPropagation();
    // Mid-spin, navigate from the live ref angle, not the angle captured
    // when this handler was last rendered.
    const liveProjected = spinRef.current ? computeProjected(rotationRef.current) : projected;
    const current = liveProjected.find((p) => p.node.id === id);
    if (!current) return;
    // Nearest node strictly in the arrow direction, weighted so a node near
    // the arrow axis beats a nearer node far off-axis. Deterministic ties:
    // shorter Euclidean distance, then node id.
    let best: { id: string; score: number; distance: number } | null = null;
    for (const candidate of liveProjected) {
      if (candidate.node.id === id) continue;
      const dx = candidate.x - current.x;
      const dy = candidate.y - current.y;
      const primary = dx * vector.dx + dy * vector.dy;
      if (primary <= 0) continue;
      const perp = Math.abs(dx * vector.dy - dy * vector.dx);
      const score = primary + 2 * perp;
      const distance = Math.hypot(dx, dy);
      if (!best || score < best.score
        || (score === best.score && (distance < best.distance
          || (distance === best.distance && candidate.node.id < best.id)))) {
        best = { id: candidate.node.id, score, distance };
      }
    }
    if (best) {
      setFocusedId(best.id);
      nodeRefs.current.get(best.id)?.focus?.();
    }
  }

  function centerOn(id: string) {
    const liveProjected = spinRef.current ? computeProjected(rotationRef.current) : projected;
    const p = liveProjected.find((item) => item.node.id === id);
    if (!p) return;
    setPan({
      x: size.w / 2 - (p.x - pan.x),
      y: size.h / 2 - (p.y - pan.y),
    });
  }

  function fitView() {
    if (!laidOutNodes.length) return;
    const scaled = laidOutNodes.map((node) => ({
      ...node,
      x: node.x * settings.linkLength,
      y: node.y * settings.linkLength,
      z: node.z * settings.linkLength,
    }));
    const fitRotation = spin ? rotationRef.current : rotation;
    const points = scaled.map((node) => projectBrainNode(node, fitRotation, 1, size.w, size.h));
    const minX = Math.min(...points.map((p) => p.x));
    const maxX = Math.max(...points.map((p) => p.x));
    const minY = Math.min(...points.map((p) => p.y));
    const maxY = Math.max(...points.map((p) => p.y));
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const zoomFit = Math.max(0.35, Math.min(4, Math.min((size.w - 100) / width, (size.h - 100) / height)));
    const cx = (minX + maxX) / 2 - size.w / 2;
    const cy = (minY + maxY) / 2 - size.h / 2;
    setZoom(zoomFit);
    setPan({ x: -cx * zoomFit, y: -cy * zoomFit });
  }

  useEffect(() => {
    if (!expanded) return;
    const raf = requestAnimationFrame(() => fitView());
    return () => cancelAnimationFrame(raf);
  }, [expanded, size.w, size.h]); // eslint-disable-line react-hooks/exhaustive-deps

  function linkVisible(kind: BrainLink["kind"]): boolean {
    return linkVisibleFor(settings, kind);
  }

  return (
    <div className={"brain-graph" + (panning ? " panning" : "") + (expanded ? " full" : "") + (className ? " " + className : "")}
      ref={hostRef}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      role="group"
      aria-label="3D context graph">
      <div className="brain-graph-controls" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-pressed={spin} onClick={toggleSpin} title="Orbit the graph">Orbit</button>
        <button onClick={resetView} title="Reset rotation, zoom and pan">Reset</button>
        <button onClick={() => setZoom((z) => Math.min(4, z * 1.2))} title="Zoom in">+</button>
        <button onClick={() => setZoom((z) => Math.max(0.35, z / 1.2))} title="Zoom out">−</button>
        <button onClick={fitView} title="Fit the graph in the view">Fit</button>
        <button aria-pressed={expanded} onClick={() => { setShowSettings(false); setExpanded((v) => !v); }} title="Toggle full screen">{expanded ? "Exit" : "Full"}</button>
        <button aria-pressed={showSettings} onClick={() => setShowSettings((v) => !v)} title="Graph settings">Settings</button>
      </div>
      {showSettings && (
        <div className="brain-graph-settings" onPointerDown={(e) => e.stopPropagation()}>
          <label>Node size<input type="range" min="0.5" max="2" step="0.1" value={settings.nodeScale}
            onChange={(e) => update({ nodeScale: Number(e.target.value) })} /></label>
          <label>Link length<input type="range" min="0.5" max="2" step="0.1" value={settings.linkLength}
            onChange={(e) => update({ linkLength: Number(e.target.value) })} /></label>
          <label>Link tension<input type="range" min="0" max="1" step="0.05" value={settings.linkTension}
            onChange={(e) => update({ linkTension: Number(e.target.value) })} /></label>
          <label className="check"><input type="checkbox" checked={settings.showLabels}
            onChange={(e) => update({ showLabels: e.target.checked })} />Labels</label>
          <label className="check"><input type="checkbox" checked={settings.showContextLinks}
            onChange={(e) => update({ showContextLinks: e.target.checked })} />Context links</label>
          <label className="check"><input type="checkbox" checked={settings.showMemoryLinks}
            onChange={(e) => update({ showMemoryLinks: e.target.checked })} />Memory links</label>
          <label className="check"><input type="checkbox" checked={settings.showKeywordLinks}
            onChange={(e) => update({ showKeywordLinks: e.target.checked })} />Keyword links</label>
        </div>
      )}
      <svg ref={svgRef} viewBox={`0 0 ${Math.max(1, size.w)} ${Math.max(1, size.h)}`} preserveAspectRatio="xMidYMid meet">
        {links.filter((link) => linkVisible(link.kind)).map((link, i) => {
          const a = positionById.get(link.source);
          const b = positionById.get(link.target);
          if (!a || !b) return null;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const length = Math.hypot(dx, dy) || 1;
          const bend = settings.linkTension * 60 * Math.min(a.scale, b.scale);
          const mx = (a.x + b.x) / 2 - (dy / length) * bend;
          const my = (a.y + b.y) / 2 + (dx / length) * bend;
          return (
            <path key={i} data-brain-link={i} data-link-index={i} className={"brain-link l-" + link.kind}
              d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
              fill="none"
              style={{ opacity: 0.1 + Math.min(a.scale, b.scale) * 0.24 }} />
          );
        })}
        {projected.map(({ node, x, y, scale, depth }) => {
          const radius = RADIUS[node.kind] * scale * settings.nodeScale * (node.kind === "brain" ? 1.25 : 1);
          const showLabel = settings.showLabels && (node.kind === "brain" || node.id === selected || scale > 1.03 || depth < -160);
          const focused = focusedId === node.id;
          return (
            <g key={node.id} data-brain-node={node.id}
              ref={(el) => { if (el) nodeRefs.current.set(node.id, el); else nodeRefs.current.delete(node.id); }}
              className={"brain-node k-" + node.kind + (node.id === selected ? " on" : "") + (focused ? " focused" : "")}
              transform={`translate(${x} ${y})`}
              tabIndex={0}
              role="button"
              aria-label={node.label}
              onFocus={() => setFocusedId(node.id)}
              onBlur={() => setFocusedId((cur) => (cur === node.id ? null : cur))}
              onKeyDown={(e) => onNodeKeyDown(e, node.id)}
              onClick={(e) => { e.stopPropagation(); onSelect?.(node.id); }}
              onDoubleClick={(e) => { e.stopPropagation(); centerOn(node.id); }}
              style={{ cursor: onSelect ? "pointer" : "default" }}>
              <circle className="hit" r={Math.max(radius, 12)} fill="transparent" pointerEvents="all" />
              <circle r={radius} />
              {showLabel && <text x={radius + 3} y={3}>{node.label.slice(0, 28)}</text>}
            </g>
          );
        })}
      </svg>
      {presentKinds.length > 0 && (
        <div className="brain-graph-legend brain-legend" role="list" aria-label="Graph legend: node kinds">
          {presentKinds.map((kind) => (
            <span key={kind} className="brain-graph-legend-item" role="listitem" data-kind={kind}>
              <i className={kind} />{kind}
            </span>
          ))}
        </div>
      )}
      <div className="brain-graph-foot">
        <span>{nodes.length} nodes · {links.length} links</span>
        <span>{selectedNode ? selectedNode.label : "drag rotates · shift-drag pans · double-click centers · arrows move · Enter selects"}</span>
      </div>
    </div>
  );
}
