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

export interface AppUrl {
  surface: string;
  query?: string;
}

/**
 * Parse an in-app address. `tops://` is accepted as an alias for `topos://`,
 * and `topos://page/notes` resolves to the `workspace.notes` surface so the
 * address bar can always show a full canonical URL.
 */
export function parseAppUrl(input: string): AppUrl | null {
  const match = /^(?:topos|tops):\/\/(.*)$/i.exec(input.trim());
  if (!match) return null;
  const [rawPath, rawQuery = ""] = match[1].split("?", 2);
  let slug = rawPath.replace(/^\/+|\/+$/g, "").toLowerCase();
  if (!slug) return null;
  if (slug.startsWith("page/")) slug = slug.slice("page/".length);
  const bySlug = Object.keys(REG.surfaces).find((id) => urlFor(id).slice("topos://".length) === slug);
  const byId = REG.surfaces[slug] ? slug : null;
  const byLabel = Object.keys(REG.surfaces).find((id) => REG.surfaces[id].label.toLowerCase() === slug);
  const surface = bySlug || byId || byLabel;
  if (!surface) return null;
  const params = new URLSearchParams(rawQuery);
  const query = params.get("q")?.trim();
  return { surface, query: query || undefined };
}

/** Canonical address-bar URL for a surface, including search state. */
export function appUrlFor(surface: string, query?: string): string {
  const base = urlFor(surface);
  if (surface === "browser.search" && query?.trim()) return `${base}?q=${encodeURIComponent(query.trim())}`;
  return base;
}
