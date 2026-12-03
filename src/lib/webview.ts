// Native child-webview helpers. A Tauri child webview renders a real browser
// document, so sites that send X-Frame-Options or a frame-ancestors CSP load
// normally instead of being refused by an iframe.
export interface WebviewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Child webviews (positioned pages, pop-out windows, bounds, show/hide) exist
 * on desktop Tauri only. Android and iOS WebViews are a single surface, so
 * those hosts use the iframe path and the system browser for pop-outs.
 */
export function childWebviewsAllowed(tauri: boolean, userAgent: string): boolean {
  if (!tauri) return false;
  return !/Android|iPhone|iPad|iPod/i.test(userAgent);
}

export function supportsChildWebviews(): boolean {
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent || "";
  return childWebviewsAllowed(isTauriRuntime(), agent);
}

export function webviewLabel(tabId: string): string {
  return "topos_" + tabId.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export function boundsFromRect(rect: Pick<DOMRect, "left" | "top" | "width" | "height"> | null | undefined): WebviewBounds {
  if (!rect) return { x: 0, y: 0, width: 1, height: 1 };
  return {
    x: Math.max(0, Math.round(rect.left)),
    y: Math.max(0, Math.round(rect.top)),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  };
}

export function sameBounds(a: WebviewBounds | null, b: WebviewBounds | null): boolean {
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}
