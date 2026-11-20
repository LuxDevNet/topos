// Element picker for in-place design editing: hover any Topos chrome element,
// see its stable selector and matching design token, then click to edit it.
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { cssSelector, matchToken } from "./lib/menu";
import { isColor } from "./lib/designCustom";

export interface PickedElement {
  selector: string;
  token: string | null;
  color: string | null;
  element: HTMLElement;
  x: number;
  y: number;
}

export interface ElementPickerProps {
  tokens: Array<{ key: string; value: string; color: boolean }>;
  onPick: (picked: PickedElement) => void;
  onCancel: () => void;
}

interface HoverInfo {
  selector: string;
  token: string | null;
  color: string | null;
  rect: { top: number; left: number; width: number; height: number };
  tip: { left: number; top: number };
}

function readElement(el: HTMLElement, x: number, y: number, tokens: ElementPickerProps["tokens"]): HoverInfo | null {
  if (!el || typeof el.getBoundingClientRect !== "function") return null;
  const cs = window.getComputedStyle(el);
  const candidates = [cs.color, cs.backgroundColor, cs.borderTopColor];
  const color = candidates.find((c) => isColor(c) && !/^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$/.test(c)) || null;
  const token = matchToken(candidates, tokens);
  const r = el.getBoundingClientRect();
  return {
    selector: cssSelector(el),
    token,
    color,
    rect: { top: r.top, left: r.left, width: r.width, height: r.height },
    tip: { left: Math.min(x + 14, window.innerWidth - 280), top: Math.min(y + 14, window.innerHeight - 60) },
  };
}

export default function ElementPicker({ tokens, onPick, onCancel }: ElementPickerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  // Keep listeners stable: callbacks and tokens can change without a remount.
  const propsRef = useRef({ tokens, onPick, onCancel });
  propsRef.current = { tokens, onPick, onCancel };

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => rootRef.current?.focus());

    function underlying(x: number, y: number): HTMLElement | null {
      const root = rootRef.current;
      if (root) root.style.pointerEvents = "none";
      const el = document.elementFromPoint(x, y) as HTMLElement | null;
      if (root) root.style.pointerEvents = "";
      return el && !root?.contains(el) ? el : null;
    }

    function onMove(e: PointerEvent) {
      const el = underlying(e.clientX, e.clientY);
      setHover(el ? readElement(el, e.clientX, e.clientY, propsRef.current.tokens) : null);
    }

    function onDownCapture(e: PointerEvent) {
      if (rootRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      const info = readElement(e.target as HTMLElement, e.clientX, e.clientY, propsRef.current.tokens);
      if (!info) return;
      propsRef.current.onPick({
        selector: info.selector,
        token: info.token,
        color: info.color,
        element: e.target as HTMLElement,
        x: e.clientX,
        y: e.clientY,
      });
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); propsRef.current.onCancel(); }
    }

    function onCtx(e: MouseEvent) {
      e.preventDefault();
      e.stopPropagation();
      propsRef.current.onCancel();
    }

    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerdown", onDownCapture, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("contextmenu", onCtx, true);
    return () => {
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onDownCapture, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("contextmenu", onCtx, true);
      if (previous && document.contains(previous)) previous.focus();
    };
  }, []);

  return (
    <div className="picker-root" ref={rootRef} tabIndex={0} role="dialog" aria-modal="true"
      aria-label="Element picker" onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
      <div className="picker-veil">
        <div className="picker-banner"><Icon name="wrench" /> Click an element to edit its design token · Esc to cancel</div>
      </div>
      {hover && (
        <>
          <div className="picker-highlight" style={{
            top: hover.rect.top, left: hover.rect.left,
            width: hover.rect.width, height: hover.rect.height,
          }} />
          <div className="picker-tip" style={{ left: hover.tip.left, top: hover.tip.top }}>
            <code>{hover.selector}</code>
            <span>{hover.token || hover.color || "no token match"}</span>
          </div>
        </>
      )}
    </div>
  );
}
