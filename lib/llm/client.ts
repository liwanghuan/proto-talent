import { prisma } from "@/lib/db";
import type { LlmTask, ModelTier } from "./task";
import { completerFor, PROVIDERS, ProviderError, type ChatMessage, type Provider, type RemoteProvider } from "./providers";

// LLM client: provider selection, zod validation with one corrective retry, logging (SKILL.md §9).
// Providers: Claude (default), DeepSeek and Qwen for developers who cannot reach Anthropic, and a
// deterministic mock when no key is configured.

export type { Provider } from "./providers";

export class LlmError extends Error {
  constructor(
    message: string,
    readonly userMessage = "Our AI step failed. Please try again in a moment.",
  ) {
    super(message);
  }
}

// $ per 1M tokens (input, output). DeepSeek uses its peak-hour rates, so costs are an upper bound.
// Qwen prices vary by region and are not listed here: set them with LLM_PRICES, e.g.
// LLM_PRICES='{"qwen-plus":[0.4,1.2],"qwen-flash":[0.05,0.4]}'
const PRICES: Record<string, [number, number]> = {
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-opus-5-5": [4, 20],
  "deepseek-v4-pro": [1.32, 3.96],
  "deepseek-flash": [0.3, 1.2],
};

function priceTable(): Record<string, [number, number]> {
  try {
    return { ...PRICES, ...(process.env.LLM_PRICES ? JSON.parse(process.env.LLM_PRICES) : {}) };
  } catch {
    console.error("[llm] LLM_PRICES is not valid JSON; ignoring it");
    return PRICES;
  }
}

/** auto = the first provider with an API key (Claude, then DeepSeek, then Qwen), otherwise mock. */
export function resolveProvider(): Provider {
  const setting = (process.env.LLM_PROVIDER ?? "auto").toLowerCase();
  if (setting === "mock" || setting in PROVIDERS) return setting as Provider;
  for (const p of Object.keys(PROVIDERS) as RemoteProvider[]) {
    if (process.env[PROVIDERS[p].keyEnv]) return p;
  }
  return "mock";
}

/** LLM_MODEL_MAIN / LLM_MODEL_LIGHT override the active provider's default models. */
export function modelFor(tier: ModelTier, provider: Provider = resolveProvider()): string {
  const override = tier === "main" ? process.env.LLM_MODEL_MAIN : process.env.LLM_MODEL_LIGHT;
  if (override) return override;
  return PROVIDERS[provider === "mock" ? "anthropic" : provider].models[tier];
}

export function providerLabel(provider: Provider = resolveProvider()): string {
  return provider === "mock" ? "Demo mock" : PROVIDERS[provider].label;
}

export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const [inPrice, outPrice] = priceTable()[model] ?? [0, 0];
  return (inputTokens * inPrice + outputTokens * outPrice) / 1_000_000;
}

export function hasPrice(model: string): boolean {
  return model in priceTable();
}

export interface LlmResult<O> {
  data: O;
  modelVersion: string;
  promptVersion: string;
}

export interface CallCtx {
  userId?: string | null;
  diagnosisId?: string;
}

function parseOuterObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new SyntaxError("No JSON object in response");
  return JSON.parse(text.slice(start, end + 1));
}

export function extractJson(text: string): unknown {
  try {
    // Try the whole response first: a string value may itself contain a code fence.
    return parseOuterObject(text);
  } catch (err) {
    // Prose around a fenced object can contain braces of its own; fall back to the fence.
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (!fenced) throw err;
    try {
      return parseOuterObject(fenced[1]);
    } catch {
      throw err;
    }
  }
}

async function logCall(ctx: CallCtx, props: Record<string, unknown>) {
  try {
    await prisma.event.create({
      data: { userId: ctx.userId ?? null, name: "llm_call", propsJson: JSON.stringify({ ...props, diagnosisId: ctx.diagnosisId }) },
    });
  } catch (err) {
    console.error("[llm] failed to log event", err);
  }
}

const USER_MESSAGES: Record<ProviderError["kind"], string> = {
  auth: "The AI service is not configured correctly (invalid API key).",
  rate_limit: "The AI service is busy right now. Please try again in a minute.",
  refused: "We couldn't process this content. Please check your input and try again.",
  other: "Our AI step failed. Please try again in a moment.",
};

export async function runTask<I, O>(task: LlmTask<I, O>, input: I, ctx: CallCtx = {}): Promise<LlmResult<O>> {
  const provider = resolveProvider();
  const model = modelFor(task.tier, provider);
  const system = task.system;
  const user = task.buildUser(input);
  const logBase = { task: task.name, provider, promptVersion: task.promptVersion };

  if (provider === "mock") {
    const started = Date.now();
    const parsed = task.schema.safeParse(task.mock(input));
    if (!parsed.success) throw new LlmError(`[mock:${task.name}] ${parsed.error.message}`);
    // Token counts are estimated (~4 chars/token) so the cost dashboard works offline.
    const inputTokens = Math.ceil((system.length + user.length) / 4);
    const outputTokens = Math.ceil(JSON.stringify(parsed.data).length / 4);
    await logCall(ctx, {
      ...logBase, model, inputTokens, outputTokens, latencyMs: Date.now() - started,
      costUsd: costUsd(model, inputTokens, outputTokens), ok: true, estimated: true,
    });
    return { data: parsed.data, modelVersion: `mock/${model}`, promptVersion: task.promptVersion };
  }

  const complete = completerFor(provider);
  const messages: ChatMessage[] = [{ role: "user", content: user }];
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    let result;
    try {
      result = await complete({ model, system, messages, maxTokens: task.maxTokens, temperature: task.temperature });
    } catch (err) {
      const kind = err instanceof ProviderError ? err.kind : "other";
      await logCall(ctx, { ...logBase, model, attempt, ok: false, latencyMs: Date.now() - started, error: String((err as Error).message).slice(0, 300) });
      throw new LlmError(`[${task.name}] ${String((err as Error).message)}`, USER_MESSAGES[kind]);
    }

    const base = {
      ...logBase, model: result.model, attempt, inputTokens: result.inputTokens, outputTokens: result.outputTokens,
      latencyMs: Date.now() - started, costUsd: costUsd(model, result.inputTokens, result.outputTokens),
      priced: hasPrice(model), stopReason: result.stopReason,
    };

    if (result.refused) {
      await logCall(ctx, { ...base, ok: false, error: "refusal" });
      throw new LlmError(`[${task.name}] model refused`, USER_MESSAGES.refused);
    }

    try {
      const parsed = task.schema.safeParse(extractJson(result.text));
      if (parsed.success) {
        await logCall(ctx, { ...base, ok: true });
        return { data: parsed.data, modelVersion: `${provider}/${result.model}`, promptVersion: task.promptVersion };
      }
      lastError = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    } catch (err) {
      lastError = `Invalid JSON: ${(err as Error).message}`;
    }
    await logCall(ctx, { ...base, ok: false, error: lastError.slice(0, 500) });

    // Retry once, telling the model exactly what failed validation.
    messages.push({ role: "assistant", content: result.text || "(empty)" });
    messages.push({ role: "user", content: `Your previous response failed validation: ${lastError}\nReturn the corrected JSON object only.` });
  }
  throw new LlmError(`[${task.name}] validation failed twice: ${lastError}`);
}
