import { describe, it, expect } from "vitest";
import {
  buildInventory, buildTestMatrix, collectBlobs, collectCommands, collectDocs,
  collectFeatures, collectFunctions, collectSuccess, collectTests, collectTokens, lineAt,
} from "./scan.ts";
import type { FileMap } from "./types.ts";

const files: FileMap = {
  "src/lib/demo.ts": [
    "export function alpha(a: string) { return a; }",
    "export const beta = (x: number) => x + 1;",
    "function hidden() { return 1; }",
  ].join("\n"),
  "src/lib/demo.test.ts": [
    'import { describe, it } from "vitest";',
    'describe("demo helpers", () => {',
    '  it("alpha returns input", () => {});',
    "});",
  ].join("\n"),
  "src-tauri/src/lib.rs": [
    "#[tauri::command]",
    "fn read_file(path: String) -> Result<String, String> { Ok(path) }",
    "fn helper() {}",
  ].join("\n"),
  "src/assets/design/registry.json": JSON.stringify({
    surfaces: { "browser.viewport": { label: "New Tab", capabilities: ["browser.read"], permissions: [] } },
    commands: { "palette.open": { label: "Palette", key: "Ctrl+K" } },
  }),
  "design/theme.deep.ludvig.json": JSON.stringify({
    theme: { base: { "--frame-bg": "#0f2324", "--opacity-soft": "" }, styling: { "--function": "#84c4ba" } },
  }),
  "README.md": "# Topos\n\nDefinition of success: every feature has a deterministic test.\nSee [PLAN](PLAN.md).",
  "PLAN.md": "# Plan\n\ncontent",
};

describe("oujiji scanners", () => {
  it("finds exported TS functions, arrows and Rust commands", () => {
    const fns = collectFunctions(files);
    expect(fns.map((f) => f.name)).toEqual(expect.arrayContaining(["alpha", "beta", "hidden", "read_file", "helper"]));
    expect(fns.find((f) => f.name === "alpha")?.exported).toBe(true);
    expect(fns.find((f) => f.name === "hidden")?.exported).toBe(false);
    expect(fns.find((f) => f.name === "read_file")?.language).toBe("rust");
    expect(fns.find((f) => f.name === "read_file")?.line).toBe(2);
  });

  it("collects stable command ids from code and registry", () => {
    const cmds = collectCommands(files);
    expect(new Set(cmds.map((c) => c.id))).toEqual(new Set(["palette.open", "read_file"]));
    expect(cmds.find((c) => c.id === "read_file")?.source).toBe("tauri");
    expect(cmds).toEqual([...cmds].sort((a, b) => `${a.id}@${a.file}` < `${b.id}@${b.file}` ? -1 : 1));
  });

  it("discovers surfaces, tokens, docs, blobs and tests", () => {
    expect(collectFunctions(files).length).toBeGreaterThan(0);
    expect(collectTokens(files).map((t) => t.key)).toEqual(["--frame-bg", "--function"]);
    expect(collectTokens(files).find((t) => t.key === "--function")?.color).toBe(true);
    expect(collectDocs(files).find((d) => d.path === "README.md")?.links).toEqual(["PLAN.md"]);
    expect(collectBlobs(files, "spine").map((b) => b.path)).toContain("design/theme.deep.ludvig.json");
    expect(collectBlobs(files, "ludvig").map((b) => b.path)).toContain("design/theme.deep.ludvig.json");
    expect(collectTests(files).map((t) => t.id)).toEqual(["demo helpers > alpha returns input"]);
  });

  it("builds success criteria from docs and tests without duplicates", () => {
    const tests = collectTests(files);
    const success = collectSuccess(files, tests);
    expect(success.some((s) => s.source === "doc" && s.statement.includes("deterministic test"))).toBe(true);
    expect(success.filter((s) => s.source === "test")).toHaveLength(1);
    expect(lineAt("a\nb\nc", 2)).toBe(2);
  });

  it("builds a deterministic inventory and coverage matrix", () => {
    const a = buildInventory(files, ["README.md", "missing.md"]);
    const b = buildInventory(files, ["README.md", "missing.md"]);
    expect(a).toEqual(b);
    expect(a.features.map((f) => f.id)).toEqual(["browser.viewport"]);
    expect(a.gaps).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "missing-doc", id: "missing.md" })]));
    const matrix = buildTestMatrix(a, files["src/lib/demo.test.ts"] + files["src-tauri/src/lib.rs"]);
    expect(matrix.find((r) => r.id === "src/lib/demo.ts#alpha")).toMatchObject({ covered: true, status: "covered" });
    expect(matrix.find((r) => r.id === "browser.viewport")).toMatchObject({ covered: false, status: "planned" });
    const withCode = buildTestMatrix(a, "", files);
    expect(withCode.find((r) => r.id === "browser.viewport")?.status).toBe("planned");
    expect(withCode.find((r) => r.id === "src/lib/demo.ts#alpha")?.status).toBe("untested");
  });

  it("does not throw on malformed blobs and records the parse error", () => {
    const bad: FileMap = { "design/theme.bad.json": "{ nope" };
    expect(collectBlobs(bad, "ludvig")[0].parseError).toBeTruthy();
    expect(collectTokens(bad)).toEqual([]);
  });

  it("recognizes Rust in-file #[cfg(test)] coverage", () => {
    const rust: FileMap = {
      "src-tauri/src/lib.rs": "fn parse_it() {}\n#[cfg(test)]\nmod tests { use super::*; #[test] fn t() { parse_it(); } }",
    };
    const row = buildTestMatrix(buildInventory(rust), "", rust)
      .find((r) => r.id === "src-tauri/src/lib.rs#parse_it");
    expect(row?.covered).toBe(true);
  });

  it("does not enumerate array-valued id lists as features or commands", () => {
    const cfg: FileMap = { "config.json": JSON.stringify({ surfaces: ["browser.viewport", "workspace.notes"], commands: ["palette.open"] }) };
    expect(collectFeatures(cfg)).toEqual([]);
    expect(collectCommands(cfg)).toEqual([]);
  });

  it("treats design/reference samples as reference material, not blobs", () => {
    const reference: FileMap = {
      "design/reference/codex-theme-one.json": "codex-theme-v1:{ not json }",
      "research/design-reference/codex-theme-blue-pastel.json": "codex-theme-v1:{ not json }",
      "design/theme.deep.ludvig.json": JSON.stringify({ theme: { base: {} } }),
    };
    expect(collectBlobs(reference, "spine").map((b) => b.path)).toEqual(["design/theme.deep.ludvig.json"]);
    expect(collectBlobs(reference, "ludvig").map((b) => b.path)).toEqual(["design/theme.deep.ludvig.json"]);
  });
});
