import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { boundsFromRect, sameBounds, supportsChildWebviews, webviewLabel, type WebviewBounds } from "../lib/webview";
import { loadScrollMap, saveScrollMap } from "../lib/workspace";

/** Open a URL in a native Topos WebView (falls back to the system browser). */
export function openPopout(url: string) {
  if (!supportsChildWebviews()) {
    void openUrl(url).catch(() => {});
    return;
  }
  try {
    new WebviewWindow(`web_${Date.now()}`, {
      url,
      title: "Topos — Web",
      width: 1120,
      height: 760,
      minWidth: 480,
      minHeight: 360,
      resizable: true,
      decorations: true,
    });
  } catch {
    void openUrl(url).catch(() => {});
  }
}

export type BrowserProps = {
  initialUrl?: string;
  tabId?: string;
  suspended?: boolean;
  onNativeError?: (message: string) => void;
};

/**
 * A real browser page. In the desktop runtime this is a native child webview
 * positioned over the content area, so frame-blocking sites load normally. In
 * a plain browser (tests, browser-only preview) it falls back to an iframe and
 * the legacy URL bar.
 */
export default function Browser({ initialUrl, tabId, suspended = false, onNativeError }: BrowserProps = {}) {
  const start = initialUrl || "https://www.google.com";
  const native = supportsChildWebviews();
  const [input, setInput] = useState(start);
  const [frameUrl, setFrameUrl] = useState(start);
  const [error, setError] = useState("");
  const hostRef = useRef<HTMLDivElement>(null);
  const boundsRef = useRef<WebviewBounds | null>(null);
  const createdRef = useRef(false);
  const lastUrlRef = useRef(start);
  const restoredRef = useRef(false);
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const label = webviewLabel(tabId || "browser.viewport");

  function go() {
    let u = input.trim();
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    setFrameUrl(u);
  }

  // The in-page view is an iframe outside Tauri, so sites that send
  // X-Frame-Options or frame-ancestors 'none' legitimately refuse to render.
  // A pop-out WebviewWindow has its own WebView and is not subject to those rules.
  function openInWindow() { openPopout(frameUrl); }

  useEffect(() => {
    if (!native) return;
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let observer: ResizeObserver | null = null;

    const applyBounds = async (show: boolean) => {
      const bounds = boundsFromRect(host.getBoundingClientRect());
      if (sameBounds(bounds, boundsRef.current) && createdRef.current) {
        if (!show) await invoke("webview_hide", { label }).catch(() => {});
        return;
      }
      boundsRef.current = bounds;
      try {
        if (!createdRef.current) {
          await invoke("webview_create", {
            label, url: start,
            x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
            visible: show,
          });
          createdRef.current = true;
        } else {
          await invoke("webview_set_bounds", {
            label, x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
          });
          if (show) await invoke("webview_show", { label });
          else await invoke("webview_hide", { label });
        }
        if (disposed) return;
        setError("");
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(message);
        onNativeError?.(`Native page unavailable: ${message}`);
      }
    };

    void applyBounds(!suspendedRef.current);
    if (typeof ResizeObserver === "function") {
      observer = new ResizeObserver(() => { void applyBounds(!suspendedRef.current); });
      observer.observe(host);
    }
    const onResize = () => { void applyBounds(!suspendedRef.current); };
    window.addEventListener("resize", onResize);

    return () => {
      disposed = true;
      observer?.disconnect();
      window.removeEventListener("resize", onResize);
      if (tabId) {
        void invoke<number>("webview_get_scroll", { label })
          .then((value) => {
            const map = loadScrollMap();
            map[tabId] = Math.max(0, Number(value) || 0);
            saveScrollMap(map);
          })
          .catch(() => {});
      }
      void invoke("webview_hide", { label }).catch(() => {});
    };
    // The child webview is created once per mounted tab; URL changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label, native, tabId]);

  useEffect(() => {
    if (!native || !createdRef.current) return;
    if (!/^https?:/i.test(frameUrl)) return;
    if (lastUrlRef.current === frameUrl) return;
    lastUrlRef.current = frameUrl;
    void invoke("webview_navigate", { label, url: frameUrl }).catch((cause) => {
      setError(cause instanceof Error ? cause.message : String(cause));
    });
  }, [frameUrl, label, native]);

  // Internal link clicks are reported by the host; remembering the URL here
  // stops the prop change from navigating a second time and reloading the page.
  useEffect(() => {
    if (!native) return;
    function onPage(event: Event) {
      const detail = (event as CustomEvent<{ label?: string; url?: string; phase?: string }>).detail;
      if (detail?.label === label && detail.url) lastUrlRef.current = detail.url;
      if (detail?.label === label && !restoredRef.current && /Finished/i.test(detail?.phase || "") && tabId) {
        restoredRef.current = true;
        const saved = loadScrollMap()[tabId] || 0;
        if (saved > 0) {
          window.setTimeout(() => {
            void invoke("webview_set_scroll", { label, y: saved }).catch(() => {});
          }, 120);
        }
      }
    }
    window.addEventListener("topos:webview-page", onPage);
    return () => window.removeEventListener("topos:webview-page", onPage);
  }, [label, native, tabId]);

  useEffect(() => {
    if (!native || !createdRef.current) return;
    void invoke(suspended ? "webview_hide" : "webview_show", { label }).catch(() => {});
  }, [suspended, label, native]);

  useEffect(() => {
    setFrameUrl(start);
    setInput(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  if (native) {
    return (
      <div className="module browser-native">
        <div ref={hostRef} className="webview-host" data-webview-tab={tabId || ""} />
        {error && (
          <div className="webview-error" role="alert">
            <p>{error}</p>
            <button onClick={openInWindow}>Open in a Topos window</button>
            <button onClick={() => void openUrl(start).catch(() => {})}>System browser</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="module">
      <div className="bar">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && go()}
          placeholder="enter a url..."
        />
        <button onClick={go}>Go</button>
        <button onClick={openInWindow}>Open in new window</button>
        <button onClick={() => openUrl(frameUrl).catch(() => {})}>System browser</button>
      </div>
      <iframe src={frameUrl} title="browser" className="frame" sandbox="allow-scripts allow-same-origin allow-forms" />
      <div className="hintbar">This preview embeds pages, so some sites block it. The desktop app renders a real webview.</div>
    </div>
  );
}
