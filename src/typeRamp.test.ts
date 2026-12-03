import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// change.polish.w5.type.ramp.1 — deterministic static CSS audit of the 13/15/18
// type ramp in src/App.css. Pure fs + regex: no network, no clock, no random
// values, no order dependence.

// Resolved relative to this test file. (The contract's `new URL('./App.css',
// import.meta.url)` resolves to the Vite dev-server URL, not a file URL, at
// module scope under vitest 4 + jsdom; import.meta.dirname stays a real path.)
const cssSource = readFileSync(join(import.meta.dirname, "App.css"), "utf8");

// Strip /* */ comments once.
const noComments = cssSource.replace(/\/\*[\s\S]*?\*\//g, "");

// Drop @media blocks (none of the audited selectors live in one; their nested
// braces would confuse the flat `(^|})selector{...}` scan below).
function stripMediaBlocks(text: string): string {
  let out = "";
  let i = 0;
  while (i <= text.length) {
    const at = text.indexOf("@media", i);
    if (at === -1) {
      out += text.slice(i);
      break;
    }
    out += text.slice(i, at);
    const open = text.indexOf("{", at);
    if (open === -1) break;
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth > 0) {
      const ch = text[j];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      j++;
    }
    i = j;
  }
  return out;
}

const stripped = stripMediaBlocks(noComments);

type Rule = { selector: string; declarations: string };
const rules: Rule[] = [];
// NOTE: the contract's literal `(^|})selector{...}` anchor consumes each rule's
// closing `}` and silently skips every second rule (verified against this
// file). Dropping the anchor keeps the same pairing — a match's selector group
// is exactly the text between the previous rule's `}` and the next `{` —
// without skipping rules. At-rule selectors (@font-face, @keyframes) are
// filtered below.
for (const m of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const selector = m[1].trim();
  if (selector.startsWith("@")) continue; // at-rules are not selector rules
  rules.push({ selector, declarations: m[2] });
}

// Declaration string of every rule block whose selector list contains exactly
// `selector` (comma pieces compared after trimming). Throws if absent.
function declarations(selector: string): string {
  const hits = rules.filter((r) =>
    r.selector.split(",").some((piece) => piece.trim() === selector),
  );
  if (hits.length === 0) throw new Error(`selector not found: ${selector}`);
  return hits.map((r) => r.declarations).join(";");
}

// Every px number that appears inside a `font` / `font-size` declaration.
function fontPx(selector: string): number[] {
  const fontDecls = declarations(selector).match(/font(-size)?:[^;]+/g) ?? [];
  const out: number[] = [];
  for (const d of fontDecls) {
    for (const m of d.matchAll(/(\d+(?:\.\d+)?)px/g)) out.push(parseFloat(m[1]!));
  }
  return out;
}

function hasFontPx(selector: string, size: number): boolean {
  return fontPx(selector).includes(size);
}

// Body role → 15px (work body, tables, notes, code, palette rows, agent prose).
const BODY_ROLE = [
  ".tbl",
  ".notes-editor textarea",
  ".code-editor",
  ".ide .cm-editor",
  ".ide .cm-gutters",
  ".pitem",
  ".agent-answer-text",
  ".agent-question",
  ".agent-hero p",
] as const;

// Meta role → 13px (status, hints, notes list meta, tree labels, palette row
// meta, agent trail/source).
const META_ROLE = [
  ".tbl th",
  ".note-snippet",
  ".notes .tag",
  ".module .hint",
  ".hintbar",
  ".module .err",
  ".search-status",
  ".search-note",
  ".search-empty p",
  ".ide-empty p",
  ".ide-empty-small",
  ".ide-file",
  ".ide-status",
  ".ide-breadcrumb",
  ".tree-item",
  ".tree-item-badge",
  ".tree-empty",
  ".pitem .src",
  ".pfoot",
  ".agent-thinking",
  ".agent-error",
  ".agent-trail summary",
  ".agent-source span",
  ".agent-source b",
  ".agent-source em",
  ".step pre",
  ".agent-setup",
  ".agent-settings label",
] as const;

// Pinned regression guards (unchanged by the ramp).
const PINNED: ReadonlyArray<{ selector: string; size: number }> = [
  { selector: ".search-title", size: 18 },
  { selector: ".search-meta", size: 13 },
  { selector: ".search-host", size: 13 },
  { selector: "body", size: 13 },
  { selector: ".work-board .hint", size: 13 },
  { selector: ".search-snippet", size: 15 },
  { selector: ".result-feature a", size: 15 },
  { selector: ".ide-empty h3", size: 18 },
];

const RAMP_SIZES = new Set([13, 15, 18]);

describe("test.polish.w5.typeRamp", () => {
  it("bodyRole15", () => {
    for (const selector of BODY_ROLE) {
      expect(declarations(selector), selector).toMatch(/font(-size)?:15px/);
    }
  });

  it("metaRole13", () => {
    for (const selector of META_ROLE) {
      // `[^;]*?` admits weight-prefixed shorthand such as `font:700 13px`,
      // which the contract keeps for `.tbl th`.
      expect(declarations(selector), selector).toMatch(/font(-size)?:[^;]*?13px/);
    }
  });

  it("searchTitleStays18", () => {
    const decl = declarations(".search-title");
    expect(decl).toMatch(/font(-size)?:[^;]*?18px/);
    expect(decl).toMatch(/font-weight:600|font:\s*600\s/);
  });

  it("chromeBaseUnchanged", () => {
    expect(declarations("body")).toMatch(/font:\s*13px\/1\.5/);
    for (const { selector, size } of PINNED) {
      expect(hasFontPx(selector, size), `${selector} declares ${size}px`).toBe(true);
    }
  });

  it("rampOnlySizes", () => {
    const audited = [
      ...BODY_ROLE,
      ...META_ROLE,
      ...PINNED.map((p) => p.selector),
    ];
    const seen = new Set<string>();
    for (const selector of audited) {
      expect(seen.has(selector), `duplicate audited selector ${selector}`).toBe(false);
      seen.add(selector);
      for (const px of fontPx(selector)) {
        expect(
          RAMP_SIZES.has(px),
          `${selector} declares ${px}px; ramp is 13/15/18 only`,
        ).toBe(true);
      }
    }
    expect(seen.size).toBe(audited.length);
  });

  it("codeGuttersMatchEditor", () => {
    const editor = fontPx(".ide .cm-editor");
    const gutters = fontPx(".ide .cm-gutters");
    expect(editor.length).toBeGreaterThan(0);
    expect(gutters).toEqual(editor);
  });
});
