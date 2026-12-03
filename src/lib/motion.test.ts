import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";

/**
 * Contract change.polish.w7.motion.once — Wave 7 "Motion, once".
 * All assertions parse the static sources from disk (no network, clock,
 * randomness or ordering): src/App.css and the runtime registry mirror
 * src/assets/design/registry.json, following the pattern of design.test.ts.
 */

type CssRule = { selector: string; decls: string; starting: boolean };
type CssBlock = { prelude: string; body: string };

interface SpringPaddingPolicy {
  token: string;
  restPx: number;
  expandedPx: number;
  durationMs: number;
  easing: string;
  appliesTo: string[];
}

const cssText = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");
const registry = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/assets/design/registry.json"), "utf8"),
) as { policy: { motion: { springPadding: SpringPaddingPolicy } } };
const spring = registry.policy.motion.springPadding;

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Every top-level brace block with its prelude, in source order. */
function blocks(text: string): CssBlock[] {
  const out: CssBlock[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    if (open < 0) break;
    const prelude = text.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth > 0) {
      if (text[j] === "{") depth++;
      else if (text[j] === "}") depth--;
      j++;
    }
    out.push({ prelude, body: text.slice(open + 1, j - 1) });
    i = j;
  }
  return out;
}

function parseRules(text: string, starting = false): CssRule[] {
  const out: CssRule[] = [];
  for (const b of blocks(text)) {
    if (b.prelude.startsWith("@starting-style")) {
      out.push(...parseRules(b.body, true));
      continue;
    }
    if (b.prelude.startsWith("@")) continue; // keyframes/media/font-face handled separately
    out.push({ selector: b.prelude, decls: b.body, starting });
  }
  return out;
}

const clean = stripComments(cssText);
const allRules = parseRules(clean);
const keyframes = new Map<string, string>();
const mediaBlocks: CssBlock[] = [];
for (const b of blocks(clean)) {
  if (b.prelude.startsWith("@keyframes")) {
    keyframes.set(b.prelude.replace(/^@keyframes\s+/, "").trim(), b.body);
  } else if (b.prelude.startsWith("@media")) {
    mediaBlocks.push(b);
  }
}

function declPairs(rule: CssRule): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const d of rule.decls.split(";")) {
    const i = d.indexOf(":");
    if (i > 0) out.push([d.slice(0, i).trim(), d.slice(i + 1).trim()]);
  }
  return out;
}

function declValue(rule: CssRule, prop: string): string | undefined {
  let found: string | undefined;
  for (const [prop_, val] of declPairs(rule)) {
    if (prop_ === prop) found = val;
  }
  return found;
}

function rule(selector: string, starting = false): CssRule | undefined {
  return allRules.find((r) => r.starting === starting && r.selector === selector);
}

/** Compound class tokens of a selector (selector groups, split on combinators). */
function compounds(selector: string): string[] {
  const out: string[] = [];
  for (const group of selector.split(",")) {
    for (const part of group.trim().split(/\s*[>+~]\s*|\s+/)) {
      if (part.trim()) out.push(part.trim());
    }
  }
  return out;
}

function tokenMatches(token: string, selector: string): boolean {
  return (
    token === selector ||
    token.startsWith(selector + ":") ||
    token.startsWith(selector + ".")
  );
}

function ruleTouches(rule: CssRule, selector: string): boolean {
  return compounds(rule.selector).some((t) => tokenMatches(t, selector));
}

/** Selectors whose base rule carries exactly one padding transition on the spring tokens. */
function springPadTransitionSelectors(): string[] {
  const out: string[] = [];
  for (const r of allRules) {
    if (r.starting) continue;
    if (!/^\.[A-Za-z0-9_-]+$/.test(r.selector)) continue; // simple base selectors only
    const transition = declValue(r, "transition");
    if (!transition) continue;
    const parts = transition.split(",").map((p) => p.trim());
    const padParts = parts.filter((p) => /^padding(-[a-z]+)?(\s|$)/.test(p));
    if (padParts.length !== 1) continue;
    if (!padParts[0].includes("var(--spring-duration)")) continue;
    if (!padParts[0].includes("var(--spring-ease)")) continue;
    const declaresPadToken = (token: string) =>
      allRules.some(
        (x) =>
          ruleTouches(x, r.selector) &&
          declPairs(x).some(
            ([prop, val]) => /^padding(-[a-z]+)?$/.test(prop) && val.includes(token),
          ),
      );
    if (declaresPadToken("--spring-pad-rest") && declaresPadToken("--spring-pad-open")) {
      out.push(r.selector);
    }
  }
  return out;
}

describe("motion (change.polish.w7.motion.once)", () => {
  it("test.motion.w7.spring-padding.once: the view-open motion is one spring padding transition, content visible on the first frame", () => {
    const pageRules = allRules.filter((r) => !r.starting && r.selector === ".page");
    expect(pageRules).toHaveLength(1);
    const page = pageRules[0];
    const transition = declValue(page, "transition");
    expect(transition).toBeTruthy();
    const parts = (transition || "").split(",").map((p) => p.trim());
    const padParts = parts.filter((p) => /^padding(-[a-z]+)?(\s|$)/.test(p));
    expect(padParts).toHaveLength(1); // padding participates exactly once
    expect(padParts[0]).toContain("var(--spring-duration)");
    expect(padParts[0]).toContain("var(--spring-ease)");
    const open = declValue(page, "padding");
    expect(open).toContain("var(--spring-pad-open)"); // opened state
    const start = rule(".page", true);
    expect(start).toBeTruthy();
    expect(declValue(start!, "padding")).toContain("var(--spring-pad-rest)"); // rest state
    const entrance = page.decls + ";" + (start ? start.decls : "");
    expect(entrance).not.toMatch(/opacity|transform|animation/); // first frame is visible
    expect(spring.restPx).toBe(8);
    expect(spring.expandedPx).toBe(13);
  });

  it("test.motion.w7.appliesTo.matches.transitions: policy.motion.springPadding.appliesTo equals the selectors that transition the spring pad tokens", () => {
    const actual = [...new Set(springPadTransitionSelectors())].sort();
    const declared = [...new Set(spring.appliesTo)].sort();
    expect(declared).toEqual(actual);
    expect(declared.length).toBeGreaterThan(0);
    for (const entry of declared) {
      expect(entry.startsWith(".")).toBe(true); // literal CSS selectors, not prose
      expect(allRules.some((r) => compounds(r.selector).some((t) => t === entry))).toBe(true);
    }
  });

  it("test.motion.w7.pageIn.no-opacity-from-zero: pageIn never starts invisible and no rule animates .page", () => {
    const pageIn = keyframes.get("pageIn");
    expect(pageIn).toBeTruthy();
    expect(pageIn).not.toMatch(/opacity/); // no opacity < 1 in any frame
    const users = allRules.filter(
      (r) => (declValue(r, "animation") || "").includes("pageIn"),
    );
    expect(users.length).toBeGreaterThan(0);
    for (const r of users) {
      expect(ruleTouches(r, ".page")).toBe(false); // .page is not an entrance-animated rule
    }
    const page = rule(".page");
    expect(page).toBeTruthy();
    expect(declValue(page!, "animation")).toBeUndefined();
  });

  it("test.motion.w7.breathe.newtab.not-infinite: the New Tab dot keeps a static ring and never runs breathe", () => {
    const dot = rule(".nt-brand i");
    expect(dot).toBeTruthy();
    expect(dot!.decls).not.toMatch(/animation|breathe|infinite/);
    expect(declValue(dot!, "box-shadow")).toContain("var(--accent-soft)"); // static ring
    const breatheUsers = allRules.filter(
      (r) => (declValue(r, "animation") || "").includes("breathe"),
    );
    for (const r of breatheUsers) {
      expect(ruleTouches(r, ".nt-brand i")).toBe(false);
    }
  });

  it("test.motion.w7.row.transform.shared: search hit rows, note rows and palette rows share exactly one transform entrance", () => {
    const rowRule = allRules.find(
      (r) => (declValue(r, "animation") || "").includes("rowIn"),
    );
    expect(rowRule).toBeTruthy();
    const rowSelectors = rowRule!.selector.split(",").map((s) => s.trim());
    for (const cls of [".result", ".result-card", ".note-item", ".pitem"]) {
      expect(rowSelectors).toContain(cls);
    }
    const animation = declValue(rowRule!, "animation") || "";
    expect(animation).toMatch(/^rowIn\s+200ms\s+var\(--spring-ease\)/); // ≤ 200ms, spring ease
    const rowIn = keyframes.get("rowIn");
    expect(rowIn).toBeTruthy();
    expect(rowIn).toMatch(/transform/);
    expect(rowIn).not.toMatch(/opacity/); // no opacity from 0
    for (const r of allRules) {
      if (r === rowRule) continue;
      if (![".result", ".result-card", ".note-item", ".pitem"].some((cls) => ruleTouches(r, cls))) continue;
      const tv = declValue(r, "transition");
      if (tv) expect(tv).not.toMatch(/transform/); // the shared entrance is the only transform effect
      expect(declValue(r, "animation") || "").not.toMatch(/rowIn/);
    }
  });

  it("test.motion.w7.row.stagger.four: the static stagger covers at most the first four rows and every delay is a fixed literal", () => {
    const delayRules = allRules.filter((r) => declValue(r, "animation-delay") !== undefined);
    expect(delayRules.length).toBeGreaterThan(0);
    const distinct = new Set<string>();
    for (const r of delayRules) {
      const delay = declValue(r, "animation-delay") || "";
      expect(delay).toMatch(/^\d+ms$/); // fixed literal, no calc, no runtime value
      expect(r.selector).not.toMatch(/nth-child\(\s*\d*n/); // no n+ form: rows 5+ are never selected
      expect(r.selector).toMatch(/:nth-child\(\d+\)/); // static nth-child positions only
      distinct.add(delay);
    }
    expect([...distinct].sort()).toEqual(["120ms", "40ms", "80ms"]); // row 1 rests at 0ms; steps reach only row 4
    const rowRule = allRules.find(
      (r) => (declValue(r, "animation") || "").includes("rowIn"),
    );
    expect(declValue(rowRule!, "animation-delay")).toBeUndefined(); // base entrance has no delay
  });

  it("test.motion.w7.reduced-motion.cut.kept: reduced motion still cuts transitions and disables animations globally", () => {
    const reduced = mediaBlocks.find(
      (b) => b.prelude.replace(/\s+/g, "") === "@media(prefers-reduced-motion:reduce)",
    );
    expect(reduced).toBeTruthy();
    expect(reduced!.body).toContain("*,*::before,*::after{"); // global cut: covers rows and view-open padding
    expect(reduced!.body).toContain("transition-duration:.01ms!important");
    expect(reduced!.body).toContain("animation:none!important");
  });
});
