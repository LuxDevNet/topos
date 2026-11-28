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
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const url = value("--url", "http://localhost:1420/");
const reportPath = resolve(value("--report", "docs/release/smoke-0.3.0.json"));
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
    errors.push(message.params.exceptionDetails?.text || "exception");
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

result.surfaceChecks = {};
for (const label of ["Notes", "Canvas", "Code", "Agent", "Brain", "Settings", "Design", "Extensions"]) {
  const clicked = await clickRibbon(label);
  result.surfaceChecks[label] = {
    clicked,
    active: await evaluate("document.querySelector('.ws-tab.active')?.getAttribute('data-tab') || ''"),
  };
}

await clickRibbon("Canvas");
const canvasAdd = await evaluate(`(() => { const add = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+ note'); add?.click(); return !!add; })()`);
await sleep(250);
const canvasJson = await evaluate(`(() => { const json = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'JSON'); json?.click(); return !!json; })()`);
await sleep(250);
result.canvas = {
  added: canvasAdd,
  json: canvasJson,
  graph: await evaluate("document.querySelector('.canvas-json')?.textContent || ''"),
};
await evaluate(`(() => { const tab = [...document.querySelectorAll('.canvas-json-tabs button')].find((b) => b.textContent.trim() === 'Node JSON'); tab?.click(); })()`);
await sleep(250);
result.canvas.node = await evaluate("document.querySelector('.canvas-json')?.textContent || ''");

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
result.errors = errors.filter((error) => !/favicon|ERR_/i.test(error));

const failures = [];
if (result.title !== "topos") failures.push(`title ${result.title}`);
if (result.barClosedHeight !== 28) failures.push(`closed bar ${result.barClosedHeight}`);
if (result.barHoverHeight !== 28) failures.push(`hover bar ${result.barHoverHeight}`);
if (!result.barPinned.pinned || result.barPinned.height <= 28) failures.push("explicit open did not pin");
if (!result.canvas.graph.includes('"nodes"') || !result.canvas.graph.includes('"edges"')) failures.push("graph JSON missing");
if (!result.canvas.node.includes('"kind"') || result.canvas.node.includes('"edges"')) failures.push("node JSON missing");
if (result.bottomHistory.active !== "browser.history" || !result.bottomHistory.visible) failures.push("history did not open");
if (!result.homeInput) failures.push("home input missing");
if (result.search.active !== "browser.search" || !result.search.results.includes("Smoke result")) failures.push("search did not render");
if (result.errors.length > 0) failures.push(`console errors: ${result.errors.join("; ")}`);
result.verdict = failures.length === 0 ? "pass" : "fail";
result.failures = failures;

mkdirSync(dirname(reportPath), { recursive: true });
writeFileSync(reportPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ verdict: result.verdict, report: reportPath, failures }, null, 2));
ws.close();
child.kill();
if (failures.length > 0) process.exit(1);
