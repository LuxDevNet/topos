import { useEffect, useRef, useState } from "react";
import type { SearchResult } from "../lib/types";
import { searxInstance, searchProvider, webSearch, type SearchProvider } from "../lib/tools";
import { invalidateSearchCache, readSearchCache, searchCacheKey, writeSearchCache } from "../lib/searchCache";
import type { SearchLayout } from "../lib/searchLayout";

const PROVIDER_LABELS: Record<SearchProvider, string> = {
  google: "Google",
  duckduckgo: "DuckDuckGo",
  bing: "Bing",
  searxng: "SearXNG",
  auto: "Auto",
};

export default function Search({ initialQuery, provider = searchProvider(), layout = "cards", runId, recentSearches = [], onRunSearch, onOpenResult }: {
  initialQuery?: string;
  provider?: SearchProvider;
  layout?: SearchLayout;
  runId?: number;
  recentSearches?: string[];
  onRunSearch?: (query: string) => void;
  onOpenResult: (result: SearchResult) => void;
} = { onOpenResult: () => {} }) {
  const query = (initialQuery || "").trim();
  const instance = searxInstance();
  const cacheKey = searchCacheKey(provider, instance, query);
  const previousProvider = useRef(provider);
  const previousInstance = useRef(instance);
  useEffect(() => {
    if (previousProvider.current !== provider || previousInstance.current !== instance) {
      invalidateSearchCache(previousProvider.current, previousInstance.current);
      previousProvider.current = provider;
      previousInstance.current = instance;
    }
  }, [provider, instance]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [selected, setSelected] = useState(0);
  const [attempt, setAttempt] = useState(0);

  // Results live in a module cache, so returning from a background tab keeps
  // the search page intact without a refetch.
  useEffect(() => {
    if (!query) {
      setResults([]);
      setLoading(false);
      setErr("");
      return;
    }
    const cached = readSearchCache(cacheKey);
    if (cached) {
      setResults(cached);
      setSelected(0);
      setLoading(false);
      setErr("");
      return;
    }
    let alive = true;
    setLoading(true);
    setErr("");
    webSearch(query, 20).then((r) => {
      if (!alive) return;
      if (r.length) writeSearchCache(cacheKey, r);
      setResults(r);
      setSelected(0);
      if (!r.length) setErr("No results from any provider. Check your connection or try a different provider.");
    }).catch((e: unknown) => {
      if (!alive) return;
      setErr(e instanceof Error ? e.message : "search failed");
      setResults([]);
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, [query, cacheKey, runId, attempt]);

  function retry() {
    invalidateSearchCache(provider, instance);
    setErr("");
    setAttempt((a) => a + 1);
  }

  function renderTitle(r: SearchResult, i: number, withRank = true) {
    return (
      <div className="result-head">
        {withRank && <span className="rank">{i + 1}</span>}
        <a href={r.url} onClick={(e) => { e.preventDefault(); onOpenResult(r); }}>{r.title || r.url}</a>
        <span className="engine">{r.engine}</span>
      </div>
    );
  }

  function renderResults() {
    if (!results.length) return null;
    if (layout === "classic") {
      return (
        <div className="search-classic" data-layout="classic">
          {results.map((r, i) => (
            <div className="result" key={i}>
              {renderTitle(r, i)}
              <div className="snippet">{r.content}</div>
              <div className="url">{r.url}</div>
            </div>
          ))}
        </div>
      );
    }
    if (layout === "compact") {
      return (
        <div className="search-compact" data-layout="compact">
          {results.map((r, i) => (
            <div className="result result-compact" key={i}>
              <span className="result-rank">{i + 1}</span>
              <div className="result-body">
                <a href={r.url} onClick={(e) => { e.preventDefault(); onOpenResult(r); }}>{r.title || r.url}</a>
                <div className="url">{r.url}</div>
              </div>
              <span className="snippet">{r.content}</span>
              <span className="engine">{r.engine}</span>
            </div>
          ))}
        </div>
      );
    }
    if (layout === "magazine") {
      const [lead, ...rest] = results;
      return (
        <div className="search-magazine" data-layout="magazine">
          <div className="result result-feature">
            {renderTitle(lead, 0)}
            <div className="snippet">{lead.content}</div>
            <div className="url">{lead.url}</div>
          </div>
          <div className="search-magazine-grid">
            {rest.map((r, i) => (
              <div className="result" key={i}>
                {renderTitle(r, i + 1)}
                <div className="snippet">{r.content}</div>
              </div>
            ))}
          </div>
        </div>
      );
    }
    if (layout === "split") {
      const active = results[Math.min(selected, results.length - 1)];
      return (
        <div className="search-split" data-layout="split">
          <ol className="search-split-list">
            {results.map((r, i) => (
              <li className={"result result-split-item" + (i === selected ? " on" : "")} key={i}>
                <button onClick={() => setSelected(i)} aria-pressed={i === selected}>
                  <span className="result-rank">{i + 1}</span>
                  <span>{r.title || r.url}</span>
                  <span className="engine">{r.engine}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="search-preview">
            <span className="cap">Preview</span>
            <h3>{active.title || active.url}</h3>
            <p>{active.content || "No snippet returned for this result."}</p>
            <a href={active.url} onClick={(e) => { e.preventDefault(); onOpenResult(active); }}>{active.url}</a>
          </div>
        </div>
      );
    }
    if (layout === "reader") {
      return (
        <div className="search-reader" data-layout="reader">
          {results.map((r, i) => (
            <div className="result result-reader" key={i}>
              <span className="reader-index">{String(i + 1).padStart(2, "0")}</span>
              <div className="reader-body">
                {renderTitle(r, i, false)}
                <div className="snippet">{r.content}</div>
                <div className="url">{r.url}</div>
              </div>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="search-cards" data-layout="cards">
        {results.map((r, i) => (
          <div className="result result-card" key={i}>
            <span className="result-rank">{String(i + 1).padStart(2, "0")}</span>
            <div className="result-body">
              {renderTitle(r, i, false)}
              <div className="snippet">{r.content}</div>
              <div className="url">{r.url}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="module search-module">
      <div className="search-status">
        {query ? (
          <>
            <span>Results for <b>{query}</b></span>
            <span>{PROVIDER_LABELS[provider] || provider}</span>
            <span>{loading ? "Searching..." : results.length + " results"}</span>
          </>
        ) : (
          <span>Type in the address bar to search. Results stay here while you open links in new tabs.</span>
        )}
        <span className="search-note">Results open in a background tab</span>
      </div>
      {err && <div className="err search-error">{err} <button className="btn" onClick={retry}>Retry</button></div>}
      {!query && (
        <div className="search-empty">
          <span className="cap">Search</span>
          <h2>Search from the address bar</h2>
          <p>Results stay here while links open in background tabs. The provider is set in the address bar or the profile menu.</p>
          {recentSearches.length > 0 && (
            <div className="search-recent">
              <span className="cap">Recent searches</span>
              {recentSearches.map((q) => (
                <button key={q} onClick={() => onRunSearch?.(q)}>{q}</button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="results">{renderResults()}</div>
    </div>
  );
}
