import { describe, it, expect } from "vitest";
import { DEFAULT_CONFIG, mergeConfig, validate } from "./validate.ts";
import type { FileMap } from "./types.ts";

const good: FileMap = {
  "README.md": "# Topos\n\nSee [PLAN.md](docs/PLAN.md).",
  "docs/PLAN.md": "# Plan\n\ncontent",
  "docs/issues.md": "# Issues\n\nnone",
  "docs/changelog.csv": "date,change\n2026-11-21,init",
  "docs/todo.md": "# Todo\n\n- [ ] one",
  "docs/questions.md": "# Questions\n\n- Q?",
  "docs/objective.md": "# Objective\n\nShip.",
  "spine/spine.json": JSON.stringify({ surfaces: { "browser.viewport": { label: "New Tab" } } }),
  "spine/spine.yaml": "surfaces:\n  browser.viewport:\n    label: New Tab\n",
  "design/registry.ludvig.json": JSON.stringify({ commands: { "theme.toggle": {} } }),
  "ludvig/ludvig.json": JSON.stringify({ themes: ["deep", "wash", "roses"] }),
  "ludvig/layout.json": JSON.stringify({ shell: { slots: { main: {} } } }),
  "ludvig/themes/theme.json": JSON.stringify({ theme: { base: { "--frame-bg": "#0f2324" } } }),
  "src/assets/design/theme.deep.json": JSON.stringify({ theme: { styling: { "--function": "#84c4ba" } } }),
  "src/lib/demo.ts": "export const frame = 'var(--frame-bg)';\nexport const fn = 'var(--function)';\n",
  ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [
    `src/lib/mod${i}.test.ts`,
    `import { describe, it } from 'vitest'; describe('m${i}', () => { it('works', () => {}); });`,
  ])),
};

describe("oujiji validation", () => {
  it("merges config with defaults deterministically", () => {
    const cfg = mergeConfig({ minTests: 1 });
    expect(cfg.minTests).toBe(1);
    expect(cfg.docs).toEqual(DEFAULT_CONFIG.docs);
  });

  it("passes a complete, accurate tree", () => {
    const report = validate(good, mergeConfig({ minTests: 20 }));
    expect(report.ok).toBe(true);
    expect(report.counts.fail).toBe(0);
    expect(report.checks.find((c) => c.id === "spine.present")?.status).toBe("pass");
    expect(report.checks.find((c) => c.id === "ludvig.present")?.status).toBe("pass");
    expect(report.checks.find((c) => c.id === "tests.count")?.message).toContain("20 deterministic tests");
  });

  it("fails on missing docs, missing blobs, broken JSON and too few tests", () => {
    const broken: FileMap = {
      ...good,
      "ludvig/ludvig.json": "{ invalid",
    };
    delete broken["docs/objective.md"];
    delete broken["spine/spine.json"];
    const report = validate(broken, mergeConfig({ minTests: 99 }));
    expect(report.ok).toBe(false);
    expect(report.counts.fail).toBeGreaterThan(2);
    const ids = report.checks.map((c) => c.id);
    expect(ids).toContain("doc.missing.docs/objective.md");
    expect(ids).toContain("blob.parse.ludvig/ludvig.json");
    expect(ids).toContain("tests.count");
    expect(report.checks.find((c) => c.id === "tests.count")?.status).toBe("fail");
  });

  it("warns on unresolved relative doc links and unreferenced tokens", () => {
    const linked: FileMap = { ...good, "README.md": "# Topos\n\n[ghost](ghost.md)\n" };
    linked["ludvig/themes/theme.json"] = JSON.stringify({ theme: { "--unknown-token": "#fff" } });
    const report = validate(linked, mergeConfig({ minTests: 20 }));
    expect(report.checks.find((c) => c.id === "docs.links")?.status).toBe("warn");
    expect(report.checks.find((c) => c.id === "ludvig.tokens")?.status).toBe("warn");
  });

  it("resolves parent-relative links and ignores config/CLI files for coverage", () => {
    const extra: FileMap = {
      ...good,
      "src/lib/demo.test.ts": "describe('demo', () => { it('works', () => {}); });",
      "AGENTS.md": "# Agents\n\ncontent",
      "runbook/README.md": "# Runbook\n\nSee [AGENTS](../AGENTS.md).",
      "vite.config.ts": "export default {};",
      "vitest.setup.ts": "export {};",
      "engine/oujiji/src/cli.ts": "export {};",
      "engine/oujiji/src/validate-cli.ts": "export {};",
    };
    const report = validate(extra, mergeConfig({ minTests: 20 }));
    expect(report.checks.find((c) => c.id === "docs.links")?.status).toBe("pass");
    expect(report.checks.find((c) => c.id === "tests.coverage")?.status).toBe("pass");
  });

  it("fails when a change contract is not valid JSON", () => {
    const broken: FileMap = {
      ...good,
      "runbook/changes/change.demo.json": "{ \"id\": \"change.demo\" ",
    };
    const report = validate(broken, mergeConfig({ minTests: 20 }));
    expect(report.ok).toBe(false);
    expect(report.checks.find((c) => c.id === "runbook.changes.parse")?.status).toBe("fail");
  });

  it("returns identical reports for identical input", () => {
    expect(validate(good, mergeConfig({ minTests: 20 }))).toEqual(validate(good, mergeConfig({ minTests: 20 })));
  });
});
