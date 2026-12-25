import Anthropic from "@anthropic-ai/sdk";
import type { ModelTier } from "./task";

// Provider adapters. Each turns one chat request into text + token usage, so client.ts can run the
// same validate/retry/log loop for every provider. DeepSeek and Qwen expose OpenAI-compatible APIs
// and are called with plain fetch (no extra SDK dependency).

export type Provider = "anthropic" | "deepseek" | "qwen" | "mock";
export type RemoteProvider = Exclude<Provider, "mock">;

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CompletionRequest {
  model: string;
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature: number;
}

export interface CompletionResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  stopReason: string | null;
  refused: boolean;
}

export class ProviderError extends Error {
  constructor(
    readonly kind: "auth" | "rate_limit" | "refused" | "other",
    message: string,
  ) {
    super(message);
  }
}

interface ProviderConfig {
  label: string;
  keyEnv: string;
  models: Record<ModelTier, string>;
}

export const PROVIDERS: Record<RemoteProvider, ProviderConfig> = {
  anthropic: { label: "Claude (Anthropic)", keyEnv: "ANTHROPIC_API_KEY", models: { main: "claude-sonnet-5-5", light: "claude-haiku-5-5" } },
  deepseek: { label: "DeepSeek", keyEnv: "DEEPSEEK_API_KEY", models: { main: "deepseek-v4-pro", light: "deepseek-flash" } },
  qwen: { label: "Qwen (Alibaba Cloud Model Studio)", keyEnv: "DASHSCOPE_API_KEY", models: { main: "qwen-plus", light: "qwen-flash" } },
};

// ---------- Anthropic ----------

let anthropicClient: Anthropic | null = null;

async function completeAnthropic(req: CompletionRequest): Promise<CompletionResult> {
  anthropicClient ??= new Anthropic({ timeout: 90_000, maxRetries: 2 });
  try {
    // No temperature: the current Claude models reject non-default sampling params.
    const response = await anthropicClient.beta.messages.create({
      model: req.model,
      max_tokens: req.maxTokens,
      system: req.system,
      messages: req.messages,
      // Retry on a substitute model if the requested one declines on policy grounds.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    return {
      text: response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""),
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      stopReason: response.stop_reason,
      refused: response.stop_reason === "refusal",
    };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new ProviderError("auth", "Anthropic authentication failed");
    if (err instanceof Anthropic.RateLimitError) throw new ProviderError("rate_limit", "Anthropic rate limit");
    if (err instanceof Anthropic.APIError) throw new ProviderError("other", `Anthropic ${err.status} ${err.name}`);
    throw new ProviderError("other", `Anthropic call failed: ${String(err)}`);
  }
}

// ---------- OpenAI-compatible (DeepSeek, Qwen) ----------

interface ChatCompletionResponse {
  model?: string;
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string; code?: string };
  code?: string;
  message?: string;
}

const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function openAiCompatible(provider: "deepseek" | "qwen", baseUrl: string, apiKey: string, fetchImpl: typeof fetch = fetch) {
  const name = PROVIDERS[provider].label;
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  return async function complete(req: CompletionRequest): Promise<CompletionResult> {
    const body = JSON.stringify({
      model: req.model,
      max_tokens: req.maxTokens,
      temperature: req.temperature,
      // DeepSeek enables thinking by default and expects reasoning history on some retries.
      // These bounded JSON tasks use non-thinking mode.
      ...(provider === "deepseek" ? { thinking: { type: "disabled" } } : {}),
      // JSON mode. Both providers require the word "json" in the prompt; every task prompt has it.
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: req.system }, ...req.messages],
    });

    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetchImpl(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body,
          signal: AbortSignal.timeout(90_000),
        });
      } catch (err) {
        if (attempt < 2) { await sleep(1000 * 2 ** attempt); continue; }
        throw new ProviderError("other", `${name} request failed: ${String(err)}`);
      }

      const data = (await res.json().catch(() => ({}))) as ChatCompletionResponse;
      if (!res.ok) {
        const code = data.error?.code ?? data.code ?? "";
        const detail = `${name} ${res.status} ${code} ${data.error?.message ?? data.message ?? ""}`.trim();
        if (res.status === 401 || res.status === 403) throw new ProviderError("auth", detail);
        // Qwen reports content moderation as 400 data_inspection_failed.
        if (/data_inspection_failed|content_filter/i.test(code)) throw new ProviderError("refused", detail);
        if (RETRYABLE.has(res.status) && attempt < 2) { await sleep(1000 * 2 ** attempt); continue; }
        if (res.status === 429) throw new ProviderError("rate_limit", detail);
        throw new ProviderError("other", detail);
      }

      const choice = data.choices?.[0];
      const finish = choice?.finish_reason ?? null;
      return {
        // DeepSeek can return blank content in JSON mode; the caller treats that as invalid JSON and retries.
        text: choice?.message?.content ?? "",
        model: data.model ?? req.model,
        inputTokens: data.usage?.prompt_tokens ?? 0,
        outputTokens: data.usage?.completion_tokens ?? 0,
        stopReason: finish,
        refused: finish === "content_filter",
      };
    }
  };
}

// ---------- Selection ----------

export function completerFor(provider: RemoteProvider): (req: CompletionRequest) => Promise<CompletionResult> {
  switch (provider) {
    case "anthropic":
      return completeAnthropic;
    case "deepseek":
      return openAiCompatible("deepseek", process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com", process.env.DEEPSEEK_API_KEY ?? "");
    case "qwen":
      return openAiCompatible(
        "qwen",
        process.env.QWEN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1",
        process.env.DASHSCOPE_API_KEY ?? "",
      );
  }
}
