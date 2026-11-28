import { beforeEach, describe, expect, it } from "vitest";
import {
  clearDownloads, formatDownloadTime, loadDownloads, recordDownload, removeDownload, saveDownloads,
} from "./downloads";

describe("download records", () => {
  beforeEach(() => localStorage.clear());

  it("records files opened through the desktop bridge", () => {
    const items = recordDownload({ path: "C:\\work\\notes.md", action: "open", time: 1000 });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "notes.md", path: "C:\\work\\notes.md", kind: "file", action: "open", time: 1000,
    });
    expect(loadDownloads()).toEqual(items);
  });

  it("dedupes the same path and action, keeps the newest first and ignores empty paths", () => {
    recordDownload({ path: "/tmp/a.ts", action: "open", time: 1 });
    recordDownload({ path: "/tmp/b.ts", action: "save", time: 2 });
    const items = recordDownload({ path: "/tmp/a.ts", action: "open", time: 3 });
    expect(items.map((item) => item.path)).toEqual(["/tmp/a.ts", "/tmp/b.ts"]);
    expect(recordDownload({ path: "", time: 4 })).toEqual(items);
  });

  it("records webview downloads with their url and success state", () => {
    const items = recordDownload({
      path: "/tmp/file.pdf", url: "https://example.com/file.pdf", kind: "web", action: "download",
      size: 42, success: true, time: 5,
    });
    expect(items[0]).toMatchObject({ url: "https://example.com/file.pdf", size: 42, success: true, kind: "web" });
  });

  it("removes, clears and tolerates malformed storage", () => {
    const items = recordDownload({ path: "/tmp/a.ts", time: 1 });
    expect(removeDownload(items[0].id)).toEqual([]);
    recordDownload({ path: "/tmp/b.ts", time: 2 });
    expect(clearDownloads()).toEqual([]);
    localStorage.setItem("topos.downloads.v1", "{bad");
    expect(loadDownloads()).toEqual([]);
    saveDownloads([{ id: "x", name: "x", path: "/x", kind: "file", action: "open", time: 1 }]);
    expect(loadDownloads()).toHaveLength(1);
  });

  it("formats a stable timestamp", () => {
    expect(formatDownloadTime(Date.UTC(2026, 0, 2, 12, 0))).toContain("2026");
  });
});
