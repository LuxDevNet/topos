// Deterministic tests for the test-quality validator itself. Every probe uses
// fixed inputs and real production code; no fs, clock, random or network.
import { describe, expect, it } from "vitest";
import type { FileMap } from "./types.ts";
import { PROBES, type OutcomeProbe } from "./probes.ts";
import { collectTestQuality, validateTestSuite } from "./test-validate.ts";

const linkedFile: FileMap = {
  "src/demo.test.ts": `it("demo outcome", () => { expect(1).toBe(1); });\n`,
};

const probe: OutcomeProbe = {
  id: "demo.outcome",
  desired: "The demo outcome is observed with a fixed value.",
  tests: ["demo outcome"],
  run: () => 1,
  expected: 1,
};

describe("test validator", () => {
  it("classifies enabled, skipped, assertion-free and non-deterministic tests by AST", () => {
    const files: FileMap = {
      "src/a.test.ts": [
        `it("passing", () => { expect(1).toBe(1); });`,
        `it.skip("skipped", () => { expect(1).toBe(1); });`,
        `it("no assertion", () => { void 0; });`,
        `it("uses clock", () => { expect(Date.now()).toBeGreaterThan(0); });`,
        `it("env read", () => { expect(process.env.HOME).toBeTruthy(); });`,
      ].join("\n"),
    };
    const rows = collectTestQuality(files).map((q) => `${q.title}:${q.mode}:${q.reasons.join(",")}`);
    expect(rows).toEqual([
      "env read:run:non-deterministic: process.env",
      "no assertion:run:no assertion",
      "passing:run:",
      "skipped:skip:not enabled: it.skip",
      "uses clock:run:non-deterministic: Date.now()",
    ]);
  });

  it("ignores test-like and forbidden text inside fixture strings", () => {
    const files: FileMap = {
      "src/fixture.test.ts": `it("real", () => { expect('it("fake", () => { expect(Date.now()); })'.length).toBeGreaterThan(0); });\n`,
    };
    const rows = collectTestQuality(files);
    expect(rows.map((q) => q.title)).toEqual(["real"]);
    expect(rows[0]?.reasons).toEqual([]);
  });

  it("passes a probe whose expected value matches its real run result", () => {
    const report = validateTestSuite(linkedFile, [probe]);
    expect(report.ok).toBe(true);
    expect(report.counts).toEqual({
      tests: 1, enabled: 1, invalid: 0, probes: 1,
      passed: 1, failed: 0, unlinkedProbes: 0, unlinkedTests: 0,
    });
    expect(report.probes[0]).toMatchObject({ id: "demo.outcome", linked: true, passed: true });
  });

  it("fails with the probe id when its expected outcome is flipped", () => {
    const flipped: OutcomeProbe = { ...probe, expected: 2 };
    const report = validateTestSuite(linkedFile, [flipped]);
    expect(report.ok).toBe(false);
    expect(report.counts.failed).toBe(1);
    expect(report.probes[0]).toMatchObject({
      id: "demo.outcome", linked: true, passed: false, expected: 2, actual: 1,
    });
  });

  it("reports a probe whose linked test title does not exist", () => {
    const report = validateTestSuite(linkedFile, [{ ...probe, tests: ["missing title"] }]);
    expect(report.ok).toBe(false);
    expect(report.unlinkedProbes).toEqual(["demo.outcome"]);
    expect(report.counts.unlinkedProbes).toBe(1);
  });

  it("fails on an invalid test even when every probe passes", () => {
    const files: FileMap = {
      ...linkedFile,
      "src/bad.test.ts": `it.skip("skipped", () => { expect(1).toBe(1); });\n`,
    };
    const report = validateTestSuite(files, [probe]);
    expect(report.probes[0]?.passed).toBe(true);
    expect(report.invalid.map((row) => row.title)).toEqual(["skipped"]);
    expect(report.ok).toBe(false);
  });

  it("produces a byte-stable report regardless of probe order", () => {
    const other: OutcomeProbe = { ...probe, id: "aaa.other" };
    const forward = validateTestSuite(linkedFile, [probe, other]);
    const reverse = validateTestSuite(linkedFile, [other, probe]);
    expect(JSON.stringify(forward)).toBe(JSON.stringify(reverse));
  });

  it("declares unique probe ids with a non-vague desired outcome and a linked title", () => {
    const ids = PROBES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PROBES.every((p) => p.tests.length > 0)).toBe(true);
    expect(PROBES.every((p) => p.desired.length > 0 && !/\bworks\b/i.test(p.desired))).toBe(true);
  });
});
