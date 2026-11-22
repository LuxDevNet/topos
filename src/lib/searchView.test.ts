import { describe, expect, it } from "vitest";
import { clip, hostOf, presentResults } from "./searchView";
import type { SearchResult } from "./types";

function row(over: Partial<SearchResult>): SearchResult {
  return { title: "Title", url: "https://example.com/a", content: "Body", engine: "google", ...over };
}

describe("search result presentation", () => {
  it("keeps a short title, host, and snippet in source order", () => {
    const rows = presentResults([
      row({ title: "xAI", url: "https://www.x.ai/news", content: "The latest from xAI.", engine: "google" }),
      row({ title: "Docs", url: "https://docs.x.ai/guide", content: "API reference.", engine: "google" }),
    ]);
    expect(rows.map((r) => r.title)).toEqual(["xAI", "Docs"]);
    expect(rows[0].host).toBe("x.ai");
    expect(rows[0].snippet).toBe("The latest from xAI.");
    expect(rows[1].url).toBe("https://docs.x.ai/guide");
  });

  it("strips markup, collapses space, and clips a long snippet on a word", () => {
    const messy = "Hello&nbsp;&amp;&nbsp;<b>world</b>   " + "token ".repeat(40);
    const clipped = clip(messy, 160);
    expect(clipped.startsWith("Hello & world")).toBe(true);
    expect(clipped.endsWith("…")).toBe(true);
    expect(clipped.length).toBeLessThanOrEqual(161);
    expect(clipped.includes("<b>")).toBe(false);
    expect(hostOf("https://www.Example.com/path")).toBe("example.com");
  });

  it("drops empty, non-http, and duplicate urls", () => {
    const rows = presentResults([
      row({ title: "", url: "", content: "nope" }),
      row({ title: "Script", url: "javascript:alert(1)", content: "bad" }),
      row({ title: "One", url: "https://news.example/xai/", content: "first" }),
      row({ title: "One again", url: "https://news.example/xai", content: "duplicate" }),
      row({ title: "Two", url: "https://other.example/y", content: "" }),
    ]);
    expect(rows).toEqual([
      { title: "One", url: "https://news.example/xai/", host: "news.example", snippet: "first", engine: "google" },
      { title: "Two", url: "https://other.example/y", host: "other.example", snippet: "", engine: "google" },
    ]);
  });
});
