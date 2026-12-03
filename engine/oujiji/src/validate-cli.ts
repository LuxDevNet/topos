// Validation-only CLI: bun run validate
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readRepo } from "./files.ts";
import { mergeConfig, validate } from "./validate.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(HERE, "..");
const ROOT = resolve(ENGINE, "..", "..");
const argv = process.argv.slice(2);
const flag = argv.indexOf("--root");
const root = flag >= 0 ? resolve(argv[flag + 1] || ROOT) : ROOT;
const config = mergeConfig(JSON.parse(readFileSync(join(ENGINE, "config.json"), "utf8")));
const report = validate(readRepo(root), config);
const out = join(ENGINE, "out");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "validation.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
for (const c of report.checks) {
  if (c.status !== "pass") console.log(`${c.status.toUpperCase()} ${c.id}: ${c.message}`);
}
console.log(`validate: ${report.counts.pass} pass / ${report.counts.warn} warn / ${report.counts.fail} fail`);
if (!report.ok) process.exitCode = 1;
