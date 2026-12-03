#!/usr/bin/env node
/**
 * Release smoke evidence for the browser shell.
 *
 * This is intentionally outside the deterministic Vitest suite: it launches a
 * headless Edge instance, drives the real built shell, and records measured
 * geometry and surface transitions. Run it against `npm run dev` (or a preview
 * server) and keep the JSON report with the release.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const url = value("--url", "http://localhost:1420/");
const reportPath = resolve(value("--report", "docs/release/smoke-0.4.0.json"));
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
const child = spawn(edge, [
  "--headless=new",
  "--disable-gpu",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "--window-size=1440,1100",
  "--hide-scrollbars",
  "about:blank",
], { stdio: "ignore" });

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

await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url });
await sleep(1600);

const result = {
  schema: 1,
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
  const clicked = await evaluate(`(() => { const b = [...document.querySelectorAll('.workspace-ribbon button')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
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
let addedCount = 0;
for (let index = 0; index < 3; index += 1) {
  const added = await evaluate(`(() => { const add = document.querySelector('.palette-node.kind-note'); if (!add) return false; add.click(); return true; })()`);
  if (added) addedCount += 1;
  await sleep(150);
}
const canvasJson = await evaluate(`(() => { const json = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'JSON'); json?.click(); return !!json; })()`);
await sleep(250);
const canvasIds = await evaluate(`[...document.querySelectorAll('.node')].map((node) => node.getAttribute('data-node-id')).filter(Boolean)`);
const graphText = await evaluate("document.querySelector('.canvas-json')?.textContent || ''");
await evaluate(`(() => { const tab = [...document.querySelectorAll('.canvas-json-tabs button')].find((b) => b.textContent.trim() === 'Node JSON'); tab?.click(); })()`);
await sleep(250);
const nodeText = await evaluate("document.querySelector('.canvas-json')?.textContent || ''");
let graphData = {};
let nodeData = {};
try { graphData = JSON.parse(graphText); } catch {}
try { nodeData = JSON.parse(nodeText); } catch {}
result.canvas = {
  addedCount,
  idCount: canvasIds.length,
  uniqueIds: new Set(canvasIds).size === canvasIds.length,
  json: canvasJson,
  graph: {
    hasNodes: graphText.includes('"nodes"'),
    hasEdges: graphText.includes('"edges"'),
    nodeCount: Array.isArray(graphData.nodes) ? graphData.nodes.length : 0,
  },
  node: {
    hasKind: nodeText.includes('"kind"'),
    hasEdges: nodeText.includes('"edges"'),
    kind: typeof nodeData.kind === "string" ? nodeData.kind : "",
  },
  template: await evaluate(`({
    toolbar: !!document.querySelector('.canvas-toolbar'),
    controls: !!document.querySelector('.canvas-controls'),
    minimap: !!document.querySelector('.minimap'),
    title: !!document.querySelector('.node-title'),
    desc: !!document.querySelector('.node-desc'),
    accent: !!document.querySelector('.node-accent'),
    edges: document.querySelectorAll('.edge-path').length,
    styleSaved: !!localStorage.getItem('topos.canvas.style.v1'),
  })`),
};
const canvasShot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
const canvasShotPath = resolve("docs/release/smoke-0.4.0-canvas.png");
writeFileSync(canvasShotPath, Buffer.from(canvasShot.data, "base64"));
result.screenshots = { canvas: canvasShotPath };

await evaluate(`(() => { const b = [...document.querySelectorAll('.bb-peek button')].find((x) => x.getAttribute('aria-label') === 'History'); b?.click(); })()`);
await sleep(300);
result.bottomHistory = await evaluate(`({ active: document.querySelector('.ws-tab.active')?.getAttribute('data-tab') || '', visible: !!document.querySelector('.history') })`);

await evaluate(`document.querySelector('.title-brand')?.click()`);
await sleep(300);
result.homeInput = await evaluate("!!document.querySelector('.nt-omni input')");
await evaluate(`(() => {
  window.__TAURI_INTERNALS__ = window.__TAURI_INTERNALS__ || {};
  window.__TAURI_INTERNALS__.invoke = async (cmd) => cmd === 'web_search'
    ? [{ title: 'Smoke result', url: 'https://example.com/smoke', content: 'ok', engine: 'duckduckgo' }]
    : null;
  const input = document.querySelector('.nt-omni input');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'release smoke');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
})()`);
await sleep(900);
result.search = await evaluate(`({
  active: document.querySelector('.ws-tab.active')?.getAttribute('data-tab') || '',
  results: [...document.querySelectorAll('.result a')].map((a) => a.textContent),
  error: document.querySelector('.search-error')?.textContent || '',
})`);
result.rawErrors = [...errors];
result.errors = errors.filter((error) => !/favicon|ERR_/i.test(error));

const failures = [];
if (result.title !== "topos") failures.push(`title ${result.title}`);
if (result.barClosedHeight !== 28) failures.push(`closed bar ${result.barClosedHeight}`);
if (result.barHoverHeight !== 28) failures.push(`hover bar ${result.barHoverHeight}`);
if (!result.barPinned.pinned || result.barPinned.height <= 28) failures.push("explicit open did not pin");
for (const [label, expected] of Object.entries(expectedSurfaces)) {
  const check = result.surfaceChecks[label];
  if (!check.clicked || check.active !== expected) failures.push(`surface ${label}: ${check.active} != ${expected}`);
  if (label === "Downloads" && (!check.panel.open || check.panel.label !== "Downloads")) {
    failures.push(`Downloads panel: ${JSON.stringify(check.panel)}`);
  }
}
if (result.canvas.addedCount !== 3) failures.push(`canvas added ${result.canvas.addedCount}/3`);
if (!result.canvas.uniqueIds) failures.push("canvas ids are not unique");
if (!result.canvas.graph.hasNodes || !result.canvas.graph.hasEdges) failures.push("graph JSON missing");
if (!result.canvas.node.hasKind || result.canvas.node.hasEdges) failures.push("node JSON missing");
if (!result.canvas.template.toolbar || !result.canvas.template.controls || !result.canvas.template.minimap) {
  failures.push(`canvas template chrome missing: ${JSON.stringify(result.canvas.template)}`);
}
if (!result.canvas.template.title || !result.canvas.template.desc || !result.canvas.template.accent) {
  failures.push("canvas template node chrome missing");
}
if (result.canvas.template.edges < 1) failures.push("canvas template edges missing");
if (result.bottomHistory.active !== "browser.history" || !result.bottomHistory.visible) failures.push("history did not open");
if (!result.homeInput) failures.push("home input missing");
if (result.search.active !== "browser.search" || !result.search.results.includes("Smoke result")) failures.push("search did not render");
if (result.errors.length > 0) failures.push(`unexpected console errors: ${result.errors.join("; ")}`);
result.verdict = failures.length === 0 ? "pass" : "fail";
result.failures = failures;

if (checkOnly) {
  if (!existsSync(reportPath)) {
    console.error(`release-smoke: no report at ${reportPath}`);
    process.exit(1);
  }
  const existing = JSON.parse(readFileSync(reportPath, "utf8"));
  const normalize = (value) => {
    const copy = { ...value };
    delete copy.capturedAt;
    return JSON.stringify(copy);
  };
  if (normalize(existing) !== normalize(result)) {
    console.error("release-smoke: report drift; rerun without --check and commit the new report");
    process.exit(1);
  }
  console.log(JSON.stringify({ verdict: "check-pass", report: reportPath }, null, 2));
} else {
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ verdict: result.verdict, report: reportPath, failures }, null, 2));
}
ws.close();
child.kill();
if (failures.length > 0) process.exit(1);
