// Deterministic structure tests for the canvas work surface (Polish Wave 2,
// change.polish.w2.one.work.surface.1). jsdom only: no network, clock, random
// value, or computed pixel-layout assertions.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Canvas, { applySelectionChanges, dragStopGraph, shouldPersistKeyboardMove } from "./Canvas";
import Code from "./Code";
import type { CanvasGraph } from "../lib/types";

// React Flow measures its wrapper/nodes with ResizeObserver, which jsdom does
// not provide. This shim reports one fixed 800x600 entry per observed element
// synchronously, so node internals/handles get measured deterministically
// (assertions check presence/counts, never pixel layout); the shim lives in
// this test file only.
class ResizeObserverMock {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const rect = { x: 0, y: 0, width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, toJSON: () => ({}) };
    const size = [{ inlineSize: 800, blockSize: 600 }];
    this.callback(
      [{ target, contentRect: rect, borderBoxSize: size, contentBoxSize: size, devicePixelContentBoxSize: size } as ResizeObserverEntry],
      this as unknown as ResizeObserver,
    );
  }
  unobserve() {}
  disconnect() {}
}
// The shared vitest.setup.ts installs a no-op ResizeObserver so suites that
// merely mount Canvas (keys/focus) do not throw; this suite asserts on
// measured nodes/handles/edges, so it overrides that stub with the
// entry-firing observer above.
(globalThis as unknown as Record<string, unknown>).ResizeObserver = ResizeObserverMock;

// React Flow reads the viewport zoom out of the computed CSS transform via
// DOMMatrixReadOnly (`.m22`), which jsdom does not provide. This mock parses
// matrix()/matrix3d() components deterministically; anything else is identity.
class DOMMatrixReadOnlyMock {
  a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
  m11 = 1; m12 = 0; m13 = 0; m14 = 0;
  m21 = 0; m22 = 1; m23 = 0; m24 = 0;
  m31 = 0; m32 = 0; m33 = 1; m34 = 0;
  m41 = 0; m42 = 0; m43 = 0; m44 = 1;
  constructor(init?: string) {
    const nums = typeof init === "string"
      ? (init.match(/-?[\d.]+(?:e[+-]?\d+)?/gi) ?? []).map(Number)
      : [];
    if (nums.length >= 6) {
      [this.a, this.b, this.c, this.d, this.e, this.f] = nums.slice(0, 6) as [number, number, number, number, number, number];
      this.m11 = this.a; this.m22 = this.d; this.m41 = this.e; this.m42 = this.f;
    } else if (nums.length === 4) {
      [this.a, this.b, this.c, this.d] = nums as [number, number, number, number];
      this.m11 = this.a; this.m22 = this.d;
    }
  }
}
if (typeof (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly === "undefined") {
  (globalThis as unknown as Record<string, unknown>).DOMMatrixReadOnly = DOMMatrixReadOnlyMock;
}

// React Flow only computes node handle bounds (needed to render edges) when
// the measured node has non-zero offset dimensions; jsdom reports 0 for
// every element. Report the canvas's fixed card/handle sizes for flow
// elements only, deterministically.
try {
  const offsetProto: object = typeof HTMLElement !== "undefined" ? HTMLElement.prototype : Element.prototype;
  Object.defineProperty(offsetProto, "offsetWidth", {
    configurable: true,
    get(this: Element) {
      if (this.classList?.contains("react-flow__node")) return 190;
      if (this.classList?.contains("react-flow__handle")) return 7;
      return 0;
    },
  });
  Object.defineProperty(offsetProto, "offsetHeight", {
    configurable: true,
    get(this: Element) {
      if (this.classList?.contains("react-flow__node")) return 98;
      if (this.classList?.contains("react-flow__handle")) return 7;
      return 0;
    },
  });
} catch { /* offset dimensions stay 0; edge rendering is then skipped by React Flow */ }

let host: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  act(() => { root.render(node); });
}

function click(el: Element) {
  act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
}

function type(el: Element, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function persistedGraph(): CanvasGraph | null {
  const raw = localStorage.getItem("topos.graph");
  return raw ? (JSON.parse(raw) as CanvasGraph) : null;
}

function controlButton(label: string): HTMLButtonElement {
  const controls = host.querySelector(".canvas-controls");
  const button = Array.from(controls!.querySelectorAll("button"))
    .find((el) => el.textContent?.trim() === label);
  if (!button) throw new Error(`missing canvas control: ${label}`);
  return button;
}

describe("Polish Wave 2 — one work surface (change.polish.w2.one.work.surface.1)", () => {
  beforeEach(() => {
    localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("test.polish.w2.canvasFill.dom: the canvas work root and its pane carry the fill classes", () => {
    render(<Canvas />);
    // The work root is .module.canvas-module: a height:100% flex child of .page.
    const moduleRoot = host.querySelector(":scope > .module.canvas-module");
    expect(moduleRoot).toBeTruthy();
    // .canvas-body is the flex fill body of the work root.
    const body = moduleRoot!.querySelector(":scope > .canvas-body.work-fill");
    expect(body).toBeTruthy();
    // The canvas pane is the flex fill child of .canvas-body and takes the
    // leftover space.
    const pane = body!.querySelector(":scope > .canvas.work-fill");
    expect(pane).toBeTruthy();
  });

  it("test.polish.w2.noNewFeatures.dom: Code toolbar and Canvas control labels match the main @ d4b4988 set", () => {
    // Item 19: the editor and the canvas pane are the page — no new editor
    // features. Both label sets are pinned to the lists captured on main.
    const CODE_TOOLBAR_LABELS = ["Open file", "New page", "Save", "Save as", "Format"];
    const CANVAS_CONTROL_LABELS = [
      "Run", "Undo", "Redo", "Layout",
      "Add node", "Delete selected", "Reset to default",
      "fit", "−", "+", "Fit", "100%",
      "Inspector", "JSON",
    ];

    render(<Code />);
    const toolbar = host.querySelector(".bar");
    expect(toolbar).toBeTruthy();
    const codeLabels = Array.from(toolbar!.querySelectorAll("button"))
      .map((button) => button.textContent?.trim() || "")
      .filter(Boolean);
    expect(codeLabels.sort()).toEqual([...CODE_TOOLBAR_LABELS].sort());

    render(<Canvas />);
    const controls = host.querySelector(".canvas-controls");
    expect(controls).toBeTruthy();
    const canvasLabels = Array.from(controls!.querySelectorAll("button"))
      .map((button) => button.textContent?.trim() || "")
      .filter(Boolean);
    expect(canvasLabels.sort()).toEqual([...CANVAS_CONTROL_LABELS].sort());
  });

  it("test.canvas.reactflow.dom: renders through React Flow with adapter nodes/edges, RF background + minimap, and the run panel", () => {
    render(<Canvas />);
    const pane = host.querySelector(".canvas.work-fill");
    expect(pane).toBeTruthy();
    expect(pane!.querySelector(".react-flow")).toBeTruthy();
    // Default graph (localStorage cleared in beforeEach): 4 nodes, 3 edges.
    const flowNodes = host.querySelectorAll(".react-flow__node");
    expect(flowNodes.length).toBe(4);
    expect(host.querySelectorAll(".react-flow__edge").length).toBe(3);
    const card = host.querySelector('[data-node-id="n1"].node.rf-node.kind-input');
    expect(card).toBeTruthy();
    expect(card!.textContent).toContain("Question");
    expect(host.querySelector('[data-node-id="n3"].kind-code')).toBeTruthy();
    // RF Background (dot grid) and MiniMap replace the hand-rolled SVG/CSS grid.
    expect(pane!.querySelector(".react-flow__background")).toBeTruthy();
    expect(pane!.querySelector(".react-flow__minimap")).toBeTruthy();
    // B8 run panel replaces the inline runlog section.
    expect(host.querySelector(".runlog.run-panel")).toBeTruthy();
    expect(host.textContent).toContain("No runs yet");
    expect(host.querySelector('button[aria-label="Clear run output"]')).toBeTruthy();
  });

  it("test.canvas.reactflow.save.on.commit: mount writes nothing; add-node and undo persist immediately", () => {
    render(<Canvas />);
    // C2: the old save-on-every-change effect is gone — mounting must not write.
    expect(persistedGraph()).toBeNull();

    const paletteCode = host.querySelector(".palette-node.kind-code");
    expect(paletteCode).toBeTruthy();
    click(paletteCode!);
    const afterAdd = persistedGraph();
    expect(afterAdd).toBeTruthy();
    expect(afterAdd!.nodes.length).toBe(5);
    expect(afterAdd!.nodes.some((n) => n.kind === "code" && n.label === "Code")).toBe(true);

    const undoButton = controlButton("Undo");
    expect(undoButton.disabled).toBe(false);
    click(undoButton);
    expect(persistedGraph()!.nodes.length).toBe(4);
  });

  it("test.canvas.reactflow.selection.edit.delete: node click drives the inspector; edits and Delete persist", () => {
    render(<Canvas />);
    const card = host.querySelector('[data-node-id="n3"]');
    expect(card).toBeTruthy();
    click(card!);
    // Inspector follows the React Flow selection.
    expect(host.querySelector(".inspector")!.textContent).toContain("Node: Code");
    const labelInput = host.querySelector<HTMLInputElement>(".inspector input");
    expect(labelInput).toBeTruthy();
    expect(labelInput!.value).toBe("Format");

    type(labelInput!, "Format edited");
    expect(persistedGraph()!.nodes.find((n) => n.id === "n3")?.label).toBe("Format edited");

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    });
    const afterDelete = persistedGraph()!;
    expect(afterDelete.nodes.some((n) => n.id === "n3")).toBe(false);
    // Edges touching the deleted node go with it; only n1->n2 survives.
    expect(afterDelete.edges.map((e) => e.id)).toEqual(["e1"]);
  });

  it("test.canvas.reactflow.drop: palette HTML5 drop adds a node of the dropped kind", () => {
    render(<Canvas />);
    const pane = host.querySelector(".canvas.work-fill");
    expect(pane).toBeTruthy();
    const drop = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
    Object.defineProperty(drop, "dataTransfer", {
      value: {
        types: ["application/topos-node"],
        getData: (type: string) => (type === "application/topos-node" ? "search" : ""),
      },
    });
    act(() => { pane!.dispatchEvent(drop); });
    const saved = persistedGraph();
    expect(saved).toBeTruthy();
    expect(saved!.nodes.length).toBe(5);
    expect(saved!.nodes.some((n) => n.kind === "search" && n.label === "Search" && n.id !== "n2")).toBe(true);
  });

  it("test.canvas.reactflow.save.on.drag.end: intermediate drag positions never write; drag stop writes exactly once", () => {
    render(<Canvas />);
    // Spy on the jsdom Storage instance itself: its setItem is an own
    // property, so spying on Storage.prototype would never be called.
    const setItem = vi.spyOn(window.localStorage, "setItem");
    const graphWrites = () => setItem.mock.calls.filter(([key]) => key === "topos.graph").length;
    try {
      const nodeEl = host.querySelector('.react-flow__node[data-id="n1"]');
      expect(nodeEl).toBeTruthy();
      // d3-drag (used by React Flow's XYDrag) registers mousedown/mousemove/
      // mouseup handlers and reads event.view for its window listeners, so
      // simulated events must carry `view: window` (the MouseEvent default
      // is null) or d3-drag throws inside its nodrag() helper.
      const fire = (base: "down" | "move" | "up", clientX: number, clientY: number, targets: EventTarget[]) => {
        for (const target of targets) {
          const event = new MouseEvent("mouse" + base, {
            bubbles: true, cancelable: true, clientX, clientY, button: 0,
          });
          // jsdom rejects the `view` constructor member across realms; shadow
          // the prototype getter on the instance instead.
          Object.defineProperty(event, "view", { value: window });
          target.dispatchEvent(event);
        }
      };
      act(() => { fire("down", 100, 100, [nodeEl!]); });
      act(() => { fire("move", 160, 170, [nodeEl!, document, window]); });
      act(() => { fire("move", 220, 240, [nodeEl!, document, window]); });
      // C2: no persistence while the drag is still in flight.
      expect(graphWrites()).toBe(0);
      expect(persistedGraph()).toBeNull();
      act(() => { fire("up", 220, 240, [nodeEl!, document, window]); });
      expect(graphWrites()).toBe(1);
      const saved = persistedGraph();
      expect(saved).toBeTruthy();
      const moved = saved!.nodes.find((n) => n.id === "n1")!;
      expect(Number.isFinite(moved.x)).toBe(true);
      expect(Number.isFinite(moved.y)).toBe(true);
      expect(moved.x === 60 && moved.y === 80).toBe(false);
      // snapToGrid [22, 22] applies to the persisted drag-stop position.
      expect(moved.x % 22).toBe(0);
      expect(moved.y % 22).toBe(0);
    } finally {
      setItem.mockRestore();
    }
  });

  it("test.canvas.reactflow.dragStopGraph: drag-stop positions round and leave every other field untouched", () => {
    const graph: CanvasGraph = {
      nodes: [
        { id: "a", kind: "input", label: "A", x: 10, y: 20, value: "v" },
        { id: "b", kind: "code", label: "B", x: 110, y: 20, value: "return 1;", disabled: true },
      ],
      edges: [{ id: "e", from: "a", to: "b", label: "x", dashed: true }],
    };
    const next = dragStopGraph(graph, new Map([["a", { x: 44.6, y: 66.2 }]]));
    expect(next.nodes[0]).toEqual({ id: "a", kind: "input", label: "A", x: 45, y: 66, value: "v" });
    expect(next.nodes[1]).toBe(graph.nodes[1]);
    expect(next.edges).toBe(graph.edges);
    // Pure: the input graph is not mutated.
    expect(graph.nodes[0]!.x).toBe(10);
  });

  it("test.canvas.reactflow.save.on.keyboard.move: arrow-key moves persist debounced exactly once", () => {
    render(<Canvas />);
    const setItem = vi.spyOn(window.localStorage, "setItem");
    const graphWrites = () => setItem.mock.calls.filter(([key]) => key === "topos.graph").length;
    try {
      // Select via the a11y path itself (focus + Enter), not a click: the
      // drag test above leaves RF's preventNextClick capture suppressor on
      // window, which would eat a synthetic click dispatched here.
      const wrapper0 = host.querySelector<HTMLElement>('.react-flow__node[data-id="n1"]');
      expect(wrapper0).toBeTruthy();
      act(() => { wrapper0!.focus(); });
      act(() => {
        wrapper0!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      });
      expect(host.querySelector('.react-flow__node[data-id="n1"]')!.className).toContain("selected");
      // The node is selected, so React Flow's a11y keydown handler moves it
      // (updateNodePositions with dragging:false, no drag-stop callback).
      // Re-query the wrapper per press: the click re-renders the node list,
      // so a wrapper captured beforehand can be a stale element.
      // Fake timers only around the debounce window, restored in finally:
      // advancing them is the deterministic clock for this assertion.
      vi.useFakeTimers();
      const arrow = () => {
        const wrapper = host.querySelector<HTMLElement>('.react-flow__node[data-id="n1"]');
        expect(wrapper).toBeTruthy();
        act(() => { wrapper!.focus(); });
        act(() => {
          wrapper!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
        });
      };
      arrow();
      arrow();
      // Debounced: key repeat must not write per keypress.
      expect(graphWrites()).toBe(0);
      expect(persistedGraph()).toBeNull();
      act(() => { vi.advanceTimersByTime(250); });
      expect(graphWrites()).toBe(1);
      const saved = persistedGraph();
      expect(saved).toBeTruthy();
      const moved = saved!.nodes.find((n) => n.id === "n1")!;
      // Two ArrowRight moves from (60, 80); RF snaps position to the 22px
      // grid on both axes, so x 60->110 and y 80->88.
      expect(moved.x).toBe(110);
      expect(moved.y).toBe(88);
    } finally {
      vi.useRealTimers();
      setItem.mockRestore();
    }
  });

  it("test.canvas.reactflow.selection.marquee: shift-drag feeds select changesets back into Canvas state", () => {
    render(<Canvas />);
    const setItem = vi.spyOn(window.localStorage, "setItem");
    const graphWrites = () => setItem.mock.calls.filter(([key]) => key === "topos.graph").length;
    try {
      // Same harness pattern as ui.test.tsx's marquee test: RF converts
      // selection pointers through the wrapper rect and drives the marquee
      // from pointer events on .react-flow__pane while Shift is held.
      const rect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
      const canvasEl = host.querySelector(".canvas");
      Object.defineProperty(canvasEl, "getBoundingClientRect", { value: rect });
      Object.defineProperty(host.querySelector(".react-flow"), "getBoundingClientRect", { value: rect });
      const pane = host.querySelector(".react-flow__pane")!;
      const firePointer = (type: "pointerdown" | "pointermove" | "pointerup", clientX: number, clientY: number) => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY });
        Object.defineProperties(event, {
          view: { value: window },
          pointerType: { value: "mouse" },
          isPrimary: { value: true },
          pointerId: { value: 1 },
        });
        pane.dispatchEvent(event);
      };
      act(() => {
        pane.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", code: "ShiftLeft", bubbles: true, shiftKey: true }));
      });
      expect(pane.className).toContain("selection");
      act(() => {
        firePointer("pointerdown", 30, 30);
        firePointer("pointermove", 720, 420);
      });
      act(() => { firePointer("pointerup", 720, 420); });
      act(() => {
        pane.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", code: "ShiftLeft", bubbles: true }));
      });
      expect(host.querySelector(".react-flow__nodesselection")).not.toBeNull();
      // The fix: select changesets reach Canvas selectedIds, so cards and
      // RF wrappers carry .selected and the inspector follows.
      const selectedCards = host.querySelectorAll(".node.selected");
      const selectedIds = Array.from(selectedCards).map((el) => el.getAttribute("data-node-id"));
      expect(selectedIds).toContain("n1");
      expect(selectedIds).toContain("n2");
      expect(host.querySelectorAll(".react-flow__node.selected").length).toBeGreaterThanOrEqual(2);
      // The marquee also selects the edges touching those nodes, and the
      // inspector prioritises a selected edge over a selected node.
      expect(host.querySelector(".inspector")!.textContent).toContain("Edge");
      // Selection alone never persists the graph.
      expect(graphWrites()).toBe(0);
      expect(persistedGraph()).toBeNull();
    } finally {
      setItem.mockRestore();
    }
  });

  it("test.canvas.reactflow.edge.stroke.css: edge path carries stroke-width inline but no stroke colour (CSS governs)", () => {
    render(<Canvas />);
    const path = host.querySelector('.react-flow__edge[data-id="e1"] .react-flow__edge-path');
    expect(path).toBeTruthy();
    const style = path!.getAttribute("style") || "";
    expect(style).toContain("stroke-width");
    expect(style).not.toContain("stroke:");
  });
});

describe("keyboard-move persist decision + selection changeset application (pure)", () => {
  it("shouldPersistKeyboardMove: only explicit non-dragging changes with no mouse drag persist", () => {
    // Keyboard a11y move (RF emits dragging:false, no drag stop).
    expect(shouldPersistKeyboardMove([{ dragging: false }], false)).toBe(true);
    expect(shouldPersistKeyboardMove([{ dragging: false }, { dragging: false }], false)).toBe(true);
    // An appended change without a dragging flag (e.g. parent-expand) does
    // not block the keyboard move.
    expect(shouldPersistKeyboardMove([{ dragging: false }, {}], false)).toBe(true);
    // Mouse-drag intermediates carry dragging:true — never persist here.
    expect(shouldPersistKeyboardMove([{ dragging: true }], false)).toBe(false);
    expect(shouldPersistKeyboardMove([{ dragging: true }], true)).toBe(false);
    // Final mouse changeset is dragging:false but a mouse drag is active;
    // the drag-stop handler owns that write.
    expect(shouldPersistKeyboardMove([{ dragging: false }], true)).toBe(false);
    // Mixed and flag-less changesets never persist from this path.
    expect(shouldPersistKeyboardMove([{ dragging: false }, { dragging: true }], false)).toBe(false);
    expect(shouldPersistKeyboardMove([{}], false)).toBe(false);
    expect(shouldPersistKeyboardMove([], false)).toBe(false);
  });

  it("applySelectionChanges: applies select changesets in order without duplicates", () => {
    expect(applySelectionChanges([], [
      { id: "n2", selected: true },
      { id: "n1", selected: true },
      { id: "n2", selected: true },
    ])).toEqual(["n2", "n1"]);
    expect(applySelectionChanges(["n1", "n2"], [{ id: "n1", selected: false }])).toEqual(["n2"]);
    expect(applySelectionChanges(["n1", "n2"], [
      { id: "n1", selected: false },
      { id: "n1", selected: true },
    ])).toEqual(["n2", "n1"]);
    expect(applySelectionChanges(["n1"], [{ id: "n9", selected: false }])).toEqual(["n1"]);
    expect(applySelectionChanges([], [])).toEqual([]);
  });
});
