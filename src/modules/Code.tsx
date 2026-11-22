import { useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";

interface Tab { path: string; content: string; dirty: boolean }

export default function Code() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [err, setErr] = useState("");

  async function openFile() {
    const path = await open({ filters: [{ name: "Code / Text", extensions: ["js", "ts", "tsx", "jsx", "json", "md", "txt", "py", "rs", "html", "css"] }] });
    if (!path) return;
    try {
      const content = await invoke<string>("read_file", { path });
      setTabs((t) => [...t.filter((x) => x.path !== path), { path, content, dirty: false }]);
      setActive(path); setErr("");
    } catch (e: any) { setErr(e?.message || String(e)); }
  }

  function edit(content: string) {
    setTabs((ts) => ts.map((t) => t.path === active ? { ...t, content, dirty: true } : t));
  }

  async function saveFile(path?: string) {
    const saveAs = path === "__saveas";
    const target = saveAs || !path ? active : path;
    const tab = tabs.find((t) => t.path === target);
    if (!tab) return;
    let dest = target!;
    if (!dest || saveAs) {
      const picked = await save({ defaultPath: "untitled.txt" });
      if (!picked) return;
      dest = picked;
    }
    try {
      await invoke("write_file", { path: dest, content: tab.content });
      setTabs((ts) => ts.map((t) => t.path === target ? { ...t, path: dest, dirty: false } : t));
      setActive(dest); setErr("");
    } catch (e: any) { setErr(e?.message || String(e)); }
  }

  const cur = tabs.find((t) => t.path === active);

  return (
    <div className="module code">
      <div className="bar">
        <button onClick={openFile}>Open file</button>
        <button onClick={() => saveFile()} disabled={!cur}>Save</button>
        <button onClick={() => saveFile("__saveas")} disabled={!cur}>Save as</button>
        <span className="hint">{err || "open and edit code or text files"}</span>
      </div>
      <div className="file-tabs">
        {tabs.map((t) => (
          <button key={t.path} className={active === t.path ? "file-tab active" : "file-tab"} onClick={() => setActive(t.path)}>
            {String(t.path).split(/[\\/]/).pop()}{t.dirty ? " •" : ""}
          </button>
        ))}
      </div>
      {cur ? (
        <textarea className="code-editor" value={cur.content} onChange={(e) => edit(e.target.value)} spellCheck={false} />
      ) : (
        <div className="empty">Open a file to edit it.</div>
      )}
    </div>
  );
}