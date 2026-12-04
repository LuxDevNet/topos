// CI workflow trigger and runner contract tests (change.ci.triggers.1 and
// change.ci.runnerrestore.1, test.ci.workflows.triggers).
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

  it("test.ci.workflows.triggers: release build job runs on boat", () => {
    // The build job is the block from `  build:` up to the next top-level key (`  release:`).
    const buildJob = RELEASE.split(/\r?\n  release:/)[0].split(/\r?\n  build:/)[1];
    expect(buildJob).toBeDefined();
    // The repository owner set the build job's runner to `boat` on purpose (commit cd95f28).
    // change.ci.triggers.1 replaced it with the matrix runners; change.ci.runnerrestore.1
    // restored it. The label is read up to the end of the line or to a trailing comment.
    const runnerLines = buildJob.split(/\r?\n/).filter((line) => /^\s*runs-on:/.test(line));
    expect(runnerLines, "the build job names exactly one runner").toHaveLength(1);
    expect(runnerLines[0]).toMatch(/^\s*runs-on:\s*boat\s*(#.*)?$/);
    // The matrix runners are no longer the build job's runner.
    expect(runnerLines[0]).not.toMatch(/^\s*runs-on:\s*\$\{\{/);
    // The publish job keeps its own runner.
    const publishJob = RELEASE.split(/\r?\n  release:/)[1];
    expect(publishJob).toContain("runs-on: ubuntu-latest");
  });

  it("test.ci.workflows.triggers: matrix.platform is still defined in the include list", () => {
    // The build job is the block from `  build:` up to the next top-level key (`  release:`).
    const buildJob = RELEASE.split(/\r?\n  release:/)[0].split(/\r?\n  build:/)[1];
    expect(buildJob).toBeDefined();
    // The runner no longer comes from the matrix, but the step that installs Linux
    // dependencies still keys on `matrix.platform`, so the include list must keep it.
    const includeList = blockAfter(buildJob, "include:");
    expect(includeList).toMatch(/platform:\s*ubuntu-22\.04/);
    expect(includeList).toMatch(/platform:\s*windows-latest/);
    expect(buildJob).toMatch(/if:\s*matrix\.platform\s*==\s*'ubuntu-22\.04'/);
  });
});
