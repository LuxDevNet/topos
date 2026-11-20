import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";

/** Open a URL in a native Topos WebView (falls back to the system browser). */
export function openPopout(url: string) {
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

export default function Browser({ initialUrl }: { initialUrl?: string } = {}) {
  const start = initialUrl || "https://www.google.com";
  const [input, setInput] = useState(start);
  const [frameUrl, setFrameUrl] = useState(start);

  function go() {
    let u = input.trim();
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    setFrameUrl(u);
  }

  // The in-page view is an iframe, so sites that send X-Frame-Options or
  // frame-ancestors 'none' legitimately refuse to render in it. A pop-out
  // WebviewWindow has its own WebView and is not subject to those rules.
  function openInWindow() { openPopout(frameUrl); }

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
      <div className="hintbar">This view is embedded, so some sites block it. Use “Open in new window” for a full Topos WebView.</div>
    </div>
  );
}
