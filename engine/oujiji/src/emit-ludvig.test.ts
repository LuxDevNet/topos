import { describe, it, expect } from "vitest";
import { ludvigEmitter } from "./emit-ludvig.ts";
import { mergeConfig } from "./validate.ts";
import type { ValidationConfig } from "./validate.ts";
import type { FileMap } from "./types.ts";

const REGISTRY_PATH = "design/registry.ludvig.json";
const AUTHORITY = "design/theme.ludvig.json";
const LUDVIG = "ludvig/ludvig.json";
const LAYOUT = "ludvig/layout.json";
const THEME_INDEX = "ludvig/themes/theme.json";

// Deliberately out of order; the emitter must sort.
const config: ValidationConfig = mergeConfig({ themes: ["roses", "wash", "deep"] });

const registry = {
  schema: "topos.registry/1",
  theme: "theme.deep.ludvig.json",
  themeVariants: {
    wash: "theme.ludvig.json",
    roses: "theme.roses.ludvig.json",
    // deep is absent on purpose: it must fall back to its specific design blob.
  },
  shell: {
    id: "shell.workspace",
    layout: "titlebar | main",
    slots: {
      zebra: { zeta: 1, parts: ["c", "a", "b"], source: "chrome" },
      apple: { nested: { z: true, a: false }, parts: ["menu", "back"] },
    },
  },
};

function blob(groups: Record<string, unknown>): string {
  return JSON.stringify({ theme: groups, codexTheme: { variant: "dark" } });
}

function baseFiles(): FileMap {
  return {
    [REGISTRY_PATH]: JSON.stringify(registry),
    [AUTHORITY]: blob({ typography: { "--body-font": "sans-serif" }, base: { "--surface": "#fff" } }),
    "design/theme.deep.ludvig.json": blob({ base: { "--surface": "#000" }, styling: { "--body": "#eee" } }),
    "design/theme.roses.ludvig.json": blob({ styling: { "--body": "#f00" }, typography: { "--header-font": "serif" } }),
    "src/assets/design/theme.deep.json": blob({ base: {} }),
    "src/assets/design/theme.wash.json": blob({ typography: {} }),
    // roses runtime is intentionally absent; docs/DESIGN.md is not a declared input.
    "docs/DESIGN.md": "# not an input",
  };
}

function generated(files: FileMap = baseFiles(), cfg: ValidationConfig = config): Record<string, string> {
  return ludvigEmitter.generate(files, cfg);
}

function parsed(out: Record<string, string>, path: string): Record<string, any> {
  return JSON.parse(out[path]) as Record<string, any>;
}

describe("ludvig emitter", () => {
  it("derives sorted themeBlobs/runtimeBlobs from out-of-order variants with the specific-blob fallback", () => {
    const index = parsed(generated(), LUDVIG);
    expect(index.themes).toEqual(["deep", "roses", "wash"]);
    expect(Object.keys(index.themeBlobs)).toEqual(["deep", "roses", "wash"]);
    expect(index.themeBlobs).toEqual({
      deep: "design/theme.deep.ludvig.json",
      roses: "design/theme.roses.ludvig.json",
      wash: "design/theme.ludvig.json",
    });
    expect(index.runtimeBlobs).toEqual({
      deep: "src/assets/design/theme.deep.json",
      wash: "src/assets/design/theme.wash.json",
    });
    expect(Object.keys(index.runtimeBlobs)).toEqual(["deep", "wash"]);
    expect(index.sources).toEqual([
      REGISTRY_PATH,
      "design/theme.deep.ludvig.json",
      AUTHORITY,
      "design/theme.roses.ludvig.json",
      "src/assets/design/theme.deep.json",
      "src/assets/design/theme.wash.json",
    ]);
  });

  it("falls back to the authority when a theme has neither a variant nor a specific blob", () => {
    const cfg = mergeConfig({ themes: ["mint", "wash"] });
    const index = parsed(generated(baseFiles(), cfg), LUDVIG);
    expect(index.themes).toEqual(["mint", "wash"]);
    expect(index.themeBlobs).toEqual({
      mint: AUTHORITY,
      wash: "design/theme.ludvig.json",
    });
    expect(index.runtimeBlobs).toEqual({ wash: "src/assets/design/theme.wash.json" });
  });

  it("derives tokenGroups as the sorted union of groups across blobs without inventing groups", () => {
    const out = generated();
    const index = parsed(out, LUDVIG);
    const themeIndex = parsed(out, THEME_INDEX);
    // No single synthetic blob has all three groups: base+typography, base+styling, styling+typography.
    expect(index.tokenGroups).toEqual(["base", "styling", "typography"]);
    expect(themeIndex.tokenGroups).toEqual(["base", "styling", "typography"]);
    expect(index.tokenGroups).not.toContain("effects");
  });

  it("derives layout slots from registry.shell with sorted object keys and preserved array order", () => {
    const layout = parsed(generated(), LAYOUT);
    expect(layout).toMatchObject({
      schema: 1,
      index: "ludvig-layout",
      shellId: "shell.workspace",
      expression: "titlebar | main",
      authority: "src/assets/design/registry.json",
    });
    expect(JSON.stringify(layout.slots)).toBe(JSON.stringify({
      apple: { nested: { a: false, z: true }, parts: ["menu", "back"] },
      zebra: { parts: ["c", "a", "b"], source: "chrome", zeta: 1 },
    }));
    expect(layout.slots.zebra.parts).toEqual(["c", "a", "b"]);
  });

  it("resolves theme.json default from registry.theme with a deterministic fallback", () => {
    // The fixture's registry.theme is a blob filename, not a theme name.
    expect(parsed(generated(), THEME_INDEX).default).toBe("deep");

    const files = baseFiles();
    files[REGISTRY_PATH] = JSON.stringify({ ...registry, theme: "roses" });
    expect(parsed(generated(files), THEME_INDEX).default).toBe("roses");

    files[REGISTRY_PATH] = JSON.stringify({ ...registry, theme: "not-a-theme" });
    expect(parsed(generated(files), THEME_INDEX).default).toBe("deep");
    expect(parsed(generated(files), THEME_INDEX).notes).toEqual([
      "Empty string values mean inherit and are never synthesized.",
      "Token keys are stable English identifiers; Greek names are internal aliases only.",
      "Runtime theme imports live in src/lib/design.ts and src/lib/designCustom.ts.",
    ]);
  });

  it("produces byte-identical output for two generate calls", () => {
    const first = generated();
    const second = generated(baseFiles());
    expect(Object.keys(first).sort()).toEqual([...ludvigEmitter.outputs].sort());
    expect(first).toEqual(second);
    for (const path of ludvigEmitter.outputs) {
      expect(first[path]).toBe(second[path]);
      expect(first[path].endsWith("\n")).toBe(true);
      expect(first[path]).toBe(JSON.stringify(JSON.parse(first[path]), null, 2) + "\n");
    }
  });

  it("throws an Error naming the missing registry, authority or mapped theme blob path", () => {
    const noRegistry = baseFiles();
    delete noRegistry[REGISTRY_PATH];
    expect(() => generated(noRegistry)).toThrow(REGISTRY_PATH);

    const noAuthority = baseFiles();
    delete noAuthority[AUTHORITY];
    expect(() => generated(noAuthority)).toThrow(AUTHORITY);

    const noMappedBlob = baseFiles();
    delete noMappedBlob["design/theme.roses.ludvig.json"];
    expect(() => generated(noMappedBlob)).toThrow("design/theme.roses.ludvig.json");
  });

  it("adds generatedBy and notice to all three outputs", () => {
    const out = generated();
    for (const path of ludvigEmitter.outputs) {
      const artifact = parsed(out, path);
      expect(artifact.generatedBy).toBe("oujiji");
      expect(artifact.notice).toBe("Generated by Oujiji — do not edit");
    }
  });
});
