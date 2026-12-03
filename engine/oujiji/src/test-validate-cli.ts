// Validate that tests are enabled, assertive, deterministic and outcome-linked.
// Run: bun run test:validate
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readRepo } from "./files.ts";
import { validateTestSuite } from "./test-validate.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(HERE, "..");
const ROOT = resolve(ENGINE, "..", "..");
const argv = process.argv.slice(2);
const rootFlag = argv.indexOf("--root");
const repoRoot = rootFlag >= 0 ? resolve(argv[rootFlag + 1] || ROOT) : ROOT;

const files = readRepo(repoRoot);
const report = validateTestSuite(files);
const target = join(ENGINE, "out", "test-validation.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`, "utf8");

const c = report.counts;
console.log(`test-validate: ${c.tests} tests (${c.enabled} enabled, ${c.invalid} invalid), ${c.passed}/${c.probes} probes pass, ${c.unlinkedProbes} unlinked probe(s), ${c.unlinkedTests} unlinked test(s)`);
for (const row of report.probes.filter((p) => !p.passed || !p.linked)) {
  console.log(`  ${row.id}: ${row.passed ? "linked only" : "outcome mismatch"} expected ${JSON.stringify(row.expected)} actual ${JSON.stringify(row.actual)}`);
}
for (const row of report.invalid) console.log(`  ${row.file}: ${row.title} — ${row.reasons.join("; ")}`);
if (!report.ok) process.exitCode = 1;

void readFileSync;
