// One persisted bookmark store for the fixed registry list and user stars.
// Registry entries seed the store once; later edits survive restarts.
import { REG, labelFor, urlFor } from "./design";
import { kvGet, kvSet } from "./storage";

export interface Bookmark {
  id: string;
  label: string;
  url: string;
  icon: string;
  createdAt: number;
  source: "registry" | "user";
}

const KEY = "bookmarks.store.v1";

function idFor(url: string): string {
  return "bm." + encodeURIComponent(url);
}

export function bookmarkFromRegistry(): Bookmark[] {
  return REG.chrome.bookmarks.map((b, i) => ({
    id: idFor(b.url),
    label: b.label,
    url: b.url,
    icon: b.icon || "bookmark",
    createdAt: i,
    source: "registry" as const,
  }));
}

export function loadBookmarks(): Bookmark[] {
  const raw = kvGet<Bookmark[] | null>(KEY, null);
  if (raw === null) {
    const seeded = bookmarkFromRegistry();
    kvSet(KEY, seeded);
    return seeded;
  }
  return Array.isArray(raw) ? raw : [];
}

export function saveBookmarks(bookmarks: Bookmark[]): void {
  kvSet(KEY, bookmarks);
}

export function hasBookmark(bookmarks: Bookmark[], url: string): boolean {
  return bookmarks.some((b) => b.url === url);
}

export function addBookmark(
  bookmarks: Bookmark[],
  entry: { label: string; url: string; icon?: string },
  now = Date.now(),
): Bookmark[] {
  if (!entry.url || hasBookmark(bookmarks, entry.url)) return bookmarks;
  return [
    ...bookmarks,
    {
      id: idFor(entry.url),
      label: entry.label.trim() || entry.url,
      url: entry.url,
      icon: entry.icon || "bookmark",
      createdAt: now,
      source: "user",
    },
  ];
}

export function removeBookmark(bookmarks: Bookmark[], url: string): Bookmark[] {
  return bookmarks.filter((b) => b.url !== url);
}

export function toggleBookmark(
  bookmarks: Bookmark[],
  entry: { label: string; url: string; icon?: string },
  now = Date.now(),
): Bookmark[] {
  return hasBookmark(bookmarks, entry.url)
    ? removeBookmark(bookmarks, entry.url)
    : addBookmark(bookmarks, entry, now);
}

/** The star label for a surface tab or an external URL. */
export function currentBookmarkEntry(id: string, externalUrl: string | null): { label: string; url: string; icon: string } {
  if (externalUrl) {
    let label = externalUrl;
    try { label = new URL(externalUrl).hostname.replace(/^www\./, ""); } catch { /* keep url */ }
    return { label, url: externalUrl, icon: "globe" };
  }
  return {
    label: labelFor(id),
    url: urlFor(id),
    icon: REG.surfaces[id]?.icon || "bookmark",
  };
}
