// Small, deterministic variable templating shared by Canvas nodes. Every input
// is optional: an empty template falls back to the incoming value, and unknown
// variables resolve to an empty string rather than leaking `{{...}}` into a
// prompt.
export interface TemplateContext {
  input?: string;
  variables?: Record<string, string>;
  outputs?: Record<string, string>;
  labels?: Record<string, string>;
}

export function parseVariables(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([a-zA-Z0-9_.-]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    out[match[1]] = match[2].trim();
  }
  return out;
}

export function variablesToText(variables: Record<string, string> | undefined): string {
  return Object.entries(variables || {}).map(([key, value]) => `${key}=${value}`).join("\n");
}

export function renderTemplate(template: string, ctx: TemplateContext = {}): string {
  const variables = ctx.variables || {};
  const outputs = ctx.outputs || {};
  const labels = ctx.labels || {};
  return String(template ?? "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_whole, rawKey: string) => {
    const key = rawKey.trim();
    const lower = key.toLowerCase();
    if (lower === "input") return ctx.input ?? "";
    if (lower.startsWith("var.")) return variables[key] ?? variables[key.slice(4)] ?? variables[lower.slice(4)] ?? "";
    if (Object.prototype.hasOwnProperty.call(variables, key)) return variables[key];
    if (Object.prototype.hasOwnProperty.call(variables, lower)) return variables[lower];
    if (lower.startsWith("node:")) {
      const name = key.slice(5).trim();
      if (Object.prototype.hasOwnProperty.call(outputs, name)) return outputs[name];
      const id = Object.keys(labels).find((nodeId) => labels[nodeId].toLowerCase() === name.toLowerCase());
      return id ? (outputs[id] ?? "") : "";
    }
    return "";
  });
}

/** The effective LLM prompt: an explicit prompt wins, then the node value. */
export function promptFor(nodePrompt: string | undefined, nodeValue: string, incoming: string): string {
  const template = (nodePrompt ?? nodeValue ?? "").trim();
  return template || incoming;
}
