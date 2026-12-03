// Persistent search history, projects and locally derived topics. Pure helpers
// keep grouping deterministic; the App owns when an entry is appended.
import { kvGet, kvSet } from "./storage";

export type HistoryKind = "search" | "open";
export type HistoryGrouping = "date" | "site" | "project" | "topic";

export interface HistoryEntry {
  id: string;
  kind: HistoryKind;
  /** The search query. For opens this is the query that produced the result ("" for direct URLs). */
  query: string;
  url?: string;
  host?: string;
  title?: string;
  provider?: string;
  time: number;
  projectId?: string;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  noteIds: string[];
  canvasId?: string;
}

export interface TopicCluster {
  /** Stable across new related searches: anchored to the cluster's earliest entry. */
  id: string;
  /** Keyword key retained for migrating names saved by earlier builds. */
  key: string;
  label: string;
  keywords: string[];
  entryIds: string[];
  start: number;
  end: number;
}

export interface HistoryGroup {
  key: string;
  label: string;
  entries: HistoryEntry[];
}

const HISTORY_KEY = "history.log.v1";
const PROJECTS_KEY = "history.projects.v1";
const ACTIVE_PROJECT_KEY = "history.activeProject.v1";
const TOPIC_NAMES_KEY = "history.topicNames.v1";
const LIMIT = 500;

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "in", "on", "for", "to", "with", "from",
  "by", "at", "is", "are", "was", "were", "be", "been", "this", "that", "these",
  "those", "how", "what", "why", "when", "where", "vs", "via", "into", "about",
  "after", "before", "best", "new", "top", "guide", "search", "http", "https",
]);

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function loadHistory(): HistoryEntry[] {
  const raw = kvGet<HistoryEntry[]>(HISTORY_KEY, []);
  return Array.isArray(raw) ? raw.filter((e) => e && typeof e.time === "number") : [];
}

export function saveHistory(entries: HistoryEntry[]): void {
  kvSet(HISTORY_KEY, entries.slice(0, LIMIT));
}

export function appendHistory(entry: HistoryEntry): HistoryEntry[] {
  const next = [entry, ...loadHistory().filter((e) => e.id !== entry.id)].slice(0, LIMIT);
  saveHistory(next);
  return next;
}

export function clearHistory(): void {
  saveHistory([]);
}

export function loadProjects(): Project[] {
  const raw = kvGet<Project[]>(PROJECTS_KEY, []);
  return Array.isArray(raw) ? raw.filter((p) => p && typeof p.id === "string") : [];
}

export function saveProjects(projects: Project[]): void {
  kvSet(PROJECTS_KEY, projects);
}

export function loadActiveProjectId(): string {
  return kvGet<string>(ACTIVE_PROJECT_KEY, "");
}

export function saveActiveProjectId(id: string): void {
  kvSet(ACTIVE_PROJECT_KEY, id);
}

export function loadTopicNames(): Record<string, string> {
  return kvGet<Record<string, string>>(TOPIC_NAMES_KEY, {});
}

export function saveTopicNames(names: Record<string, string>): void {
  kvSet(TOPIC_NAMES_KEY, names);
}

export function newProject(name: string, id: string, now: number): Project {
  return { id, name: name.trim() || "Untitled project", createdAt: now, noteIds: [] };
}

export function linkNote(project: Project, noteId: string): Project {
  if (project.noteIds.includes(noteId)) return project;
  return { ...project, noteIds: [...project.noteIds, noteId] };
}

export function linkCanvas(project: Project, canvasId: string): Project {
  return project.canvasId === canvasId ? project : { ...project, canvasId };
}

/** Attach a note to the active project (no-op when no project is active). */
export function linkNoteToActiveProject(noteId: string): void {
  const active = loadActiveProjectId();
  if (!active) return;
  const projects = loadProjects();
  const idx = projects.findIndex((p) => p.id === active);
  if (idx < 0) return;
  const next = projects.slice();
  next[idx] = linkNote(projects[idx], noteId);
  saveProjects(next);
}

/** Attach the canvas to the active project (no-op when no project is active). */
export function linkCanvasToActiveProject(canvasId: string): void {
  const active = loadActiveProjectId();
  if (!active) return;
  const projects = loadProjects();
  const idx = projects.findIndex((p) => p.id === active);
  if (idx < 0) return;
  const next = projects.slice();
  next[idx] = linkCanvas(projects[idx], canvasId);
  saveProjects(next);
}

/** Keywords that survive stopword, length and numeric filters. */
export function queryKeywords(query: string): string[] {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  return [...new Set(words)];
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Cluster search entries locally. Two entries join when they share a keyword and
 * sit inside the same time window. No model, no network: only query words.
 */
export function deriveTopics(
  entries: HistoryEntry[],
  windowMs = 2 * 60 * 60 * 1000,
): TopicCluster[] {
  const ordered = entries
    .filter((e) => e.query.trim())
    .slice()
    .sort((a, b) => a.time - b.time);
  const clusters: Array<{ entries: HistoryEntry[]; words: Set<string>; start: number; end: number }> = [];

  for (const entry of ordered) {
    const words = queryKeywords(entry.query);
    if (!words.length) continue;
    let target = clusters.find((c) => entry.time - c.end <= windowMs && words.some((w) => c.words.has(w)));
    if (!target) {
      target = { entries: [], words: new Set(), start: entry.time, end: entry.time };
      clusters.push(target);
    }
    target.entries.push(entry);
    words.forEach((w) => target.words.add(w));
    target.end = Math.max(target.end, entry.time);
  }

  return clusters
    .map((cluster) => {
      const counts = new Map<string, number>();
      for (const entry of cluster.entries) {
        for (const w of queryKeywords(entry.query)) counts.set(w, (counts.get(w) || 0) + 1);
      }
      const top = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 3)
        .map(([w]) => w);
      return {
        id: `topic.${cluster.entries[0].id}`,
        key: top.join("+"),
        label: top.map(capitalize).join(" · "),
        keywords: top,
        entryIds: cluster.entries.map((e) => e.id),
        start: cluster.start,
        end: cluster.end,
      };
    })
    .filter((topic) => topic.key.length > 0)
    .sort((a, b) => b.end - a.end);
}

export function dateKey(time: number): string {
  const d = new Date(time);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function dateLabel(time: number, now: number): string {
  const d = new Date(time);
  const n = new Date(now);
  if (d.toDateString() === n.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export interface GroupOptions {
  projects?: Project[];
  topicNames?: Record<string, string>;
  now?: number;
}

export function groupHistory(
  entries: HistoryEntry[],
  grouping: HistoryGrouping,
  options: GroupOptions = {},
): HistoryGroup[] {
  const projects = options.projects || [];
  const topicNames = options.topicNames || {};
  const now = options.now ?? Date.now();
  const topicById = new Map<string, TopicCluster>();
  if (grouping === "topic") {
    for (const cluster of deriveTopics(entries)) {
      for (const id of cluster.entryIds) topicById.set(id, cluster);
    }
  }
  const groups = new Map<string, HistoryGroup>();

  for (const entry of entries) {
    let key = "";
    let label = "";
    if (grouping === "date") {
      key = dateKey(entry.time);
      label = dateLabel(entry.time, now);
    } else if (grouping === "site") {
      key = entry.host || "no-site";
      label = entry.host || "No site";
    } else if (grouping === "project") {
      const project = projects.find((p) => p.id === entry.projectId);
      key = project?.id || "no-project";
      label = project?.name || "No project";
    } else {
      const topic = topicById.get(entry.id);
      key = topic?.id || "other";
      label = topic ? (topicNames[topic.id] || topicNames[topic.key] || topic.label) : "Other";
    }
    const group = groups.get(key) || { key, label, entries: [] };
    group.entries.push(entry);
    groups.set(key, group);
  }

  const out = [...groups.values()];
  for (const group of out) group.entries.sort((a, b) => b.time - a.time);
  return out.sort((a, b) => (b.entries[0]?.time || 0) - (a.entries[0]?.time || 0));
}

export function filterHistory(
  entries: HistoryEntry[],
  filter: string,
  projects: Project[] = [],
): HistoryEntry[] {
  const q = filter.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((entry) => {
    const project = projects.find((p) => p.id === entry.projectId);
    return [entry.query, entry.url, entry.host, entry.title, entry.provider, project?.name]
      .some((value) => (value || "").toLowerCase().includes(q));
  });
}

export function formatHistoryTime(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
