import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ContextGraph from "./ContextGraph";
import { loadGraphSettings, projectBrainNode, type BrainNode } from "./lib/brain";
import { layoutBrainGraph } from "./lib/brainLayout";

// The layout is the production implementation; the spy only records the
// call so the K1 test can assert ContextGraph fed it the props (patterned
// on src/keys.test.tsx). Every other test exercises the real layout too.
vi.mock("./lib/brainLayout", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./lib/brainLayout")>();
  return { ...actual, layoutBrainGraph: vi.fn(actual.layoutBrainGraph) };
});

const layoutCall = vi.mocked(layoutBrainGraph);

const nodes: BrainNode[] = [
  { id: "brain", label: "Brain", kind: "brain", x: 0, y: 0, z: 0 },
  { id: "n1", label: "Paris note", kind: "note", x: 120, y: 40, z: 10 },
];
const links = [{ source: "brain", target: "n1", kind: "context" as const }];

let host: HTMLDivElement;
let root: Root;

describe("3D context graph", () => {
  beforeEach(() => {
    layoutCall.mockClear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("renders nodes and links and reports selection", () => {
    const onSelect = vi.fn();
    act(() => { root.render(<ContextGraph nodes={nodes} links={links} onSelect={onSelect} width={300} height={200} />); });
    expect(host.querySelectorAll(".brain-node")).toHaveLength(2);
    expect(host.querySelectorAll(".brain-link")).toHaveLength(1);
    act(() => { host.querySelector<SVGGElement>(".brain-node.k-note")!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(onSelect).toHaveBeenCalledWith("n1");
  });

  it("a11y hit area: each g.brain-node contains circle.hit with r>=12 before the visible circle", () => {
    const onSelect = vi.fn();
    act(() => { root.render(<ContextGraph nodes={nodes} links={links} onSelect={onSelect} width={300} height={200} />); });
    const nodeEls = [...host.querySelectorAll(".brain-node")];
    expect(nodeEls).toHaveLength(2);
    for (const el of nodeEls) {
      const hit = el.querySelector("circle.hit");
      expect(hit).not.toBeNull();
      expect(Number(hit!.getAttribute("r"))).toBeGreaterThanOrEqual(12);
      expect(hit!.getAttribute("fill")).toBe("transparent");
      // Hit circle is rendered first, inside the focusable <g>, so taps on
      // it land on the node; the visible circle keeps its projected radius.
      const circles = [...el.querySelectorAll("circle")];
      expect(circles[0]).toBe(hit);
      const visible = el.querySelector("circle:not(.hit)");
      expect(visible).not.toBeNull();
      expect(Number(hit!.getAttribute("r"))).toBe(Math.max(Number(visible!.getAttribute("r")), 12));
    }
    // A click on the hit area bubbles to the <g> handler and selects.
    const hitN1 = host.querySelector('[data-brain-node="n1"] circle.hit')!;
    act(() => { hitN1.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(onSelect).toHaveBeenCalledWith("n1");
  });

  it("test.brain.graph: offers orbit, full-screen, zoom and graph settings controls", () => {
    act(() => { root.render(<ContextGraph nodes={nodes} links={links} width={300} height={200} />); });
    const buttons = [...host.querySelectorAll(".brain-graph-controls button")];
    const orbit = buttons.find((b) => b.textContent === "Orbit")!;
    act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(orbit.getAttribute("aria-pressed")).toBe("true");
    act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(orbit.getAttribute("aria-pressed")).toBe("false");

    const full = buttons.find((b) => b.textContent === "Full")!;
    act(() => { full.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(host.querySelector(".brain-graph.full")).not.toBeNull();
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(host.querySelector(".brain-graph.full")).toBeNull();

    const settings = buttons.find((b) => b.textContent === "Settings")!;
    act(() => { settings.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(host.querySelector(".brain-graph-settings")).not.toBeNull();
    const reset = buttons.find((b) => b.textContent === "Reset")!;
    act(() => { reset.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(host.querySelector(".brain-graph")).not.toBeNull();
  });

  it("keyboard: nodes are focusable, Enter/Space select, arrows move focus spatially", () => {
    const onSelect = vi.fn();
    const kbNodes: BrainNode[] = [
      { id: "centre", label: "Centre", kind: "brain", x: 0, y: 0, z: 0 },
      { id: "right", label: "Right note", kind: "note", x: 120, y: 0, z: 0 },
      { id: "below", label: "Below note", kind: "note", x: 0, y: 120, z: 0 },
    ];
    act(() => { root.render(<ContextGraph nodes={kbNodes} links={[]} onSelect={onSelect} width={300} height={200} />); });
    const centre = host.querySelector('[data-brain-node="centre"]')!;
    const right = host.querySelector('[data-brain-node="right"]')!;
    const below = host.querySelector('[data-brain-node="below"]')!;
    expect(centre.getAttribute("tabindex")).toBe("0");
    expect(centre.getAttribute("role")).toBe("button");

    const key = (el: Element, k: string) => act(() => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    });
    key(centre, "Enter");
    expect(onSelect).toHaveBeenLastCalledWith("centre");
    key(centre, " ");
    expect(onSelect).toHaveBeenLastCalledWith("centre");
    expect(onSelect).toHaveBeenCalledTimes(2);

    key(centre, "ArrowRight");
    expect(right.classList.contains("focused")).toBe(true);
    // The focus ring is painted by `.brain-node.focused circle:not(.hit)`
    // in App.css — the visible circle itself carries no inline style.
    expect(right.querySelector("circle:not(.hit)")!.getAttribute("style")).toBeNull();
    expect(document.activeElement).toBe(right);

    key(centre, "ArrowDown");
    expect(below.classList.contains("focused")).toBe(true);
    expect(document.activeElement).toBe(below);

    // No candidate to the left: focus stays where it was.
    key(centre, "ArrowLeft");
    expect(below.classList.contains("focused")).toBe(true);
  });

  it("legend: lists present kinds in RADIUS order with a colour dot each", () => {
    const legendNodes: BrainNode[] = [
      { id: "n1", label: "A note", kind: "note", x: 10, y: 0, z: 0 },
      { id: "brain", label: "Brain", kind: "brain", x: 0, y: 0, z: 0 },
      { id: "m1", label: "A memory", kind: "memory", x: -10, y: 0, z: 0 },
    ];
    act(() => { root.render(<ContextGraph nodes={legendNodes} links={[]} width={300} height={200} />); });
    const items = [...host.querySelectorAll(".brain-graph-legend-item")];
    expect(items.map((el) => el.getAttribute("data-kind"))).toEqual(["brain", "memory", "note"]);
    // Positioning/layout/fill come from the App.css classes, not inline
    // styles: container and items carry no style attribute, and each dot
    // <i> is coloured via its kind class (`.brain-legend i.<kind>`).
    expect(host.querySelector(".brain-graph-legend")!.getAttribute("style")).toBeNull();
    for (const item of items) {
      const dot = item.querySelector("i")!;
      expect(dot).not.toBeNull();
      expect(item.getAttribute("style")).toBeNull();
      expect(dot.classList.contains(item.getAttribute("data-kind")!)).toBe(true);
      expect(dot.getAttribute("style")).toBeNull();
      expect(item.textContent).toContain(item.getAttribute("data-kind"));
    }
    expect(host.querySelector(".brain-graph-legend .brain-graph-legend-item[data-kind='memory'] i")).not.toBeNull();
  });

  it("layout: applies layoutBrainGraph to the props before projection", () => {
    // Every non-brain node starts coincident at the origin and the brain
    // starts far away, so any separation — and the brain sitting dead
    // centre — can only come from the layout. The a–b link is the only
    // link, so a/b should also end up nearer each other than the
    // unlinked pairs (mirrors the brainLayout distance assertions).
    const layoutNodes: BrainNode[] = [
      { id: "brain", label: "Brain", kind: "brain", x: 500, y: -300, z: 250 },
      { id: "a", label: "A note", kind: "note", x: 0, y: 0, z: 0 },
      { id: "b", label: "B note", kind: "note", x: 0, y: 0, z: 0 },
      { id: "c", label: "C note", kind: "note", x: 0, y: 0, z: 0 },
      { id: "d", label: "D note", kind: "note", x: 0, y: 0, z: 0 },
    ];
    const layoutLinks = [{ source: "a", target: "b", kind: "context" as const }];
    act(() => { root.render(<ContextGraph nodes={layoutNodes} links={layoutLinks} width={300} height={200} />); });

    expect(layoutCall).toHaveBeenCalledWith(layoutNodes, layoutLinks, { seed: "brain-layout" });

    const screenPos = (id: string): [number, number] => {
      const transform = host.querySelector(`[data-brain-node="${id}"]`)!.getAttribute("transform")!;
      const match = /translate\((-?[\d.eE+-]+) (-?[\d.eE+-]+)\)/.exec(transform);
      if (!match) throw new Error(`no translate in transform: ${transform}`);
      return [Number(match[1]), Number(match[2])];
    };
    const distance = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]);

    // Brain pinned at the origin by the layout => view centre (300x200),
    // despite its far-away input position.
    expect(screenPos("brain")).toEqual([150, 100]);
    // Coincident inputs separate, and labels/kinds flow through unchanged.
    const a = screenPos("a");
    const b = screenPos("b");
    const c = screenPos("c");
    const d = screenPos("d");
    expect(a).not.toEqual([150, 100]);
    expect(distance(a, b)).toBeGreaterThan(0);
    expect(host.querySelector('[data-brain-node="a"]')!.getAttribute("class")).toContain("k-note");
    expect(host.querySelector('[data-brain-node="a"]')!.getAttribute("aria-label")).toBe("A note");
    // Linked pair ends up nearer (in projection) than unlinked pairs.
    expect(distance(a, b)).toBeLessThan(distance(a, c));
    expect(distance(a, b)).toBeLessThan(distance(b, c));
    expect(distance(a, b)).toBeLessThan(distance(c, d));
    // The props themselves are not mutated by rendering/layout.
    expect(layoutNodes[0]).toMatchObject({ x: 500, y: -300, z: 250 });
    expect(layoutNodes[1]).toMatchObject({ x: 0, y: 0, z: 0 });
  });

  it("layout: empty and single-node inputs render without breaking", () => {
    act(() => { root.render(<ContextGraph nodes={[]} links={[]} width={300} height={200} />); });
    expect(host.querySelectorAll(".brain-node")).toHaveLength(0);
    expect(layoutCall).not.toHaveBeenCalled();

    const single: BrainNode[] = [
      { id: "brain", label: "Brain", kind: "brain", x: 42, y: 42, z: 42 },
    ];
    act(() => { root.render(<ContextGraph nodes={single} links={[]} width={300} height={200} />); });
    expect(host.querySelectorAll(".brain-node")).toHaveLength(1);
    expect(layoutCall).toHaveBeenCalledWith(single, [], { seed: "brain-layout" });
    expect(host.querySelector('[data-brain-node="brain"]')!.getAttribute("transform")).toBe("translate(150 100)");
  });

  it("orbit spin: rAF advances transforms directly on the same DOM nodes, commit on stop", () => {
    const originalRaf = globalThis.requestAnimationFrame;
    const originalCancel = globalThis.cancelAnimationFrame;
    let rafCb: FrameRequestCallback | null = null;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => { rafCb = cb; return 1; }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
    try {
      act(() => { root.render(<ContextGraph nodes={nodes} links={links} width={300} height={200} />); });
      const beforeEl = host.querySelector<SVGGElement>('[data-brain-node="n1"]')!;
      const beforeTransform = beforeEl.getAttribute("transform");
      const beforeLink = host.querySelector(".brain-link")!.getAttribute("d");
      const orbit = [...host.querySelectorAll(".brain-graph-controls button")].find((b) => b.textContent === "Orbit")!;
      act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      expect(orbit.getAttribute("aria-pressed")).toBe("true");
      expect(rafCb).not.toBeNull();
      act(() => { rafCb!(0); });
      const afterEl = host.querySelector('[data-brain-node="n1"]')!;
      expect(afterEl).toBe(beforeEl);
      expect(afterEl.getAttribute("transform")).not.toBe(beforeTransform);
      expect(host.querySelector(".brain-link")!.getAttribute("d")).not.toBe(beforeLink);
      expect(rafCb).not.toBeNull();

      act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      expect(orbit.getAttribute("aria-pressed")).toBe("false");
      // Committed rotation is a valid rendered transform for the same node.
      expect(host.querySelector('[data-brain-node="n1"]')!.getAttribute("transform")).toMatch(/^translate\(/);
    } finally {
      globalThis.requestAnimationFrame = originalRaf;
      globalThis.cancelAnimationFrame = originalCancel;
    }
  });

  it("orbit spin: mid-spin zoom re-render does not snap back to the pre-spin angle", () => {
    const originalRaf = globalThis.requestAnimationFrame;
    const originalCancel = globalThis.cancelAnimationFrame;
    let rafCb: FrameRequestCallback | null = null;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => { rafCb = cb; return 1; }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
    try {
      act(() => { root.render(<ContextGraph nodes={nodes} links={links} width={300} height={200} />); });
      const screenPos = (id: string): [number, number] => {
        const transform = host.querySelector(`[data-brain-node="${id}"]`)!.getAttribute("transform")!;
        const match = /translate\((-?[\d.eE+-]+) (-?[\d.eE+-]+)\)/.exec(transform);
        if (!match) throw new Error(`no translate in transform: ${transform}`);
        return [Number(match[1]), Number(match[2])];
      };
      const preSpinPos = screenPos("n1");
      const buttons = [...host.querySelectorAll(".brain-graph-controls button")];
      const orbit = buttons.find((b) => b.textContent === "Orbit")!;
      act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      expect(orbit.getAttribute("aria-pressed")).toBe("true");
      // Advance the rAF loop well past the pre-spin angle (rotationRef.y
      // moves +0.004 per frame; DOM transforms are written directly).
      const frames = 250;
      for (let i = 0; i < frames; i++) act(() => { rafCb!(0); });
      expect(screenPos("n1")).not.toEqual(preSpinPos);

      // Where the node would sit at the new zoom (1.2) under the live spun
      // angle vs under the stale pre-spin angle.
      const laidOutN1 = layoutBrainGraph(nodes, links, { seed: "brain-layout" }).find((n) => n.id === "n1")!;
      const { linkLength } = loadGraphSettings();
      const scaledN1 = {
        ...laidOutN1,
        x: laidOutN1.x * linkLength,
        y: laidOutN1.y * linkLength,
        z: laidOutN1.z * linkLength,
      };
      const spunAtZoom = projectBrainNode(scaledN1, { x: -0.32, y: 0.65 + frames * 0.004 }, 1.2, 300, 200);
      const staleAtZoom = projectBrainNode(scaledN1, { x: -0.32, y: 0.65 }, 1.2, 300, 200);

      // Zoom in while still spinning: this re-renders, and the projection
      // must come from rotationRef (spun), not the committed rotation state.
      const zoomIn = buttons.find((b) => b.textContent === "+")!;
      act(() => { zoomIn.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      expect(orbit.getAttribute("aria-pressed")).toBe("true");
      const afterZoomPos = screenPos("n1");
      expect(afterZoomPos[0]).toBeCloseTo(spunAtZoom.x, 4);
      expect(afterZoomPos[1]).toBeCloseTo(spunAtZoom.y, 4);
      expect(Math.hypot(afterZoomPos[0] - staleAtZoom.x, afterZoomPos[1] - staleAtZoom.y)).toBeGreaterThan(1);
    } finally {
      globalThis.requestAnimationFrame = originalRaf;
      globalThis.cancelAnimationFrame = originalCancel;
    }
  });

  it("orbit spin: dangling links do not shift later link endpoints", () => {
    const originalRaf = globalThis.requestAnimationFrame;
    const originalCancel = globalThis.cancelAnimationFrame;
    let rafCb: FrameRequestCallback | null = null;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => { rafCb = cb; return 1; }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
    try {
      const spinNodes: BrainNode[] = [
        { id: "brain", label: "Brain", kind: "brain", x: 0, y: 0, z: 0 },
        { id: "n1", label: "One", kind: "note", x: 120, y: 40, z: 10 },
        { id: "n2", label: "Two", kind: "note", x: -80, y: 60, z: -20 },
      ];
      // Index 0 dangles (ghost is not a node) and renders nothing; the two
      // real links keep their visibleLinks indices 1 and 2.
      const spinLinks = [
        { source: "ghost", target: "n1", kind: "context" as const },
        { source: "brain", target: "n1", kind: "context" as const },
        { source: "brain", target: "n2", kind: "context" as const },
      ];
      act(() => { root.render(<ContextGraph nodes={spinNodes} links={spinLinks} width={300} height={200} />); });
      const paths = () => [...host.querySelectorAll<SVGPathElement>("[data-brain-link]")];
      expect(paths()).toHaveLength(2);
      expect(paths().map((p) => p.getAttribute("data-link-index"))).toEqual(["1", "2"]);

      const screenPos = (id: string): [number, number] => {
        const transform = host.querySelector(`[data-brain-node="${id}"]`)!.getAttribute("transform")!;
        const match = /translate\((-?[\d.eE+-]+) (-?[\d.eE+-]+)\)/.exec(transform);
        if (!match) throw new Error(`no translate in transform: ${transform}`);
        return [Number(match[1]), Number(match[2])];
      };
      // Path geometry is `M ax ay Q mx my bx by`; endpoints must sit exactly
      // on their source/target node transforms.
      const expectPathBetween = (domIndex: number, source: string, target: string) => {
        const nums = paths()[domIndex].getAttribute("d")!.match(/-?[\d.eE+-]+/g)!.map(Number);
        const a = screenPos(source);
        const b = screenPos(target);
        expect(nums[0]).toBeCloseTo(a[0]);
        expect(nums[1]).toBeCloseTo(a[1]);
        expect(nums[4]).toBeCloseTo(b[0]);
        expect(nums[5]).toBeCloseTo(b[1]);
      };
      expectPathBetween(0, "brain", "n1");
      expectPathBetween(1, "brain", "n2");
      const preSpinEnd = paths()[0].getAttribute("d")!.match(/-?[\d.eE+-]+/g)!.map(Number).slice(4);

      const orbit = [...host.querySelectorAll(".brain-graph-controls button")].find((b) => b.textContent === "Orbit")!;
      act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      expect(orbit.getAttribute("aria-pressed")).toBe("true");
      for (let i = 0; i < 100; i++) act(() => { rafCb!(0); });

      // After spinning, each path still joins its own endpoints — positional
      // DOM-order mapping would give the second path n1's end (and leave the
      // first path untouched via the dangling ghost link).
      expectPathBetween(0, "brain", "n1");
      expectPathBetween(1, "brain", "n2");
      const spunEnd = paths()[0].getAttribute("d")!.match(/-?[\d.eE+-]+/g)!.map(Number).slice(4);
      expect(spunEnd).not.toEqual(preSpinEnd);
    } finally {
      globalThis.requestAnimationFrame = originalRaf;
      globalThis.cancelAnimationFrame = originalCancel;
    }
  });

  it("orbit spin: never starts when prefers-reduced-motion is set", () => {
    const originalRaf = globalThis.requestAnimationFrame;
    const originalMatchMedia = window.matchMedia;
    let rafScheduled = false;
    globalThis.requestAnimationFrame = (() => { rafScheduled = true; return 1; }) as typeof requestAnimationFrame;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: query.includes("reduce"),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    try {
      act(() => { root.render(<ContextGraph nodes={nodes} links={links} width={300} height={200} />); });
      const orbit = [...host.querySelectorAll(".brain-graph-controls button")].find((b) => b.textContent === "Orbit")!;
      act(() => { orbit.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      expect(orbit.getAttribute("aria-pressed")).toBe("false");
      expect(rafScheduled).toBe(false);
      expect(host.querySelector('[data-brain-node="n1"]')).not.toBeNull();
    } finally {
      globalThis.requestAnimationFrame = originalRaf;
      if (typeof originalMatchMedia === "function") {
        Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: originalMatchMedia });
      } else {
        Reflect.deleteProperty(window, "matchMedia");
      }
    }
  });
});
