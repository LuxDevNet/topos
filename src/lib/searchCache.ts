// In-memory search result cache. Switching tabs must not throw away the
// results the user is reading, and it must not refetch them either.
import type { SearchResult } from "./types";

const LIMIT = 20;
export const SEARCH_CACHE_TTL_MS = 60_000;
const cache = new Map<string, { results: SearchResult[]; at: number }>();

export function searchCacheKey(provider: string, instance: string, query: string): string {
  return [provider, instance, query.trim().toLowerCase()].join("|");
}

export function readSearchCache(key: string, now = Date.now()): SearchResult[] | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (now - entry.at > SEARCH_CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.results;
}

export function writeSearchCache(key: string, results: SearchResult[], now = Date.now()): void {
  cache.delete(key);
  cache.set(key, { results, at: now });
  while (cache.size > LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function invalidateSearchCache(provider?: string, instance?: string): void {
  for (const key of [...cache.keys()]) {
    const [keyProvider, keyInstance] = key.split("|");
    const providerMatch = !provider || keyProvider === provider;
    const instanceMatch = !instance || keyInstance === instance;
    if (providerMatch && instanceMatch) cache.delete(key);
  }
}

export function clearSearchCache(): void {
  cache.clear();
}
