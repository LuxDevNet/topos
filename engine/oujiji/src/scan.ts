// Pure scanners: all functions take a path -> text map and return sorted records.
// No filesystem, clock, randomness or network access. Safe to unit test.
import type {
  BlobRecord, CommandRecord, DocRecord, FeatureRecord, FileMap, FunctionRecord,
  GapRecord, Inventory, SuccessRecord, TestMatrixRow, TestRecord, TokenRecord,
} from "./types";
import { sortedKeys } from "./files.ts";

export const TEXT = (s: string): string => s.replace(/\r\n/g, "\n");

export function lineAt(text: string, index: number): number {
  let n = 1;
  for (let i = 0; i < index; i++) if (text[i] === "\n") n++;
  return n;
}

function stableSort<T>(items: T[], key: (x: T) => string): T[] {
  return items.sort((a, b) => {
    const ka = key(a), kb = key(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

/** Exported TS functions/arrows plus Rust functions (including Tauri commands). */
export function collectFunctions(files: FileMap): FunctionRecord[] {
  const out: FunctionRecord[] = [];
  for (const file of sortedKeys(files)) {
    if (!/\.(ts|tsx|rs)$/.test(file)) continue;
    const text = TEXT(files[file]);
    const patterns: Array<{ re: RegExp; language: "ts" | "tsx" | "rust" }> = [
      { re: /(?:^|\n)[ \t]*(?:export[ \t]+)?(?:default[ \t]+)?(?:async[ \t]+)?function[ \t]+([A-Za-z_$][\w$]*)[ \t]*\(([^)]*)\)/g, language: /\.(tsx)$/.test(file) ? "tsx" : "ts" },
      { re: /(?:^|\n)[ \t]*export[ \t]+(?:const|let|var)[ \t]+([A-Za-z_$][\w$]*)[ \t]*=[ \t]*(?:async[ \t]*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)[ \t]*(?::[^=]+)?=>/g, language: /\.(tsx)$/.test(file) ? "tsx" : "ts" },
      { re: /(?:^|\n)[ \t]*(?:pub[ \t]+)?(?:async[ \t]+)?fn[ \t]+([A-Za-z_][\w]*)[ \t]*\(([^)]*)\)/g, language: "rust" },
    ];
    for (const { re, language } of patterns) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        const name = m[1];
        if (!name) continue;
        const exported = file.endsWith(".rs") ? m[0].includes("pub ") : m[0].includes("export");
        const firstLine = m[0].split("\n").pop()!.trim();
        out.push({
          id: `${file}#${name}`,
          file,
          line: lineAt(text, m.index + m[0].indexOf(name)),
          name,
          language,
          exported,
          signature: firstLine.slice(0, 240),
        });
      }
    }
  }
  return stableSort(out, (f) => f.id);
}

/** Stable command ids from menus, command dispatch, match cases and registry maps. */
export function collectCommands(files: FileMap): CommandRecord[] {
  const seen = new Map<string, CommandRecord>();
  for (const file of sortedKeys(files)) {
    if (!/\.(ts|tsx|rs)$/.test(file)) continue;
    const text = TEXT(files[file]);
    const tauri = /#\[tauri::command\][\s\S]*?(?:pub\s+)?(?:async\s+)?fn\s+([a-z][\w]*)/g;
    let t: RegExpExecArray | null;
    while ((t = tauri.exec(text))) {
      const id = t[1];
      seen.set(`${id}@${file}`, { id, file, line: lineAt(text, t.index), source: "tauri" });
    }
    const re = /\bitem\(\s*"([a-z][\w.-]+)"|\bcmd\(\s*"([a-z][\w.-]+)"|\brunCommand\(\s*"([a-z][\w.-]+)"|\bcase\s+"([a-z][\w.-]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const id = m[1] || m[2] || m[3] || m[4];
      const key = `${id}@${file}`;
      if (!seen.has(key)) seen.set(key, { id, file, line: lineAt(text, m.index), source: file });
    }
  }
  for (const file of sortedKeys(files)) {
    if (!file.endsWith(".json")) continue;
    let json: any;
    try { json = JSON.parse(files[file]); } catch { continue; }
    const commands = json?.commands;
    if (!commands || typeof commands !== "object" || Array.isArray(commands)) continue;
    for (const id of Object.keys(commands).sort()) {
      const key = `${id}@${file}`;
      if (!seen.has(key)) seen.set(key, { id, file, line: 1, source: file });
    }
  }
  return stableSort([...seen.values()], (c) => `${c.id}@${c.file}`);
}

/** Everything the registry declares as a user-visible feature. */
export function collectFeatures(files: FileMap): FeatureRecord[] {
  const out: FeatureRecord[] = [];
  for (const file of sortedKeys(files)) {
    if (!file.endsWith(".json")) continue;
    let json: any;
    try { json = JSON.parse(files[file]); } catch { continue; }
    const groups: Array<[string, Record<string, any>]> = [
      ["surface", json?.surfaces], ["node", json?.nodes], ["tool", json?.tools],
    ];
    for (const [group, table] of groups) {
      if (!table || typeof table !== "object" || Array.isArray(table)) continue;
      for (const id of Object.keys(table).sort()) {
        const row = table[id] || {};
        out.push({
          id,
          title: String(row.label || id),
          group,
          source: file,
          capabilities: Array.isArray(row.capabilities) ? [...row.capabilities].sort() : [],
          permissions: Array.isArray(row.permissions) ? [...row.permissions].sort() : [],
          tests: [],
        });
      }
    }
  }
  return stableSort(out, (f) => `${f.group}:${f.id}`);
}

/** Every `--token` string in every JSON/YAML blob, with its origin. */
export function collectTokens(files: FileMap): TokenRecord[] {
  const out: TokenRecord[] = [];
  const colorLike = (v: string) => /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\(|color-mix\(|(transparent|currentColor|inherit)$)/i.test(v.trim());
  const walk = (value: unknown, file: string) => {
    if (!value || typeof value !== "object") return;
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (typeof val === "string" && key.startsWith("--") && val.trim()) {
        const text = files[file];
        const pos = text.indexOf(`"${key}"`);
        out.push({ key, value: val, blob: file, file, line: pos < 0 ? 1 : lineAt(text, pos), color: colorLike(val) });
      } else if (val && typeof val === "object") {
        walk(val, file);
      }
    }
  };
  for (const file of sortedKeys(files)) {
    if (file.endsWith(".json")) {
      try { walk(JSON.parse(files[file]), file); } catch { /* reported by validation */ }
    } else if (/\.ya?ml$/.test(file)) {
      const re = /^\s*(--[\w-]+):\s*(.+?)\s*$/gm;
      let m: RegExpExecArray | null;
      while ((m = re.exec(files[file]))) {
        out.push({ key: m[1], value: m[2], blob: file, file, line: lineAt(files[file], m.index), color: colorLike(m[2]) });
      }
    }
  }
  return stableSort(out, (t) => `${t.blob}#${t.key}`);
}

export function collectDocs(files: FileMap): DocRecord[] {
  const out: DocRecord[] = [];
  for (const file of sortedKeys(files)) {
    if (!/\.(md|csv)$/.test(file)) continue;
    const text = TEXT(files[file]);
    const headings = [...text.matchAll(/^#{1,6}[ \t]+(.+?)\s*$/gm)].map((m) => m[1].trim());
    const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1].split("#")[0]).filter(Boolean);
    const todo = (text.match(/\b(?:TODO|FIXME|XXX)\b/g) || []).length;
    out.push({
      path: file,
      title: headings[0] || file.split("/").pop() || file,
      lines: text.split("\n").length,
      headings,
      todo,
      links: [...new Set(links)].sort(),
    });
  }
  return stableSort(out, (d) => d.path);
}

/** Spine/ludvig blob shape summary: top-level keys, tokens, surface ids. */
export function collectBlobs(files: FileMap, kind: "spine" | "ludvig"): BlobRecord[] {
  const out: BlobRecord[] = [];
  for (const file of sortedKeys(files)) {
    // Reference folders (design/reference/, research/design-reference/) hold
    // third-party theme samples with a non-JSON `codex-theme-v1:` envelope.
    // They are reference material, not blobs.
    if (/(^|\/)(design-)?reference\//.test(file)) continue;
    const inSpine = /(^|\/)spine(\/|\.|$)|(^|\/)design\//.test(file);
    const inLudvig = /(^|\/)ludvig(\/|\.|$)|theme[\w.-]*\.json$/.test(file);
    if (kind === "spine" ? !inSpine : !inLudvig) continue;
    const text = files[file];
    const record: BlobRecord = { path: file, format: file.endsWith(".json") ? "json" : /\.ya?ml$/.test(file) ? "yaml" : "text", keys: [], tokens: 0, surfaces: [] };
    if (record.format === "json") {
      try {
        const parsed = JSON.parse(text);
        record.keys = parsed && typeof parsed === "object" ? Object.keys(parsed).sort() : [];
      } catch (e) { record.parseError = String(e); }
    } else if (record.format === "yaml") {
      record.keys = [...new Set([...text.matchAll(/^([A-Za-z_][\w-]*):/gm)].map((m) => m[1]))].sort();
    }
    record.tokens = (text.match(/"--[\w-]+"|^\s*--[\w-]+:/gm) || []).length;
    record.surfaces = [...new Set([...text.matchAll(/\b(?:browser|workspace|service|registry)\.[\w.-]+/g)].map((m) => m[0]))].sort();
    out.push(record);
  }
  return stableSort(out, (b) => b.path);
}

export function collectTests(files: FileMap): TestRecord[] {
  const out: TestRecord[] = [];
  for (const file of sortedKeys(files)) {
    if (!/\.(test|spec)\.(ts|tsx|js)$/.test(file)) continue;
    const text = TEXT(files[file]);
    const suiteRe = /\b(?:describe|suite)\(\s*(['"`])(.+?)\1/g;
    const testRe = /\b(?:it|test)\(\s*(['"`])(.+?)\1/g;
    const suites: Array<{ name: string; start: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = suiteRe.exec(text))) {
      const start = m.index;
      const open = text.indexOf("{", m.index + m[0].length);
      let depth = 0, end = text.length;
      for (let i = open; i < text.length && open >= 0; i++) {
        if (text[i] === "{") depth++;
        else if (text[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
      }
      suites.push({ name: m[2], start, end });
    }
    testRe.lastIndex = 0;
    while ((m = testRe.exec(text))) {
      const suite = suites.find((s) => m!.index >= s.start && m!.index <= s.end);
      const name = m[2];
      out.push({ id: suite ? `${suite.name} > ${name}` : name, suite: suite?.name || file, name, file, line: lineAt(text, m.index) });
    }
  }
  return stableSort(out, (t) => `${t.id}@${t.file}`);
}

/** Explicit success statements from docs/runbook plus every deterministic test. */
export function collectSuccess(files: FileMap, tests: TestRecord[]): SuccessRecord[] {
  const out: SuccessRecord[] = [];
  const re = /(?:definition of success|acceptance criteria|success criteria|must always|shall always|do not|never)\s*:?\s*(.+)$/i;
  for (const file of sortedKeys(files)) {
    if (!/\.(md|csv)$/.test(file)) continue;
    const lines = TEXT(files[file]).split("\n");
    lines.forEach((line, i) => {
      const m = line.match(re);
      if (!m) return;
      const statement = m[0].replace(/^[-*>#\s]+/, "").trim().slice(0, 240);
      if (statement.length < 8) return;
      out.push({ id: `${file}:${i + 1}`, source: "doc", statement, file, line: i + 1 });
    });
  }
  for (const t of tests) {
    out.push({ id: `test:${t.file}:${t.line}`, source: "test", statement: t.id, file: t.file, line: t.line });
  }
  return stableSort(out, (s) => `${s.source}:${s.id}`);
}

function covered(text: string, ids: string[]): boolean {
  const lower = text.toLowerCase();
  return ids.some((id) => lower.includes(id.toLowerCase()));
}

export function buildTestMatrix(inventory: Inventory, testText: string, files: FileMap = {}): TestMatrixRow[] {
  const names = inventory.tests.map((t) => t.id);
  const codeText = sortedKeys(files)
    .filter((f) => /\.(ts|tsx|rs)$/.test(f) && !/\.(test|spec)\./.test(f))
    .map((f) => files[f]).join("\n");
  // A registry id with no occurrence in executable source is a plan, not a gap.
  const isPlanned = (id: string): boolean => !codeText.includes(id);
  // Rust unit tests live in a #[cfg(test)] module in the same file.
  const rustTestText = sortedKeys(files).filter((f) => f.endsWith(".rs")).map((f) => {
    const text = TEXT(files[f]);
    const start = text.indexOf("#[cfg(test)]");
    return start < 0 ? "" : text.slice(start);
  }).join("\n");
  const row = (r: Omit<TestMatrixRow, "status">, plannable = false): TestMatrixRow => ({
    ...r,
    status: r.covered ? "covered" : plannable && isPlanned(r.id) ? "planned" : "untested",
  });
  const rows: TestMatrixRow[] = [];
  for (const f of inventory.functions) {
    const localTests = f.language === "rust" ? rustTestText : "";
    rows.push(row({
      id: f.id,
      kind: "function",
      source: f.file,
      tests: names.filter((n) => covered(n, [f.name])),
      covered: covered(testText, [f.name]) || covered(localTests, [f.name]),
    }));
  }
  for (const f of inventory.features) rows.push(row({ id: f.id, kind: "feature", source: f.source, tests: names.filter((n) => covered(n, [f.id, f.title])), covered: covered(testText, [f.id, f.title]) }, true));
  for (const c of inventory.commands) rows.push(row({ id: c.id, kind: "command", source: c.source, tests: names.filter((n) => covered(n, [c.id])), covered: covered(testText, [c.id]) }, true));
  return stableSort(rows, (r) => `${r.kind}:${r.id}`).map((r) => ({ ...r, tests: [...new Set(r.tests)].sort() }));
}

export function buildInventory(files: FileMap, expectedDocs: string[] = []): Inventory {
  const tests = collectTests(files);
  const testText = sortedKeys(files).filter((f) => /\.(test|spec)\./.test(f)).map((f) => files[f]).join("\n");
  const features = collectFeatures(files);
  const functions = collectFunctions(files);
  const commands = collectCommands(files);
  const tokens = collectTokens(files);
  const docs = collectDocs(files);
  const spine = collectBlobs(files, "spine");
  const ludvig = collectBlobs(files, "ludvig");
  const missing = expectedDocs.filter((p) => !docs.some((d) => d.path.toLowerCase() === p.toLowerCase()));
  const gaps: GapRecord[] = missing.map((p) => ({ kind: "missing-doc", id: p, detail: `Expected document ${p} was not found` }));
  if (!spine.length) gaps.push({ kind: "missing-blob", id: "spine", detail: "No spine blobs found" });
  if (!ludvig.length) gaps.push({ kind: "missing-blob", id: "ludvig", detail: "No ludvig blobs found" });
  const sourceText = sortedKeys(files).filter((f) => /\.(ts|tsx|rs|css|html)$/.test(f) && !/\.(test|spec)\./.test(f)).map((f) => files[f]).join("\n");
  const ludvigPaths = new Set(ludvig.map((b) => b.path));
  for (const t of tokens) {
    if (ludvigPaths.has(t.blob) && !sourceText.includes(t.key)) {
      gaps.push({ kind: "unreferenced-token", id: t.key, detail: `${t.key} is not referenced by source` });
    }
  }
  const inventory: Inventory = {
    schema: 1,
    generator: "oujiji",
    project: "topos",
    functions,
    features: features.map((f) => ({ ...f, tests: tests.filter((t) => covered(t.id, [f.id, f.title])).map((t) => t.id) })),
    commands,
    tokens,
    docs,
    spine,
    ludvig,
    tests,
    definitionsOfSuccess: collectSuccess(files, tests),
    gaps: stableSort(gaps, (g) => `${g.kind}:${g.id}`),
    counts: {},
  };
  const matrix = buildTestMatrix(inventory, testText, files);
  inventory.counts = {
    functions: functions.length,
    features: features.length,
    commands: commands.length,
    tokens: tokens.length,
    docs: docs.length,
    spineBlobs: spine.length,
    ludvigBlobs: ludvig.length,
    tests: tests.length,
    successCriteria: inventory.definitionsOfSuccess.length,
    coverageGaps: matrix.filter((r) => r.status === "untested").length,
    planned: matrix.filter((r) => r.status === "planned").length,
    gaps: inventory.gaps.length,
  };
  return inventory;
}
