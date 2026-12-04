import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isSeparateRepo, readRepo } from "./files.ts";
import { buildInventory } from "./scan.ts";
import type { FileMap } from "./types.ts";

/** Write a fixture repository in a fresh temporary folder, read it with the real reader, then delete it. */
function withFixture(write: (dir: string) => void, run: (files: FileMap) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "oujiji-readcss-"));
  try {
    write(dir);
    run(readRepo(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const THEME = JSON.stringify({
  theme: { base: { "--control-h": "32px", "--space-1": "4px", "--nowhere": "1px" } },
});
const STYLESHEET = [
  ":root {",
  "  --control-h: 32px;",
  "}",
  ".stack { gap: var(--space-1); }",
  "",
].join("\n");

function unreferencedTokens(files: FileMap): string[] {
  return buildInventory(files).gaps.filter((g) => g.kind === "unreferenced-token").map((g) => g.id);
}

function writeThemeAndStylesheet(dir: string): void {
  mkdirSync(join(dir, "design"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "design", "theme.deep.ludvig.json"), THEME);
  writeFileSync(join(dir, "src", "App.css"), STYLESHEET);
}

describe("repository reader", () => {
  it("keeps the separate Kumo repository out of the Topos inventory", () => {
    expect(isSeparateRepo("extensions/kumo")).toBe(true);
    expect(isSeparateRepo("extensions/kumo/src/cli.ts")).toBe(true);
    expect(isSeparateRepo("extensions/other")).toBe(false);
    expect(isSeparateRepo("src/extensions/kumo.ts")).toBe(false);
  });

  it("readRepo returns a .css file with its content", () => {
    withFixture(
      (dir) => {
        mkdirSync(join(dir, "src"));
        writeFileSync(join(dir, "src", "App.css"), STYLESHEET);
        writeFileSync(join(dir, "src", "logo.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\" />");
      },
      (files) => {
        expect(files["src/App.css"]).toBe(STYLESHEET);
        // The reader is still selective: an extension outside the text list is not loaded.
        expect(Object.keys(files)).toEqual(["src/App.css"]);
      },
    );
  });

  it("a token referenced only from a stylesheet is not an unreferenced-token gap", () => {
    withFixture(writeThemeAndStylesheet, (files) => {
      const gaps = unreferencedTokens(files);
      expect(gaps).not.toContain("--control-h");
      expect(gaps).not.toContain("--space-1");
    });
  });

  it("a token referenced nowhere is still reported", () => {
    withFixture(writeThemeAndStylesheet, (files) => {
      expect(unreferencedTokens(files)).toEqual(["--nowhere"]);
    });
  });
});
