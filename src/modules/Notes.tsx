import { useEffect, useMemo, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import PageTools from "../PageTools";
import type { Note } from "../lib/types";
import { deleteNote, listNotes, saveNote, searchNotes, highlight } from "../lib/storage";
import { linkNoteToActiveProject } from "../lib/history";

export default function Notes() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState(false);

  const refresh = () => setNotes(listNotes());
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const note = listNotes().find((n) => n.id === id);
      if (note) openNote(note);
    };
    window.addEventListener("topos:notes-open", onOpen);
    return () => window.removeEventListener("topos:notes-open", onOpen);
  }, []);

  function openNote(n: Note) {
    setSelected(n.id); setTitle(n.title); setBody(n.body); setTags(n.tags.join(", "));
  }
  function newNote() {
    setSelected(null); setTitle(""); setBody(""); setTags("");
  }
  function persist() {
    if (!title.trim()) return;
    const n = saveNote({
      id: selected || crypto.randomUUID(),
      title: title.trim(),
      body,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
    });
    linkNoteToActiveProject(n.id);
    setSelected(n.id); refresh();
  }
  function remove() {
    if (!selected) return;
    deleteNote(selected); newNote(); refresh();
  }

  async function importFile() {
    const path = await open({ filters: [{ name: "Text / Markdown", extensions: ["md", "txt", "js", "ts", "json"] }] });
    if (!path) return;
    const content = await invoke<string>("read_file", { path });
    const name = String(path).split(/[\\/]/).pop() || "imported";
    const n = saveNote({ id: crypto.randomUUID(), title: name, body: content, tags: ["imported"] });
    setSelected(n.id); setTitle(n.title); setBody(n.body); setTags("imported"); refresh();
  }
  async function exportFile() {
    const path = await save({ defaultPath: `${title || "note"}.md`, filters: [{ name: "Markdown", extensions: ["md"] }] });
    if (!path) return;
    await invoke("write_file", { path, content: body });
  }

  const hits = useMemo(() => searchNotes(query), [query, notes]);
  const snippetById = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of hits) m.set(h.note.id, h.snippet);
    return m;
  }, [hits]);
  const shown = query.trim() ? hits.map((h) => h.note) : notes;

  return (
    <div className="module notes">
      <div className="notes-list">
        <div className="bar"><button onClick={newNote}>+ New</button><button onClick={importFile}>Import</button></div>
        <input className="note-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="search notes..." />
        {shown.map((n) => (
          <div key={n.id} className={`note-item${selected === n.id ? " active" : ""}`} onClick={() => openNote(n)}>
            <div className="note-title">{query.trim() ? <span dangerouslySetInnerHTML={{ __html: highlight(n.title, query) }} /> : n.title}</div>
            {query.trim() && snippetById.get(n.id) && (
              <div className="note-snippet" dangerouslySetInnerHTML={{ __html: highlight(snippetById.get(n.id)!, query) }} />
            )}
            <div className="note-meta">{new Date(n.updated).toLocaleString()} {n.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>
          </div>
        ))}
      </div>
      <div className="notes-editor">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="title" />
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="tags, comma separated" />
        <PageTools>
          <div className="bar">
            <button onClick={persist}>Save</button>
            <button onClick={exportFile}>Export</button>
            {selected && <button onClick={remove}>Delete</button>}
            <button onClick={() => setPreview((p) => !p)}>{preview ? "Edit" : "Preview"}</button>
            <span className="hint">stored in browser localStorage</span>
          </div>
        </PageTools>
        {preview ? (
          <div className="markdown" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />
        ) : (
          <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="write your note in markdown..." />
        )}
      </div>
    </div>
  );
}

function renderMarkdown(md: string): string {
  const esc = md.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc
    .replace(/^### (.*)$/gm, "<h3>$1</h3>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^# (.*)$/gm, "<h1>$1</h1>")
    .replace(/```([\s\S]*?)```/g, "<pre><code>$1</code></pre>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[\[([^\]]+)\]\]/g, '<a class="wikilink">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");
}
