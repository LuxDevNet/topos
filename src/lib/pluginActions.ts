// Executes a plugin-declared action after Ethos authority has been checked by
// the caller. Keeping the runtime side pure makes every declared action testable.
import type { PluginAction } from "./menu";

export interface PluginActionDeps {
  command: (id: string) => void;
  openUrl: (url: string) => void;
  search: (query: string) => void;
  openSurface: (surface: string) => void;
  copy: (text: string) => void | Promise<void>;
  note: (text: string) => void;
  script?: (source: string) => string;
  confirmScript?: (source: string) => boolean | Promise<boolean>;
  selection?: string;
  url?: string | null;
}

function withSelection(value: string, selection: string): string {
  return value.replace(/\{\{\s*selection\s*\}\}/gi, selection);
}

/** Perform one declared action and return a status line for the live region. */
export async function executePluginAction(action: PluginAction, deps: PluginActionDeps): Promise<string> {
  const value = withSelection(String(action.value || ""), deps.selection || "");
  switch (action.type) {
    case "command":
      if (!value) throw new Error("plugin action has no command id");
      deps.command(value);
      return `Plugin command ${value}`;
    case "url": {
      const url = value || deps.url || "";
      if (!/^https?:\/\//i.test(url)) throw new Error("plugin action has no http url");
      deps.openUrl(url);
      return `Plugin opened ${url}`;
    }
    case "search":
      if (!value) throw new Error("plugin action has no query");
      deps.search(value);
      return `Plugin searched for ${value}`;
    case "surface":
      if (!value) throw new Error("plugin action has no surface");
      deps.openSurface(value);
      return `Plugin opened ${value}`;
    case "copy": {
      const text = value || deps.selection || "";
      if (!text) throw new Error("plugin has nothing to copy");
      await deps.copy(text);
      return "Plugin copied to clipboard";
    }
    case "note":
      deps.note(value || deps.selection || "");
      return "Plugin created a note";
    case "script": {
      if (!deps.script) throw new Error("plugin scripts are not available in this context");
      if (!deps.confirmScript) {
        throw new Error("plugin script denied: explicit confirmation required (no confirmScript provided)");
      }
      const confirmed = await deps.confirmScript(value);
      if (!confirmed) throw new Error("plugin script denied: explicit confirmation was not given");
      return deps.script(value);
    }
    default:
      throw new Error(`unsupported plugin action ${(action as PluginAction).type}`);
  }
}

export function describePluginAction(action: PluginAction): string {
  switch (action.type) {
    case "url": return `open ${action.value}`;
    case "search": return `search for ${action.value}`;
    case "surface": return `open ${action.value}`;
    case "copy": return "copy to clipboard";
    case "note": return "create a note";
    case "script": return "run a script";
    default: return `run command ${action.value}`;
  }
}

/**
 * Describe an action for a confirmation UI that must show exactly what will
 * run. Script actions return their full source text verbatim (no truncation);
 * every other action type matches {@link describePluginAction}.
 */
export function describePluginActionDetailed(action: PluginAction): string {
  if (action.type === "script") return String(action.value || "");
  return describePluginAction(action);
}
