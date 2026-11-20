import { useEffect, useState } from "react";
import type { SearchResult } from "../lib/types";
import { kvGet, kvSet } from "../lib/storage";
import { webSearch, searchProvider, setSearchProvider, type SearchProvider } from "../lib/tools";

const INSTANCES = [
  "https://searx.be",
  "https://baresearch.org",
  "https://search.hbubli.cc",
  "https://search.inetol.net",
];

export default function Search({ initialQuery, onOpenUrl }: { initialQuery?: string; onOpenUrl?: (url: string) => void } = {}) {
  const [q, setQ] = useState(initialQuery || "");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [instance, setInstance] = useState(() => kvGet<string>("searx.instance", INSTANCES[0]));
  const [provider, setProvider] = useState<SearchProvider>(() => searchProvider());

  useEffect(() => { kvSet("searx.instance", instance); }, [instance]);

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    if (!q.trim()) return;
    setLoading(true); setErr("");
    try {
      const r = await webSearch(q, 20);
      setResults(r);
      if (!r.length) setErr("No results from any provider. Check your connection or try a different search provider.");
    } catch (e: any) {
      setErr(e?.message || "search failed");
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  // When the shell sends a query from the omnibox, run it immediately.
  useEffect(() => { if (initialQuery) void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="module">
      <form className="bar" onSubmit={run}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="search the internet..." autoFocus />
        <button type="submit" disabled={loading}>{loading ? "Searching..." : "Search"}</button>
      </form>
      <div className="bar subbar">
        <label>Provider</label>
        <select value={provider} onChange={(e) => { const p = e.target.value as SearchProvider; setProvider(p); setSearchProvider(p); }}>
          <option value="google">Google (default)</option>
          <option value="duckduckgo">DuckDuckGo</option>
          <option value="bing">Bing</option>
          <option value="searxng">SearXNG</option>
          <option value="auto">Auto — try all</option>
        </select>
        {provider === "searxng" && (
          <>
            <label>Instance</label>
            <select value={instance} onChange={(e) => setInstance(e.target.value)}>
              {[...new Set([instance, ...INSTANCES])].map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </>
        )}
        <span className="hint">The chosen provider is tried first, then the others as fallbacks. Badge shows who answered.</span>
      </div>
      {err && <div className="err">{err}</div>}
      <div className="results">
        {results.map((r, i) => (
          <div className="result" key={i}>
            <div className="result-head">
              <span className="rank">{i + 1}</span>
              <a href={r.url} onClick={(e) => { e.preventDefault(); onOpenUrl ? onOpenUrl(r.url) : (window.location.href = r.url); }}>{r.title || r.url}</a>
              <span className="engine">{r.engine}</span>
            </div>
            <div className="snippet">{r.content}</div>
            <div className="url">{r.url}</div>
          </div>
        ))}
      </div>
    </div>
  );
}