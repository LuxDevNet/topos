// Deterministic AI-style summary of search results. The same input always
// produces the same summary; an LLM may replace the prose later, but the
// extractive result is the guaranteed fallback and the testable contract.
import type { SearchResult } from "./types";

export interface SummarySource {
  title: string;
  url: string;
  engine: string;
}

export interface AiSummary {
  query: string;
  text: string;
  bullets: string[];
  sources: SummarySource[];
  kind: "extractive" | "llm";
}

const STOP = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "is", "are",
  "was", "were", "be", "by", "from", "at", "as", "that", "this", "it", "its", "into",
]);

export function isMultiWordQuery(query: string): boolean {
  return query.trim().split(/\s+/).filter(Boolean).length > 1;
}

export function queryTerms(query: string): string[] {
  return [...new Set(
    query.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !STOP.has(word)),
  )];
}

function clean(text: string): string {
  return text.replace(/\s+/g, " ").replace(/^[\s"“”'‘’\-–—]+|[\s"“”'‘’]+$/g, "").trim();
}

export function splitSentences(text: string): string[] {
  const cleaned = clean(text);
  if (!cleaned) return [];
  return cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(\[])/)
    .map(clean)
    .filter((sentence) => sentence.length >= 24);
}

function scoreSentence(sentence: string, terms: string[], rank: number): number {
  const lower = sentence.toLowerCase();
  let score = Math.max(0, 6 - rank * 1.5);
  for (const term of terms) {
    if (lower.includes(term)) score += 3;
  }
  if (/\b(is|are|was|were|means|refers|includes|offers|provides)\b/i.test(sentence)) score += 1;
  return score;
}

/**
 * Build an extractive summary from the top results. Returns null when there is
 * nothing citable so the caller can omit the card rather than invent content.
 */
export function buildSummary(query: string, results: SearchResult[], maxSentences = 4): AiSummary | null {
  if (!query.trim() || !results.length) return null;
  const terms = queryTerms(query);
  const candidates: Array<{ sentence: string; score: number; rank: number }> = [];

  results.slice(0, 8).forEach((result, rank) => {
    for (const sentence of splitSentences(result.content)) {
      candidates.push({ sentence, score: scoreSentence(sentence, terms, rank), rank });
    }
  });

  candidates.sort((a, b) => b.score - a.score || a.rank - b.rank
    || (a.sentence < b.sentence ? -1 : a.sentence > b.sentence ? 1 : 0));

  const picked: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const fingerprint = candidate.sentence.toLowerCase().slice(0, 70);
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    picked.push(candidate.sentence);
    if (picked.length >= maxSentences) break;
  }

  if (!picked.length) {
    const fallback = clean(results[0].content || results[0].title);
    if (fallback) picked.push(fallback.slice(0, 320));
  }
  if (!picked.length) return null;

  const text = picked.join(" ");
  const bullets = results
    .slice(0, 3)
    .map((result) => clean(result.title) || clean(result.url))
    .filter(Boolean);
  const sources = results.slice(0, 5).map((result) => ({
    title: clean(result.title) || result.url,
    url: result.url,
    engine: result.engine,
  }));

  return { query: query.trim(), text, bullets, sources, kind: "extractive" };
}

/** Prompt used when an OpenAI-compatible model is configured. */
export function summaryPrompt(query: string, results: SearchResult[]): string {
  const sources = results.slice(0, 6)
    .map((result, index) => `[${index + 1}] ${result.title}\n${result.url}\n${clean(result.content).slice(0, 600)}`)
    .join("\n\n");
  return [
    `Question: ${query}`,
    "Write a short, neutral answer in 3-5 sentences using only the sources below.",
    "Name the source domain when a claim is specific. Do not invent facts.",
    "",
    sources,
  ].join("\n");
}
