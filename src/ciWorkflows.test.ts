// CI workflow trigger contract tests (change.ci.triggers.1, test.ci.workflows.triggers).
// Deterministic only: the two workflow files are read as static text, with no YAML
// dependency, no network, no clock and no random value.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The repository root is the parent of this file's `src/` directory. Deriving it from
// the test file's own location keeps the test independent of the working directory.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

const ANDROID = read(".github/workflows/android-apk.yml");
const RELEASE = read(".github/workflows/release.yml");

const indentOf = (line: string) => line.match(/^\s*/)![0].length;

/** The lines that belong to a `key:` line: every following line indented deeper
 * than the key, up to the first line that is not. Text only, so no YAML parser. */
function blockAfter(text: string, key: string): string {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((line) => line.trim() === key);
  if (at < 0) throw new Error(`no ${key} line found`);
  const body: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (line.trim() !== "" && indentOf(line) <= indentOf(lines[at])) break;
    body.push(line);
  }
  return body.join("\n");
}

/** The values of the `- item` lines in a block, with surrounding quotes removed. */
function listItems(block: string): string[] {
  return block.split("\n").flatMap((line) => {
    const match = /^\s*-\s*(.+?)\s*$/.exec(line);
    if (!match) return [];
    return [match[1].replace(/^(["'])(.*)\1$/, "$2")];
  });
}

describe("ci workflow triggers", () => {
  it("test.ci.workflows.triggers: android-apk push branches include main and not the deleted branch", () => {
    // The `on:` block ends at the first top-level key after it (`jobs:`).
    const triggerBlock = ANDROID.split(/\r?\njobs:/)[0];
    // The push.branches list holds `main` and no other branch, so the deleted
    // cursor/android-apk-06d9 branch is no longer a push target.
    const pushBlock = blockAfter(triggerBlock, "push:");
    const branches = listItems(blockAfter(pushBlock, "branches:"));
    expect(branches, "push.branches holds main and no other branch").toEqual(["main"]);
    expect(ANDROID).not.toContain("cursor/android-apk-06d9");
    // The other two triggers stay as they were.
    expect(triggerBlock).toMatch(/^\s*pull_request:\s*$/m);
    expect(triggerBlock).toMatch(/^\s*workflow_dispatch:\s*$/m);
  });

  it("test.ci.workflows.triggers: release build job runs on ${{ matrix.platform }}", () => {
    // The build job is the block from `  build:` up to the next top-level key (`  release:`).
    const buildJob = RELEASE.split(/\r?\n  release:/)[0].split(/\r?\n  build:/)[1];
    expect(buildJob).toBeDefined();
    expect(buildJob).toContain("runs-on: ${{ matrix.platform }}");
    expect(buildJob).not.toContain("runs-on: boat");
    expect(RELEASE).not.toContain("# was:");
    // The matrix still defines the platform value the runner label comes from.
    expect(buildJob).toMatch(/platform:\s*(windows-latest|ubuntu-22\.04)/);
  });
});
