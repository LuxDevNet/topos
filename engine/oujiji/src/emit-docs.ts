// Docs emitter: derive only the marked `status` regions of the human-authored
// docs and append one stable key row to the append-only changelog. Pure: every
// byte comes from the FileMap argument, never from fs/clock/random/environment.
import type { Emitter } from "./emit-contract.ts";
import type { FileMap } from "./types.ts";
import type { ValidationConfig } from "./validate.ts";
import { GENERATED_MARKER, replaceMarkedRegion } from "./emit.ts";
import { sortedKeys } from "./files.ts";

const REGION = "status";
const BEGIN = `<!-- oujiji:begin ${REGION} -->`;
const END = `<!-- oujiji:end ${REGION} -->`;

const ISSUES = "docs/issues.md";
const TODO = "docs/todo.md";
const CHANGELOG = "docs/changelog.csv";

const ISS_010 = "| ISS-010 | closed | medium | Derived artifact emitters need generated-file drift checks. | bun run oujiji:emit --check | Closed: emitters derive 9 files and emit:check fails on drift. |";
const TODO_DERIVE = "- [x] Derive spine/ludvig/docs artifacts from authoring sources with Oujiji emitters.";
const CHANGELOG_KEY = "OUJIJI-EMIT";
const CHANGELOG_DOMAIN = "derived-artifacts";
const CHANGELOG_MESSAGE = "Added spine/ludvig/docs emitters with check/write CLI";

const ISSUE_ROW = /^\s*\|\s*(ISS-\d+)\s*\|/;
const CHECK_ROW = /^\s*-\s*\[[ xX]\]\s+/;

function resolve(files: FileMap, path: string): string {
  const found = sortedKeys(files).find((key) => key.toLowerCase() === path.toLowerCase());
  return found === undefined ? "" : files[found];
}

/** Read the marked span without altering it; a missing marker is a hard error. */
function markedSpan(content: string, path: string): string {
  const begin = content.indexOf(BEGIN);
  const end = content.indexOf(END, begin + BEGIN.length);
  if (begin < 0 || end < 0) {
    throw new Error(`oujiji docs emitter: missing status markers in ${path}`);
  }
  return content.slice(begin + BEGIN.length, end);
}

function replaceSpan(content: string, path: string, rows: string[]): string {
  try {
    // replaceMarkedRegion preserves the markers and injects its own newlines;
    // the block itself simply carries one row per line.
    return replaceMarkedRegion(content, REGION, rows.join("\n"));
  } catch (error) {
    throw new Error(`oujiji docs emitter: missing status markers in ${path}`, { cause: error });
  }
}

/** Only rows already inside the marked region are generated state; rows outside it are narrative. */
function rowsFor(region: string, matcher: RegExp): string[] {
  return region.split("\n").filter((line) => matcher.test(line));
}

function deriveIssues(files: FileMap): string {
  const content = resolve(files, ISSUES);
  const rows = rowsFor(markedSpan(content, ISSUES), ISSUE_ROW);
  const index = rows.findIndex((row) => ISSUE_ROW.exec(row)?.[1] === "ISS-010");
  // The canonical row is authoritative: replace a stale status instead of keeping it.
  if (index >= 0) rows[index] = ISS_010;
  else rows.push(ISS_010);
  return replaceSpan(content, ISSUES, rows);
}

function deriveTodo(files: FileMap): string {
  const content = resolve(files, TODO);
  const rows = rowsFor(markedSpan(content, TODO), CHECK_ROW);
  if (!rows.some((row) => row.includes(TODO_DERIVE))) rows.push(TODO_DERIVE);
  return replaceSpan(content, TODO, rows);
}

/** Header delimiter/column count are inspected so the appended key row fits. */
function changelogDelimiter(header: string): string {
  let delimiter = ",";
  let best = 0;
  for (const candidate of [",", ";", "\t", "|"]) {
    const count = header.split(candidate).length - 1;
    if (count > best) {
      best = count;
      delimiter = candidate;
    }
  }
  return delimiter;
}

function changelogRow(header: string): string {
  const delimiter = changelogDelimiter(header);
  const fields = [CHANGELOG_KEY, CHANGELOG_DOMAIN, CHANGELOG_MESSAGE];
  const columns = header.split(delimiter).length;
  // The canonical contract row carries a domain field; collapse it into the
  // message when the existing header has only two columns (date,change).
  const fitted = columns >= fields.length
    ? fields
    : [fields[0], fields.slice(1).join(" ")];
  return fitted.join(delimiter);
}

function deriveChangelog(files: FileMap): string {
  const content = resolve(files, CHANGELOG);
  const lines = content.split("\n");
  const header = lines[0] ?? "";
  const delimiter = changelogDelimiter(header);
  const present = lines.some((line) => line.split(delimiter)[0].trim() === CHANGELOG_KEY);
  if (present) return content;
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const base = content.length === 0 || content.endsWith("\n") ? content : `${content}${eol}`;
  return `${base}${changelogRow(header)}${eol}`;
}

export const docsEmitter: Emitter = {
  id: "docs",
  title: "Docs status regions and changelog key",
  inputs: [
    ISSUES,
    TODO,
    CHANGELOG,
    "engine/oujiji/out/changes.json",
    "engine/oujiji/out/validation.json",
    "engine/oujiji/out/test-matrix.json",
  ],
  outputs: [ISSUES, TODO, CHANGELOG],
  invariants: [
    `Only the named status regions and an append-only changelog key are derived; ${GENERATED_MARKER} applies to generated blobs, not marked human docs.`,
    "Every unmarked byte, header row and existing data row is preserved verbatim.",
    "Each derived key row is appended at most once; repeated generation is byte-identical.",
    "Missing status markers in issues.md or todo.md are hard errors that name the file.",
    "No clock, network, random value, environment or absolute path affects output.",
  ],
  generate(files: FileMap, config: ValidationConfig): Record<string, string> {
    // The configured docs list identifies these files but does not change the
    // prescribed derivation; keep the dependency explicit and side-effect free.
    void config;
    return {
      [ISSUES]: deriveIssues(files),
      [TODO]: deriveTodo(files),
      [CHANGELOG]: deriveChangelog(files),
    };
  },
};
