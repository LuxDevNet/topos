// Download records. Two producers feed this list: the desktop bridge (files
// opened or saved in the IDE) and native webview downloads reported by Rust.
import { kvGet, kvSet } from "./storage";

export interface DownloadRecord {
  id: string;
  name: string;
  path: string;
  url?: string;
  kind: "file" | "web";
  action: "open" | "save" | "download";
  time: number;
  size?: number;
  success?: boolean;
}

const KEY = "downloads.v1";
const LIMIT = 100;

function basename(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || path;
}

export function loadDownloads(): DownloadRecord[] {
  const saved = kvGet<DownloadRecord[]>(KEY, []);
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((item): item is DownloadRecord => !!item && typeof item.path === "string" && typeof item.id === "string")
    .sort((a, b) => b.time - a.time);
}

export function saveDownloads(items: DownloadRecord[]): void {
  kvSet(KEY, items.slice(0, LIMIT));
}

export function recordDownload(input: {
  path: string;
  name?: string;
  url?: string;
  kind?: "file" | "web";
  action?: "open" | "save" | "download";
  size?: number;
  success?: boolean;
  time?: number;
}): DownloadRecord[] {
  const path = String(input.path || "").trim();
  if (!path) return loadDownloads();
  const record: DownloadRecord = {
    id: `d.${(input.time ?? Date.now()).toString(36)}.${Math.random().toString(36).slice(2, 6)}`,
    name: input.name?.trim() || basename(path),
    path,
    url: input.url,
    kind: input.kind || (input.url ? "web" : "file"),
    action: input.action || "open",
    time: input.time ?? Date.now(),
    size: input.size,
    success: input.success,
  };
  const next = [record, ...loadDownloads().filter((item) => !(item.path === path && item.action === record.action))];
  saveDownloads(next);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("topos:downloads-changed"));
  return loadDownloads();
}

export function removeDownload(id: string): DownloadRecord[] {
  const next = loadDownloads().filter((item) => item.id !== id);
  saveDownloads(next);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("topos:downloads-changed"));
  return next;
}

export function clearDownloads(): DownloadRecord[] {
  saveDownloads([]);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("topos:downloads-changed"));
  return [];
}

export function formatDownloadTime(time: number): string {
  try {
    return new Date(time).toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return String(time);
  }
}
