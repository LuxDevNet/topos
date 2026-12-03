import { describe, expect, it } from "vitest";
import { buildSummary, isMultiWordQuery, queryTerms, splitSentences, summaryPrompt } from "./summary";
import type { SearchResult } from "./types";

const results: SearchResult[] = [
  {
    title: "Amazon - online shopping",
    url: "https://www.amazon.com/",
    content: "Amazon is an online retailer. It sells books, electronics and household goods. Prime members receive delivery benefits.",
    engine: "google",
  },
  {
    title: "Amazon river",
    url: "https://example.com/amazon-river",
    content: "The Amazon is the largest river by discharge volume in the world. It flows through South America.",
    engine: "duckduckgo",
  },
  {
    title: "Amazon rainforest",
    url: "https://example.org/rainforest",
    content: "The Amazon rainforest is a moist broadleaf tropical rainforest. Most of it is in Brazil.",
    engine: "bing",
  },
];

describe("AI summary builder", () => {
  it("only summarizes queries longer than one word", () => {
    expect(isMultiWordQuery("amazon")).toBe(false);
    expect(isMultiWordQuery("amazon river")).toBe(true);
    expect(isMultiWordQuery("  ")).toBe(false);
  });

  it("extracts query-relevant sentences deterministically", () => {
    const first = buildSummary("amazon river", results)!;
    const second = buildSummary("amazon river", results)!;
    expect(first).toEqual(second);
    expect(first.kind).toBe("extractive");
    expect(first.text.toLowerCase()).toContain("river");
    expect(first.sources).toHaveLength(3);
    expect(first.sources[0]).toEqual({ title: "Amazon - online shopping", url: "https://www.amazon.com/", engine: "google" });
    expect(first.bullets).toEqual(["Amazon - online shopping", "Amazon river", "Amazon rainforest"]);
  });

  it("returns null without results and falls back to a short snippet", () => {
    expect(buildSummary("amazon river", [])).toBeNull();
    expect(buildSummary("", results)).toBeNull();
    const short = buildSummary("x y", [{ title: "T", url: "https://x.test", content: "Short.", engine: "google" }])!;
    expect(short.text).toBe("Short.");
  });

  it("splits sentences, drops stop words and builds a grounded prompt", () => {
    expect(splitSentences("One complete sentence here. Another complete sentence follows!")).toHaveLength(2);
    expect(queryTerms("the amazon river in Brazil")).toEqual(["amazon", "river", "brazil"]);
    const prompt = summaryPrompt("amazon river", results);
    expect(prompt).toContain("Question: amazon river");
    expect(prompt).toContain("https://www.amazon.com/");
    expect(prompt).toContain("Do not invent facts");
  });
});
