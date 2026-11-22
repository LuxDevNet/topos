import { describe, it, expect, beforeEach } from "vitest";
import { saveNote, getNote, listNotes, deleteNote, searchNotes, highlight, kvGet, kvSet } from "./storage";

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

  it("searches notes with scoring and highlights matches", () => {
    saveNote({ id: "a", title: "Greece", body: "Athens is the capital of Greece. Greece is historic.", tags: [] });
    saveNote({ id: "b", title: "Italy", body: "Rome is the capital of Italy.", tags: [] });
    const hits = searchNotes("Greece");
    expect(hits.map((h) => h.note.id)).toEqual(["a"]);
    expect(hits[0].snippet).toContain("Athens");
    expect(hits[0].score).toBeGreaterThanOrEqual(5);
    expect(highlight("Greece is great", "greece")).toBe("<mark>Greece</mark> is great");
    expect(highlight("<b>no</b>", "greece")).toBe("&lt;b&gt;no&lt;/b&gt;");
    expect(searchNotes("")).toEqual([]);
  });

  it("stores generic key/values", () => {
    kvSet("x", { a: 1 });
    expect(kvGet("x", {})).toEqual({ a: 1 });
    expect(kvGet("missing", 42)).toBe(42);
  });
});
