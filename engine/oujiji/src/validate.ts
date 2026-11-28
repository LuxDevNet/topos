// Oujiji validation: deterministic checks over docs, spine and ludvig blobs.
import type { CheckRecord, FileMap, ValidationReport } from "./types";
import { collectBlobs, collectDocs, collectTests, collectTokens, TEXT } from "./scan.ts";
import { sortedKeys } from "./files.ts";

export interface ValidationConfig {
  docs: string[];
  spine: string[];
  ludvig: string[];
  themes: string[];
  surfaces: string[];
  commands: string[];
  minTests: number;
}

export const DEFAULT_CONFIG: ValidationConfig = {
  docs: ["README.md", "docs/PLAN.md", "docs/issues.md", "docs/changelog.csv", "docs/todo.md", "docs/questions.md", "docs/objective.md"],
  spine: ["spine/spine.yaml", "spine/spine.json", "design/registry.ludvig.json"],
  ludvig: ["ludvig/ludvig.json", "ludvig/layout.json", "ludvig/themes/theme.json"],
  themes: ["deep", "wash", "roses"],
  surfaces: ["browser.viewport", "workspace.notes", "workspace.canvas", "service.agent_host"],
  commands: ["theme.toggle", "nav.reload", "palette.open", "design.open"],
  minTests: 20,
};

export function mergeConfig(partial: Partial<ValidationConfig> = {}): ValidationConfig {
  return { ...DEFAULT_CONFIG, ...partial };
}

const has = (files: FileMap, path: string): string | undefined =>
  sortedKeys(files).find((f) => f.toLowerCase() === path.toLowerCase());

/** Collapse `.` and `..` segments so `../AGENTS.md` links resolve. */
function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") parts.pop();
    else parts.push(segment);
  }
  return parts.join("/");
}

/** Config, type-only and CLI entry files are not shippable surfaces needing a test companion. */
function isNonShippable(path: string): boolean {
  return /\.d\.ts$/.test(path)
    || /(^|\/)(vite|vitest)\.(config|setup)\.[^/]+$/.test(path)
    || /(^|\/)cli\.ts$/.test(path)
    || /-cli\.ts$/.test(path);
}

function check(id: string, status: CheckRecord["status"], message: string, evidence: string[] = []): CheckRecord {
  return { id, status, message, evidence: [...evidence].sort() };
}

/** Validate availability, parseability and cross-reference accuracy. */
export function validate(files: FileMap, config: ValidationConfig = DEFAULT_CONFIG): ValidationReport {
  const checks: CheckRecord[] = [];
  const docs = collectDocs(files);
  const spine = collectBlobs(files, "spine");
  const ludvig = collectBlobs(files, "ludvig");
  const tests = collectTests(files);
  const tokens = collectTokens(files);

  // --- docs ---
  for (const path of config.docs) {
    const found = has(files, path);
    const doc = found ? docs.find((d) => d.path === found) : undefined;
    if (!found || !doc) checks.push(check(`doc.missing.${path}`, "fail", `Required document ${path} is missing`, found ? [found] : []));
    else if (doc.lines < 3 || !doc.title) checks.push(check(`doc.empty.${path}`, "warn", `Document ${path} is empty or has no title`, [path]));
    else checks.push(check(`doc.ok.${path}`, "pass", `${path}: ${doc.lines} lines, ${doc.headings.length} headings`, [path]));
  }
  const brokenLinks: string[] = [];
  for (const doc of docs) {
    for (const link of doc.links) {
      if (/^(https?:|mailto:|topos:|#)/.test(link) || !link) continue;
      const target = link.split("?")[0];
      const base = doc.path.split("/").slice(0, -1);
      const candidate = normalizePath([...base, target].join("/"));
      if (!has(files, candidate) && !has(files, target) && !sortedKeys(files).some((f) => f.endsWith(`/${target}`))) {
        brokenLinks.push(`${doc.path} -> ${link}`);
      }
    }
  }
  checks.push(brokenLinks.length
    ? check("docs.links", "warn", `${brokenLinks.length} relative doc link(s) unresolved`, brokenLinks)
    : check("docs.links", "pass", "All relative documentation links resolve"));

  // --- change contracts ---
  const changeFiles = sortedKeys(files).filter((f) => /^runbook\/changes\/[^/]+\.json$/.test(f));
  const invalidChanges = changeFiles.filter((f) => {
    try {
      JSON.parse(files[f]);
      return false;
    } catch {
      return true;
    }
  });
  checks.push(invalidChanges.length
    ? check("runbook.changes.parse", "fail", `${invalidChanges.length} change contract(s) are not valid JSON`, invalidChanges)
    : check("runbook.changes.parse", "pass", `${changeFiles.length} change contract(s) parse`));

  // --- spine ---
  const parseErrors = [...spine, ...ludvig].filter((b) => b.parseError);
  for (const blob of parseErrors) checks.push(check(`blob.parse.${blob.path}`, "fail", `Cannot parse ${blob.path}: ${blob.parseError}`, [blob.path]));
  if (!parseErrors.length) checks.push(check("blobs.parse", "pass", "All spine/ludvig blobs parse"));
  if (!spine.length) checks.push(check("spine.present", "fail", "No spine blobs found"));
  else checks.push(check("spine.present", "pass", `${spine.length} spine blob(s) found`, spine.map((s) => s.path)));
  for (const path of config.spine) checks.push(has(files, path)
    ? check(`spine.file.${path}`, "pass", `${path} is present`, [path])
    : check(`spine.file.${path}`, "warn", `Spine file ${path} is missing`, []));
  const spineText = spine.map((s) => files[s.path] || "").join("\n");
  for (const id of config.surfaces) checks.push(spineText.includes(id)
    ? check(`spine.surface.${id}`, "pass", `Surface ${id} is represented in spine`)
    : check(`spine.surface.${id}`, "warn", `Surface ${id} is not represented in spine`));

  // --- ludvig ---
  if (!ludvig.length) checks.push(check("ludvig.present", "fail", "No ludvig blobs found"));
  else checks.push(check("ludvig.present", "pass", `${ludvig.length} ludvig blob(s) found`, ludvig.map((l) => l.path)));
  for (const path of config.ludvig) checks.push(has(files, path)
    ? check(`ludvig.file.${path}`, "pass", `${path} is present`, [path])
    : check(`ludvig.file.${path}`, "warn", `Ludvig file ${path} is missing`, []));
  const themeText = ludvig.map((l) => files[l.path] || "").join("\n");
  for (const theme of config.themes) checks.push(themeText.includes(theme)
    ? check(`ludvig.theme.${theme}`, "pass", `Theme ${theme} is defined`)
    : check(`ludvig.theme.${theme}`, "warn", `Theme ${theme} is not defined in ludvig`));
  const sourceText = sortedKeys(files).filter((f) => /\.(ts|tsx|rs|css|html)$/.test(f) && !/\.(test|spec)\./.test(f)).map((f) => files[f]).join("\n");
  const ludvigPaths = new Set(ludvig.map((b) => b.path));
  const unused = tokens.filter((t) => ludvigPaths.has(t.blob) && !sourceText.includes(t.key));
  checks.push(tokens.length && unused.length
    ? check("ludvig.tokens", "warn", `${unused.length} of ${tokens.length} tokens are not referenced in source`, unused.map((t) => `${t.blob}:${t.key}`))
    : check("ludvig.tokens", "pass", `${tokens.length} ludvig tokens discovered and referenced`));

  // --- code / tests ---
  checks.push(tests.length >= config.minTests
    ? check("tests.count", "pass", `${tests.length} deterministic tests discovered`)
    : check("tests.count", "fail", `Only ${tests.length} tests found; expected at least ${config.minTests}`));
  const sources = sortedKeys(files).filter((f) => /\.(ts|tsx|rs)$/.test(f) && !/\.(test|spec)\./.test(f) && !isNonShippable(f));
  const untested = sources.filter((f) => !sortedKeys(files).some((t) => /\.(test|spec)\./.test(t) && TEXT(files[t]).includes(f.split("/").pop()!.replace(/\.(ts|tsx|rs)$/, ""))));
  checks.push(untested.length
    ? check("tests.coverage", "warn", `${untested.length} source file(s) have no direct test companion`, untested)
    : check("tests.coverage", "pass", "Every source file has a direct test companion"));
  for (const id of config.commands) checks.push(sortedKeys(files).some((f) => /\.(ts|tsx|rs)$/.test(f) && files[f].includes(`"${id}"`))
    ? check(`command.${id}`, "pass", `Command ${id} is declared and dispatched`)
    : check(`command.${id}`, "warn", `Command ${id} was not found in source`));

  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const c of checks) counts[c.status]++;
  return { schema: 1, generator: "oujiji", ok: counts.fail === 0, checks: checks.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0), counts };
}
