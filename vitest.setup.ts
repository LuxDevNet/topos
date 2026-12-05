// jsdom has no Range geometry, which @codemirror/view's measure view needs
// (range.getClientRects). Provide stable, empty shims so editor tests pass in
// any file order instead of depending on whichever file ran first.
if (typeof Range !== "undefined") {
  const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} } as DOMRectList);
  const rect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) });
  const rangeProto = Range.prototype as unknown as Record<string, unknown>;
  if (typeof rangeProto.getClientRects !== "function") rangeProto.getClientRects = rects;
  if (typeof rangeProto.getBoundingClientRect !== "function") rangeProto.getBoundingClientRect = rect;
}
if (typeof Element !== "undefined") {
  const elProto = Element.prototype as unknown as Record<string, unknown>;
  if (typeof elProto.getBoundingClientRect !== "function") {
    elProto.getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}), width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
  }
}

// React Flow (@xyflow/react, used by the canvas module) constructs a
// ResizeObserver via useResizeHandler whenever Canvas mounts; jsdom has no
// ResizeObserver, so every suite rendering Canvas threw a ReferenceError
// (change.swarm.canvas.reactflow.1 addendum, worker B1 — broke keys/focus
// suites). A no-op observer is sufficient for suites that do not assert on
// measured rendering; src/modules/Canvas.test.tsx installs its own
// entry-firing deterministic observer because its assertions need measured
// nodes/handles.
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as Record<string, unknown>).ResizeObserver = ResizeObserverStub;
}

// Deterministic DOM shims for React component tests.
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
if (!globalThis.requestAnimationFrame) globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0) as unknown as number;
if (!globalThis.cancelAnimationFrame) globalThis.cancelAnimationFrame = () => {};

// jsdom cannot navigate. Anchor clicks are asserted through their href in tests,
// so suppress the "Not implemented: navigation" noise without changing app code.
document.addEventListener("click", (event) => {
  const anchor = (event.target as Element | null)?.closest?.("a[href]");
  if (anchor) event.preventDefault();
}, true);

// Minimal localStorage polyfill for jsdom environments that don't expose it.
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    },
    configurable: true,
  });
}
