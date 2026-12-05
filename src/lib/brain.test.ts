import { describe, it, expect, beforeEach } from "vitest";
import {
  addMemory, buildBrainGraph, contextDigest, DEFAULT_CONTEXT, DEFAULT_GRAPH_SETTINGS,
  DEFAULT_PROFILE, loadContext, loadGraphSettings, loadMemory, loadProfile, makeMemory,
  memoryKindCounts, projectBrainNode, removeMemory, saveContext, saveGraphSettings, saveMemory,
  saveProfile, toggleMemoryPin, type BrainInput,
} from "./brain";
import type { Bookmark } from "./bookmarks";
import type { HistoryEntry } from "./history";
import type { CanvasGraph, Note } from "./types";

const notes: Note[] = [
  { id: "n1", title: "Paris trip", body: "hotels and museums in Paris", updated: 1, tags: ["travel"] },
];
const graph: CanvasGraph = {
  nodes: [{ id: "c1", kind: "search", label: "Paris hotels", x: 0, y: 0, value: "hotels" }],
  edges: [],
};
const history: HistoryEntry[] = [
  { id: "h1", kind: "search", query: "paris hotels", host: "example.com", provider: "google", time: 1 },
];
const bookmarks: Bookmark[] = [
  { id: "b1", label: "Paris guide", url: "https://example.com", icon: "globe", createdAt: 1, source: "user" },
];

const input: BrainInput = {
  notes, graph, history, bookmarks, memory: [], prefs: { ...DEFAULT_CONTEXT },
};

describe("brain memory and context", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("adds, pins, removes and persists memory facts", () => {
    let facts = loadMemory();
    expect(facts).toEqual([]);
    const fact = makeMemory("  Prefer sources with dates  ", "m1", 10);
    expect(fact?.text).toBe("Prefer sources with dates");
    facts = addMemory(facts, fact);
    saveMemory(facts);
    expect(loadMemory()).toHaveLength(1);
    facts = toggleMemoryPin(facts, "m1");
    expect(facts[0].pinned).toBe(true);
    facts = removeMemory(facts, "m1");
    saveMemory(facts);
    expect(loadMemory()).toEqual([]);
    expect(makeMemory("   ", "m2", 1)).toBeNull();
  });

  it("persists context toggles with defaults", () => {
    expect(loadContext()).toEqual(DEFAULT_CONTEXT);
    saveContext({ ...DEFAULT_CONTEXT, history: false });
    expect(loadContext().history).toBe(false);
  });

  it("persists a brain profile and counts memory kinds", () => {
    expect(loadProfile()).toEqual(DEFAULT_PROFILE);
    saveProfile({ name: "Ada", role: "Researcher", focus: "Local-first systems" });
    expect(loadProfile().name).toBe("Ada");
    const facts = [
      makeMemory("Met Ada at the conference", "m1", 1, "manual", "contact", "Ada"),
      makeMemory("Likes dated sources", "m2", 2, "manual", "preference"),
    ].filter((f): f is NonNullable<typeof f> => !!f);
    expect(memoryKindCounts(facts)).toMatchObject({ contact: 1, preference: 1, fact: 0 });
  });

  it("persists clamped graph appearance settings", () => {
    expect(loadGraphSettings()).toEqual(DEFAULT_GRAPH_SETTINGS);
    saveGraphSettings({ ...DEFAULT_GRAPH_SETTINGS, nodeScale: 5, linkLength: 0, linkTension: 2, showLabels: false });
    const saved = loadGraphSettings();
    expect(saved.nodeScale).toBe(2);
    expect(saved.linkLength).toBe(0.5);
    expect(saved.linkTension).toBe(1);
    expect(saved.showLabels).toBe(false);
  });

  it("builds a deterministic 3D graph with memory and keyword links", () => {
    const withMemory = {
      ...input,
      memory: [makeMemory("Paris hotels", "m1", 2, "note")!],
    };
    const first = buildBrainGraph(withMemory);
    const second = buildBrainGraph(withMemory);
    expect(first.nodes).toEqual(second.nodes);
    expect(first.nodes[0]).toMatchObject({ id: "brain", kind: "brain", x: 0, y: 0, z: 0 });
    expect(first.nodes.map((n) => n.kind)).toContain("note");
    expect(first.nodes.map((n) => n.kind)).toContain("memory");
    expect(first.links.some((l) => l.kind === "memory")).toBe(true);
    expect(first.nodes.length).toBeGreaterThan(4);
  });

  it("drops disabled context groups", () => {
    const g = buildBrainGraph({ ...input, prefs: { ...DEFAULT_CONTEXT, notes: false, canvas: false, history: false, bookmarks: false } });
    expect(g.nodes.map((n) => n.kind)).toEqual(["brain"]);
  });

  it("caps every node kind at its production limit regardless of input size", () => {
    const capped: BrainInput = {
      prefs: { ...DEFAULT_CONTEXT },
      memory: Array.from({ length: 30 }, (_, i) => makeMemory(`shared topic fact ${i}`, `mem${i}`, i)!),
      notes: Array.from({ length: 30 }, (_, i): Note => ({
        id: `n${i}`, title: `shared topic note ${i}`, body: "", updated: i, tags: [],
      })),
      graph: {
        nodes: Array.from({ length: 25 }, (_, i) => ({
          id: `c${i}`, kind: "search" as const, label: `shared topic canvas ${i}`, x: 0, y: 0, value: "",
        })),
        edges: [],
      },
      history: Array.from({ length: 20 }, (_, i): HistoryEntry => ({
        id: `h${i}`, kind: "search", query: `shared topic ${i}`, host: `host${i}.example.com`, provider: "google", time: i,
      })),
      bookmarks: Array.from({ length: 20 }, (_, i): Bookmark => ({
        id: `b${i}`, label: `shared topic bookmark ${i}`, url: `https://host${i}.example.com/`, icon: "globe", createdAt: i, source: "user",
      })),
    };
    const g = buildBrainGraph(capped);
    const count = (kind: string) => g.nodes.filter((n) => n.kind === kind).length;
    expect(count("brain")).toBe(1);
    expect(count("memory")).toBe(24);
    expect(count("note")).toBe(24);
    expect(count("canvas")).toBe(18);
    expect(count("site")).toBe(12);
    expect(count("bookmark")).toBe(16);
    expect(g.nodes).toHaveLength(95);
    // 94 centre links (95 capped nodes minus brain) + <=72 bridged
    // (24 memory x 2 + 24 notes x 1) = <=166, inside the 200 ceiling.
    expect(g.links.length).toBeLessThanOrEqual(200);
    expect(g.links.length).toBeLessThanOrEqual(166);
    const ids = new Set(g.nodes.map((n) => n.id));
    expect(g.links.every((l) => ids.has(l.source) && ids.has(l.target))).toBe(true);
  });

  it("projects nodes in 3D and responds to rotation and zoom", () => {
    const node = { id: "x", label: "x", kind: "note" as const, x: 100, y: 40, z: 20 };
    const a = projectBrainNode(node, { x: 0, y: 0 }, 1, 400, 300);
    const b = projectBrainNode(node, { x: 0.4, y: 1.1 }, 1, 400, 300);
    const c = projectBrainNode(node, { x: 0, y: 0 }, 2, 400, 300);
    expect(a.x).not.toBe(b.x);
    expect(a.y).not.toBe(b.y);
    expect(Math.abs(c.x - 200)).toBeGreaterThan(Math.abs(a.x - 200));
  });

  it("builds a bounded context digest from enabled sources", () => {
    const digest = contextDigest({ ...input, memory: [makeMemory("Use primary sources", "m1", 3)!] });
    expect(digest).toContain("Paris trip");
    expect(digest).toContain("Canvas");
    expect(digest).toContain("Recent history");
    expect(digest).toContain("Use primary sources");
    expect(digest.length).toBeLessThanOrEqual(6000);
  });
});
