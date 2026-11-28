import { describe, it, expect, beforeEach } from "vitest";
import {
  clearSearchCache,
  invalidateSearchCache,
  readSearchCache,
  searchCacheKey,
  SEARCH_CACHE_TTL_MS,
  writeSearchCache,
} from "./searchCache";

const results = [{ title: "Paris", url: "https://x.test", content: "City", engine: "google" }];

describe("search result cache", () => {
  beforeEach(() => {
    clearSearchCache();
  });

  it("keys by provider, instance and normalized query", () => {
    expect(searchCacheKey("google", "https://searx.be", "  Paris ")).toBe("google|https://searx.be|paris");
  });

  it("round-trips results and clears", () => {
    const key = searchCacheKey("bing", "i", "paris");
    expect(readSearchCache(key)).toBeNull();
    writeSearchCache(key, results, 1);
    expect(readSearchCache(key, 2)).toEqual(results);
    clearSearchCache();
    expect(readSearchCache(key)).toBeNull();
  });

  it("test.search.cache.ttl: expires entries after the TTL and drops them", () => {
    const key = searchCacheKey("google", "i", "paris");
    writeSearchCache(key, results, 1_000);
    expect(readSearchCache(key, 1_000 + SEARCH_CACHE_TTL_MS)).toEqual(results);
    expect(readSearchCache(key, 1_000 + SEARCH_CACHE_TTL_MS + 1)).toBeNull();
    expect(readSearchCache(key, 1_000 + SEARCH_CACHE_TTL_MS + 2)).toBeNull();
  });

  it("test.search.cache.invalidation: invalidates one provider or instance without touching the rest", () => {
    const google = searchCacheKey("google", "a", "paris");
    const bing = searchCacheKey("bing", "a", "paris");
    writeSearchCache(google, results, 1);
    writeSearchCache(bing, results, 1);
    invalidateSearchCache("google", "a");
    expect(readSearchCache(google, 2)).toBeNull();
    expect(readSearchCache(bing, 2)).toEqual(results);
  });
});
