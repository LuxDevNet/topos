import { describe, expect, it } from "vitest";
import { docsEmitter } from "./emit-docs.ts";
import { mergeConfig } from "./validate.ts";
import type { FileMap } from "./types.ts";

const BEGIN = "<!-- oujiji:begin status -->";
const END = "<!-- oujiji:end status -->";

const ISSUES = [
  "# Issues",
  "",
  "Narrative   with trailing spaces and [a link](objective.md).",
  "",
  BEGIN,
  "| ISS-001 | closed | medium | Existing row.   | evidence | resolution |   ",
  END,
  "",
  "| ID | Status | Evidence |",
  "| --- | --- | --- |",
  "| ISS-002 | open | outside the region |",
  "",
  "## Rules",
  "",
  "- Never edit narrative.",
].join("\n") + "\n";

const TODO = [
  "# Todo",
  "",
  "Checklist   narrative stays byte-identical.",
  "",
  BEGIN,
  "- [x] Existing checked item.",
  "- [ ] Existing open item.",
  END,
  "",
  "## G9 — Outside",
  "",
  "- [ ] Untouched outside item.",
].join("\n") + "\n";

const CHANGELOG = [
  "date,change",
  "2020-01-02,Initial entry",
  "2020-01-03,Second entry",
].join("\n") + "\n";

const files: FileMap = {
  "docs/issues.md": ISSUES,
  "docs/todo.md": TODO,
  "docs/changelog.csv": CHANGELOG,
  "engine/oujiji/out/changes.json": '{"schema":1,"changes":[]}\n',
  "engine/oujiji/out/validation.json": '{"schema":1,"ok":true}\n',
  "engine/oujiji/out/test-matrix.json": "[]\n",
};

const config = mergeConfig({ minTests: 0 });
const generate = (map: FileMap) => docsEmitter.generate(map, config);

describe("docs emitter", () => {
  it("preserves every unmarked byte in issues.md and todo.md", () => {
    const out = generate(files);
    const issuesBefore = ISSUES.slice(0, ISSUES.indexOf(BEGIN));
    const issuesAfter = ISSUES.slice(ISSUES.indexOf(END));
    const todoBefore = TODO.slice(0, TODO.indexOf(BEGIN));
    const todoAfter = TODO.slice(TODO.indexOf(END));

    expect(out["docs/issues.md"].startsWith(issuesBefore)).toBe(true);
    expect(out["docs/issues.md"].endsWith(issuesAfter)).toBe(true);
    expect(out["docs/todo.md"].startsWith(todoBefore)).toBe(true);
    expect(out["docs/todo.md"].endsWith(todoAfter)).toBe(true);
    expect(out["docs/issues.md"]).toContain("| ISS-001 | closed | medium | Existing row.   | evidence | resolution |   ");
    expect(out["docs/todo.md"]).toContain("- [ ] Existing open item.");
  });

  it("appends the ISS-010 row and the todo checkbox exactly once", () => {
    const out = generate(files);
    const issueRow = "| ISS-010 | closed | medium | Derived artifact emitters need generated-file drift checks. | bun run oujiji:emit --check | Closed: emitters derive 9 files and emit:check fails on drift. |";
    const todoRow = "- [x] Derive spine/ludvig/docs artifacts from authoring sources with Oujiji emitters.";

    expect(out["docs/issues.md"].split(issueRow)).toHaveLength(2);
    expect(out["docs/todo.md"].split(todoRow)).toHaveLength(2);

    const second = generate({ ...files, ...out });
    expect(second).toEqual(out);
  });

  it("keeps the changelog header and rows and appends its key once", () => {
    const out = generate(files);
    const changelog = out["docs/changelog.csv"];

    expect(changelog.startsWith(CHANGELOG)).toBe(true);
    const rows = changelog.trimEnd().split("\n");
    const keyRows = rows.filter((row) => row.startsWith("OUJIJI-EMIT"));
    expect(keyRows).toHaveLength(1);
    expect(rows[0]).toBe("date,change");
    expect(rows[1]).toBe("2020-01-02,Initial entry");
    expect(rows[2]).toBe("2020-01-03,Second entry");
    expect(keyRows[0].split(",")).toHaveLength(2);
    expect(keyRows[0]).toContain("Added spine/ludvig/docs emitters with check/write CLI");
    expect(generate({ ...files, ...out })["docs/changelog.csv"]).toBe(changelog);
  });

  it("uses the full canonical row when the changelog already has three columns", () => {
    const three: FileMap = { ...files, "docs/changelog.csv": "date,domain,change\n2020-01-02,core,Initial entry\n" };
    const out = generate(three)["docs/changelog.csv"];
    expect(out).toContain("OUJIJI-EMIT,derived-artifacts,Added spine/ludvig/docs emitters with check/write CLI");
    expect(out.trimEnd().split("\n").at(-1)!.split(",")).toHaveLength(3);
    expect(generate({ ...three, "docs/changelog.csv": out })["docs/changelog.csv"]).toBe(out);
  });

  it("replaces a stale ISS-010 row with the closed canonical row", () => {
    const stale: FileMap = {
      ...files,
      "docs/issues.md": ["# Issues", "", BEGIN, "| ISS-010 | open | medium | Old. | evidence | resolution |", END, ""].join("\n"),
    };
    const out = generate(stale)["docs/issues.md"];
    expect(out).toContain("| ISS-010 | closed | medium |");
    expect(out).not.toContain("| ISS-010 | open | medium |");
  });

  it("never copies narrative rows into an empty marked region", () => {
    const emptyRegion: FileMap = {
      ...files,
      "docs/issues.md": ["# Issues", "", BEGIN, END, "", "| ISS-004 | open | low | Outside. |", ""].join("\n"),
    };
    const out = generate(emptyRegion)["docs/issues.md"];
    expect(out).toContain("| ISS-010 | closed | medium |");
    expect(out.match(/ISS-004/g)).toHaveLength(1);
    expect(out.endsWith("| ISS-004 | open | low | Outside. |\n")).toBe(true);
    expect(generate({ ...emptyRegion, "docs/issues.md": out })["docs/issues.md"]).toBe(out);
  });

  it("throws an error naming the file when a marker is missing", () => {
    const noIssues: FileMap = { ...files, "docs/issues.md": "# Issues\n\n<!-- oujiji:end status -->\n" };
    const noTodo: FileMap = { ...files, "docs/todo.md": "# Todo\n\n<!-- oujiji:begin status -->\n" };
    expect(() => generate(noIssues)).toThrow(/issues\.md/);
    expect(() => generate(noTodo)).toThrow(/todo\.md/);
  });

  it("test.docs.root.links: docs emitter and validator use docs/ paths", () => {
    expect([...docsEmitter.outputs].sort()).toEqual(["docs/changelog.csv", "docs/issues.md", "docs/todo.md"]);
    expect(mergeConfig({}).docs).toContain("docs/PLAN.md");
    expect(mergeConfig({}).docs).not.toContain("PLAN.md");
  });

  it("declares exactly the three outputs and all authoring/metadata inputs", () => {
    expect([...docsEmitter.outputs].sort()).toEqual(["docs/changelog.csv", "docs/issues.md", "docs/todo.md"]);
    expect(docsEmitter.inputs).toHaveLength(6);
    expect(docsEmitter.inputs).toEqual(expect.arrayContaining([
      "docs/issues.md",
      "docs/todo.md",
      "docs/changelog.csv",
      "engine/oujiji/out/changes.json",
      "engine/oujiji/out/validation.json",
      "engine/oujiji/out/test-matrix.json",
    ]));
    expect(docsEmitter.id).toBeTruthy();
    expect(docsEmitter.invariants.length).toBeGreaterThan(0);
  });

  it("never emits a wall-clock timestamp", () => {
    const out = generate(files);
    const blob = JSON.stringify(out);
    expect(blob).not.toMatch(/\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/);
    expect(blob).not.toMatch(/\b1[0-9]{12}\b/);
    expect(blob).not.toMatch(/new Date|Date\.now/);
  });
});
