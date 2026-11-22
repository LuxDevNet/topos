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
