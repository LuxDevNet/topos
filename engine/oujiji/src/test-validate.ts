// Test validator: proves declared outcomes and inspects every test for quality.
// Pure over a FileMap; no fs, clock, network, random or environment access.
import * as ts from "typescript";
import type { FileMap } from "./types.ts";
import { sortedKeys } from "./files.ts";
import { PROBES, type OutcomeProbe } from "./probes.ts";

export interface TestQuality {
  file: string;
  title: string;
  mode: "run" | "skip" | "only" | "todo";
  assertive: boolean;
  deterministic: boolean;
  reasons: string[];
}

export interface ProbeResult {
  id: string;
  desired: string;
  tests: string[];
  linked: boolean;
  passed: boolean;
  expected: unknown;
  actual: unknown;
}

export interface TestValidationReport {
  schema: 1;
  generator: "test-validator";
  ok: boolean;
  counts: {
    tests: number;
    enabled: number;
    invalid: number;
    probes: number;
    passed: number;
    failed: number;
    unlinkedProbes: number;
    unlinkedTests: number;
  };
  probes: ProbeResult[];
  invalid: TestQuality[];
  unlinkedProbes: string[];
  unlinkedTests: Array<{ file: string; title: string }>;
}

const TEST_FILE = /\.(test|spec)\.tsx?$/;
const FORBIDDEN_CALLS = new Set(["Date.now", "Math.random", "fetch", "setTimeout", "setInterval"]);

function callKind(node: ts.CallExpression): { name: string; mode: TestQuality["mode"] } | undefined {
  const callee = node.expression;
  let name: string | undefined;
  if (ts.isIdentifier(callee)) name = callee.text;
  else if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
    name = `${callee.expression.text}.${callee.name.text}`;
  }
  if (!name) return undefined;
  const known = ["it", "test", "xit", "fit", "it.skip", "test.skip", "it.only", "test.only", "it.todo", "test.todo"];
  if (!known.includes(name)) return undefined;
  const mode: TestQuality["mode"] = name.endsWith(".todo") ? "todo"
    : name.endsWith(".skip") || name === "xit" ? "skip"
      : name.endsWith(".only") || name === "fit" ? "only"
        : "run";
  return { name, mode };
}

function titleOf(node: ts.CallExpression, source: ts.SourceFile): string | undefined {
  const arg = node.arguments[0];
  if (!arg) return undefined;
  if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) return arg.text;
  return arg.getText(source).replace(/^['"`]|['"`]$/g, "");
}

function calleeName(expr: ts.Expression): string | undefined {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression)) {
    return `${expr.expression.text}.${expr.name.text}`;
  }
  return undefined;
}

/** AST calls only: an `expect(` inside a fixture string is not an assertion. */
function hasAssertion(body: ts.Node): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression);
      if (name === "expect" || name === "assert" || name?.startsWith("assert.")) {
        found = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return found;
}

/** AST calls/new only: forbidden text inside a fixture string is not a use. */
function findForbidden(body: ts.Node): string | undefined {
  let hit: string | undefined;
  const visit = (node: ts.Node): void => {
    if (hit) return;
    if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression);
      if (name && FORBIDDEN_CALLS.has(name)) {
        hit = `${name}()`;
        return;
      }
    }
    if (
      ts.isNewExpression(node) && ts.isIdentifier(node.expression)
      && node.expression.text === "Date" && (node.arguments?.length ?? 0) === 0
    ) {
      hit = "new Date()";
      return;
    }
    if (ts.isPropertyAccessExpression(node) && calleeName(node) === "process.env") {
      hit = "process.env";
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return hit;
}

/** AST-based so test-like strings inside fixtures are not mistaken for tests. */
export function collectTestQuality(files: FileMap): TestQuality[] {
  const out: TestQuality[] = [];
  for (const path of sortedKeys(files)) {
    if (!TEST_FILE.test(path)) continue;
    const text = files[path];
    const source = ts.createSourceFile(
      path,
      text,
      ts.ScriptTarget.Latest,
      true,
      path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const kind = callKind(node);
        const title = kind ? titleOf(node, source) : undefined;
        if (kind && title) {
          const body = node.arguments[1];
          const assertive = body ? hasAssertion(body) : false;
          const forbidden = body ? findForbidden(body) : undefined;
          const deterministic = forbidden === undefined;
          const reasons: string[] = [];
          if (kind.mode !== "run") reasons.push(`not enabled: ${kind.name}`);
          if (!assertive) reasons.push("no assertion");
          if (forbidden) reasons.push(`non-deterministic: ${forbidden}`);
          out.push({ file: path, title, mode: kind.mode, assertive, deterministic, reasons });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return out.sort((a, b) => {
    const key = (t: TestQuality) => `${t.file}:${t.title}`;
    return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
  });
}

const canonical = (value: unknown): string => {
  try { return JSON.stringify(value) ?? "undefined"; } catch { return "unserializable"; }
};

export function validateTestSuite(files: FileMap, probes: OutcomeProbe[] = PROBES): TestValidationReport {
  const tests = collectTestQuality(files);
  const enabled = new Set(tests.filter((t) => t.mode === "run").map((t) => t.title));
  const invalid = tests.filter((t) => t.reasons.length > 0);

  const results: ProbeResult[] = probes.map((probe) => {
    let actual: unknown;
    try {
      actual = probe.run();
    } catch (error) {
      actual = `error: ${(error as Error).message}`;
    }
    return {
      id: probe.id,
      desired: probe.desired,
      tests: [...probe.tests],
      linked: probe.tests.some((title) => enabled.has(title)),
      passed: canonical(actual) === canonical(probe.expected),
      expected: probe.expected,
      actual,
    };
  }).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const linkedTitles = new Set(probes.flatMap((p) => p.tests));
  const unlinkedProbes = results.filter((r) => !r.linked).map((r) => r.id);
  const unlinkedTests = tests
    .filter((t) => t.mode === "run" && !linkedTitles.has(t.title))
    .map((t) => ({ file: t.file, title: t.title }));

  const failed = results.filter((r) => !r.passed).length;
  return {
    schema: 1,
    generator: "test-validator",
    ok: failed === 0 && invalid.length === 0 && unlinkedProbes.length === 0,
    counts: {
      tests: tests.length,
      enabled: enabled.size,
      invalid: invalid.length,
      probes: results.length,
      passed: results.length - failed,
      failed,
      unlinkedProbes: unlinkedProbes.length,
      unlinkedTests: unlinkedTests.length,
    },
    probes: results,
    invalid,
    unlinkedProbes,
    unlinkedTests,
  };
}
