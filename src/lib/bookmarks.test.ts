import { describe, it, expect, beforeEach } from "vitest";
import {
  addBookmark, bookmarkFromRegistry, currentBookmarkEntry, hasBookmark,
  loadBookmarks, removeBookmark, saveBookmarks, toggleBookmark,
} from "./bookmarks";

describe("saved bookmark store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("seeds the fixed registry list once and persists it", () => {
    const first = loadBookmarks();
    expect(first).toEqual(bookmarkFromRegistry());
    expect(JSON.parse(localStorage.getItem("topos.bookmarks.store.v1")!)).toHaveLength(first.length);
    saveBookmarks(first.slice(0, 2));
    expect(loadBookmarks()).toHaveLength(2);
  });

  it("adds, removes and toggles a starred page without duplicates", () => {
    let store = loadBookmarks();
    store = addBookmark(store, { label: "Example", url: "https://example.com", icon: "globe" }, 10);
    expect(hasBookmark(store, "https://example.com")).toBe(true);
    expect(addBookmark(store, { label: "Example", url: "https://example.com" })).toBe(store);
    store = toggleBookmark(store, { label: "Example", url: "https://example.com" }, 20);
    expect(hasBookmark(store, "https://example.com")).toBe(false);
    expect(removeBookmark(store, "https://example.com")).toEqual(store);
  });

  it("describes the current surface or external URL for starring", () => {
    expect(currentBookmarkEntry("workspace.notes", null)).toEqual({
      label: "Notes", url: "topos://notes", icon: "file-text",
    });
    expect(currentBookmarkEntry("ext:https%3A%2F%2Fexample.com", "https://example.com")).toEqual({
      label: "example.com", url: "https://example.com", icon: "globe",
    });
  });
});
