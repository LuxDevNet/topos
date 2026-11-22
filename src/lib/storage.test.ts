import { describe, it, expect, beforeEach } from "vitest";
import { deleteNote, getNote, highlight, kvGet, kvSet, listNotes, saveNote, searchNotes } from "./storage";

describe("browser-storage notes", () => {
  beforeEach(() => localStorage.clear());

  it("saves, reads, updates and deletes notes", () => {
    const n = saveNote({ id: "n1", title: "First", body: "hello world", tags: ["a"] });
    expect(n.updated).toBeGreaterThan(0);
    expect(getNote("n1")?.body).toBe("hello world");
    saveNote({ id: "n1", title: "First", body: "updated", tags: ["a", "b"] });
    expect(getNote("n1")?.body).toBe("updated");
    expect(listNotes()).toHaveLength(1);
    deleteNote("n1");
    expect(listNotes()).toHaveLength(0);
  });

  it("honors an explicit updated timestamp and sorts newest first", () => {
    saveNote({ id: "old", title: "Old", body: "b", tags: [], updated: 10 });
    saveNote({ id: "new", title: "New", body: "b", tags: [], updated: 20 });
    expect(listNotes().map((n) => n.id)).toEqual(["new", "old"]);
  });

  it("searches notes with scoring and highlights matches", () => {
    saveNote({ id: "a", title: "Greece", body: "Athens is the capital of Greece. Greece is historic.", tags: [] });
    saveNote({ id: "b", title: "Italy", body: "Rome is the capital of Italy.", tags: [] });
    const hits = searchNotes("Greece");
    expect(hits[0].note.id).toBe("a");
    expect(hits[0].score).toBeGreaterThan(1);
    expect(hits[0].snippet.toLowerCase()).toContain("greece");
    expect(highlight("Greece is great", "greece")).toContain("<mark>Greece</mark>");
  });

  it("returns title-only matches with a snippet and ignores empty queries", () => {
    saveNote({ id: "a", title: "Greece", body: "no mention here", tags: [] });
    expect(searchNotes("  ")).toEqual([]);
    expect(searchNotes("greece")[0].snippet).toContain("no mention here");
    expect(searchNotes("missing")).toEqual([]);
  });

  it("escapes HTML before inserting highlight markup", () => {
    expect(highlight("<b>x</b>", "b")).not.toContain("<b>");
    expect(highlight("plain", "")).toBe("plain");
  });

  it("survives corrupt note storage", () => {
    localStorage.setItem("topos.notes.v1", "not json");
    expect(listNotes()).toEqual([]);
    localStorage.setItem("topos.notes.v1", '{"not":"an array"}');
    expect(listNotes()).toEqual([]);
  });

  it("stores generic key/values and falls back on corrupt data", () => {
    kvSet("x", { a: 1 });
    expect(kvGet("x", {})).toEqual({ a: 1 });
    expect(kvGet("missing", 42)).toBe(42);
    localStorage.setItem("topos.x", "{bad");
    expect(kvGet("x", 7)).toBe(7);
  });
});
