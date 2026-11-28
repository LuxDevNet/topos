import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  loadGraphSettings, saveGraphSettings, projectBrainNode,
  type BrainLink, type BrainNode, type GraphSettings,
} from "./lib/brain";

const RADIUS: Record<BrainNode["kind"], number> = {
  brain: 9, memory: 6, note: 5.5, canvas: 5, history: 4.5, bookmark: 4.5, site: 4,
};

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

  const projected = useMemo(() => nodes.map((node) => {
    const scaled = {
      ...node,
      x: node.x * settings.linkLength,
      y: node.y * settings.linkLength,
      z: node.z * settings.linkLength,
    };
    const p = projectBrainNode(scaled, rotation, zoom, size.w, size.h);
    return { ...p, x: p.x + pan.x, y: p.y + pan.y };
  }).sort((a, b) => b.depth - a.depth), [nodes, rotation, zoom, pan, size, settings.linkLength]);
  const positionById = useMemo(() => new Map(projected.map((p) => [p.node.id, p])), [projected]);
  const selectedNode = nodes.find((n) => n.id === selected);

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

  useEffect(() => {
    if (!spin) return;
    let raf = 0;
    const tick = () => {
      setRotation((r) => ({ ...r, y: r.y + 0.004 }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spin]);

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

  function startDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.button !== 1) return;
    const mode = e.button === 1 || e.shiftKey ? "pan" : "rotate";
    drag.current = {
      mode, x: e.clientX, y: e.clientY,
      rx: rotation.x, ry: rotation.y, px: pan.x, py: pan.y,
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
    setRotation({
      x: Math.max(-1.4, Math.min(1.4, d.rx + (e.clientY - d.y) * 0.006)),
      y: d.ry + (e.clientX - d.x) * 0.006,
    });
  }

  function endDrag(e: ReactPointerEvent<HTMLDivElement>) {
    drag.current = null;
    setPanning(false);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* jsdom */ }
  }

  function resetView() {
    setRotation({ x: -0.32, y: 0.65 });
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function centerOn(id: string) {
    const p = projected.find((item) => item.node.id === id);
    if (!p) return;
    setPan({
      x: size.w / 2 - (p.x - pan.x),
      y: size.h / 2 - (p.y - pan.y),
    });
  }

  function fitView() {
    if (!nodes.length) return;
    const scaled = nodes.map((node) => ({
      ...node,
      x: node.x * settings.linkLength,
      y: node.y * settings.linkLength,
      z: node.z * settings.linkLength,
    }));
    const points = scaled.map((node) => projectBrainNode(node, rotation, 1, size.w, size.h));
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
    if (kind === "memory") return settings.showMemoryLinks;
    if (kind === "keyword") return settings.showKeywordLinks;
    return settings.showContextLinks;
  }

  return (
    <div className={"brain-graph" + (panning ? " panning" : "") + (expanded ? " full" : "") + (className ? " " + className : "")}
      ref={hostRef}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      role="img"
      aria-label="3D context graph">
      <div className="brain-graph-controls" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-pressed={spin} onClick={() => setSpin((s) => !s)} title="Orbit the graph">Orbit</button>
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
      <svg viewBox={`0 0 ${Math.max(1, size.w)} ${Math.max(1, size.h)}`} preserveAspectRatio="xMidYMid meet">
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
            <path key={i} className={"brain-link l-" + link.kind}
              d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
              fill="none"
              style={{ opacity: 0.1 + Math.min(a.scale, b.scale) * 0.24 }} />
          );
        })}
        {projected.map(({ node, x, y, scale, depth }) => {
          const radius = RADIUS[node.kind] * scale * settings.nodeScale * (node.kind === "brain" ? 1.25 : 1);
          const showLabel = settings.showLabels && (node.kind === "brain" || node.id === selected || scale > 1.03 || depth < -160);
          return (
            <g key={node.id} className={"brain-node k-" + node.kind + (node.id === selected ? " on" : "")}
              transform={`translate(${x} ${y})`}
              onClick={(e) => { e.stopPropagation(); onSelect?.(node.id); }}
              onDoubleClick={(e) => { e.stopPropagation(); centerOn(node.id); }}
              style={{ cursor: onSelect ? "pointer" : "default" }}>
              <circle r={radius} />
              {showLabel && <text x={radius + 3} y={3}>{node.label.slice(0, 28)}</text>}
            </g>
          );
        })}
      </svg>
      <div className="brain-graph-foot">
        <span>{nodes.length} nodes · {links.length} links</span>
        <span>{selectedNode ? selectedNode.label : "drag rotates · shift-drag pans · double-click centers"}</span>
      </div>
    </div>
  );
}
