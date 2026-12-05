// Local Brain: memory facts, context toggles and a deterministic 3D context
// graph. No model calls, no random positions: the graph is built from the
// workspace stores and memory the user owns.
import type { Bookmark } from "./bookmarks";
import type { HistoryEntry } from "./history";
import type { CanvasGraph, Note } from "./types";
import { kvGet, kvSet } from "./storage";

export type BrainKind = "brain" | "memory" | "note" | "canvas" | "history" | "bookmark" | "site";
export type MemoryKind = "fact" | "contact" | "object" | "preference" | "project";

export interface MemoryFact {
  id: string;
  text: string;
  source: string;
  createdAt: number;
  pinned?: boolean;
  kind?: MemoryKind;
  subject?: string;
}

export interface BrainProfile {
  name: string;
  role: string;
  focus: string;
}

export const DEFAULT_PROFILE: BrainProfile = {
  name: "Local profile",
  role: "Researcher",
  focus: "Workspace context and saved research",
};

export interface ContextPrefs {
  notes: boolean;
  canvas: boolean;
  history: boolean;
  bookmarks: boolean;
  memory: boolean;
}

export interface GraphSettings {
  nodeScale: number;
  linkLength: number;
  linkTension: number;
  showLabels: boolean;
  showContextLinks: boolean;
  showMemoryLinks: boolean;
  showKeywordLinks: boolean;
}

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  nodeScale: 1,
  linkLength: 1,
  linkTension: 0.35,
  showLabels: true,
  showContextLinks: true,
  showMemoryLinks: true,
  showKeywordLinks: true,
};

export interface BrainNode {
  id: string;
  label: string;
  kind: BrainKind;
  x: number;
  y: number;
  z: number;
  meta?: string;
}

export interface BrainLink {
  source: string;
  target: string;
  kind: "context" | "memory" | "keyword";
}

export interface BrainGraph {
  nodes: BrainNode[];
  links: BrainLink[];
}

export interface BrainInput {
  notes: Note[];
  graph: CanvasGraph;
  history: HistoryEntry[];
  bookmarks: Bookmark[];
  memory: MemoryFact[];
  prefs: ContextPrefs;
}

export const DEFAULT_CONTEXT: ContextPrefs = {
  notes: true, canvas: true, history: true, bookmarks: true, memory: true,
};

const MEMORY_KEY = "brain.memory.v1";
const CONTEXT_KEY = "brain.context.v1";
const GRAPH_SETTINGS_KEY = "graph.settings.v1";
const PROFILE_KEY = "brain.profile.v1";

export function loadMemory(): MemoryFact[] {
  const raw = kvGet<MemoryFact[]>(MEMORY_KEY, []);
  return Array.isArray(raw) ? raw.filter((m) => m && typeof m.text === "string") : [];
}

export function saveMemory(facts: MemoryFact[]): void {
  kvSet(MEMORY_KEY, facts.slice(0, 200));
}

export function loadProfile(): BrainProfile {
  const raw = kvGet<Partial<BrainProfile> | null>(PROFILE_KEY, null);
  return {
    name: (raw?.name || DEFAULT_PROFILE.name).slice(0, 80),
    role: (raw?.role || DEFAULT_PROFILE.role).slice(0, 80),
    focus: (raw?.focus ?? DEFAULT_PROFILE.focus).slice(0, 160),
  };
}

export function saveProfile(profile: BrainProfile): void {
  kvSet(PROFILE_KEY, profile);
}

export function memoryKindCounts(facts: MemoryFact[]): Record<MemoryKind, number> {
  const counts: Record<MemoryKind, number> = { fact: 0, contact: 0, object: 0, preference: 0, project: 0 };
  for (const fact of facts) counts[fact.kind || "fact"]++;
  return counts;
}

export function makeMemory(text: string, id: string, createdAt: number, source = "manual", kind: MemoryKind = "fact", subject = ""): MemoryFact | null {
  const clean = text.trim().slice(0, 280);
  if (!clean) return null;
  return { id, text: clean, source, createdAt, kind, subject: subject.trim().slice(0, 80) };
}

export function addMemory(facts: MemoryFact[], fact: MemoryFact | null): MemoryFact[] {
  if (!fact) return facts;
  return [fact, ...facts.filter((f) => f.id !== fact.id)].slice(0, 200);
}

export function removeMemory(facts: MemoryFact[], id: string): MemoryFact[] {
  return facts.filter((f) => f.id !== id);
}

export function toggleMemoryPin(facts: MemoryFact[], id: string): MemoryFact[] {
  return facts.map((f) => f.id === id ? { ...f, pinned: !f.pinned } : f);
}

export function loadContext(): ContextPrefs {
  const raw = kvGet<ContextPrefs | null>(CONTEXT_KEY, null);
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CONTEXT };
  return {
    notes: raw.notes !== false,
    canvas: raw.canvas !== false,
    history: raw.history !== false,
    bookmarks: raw.bookmarks !== false,
    memory: raw.memory !== false,
  };
}

export function saveContext(prefs: ContextPrefs): void {
  kvSet(CONTEXT_KEY, prefs);
}

export function loadGraphSettings(): GraphSettings {
  const raw = kvGet<Partial<GraphSettings> | null>(GRAPH_SETTINGS_KEY, null);
  if (!raw || typeof raw !== "object") return { ...DEFAULT_GRAPH_SETTINGS };
  return {
    nodeScale: typeof raw.nodeScale === "number" ? Math.min(2, Math.max(0.5, raw.nodeScale)) : DEFAULT_GRAPH_SETTINGS.nodeScale,
    linkLength: typeof raw.linkLength === "number" ? Math.min(2, Math.max(0.5, raw.linkLength)) : DEFAULT_GRAPH_SETTINGS.linkLength,
    linkTension: typeof raw.linkTension === "number" ? Math.min(1, Math.max(0, raw.linkTension)) : DEFAULT_GRAPH_SETTINGS.linkTension,
    showLabels: raw.showLabels !== false,
    showContextLinks: raw.showContextLinks !== false,
    showMemoryLinks: raw.showMemoryLinks !== false,
    showKeywordLinks: raw.showKeywordLinks !== false,
  };
}

export function saveGraphSettings(settings: GraphSettings): void {
  kvSet(GRAPH_SETTINGS_KEY, settings);
}

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0) / 4294967295;
}

function words(text: string): Set<string> {
  return new Set(
    text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3).slice(0, 40),
  );
}

function shared(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const word of a) if (b.has(word)) n++;
  return n;
}

function ringPosition(id: string, index: number, total: number, radius: number, offset: number) {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 + offset + hash(id) * 0.35;
  const jitter = (hash(id + ":r") - 0.5) * radius * 0.18;
  return {
    x: Math.cos(angle) * (radius + jitter),
    y: Math.sin(angle) * radius * 0.62 + (hash(id + ":y") - 0.5) * 26,
    z: Math.sin(angle * 1.37) * radius * 0.42 + (hash(id + ":z") - 0.5) * 34,
  };
}

export function buildBrainGraph(input: BrainInput): BrainGraph {
  const nodes: BrainNode[] = [{ id: "brain", label: "Brain", kind: "brain", x: 0, y: 0, z: 0 }];
  const links: BrainLink[] = [];
  const link = (source: string, target: string, kind: BrainLink["kind"]) => {
    if (source !== target) links.push({ source, target, kind });
  };

  if (input.prefs.memory) {
    input.memory.slice(0, 24).forEach((fact, i, all) => {
      const id = `mem:${fact.id}`;
      nodes.push({ id, label: fact.text.slice(0, 48), kind: "memory", ...ringPosition(id, i, all.length, 95, 0.4), meta: fact.source });
      link("brain", id, "memory");
    });
  }

  if (input.prefs.notes) {
    input.notes.slice(0, 24).forEach((note, i, all) => {
      const id = `note:${note.id}`;
      nodes.push({ id, label: note.title || "Untitled note", kind: "note", ...ringPosition(id, i, all.length, 175, 1.1), meta: note.tags.join(", ") });
      link("brain", id, "context");
    });
  }

  if (input.prefs.canvas) {
    input.graph.nodes.slice(0, 18).forEach((node, i, all) => {
      const id = `canvas:${node.id}`;
      nodes.push({ id, label: node.label || node.kind, kind: "canvas", ...ringPosition(id, i, all.length, 145, 2.2), meta: node.kind });
      link("brain", id, "context");
    });
  }

  if (input.prefs.history) {
    const hosts = [...new Set(input.history.map((e) => e.host).filter((h): h is string => !!h))].slice(0, 12);
    hosts.forEach((host, i, all) => {
      const id = `site:${host}`;
      nodes.push({ id, label: host, kind: "site", ...ringPosition(id, i, all.length, 215, 3.1), meta: "history" });
      link("brain", id, "context");
    });
  }

  if (input.prefs.bookmarks) {
    input.bookmarks.slice(0, 16).forEach((bookmark, i, all) => {
      const id = `bm:${bookmark.id}`;
      nodes.push({ id, label: bookmark.label, kind: "bookmark", ...ringPosition(id, i, all.length, 235, 4.3), meta: bookmark.url });
      link("brain", id, "context");
    });
  }

  // Local keyword bridging gives the graph Obsidian-style clusters without a model.
  const wordsById = new Map(nodes.map((n) => [n.id, words(`${n.label} ${n.meta || ""}`)]));
  for (const memory of nodes.filter((n) => n.kind === "memory")) {
    const mw = wordsById.get(memory.id) || new Set<string>();
    const candidates = nodes
      .filter((n) => n.kind === "note" || n.kind === "bookmark" || n.kind === "site")
      .map((n) => ({ n, score: shared(mw, wordsById.get(n.id) || new Set()) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);
    for (const c of candidates) link(memory.id, c.n.id, "memory");
  }
  for (const note of nodes.filter((n) => n.kind === "note")) {
    const nw = wordsById.get(note.id) || new Set<string>();
    const candidates = nodes
      .filter((n) => n.kind === "canvas" || n.kind === "site")
      .map((n) => ({ n, score: shared(nw, wordsById.get(n.id) || new Set()) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 1);
    for (const c of candidates) link(note.id, c.n.id, "keyword");
  }

  // Honest bound: production links max out at 166, derived from the node caps
  // above (95 nodes = brain 1 + memory 24 + notes 24 + canvas 18 + hosts 12 +
  // bookmarks 16): 94 centre links + at most 72 bridged (24 memory x 2 + 24
  // notes x 1). The 200 slice is a defensive ceiling for direct callers; it
  // does not bind for inputs routed through these caps.
  return { nodes, links: links.slice(0, 200) };
}

export interface ProjectedNode {
  node: BrainNode;
  x: number;
  y: number;
  scale: number;
  depth: number;
}

export function projectBrainNode(node: BrainNode, rotation: { x: number; y: number }, zoom: number, width: number, height: number): ProjectedNode {
  const cx = Math.cos(rotation.x), sx = Math.sin(rotation.x);
  const cy = Math.cos(rotation.y), sy = Math.sin(rotation.y);
  const x1 = node.x * cy + node.z * sy;
  const z1 = -node.x * sy + node.z * cy;
  const y1 = node.y * cx - z1 * sx;
  const z2 = node.y * sx + z1 * cx;
  const perspective = 1 / (1 + z2 / 900);
  return {
    node,
    x: width / 2 + x1 * perspective * zoom,
    y: height / 2 + y1 * perspective * zoom,
    scale: perspective,
    depth: z2,
  };
}

export function contextDigest(input: BrainInput): string {
  const parts: string[] = [];
  if (input.prefs.notes && input.notes.length) {
    parts.push("Notes:\n" + input.notes.slice(0, 6).map((n) => `- ${n.title}: ${n.body.slice(0, 220)}`).join("\n"));
  }
  if (input.prefs.canvas && input.graph.nodes.length) {
    parts.push("Canvas:\n" + input.graph.nodes.slice(0, 8).map((n) => `- ${n.kind} ${n.label}: ${n.value.slice(0, 140)}`).join("\n"));
  }
  if (input.prefs.history && input.history.length) {
    parts.push("Recent history:\n" + input.history.slice(0, 8).map((e) => `- ${e.kind} ${e.query || e.host || e.url || ""}`).join("\n"));
  }
  if (input.prefs.bookmarks && input.bookmarks.length) {
    parts.push("Bookmarks:\n" + input.bookmarks.slice(0, 8).map((b) => `- ${b.label}: ${b.url}`).join("\n"));
  }
  if (input.prefs.memory && input.memory.length) {
    parts.push("Memory:\n" + input.memory.slice(0, 12).map((m) => `- ${m.text}`).join("\n"));
  }
  return parts.join("\n\n").slice(0, 6000);
}
