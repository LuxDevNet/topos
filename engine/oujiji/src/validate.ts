// Oujiji validation: deterministic checks over docs, spine and ludvig blobs.
import type { CheckRecord, FileMap, ValidationReport } from "./types";
import { collectBlobs, collectDocs, collectTests, collectTokens, TEXT } from "./scan.ts";
import { isSeparateRepo, sortedKeys } from "./files.ts";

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
  surfaces: ["browser.viewport", "browser.search", "browser.history", "browser.bookmarks", "browser.downloads", "workspace.notes", "workspace.canvas", "workspace.code", "service.agent_host", "service.memory", "service.policy", "service.design", "registry.tools"],
  commands: ["palette.open", "omnibox.focus", "search.focus", "find.in.page", "nav.back", "nav.forward", "nav.reload", "nav.home", "bookmark.toggle", "shell.bookmarksbar.toggle", "shell.bottombar.toggle", "shell.sidebar.toggle", "surface.previous", "surface.next", "tab.new", "tab.close", "note.new", "canvas.run", "theme.toggle", "contrast.toggle", "motion.toggle", "settings.open", "overlay.close"],
  minTests: 20,
};

export function mergeConfig(partial: Partial<ValidationConfig> = {}): ValidationConfig {
  return { ...DEFAULT_CONFIG, ...partial };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Sorted set difference: `missing` is expected-but-absent, `extra` is present-but-unexpected. */
export function diffIdLists(expected: readonly string[], actual: readonly string[]): { missing: string[]; extra: string[] } {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return {
    missing: [...expectedSet].filter((id) => !actualSet.has(id)).sort(),
    extra: [...actualSet].filter((id) => !expectedSet.has(id)).sort(),
  };
}

export interface RegistryIds {
  surfaces?: string[];
  commands?: string[];
}

/** Surface/command ids declared by a design registry blob, or undefined when it cannot be parsed. */
export function registryIdsFromText(text: string): RegistryIds | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isPlainObject(parsed)) return undefined;
  const out: RegistryIds = {};
  if (isPlainObject(parsed.surfaces)) out.surfaces = Object.keys(parsed.surfaces).sort();
  if (isPlainObject(parsed.commands)) out.commands = Object.keys(parsed.commands).sort();
  return out;
}

/** Every id declared in runbook/registry.json, or undefined when ids cannot be derived from it. */
export function runbookRegistryIdsFromText(text: string): string[] | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isPlainObject(parsed)) return undefined;
  const ids = new Set<string>();
  let sawSection = false;
  for (const section of ["agents", "skills", "workflows", "contracts"]) {
    const entries = parsed[section];
    if (!Array.isArray(entries)) continue;
    sawSection = true;
    for (const entry of entries) {
      if (isPlainObject(entry) && typeof entry.id === "string" && entry.id) ids.add(entry.id);
    }
  }
  return sawSection ? [...ids].sort() : undefined;
}

/**
 * Required change-contract fields per runbook/contracts/change-contract.md.
 * `skills` is Optional in that contract's field table, so it is checked only when present.
 */
export const CHANGE_CONTRACT_REQUIRED_FIELDS = ["id", "title", "source", "status", "owner", "files", "contracts", "tests", "success"] as const;

export const CHANGE_ID_PATTERN = /^change\.[a-z0-9]+(\.[a-z0-9]+)+$/;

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

/**
 * Mirror of the readRepo() collection scope in files.ts: directories it skips,
 * extensions it does not read, and the separate extensions/kumo repo never enter
 * the FileMap, so absence of such a path cannot be proven from `files`.
 */
const UNCOLLECTED_DIRS = new Set([".git", "node_modules", "dist", "target", "releases", ".vscode", "out"]);
const COLLECTED_EXTENSIONS = new Set([".ts", ".tsx", ".rs", ".json", ".yaml", ".yml", ".md", ".csv", ".html", ".js", ".css"]);

function isCollectablePath(path: string): boolean {
  if (isSeparateRepo(path)) return false;
  const segments = path.split("/").filter(Boolean);
  if (!segments.length) return false;
  if (segments.slice(0, -1).some((s) => UNCOLLECTED_DIRS.has(s))) return false;
  const base = segments[segments.length - 1];
  const dot = base.lastIndexOf(".");
  return dot > 0 && COLLECTED_EXTENSIONS.has(base.slice(dot).toLowerCase());
}

function notesTextOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string").join("\n");
  return "";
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
  const parsedChanges: Array<{ file: string; value: unknown }> = [];
  const invalidChanges: string[] = [];
  for (const file of changeFiles) {
    try {
      parsedChanges.push({ file, value: JSON.parse(files[file]) });
    } catch {
      invalidChanges.push(file);
    }
  }
  checks.push(invalidChanges.length
    ? check("runbook.changes.parse", "fail", `${invalidChanges.length} change contract(s) are not valid JSON`, invalidChanges)
    : check("runbook.changes.parse", "pass", `${changeFiles.length} change contract(s) parse`));

  // Shape problems are warn-level: legacy debt in runbook/changes/ (feature/test/
  // success/docs shapes alongside change contracts) is surfaced, not suppressed.
  // Only a duplicate contract id fails. Unparseable files are skipped here because
  // runbook.changes.parse already fails them.
  const registryFile = has(files, "runbook/registry.json");
  const runbookIds = registryFile ? runbookRegistryIdsFromText(files[registryFile]) : undefined;
  if (parsedChanges.length && !runbookIds) {
    checks.push(check("runbook.changes.registry", "warn", "runbook/registry.json is missing or derives no ids; skills/contracts values cannot be resolved", registryFile ? [registryFile] : []));
  }
  const runbookIdSet = new Set(runbookIds ?? []);
  const lowerFileKeys = sortedKeys(files).map((f) => f.toLowerCase());
  const idsByContract = new Map<string, string[]>();

  for (const { file, value } of parsedChanges) {
    const contract: Record<string, unknown> = isPlainObject(value) ? value : {};
    const contractId = typeof contract.id === "string" && contract.id ? contract.id : file;
    if (typeof contract.id === "string" && contract.id) {
      const seen = idsByContract.get(contract.id) ?? [];
      seen.push(file);
      idsByContract.set(contract.id, seen);
    }
    const shape = (field: string, detail: string, evidence: string[] = [file]) =>
      checks.push(check(`runbook.changes.shape.${file}.${field}`, "warn", `Change contract ${contractId} (${file}): ${detail}`, evidence));

    for (const field of CHANGE_CONTRACT_REQUIRED_FIELDS) {
      if (!(field in contract)) shape(field, `missing required field "${field}"`);
    }
    for (const field of ["id", "title", "source", "status", "owner"] as const) {
      if (!(field in contract)) continue;
      const fieldValue = contract[field];
      if (typeof fieldValue !== "string" || !fieldValue.trim()) shape(field, `field "${field}" must be a non-empty string`);
      else if (field === "id" && !CHANGE_ID_PATTERN.test(fieldValue)) shape(field, `field "id" does not match ^change\\.[a-z0-9]+(\\.[a-z0-9]+)+$`);
    }
    const arrayFields: Array<{ field: "files" | "skills" | "contracts" | "tests" }> = [
      { field: "files" }, { field: "skills" }, { field: "contracts" }, { field: "tests" },
    ];
    for (const { field } of arrayFields) {
      if (!(field in contract)) continue;
      const fieldValue = contract[field];
      if (!Array.isArray(fieldValue) || fieldValue.some((v: unknown) => typeof v !== "string")) {
        shape(field, `field "${field}" must be an array of strings`);
        continue;
      }
      if ((field === "skills" || field === "contracts") && runbookIds) {
        const unresolved = [...new Set((fieldValue as string[]).filter((v) => !runbookIdSet.has(v)))].sort();
        if (unresolved.length) shape(field, `field "${field}" value(s) do not resolve in runbook/registry.json: ${unresolved.join(", ")}`, [file, ...unresolved]);
      }
    }
    if ("success" in contract) {
      const success = contract.success;
      if (!isPlainObject(success)) {
        shape("success", `field "success" must be an object`);
      } else {
        for (const sub of ["assertions", "evidence"] as const) {
          const field = `success.${sub}`;
          if (!(sub in success)) shape(field, `missing required field "${field}"`);
          else if (!Array.isArray(success[sub]) || (success[sub] as unknown[]).some((v: unknown) => typeof v !== "string")) shape(field, `field "${field}" must be an array of strings`);
        }
      }
    }
    if (Array.isArray(contract.files)) {
      const notesText = notesTextOf(contract.notes);
      const missingFiles = new Set<string>();
      for (const raw of contract.files as unknown[]) {
        if (typeof raw !== "string" || !raw) continue;
        const normalized = raw.replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/^\//, "");
        const lower = normalized.toLowerCase();
        if (lowerFileKeys.includes(lower) || lowerFileKeys.some((f) => f.startsWith(`${lower}/`))) continue;
        if (!isCollectablePath(normalized)) continue;
        if (notesText && (notesText.includes(raw) || notesText.includes(normalized))) continue;
        missingFiles.add(raw);
      }
      if (missingFiles.size) {
        const missing = [...missingFiles].sort();
        checks.push(check(`runbook.changes.files.${file}`, "warn", `Change contract ${contractId} (${file}): ${missing.length} path(s) in "files" are not in the readable tree`, missing));
      }
    }
  }
  for (const [id, contractFiles] of idsByContract) {
    if (contractFiles.length > 1) {
      checks.push(check(`runbook.changes.duplicate.${id}`, "fail", `Duplicate change contract id "${id}" declared in ${contractFiles.length} files`, contractFiles));
    }
  }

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
  const registryPath = has(files, "design/registry.ludvig.json");
  const registryIds = registryPath ? registryIdsFromText(files[registryPath]) : undefined;
  for (const group of ["surfaces", "commands"] as const) {
    const expected = registryIds?.[group];
    const checkId = `config.registry.${group}`;
    if (!expected) {
      checks.push(check(checkId, "fail", `Cannot derive ${group} ids from design/registry.ludvig.json (${registryPath ? "unparseable or missing the requested object" : "file missing"})`, registryPath ? [registryPath] : []));
      continue;
    }
    const { missing, extra } = diffIdLists(expected, config[group]);
    if (!missing.length && !extra.length) {
      checks.push(check(checkId, "pass", `${expected.length} ${group} id(s) in config match design/registry.ludvig.json`, registryPath ? [registryPath] : []));
    } else {
      checks.push(check(checkId, "fail", `Config ${group} drift from design/registry.ludvig.json: ${missing.length} in registry but not config, ${extra.length} in config but not registry`, [...missing.map((id) => `missing:${id}`), ...extra.map((id) => `extra:${id}`)]));
    }
  }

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
