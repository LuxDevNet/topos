// Explicit desired outcomes for the test validator. Each probe calls real
// production code with fixed inputs. Pure: no fs, clock, random or network.
import type { Emitter } from "./emit-contract.ts";
import type { FileMap } from "./types.ts";
import { buildTestMatrix, buildInventory } from "./scan.ts";
import { buildEmitPlan, replaceMarkedRegion } from "./emit.ts";
import { DEFAULT_CONFIG } from "./validate.ts";
import { docsEmitter } from "./emit-docs.ts";
import { ludvigEmitter } from "./emit-ludvig.ts";
import { spineEmitter } from "./emit-spine.ts";
import { validate } from "./validate.ts";

export interface OutcomeProbe {
  id: string;
  desired: string;
  tests: string[];
  run(): unknown;
  expected: unknown;
}

const probeEmitter = (id: string, outputs: string[], content: string): Emitter => ({
  id,
  title: id,
  inputs: [],
  outputs,
  invariants: [],
  generate: () => Object.fromEntries(outputs.map((path) => [path, content])),
});

const docsFiles: FileMap = {
  "docs/issues.md": "# Issues\n\n<!-- oujiji:begin status -->\n<!-- oujiji:end status -->\n\n| ID |\n",
  "docs/todo.md": "# Todo\n\n<!-- oujiji:begin status -->\n<!-- oujiji:end status -->\n\n- [ ] kept\n",
  "docs/changelog.csv": "date,change\n2020-01-01,old\n",
};

const registryFile: FileMap = {
  "design/registry.ludvig.json": JSON.stringify({
    theme: "deep",
    themeVariants: { deep: "theme.deep.ludvig.json", roses: "theme.roses.ludvig.json", wash: "theme.ludvig.json" },
    shell: { id: "shell.workspace", layout: "x", slots: {} },
    surfaces: { "z.last": {}, "a.first": {} },
    nodes: {},
    tools: {},
    commands: { "c.one": {} },
  }),
};

export const PROBES: OutcomeProbe[] = [
  {
    id: "emit.plan.detects-drift",
    desired: "An emitter returning different bytes is reported as an update, never unchanged.",
    tests: ["computes create/update/unchanged, sorted by path, with emitters invoked by id"],
    run() {
      const plan = buildEmitPlan({ "a.json": '{"v":1}' }, DEFAULT_CONFIG, [probeEmitter("probe", ["a.json"], '{"v":2}')]);
      return { statuses: plan.files.map((row) => row.status), changed: plan.changed };
    },
    expected: { statuses: ["update"], changed: 1 },
  },
  {
    id: "emit.plan.rejects-escape",
    desired: "An emitter writing outside its declared outputs is rejected with its id and path.",
    tests: ["throws with emitter id and path when an emitter escapes its declared outputs"],
    run() {
      try {
        buildEmitPlan({}, DEFAULT_CONFIG, [probeEmitter("probe", ["declared.json"], "x")]);
      } catch (error) {
        const message = (error as Error).message;
        return message.includes("probe") && message.includes("declared.json");
      }
      return false;
    },
    expected: false,
  },
  {
    id: "emit.region.idempotent",
    desired: "Marked-region replacement is idempotent and preserves unmarked bytes.",
    tests: ["replaces only the named marked region and is idempotent"],
    run() {
      const doc = "before\n<!-- oujiji:begin status -->\nold\n<!-- oujiji:end status -->\nafter\n";
      const once = replaceMarkedRegion(doc, "status", "new");
      const twice = replaceMarkedRegion(once, "status", "new");
      return {
        same: once === twice,
        preserved: once.startsWith("before\n") && once.endsWith("after\n"),
        replaced: once.includes("\nnew\n") && !once.includes("\nold\n"),
      };
    },
    expected: { same: true, preserved: true, replaced: true },
  },
  {
    id: "docs.emitter.append-once",
    desired: "Doc status rows and the changelog key are appended once and stabilize on re-emit.",
    tests: ["appends the ISS-010 row and the todo checkbox exactly once"],
    run() {
      const out = docsEmitter.generate(docsFiles, DEFAULT_CONFIG);
      const again = docsEmitter.generate(out, DEFAULT_CONFIG);
      return {
        issueRows: (out["docs/issues.md"].match(/ISS-010/g) || []).length,
        changelogKey: (out["docs/changelog.csv"].match(/OUJIJI-EMIT/g) || []).length,
        stable: JSON.stringify(out) === JSON.stringify(again),
      };
    },
    expected: { issueRows: 1, changelogKey: 1, stable: true },
  },
  {
    id: "spine.emitter.sorted-ids",
    desired: "Spine ids are sorted, unique and derived only from the registry authority.",
    tests: ["derives exactly the sorted ids and sorted JSON keys from a small registry"],
    run() {
      const out = spineEmitter.generate(registryFile, DEFAULT_CONFIG);
      const parsed = JSON.parse(out["spine/spine.json"]);
      return { surfaces: parsed.surfaceIds, commands: parsed.commandIds, generated: Boolean(parsed.notice) };
    },
    expected: { surfaces: ["a.first", "z.last"], commands: ["c.one"], generated: true },
  },
  {
    id: "ludvig.emitter.token-parity",
    desired: "Ludvig token groups are the sorted union across theme blobs, with no invented group.",
    tests: ["derives tokenGroups as the sorted union of groups across blobs without inventing groups"],
    run() {
      const files: FileMap = {
        ...registryFile,
        "design/theme.ludvig.json": JSON.stringify({ theme: { base: {}, typography: {} } }),
        "design/theme.deep.ludvig.json": JSON.stringify({ theme: { styling: {} } }),
        "design/theme.roses.ludvig.json": JSON.stringify({ theme: { base: {} } }),
      };
      const out = ludvigEmitter.generate(files, DEFAULT_CONFIG);
      return JSON.parse(out["ludvig/ludvig.json"]).tokenGroups;
    },
    expected: ["base", "styling", "typography"],
  },
  {
    id: "validate.missing-doc-fails",
    desired: "An incomplete tree fails validation and names the missing document.",
    tests: ["fails on missing docs, missing blobs, broken JSON and too few tests"],
    run() {
      const report = validate({ "README.md": "# Readme\n\ntext\n" }, DEFAULT_CONFIG);
      return {
        ok: report.ok,
        failed: report.counts.fail > 0,
        named: report.checks.some((c) => c.id.startsWith("doc.missing.")),
      };
    },
    expected: { ok: false, failed: true, named: true },
  },
  {
    id: "scan.matrix.classifies-status",
    desired: "Coverage status distinguishes covered implementation from declared-but-planned features.",
    tests: ["builds a deterministic inventory and coverage matrix"],
    run() {
      const files: FileMap = {
        ...registryFile,
        "src/lib/a.ts": "export function alpha() { return 1; }\n",
        "src/lib/a.test.ts": "it('alpha works', () => { expect(alpha()).toBe(1); });\n",
      };
      const inventory = buildInventory(files, DEFAULT_CONFIG.docs);
      const matrix = buildTestMatrix(inventory, files["src/lib/a.test.ts"], files);
      return {
        function: matrix.find((row) => row.id === "src/lib/a.ts#alpha")?.status,
        feature: matrix.find((row) => row.id === "a.first")?.status,
      };
    },
    expected: { function: "covered", feature: "planned" },
  },
];
