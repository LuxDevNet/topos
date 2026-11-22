import { describe, it, expect, beforeEach, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_PERPLEXITY_SYSTEM, llmRequest, runAgent, type AgentSettings } from "./agent";
import type { ToolDef } from "./types";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
const call = vi.mocked(invoke);

const settings: AgentSettings = {
  base: "https://example.test/v1", key: "test-key", model: "test-model",
  system: DEFAULT_PERPLEXITY_SYSTEM, maxSteps: 4,
};

const tools: ToolDef[] = [{
  name: "lookup", description: "lookup", parameters: { type: "object" }, enabled: true,
  run: async (a) => JSON.stringify([{ title: "Source", url: "https://x.test", content: String(a.q), engine: "test" }]),
}];

function completion(message: Record<string, unknown>): string {
  return JSON.stringify({ choices: [{ message }] });
}

describe("research agent loop", () => {
  beforeEach(() => { call.mockReset(); localStorage.clear(); });

  it("sends an OpenAI-compatible request through the Rust proxy", async () => {
    call.mockResolvedValueOnce(completion({ content: "ok" }));
    const res = await llmRequest(settings, [{ role: "user", content: "hi" }], [{ type: "function" }]);
    expect(res.choices[0].message.content).toBe("ok");
    expect(call).toHaveBeenCalledWith("llm_chat", {
      base: settings.base,
      key: settings.key,
      body: { model: "test-model", messages: [{ role: "user", content: "hi" }], temperature: 0.2, tools: [{ type: "function" }] },
    });
  });

  it("runs tool calls, extracts sources and synthesizes an answer", async () => {
    call
      .mockResolvedValueOnce(completion({ content: "", tool_calls: [{ id: "c1", function: { name: "lookup", arguments: '{"q":"paris"}' } }] }))
      .mockResolvedValueOnce(completion({ content: "Paris is in France [1]." }))
      .mockResolvedValueOnce(completion({ content: '```json\n["Where next?","More?","Why?"]\n```' }));
    const result = await runAgent("capital?", settings, tools, [{ role: "user", content: "context" }]);
    expect(result.answer).toBe("Paris is in France [1].");
    expect(result.steps.map((s) => s.kind)).toEqual(["tool", "answer"]);
    expect(result.steps[0].name).toBe("lookup");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].url).toBe("https://x.test");
    expect(result.related).toEqual(["Where next?", "More?", "Why?"]);
    const secondBody = call.mock.calls[1][1] as any;
    expect(secondBody.body.messages.some((m: any) => m.role === "tool" && m.tool_call_id === "c1")).toBe(true);
  });

  it("clamps step limits and tolerates malformed tool arguments", async () => {
    call.mockResolvedValue(completion({ content: "", tool_calls: [{ id: "c", function: { name: "lookup", arguments: "{oops" } }] }));
    const result = await runAgent("q", { ...settings, maxSteps: 0 }, tools);
    expect(result.steps).toHaveLength(1);
    expect(call).toHaveBeenCalledTimes(1);
    expect(result.steps[0].args).toEqual({});
    expect(result.answer).toBe("(no answer produced)");
  });

  it("returns an empty follow-up list when the suggestion call fails", async () => {
    call.mockResolvedValueOnce(completion({ content: "done" })).mockRejectedValueOnce(new Error("offline"));
    const result = await runAgent("q", settings, []);
    expect(result.answer).toBe("done");
    expect(result.related).toEqual([]);
  });
});
