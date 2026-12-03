// Oujiji emitter CLI: derive repository artifacts from authoring sources.
//   bun run oujiji:emit                 -> check (CI gate)
//   bun run oujiji:emit --check         -> same
//   bun run oujiji:emit --write --change change.<id>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readRepo } from "./files.ts";
import { GENERATED_MARKER, buildEmitPlan, hasGeneratedMarker, renderEmitPlan } from "./emit.ts";
import { ALL_EMITTERS } from "./emitters.ts";
import { mergeConfig } from "./validate.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(HERE, "..");
const ROOT = resolve(ENGINE, "..", "..");
const argv = process.argv.slice(2);

const rootFlag = argv.indexOf("--root");
const repoRoot = rootFlag >= 0 ? resolve(argv[rootFlag + 1] || ROOT) : ROOT;
const writeMode = argv.includes("--write");
const changeFlag = argv.indexOf("--change");
const change = changeFlag >= 0 ? argv[changeFlag + 1] : undefined;
const checksOnly = !writeMode || argv.includes("--check");

if (writeMode && (!change || !/^change\.[a-z0-9][a-z0-9._-]*$/i.test(change))) {
  console.error("emit: --write requires an approved change id, e.g. --change change.derived.artifacts.1");
  process.exit(2);
}

const config = mergeConfig(JSON.parse(readFileSync(join(ENGINE, "config.json"), "utf8")));
const files = readRepo(repoRoot);
const plan = buildEmitPlan(files, config, ALL_EMITTERS);

// Generated JSON/YAML must self-identify. Human-authored markdown and CSV are
// intentionally excluded: they keep their narrative and use fenced regions.
const markerRequired = (path: string): boolean => /\.(json|ya?ml)$/.test(path);
const missingMarkers = plan.files
  .filter((row) => markerRequired(row.path) && !hasGeneratedMarker(row.expected))
  .map((row) => row.path);

if (missingMarkers.length) {
  console.error(`emit: missing "${GENERATED_MARKER}" marker in: ${missingMarkers.join(", ")}`);
  process.exit(1);
}

const preview = (expected: string, actual?: string): string[] => {
  if (actual === undefined) return ["    (file missing)"];
  const e = expected.split("\n");
  const a = actual.split("\n");
  const rows: string[] = [];
  for (let i = 0; i < Math.max(e.length, a.length) && rows.length < 6; i++) {
    if (e[i] !== a[i]) rows.push(`    line ${i + 1}: expected ${JSON.stringify(e[i] ?? "<eof>")} actual ${JSON.stringify(a[i] ?? "<eof>")}`);
  }
  return rows.length ? rows : ["    (bytes differ)"];
};

console.log(renderEmitPlan(plan));

if (checksOnly) {
  if (plan.changed) {
    for (const row of plan.files.filter((r) => r.status !== "unchanged")) {
      console.log(`  ${row.path}:`);
      for (const line of preview(row.expected, row.actual)) console.log(line);
    }
    console.error(`emit: drift detected in ${plan.changed} derived file(s); run bun run oujiji:emit --write --change <id>`);
    process.exit(1);
  }
  console.log(`emit: check pass (${plan.files.length} derived file(s) match)`);
} else {
  for (const row of plan.files.filter((r) => r.status !== "unchanged")) {
    const target = join(repoRoot, row.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, row.expected, "utf8");
  }
  const after = buildEmitPlan(files, config, ALL_EMITTERS);
  // Re-read from disk so the second pass observes the bytes just written.
  const updated = { ...files };
  for (const row of plan.files.filter((r) => r.status !== "unchanged")) updated[row.path] = row.expected;
  const verified = buildEmitPlan(updated, config, ALL_EMITTERS);
  if (verified.changed) {
    console.error(`emit: post-write verification failed for ${verified.changed} file(s)`);
    process.exit(1);
  }
  console.log(`emit: wrote ${plan.changed} file(s) for ${change}; ${after.changed} planned before write`);
}
