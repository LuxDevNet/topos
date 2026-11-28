import { useMemo, useState } from "react";
import Icon from "../Icon";
import { listNotes } from "../lib/storage";
import {
  deriveTopics, filterHistory, formatHistoryTime, groupHistory,
  type HistoryEntry, type HistoryGrouping, type Project,
} from "../lib/history";

const GROUPINGS: Array<{ id: HistoryGrouping; label: string }> = [
  { id: "date", label: "Date" },
  { id: "site", label: "Site" },
  { id: "project", label: "Project" },
  { id: "topic", label: "Topic" },
];

export default function HistoryView({ entries, projects, activeProjectId, topicNames,
  onRunSearch, onOpenEntry, onClear, onCreateProject, onSetActiveProject,
  onRenameProject, onRenameTopic, onOpenCanvas }: {
  entries: HistoryEntry[];
  projects: Project[];
  activeProjectId: string;
  topicNames: Record<string, string>;
  onRunSearch: (query: string) => void;
  onOpenEntry: (entry: HistoryEntry) => void;
  onClear: () => void;
  onCreateProject: (name: string) => void;
  onSetActiveProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onRenameTopic: (key: string, name: string) => void;
  onOpenCanvas: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [grouping, setGrouping] = useState<HistoryGrouping>("date");
  const [projectName, setProjectName] = useState("");

  const visible = useMemo(() => filterHistory(entries, filter, projects), [entries, filter, projects]);
  const groups = useMemo(
    () => groupHistory(visible, grouping, { projects, topicNames }),
    [visible, grouping, projects, topicNames],
  );
  const notes = useMemo(() => listNotes(), [entries]);
  const topics = useMemo(() => deriveTopics(entries), [entries]);
  const topicByKey = useMemo(() => new Map(topics.map((t) => [t.key, t])), [topics]);
  const activeProject = projects.find((p) => p.id === activeProjectId);

  function create() {
    const name = projectName.trim();
    if (!name) return;
    onCreateProject(name);
    setProjectName("");
  }

  function renameGroup(groupKey: string, groupLabel: string) {
    if (grouping === "project") {
      const project = projects.find((p) => p.id === groupKey);
      if (!project) return;
      const next = window.prompt("Rename project", project.name);
      if (next !== null && next.trim()) onRenameProject(project.id, next.trim());
      return;
    }
    if (grouping === "topic" && groupKey !== "other") {
      const next = window.prompt("Rename topic", topicNames[groupKey] || groupLabel);
      if (next !== null && next.trim()) onRenameTopic(groupKey, next.trim());
    }
  }

  return (
    <div className="history">
      <div className="history-head">
        <div>
          <h1>History</h1>
          <p className="lead">Saved searches and opened results. Grouped locally; topics never call a model.</p>
        </div>
        <button className="btn" onClick={onClear} disabled={!entries.length}>Clear history</button>
      </div>

      <div className="history-tools">
        <label className="history-filter">
          <Icon name="search" />
          <input aria-label="Filter history" placeholder="Filter queries, hosts, projects..." value={filter}
            onChange={(e) => setFilter(e.target.value)} />
        </label>
        <div className="history-pills" role="group" aria-label="Group history by">
          {GROUPINGS.map((g) => (
            <button key={g.id} aria-pressed={grouping === g.id} onClick={() => setGrouping(g.id)}>{g.label}</button>
          ))}
        </div>
      </div>

      <div className="history-projects">
        <span className="cap">Project</span>
        <select aria-label="Active project" value={activeProjectId} onChange={(e) => onSetActiveProject(e.target.value)}>
          <option value="">No project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input aria-label="New project name" placeholder="New project" value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") create(); }} />
        <button className="btn" onClick={create} disabled={!projectName.trim()}>Add project</button>
        {activeProject && (
          <span className="history-active">
            Active: <b>{activeProject.name}</b>
            <button className="history-canvas" onClick={onOpenCanvas}>
              <Icon name="workflow" /> Canvas
            </button>
          </span>
        )}
      </div>

      {!entries.length && (
        <div className="history-empty">No history yet. Run a search or open a result and it will be saved here.</div>
      )}

      <div className="history-groups">
        {groups.map((group) => {
          const project = grouping === "project" ? projects.find((p) => p.id === group.key) : undefined;
          const topic = grouping === "topic" ? topicByKey.get(group.key) : undefined;
          const canRename = !!project || !!topic;
          const projectNotes = project ? notes.filter((n) => project.noteIds.includes(n.id)) : [];
          return (
            <section className="history-group" key={group.key}>
              <header className="history-group-head">
                <span className="history-group-label">{group.label}</span>
                <span className="history-group-count">{group.entries.length}</span>
                {canRename && <button className="history-rename" onClick={() => renameGroup(group.key, group.label)}>Rename</button>}
              </header>
              {project && (
                <div className="history-project-meta">
                  <span>{projectNotes.length} note{projectNotes.length === 1 ? "" : "s"}</span>
                  {projectNotes.slice(0, 4).map((n) => <span className="history-note" key={n.id}>{n.title}</span>)}
                  {project.canvasId && <button className="history-canvas" onClick={onOpenCanvas}><Icon name="workflow" /> Canvas</button>}
                </div>
              )}
              <ul className="history-list">
                {group.entries.map((entry) => {
                  const projectName = projects.find((p) => p.id === entry.projectId)?.name;
                  return (
                    <li className="history-entry" key={entry.id}>
                      <span className="history-time">{formatHistoryTime(entry.time)}</span>
                      <span className={"history-kind " + entry.kind}>{entry.kind === "search" ? "Search" : "Open"}</span>
                      <div className="history-main">
                        {entry.kind === "search" ? (
                          <button className="history-query" onClick={() => onRunSearch(entry.query)}>{entry.query}</button>
                        ) : (
                          <button className="history-url" onClick={() => onOpenEntry(entry)}>{entry.title || entry.host || entry.url}</button>
                        )}
                        <span className="history-meta">
                          {[entry.kind === "open" ? entry.query : "", entry.host, entry.provider, projectName].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      <button className="history-action" onClick={() => entry.kind === "search" ? onRunSearch(entry.query) : onOpenEntry(entry)}>
                        {entry.kind === "search" ? "Run again" : "Open"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
