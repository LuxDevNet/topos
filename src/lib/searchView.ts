import type { SearchResult } from "./types";

export interface PresentedResult {
  title: string;
  url: string;
  host: string;
  snippet: string;
  engine: string;
}

const TITLE_MAX = 90;
const SNIPPET_MAX = 160;

export function cleanText(value: string): string {
  return (value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function clip(value: string, max: number): string {
  const text = cleanText(value);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  const kept = (space > Math.floor(max * 0.5) ? cut.slice(0, space) : cut).trimEnd();
  return kept + "…";
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function canonical(url: string): string {
  return url.trim().replace(/\/$/, "").toLowerCase();
}

/** Turn provider rows into the list the search page renders. */
export function presentResults(results: SearchResult[]): PresentedResult[] {
  const seen = new Set<string>();
  const out: PresentedResult[] = [];
  for (const row of results) {
    const url = (row.url || "").trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const key = canonical(url);
    if (seen.has(key)) continue;
    seen.add(key);
    const host = hostOf(url);
    const title = clip(row.title || host || url, TITLE_MAX);
    if (!title) continue;
    out.push({
      title,
      url,
      host,
      snippet: clip(row.content || "", SNIPPET_MAX),
      engine: row.engine || "",
    });
  }
  return out;
}
