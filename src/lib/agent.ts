import { invoke } from "@tauri-apps/api/core";
import type { ChatMsg, SearchResult, ToolDef } from "./types";
import { runTool, toolsForApi } from "./tools";

export interface AgentSettings {
  base: string;
  key: string;
  model: string;
  system: string;
  maxSteps: number;
}

export interface AgentStep {
  kind: "tool" | "answer";
  name?: string;
  args?: Record<string, any>;
  result?: string;
}

export interface AgentResult {
  answer: string;
  steps: AgentStep[];
  sources: SearchResult[];
  related: string[];
}

export const DEFAULT_PERPLEXITY_SYSTEM = `You are Topos, a research agent modeled on Perplexity. Use tools to find current, accurate information before answering.
- Prefer web_search for factual questions; use cron_search for recent info.
- Cite sources inline as [1], [2] matching the order of search results you receive.
- Be concise, direct, and factual. If uncertain, say so.
- If a question needs computation or workflow, use canvas_run or code tools.
- If the user asks to display, show, or keep something in a widget, call place_widget.`;

export async function llmRequest(settings: AgentSettings, messages: ChatMsg[], tools?: any[]): Promise<any> {
  const body: Record<string, unknown> = {
    model: settings.model,
    messages,
    temperature: 0.2,
  };
  if (tools && tools.length) body.tools = tools;
  const raw = await invoke<string>("llm_chat", {
    base: settings.base,
    key: settings.key,
    body,
  });
  return JSON.parse(raw);
}

function extractSources(toolResults: string[]): SearchResult[] {
  const sources: SearchResult[] = [];
  for (const r of toolResults) {
    try {
      const parsed = JSON.parse(r);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object" && "url" in item && "title" in item) {
            sources.push(item as SearchResult);
          }
        }
      }
    } catch {
      // ignore non-JSON tool output
    }
  }
  return sources.slice(0, 12);
}

export async function runAgent(
  question: string,
  settings: AgentSettings,
  tools: ToolDef[],
  history: ChatMsg[] = []
): Promise<AgentResult> {
  const messages: ChatMsg[] = [
    { role: "system", content: settings.system || DEFAULT_PERPLEXITY_SYSTEM },
    ...history,
    { role: "user", content: question },
  ];
  const steps: AgentStep[] = [];
  const toolResults: string[] = [];
  const maxSteps = Math.max(1, Math.min(settings.maxSteps || 6, 12));

  let answer = "";
  for (let i = 0; i < maxSteps; i++) {
    const res = await llmRequest(settings, messages, toolsForApi(tools));
    const msg = res?.choices?.[0]?.message;
    if (!msg) break;

    const calls: any[] = msg.tool_calls || [];
    if (calls.length === 0) {
      answer = msg.content || "";
      steps.push({ kind: "answer" });
      break;
    }

    messages.push({
      role: "assistant",
      content: msg.content || "",
      tool_calls: calls,
    } as ChatMsg);

    for (const call of calls) {
      const name = call?.function?.name || "";
      let args: Record<string, any> = {};
      try { args = JSON.parse(call?.function?.arguments || "{}"); } catch { /* ignore */ }
      const result = await runTool(tools, name, args);
      toolResults.push(result);
      steps.push({ kind: "tool", name, args, result });
      messages.push({
        role: "tool",
        content: result,
        tool_call_id: call?.id || name,
      } as ChatMsg);
    }
  }

  const sources = extractSources(toolResults);
  let related: string[] = [];
  if (answer) {
    try {
      const follow = await llmRequest(settings, [
        { role: "system", content: "Suggest exactly 3 short follow-up questions. Output only a JSON array of strings." },
        { role: "user", content: `Question: ${question}\nAnswer: ${answer.slice(0, 2000)}` },
      ]);
      const text = follow?.choices?.[0]?.message?.content || "[]";
      const parsed = JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim());
      if (Array.isArray(parsed)) related = parsed.slice(0, 3).map(String);
    } catch {
      related = [];
    }
  }

  return { answer: answer || "(no answer produced)", steps, sources, related };
}
