import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { Model } from "../features/chat/model.ts";
import { rehearsed } from "../features/chat/rehearsed.server.ts";
import { unread } from "../features/files/unread.server.ts";
import { env } from "./env.server.ts";
import { scripted } from "./scripted.server.ts";

const free = { input: 0, cached: 0, written: 0, output: 0 };
/** The longest answer in one call. More of it also has to be put aside for every call. */
const output = 16_000;
/** The longest request, with its answer. These models take a million tokens, but every call pays for all of them, and
 * the more there is to read, the more a model overlooks. */
const window = 200_000;

const claudeOptions = () => ({
  anthropic: { cacheControl: { type: "ephemeral" as const }, thinking: { type: "adaptive" as const } },
});

// store: false keeps the conversation out of OpenAI's own storage. Its thinking then comes back encrypted.
const openaiOptions = (threadId: string) => ({
  openai: { store: false, include: ["reasoning.encrypted_content" as const], promptCacheKey: threadId },
});

// It says what each call really cost, and that counts. The price here is only for putting money aside.
const routerOptions = (threadId: string) => ({
  openrouter: { usage: { include: true }, cache_control: { type: "ephemeral" }, session_id: threadId },
});

/**
 * The models people can choose, the first one is the default. Which ones appear depends on the keys in the settings.
 * Prices are dollars for a million tokens. They decide what counts against the limits, so look them up again when you
 * change a model: https://models.dev has all of them in one file. These are from 24 December 2026.
 */
export function models(): Model[] {
  const { ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY, MODEL_URL, MODEL_NAME, MODEL_KEY, MODEL_WINDOW = 32_000 } = env();
  const list: Model[] = [];
  if (ANTHROPIC_KEY) {
    const claude = createAnthropic({ apiKey: ANTHROPIC_KEY });
    list.push(
      {
        id: "claude-sonnet-5-6",
        name: "Claude Sonnet 5.6",
        model: claude("claude-sonnet-5-6"),
        price: { input: 2, cached: 0.1, written: 2.5, output: 10 },
        output,
        window,
        options: claudeOptions,
      },
      {
        id: "claude-opus-5-6",
        name: "Claude Opus 5.6",
        model: claude("claude-opus-5-6"),
        price: { input: 4, cached: 0.2, written: 5, output: 20 },
        output,
        window,
        options: claudeOptions,
      },
    );
  }
  if (OPENAI_KEY) {
    const openai = createOpenAI({ apiKey: OPENAI_KEY });
    list.push({
      id: "gpt-6.2-sol",
      name: "GPT-6.2 Sol",
      model: openai("gpt-6.2-sol"),
      price: {
        input: 2,
        cached: 0.1,
        written: 2.5,
        output: 10,
        long: { over: 272_000, input: 4, cached: 0.2, written: 5, output: 15 },
      },
      output,
      window,
      options: openaiOptions,
    });
  }
  if (OPENROUTER_KEY) {
    const router = createOpenRouter({ apiKey: OPENROUTER_KEY });
    list.push({
      id: "openrouter:z-ai/glm-5.4",
      name: "GLM 5.4",
      model: router("z-ai/glm-5.4"),
      price: { input: 1.4, cached: 0.26, written: 1.4, output: 4.4 },
      output,
      window,
      options: routerOptions,
    });
  }
  // Ollama, vLLM, LM Studio or any other server that speaks the format of OpenAI.
  if (MODEL_URL && MODEL_NAME) {
    const own = createOpenAICompatible({ name: "own", baseURL: MODEL_URL, apiKey: MODEL_KEY, includeUsage: true });
    list.push({
      id: `own:${MODEL_NAME}`,
      name: MODEL_NAME,
      model: own(MODEL_NAME),
      price: free,
      output: Math.min(output, Math.floor(MODEL_WINDOW / 4)),
      window: MODEL_WINDOW,
    });
  }
  // Without a key the whole app still works, with answers from a script.
  return list.length
    ? list
    : [
        {
          id: "scripted",
          name: "Script",
          model: scripted(rehearsed),
          price: { input: 2, cached: 0.1, written: 2.5, output: 10 },
          output,
          window,
        },
      ];
}

/** The model that looks at pictures and scanned pages. A small one is enough: reading a page costs less than a tenth of
 * a cent. Your own server comes first, so a picture never leaves it. Undefined when nothing here can see. */
export function reader(): Model | undefined {
  const { ANTHROPIC_KEY, OPENAI_KEY, OPENROUTER_KEY, MODEL_URL, MODEL_KEY, PICTURE_NAME } = env();
  const small = { output: 8_000, window: 100_000 };
  if (MODEL_URL && PICTURE_NAME) {
    const own = createOpenAICompatible({ name: "own", baseURL: MODEL_URL, apiKey: MODEL_KEY, includeUsage: true });
    return { id: `own:${PICTURE_NAME}`, name: PICTURE_NAME, model: own(PICTURE_NAME), price: free, ...small };
  }
  if (ANTHROPIC_KEY)
    return {
      id: "claude-haiku-5-5",
      name: "Claude Haiku 5.5",
      model: createAnthropic({ apiKey: ANTHROPIC_KEY })("claude-haiku-5-5"),
      price: { input: 0.1, cached: 0.01, written: 0.125, output: 0.5 },
      ...small,
    };
  if (OPENAI_KEY)
    return {
      id: "gpt-6-luna",
      name: "GPT-6 Luna",
      model: createOpenAI({ apiKey: OPENAI_KEY })("gpt-6-luna"),
      price: { input: 0.1, cached: 0.01, written: 0.125, output: 0.5 },
      ...small,
      options: () => ({ openai: { store: false } }),
    };
  if (OPENROUTER_KEY)
    return {
      id: "openrouter:google/gemini-3.1-flash-lite",
      name: "Gemini 3.1 Flash Lite",
      model: createOpenRouter({ apiKey: OPENROUTER_KEY })("google/gemini-3.1-flash-lite"),
      price: { input: 0.25, cached: 0.025, written: 0.25, output: 1.5 },
      ...small,
      options: () => ({ openrouter: { usage: { include: true } } }),
    };
  return MODEL_URL ? undefined : { id: "scripted", name: "Script", model: scripted(unread), price: free, ...small };
}

/** The model of a conversation. One that is no longer offered gives way to the default. */
export const findModel = (id: string) => {
  const all = models();
  return all.find((m) => m.id === id) ?? all[0]!;
};
