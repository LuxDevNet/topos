// Deterministic repository reader. Paths are POSIX-style and always sorted.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { FileMap } from "./types";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "target", "releases", ".vscode", "out"]);
const TEXT_EXT = new Set([".ts", ".tsx", ".rs", ".json", ".yaml", ".yml", ".md", ".csv", ".html", ".js", ".css"]);

/** Sibling repositories nested in this tree are inventoried by their own engine, not Topos. */
const SEPARATE_REPOS = ["extensions/kumo"];

export function toPosix(p: string): string {
  return p.split(sep).join("/");
}

/** True when a repo-relative path belongs to a separate nested repository. */
export function isSeparateRepo(path: string): boolean {
  return SEPARATE_REPOS.some((repo) => path === repo || path.startsWith(`${repo}/`));
}

export function isTextFile(path: string): boolean {
  const dot = path.lastIndexOf(".");
  return dot >= 0 && TEXT_EXT.has(path.slice(dot).toLowerCase());
}

/** Read every text file below root, excluding generated/vendor directories. */
export function readRepo(root: string): FileMap {
  const out: FileMap = {};
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir).sort()) {
      const full = join(dir, entry);
      const stat = statSync(full);
      const rel = toPosix(relative(root, full));
      if (stat.isDirectory()) {
        if (!SKIP_DIRS.has(entry) && !isSeparateRepo(rel)) walk(full);
      } else if (stat.isFile() && isTextFile(rel)) {
        // Generated baselines are outputs, not repository inputs.
        if (rel === "engine/oujiji/baseline.json") continue;
        out[rel] = readFileSync(full, "utf8").replace(/^\uFEFF/, "");
      }
    }
  };
  walk(root);
  return out;
}

export function sortedKeys<T>(map: Record<string, T>): string[] {
  return Object.keys(map).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
