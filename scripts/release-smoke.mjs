#!/usr/bin/env node
/**
 * Release smoke evidence for the browser shell.
 *
 * This is intentionally outside the deterministic Vitest suite: it launches a
 * headless Edge instance, drives the real built shell, and records measured
 * geometry and surface transitions. Run it against `npm run dev` (or a preview
 * server) and keep the JSON report with the release.
 *
 * Every selector this script uses is listed in `selectors` in the report and
 * names a class, label or attribute that exists in the current source.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const DEFAULT_REPORT = "docs/release/smoke-2026-12-04.json";
const DEFAULT_SCREENSHOT = "docs/release/smoke-2026-12-04-canvas.png";
// Evidence from an earlier release is history. This runner never rewrites it.
const RETIRED_EVIDENCE = ["docs/release/smoke-0.4.0.json", "docs/release/smoke-0.4.0-canvas.png"].map((path) => resolve(path));

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const url = value("--url", "http://localhost:1420/");
const reportRelative = value("--report", DEFAULT_REPORT);
const screenshotRelative = value("--screenshot", DEFAULT_SCREENSHOT);
const reportPath = resolve(reportRelative);
const screenshotPath = resolve(screenshotRelative);
const checkOnly = args.includes("--check");
const edge = value(
  "--edge",
  process.env.EDGE_PATH
    || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
);
if (!existsSync(edge)) {
  console.error(`release-smoke: Edge not found at ${edge}; pass --edge <path> or EDGE_PATH`);
  process.exit(2);
}
if (!checkOnly && RETIRED_EVIDENCE.includes(reportPath)) {
  console.error(`release-smoke: ${reportRelative} is retired evidence; pass --report <path>`);
  process.exit(2);
}
if (!checkOnly && RETIRED_EVIDENCE.includes(screenshotPath)) {
  console.error(`release-smoke: ${screenshotRelative} is retired evidence; pass --screenshot <path>`);
  process.exit(2);
}

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await sleep(100);
  }
  throw new Error(`release-smoke: ${url} did not respond`);
}

await waitForServer();

const port = 9342;
const profile = resolve(
  process.env.TEMP || "/tmp",
  `topos-release-smoke-${process.pid}`,
);
// Extensions are off: the shipped shell runs in a Tauri webview with no browser
// extensions, and an extension content script is not the app under test.
const launchFlags = [
  "--headless=new",
  "--disable-gpu",
  "--disable-extensions",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "--window-size=1440,1100",
  "--hide-scrollbars",
  "about:blank",
];
const child = spawn(edge, launchFlags, { stdio: "ignore" });

async function getJson(path) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}${path}`);
      if (response.ok) return await response.json();
    } catch {}
    await sleep(150);
  }
  throw new Error("release-smoke: CDP did not start");
}

const page = (await getJson("/json/list")).find((target) => target.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolveOpen, rejectOpen) => {
  ws.onopen = resolveOpen;
  ws.onerror = rejectOpen;
});

let callId = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const entry = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(JSON.stringify(message.error)));
    else entry.resolve(message.result);
  } else if (message.method === "Runtime.exceptionThrown") {
    const detail = message.params.exceptionDetails || {};
    errors.push([detail.text, detail.exception?.description, detail.url, detail.lineNumber].filter(Boolean).join(" "));
  } else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
    errors.push(message.params.args?.map((arg) => arg.value || arg.description || "").join(" "));
  }
};

const send = (method, params = {}) => {
  const id = ++callId;
  return new Promise((resolveSend, rejectSend) => {
    pending.set(id, { resolve: resolveSend, reject: rejectSend });
    ws.send(JSON.stringify({ id, method, params }));
  });
};
const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  return result.result.value;
};
// Clicks the first element in `scope` whose trimmed text or aria-label is `text`.
const clickMatching = (scope, text, by) => evaluate(`(() => {
  const b = [...document.querySelectorAll(${JSON.stringify(scope)})].find((x) => ${by === "label" ? "x.getAttribute('aria-label')" : "x.textContent.trim()"} === ${JSON.stringify(text)});
  if (!b) return false;
  b.click();
  return true;
})()`);

await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url });
await sleep(1600);

const result = {
  schema: 2,
  capturedAt: new Date().toISOString(),
  url,
  edge,
  title: await evaluate("document.title"),
  ribbon: await evaluate(`[...document.querySelectorAll('.workspace-ribbon button')].map((b) => b.getAttribute('aria-label'))`),
};

const bar = await evaluate(`(() => { const r = document.querySelector('.bottombar').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
result.barClosedHeight = bar.h;
await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: bar.x + bar.w / 2, y: bar.y + bar.h / 2 });
await sleep(500);
result.barHoverHeight = await evaluate("document.querySelector('.bottombar').getBoundingClientRect().height");
await evaluate(`document.querySelector('[aria-label="Expand bottom bar"]').click()`);
await sleep(500);
result.barPinned = await evaluate(`(() => { const el = document.querySelector('.bottombar'); return { pinned: el.classList.contains('pinned'), height: el.getBoundingClientRect().height }; })()`);

const clickRibbon = async (label) => {
  const clicked = await clickMatching(".workspace-ribbon button", label, "label");
  await sleep(300);
  return clicked;
};

const expectedSurfaces = {
  Downloads: "browser.viewport",
  Notes: "workspace.notes",
  Canvas: "workspace.canvas",
  Code: "workspace.code",
  Agent: "service.agent_host",
  Brain: "service.memory",
  Settings: "service.policy",
  Design: "service.design",
  Extensions: "registry.tools",
};
result.surfaceChecks = {};
for (const [label, expected] of Object.entries(expectedSurfaces)) {
  const clicked = await clickRibbon(label);
  result.surfaceChecks[label] = {
    clicked,
    expected,
    active: await evaluate("document.querySelector('.ws-tab.active')?.getAttribute('data-tab') || ''"),
    panel: await evaluate(`({
      open: !!document.querySelector('.sidepanel'),
      label: document.querySelector('.sp-head span')?.textContent || '',
    })`),
  };
}

await clickRibbon("Canvas");

// The node palette starts closed and is opened through its own toggle.
const paletteToggle = '.canvas-left-tab[aria-label="Toggle node palette"]';
const paletteOpenedThroughToggle = (await evaluate(`${JSON.stringify(paletteToggle)} && document.querySelector(${JSON.stringify(paletteToggle)}).getAttribute('aria-expanded')`) !== "true")
  ? await clickMatching(".canvas-left-tab", "Toggle node palette", "label")
  : false;
if (paletteOpenedThroughToggle) await sleep(400);
const paletteOpen = await evaluate("!!document.querySelector('.canvas-palette.open')");

let addedCount = 0;
for (let index = 0; index < 3; index += 1) {
  const added = await evaluate(`(() => { const add = document.querySelector('.palette-node.kind-note'); if (!add) return false; add.click(); return true; })()`);
  if (added) addedCount += 1;
  await sleep(150);
}

// The canvas tools can sit in a "tab" or "collapsed" state that renders no buttons.
const controlsTabClicked = await clickMatching(".canvas-controls-tab", "Show canvas controls", "label");
if (controlsTabClicked) await sleep(400);
const controlsExpanded = await clickMatching(".canvas-controls button", "Expand canvas controls", "label");
if (controlsExpanded) await sleep(400);
const controlsState = await evaluate("document.querySelector('.canvas-controls')?.getAttribute('data-state') || ''");
const canvasJson = await clickMatching(".canvas-controls .rf-toolbar-btn", "JSON", "text");
await sleep(250);
const canvasIds = await evaluate(`[...document.querySelectorAll('.node')].map((node) => node.getAttribute('data-node-id')).filter(Boolean)`);
const graphText = await evaluate("document.querySelector('.canvas-json')?.textContent || ''");
// The Node JSON tab is disabled until a node is selected; adding a node selects it.
const nodeTabEnabled = await evaluate(`(() => {
  const tab = [...document.querySelectorAll('.canvas-json-tabs button')].find((b) => b.textContent.trim() === 'Node JSON');
  return !!tab && !tab.disabled;
})()`);
await clickMatching(".canvas-json-tabs button", "Node JSON", "text");
await sleep(250);
const nodeText = await evaluate("document.querySelector('.canvas-json')?.textContent || ''");
let graphData = {};
let nodeData = {};
try { graphData = JSON.parse(graphText); } catch {}
try { nodeData = JSON.parse(nodeText); } catch {}
result.canvas = {
  paletteOpenedThroughToggle,
  paletteOpen,
  addedCount,
  idCount: canvasIds.length,
  uniqueIds: new Set(canvasIds).size === canvasIds.length,
  controlsTabClicked,
  controlsExpanded,
  json: canvasJson,
  graph: {
    hasNodes: graphText.includes('"nodes"'),
    hasEdges: graphText.includes('"edges"'),
    nodeCount: Array.isArray(graphData.nodes) ? graphData.nodes.length : 0,
  },
  node: {
    tabEnabled: nodeTabEnabled,
    hasKind: nodeText.includes('"kind"'),
    hasEdges: nodeText.includes('"edges"'),
    kind: typeof nodeData.kind === "string" ? nodeData.kind : "",
  },
  template: await evaluate(`({
    controlsState: document.querySelector('.canvas-controls')?.getAttribute('data-state') || '',
    controls: !!document.querySelector('.canvas-controls'),
    minimap: !!document.querySelector('.minimap'),
    title: !!document.querySelector('.node-title'),
    desc: !!document.querySelector('.node-desc'),
    accent: !!document.querySelector('.node-accent'),
    edges: document.querySelectorAll('.edge-path').length,
    styleSaved: !!localStorage.getItem('topos.canvas.style.v1'),
  })`),
};
// Chrome that the polish waves changed, observed while a work surface is active.
// These are observations, not verdict-bearing assertions.
result.mergedChrome = await evaluate(`({
  onSurface: document.querySelector('.ws-tab.active')?.getAttribute('data-tab') || '',
  pageTools: !!document.querySelector('.page-tools[role="toolbar"]'),
  bookmarksBarOnWorkSurface: !!document.querySelector('.bookmarks-bar'),
  providerSelectInAddressBar: !!document.querySelector('.omnibox select'),
})`);

const canvasShot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
if (!checkOnly) writeFileSync(screenshotPath, Buffer.from(canvasShot.data, "base64"));
result.screenshots = { canvas: screenshotRelative };

await evaluate(`(() => { const b = [...document.querySelectorAll('.bb-peek button')].find((x) => x.getAttribute('aria-label') === 'History'); b?.click(); })()`);
await sleep(300);
result.bottomHistory = await evaluate(`({ active: document.querySelector('.ws-tab.active')?.getAttribute('data-tab') || '', visible: !!document.querySelector('.history') })`);

await evaluate(`document.querySelector('.title-brand')?.click()`);
await sleep(300);
result.homeInput = await evaluate(`!!document.querySelector('.nt-omni input[aria-label="Home search"]')`);
await evaluate(`(() => {
  window.__TAURI_INTERNALS__ = window.__TAURI_INTERNALS__ || {};
  window.__TAURI_INTERNALS__.invoke = async (cmd) => cmd === 'web_search'
    ? [{ title: 'Smoke result', url: 'https://example.com/smoke', content: 'ok', engine: 'duckduckgo' }]
    : null;
  const input = document.querySelector('.nt-omni input[aria-label="Home search"]');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'release smoke');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
})()`);
await sleep(900);
result.search = await evaluate(`({
  active: document.querySelector('.ws-tab.active')?.getAttribute('data-tab') || '',
  layout: document.querySelector('.results [data-layout]')?.getAttribute('data-layout') || '',
  results: [...document.querySelectorAll('.result a')].map((a) => a.textContent),
  error: document.querySelector('.search-error')?.textContent || '',
})`);
result.rawErrors = [...errors];
// Favicon and network noise is listed, never hidden.
result.ignoredErrors = errors.filter((error) => /favicon|ERR_/i.test(error));
result.errors = errors.filter((error) => !/favicon|ERR_/i.test(error));

const checks = [];
const check = (id, text, pass, message) => checks.push({ id, text, pass: !!pass, message });

check("title", "document.title is topos", result.title === "topos", `title ${result.title}`);
check("bar-closed", "the closed bottom bar is 28px tall", result.barClosedHeight === 28, `closed bar ${result.barClosedHeight}`);
check("bar-hover", "hovering the bottom bar keeps it at 28px", result.barHoverHeight === 28, `hover bar ${result.barHoverHeight}`);
check("bar-pinned", "the explicit open pins the bottom bar above 28px", result.barPinned.pinned && result.barPinned.height > 28, "explicit open did not pin");
for (const [label, expected] of Object.entries(expectedSurfaces)) {
  const surface = result.surfaceChecks[label];
  check(`surface-${label}`, `the ribbon button ${label} opens ${expected}`, surface.clicked && surface.active === expected, `surface ${label}: ${surface.active} != ${expected}`);
  if (label === "Downloads") {
    check("downloads-panel", "Downloads opens the side panel labelled Downloads", surface.panel.open && surface.panel.label === "Downloads", `Downloads panel: ${JSON.stringify(surface.panel)}`);
  }
}
check("canvas-palette", "the node palette opens through its toggle", result.canvas.paletteOpen, "canvas palette did not open");
check("canvas-add", "clicking the note palette node three times adds three nodes", result.canvas.addedCount === 3, `canvas added ${result.canvas.addedCount}/3`);
check("canvas-ids", "canvas node ids are unique", result.canvas.uniqueIds, "canvas ids are not unique");
check("canvas-graph", "Graph JSON carries nodes and edges", result.canvas.graph.hasNodes && result.canvas.graph.hasEdges, "graph JSON missing");
check("canvas-node", "Node JSON carries a kind and no edges", result.canvas.node.tabEnabled && result.canvas.node.hasKind && !result.canvas.node.hasEdges, "node JSON missing");
check("canvas-controls", ".canvas-controls renders on the canvas", result.canvas.template.controls, `canvas template chrome missing: ${JSON.stringify(result.canvas.template)}`);
check("canvas-minimap", ".minimap renders on the canvas", result.canvas.template.minimap, `canvas template chrome missing: ${JSON.stringify(result.canvas.template)}`);
check("canvas-node-chrome", "the node title, description and accent render", result.canvas.template.title && result.canvas.template.desc && result.canvas.template.accent, "canvas template node chrome missing");
check("canvas-edges", "at least one edge path renders", result.canvas.template.edges >= 1, "canvas template edges missing");
check("history", "History opens browser.history and the history view is visible", result.bottomHistory.active === "browser.history" && result.bottomHistory.visible, "history did not open");
check("home-input", "the home search input is present", result.homeInput, "home input missing");
check("search", "the home search renders the mocked result on browser.search", result.search.active === "browser.search" && result.search.results.includes("Smoke result"), "search did not render");
check("console", "the page raises no unexpected console error", result.errors.length === 0, `unexpected console errors: ${result.errors.join("; ")}`);

const failures = checks.filter((entry) => !entry.pass).map((entry) => entry.message);
result.assertions = checks.map(({ id, text, pass }) => ({ id, text, pass }));

// An assertion may leave the script only with the reason its target went away.
result.removedAssertions = [
  {
    assertion: "toolbar: !!document.querySelector('.canvas-toolbar'), one term of 'canvas template chrome missing' in the 0.4.0 script",
    selector: ".canvas-toolbar",
    reason: "Canvas.tsx no longer renders a .canvas-toolbar element. Commit 4de5894 (Consolidate canvas chrome) replaced the floating toolbar with the .canvas-controls strip, which carries the Run, Add node and JSON buttons. That commit is outside the eight polish waves and no change.polish.w* contract names this removal, so no wave contract is cited.",
    removedBy: "4de5894",
    waveContract: null,
    successor: "canvas-controls",
    evidence: 'git log --oneline -S"canvas-toolbar" -- src/modules/Canvas.tsx',
  },
];

result.selectors = {
  ribbonButton: ".workspace-ribbon button",
  activeTab: ".ws-tab.active[data-tab]",
  bottomBar: ".bottombar",
  expandBottomBar: '[aria-label="Expand bottom bar"]',
  sidePanel: ".sidepanel",
  sidePanelLabel: ".sp-head span",
  paletteToggle: '.canvas-left-tab[aria-label="Toggle node palette"]',
  nodePalette: ".canvas-palette.open",
  notePaletteNode: ".palette-node.kind-note",
  canvasControlsTab: '.canvas-controls-tab[aria-label="Show canvas controls"]',
  canvasControls: ".canvas-controls[data-state]",
  canvasJsonButton: ".canvas-controls .rf-toolbar-btn",
  canvasNode: ".node[data-node-id]",
  canvasJson: ".canvas-json",
  canvasJsonTabs: ".canvas-json-tabs button",
  canvasMinimap: ".minimap",
  nodeTitle: ".node-title",
  nodeDesc: ".node-desc",
  nodeAccent: ".node-accent",
  canvasEdge: ".edge-path",
  canvasStyle: "localStorage topos.canvas.style.v1",
  historyButton: '.bb-peek button[aria-label="History"]',
  historyView: ".history",
  homeBrand: ".title-brand",
  homeSearch: '.nt-omni input[aria-label="Home search"]',
  searchResult: ".result a",
  searchError: ".search-error",
};

result.boundaries = [
  "The preview has no Tauri backend: window controls, the native webview, file dialogs and every other Rust command are not exercised.",
  "Search results come from a mocked window.__TAURI_INTERNALS__.invoke that answers web_search with one fixed row. No live provider and no network is contacted.",
  "Every run starts from a fresh temporary Edge profile, so nothing is restored from a real user workspace.",
  "Edge runs headless with extensions disabled. Favicon and ERR_ network noise is ignored and listed under ignoredErrors.",
  "--check runs the same steps and compares the JSON report with capturedAt removed. The screenshot is neither rewritten nor compared.",
];

result.verdict = failures.length === 0 ? "pass" : "fail";
result.failures = failures;

const finish = async (code) => {
  ws.close();
  child.kill();
  // Edge releases its profile directory only after it has exited.
  if (child.exitCode === null) {
    await new Promise((done) => {
      const timer = setTimeout(done, 2000);
      child.once("exit", () => { clearTimeout(timer); done(); });
    });
  }
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    console.error(`release-smoke: could not remove the temporary profile ${profile}`);
  }
  process.exit(code);
};

if (checkOnly) {
  if (!existsSync(reportPath)) {
    console.error(`release-smoke: no report at ${reportPath}`);
    finish(1);
  }
  const existing = JSON.parse(readFileSync(reportPath, "utf8"));
  const normalize = (value) => {
    const copy = { ...value };
    delete copy.capturedAt;
    return JSON.stringify(copy);
  };
  if (normalize(existing) !== normalize(result)) {
    console.error("release-smoke: report drift; rerun without --check and commit the new report");
    finish(1);
  }
  console.log(JSON.stringify({ verdict: "check-pass", report: reportPath }, null, 2));
  finish(0);
} else {
  mkdirSync(dirname(reportPath), { recursive: true });
  mkdirSync(dirname(screenshotPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ verdict: result.verdict, report: reportPath, failures }, null, 2));
  finish(failures.length > 0 ? 1 : 0);
}
