import { afterEach, describe, expect, it, vi } from "vitest";
import { modelFor, resolveProvider, costUsd } from "@/lib/llm/client";
import { openAiCompatible, ProviderError } from "@/lib/llm/providers";

const KEYS = ["LLM_PROVIDER", "ANTHROPIC_API_KEY", "DEEPSEEK_API_KEY", "DASHSCOPE_API_KEY", "LLM_MODEL_MAIN", "LLM_MODEL_LIGHT", "LLM_PRICES"];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of KEYS) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
});
function env(vars: Record<string, string>) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
}

describe("provider selection", () => {
  it("falls back to mock with no keys", () => { env({}); expect(resolveProvider()).toBe("mock"); });
  it("prefers Claude, then DeepSeek, then Qwen", () => {
    env({ DEEPSEEK_API_KEY: "d", DASHSCOPE_API_KEY: "q" });
    expect(resolveProvider()).toBe("deepseek");
    env({ DASHSCOPE_API_KEY: "q" });
    expect(resolveProvider()).toBe("qwen");
    env({ ANTHROPIC_API_KEY: "a", DEEPSEEK_API_KEY: "d" });
    expect(resolveProvider()).toBe("anthropic");
  });
  it("honours an explicit LLM_PROVIDER", () => { env({ ANTHROPIC_API_KEY: "a", LLM_PROVIDER: "qwen" }); expect(resolveProvider()).toBe("qwen"); });
  it("uses per-provider default models unless overridden", () => {
    env({});
    expect(modelFor("main", "deepseek")).toBe("deepseek-v4-pro");
    expect(modelFor("light", "qwen")).toBe("qwen-flash");
    env({ LLM_MODEL_MAIN: "qwen-max" });
    expect(modelFor("main", "qwen")).toBe("qwen-max");
  });
  it("reads extra prices from LLM_PRICES", () => {
    env({ LLM_PRICES: '{"qwen-plus":[1,2]}' });
    expect(costUsd("qwen-plus", 1_000_000, 1_000_000)).toBe(3);
  });
});

function fakeFetch(...responses: { status: number; body: unknown }[]) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    const r = responses.shift()!;
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const req = { model: "deepseek-flash", system: "Return JSON.", messages: [{ role: "user" as const, content: "hi" }], maxTokens: 100, temperature: 0 };

describe("OpenAI-compatible adapter", () => {
  it("sends JSON mode, system prompt and temperature, and reads usage", async () => {
    const { fn, calls } = fakeFetch({ status: 200, body: { model: "deepseek-flash", choices: [{ message: { content: '{"a":1}' }, finish_reason: "stop" }], usage: { prompt_tokens: 12, completion_tokens: 5 } } });
    const out = await openAiCompatible("deepseek", "https://api.deepseek.com/", "k", fn)(req);
    expect(calls[0].url).toBe("https://api.deepseek.com/chat/completions");
    expect(calls[0].body).toMatchObject({ temperature: 0, thinking: { type: "disabled" }, response_format: { type: "json_object" }, messages: [{ role: "system" }, { role: "user" }] });
    expect(out).toMatchObject({ text: '{"a":1}', inputTokens: 12, outputTokens: 5, refused: false });
  });
  it("maps 401 to an auth error", async () => {
    const { fn, calls } = fakeFetch({ status: 401, body: { error: { message: "bad key" } } });
    await expect(openAiCompatible("qwen", "https://x", "k", fn)(req)).rejects.toMatchObject({ kind: "auth" });
    expect(calls[0].body).not.toHaveProperty("thinking");
  });
  it("treats Qwen content moderation as a refusal", async () => {
    const { fn } = fakeFetch({ status: 400, body: { error: { code: "data_inspection_failed", message: "inappropriate" } } });
    await expect(openAiCompatible("qwen", "https://x", "k", fn)(req)).rejects.toBeInstanceOf(ProviderError);
  });
  it("retries a 503 and then succeeds", async () => {
    const { fn, calls } = fakeFetch(
      { status: 503, body: {} },
      { status: 200, body: { choices: [{ message: { content: "{}" }, finish_reason: "content_filter" }] } },
    );
    const out = await openAiCompatible("deepseek", "https://x", "k", fn)(req);
    expect(calls).toHaveLength(2);
    expect(out.refused).toBe(true);
  }, 10_000);
});
