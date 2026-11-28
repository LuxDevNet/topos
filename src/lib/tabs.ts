// Tabs are strings. Surface tabs use registry ids; external tabs use an
// "ext:" prefix around the encoded URL so close, reorder and back stay simple.
import { REG, urlFor } from "./design";

const PREFIX = "ext:";

export function externalTabId(url: string): string {
  return PREFIX + encodeURIComponent(url);
}

export function isExternalTab(id: string): boolean {
  return id.startsWith(PREFIX);
}

export function externalUrlFor(id: string): string | null {
  if (!isExternalTab(id)) return null;
  try {
    return decodeURIComponent(id.slice(PREFIX.length));
  } catch {
    return null;
  }
}

export function tabLabel(id: string): string {
  const url = externalUrlFor(id);
  if (url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
  }
  return REG.surfaces[id]?.label || id;
}

export function tabIcon(id: string): string {
  if (isExternalTab(id)) return "globe";
  return REG.surfaces[id]?.icon || "globe";
}

export function tabUrl(id: string): string {
  return externalUrlFor(id) || urlFor(id);
}

export function surfaceIdForUrl(url: string): string | null {
  const hit = Object.keys(REG.surfaces).find((id) => urlFor(id) === url);
  return hit || null;
}
