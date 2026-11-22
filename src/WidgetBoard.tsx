import { useRef } from "react";
import type { Widget } from "./lib/widgets";
import { snap } from "./lib/widgets";

export default function WidgetBoard({
  widgets,
  activeId,
  onMove,
  onResize,
  onClose,
  onFocus,
}: {
  widgets: Widget[];
  activeId: string | null;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, w: number, h: number) => void;
  onClose: (id: string) => void;
  onFocus: (id: string) => void;
}) {
  const drag = useRef<{ id: string; x: number; y: number; px: number; py: number; mode: "move" | "resize"; w: number; h: number } | null>(null);

  function pointerDown(e: React.PointerEvent, widget: Widget, mode: "move" | "resize") {
    if (mode === "move" && (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus(widget.id);
    drag.current = { id: widget.id, x: widget.x, y: widget.y, px: e.clientX, py: e.clientY, mode, w: widget.w, h: widget.h };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function pointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (d.mode === "move") onMove(d.id, snap(d.x + dx), snap(d.y + dy));
    else onResize(d.id, Math.max(260, snap(d.w + dx)), Math.max(160, snap(d.h + dy)));
  }

  function pointerUp() { drag.current = null; }

  if (!widgets.length) return null;
  return (
    <div className="widget-layer" aria-label="Placed widgets">
      {widgets.map((w) => (
        <section
          key={w.id}
          className={"widget-pane" + (activeId === w.id ? " focused" : "")}
          style={{ left: w.x, top: w.y, width: w.w, height: w.h }}
          onPointerDown={() => onFocus(w.id)}
        >
          <header
            className="widget-head"
            onPointerDown={(e) => pointerDown(e, w, "move")}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
          >
            <b>{w.title}</b>
            <span>widget</span>
            <button type="button" aria-label={"Close " + w.title} onClick={() => onClose(w.id)}>×</button>
          </header>
          <div className="widget-body">{w.body}</div>
          <button
            type="button"
            className="widget-grip"
            aria-label={"Resize " + w.title}
            onPointerDown={(e) => pointerDown(e, w, "resize")}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
          />
        </section>
      ))}
    </div>
  );
}
