import { useEffect, useRef, useState } from "react";
import { kvGet, kvSet } from "../lib/storage";
import { presentResults, type PresentedResult } from "../lib/searchView";
import { webSearch, searchProvider, setSearchProvider, type SearchProvider } from "../lib/tools";

const INSTANCES = [
  "https://searx.be",
  "https://baresearch.org",
  "https://search.hbubli.cc",
  "https://search.inetol.net",
];

const FRESH_MS = 60_000;
const cache = new Map<string, { at: number; rows: PresentedResult[] }>();

function cacheKey(query: string, provider: string, instance: string): string {
  return `${provider}\n${instance}\n${query.trim().toLowerCase()}`;
}

export default function Search({ initialQuery, onOpenUrl }: { initialQuery?: string; onOpenUrl?: (url: string) => void } = {}) {
  const [q, setQ] = useState(initialQuery || "");
  const [hits, setHits] = useState<PresentedResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [instance, setInstance] = useState(() => kvGet<string>("searx.instance", INSTANCES[0]));
  const [provider, setProvider] = useState<SearchProvider>(() => searchProvider());
  const req = useRef(0);

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    const query = q.trim();
    if (!query) return;
    const id = ++req.current;
    const key = cacheKey(query, provider, instance);
    const saved = cache.get(key);
    if (saved && Date.now() - saved.at < FRESH_MS) {
      setHits(saved.rows);
      setErr(saved.rows.length ? "" : "No results.");
      setLoading(false);
      return;
    }
    if (saved) setHits(saved.rows);
    setLoading(true);
    setErr("");
    try {
      const rows = presentResults(await webSearch(query, 8));
      if (id !== req.current) return;
      cache.set(key, { at: Date.now(), rows });
      setHits(rows);
      if (!rows.length) setErr("No results.");
    } catch (error: any) {
      if (id !== req.current) return;
      setErr(error?.message || "Search failed.");
      if (!saved) setHits([]);
    } finally {
      if (id === req.current) setLoading(false);
    }
  }

  useEffect(() => { if (initialQuery) void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const engine = hits.find((h) => h.engine)?.engine;

  return (
    <div className="module search-module">
      <form className="bar" onSubmit={run} role="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" autoFocus aria-label="Search query" />
        <button type="submit">Search</button>
      </form>
      <div className="search-meta">
        <select aria-label="Search provider" value={provider} onChange={(e) => { const p = e.target.value as SearchProvider; setProvider(p); setSearchProvider(p); }}>
          <option value="google">Google</option>
          <option value="duckduckgo">DuckDuckGo</option>
          <option value="bing">Bing</option>
          <option value="searxng">SearXNG</option>
          <option value="auto">Auto</option>
        </select>
        {provider === "searxng" && (
          <select aria-label="SearXNG instance" value={instance} onChange={(e) => { const v = e.target.value; setInstance(v); kvSet("searx.instance", v); }}>
            {[...new Set([instance, ...INSTANCES])].map((u) => <option key={u} value={u}>{u.replace(/^https:\/\//, "")}</option>)}
          </select>
        )}
        <span className="search-status">
          {loading ? "Searching…" : hits.length ? `${hits.length} results${engine ? ` · ${engine}` : ""}` : ""}
        </span>
      </div>
      {err && <div className="err">{err}</div>}
      <div className="search-list">
        {hits.map((hit) => (
          <a
            className="search-hit"
            key={hit.url}
            href={hit.url}
            onClick={(e) => { e.preventDefault(); onOpenUrl ? onOpenUrl(hit.url) : (window.location.href = hit.url); }}
          >
            {hit.host && <span className="search-host">{hit.host}</span>}
            <span className="search-title">{hit.title}</span>
            {hit.snippet && <span className="search-snippet">{hit.snippet}</span>}
          </a>
        ))}
      </div>
    </div>
  );
}
