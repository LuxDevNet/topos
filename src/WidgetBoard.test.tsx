import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WidgetBoard from "./WidgetBoard";
import type { Widget } from "./lib/widgets";

// jsdom has no pointer capture. The board calls it on the element that received
// pointerdown, so a shared stand-in records each request.
let capture: ReturnType<typeof vi.fn>;
let host: HTMLDivElement;
let root: Root;

const onMove = vi.fn();
const onResize = vi.fn();
const onClose = vi.fn();
const onFocus = vi.fn();

function widget(overrides: Partial<Widget> = {}): Widget {
  return { id: "w1", title: "Market updates", query: "market", body: "Steady today", x: 32, y: 48, w: 416, h: 304, source: "harness", ...overrides };
}

/** Mounts the board behind a parent that keeps the widget list, as App.tsx does. */
function Harness({ initial, active }: { initial: Widget[]; active: string | null }) {
  const [widgets, setWidgets] = useState(initial);
  const [activeId, setActiveId] = useState<string | null>(active);
  return (
    <WidgetBoard
      widgets={widgets}
      activeId={activeId}
      onMove={(id, x, y) => { onMove(id, x, y); setWidgets((list) => list.map((w) => (w.id === id ? { ...w, x, y } : w))); }}
      onResize={(id, w, h) => { onResize(id, w, h); setWidgets((list) => list.map((item) => (item.id === id ? { ...item, w, h } : item))); }}
      onClose={(id) => { onClose(id); setWidgets((list) => list.filter((w) => w.id !== id)); }}
      onFocus={(id) => { onFocus(id); setActiveId(id); }}
    />
  );
}

function render(node: ReactNode) {
  act(() => { root.render(node); });
}

function query(selector: string): HTMLElement {
  const el = host.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`missing element: ${selector}`);
  return el;
}

function all(selector: string): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(selector));
}

/** What the user sees: the placed position and size written on a pane. */
function box(pane: HTMLElement): string[] {
  return [pane.style.left, pane.style.top, pane.style.width, pane.style.height];
}

function pointer(el: Element, type: "pointerdown" | "pointermove" | "pointerup", clientX: number, clientY: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY });
  Object.defineProperty(event, "pointerId", { value: 7 });
  act(() => { el.dispatchEvent(event); });
}

function click(el: Element) {
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
}

function drag(el: Element, dx: number, dy: number) {
  pointer(el, "pointerdown", 400, 300);
  pointer(el, "pointermove", 400 + dx, 300 + dy);
  pointer(el, "pointerup", 400 + dx, 300 + dy);
}

function titles(selector: string): Array<string | null | undefined> {
  return all(selector).map((el) => el.textContent);
}

describe("WidgetBoard", () => {
  beforeEach(() => {
    capture = vi.fn();
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: capture, configurable: true, writable: true });
    onMove.mockReset();
    onResize.mockReset();
    onClose.mockReset();
    onFocus.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    delete (Element.prototype as { setPointerCapture?: unknown }).setPointerCapture;
  });

  it("renders given widgets", () => {
    render(<WidgetBoard widgets={[widget(), widget({ id: "w2", title: "Rail fares", x: 80, y: 96, w: 320, h: 240 })]}
      activeId={null} onMove={onMove} onResize={onResize} onClose={onClose} onFocus={onFocus} />);
    expect(all(".widget-pane")).toHaveLength(2);
    expect(titles(".widget-head b")).toEqual(["Market updates", "Rail fares"]);
    expect(titles(".widget-body")).toEqual(["Steady today", "Steady today"]);
    expect(box(all(".widget-pane")[1])).toEqual(["80px", "96px", "320px", "240px"]);
    expect(all('[aria-label="Resize Rail fares"]')).toHaveLength(1);
    expect(all('[aria-label="Close Rail fares"]')).toHaveLength(1);
  });

  it("renders the empty board", () => {
    render(<WidgetBoard widgets={[]} activeId={null} onMove={onMove} onResize={onResize} onClose={onClose} onFocus={onFocus} />);
    // No widgets means no board at all: there is nothing on screen to place.
    expect(host.querySelector(".widget-layer")).toBeNull();
    expect(host.querySelector(".widget-pane")).toBeNull();
    expect(host.childNodes.length).toBe(0);
  });

  it("pointer drag on the title bar moves the widget by the pointer delta", () => {
    render(<Harness initial={[widget()]} active={null} />);
    const head = query(".widget-head");
    const pane = query(".widget-pane");
    pointer(head, "pointerdown", 100, 120);
    expect(onFocus).toHaveBeenCalledWith("w1");
    expect(capture).toHaveBeenCalledWith(7);
    pointer(head, "pointermove", 148, 152);
    // The pointer travelled 48 right and 32 down, and so did the widget.
    expect(onMove).toHaveBeenLastCalledWith("w1", 80, 80);
    expect(box(pane)).toEqual(["80px", "80px", "416px", "304px"]);
    pointer(head, "pointerup", 148, 152);
    onMove.mockClear();
    pointer(head, "pointermove", 200, 200);
    // Released: moving over the title bar no longer drags.
    expect(onMove).not.toHaveBeenCalled();
    expect(box(pane)).toEqual(["80px", "80px", "416px", "304px"]);
    // A drag that ends off the 16px grid reports the snapped place.
    pointer(head, "pointerdown", 200, 200);
    pointer(head, "pointermove", 231, 217);
    expect(onMove).toHaveBeenLastCalledWith("w1", 112, 96);
    expect(box(pane)).toEqual(["112px", "96px", "416px", "304px"]);
  });

  it("resize grip changes the size within the minimums", () => {
    render(<Harness initial={[widget()]} active={null} />);
    const grip = query(".widget-grip");
    const pane = query(".widget-pane");
    drag(grip, 48, 32);
    expect(onResize).toHaveBeenLastCalledWith("w1", 464, 336);
    expect(box(pane)).toEqual(["32px", "48px", "464px", "336px"]);
    expect(onMove).not.toHaveBeenCalled();
    // Dragged far up and to the left, the pane stops at the 260 by 160 minimum.
    drag(grip, -240, -240);
    expect(onResize).toHaveBeenLastCalledWith("w1", 260, 160);
    expect(box(pane)).toEqual(["32px", "48px", "260px", "160px"]);
    // The minimums hold one axis at a time: width stays at 260 while height grows.
    drag(grip, -240, 48);
    expect(onResize).toHaveBeenLastCalledWith("w1", 260, 208);
    expect(box(pane)).toEqual(["32px", "48px", "260px", "208px"]);
    // A released grip no longer resizes.
    pointer(grip, "pointermove", 60, 60);
    expect(onResize).toHaveBeenLastCalledWith("w1", 260, 208);
  });

  it("close removes the widget", () => {
    render(<Harness initial={[widget(), widget({ id: "w2", title: "Rail fares" })]} active="w2" />);
    click(query('[aria-label="Close Market updates"]'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith("w1");
    expect(titles(".widget-head b")).toEqual(["Rail fares"]);
    expect(onMove).not.toHaveBeenCalled();
    expect(onResize).not.toHaveBeenCalled();
    // Pressing the close control must not also begin a drag of that widget.
    pointer(query('[aria-label="Close Rail fares"]'), "pointerdown", 60, 60);
    pointer(query(".widget-head"), "pointermove", 108, 92);
    expect(onMove).not.toHaveBeenCalled();
    expect(box(query(".widget-pane"))).toEqual(["32px", "48px", "416px", "304px"]);
  });

  it("focused widget carries the focus class", () => {
    render(<Harness initial={[widget(), widget({ id: "w2", title: "Rail fares" })]} active="w1" />);
    const focusedTitles = () => all(".widget-pane.focused").map((el) => el.querySelector("b")?.textContent);
    expect(focusedTitles()).toEqual(["Market updates"]);
    expect(all(".widget-pane")[1].className).toBe("widget-pane");
    // Pressing the other widget's title bar hands the focus over.
    pointer(all(".widget-head")[1], "pointerdown", 60, 60);
    expect(onFocus).toHaveBeenLastCalledWith("w2");
    expect(focusedTitles()).toEqual(["Rail fares"]);
    expect(all(".widget-pane")[0].className).toBe("widget-pane");
  });

  it("pointer events on the empty board change nothing", () => {
    render(<Harness initial={[widget()]} active="w1" />);
    const layer = query(".widget-layer");
    const pane = query(".widget-pane");
    const before = box(pane);
    for (const target of [layer, query(".widget-body")]) {
      pointer(target, "pointerdown", 300, 300);
      pointer(target, "pointermove", 372, 348);
      pointer(target, "pointerup", 372, 348);
    }
    expect(onMove).not.toHaveBeenCalled();
    expect(onResize).not.toHaveBeenCalled();
    expect(box(pane)).toEqual(before);
    expect(capture).not.toHaveBeenCalled();
  });
});
