import { describe, it, expect } from "vitest";
import { CHANGE_CONTRACT_REQUIRED_FIELDS, DEFAULT_CONFIG, diffIdLists, mergeConfig, registryIdsFromText, runbookRegistryIdsFromText, validate } from "./validate.ts";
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
  "design/registry.ludvig.json": JSON.stringify({
    surfaces: Object.fromEntries(DEFAULT_CONFIG.surfaces.map((id) => [id, {}])),
    commands: Object.fromEntries(DEFAULT_CONFIG.commands.map((id) => [id, {}])),
  }),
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

  it("derives sorted id diffs and registry ids deterministically", () => {
    expect(diffIdLists(["b.surface", "a.surface", "a.surface"], ["a.surface", "c.surface"])).toEqual({ missing: ["b.surface"], extra: ["c.surface"] });
    expect(registryIdsFromText(JSON.stringify({ surfaces: { "b.x": {}, "a.x": {} }, commands: { "z.y": {} } }))).toEqual({ surfaces: ["a.x", "b.x"], commands: ["z.y"] });
    expect(registryIdsFromText("{ invalid")).toBeUndefined();
    expect(registryIdsFromText(JSON.stringify({ surfaces: [] }))?.surfaces).toBeUndefined();
    expect(runbookRegistryIdsFromText(JSON.stringify({ skills: [{ id: "repo-survey" }], contracts: [{ id: "change-contract" }] }))).toEqual(["change-contract", "repo-survey"]);
    expect(runbookRegistryIdsFromText("{ invalid")).toBeUndefined();
    expect(CHANGE_CONTRACT_REQUIRED_FIELDS).not.toContain("skills");
  });

  it("passes config/registry completeness and fails naming drifted ids", () => {
    const complete = validate(good, mergeConfig({ minTests: 20 }));
    expect(complete.checks.find((c) => c.id === "config.registry.surfaces")?.status).toBe("pass");
    expect(complete.checks.find((c) => c.id === "config.registry.commands")?.status).toBe("pass");

    const driftedRegistry = JSON.parse(good["design/registry.ludvig.json"]) as { surfaces: Record<string, unknown>; commands: Record<string, unknown> };
    delete driftedRegistry.surfaces["browser.search"];
    driftedRegistry.commands["design.open"] = {};
    const drifted: FileMap = { ...good, "design/registry.ludvig.json": JSON.stringify(driftedRegistry) };
    const report = validate(drifted, mergeConfig({ minTests: 20 }));
    expect(report.ok).toBe(false);
    const surfaces = report.checks.find((c) => c.id === "config.registry.surfaces");
    expect(surfaces?.status).toBe("fail");
    expect(surfaces?.evidence).toContain("extra:browser.search");
    const commands = report.checks.find((c) => c.id === "config.registry.commands");
    expect(commands?.status).toBe("fail");
    expect(commands?.evidence).toEqual(["missing:design.open"]);
  });

  it("warns on change-contract shape problems, unresolved refs and missing files", () => {
    const shaped: FileMap = {
      ...good,
      "runbook/registry.json": JSON.stringify({ skills: [{ id: "repo-survey" }], contracts: [{ id: "change-contract" }] }),
      "runbook/changes/change.shape.demo.1.json": JSON.stringify({
        id: "demo.shape.1",
        source: "feature.demo",
        status: "approved",
        owner: "orchestrator",
        files: ["README.md", "docs/missing-real.md", "src/lib/missing-new.ts", "src-tauri/Cargo.toml"],
        skills: ["repo-survey", "ghost-skill"],
        contracts: ["change-contract", "ghost-contract"],
        tests: ["test.demo"],
        success: { assertions: ["works"] },
        notes: ["src/lib/missing-new.ts is newly created by this change."],
      }),
    };
    const report = validate(shaped, mergeConfig({ minTests: 20 }));
    expect(report.counts.fail).toBe(0);
    const shapedChecks = report.checks.filter((c) => c.id.startsWith("runbook.changes.shape."));
    const byField = (field: string) => shapedChecks.find((c) => c.id.endsWith(`.${field}`));
    expect(byField("title")?.status).toBe("warn");
    expect(byField("title")?.message).toContain("demo.shape.1");
    expect(byField("id")?.message).toContain("does not match");
    expect(byField("success.evidence")?.status).toBe("warn");
    expect(byField("skills")?.evidence).toContain("ghost-skill");
    expect(byField("skills")?.evidence).not.toContain("repo-survey");
    expect(byField("contracts")?.evidence).toContain("ghost-contract");
    const filesCheck = report.checks.find((c) => c.id === "runbook.changes.files.runbook/changes/change.shape.demo.1.json");
    expect(filesCheck?.status).toBe("warn");
    expect(filesCheck?.evidence).toEqual(["docs/missing-real.md"]);
  });

  it("fails duplicate change ids and accepts a complete change contract", () => {
    const completeContract = {
      id: "change.demo.clean.1",
      title: "Demo",
      source: "feature.demo",
      status: "approved",
      owner: "orchestrator",
      files: ["README.md", "src/lib"],
      skills: ["repo-survey"],
      contracts: ["change-contract"],
      tests: ["test.demo"],
      success: { assertions: ["works"], evidence: ["bun run test"] },
    };
    const withChanges: FileMap = {
      ...good,
      "runbook/registry.json": JSON.stringify({ skills: [{ id: "repo-survey" }], contracts: [{ id: "change-contract" }] }),
      "runbook/changes/change.demo.clean.1.json": JSON.stringify(completeContract),
    };
    const clean = validate(withChanges, mergeConfig({ minTests: 20 }));
    expect(clean.ok).toBe(true);
    expect(clean.checks.filter((c) => c.id.startsWith("runbook.changes.shape.") || c.id.startsWith("runbook.changes.files.") || c.id.startsWith("runbook.changes.duplicate."))).toEqual([]);

    const duplicated: FileMap = { ...withChanges, "runbook/changes/change.demo.copy.1.json": JSON.stringify(completeContract) };
    const report = validate(duplicated, mergeConfig({ minTests: 20 }));
    expect(report.ok).toBe(false);
    const duplicate = report.checks.find((c) => c.id === "runbook.changes.duplicate.change.demo.clean.1");
    expect(duplicate?.status).toBe("fail");
    expect(duplicate?.evidence).toEqual(["runbook/changes/change.demo.clean.1.json", "runbook/changes/change.demo.copy.1.json"]);
  });

  it("does not cascade shape checks from an unparseable change contract", () => {
    const broken: FileMap = {
      ...good,
      "runbook/changes/change.demo.broken.1.json": "{ invalid",
    };
    const report = validate(broken, mergeConfig({ minTests: 20 }));
    expect(report.checks.find((c) => c.id === "runbook.changes.parse")?.status).toBe("fail");
    expect(report.checks.filter((c) => c.id.includes("change.demo.broken.1.json"))).toEqual([]);
  });

  it("warns once when runbook registry ids cannot be derived", () => {
    const noRegistry: FileMap = {
      ...good,
      "runbook/changes/change.demo.orphan.1.json": JSON.stringify({
        id: "change.demo.orphan.1",
        title: "Demo",
        source: "feature.demo",
        status: "approved",
        owner: "orchestrator",
        files: ["README.md"],
        skills: ["ghost-skill"],
        contracts: ["ghost-contract"],
        tests: ["test.demo"],
        success: { assertions: ["works"], evidence: ["bun run test"] },
      }),
    };
    const report = validate(noRegistry, mergeConfig({ minTests: 20 }));
    expect(report.checks.find((c) => c.id === "runbook.changes.registry")?.status).toBe("warn");
    expect(report.checks.filter((c) => c.id.startsWith("runbook.changes.shape."))).toEqual([]);
  });
});
