import { useMemo, useState } from "react";
import Icon from "../Icon";
import ContextGraph from "../ContextGraph";
import { listNotes } from "../lib/storage";
import { loadGraph } from "../lib/graph";
import { loadHistory, queryKeywords } from "../lib/history";
import { loadBookmarks } from "../lib/bookmarks";
import {
  addMemory, buildBrainGraph, loadContext, loadMemory, loadProfile, makeMemory,
  memoryKindCounts, removeMemory, saveContext, saveMemory, saveProfile, toggleMemoryPin,
  type BrainProfile, type ContextPrefs, type MemoryFact, type MemoryKind,
} from "../lib/brain";

const CONTEXT_ROWS: Array<{ key: keyof ContextPrefs; label: string; icon: string; detail: string }> = [
  { key: "notes", label: "Notes", icon: "file-text", detail: "Saved notes and their bodies" },
  { key: "canvas", label: "Canvas", icon: "workflow", detail: "Nodes from the infinite canvas" },
  { key: "history", label: "History", icon: "clock", detail: "Saved search history and sites" },
  { key: "bookmarks", label: "Bookmarks", icon: "bookmark", detail: "Saved bookmarks and registry links" },
  { key: "memory", label: "Memory", icon: "brain", detail: "Facts you pinned or remembered" },
];

const MEMORY_KINDS: Array<{ id: MemoryKind; label: string }> = [
  { id: "fact", label: "Facts" },
  { id: "contact", label: "Contacts" },
  { id: "object", label: "Objects" },
  { id: "preference", label: "Preferences" },
  { id: "project", label: "Projects" },
];

const kindLabel = (kind?: MemoryKind) => MEMORY_KINDS.find((k) => k.id === (kind || "fact"))?.label.slice(0, -1) || "Fact";

interface TimelineItem {
  id: string;
  time: number;
  kind: string;
  title: string;
  detail: string;
}

function dayLabel(time: number): string {
  const d = new Date(time);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function BrainView() {
  const [memory, setMemory] = useState<MemoryFact[]>(() => loadMemory());
  const [prefs, setPrefs] = useState<ContextPrefs>(() => loadContext());
  const [profile, setProfile] = useState<BrainProfile>(() => loadProfile());
  const [draft, setDraft] = useState("");
  const [draftKind, setDraftKind] = useState<MemoryKind>("fact");
  const [draftSubject, setDraftSubject] = useState("");
  const [kindFilter, setKindFilter] = useState<MemoryKind | "all">("all");
  const [view, setView] = useState<"cards" | "timeline">("cards");
  const [selected, setSelected] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const workspace = useMemo(() => ({
    notes: listNotes(),
    graph: loadGraph(),
    history: loadHistory(),
    bookmarks: loadBookmarks(),
  }), [version, memory, prefs]);

  const brain = useMemo(
    () => buildBrainGraph({ ...workspace, memory, prefs }),
    [workspace, memory, prefs],
  );
  const selectedNode = brain.nodes.find((n) => n.id === selected);
  const counts = memoryKindCounts(memory);
  const filteredMemory = kindFilter === "all" ? memory : memory.filter((m) => (m.kind || "fact") === kindFilter);

  const topTopics = useMemo(() => {
    const counts = new Map<string, number>();
    const add = (text: string) => {
      for (const word of queryKeywords(text)) counts.set(word, (counts.get(word) || 0) + 1);
    };
    for (const fact of memory) add(`${fact.subject || ""} ${fact.text}`);
    for (const note of workspace.notes) add(`${note.title} ${note.body.slice(0, 400)}`);
    for (const entry of workspace.history.slice(0, 30)) add(entry.query);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([word]) => word);
  }, [memory, workspace]);

  const timeline = useMemo(() => {
    const items: TimelineItem[] = [
      ...memory.map((fact) => ({
        id: "mem:" + fact.id,
        time: fact.createdAt,
        kind: "memory",
        title: fact.subject || kindLabel(fact.kind),
        detail: fact.text,
      })),
      ...workspace.history.slice(0, 40).map((entry) => ({
        id: "hist:" + entry.id,
        time: entry.time,
        kind: entry.kind,
        title: entry.query || entry.host || entry.url || "History",
        detail: [entry.host, entry.provider].filter(Boolean).join(" · "),
      })),
    ].filter((item) => item.time > 0);
    return items.sort((a, b) => b.time - a.time);
  }, [memory, workspace.history]);

  function togglePref(key: keyof ContextPrefs) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next); saveContext(next);
  }

  function updateProfile(patch: Partial<BrainProfile>) {
    const next = { ...profile, ...patch };
    setProfile(next); saveProfile(next);
  }

  function add() {
    const fact = makeMemory(draft, crypto.randomUUID(), Date.now(), "manual", draftKind, draftSubject);
    const next = addMemory(memory, fact);
    setMemory(next); saveMemory(next); setDraft(""); setDraftSubject("");
    setVersion((v) => v + 1);
  }

  function forget(id: string) {
    const next = removeMemory(memory, id);
    setMemory(next); saveMemory(next);
    setVersion((v) => v + 1);
  }

  function pin(id: string) {
    const next = toggleMemoryPin(memory, id);
    setMemory(next); saveMemory(next);
  }

  const enabled = Object.values(prefs).filter(Boolean).length;

  function memoryCard(fact: MemoryFact) {
    return (
      <article className={"memory-card kind-" + (fact.kind || "fact") + (fact.pinned ? " pinned" : "")} key={fact.id}>
        <div className="memory-card-head">
          <span className="memory-kind">{kindLabel(fact.kind)}</span>
          <button className="brain-pin" aria-pressed={!!fact.pinned} aria-label={fact.pinned ? "Unpin memory" : "Pin memory"} onClick={() => pin(fact.id)}><Icon name="star" /></button>
          <button className="brain-forget" aria-label="Delete memory" onClick={() => forget(fact.id)}><Icon name="close" /></button>
        </div>
        {fact.subject && <h4>{fact.subject}</h4>}
        <p>{fact.text}</p>
        <em>{fact.source} · {new Date(fact.createdAt).toLocaleDateString()}</em>
      </article>
    );
  }

  return (
    <div className="brain-page">
      <header className="brain-page-head">
        <div>
          <span className="cap">Context &amp; memory</span>
          <h1>Brain</h1>
          <p>Local knowledge, contacts, objects and sources for the research agent.</p>
        </div>
        <div className="brain-stats">
          <span><b>{brain.nodes.length}</b> nodes</span>
          <span><b>{brain.links.length}</b> links</span>
          <span><b>{memory.length}</b> memories</span>
          <span><b>{enabled}/5</b> sources</span>
        </div>
      </header>

      <section className="brain-profile-card" aria-label="Profile summary">
        <div className="brain-profile-avatar"><Icon name="user" /></div>
        <div className="brain-profile-form">
          <input aria-label="Profile name" value={profile.name} onChange={(e) => updateProfile({ name: e.target.value })} />
          <input aria-label="Profile role" value={profile.role} onChange={(e) => updateProfile({ role: e.target.value })} />
          <input aria-label="Profile focus" value={profile.focus} onChange={(e) => updateProfile({ focus: e.target.value })} />
        </div>
        <div className="brain-profile-topics">
          <span className="cap">Top topics</span>
          <div className="brain-topics">
            {topTopics.length ? topTopics.map((word) => <span key={word}>{word}</span>) : <em>No topics yet</em>}
          </div>
        </div>
      </section>

      <div className="brain-summary-cards">
        {MEMORY_KINDS.map((kind) => {
          const subjects = memory
            .filter((m) => (m.kind || "fact") === kind.id)
            .map((m) => m.subject || m.text.slice(0, 28))
            .slice(0, 3);
          return (
            <button key={kind.id} className={"brain-summary-card" + (kindFilter === kind.id ? " on" : "")}
              aria-pressed={kindFilter === kind.id}
              onClick={() => setKindFilter((current) => current === kind.id ? "all" : kind.id)}>
              <span>{kind.label}</span>
              <b>{counts[kind.id]}</b>
              <em>{subjects.length ? subjects.join(" · ") : "No entries"}</em>
            </button>
          );
        })}
      </div>

      <section className="brain-graph-panel" aria-label="Context graph">
        <ContextGraph nodes={brain.nodes} links={brain.links} selected={selected} onSelect={setSelected} width={900} height={340} />
        <aside className="brain-graph-side">
          <div className="brain-legend">
            <span><i />Notes</span>
            <span><i className="memory" />Memory</span>
            <span><i className="canvas" />Canvas</span>
            <span><i className="site" />Sites</span>
          </div>
          {selectedNode ? (
            <div className="brain-detail">
              <span className="cap">{selectedNode.kind}</span>
              <h3>{selectedNode.label}</h3>
              <p>{selectedNode.meta || "Local context node."}</p>
              <button className="btn" onClick={() => setSelected(null)}>Clear selection</button>
            </div>
          ) : (
            <p className="brain-hint">Drag rotates, shift-drag pans, wheel zooms. Double-click a node to center it. Full screen and graph settings live in the controls.</p>
          )}
          <button className="btn" onClick={() => setVersion((v) => v + 1)}><Icon name="reload" /> Refresh context</button>
        </aside>
      </section>

      <div className="brain-columns">
        <section className="brain-panel">
          <div className="brain-panel-head">
            <h2>Memory</h2>
            <div className="brain-view-toggle">
              <button aria-pressed={view === "cards"} onClick={() => setView("cards")}>Cards</button>
              <button aria-pressed={view === "timeline"} onClick={() => setView("timeline")}>Timeline</button>
            </div>
          </div>

          <div className="brain-memory-add full">
            <input value={draft} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") add(); }}
              placeholder="Remember a fact, contact, object or preference…" aria-label="New memory" />
            <select aria-label="Memory kind" value={draftKind} onChange={(e) => setDraftKind(e.target.value as MemoryKind)}>
              {MEMORY_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label.slice(0, -1)}</option>)}
            </select>
            <input value={draftSubject} onChange={(e) => setDraftSubject(e.target.value)}
              placeholder="Subject (optional)" aria-label="Memory subject" />
            <button onClick={add} disabled={!draft.trim()}>Add</button>
          </div>

          {kindFilter !== "all" && (
            <div className="brain-filter-line">
              Showing {kindLabel(kindFilter)} <button onClick={() => setKindFilter("all")}>Show all</button>
            </div>
          )}

          {view === "cards" ? (
            <>
              {filteredMemory.length === 0 && <p className="brain-empty">No memories in this view. Add a fact here, or press Remember on an agent answer.</p>}
              <div className="memory-card-grid">{filteredMemory.map(memoryCard)}</div>
            </>
          ) : (
            <div className="memory-timeline">
              {timeline.length === 0 && <p className="brain-empty">The timeline fills as memories and searches are recorded.</p>}
              {timeline.map((item) => (
                <div className={"memory-timeline-item " + item.kind} key={item.id}>
                  <span className="memory-timeline-dot" />
                  <div>
                    <span className="memory-timeline-date">{dayLabel(item.time)} · {new Date(item.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    <b>{item.title}</b>
                    <p>{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="brain-panel">
          <div className="brain-panel-head">
            <h2>Context sources</h2>
            <span>{enabled} of 5 enabled</span>
          </div>
          <p className="brain-hint">Enabled sources are added to the agent prompt and drawn as graph clusters.</p>
          <div className="brain-context">
            {CONTEXT_ROWS.map((row) => (
              <label className="brain-context-row" key={row.key}>
                <input type="checkbox" aria-label={"Use " + row.label} checked={prefs[row.key]}
                  onChange={() => togglePref(row.key)} />
                <Icon name={row.icon} />
                <div><span>{row.label}</span><em>{row.detail}</em></div>
                <b>{row.key === "notes" ? workspace.notes.length : row.key === "canvas" ? workspace.graph.nodes.length : row.key === "history" ? workspace.history.length : row.key === "bookmarks" ? workspace.bookmarks.length : memory.length}</b>
              </label>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
