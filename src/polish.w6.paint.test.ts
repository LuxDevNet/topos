// Wave 6 "Paint" contract tests (change.polish.w6.paint.1).
// Deterministic only: file/static analysis + CSS parsing. The font-fetch
// surface is injected/mocked — no network, no browser, no clock.
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FontPreset } from "./lib/designCustom";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

const CSS = read("src/App.css");
const HTML = read("index.html");
const TYPE_BLOB = JSON.parse(read("src/assets/design/type.ludvig.json")) as Record<
  string, { label: string; theme: { typography: Record<string, string> } }>;
const REGISTRY = JSON.parse(read("src/assets/design/registry.json")) as Record<string, unknown>;
const HC = JSON.parse(read("src/assets/design/theme.hc.json")) as {
  theme: { base: Record<string, string>; styling: Record<string, string> };
};

// The six families the old Google Fonts stylesheet requested.
const WEB_FONT_FAMILIES = [
  "Bricolage Grotesque", "Cascadia Code", "Instrument Sans",
  "Inter", "JetBrains Mono", "Schibsted Grotesk",
];

/** Minimal CSS rule reader: selector text + declaration body, comments stripped.
 * At-rule blocks that wrap page-state rules — @media (reduced motion) and
 * @starting-style (Wave 7's view-open spring) — are removed first so every
 * top-level selector keeps exactly one rule. */
interface Rule { selector: string; body: string }
function cssRules(text: string): Rule[] {
  const stripped = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})+[^{}]*\}/g, " ")
    .replace(/@starting-style\s*\{((?:[^{}]*\{[^{}]*\})+[^{}]*)\}/g, " ")
    .replace(/\s+/g, " ");
  const out: Rule[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stripped))) {
    const selector = m[1].trim();
    if (selector && !selector.startsWith("@")) out.push({ selector, body: m[2].trim() });
  }
  return out;
}
const RULES = cssRules(CSS);
const partsOf = (r: Rule) => r.selector.split(",").map((s) => s.trim());
const rulesTouching = (needle: string) => RULES.filter((r) => r.selector.includes(needle));
const ruleBySelector = (selector: string): Rule => {
  const found = RULES.filter((r) => r.selector === selector);
  if (found.length !== 1) throw new Error(`expected exactly one rule for ${selector}, found ${found.length}`);
  return found[0];
};

/** Every .ts/.tsx/.css file under src/, excluding this checker's own source
 * (its assertion strings quote the patterns it guards against). */
function srcCodeFiles(): string[] {
  const files: string[] = [];
  const self = fileURLToPath(import.meta.url);
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = resolve(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(ts|tsx|css)$/.test(entry.name) && p !== self) files.push(p);
    }
  };
  walk(resolve(ROOT, "src"));
  return files.sort();
}

/** Collect every key path in an object whose own name matches a predicate. */
function keyPaths(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const out: string[] = [];
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (/favicon/i.test(key)) out.push(path);
    out.push(...keyPaths(child, path));
  }
  return out;
}

describe("polish wave 6 paint", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("test.polish.w6.font.no.request.before.paint: index.html requests no webfont before paint", () => {
    expect(HTML).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    expect(HTML).not.toMatch(/rel=["']stylesheet["']/);
    expect(HTML).not.toMatch(/rel=["']preload["']/);
    expect(HTML).not.toContain("family=");
    for (const family of WEB_FONT_FAMILIES) {
      expect(HTML, `family ${family} must not appear in index.html`).not.toContain(family);
    }
  });

  it("test.polish.w6.font.system.preset.first: first paint resolves the system preset", async () => {
    const system = TYPE_BLOB.system.theme.typography;
    expect(Object.keys(system).sort()).toEqual(["--body-font", "--code-font", "--header-font"]);
    for (const stack of Object.values(system)) {
      // System stacks only: none of the six webfont families may appear.
      for (const family of WEB_FONT_FAMILIES) {
        expect(stack, `system preset must not name ${family}`).not.toContain(family);
      }
    }
    expect(system["--header-font"]).toContain("system-ui");
    expect(system["--body-font"]).toContain("system-ui");
    expect(system["--code-font"]).toContain("ui-monospace");

    const dc = await import("./lib/designCustom");
    expect(dc.FIRST_PAINT_FONT).toBe("system");
    expect(dc.DEFAULT_DESIGN.font).toBe(dc.FIRST_PAINT_FONT);
    expect(dc.loadDesign().font).toBe(dc.FIRST_PAINT_FONT);
    // An unknown key must also fall back to the system preset, never to a webfont.
    expect(dc.presetFontFamilies(dc.FONT_PRESETS[dc.FIRST_PAINT_FONT])).toEqual([]);
  });

  it("test.polish.w6.font.preset.fetches.own.family: a chosen preset fetches only its own families", async () => {
    const nonSystem = (Object.keys(TYPE_BLOB) as string[]).filter((k) => k !== "system");
    expect(nonSystem.length).toBeGreaterThan(0);
    for (const key of nonSystem) {
      // Fresh module per preset so per-preset fetch sets are independent.
      vi.resetModules();
      const dc = await import("./lib/designCustom");
      const preset: FontPreset = dc.FONT_PRESETS[key];
      const expected = dc.presetFontFamilies(preset);
      expect(expected.length, `preset ${key} fetches at least its own families`).toBeGreaterThan(0);
      const calls: string[][] = [];
      dc.setFontFamilyLoader((families) => calls.push([...families]));
      dc.ensureFontFamilies(key);
      expect(calls, `preset ${key}`).toEqual([expected]);
      // No family outside the chosen preset's own set is requested.
      const others = Object.keys(dc.FONT_PRESETS)
        .filter((k) => k !== key)
        .flatMap((k) => dc.presetFontFamilies(dc.FONT_PRESETS[k]))
        .filter((f) => !expected.includes(f));
      for (const family of others) {
        expect(calls[0], `${key} must not fetch ${family}`).not.toContain(family);
      }
      // A family already fetched is never requested twice.
      dc.ensureFontFamilies(key);
      expect(calls, `preset ${key} dedupes`).toEqual([expected]);
    }
    // The system preset fetches nothing.
    vi.resetModules();
    const dc = await import("./lib/designCustom");
    const calls: string[][] = [];
    dc.setFontFamilyLoader((families) => calls.push([...families]));
    dc.ensureFontFamilies(dc.FIRST_PAINT_FONT);
    dc.ensureFontFamilies("no-such-preset");
    expect(calls).toEqual([]);
  });

  it("test.polish.w6.flat.borders.panel.page.notes.code: surfaces stay flat 1px borders", () => {
    const flatSurfaces = [
      ".panel", ".page", ".page.page-web", ".page.page-home",
      ".notes", ".notes-list", ".notes-editor input", ".notes-editor textarea",
      ".code-editor",
    ];
    for (const surface of flatSurfaces) {
      const rule = ruleBySelector(surface);
      expect(rule.body, `${surface} carries no box-shadow`).not.toContain("box-shadow");
    }
    expect(ruleBySelector(".panel").body).toContain("border-top:1px solid var(--border-subtle)");
    expect(ruleBySelector(".panel").body).toContain("border:0");
    expect(ruleBySelector(".notes-editor input").body).toContain("border:1px solid var(--border-color)");
    expect(ruleBySelector(".notes-editor textarea").body).toContain("border:1px solid var(--border-color)");
    expect(ruleBySelector(".code-editor").body).toContain("border:1px solid var(--border-color)");
  });

  it("test.polish.w6.work.card.single.shadow: exactly one work card carries var(--shadow-search)", () => {
    // Release-critic ruling: the single work card is .browser-card (the <main> work container).
    const shadowSearch = RULES.filter((r) => r.body.includes("box-shadow:var(--shadow-search)"));
    expect(shadowSearch).toHaveLength(1);
    expect(shadowSearch[0].selector).toBe(".browser-card");
    // .nt-omni's shadow is out of item 22's scope: it keeps its literal values
    // from d4b4988 and never uses the search-shadow tokens in this wave.
    expect(ruleBySelector(".nt-omni").body).not.toContain("--shadow-search");
    expect(ruleBySelector(".nt-omni:hover,.nt-omni:focus-visible").body).not.toContain("--shadow-search");
    expect(RULES.filter((r) => r.body.includes("var(--shadow-search-focus)"))).toHaveLength(0);
    // No new shadow tokens: --shadow-* is referenced through var(), never defined.
    expect(CSS).not.toMatch(/--shadow-[a-z0-9-]+\s*:/);
    // No new color tokens: a -- definition never assigns a raw color.
    expect(CSS).not.toMatch(/--[a-z0-9-]+\s*:\s*(#|rgba?\()/i);
  });

  it("test.polish.w6.no.img.or.favicon.request: no <img> and no favicon request path", () => {
    for (const file of srcCodeFiles()) {
      const text = read(file.replace(/\\/g, "/").slice(ROOT.replace(/\\/g, "/").length + 1));
      expect(text, `${file} must not embed <img`).not.toMatch(/<img/i);
      expect(text, `${file} must not reference a favicon or topos.svg`).not.toMatch(/favicon|topos\.svg/i);
    }
    expect(HTML).not.toMatch(/rel=["']icon["']/);
    expect(HTML).not.toMatch(/topos\.svg|favicon/i);
    // The registry's faviconGlyph is the only favicon mark.
    const faviconKeys = keyPaths(REGISTRY);
    expect(faviconKeys).toEqual(["chrome.faviconGlyph"]);
    expect((REGISTRY.chrome as Record<string, unknown>).faviconGlyph).toBe("●");
  });

  it("test.polish.w6.chrome.single.blur: the three chrome bars share exactly one backdrop blur", () => {
    // Overlay panes that already carry a blur and are outside item 23's scope.
    const existingOverlays = [".summary-pane", ".canvas-toolbar", ".canvas-controls", ".canvas .minimap"];
    const blurRules = RULES.filter((r) => r.body.includes("backdrop-filter"));
    const chrome = blurRules.filter((r) => !existingOverlays.some((sel) => r.selector.includes(sel)));
    // One treatment: exactly one blur declaration serving the three bars, plus
    // the high-contrast rule that removes it (backdrop-filter:none).
    expect(chrome).toHaveLength(2);
    const blurRule = chrome.find((r) => r.body.includes("backdrop-filter:blur("));
    const hcBlurRule = chrome.find((r) => r.body.includes("backdrop-filter:none"));
    expect(blurRule).toBeDefined();
    expect(hcBlurRule).toBeDefined();
    expect(partsOf(blurRule!)).toEqual([".titlebar", ".bookmarks-bar", ".bottombar"]);
    expect((blurRule!.body.match(/backdrop-filter/g) || [])).toHaveLength(1);
    expect(blurRule!.body).toContain("background:var(--menu)");
    expect(hcBlurRule!.selector).toBe("body.hc .titlebar,body.hc .bookmarks-bar,body.hc .bottombar");
    // No second blur may appear on the work surface.
    for (const workSelector of [".page", ".code", ".notes", ".module"]) {
      expect(rulesTouching(workSelector).filter((r) => r.body.includes("backdrop-filter")),
        `no backdrop-filter under ${workSelector}`).toEqual([]);
    }
    // Bare .canvas (the canvas pane root) never carries a blur; the existing
    // overlay tools (.canvas-toolbar/.canvas-controls/.canvas .minimap) stay
    // whitelisted above, so matching exact selector parts keeps this strict.
    expect(RULES.filter((r) => partsOf(r).includes(".canvas") && r.body.includes("backdrop-filter")))
      .toEqual([]);
    // The remaining blurs are exactly the pre-existing overlay panes.
    const overlaySelectors = blurRules
      .filter((r) => existingOverlays.some((sel) => r.selector.includes(sel)))
      .map((r) => r.selector.split(",").map((s) => s.trim())[0]);
    expect(overlaySelectors.sort()).toEqual([...existingOverlays].sort());
    // The bottom bar itself no longer carries a private blur.
    expect(ruleBySelector(".bottombar").body).not.toContain("backdrop-filter");
  });

  it("test.polish.w6.high.contrast.removes.blur.bars.opaque: body.hc removes the blur, bars go opaque", () => {
    const hcRule = ruleBySelector("body.hc .titlebar,body.hc .bookmarks-bar,body.hc .bottombar");
    expect(hcRule.body).toContain("backdrop-filter:none");
    expect(hcRule.body).toContain("background:var(--menu)");
    // The rule keys off the existing contrast state (body.hc) and adds no token.
    expect(hcRule.selector.startsWith("body.hc")).toBe(true);
    expect(hcRule.body).not.toMatch(/--[a-z0-9-]+\s*:/);
    // theme.hc.json ships a solid opaque --menu so the bars render opaque.
    for (const block of [HC.theme.base, HC.theme.styling]) {
      const menu = block["--menu"];
      expect(menu).toMatch(/^#[0-9a-f]{3,8}$/i);
      expect(menu).not.toMatch(/rgba?\(|hsla?\(|transparent/);
    }
    // The registry declares the contrast level the fallback protects.
    let minimum: unknown;
    const walk = (value: unknown) => {
      if (!value || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
        if (key === "bodyContrastMinimum") minimum = child;
        else walk(child);
      }
    };
    walk(REGISTRY);
    expect(minimum).toBe(4.5);
  });
});
