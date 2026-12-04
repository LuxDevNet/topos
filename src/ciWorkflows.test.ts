// CI workflow trigger contract tests (change.ci.triggers.1, test.ci.workflows.triggers).
// Deterministic only: the two workflow files are read as static text, in the way
// src/polish.w6.paint.test.ts reads src/App.css. No YAML dependency, no network,
// no clock, no random value.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");

const ANDROID = read(".github/workflows/android-apk.yml");
const RELEASE = read(".github/workflows/release.yml");

describe("ci workflow triggers", () => {
  it("test.ci.workflows.triggers: android-apk push branches include main and not the deleted branch", () => {
    // The `on:` block ends at the first top-level key after it (`jobs:`).
    const triggerBlock = ANDROID.split(/\r?\njobs:/)[0];
    expect(triggerBlock).toContain("push:");
    // The push.branches list is `main` alone: no deleted branch survives beside it.
    expect(triggerBlock).toMatch(/push:\s*\r?\n\s*branches:\s*\r?\n\s*-\s*"?main"?\s*(\r?\n|$)/);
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
