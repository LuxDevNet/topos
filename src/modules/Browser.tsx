import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

export default function Browser({ initialUrl }: { initialUrl?: string } = {}) {
  const start = initialUrl || "https://duckduckgo.com";
  const [input, setInput] = useState(start);
  const [frameUrl, setFrameUrl] = useState(start);

  function go() {
    let u = input.trim();
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    setFrameUrl(u);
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
        <button onClick={() => openUrl(frameUrl).catch(() => {})}>Open externally</button>
      </div>
      <iframe src={frameUrl} title="browser" className="frame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
      <div className="hintbar">Some sites block embedding; use "Open externally" for those.</div>
    </div>
  );
}